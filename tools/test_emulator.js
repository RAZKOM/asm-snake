// Runs every lesson in the browser emulator, without a browser.
// Usage: node tools/test_emulator.js
const fs = require("fs"), path = require("path"), assert = require("assert");
const root = path.join(__dirname, ".."), emu = require("../site/emu.js");
const inc = Object.fromEntries(fs.readdirSync(root + "/inc").map(f => [f, fs.readFileSync(`${root}/inc/${f}`, "utf8")]));
const src = (l, k) => fs.readFileSync(`${root}/lessons/${l}/${k}.asm`, "utf8");
const checks = require("../site/checks.js");
const boot = source => checks.boot(source, inc);
const L = fs.readdirSync(root + "/lessons").sort();
const tests = {
  "00 solution passes, exercise fails all": () => {
    let g = boot(src(L[0], "solution")); g.go(); assert.equal(g.m.exitCode, 0, g.out()); assert.match(g.out(), /6 of 6/);
    g = boot(src(L[0], "exercise")); g.go(); assert.equal(g.m.exitCode, 6); assert.match(g.out(), /0 of 6/);
  },
  "01 exits with 42": () => { const g = boot(src(L[1], "solution")); g.go(); assert.equal(g.m.exitCode, 42); },
  "02 closes cleanly": () => { const g = boot(src(L[2], "solution")); assert.equal(g.go(), "waiting"); g.m.post(0x10); assert.equal(g.go(), "exited"); assert.equal(g.m.exitCode, 0); },
  "03 draws the cell": () => { const g = boot(src(L[3], "solution")); g.go(); assert.deepEqual([g.m.window.w, g.m.window.height], [640, 480]); assert.deepEqual(g.log.filter(e => e[1] !== "text").at(-1).slice(1), ["rgb(64,208,96)", 320, 224, 32, 32]); },
  "04 moves, steers and wraps": () => {
    const g = boot(src(L[4], "solution")), at = () => [g.m.peek("cell_x"), g.m.peek("cell_y")];
    g.go(); g.tick(140); assert.deepEqual(at(), [11, 7]);
    for (let i = 0; i < 9; i++) g.tick(140); assert.deepEqual(at(), [0, 7]);
    g.key(0x26); for (let i = 0; i < 8; i++) g.tick(140); assert.deepEqual(at(), [0, 14]);
    g.key(0x25); g.tick(140); assert.deepEqual(at(), [19, 14]);
    g.key(0x41); g.key(0x20); g.tick(140); assert.deepEqual(at(), [18, 14]);
  },
  "05 body follows the head": () => {
    const g = boot(src(L[5], "solution")); g.go(); g.key(0x28); for (let i = 0; i < 600; i++) g.tick(140);
    assert.equal(g.m.peek("head"), (2 + 600) & 511);
    const c = [0, 1, 2].map(i => g.m.peek("snake", 16, (g.m.peek("head") - i) & 511)); assert.deepEqual(c, [7, 6, 5].map(y => y * 20 + 10));
  },
  "06 eats and grows": () => {
    const g = boot(src(L[6], "solution")); g.go(); let ate = 0;
    for (let i = 0; i < 4000 && ate < 12; i++) { const n = g.m.peek("length"); steer(g); g.tick(140); if (g.m.peek("length") > n) ate++; }
    assert.equal(ate, 12);
  },
  "07 walls, U-turns, restart": () => {
    const g = boot(src(L[7], "solution")); g.go();
    g.key(0x25); g.tick(140); assert.equal(g.m.peek("dead"), 0, "U-turn ignored");
    g.key(0x26); g.key(0x25); g.tick(140); assert.equal(g.m.peek("dir"), 1, "fast up, left goes up");
    for (let i = 0; i < 10; i++) g.tick(140); assert.equal(g.m.peek("dead"), 1);
    g.key(0x20); assert.equal(g.m.peek("dead"), 0); assert.equal(g.m.peek("length"), 3);
  },
  "07 biting yourself, but not the tail you're chasing": () => {
    for (const [len, dies] of [[4, 0], [5, 1]]) {
      const g = boot(src(L[7], "solution")); g.go(); poke(g, "length", len); poke(g, "food", 0);
      for (let i = 0; i < 5; i++) g.tick(140); // let the ring fill with real cells
      for (const k of [0x26, 0x25, 0x28]) { g.key(k); g.tick(140); }
      g.key(0x27); g.tick(140); assert.equal(g.m.peek("dead"), dies, `length ${len}`);
    }
  },
  "08 a long game: score, speed, win": () => {
    const g = boot(src(L[8], "solution")); g.go(); let max = 0;
    // Follow a path that visits every cell, so the board really fills up.
    for (let i = 0; i < 90000 && !g.m.peek("dead"); i++) { const x = headXY(g); g.key(tour(x[0], x[1])); g.tick([...g.m.timers.values()][0].ms); max = Math.max(max, g.m.peek("length")); }
    assert.equal(max, 300); assert.equal(g.m.peek("food") | 0, -1); assert.equal([...g.m.timers.values()][0].ms, 60);
    const texts = g.log.filter(e => e[1] === "text").map(e => e[2]); assert.ok(texts.includes("297") && texts.includes("You filled the board!"));
    assert.ok(g.log.some(e => e[1] === "blit"));
  },
  "per-TODO checks: solutions pass all, exercises fail every TODO": () => {
    for (const l of L.slice(1)) {
      for (const r of checks.run(l, src(l, "solution"), inc)) assert.ok(r.ok, `${l} solution: ${r.name}: ${r.why}`);
      const ex = checks.run(l, src(l, "exercise"), inc), n = (src(l, "exercise").match(/--- TODO/g) || []).length;
      for (let t = 1; t <= n; t++) if (!(l === "01-exit" && t === 1)) assert.ok(ex.some(r => r.todo === t && !r.ok), `${l} TODO ${t} looks done before it's written`);
    }
  },
  "forgetting to zero edx fails the stage 4 check": () => {
    const s = src(L[4], "solution").replace("    add     eax, GRID_W\n    xor     edx, edx", "    add     eax, GRID_W");
    assert.ok(checks.run(L[4], s, inc).some(r => r.todo === 4 && /edx/.test(r.why)));
  },
  "every exercise assembles, and only 01 crashes unfilled": () => {
    for (const l of L) { const g = boot(src(l, "exercise")); try { g.go(); for (let i = 0; i < 60; i++) g.tick(140); } catch (e) { assert.ok(/^0[12]/.test(l), `${l}: ${e.message}`); console.log(`     ${l} unfilled: ${e.message}`); } }
  },
  "mistakes get useful messages": () => {
    const s1 = src(L[1], "solution"), s4 = src(L[4], "solution"), s0 = src(L[0], "solution");
    const bad = (s, re) => assert.throws(() => { const g = boot(s); g.go(); for (let i = 0; i < 5; i++) g.tick(140); }, e => re.test(e.message) || (console.log(e.message), false));
    bad(s1.replace("sub     rsp, 40", "sub     rsp, 32"), /multiple of 16.*ExitProcess/);
    bad(s1.replace("    mov     ecx, 42", "    movv    ecx, 42"), /isn't an instruction/);
    bad(s4.replace("[r10 + rax*8]", "[dir_table + rax*8]"), /won't link/);
    bad(s4.replace("    add     eax, GRID_W\n    xor     edx, edx", "    add     eax, GRID_W"), /edx was/);
    bad(s4.replace("    add     rsp, 40\n    ret\n\n; rcx = hwnd", "    ret\n\n; rcx = hwnd"), /rsp probably/);
    bad(s0.replace("mov     eax, ecx", "mov     eax, rcx"), /different sizes/);
    bad(s4.replace("mov     r8d, TICK_MS", "mov     r8d, TICKMS"), /TICKMS.*isn't defined/);
  }
};
const headXY = g => { const c = g.m.peek("snake", 16, g.m.peek("head")); return [c % 20, Math.floor(c / 20)]; };
const poke = (g, name, v) => g.m.store(g.m.p.syms.get(name).v, 32, BigInt(v));
function steer(g) { const [x, y] = headXY(g), f = g.m.peek("food"), fx = f % 20, fy = Math.floor(f / 20); g.key(fx !== x ? (fx > x ? 0x27 : 0x25) : fy > y ? 0x28 : 0x26); }
// A loop over all 20x15 cells: along row 0, then up and down columns.
function tour(x, y) { if (y === 0 && x > 0) return 0x25; if (x % 2 === 0) return y < 14 ? 0x28 : 0x27; if (x === 19) return 0x26; return y > 1 ? 0x26 : 0x27; }
let failed = 0;
for (const [name, fn] of Object.entries(tests)) { try { fn(); console.log("ok   " + name); } catch (e) { failed++; console.log("FAIL " + name + "\n     " + (process.env.TRACE ? e.stack : e.message)); } }
process.exit(failed);
