/* A small x86-64 emulator for the course pages.
 *
 * It reads NASM source directly and runs it, with stand-ins for the Windows
 * functions the lessons call. It covers only what the lessons use. It is
 * stricter than Windows on purpose: it reports misaligned calls, clobbered
 * registers and unbalanced stacks that Windows might let slide for a while.
 *
 * Works in a browser (window.AsmEmu) and in Node (require). */
(function (root) {
"use strict";

const TEXT = 0x140001000n, DATA = 0x140010000n, BSS = 0x140020000n, IMAGE_END = 0x140030000n;
const STACK_TOP = 0x7ff000n, STACK_SIZE = 0x10000n;
const API = 0x7ff800000000n, FROM_WNDPROC = 0x7ff900000000n, FROM_START = 0x7ff900000010n, FROM_CALL = 0x7ff900000020n;
const JUNK = 0xccccccccccccccccn;
const U = (v, bits) => BigInt.asUintN(bits, v), S = (v, bits) => BigInt.asIntN(bits, v);
const hex = v => "0x" + BigInt(v).toString(16).toUpperCase();

const REGS = {}, NAMES64 = ["rax","rcx","rdx","rbx","rsp","rbp","rsi","rdi","r8","r9","r10","r11","r12","r13","r14","r15"];
NAMES64.forEach((n, i) => {
  REGS[n] = [i, 64];
  if (i < 8) {
    REGS["e" + n.slice(1)] = [i, 32]; REGS[n.slice(1)] = [i, 16];
    REGS[i < 4 ? n[1] + "l" : n.slice(1) + "l"] = [i, 8];
  } else { REGS[n + "d"] = [i, 32]; REGS[n + "w"] = [i, 16]; REGS[n + "b"] = [i, 8]; }
});
const [RAX, RCX, RDX, RBX, RSP, RBP, RSI, RDI, R8, R9, R10, R11] = [0,1,2,3,4,5,6,7,8,9,10,11];
const KEPT = [RBX, RBP, RSI, RDI, 12, 13, 14, 15], WIPED = [RCX, RDX, R8, R9, R10, R11];

// Condition codes: suffix -> test on flags
const CC = {
  e: f => f.z, ne: f => !f.z, b: f => f.c, ae: f => !f.c, a: f => !f.c && !f.z, be: f => f.c || f.z,
  l: f => f.s !== f.o, ge: f => f.s === f.o, g: f => !f.z && f.s === f.o, le: f => f.z || f.s !== f.o,
  s: f => f.s, ns: f => !f.s, o: f => f.o, no: f => !f.o
};
Object.assign(CC, { z: CC.e, nz: CC.ne, c: CC.b, nc: CC.ae, nae: CC.b, nb: CC.ae, nbe: CC.a, na: CC.be, nge: CC.l, nl: CC.ge, nle: CC.g, ng: CC.le });
const OPS = new Set("mov movzx movsx movsxd lea add sub inc dec neg not and or xor shl sal shr sar imul mul div idiv cdq cqo cmp test jmp call ret push pop nop int3 xchg".split(" "));
for (const c in CC) { OPS.add("j" + c); OPS.add("cmov" + c); OPS.add("set" + c); }
const DATA_DIR = { db: 1, dw: 2, dd: 4, dq: 8 }, RES_DIR = { resb: 1, resw: 2, resd: 4, resq: 8 };
const SIZES = { byte: 8, word: 16, dword: 32, qword: 64 };

class AsmError extends Error {
  constructor(message, at) { super(message); this.line = at && at.line; this.file = at && at.file; }
}

// Cut a comment off, leaving semicolons inside quotes alone.
function stripComment(s) {
  let q = null;
  for (let i = 0; i < s.length; i++) {
    if (q) { if (s[i] === q) q = null; }
    else if (s[i] === '"' || s[i] === "'") q = s[i];
    else if (s[i] === ";") return s.slice(0, i);
  }
  return s;
}
function splitCommas(s) {
  const out = []; let q = null, cur = "";
  for (const c of s) {
    if (q) { if (c === q) q = null; } else if (c === '"' || c === "'") q = c;
    if (c === "," && !q) { out.push(cur.trim()); cur = ""; } else cur += c;
  }
  if (cur.trim() || out.length) out.push(cur.trim());
  return out;
}

/* ---------- Assembler ---------- */
class Program {
  constructor(source, includes, name) {
    this.includes = includes || {};
    this.main = name || "main";
    this.syms = new Map(); this.externs = new Map(); this.insns = []; this.fixups = [];
    this.pos = { ".text": TEXT, ".data": DATA, ".bss": BSS };
    this.section = ".text"; this.scope = ""; this.struc = null;
    this.image = new Uint8Array(Number(IMAGE_END - DATA));
    this.feed(source, this.main);
    if (this.struc) throw new AsmError("struc is never closed with endstruc", { line: 1, file: this.main });
    for (const f of this.fixups) this.put(f.addr, f.size, this.expr(f.text, f, false).c);
    for (const i of this.insns) this.finish(i);
  }
  feed(source, file) {
    source.split(/\r?\n/).forEach((raw, n) => this.statement(stripComment(raw).trim(), { line: n + 1, file, scope: this.scope }));
  }
  full(name, scope) { return name[0] === "." ? scope + name : name; }
  define(name, value, label, at) {
    const key = this.full(name, this.scope);
    if (this.syms.has(key)) throw new AsmError(`"${key}" is defined twice`, at);
    if (REGS[key.toLowerCase()]) throw new AsmError(`"${key}" is a register, so it can't be a label`, at);
    this.syms.set(key, { v: value, label });
    if (name[0] !== ".") this.scope = name;
  }
  statement(s, at) {
    if (!s) return;
    let m;
    if ((m = /^%include\s+"([^"]+)"/i.exec(s))) {
      if (!(m[1] in this.includes)) throw new AsmError(`can't find the include file "${m[1]}"`, at);
      return this.feed(this.includes[m[1]], m[1]);
    }
    if (s[0] === "%") throw new AsmError("the browser emulator doesn't support macros", at);
    m = /^([A-Za-z_.$?@][\w.$?@]*)\s*(:?)\s*(.*)$/.exec(s);
    if (!m) throw new AsmError(`can't make sense of "${s}"`, at);
    let word = m[1], lower = word.toLowerCase(), rest = m[3];
    const known = w => OPS.has(w) || w in DATA_DIR || w in RES_DIR || ["section","segment","global","extern","default","bits","align","alignb","struc","endstruc","times"].includes(w);
    if (m[2] || !known(lower)) {
      const next = (/^\S+/.exec(rest) || [""])[0].toLowerCase();
      if (!m[2] && !(next in DATA_DIR || next in RES_DIR || next === "equ" || next === "times"))
        throw new AsmError(`"${word}" isn't an instruction the emulator knows. If it's a label, add a colon`, at);
      if (next === "equ") {
        const e = this.expr(rest.slice(3), { ...at, scope: this.scope }, false);
        const scope = this.scope; this.define(word, e.c, false, at); this.scope = scope; return;
      }
      if (this.struc) this.syms.set(this.struc.name + word, { v: this.struc.at, label: false });
      else this.define(word, this.pos[this.section], true, at);
      if (!rest) return;
      return this.statement(rest, { ...at, scope: this.scope });
    }
    at = { ...at, scope: this.scope };
    if (lower in RES_DIR) {
      const n = this.expr(rest, at, false).c * BigInt(RES_DIR[lower]);
      if (this.struc) this.struc.at += n; else this.pos[this.section] += n;
      return;
    }
    if (lower in DATA_DIR) return this.data(DATA_DIR[lower], rest, at);
    switch (lower) {
      case "section": case "segment": {
        const name = rest.split(/\s/)[0];
        if (!(name in this.pos)) throw new AsmError(`the emulator only has .text, .data and .bss, not "${name}"`, at);
        this.section = name; return;
      }
      case "global": case "default": case "bits": return;
      case "extern":
        for (const n of splitCommas(rest)) if (!this.externs.has(n)) {
          const addr = API + BigInt(this.externs.size) * 16n;
          this.externs.set(n, addr); this.syms.set(n, { v: addr, label: true, api: n });
        }
        return;
      case "align": case "alignb": {
        const a = this.expr(rest, at, false).c, p = this.pos[this.section];
        if (this.section !== ".text") this.pos[this.section] = (p + a - 1n) / a * a;
        return;
      }
      case "struc": this.struc = { name: rest.trim(), at: 0n }; return;
      case "endstruc":
        this.syms.set(this.struc.name + "_size", { v: this.struc.at, label: false }); this.struc = null; return;
      case "times": throw new AsmError("the browser emulator doesn't support times", at);
    }
    if (this.section !== ".text") throw new AsmError(`this instruction is in ${this.section}. Put code in section .text`, at);
    const addr = this.pos[".text"]; this.pos[".text"] += 4n;
    this.insns.push({ op: lower, text: s, args: splitCommas(rest), addr, ...at });
  }
  data(size, rest, at) {
    if (this.section === ".bss") throw new AsmError(".bss can't hold initial values. Use section .data", at);
    for (const item of splitCommas(rest)) {
      const str = /^(["'])(.*)\1$/.exec(item);
      if (str && (size === 1 || str[2].length > size)) {
        for (const ch of str[2]) { this.put(this.pos[".data"], 1, BigInt(ch.charCodeAt(0))); this.pos[".data"] += 1n; }
      } else {
        this.fixups.push({ ...at, addr: this.pos[this.section], size, text: item });
        this.pos[this.section] += BigInt(size);
      }
    }
  }
  put(addr, size, v) { for (let i = 0; i < size; i++) this.image[Number(addr - DATA) + i] = Number(U(v >> BigInt(i * 8), 8)); }

  // Evaluate an expression to constant + registers. lab counts label addresses.
  expr(text, at, regsOk) {
    const tok = text.match(/0[xX][0-9a-fA-F_]+|0[bB][01_]+|\d[0-9a-fA-F]*[hH]\b|\d+|'[^']*'|"[^"]*"|[A-Za-z_.$?@][\w.$?@]*|<<|>>|[-+*\/%&|^~()]|\S/g) || [];
    let i = 0;
    const bad = msg => { throw new AsmError(msg, at); };
    const con = v => ({ c: v, r: [], lab: 0 });
    const plain = x => { if (x.r.length || x.lab) bad(`can't do that arithmetic on a register or an address: "${text.trim()}"`); return x.c; };
    const atom = () => {
      const t = tok[i++];
      if (t === undefined) bad(text.trim() ? `"${text.trim()}" stops too early` : "a value is missing here");
      if (t === "(") { const v = or(); if (tok[i++] !== ")") bad("missing )"); return v; }
      if (t === "-") { const v = atom(); if (v.r.length) bad("a register can't be subtracted inside brackets"); return { c: -v.c, r: [], lab: -v.lab }; }
      if (t === "+") return atom();
      if (t === "~") return con(~plain(atom()));
      if (/^\d.*[hH]$/.test(t) && !/^0[xX]/.test(t)) return con(BigInt("0x" + t.slice(0, -1)));
      if (/^\d/.test(t)) return con(BigInt(t.replace(/_/g, "")));
      if (/^['"]/.test(t)) { let v = 0n; [...t.slice(1, -1)].forEach((c, k) => v |= BigInt(c.charCodeAt(0)) << BigInt(8 * k)); return con(v); }
      if (t === "$") return { c: at.addr !== undefined ? at.addr : this.pos[this.section], r: [], lab: 1 };
      const reg = REGS[t.toLowerCase()];
      if (reg) { if (!regsOk) bad(`a register (${t}) can't be used here`); return { c: 0n, r: [[reg[0], 1n, reg[1]]], lab: 0 }; }
      if (/^[A-Za-z_.?@]/.test(t)) {
        const s = this.syms.get(this.full(t, at.scope));
        if (!s) bad(`"${t}" isn't defined anywhere`);
        return { c: s.v, r: [], lab: s.label ? 1 : 0, api: s.api };
      }
      bad(`unexpected "${t}"`);
    };
    const mul = () => {
      let a = atom();
      while (["*", "/", "%"].includes(tok[i])) {
        const o = tok[i++], b = atom();
        if (o === "*") {
          const [x, k] = b.r.length ? [b, plain(a)] : [a, plain(b)];
          if (x.lab) bad("an address can't be multiplied");
          a = { c: x.c * k, r: x.r.map(([n, s, z]) => [n, s * k, z]), lab: 0 };
        } else { const d = plain(b); if (!d) bad("division by zero"); a = con(o === "/" ? plain(a) / d : plain(a) % d); }
      }
      return a;
    };
    const add = () => {
      let a = mul();
      while (tok[i] === "+" || tok[i] === "-") {
        const o = tok[i++], b = mul();
        if (o === "-" && b.r.length) bad("a register can't be subtracted inside brackets");
        a = o === "+" ? { c: a.c + b.c, r: a.r.concat(b.r), lab: a.lab + b.lab } : { c: a.c - b.c, r: a.r, lab: a.lab - b.lab };
      }
      return a;
    };
    const level = (ops, next) => () => {
      let a = next();
      while (ops[tok[i]]) { const f = ops[tok[i++]], b = next(); a = con(f(plain(a), plain(b))); }
      return a;
    };
    const shift = level({ "<<": (a, b) => a << b, ">>": (a, b) => a >> b }, add);
    const and = level({ "&": (a, b) => a & b }, shift), xor = level({ "^": (a, b) => a ^ b }, and), or = level({ "|": (a, b) => a | b }, xor);
    const v = or();
    if (i < tok.length) bad(`unexpected "${tok[i]}" in "${text.trim()}"`);
    return v;
  }
  operand(text, at) {
    let size = 0, m = /^(byte|word|dword|qword)\b\s*/i.exec(text);
    if (m) { size = SIZES[m[1].toLowerCase()]; text = text.slice(m[0].length); }
    if (/^ptr\b/i.test(text)) throw new AsmError("NASM doesn't use ptr. Write dword [x], not dword ptr [x]", at);
    const reg = REGS[text.toLowerCase()];
    if (reg) return { t: "r", i: reg[0], size: reg[1], text };
    if (text[0] === "[") {
      if (text.slice(-1) !== "]") throw new AsmError("missing ]", at);
      const e = this.expr(text.slice(1, -1), at, true);
      if (e.r.length > 2) throw new AsmError("an address can use at most two registers", at);
      if (e.r.some(r => r[2] < 32)) throw new AsmError("addresses need 64-bit registers, like rax", at);
      if (e.r.some(r => r[2] === 32)) throw new AsmError("use the 64-bit register inside brackets: rax, not eax", at);
      if (e.r.some(r => ![1n, 2n, 3n, 4n, 5n, 8n, 9n].includes(r[1]))) throw new AsmError("a register can only be scaled by 1, 2, 4 or 8", at);
      if (e.lab && e.r.length) throw new AsmError("a label plus a register won't link in a 64-bit .exe. Load the label into a register with lea first, then add the index", at);
      return { t: "m", size, regs: e.r, disp: e.c, text };
    }
    const e = this.expr(text, at, false);
    return { t: "i", v: e.c, size, lab: e.lab, api: e.api, text };
  }
  finish(n) {
    const a = n.args = n.args.map(t => this.operand(t, n)), op = n.op;
    const bad = msg => { throw new AsmError(msg, n); };
    const need = (...k) => { if (!k.includes(a.length)) bad(`${op} takes ${k.join(" or ")} operand${k[0] === 1 && k.length === 1 ? "" : "s"}, not ${a.length}`); };
    const mem = a.filter(x => x.t === "m").length;
    if (mem > 1) bad(`${op} can't use two memory operands. Load one into a register first`);
    if (/^(j|call)/.test(op)) {
      need(1); if (a[0].t === "i" && !a[0].lab) bad(`${op} needs a label`);
      if (a[0].t !== "i") { if (a[0].size && a[0].size !== 64) bad(`${op} needs a 64-bit address`); a[0].size = 64; }
      return;
    }
    if (["ret", "nop", "int3", "cdq", "cqo"].includes(op)) { need(0); return; }
    if (a[0] && a[0].t === "i" && op !== "push") bad(`the first operand of ${op} has to be a register or memory`);
    if (op === "lea") { need(2); if (a[1].t !== "m") bad("lea needs brackets around the address: lea rax, [label]"); return; }
    if (op === "push" || op === "pop") { need(1); if (!a[0].size) a[0].size = 64; if (a[0].size !== 64) bad(`${op} works on 64-bit registers here: use ${a[0].t === "r" ? NAMES64[a[0].i] : "qword"}`); return; }
    if (/^mov[sz]/.test(op)) {
      need(2); if (!a[1].size) bad("say how big the memory operand is: byte or word");
      if (a[1].size >= a[0].size) bad(`${op} copies a smaller value into a bigger register`); return;
    }
    if (["inc", "dec", "neg", "not", "mul", "div", "idiv"].includes(op) || op.startsWith("set")) {
      need(1); if (op.startsWith("set")) a[0].size = a[0].size || 8;
      if (!a[0].size) bad("operation size not specified. Write dword [x] or qword [x]"); n.size = a[0].size; return;
    }
    if (op === "imul" && a.length !== 2) {
      need(1, 2, 3);
      if (a.length === 1) { if (!a[0].size) bad("operation size not specified"); n.size = a[0].size; return; }
    } else need(2);
    const shiftOp = ["shl", "sal", "shr", "sar"].includes(op);
    let size = a[0].size || (!shiftOp && a[1].t === "r" ? a[1].size : 0) || (a[1].t === "i" ? a[1].size : 0);
    if (!size) bad("operation size not specified. Write dword [x] or qword [x]");
    n.size = size;
    if (shiftOp) { if (a[1].t === "r" && (a[1].i !== RCX || a[1].size !== 8)) bad(`${op} can only shift by a constant or by cl`); a[1].size = 8; return; }
    for (const x of a) {
      if (x.t === "i") {
        if (x.lab && !(op === "mov" && size === 64 && a[0].t === "r")) bad(`"${x.text}" without brackets is its address, and that doesn't fit here. Use [${x.text}] for the value, or lea for the address`);
        const lim = size === 64 && !(op === "mov" && a[0].t === "r") ? 32 : size;
        if (S(x.v, lim) !== x.v && U(x.v, size === 64 ? 31 : size) !== x.v && !(op === "mov" && size === 64)) bad(`${x.text} doesn't fit in ${lim} bits`);
      } else { if (!x.size) x.size = size; if (x.size !== size) bad(`the operands are different sizes: ${a.map(y => y.text).join(" and ")}`); }
    }
  }
}

/* ---------- Machine ---------- */
class Machine {
  /* options: makeCanvas(w, h), now(), onPrint(text), onWindow(window), onExit(code), entry */
  constructor(program, options) {
    this.p = program; this.o = Object.assign({ now: () => 0, makeCanvas: () => null }, options);
    this.r = new BigUint64Array(16); this.f = { c: false, z: false, s: false, o: false };
    this.image = program.image.slice(); this.stack = new Uint8Array(Number(STACK_SIZE));
    this.iv = new DataView(this.image.buffer); this.sv = new DataView(this.stack.buffer);
    this.handles = [null]; this.classes = new Map(); this.queue = []; this.timers = new Map(); this.frames = [];
    this.state = "running"; this.error = null; this.steps = 0; this.quiet = 0; this.quit = null; this.window = null; this.hits = null;
    this.t0 = this.o.now();
    for (let i = 0; i < 16; i++) this.r[i] = i === RSP ? 0n : JUNK;
    const entry = program.syms.get(this.o.entry || "start");
    if (!entry) throw new AsmError(`there's no "${this.o.entry || "start"}" label to begin at`, { line: 1, file: program.main });
    this.r[RSP] = STACK_TOP - 0x100n; this.push(FROM_START); this.rip = entry.v;
  }
  handle(obj) { this.handles.push(obj); return BigInt(0x100 + this.handles.length * 4); }
  obj(h, kind) { const i = (Number(S(h, 64)) - 0x100) / 4 - 1, x = Number.isInteger(i) ? this.handles[i] : null; return x && (!kind || x.kind === kind) ? x : null; }

  where() { const i = Number(this.rip - TEXT) / 4; return this.p.insns[i]; }
  fault(msg, at) { const e = new AsmError(msg, at || this.last); this.error = e; this.state = "fault"; throw e; }
  mem(addr, size, why) {
    addr = U(addr, 64);
    if (addr >= DATA && addr + BigInt(size) <= IMAGE_END) return [this.iv, Number(addr - DATA)];
    if (addr >= STACK_TOP - STACK_SIZE && addr + BigInt(size) <= STACK_TOP) return [this.sv, Number(addr - (STACK_TOP - STACK_SIZE))];
    this.fault(`access violation: tried to ${why} address ${hex(addr)}, which isn't memory this program owns`);
  }
  load(addr, bits) {
    const [v, o] = this.mem(addr, bits / 8, "read");
    return bits === 64 ? v.getBigUint64(o, true) : BigInt(bits === 32 ? v.getUint32(o, true) : bits === 16 ? v.getUint16(o, true) : v.getUint8(o));
  }
  store(addr, bits, x) {
    const [v, o] = this.mem(addr, bits / 8, "write to"); x = U(x, bits);
    if (bits === 64) v.setBigUint64(o, x, true); else if (bits === 32) v.setUint32(o, Number(x), true);
    else if (bits === 16) v.setUint16(o, Number(x), true); else v.setUint8(o, Number(x));
  }
  i32(addr) { return Number(S(this.load(addr, 32), 32)); }
  text(addr, len) { let s = ""; for (let i = 0; i < (len === undefined ? 4096 : len); i++) { const c = this.load(addr + BigInt(i), 8); if (len === undefined && !c) break; s += String.fromCharCode(Number(c)); } return s; }
  peek(label, bits, index) { const s = this.p.syms.get(label); return Number(this.load(s.v + BigInt((index || 0) * (bits || 32) / 8), bits || 32)); }
  push(v) { this.r[RSP] -= 8n; this.store(this.r[RSP], 64, v); }
  pop() { const v = this.load(this.r[RSP], 64); this.r[RSP] += 8n; return v; }
  ea(m) { let a = m.disp; for (const [i, k] of m.regs) a += this.r[i] * k; return U(a, 64); }
  get(x, bits) { return x.t === "r" ? U(this.r[x.i], x.size) : x.t === "m" ? this.load(this.ea(x), x.size || bits) : U(x.v, bits); }
  set(x, v) {
    if (x.t === "m") return this.store(this.ea(x), x.size, v);
    if (x.size >= 32) this.r[x.i] = U(v, x.size);                 // 32-bit writes clear the top half
    else { const m = (1n << BigInt(x.size)) - 1n; this.r[x.i] = (this.r[x.i] & ~m) | (v & m); }
  }
  zs(v, bits) { v = U(v, bits); this.f.z = v === 0n; this.f.s = (v >> BigInt(bits - 1)) === 1n; return v; }
  sub(a, b, bits) { const v = this.zs(a - b, bits); this.f.c = a < b; this.f.o = S(a, bits) - S(b, bits) !== S(v, bits); return v; }
  add(a, b, bits) { const v = this.zs(a + b, bits); this.f.c = a + b !== v; this.f.o = S(a, bits) + S(b, bits) !== S(v, bits); return v; }

  step() {
    if (this.state !== "running") return;
    if (this.rip === FROM_WNDPROC || this.rip === FROM_START || (this.rip >= API && this.rip < API + BigInt(this.p.externs.size) * 16n)) return this.hostStep();
    const n = this.where();
    if (!n || n.addr !== this.rip) {
      this.fault(this.last && this.last.op === "ret"
        ? `ret jumped to ${hex(this.rip)}, which isn't code. rsp probably wasn't put back where it started before this ret`
        : this.rip === 0n ? "jumped to address 0. A function address is probably missing"
        : this.rip >= TEXT && this.rip < DATA ? "ran past the end of the code. Something is missing a ret or a jump"
        : `jumped to ${hex(this.rip)}, which isn't code`);
    }
    this.last = n; this.steps++; this.quiet++;
    if (this.hits && n.file === this.p.main) this.hits.add(n.line);
    this.rip += 4n;
    this.exec(n);
  }
  exec(n) {
    const a = n.args, op = n.op, z = n.size, f = this.f;
    switch (op) {
      case "mov": this.set(a[0], this.get(a[1], z)); return;
      case "movzx": this.set(a[0], this.get(a[1])); return;
      case "movsx": case "movsxd": this.set(a[0], S(this.get(a[1]), a[1].size)); return;
      case "lea": this.set(a[0], this.ea(a[1])); return;
      case "add": this.set(a[0], this.add(this.get(a[0], z), this.get(a[1], z), z)); return;
      case "sub": this.set(a[0], this.sub(this.get(a[0], z), this.get(a[1], z), z)); return;
      case "cmp": this.sub(this.get(a[0], z), this.get(a[1], z), z); return;
      case "inc": { const c = f.c; this.set(a[0], this.add(this.get(a[0]), 1n, z)); f.c = c; return; }
      case "dec": { const c = f.c; this.set(a[0], this.sub(this.get(a[0]), 1n, z)); f.c = c; return; }
      case "neg": this.set(a[0], this.sub(0n, this.get(a[0]), z)); return;
      case "not": this.set(a[0], ~this.get(a[0])); return;
      case "and": case "or": case "xor": case "test": {
        const x = this.get(a[0], z), y = this.get(a[1], z), v = this.zs(op === "or" ? x | y : op === "xor" ? x ^ y : x & y, z);
        f.c = f.o = false; if (op !== "test") this.set(a[0], v); return;
      }
      case "shl": case "sal": case "shr": case "sar": {
        const k = this.get(a[1], 8) & (z === 64 ? 63n : 31n), x = this.get(a[0]); if (!k) return;
        const v = op === "shr" ? x >> k : op === "sar" ? S(x, z) >> k : x << k;
        f.c = op === "shr" || op === "sar" ? ((x >> (k - 1n)) & 1n) === 1n : ((x >> (BigInt(z) - k)) & 1n) === 1n;
        this.set(a[0], this.zs(v, z)); f.o = false; return;
      }
      case "imul": {
        if (a.length === 1) { const v = S(this.get({ t: "r", i: RAX, size: z }), z) * S(this.get(a[0]), z); this.wide(v, z); f.c = f.o = S(v, z) !== v; return; }
        const x = a[a.length - 2], y = a[a.length - 1], v = S(this.get(x, z), z) * S(this.get(y, z), z);
        this.zs(v, z); f.c = f.o = S(v, z) !== v; this.set(a[0], v); return;
      }
      case "mul": { const v = this.get({ t: "r", i: RAX, size: z }) * this.get(a[0]); this.wide(v, z); f.c = f.o = v >> BigInt(z) !== 0n; return; }
      case "div": case "idiv": {
        const d = this.get(a[0]), hi = U(this.r[RDX], z), top = (hi << BigInt(z)) | U(this.r[RAX], z);
        if (!d) this.fault("divided by zero");
        const sg = op === "idiv", N = sg ? S(top, 2 * z) : top, D = sg ? S(d, z) : d, q = N / D;
        if (sg ? S(q, z) !== q : U(q, z) !== q) this.fault(`${op} overflowed: the answer doesn't fit. ${z === 32 ? "edx" : "rdx"} was ${hex(hi)}, and it's the top half of the number being divided. Did you forget to ${sg ? "sign-extend with cdq" : "zero it"}?`);
        this.set({ t: "r", i: RAX, size: z }, q); this.set({ t: "r", i: RDX, size: z }, N % D); return;
      }
      case "cdq": this.set({ t: "r", i: RDX, size: 32 }, S(this.r[RAX], 32) < 0n ? -1n : 0n); return;
      case "cqo": this.r[RDX] = S(this.r[RAX], 64) < 0n ? U(-1n, 64) : 0n; return;
      case "xchg": { const x = this.get(a[0], z), y = this.get(a[1], z); this.set(a[0], y); this.set(a[1], x); return; }
      case "push": this.push(a[0].t === "i" ? U(S(a[0].v, 32), 64) : this.get(a[0])); return;
      case "pop": this.set(a[0], this.pop()); return;
      case "jmp": this.rip = this.get(a[0], 64); return;
      case "call": { const t = this.get(a[0], 64); this.push(this.rip); this.rip = t; return; }
      case "ret": this.rip = this.pop(); return;
      case "nop": return;
      case "int3": this.fault("hit int3, the breakpoint that marks code that should never run");
    }
    if (op[0] === "j") { if (CC[op.slice(1)](f)) this.rip = a[0].v; return; }
    if (op.startsWith("cmov")) { const v = this.get(a[1], z); this.set(a[0], CC[op.slice(4)](f) ? v : this.get(a[0], z)); return; }
    if (op.startsWith("set")) this.set(a[0], CC[op.slice(3)](f) ? 1n : 0n);
  }
  wide(v, z) { this.set({ t: "r", i: RAX, size: z }, U(v, z)); this.set({ t: "r", i: RDX, size: z }, U(v >> BigInt(z), z)); }

  /* ----- The Windows side ----- */
  hostStep() {
    if (this.rip === FROM_START) return this.exit(Number(S(this.r[RAX], 32)));
    if (this.rip === FROM_WNDPROC) {
      const fr = this.frames.pop();
      if (this.r[RSP] !== fr.sp - 40n) this.fault("WndProc returned with rsp in the wrong place. Every path needs to undo its sub rsp");
      KEPT.forEach((k, i) => { if (this.r[k] !== fr.kept[i]) this.fault(`WndProc changed ${NAMES64[k]} and didn't restore it. Its caller is allowed to rely on that register`); });
      this.r[RSP] = fr.sp;
      return this.answer(fr.done(this.r[RAX]));
    }
    const name = [...this.p.externs.keys()][Number(this.rip - API) / 16], fn = APIS[name];
    if (!fn) this.fault(`the browser emulator doesn't have ${name}. It only covers the functions these lessons use`);
    if (this.r[RSP] % 16n !== 8n) this.fault(`rsp isn't a multiple of 16 at the call to ${name}. It's off by 8, so reserve 8 more bytes (or 8 fewer). Windows may crash here, or somewhere confusing later`);
    this.answer(fn.call(this, n => n < 4 ? this.r[[RCX, RDX, R8, R9][n]] : this.load(this.r[RSP] + BigInt(8 + n * 8), 64)));
  }
  // result: a value, "wait" (try again later), or undefined (a callback started, or exited)
  answer(v) {
    if (v === "wait") { this.state = "waiting"; this.quiet = 0; return; }
    if (v === undefined) return;
    this.rip = this.pop(); this.r[RAX] = U(BigInt(v), 64);
    for (const i of WIPED) this.r[i] = JUNK;                       // Windows may wipe these,
    for (let i = 0n; i < 4n; i++) this.store(this.r[RSP] + i * 8n, 64, JUNK); // and the shadow space
  }
  callWndProc(proc, hwnd, msg, w, l, done) {
    this.frames.push({ sp: this.r[RSP], kept: KEPT.map(k => this.r[k]), done });
    this.r[RSP] -= 40n; this.push(FROM_WNDPROC);
    this.r[RCX] = BigInt(hwnd); this.r[RDX] = BigInt(msg); this.r[R8] = BigInt(w); this.r[R9] = BigInt(l);
    this.rip = proc;
  }
  exit(code) { this.exitCode = code; this.state = "exited"; if (this.window) this.window.open = false; if (this.o.onExit) this.o.onExit(code); }
  post(msg, w) { if (this.window && this.window.open) this.queue.push([this.window.h, BigInt(msg), BigInt(w || 0), 0n]); }
  destroy() {
    const w = this.window; if (!w || !w.open) return 0;
    w.open = false; this.timers.clear();
    this.callWndProc(w.cls.proc, w.h, 2, 0, 0, () => 0);
  }
  now() { return this.o.now() - this.t0; }
  nextMessage() {
    if (this.queue.length) return this.queue.shift();
    if (this.quit !== null) return "quit";
    const w = this.window; if (!w || !w.open) return null;
    if (w.dirty) return [w.h, 15n, 0n, 0n];
    for (const [id, t] of this.timers) if (this.now() >= t.next) { t.next = this.now() + t.ms; return [w.h, 0x113n, id, 0n]; }
    return null;
  }
  // Call one function by itself, then put everything back. Used by the checks.
  callFunction(label, regs, budget) {
    const s = this.p.syms.get(label); if (!s) throw new AsmError(`there's no ${label} function`, this.last);
    const saved = [this.r.slice(), this.rip, this.state, this.quiet];
    this.r[RSP] = this.r[RSP] / 16n * 16n - 0x400n; this.push(FROM_CALL); this.rip = s.v; this.state = "running";
    for (const i of [RAX, ...WIPED]) this.r[i] = JUNK;              // no lucky zeros
    for (const k in regs || {}) this.r[REGS[k][0]] = U(BigInt(regs[k]), 64);
    for (let i = 0; this.rip !== FROM_CALL; i++) {
      if (i > (budget || 1e6)) this.fault(`${label} never returned. It's probably an infinite loop`, s);
      this.step();
    }
    const out = this.r.slice(); [this.r, this.rip, this.state, this.quiet] = saved; return out;
  }
  // Run for up to `budget` instructions, or until it waits for a message.
  run(budget) {
    if (this.state === "waiting") this.state = "running";
    try {
      for (let i = 0; i < budget && this.state === "running"; i++) this.step();
      if (this.quiet > 3e7) this.fault("this has been running for 30 million instructions without waiting for a message. It's probably an infinite loop");
    } catch (e) { if (!(e instanceof AsmError)) throw e; this.error = e; this.state = "fault"; }
    return this.state;
  }
  ctx(h) { const d = this.obj(h, "dc"); return d && (d.window ? this.window.ctx : d.bitmap && d.bitmap.ctx); }
  fill(h, l, t, r, b, brush) {
    const c = this.ctx(h), br = this.obj(brush, "brush"); if (!c || !br) return 0;
    c.fillStyle = css(br.color); if (r > l && b > t) c.fillRect(l, t, r - l, b - t); return 1;
  }
  drawText(h, s, x, y, how) {
    const d = this.obj(h, "dc"), c = this.ctx(h); if (!c) return 0;
    const ft = d.font || { h: 16, w: 400 };
    c.font = `${ft.w} ${Math.round(ft.h * 0.75)}px "Segoe UI", system-ui, sans-serif`; c.fillStyle = css(d.color || 0);
    c.textAlign = how ? "center" : "left"; c.textBaseline = "middle"; c.fillText(s, x, how ? y : y + ft.h / 2); return 1;
  }
}
const css = c => `rgb(${c & 255},${(c >> 8) & 255},${(c >> 16) & 255})`;   // COLORREF is 0x00BBGGRR
const int = v => Number(S(v, 32));

const APIS = {
  ExitProcess(a) { this.exit(int(a(0))); },
  GetModuleHandleA() { return 0x140000000n; },
  LoadCursorA() { return this.handle({ kind: "cursor" }); },
  GetTickCount() { return BigInt(Math.floor(this.o.tickBase !== undefined ? this.o.tickBase + this.now() : this.o.now())) & 0xffffffffn; },
  RegisterClassExA(a) {
    const p = a(0), q = o => this.load(p + BigInt(o), 64);
    if (this.load(p, 32) !== 80n || !q(64)) return 0;
    const name = this.text(q(64)); if (this.classes.has(name)) return 0;
    this.classes.set(name, { proc: q(8), brush: q(48) }); return 0xc001;
  },
  AdjustWindowRectEx(a) { const p = a(0); [[0, -8], [4, -31], [8, 8], [12, 8]].forEach(([o, d]) => this.store(p + BigInt(o), 32, BigInt(this.i32(p + BigInt(o)) + d))); return 1; },
  CreateWindowExA(a) {
    const cls = a(1) && this.classes.get(this.text(a(1))); if (!cls) return 0;
    const w = Math.max(1, Math.min(2000, int(a(6)) - 16)), h = Math.max(1, Math.min(2000, int(a(7)) - 39));
    const canvas = this.o.makeCanvas(w, h), title = a(2) ? this.text(a(2)) : "";
    const win = this.window = { cls, title, w, height: h, canvas, ctx: canvas && canvas.getContext("2d"), open: true, dirty: true, erase: true, visible: !!(a(3) & 0x10000000n) };
    win.h = this.handle({ kind: "window" }); win.dc = this.handle({ kind: "dc", window: true });
    this.callWndProc(cls.proc, win.h, 0x81, 0, 0, ok => {          // WM_NCCREATE
      if (!ok) { win.open = false; return 0; }
      this.callWndProc(cls.proc, win.h, 1, 0, 0, r => {            // WM_CREATE
        if (S(r, 32) === -1n) { win.open = false; return 0; }
        if (this.o.onWindow) this.o.onWindow(win);
        return win.h;
      });
    });
  },
  DefWindowProcA(a) {
    const w = this.window, m = Number(a(1));
    if (m === 0x81) return 1;
    if (m === 0x14) { this.fill(a(2), 0, 0, w.w, w.height, w.cls.brush); return w.cls.brush ? 1 : 0; }
    if (m === 0x10) return this.destroy();
    if (m === 15) { w.dirty = false; }
    return 0;
  },
  GetMessageA(a) {
    const m = this.nextMessage(); if (m === null) return "wait";
    const p = a(0), [h, id, w] = m === "quit" ? [0n, 0x12n, BigInt(this.quit)] : m;
    this.store(p, 64, h); this.store(p + 8n, 32, id); this.store(p + 16n, 64, w); this.store(p + 24n, 64, 0n); this.quiet = 0;
    if (this.o.onMessage) this.o.onMessage(Number(id), Number(w));
    return m === "quit" ? 0 : 1;
  },
  TranslateMessage() { return 0; },
  DispatchMessageA(a) {
    const p = a(0), h = this.load(p, 64), w = this.window; if (!w || h !== w.h) return 0;
    this.callWndProc(w.cls.proc, h, this.load(p + 8n, 32), this.load(p + 16n, 64), this.load(p + 24n, 64), r => r);
  },
  PostQuitMessage(a) { this.quit = int(a(0)); return 0; },
  SetTimer(a) { const ms = Math.max(10, int(a(2))); this.timers.set(a(1), { ms, next: this.now() + ms }); return a(1) || 1; },
  KillTimer(a) { return this.timers.delete(a(1)) ? 1 : 0; },
  InvalidateRect(a) { const w = this.window; if (!w) return 0; w.dirty = true; if (int(a(2))) w.erase = true; return 1; },
  BeginPaint(a) {
    const p = a(1), w = this.window; if (!w || a(0) !== w.h) return 0;
    const finish = left => {
      [[0, 64, w.dc], [8, 32, left], [12, 32, 0], [16, 32, 0], [20, 32, w.w], [24, 32, w.height]].forEach(([o, b, v]) => this.store(p + BigInt(o), b, BigInt(v)));
      w.dirty = w.erase = false; return w.dc;
    };
    if (!w.erase) return finish(0);
    this.callWndProc(w.cls.proc, w.h, 0x14, w.dc, 0, r => finish(r ? 0 : 1)); // WM_ERASEBKGND
  },
  EndPaint() { return 1; },
  GetDC() { return this.window ? this.window.dc : 0; },
  ReleaseDC() { return 1; },
  CreateSolidBrush(a) { return this.handle({ kind: "brush", color: Number(a(0) & 0xffffffn) }); },
  FillRect(a) { const p = a(1); return this.fill(a(0), this.i32(p), this.i32(p + 4n), this.i32(p + 8n), this.i32(p + 12n), a(2)); },
  CreateCompatibleDC() { return this.handle({ kind: "dc", bitmap: null }); },
  CreateCompatibleBitmap(a) { const c = this.o.makeCanvas(int(a(1)), int(a(2))); return this.handle({ kind: "bitmap", canvas: c, ctx: c && c.getContext("2d") }); },
  SelectObject(a) {
    const d = this.obj(a(0), "dc"), x = this.obj(a(1)); if (!d || !x || !["bitmap", "font", "brush"].includes(x.kind)) return 0;
    const slot = x.kind, old = d[slot + "H"]; d[slot] = x; d[slot + "H"] = a(1); return old || 1;
  },
  DeleteObject() { return 1; }, DeleteDC() { return 1; },
  CreateFontA(a) { return this.handle({ kind: "font", h: Math.abs(int(a(0))) || 16, w: int(a(4)) || 400 }); },
  SetBkMode() { return 2; },
  SetTextColor(a) { const d = this.obj(a(0), "dc"); if (!d) return 0xffffffffn; const o = d.color || 0; d.color = Number(a(1) & 0xffffffn); return o; },
  TextOutA(a) { return this.drawText(a(0), this.text(a(3), int(a(4))), int(a(1)), int(a(2))); },
  DrawTextA(a) {
    const p = a(3), n = int(a(2)), s = this.text(a(1), n < 0 ? undefined : n), k = int(a(4)), [l, t, r, b] = [0n, 4n, 8n, 12n].map(o => this.i32(p + o));
    return k & 1 ? this.drawText(a(0), s, (l + r) / 2, (t + b) / 2, true) : this.drawText(a(0), s, l, t);
  },
  BitBlt(a) {
    const d = this.ctx(a(0)), s = this.obj(a(5), "dc"); if (!d || !s || int(a(8)) !== 0xcc0020) return 0;
    const src = s.window ? this.window.canvas : s.bitmap && s.bitmap.canvas; if (!src) return 0;
    const [x, y, w, h] = [1, 2, 3, 4].map(i => int(a(i))); if (w > 0 && h > 0) d.drawImage(src, int(a(6)), int(a(7)), w, h, x, y, w, h); return 1;
  },
  GetStdHandle() { return 7; },
  WriteFile(a) { const n = int(a(2)); if (this.o.onPrint) this.o.onPrint(this.text(a(1), n)); if (a(3)) this.store(a(3), 32, BigInt(n)); return 1; },
  wsprintfA(a) {
    let k = 2; const s = this.text(a(1)).replace(/%([duxXs%])/g, (_, c) => c === "%" ? "%" : c === "s" ? this.text(a(k++)) : c === "d" ? S(a(k++), 32) : U(a(k++), 32).toString(c === "u" ? 10 : 16));
    [...s + "\0"].forEach((c, i) => this.store(a(0) + BigInt(i), 8, BigInt(c.charCodeAt(0)))); return s.length;
  }
};

const api = { Program, Machine, AsmError, REGS, NAMES64, OPS, hex, U, S, TEXT, assemble: (s, inc, name) => new Program(s, inc, name) };
if (typeof module !== "undefined" && module.exports) module.exports = api; else root.AsmEmu = api;
})(typeof window !== "undefined" ? window : globalThis);
