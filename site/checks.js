/* One small test per TODO, run in the emulator without showing a window.
 * The lesson pages use these, and so does tools/test_emulator.js. */
(function (root) {
"use strict";
const E = typeof require === "function" && typeof module !== "undefined" ? require("./emu.js") : root.AsmEmu;
const LEFT = 0x25, UP = 0x26, RIGHT = 0x27, DOWN = 0x28, SPACE = 0x20, GREEN = "rgb(64,208,96)";

// Start a program with a fake clock and a canvas that only takes notes.
function boot(source, includes, options) {
  let now = 1000, out = "", canvases = 0; const log = [];
  const makeCanvas = (width, height) => {
    const id = canvases++, note = (...a) => log.push([id, ...a]);
    const ctx = { fillRect(...a) { note(this.fillStyle, ...a); }, fillText(s) { note("text", s); }, drawImage() { note("blit"); } };
    return { width, height, getContext: () => ctx };
  };
  const m = new E.Machine(E.assemble(source, includes, "main.asm"), { now: () => now, makeCanvas, onPrint: s => out += s, ...options });
  const go = () => { let s, n = 0; do { s = m.run(100000); if (++n > 60) m.fault("this never finishes. It's probably an infinite loop"); } while (s === "running"); if (s === "fault") throw m.error; return s; };
  const g = {
    m, log, go, out: () => out,
    tick(ms) { now += ms || 140; return go(); },
    key(k) { m.post(0x100, k); return go(); },
    peek: (n, bits, i) => m.peek(n, bits, i),
    poke(n, v, bits, i) { const b = bits || 32; m.store(m.p.syms.get(n).v + BigInt((i || 0) * b / 8), b, BigInt(v)); },
    call: (n, regs) => m.callFunction(n, regs),
    timer: () => { const t = m.timers.get(1n); return t && t.ms; },
    head() { const c = m.peek("snake", 16, m.peek("head")); return [c % 20, Math.floor(c / 20)]; },
    // Lay out a snake from tail to head, facing a direction.
    lay(cells, dir) { cells.forEach((c, i) => g.poke("snake", c, 16, i)); g.poke("head", cells.length - 1); g.poke("length", cells.length); g.poke("dir", dir); if (m.p.syms.has("next_dir")) g.poke("next_dir", dir); }
  };
  return g;
}
const u32 = v => Number(BigInt.asUintN(32, v));
const cell = (x, y) => y * 20 + x;

// Each check returns true, or a sentence saying what went wrong.
const CHECKS = {
  "01-exit": [
    [2, "Exits with code 42", g => { g.go(); return g.m.exitCode === 42 || `it exited with ${g.m.exitCode}`; }]
  ],
  "02-window": [
    [1, "A window opens", g => { g.go(); return !!(g.m.window && g.m.window.visible) || "no window appeared"; }],
    [2, "It stays open, waiting for messages", g => g.go() === "waiting" || "the program ended right away"],
    [3, "Closing it ends the program", g => { if (g.go() !== "waiting") return "it needs a working message loop first"; g.m.post(0x10); return g.go() === "exited" || "the window closed, but the program is still running"; }]
  ],
  "03-rectangle": [
    [1, "cell_rect is 320, 224, 352, 256", g => { g.go(); const r = [0, 1, 2, 3].map(i => g.peek("cell_rect", 32, i)); return r.join() === "320,224,352,256" || `it's ${r.join(", ")}`; }],
    [2, "Something green gets drawn", g => { g.go(); return g.log.some(e => e[1] === GREEN) || "FillRect was never called with the snake's brush"; }]
  ],
  "04-movement": [
    [1, "A timer fires every 140 ms", g => { g.go(); return g.timer() === 140 || (g.timer() ? `it's set to ${g.timer()} ms` : "no timer with ID 1 was set"); }],
    [2, "Arrow keys set the direction", g => { g.go(); for (const [k, d] of [[UP, 1], [LEFT, 0], [DOWN, 3], [RIGHT, 2]]) { g.key(k); if (g.peek("dir") !== d) return `key 0x${k.toString(16)} should give ${d}, but dir is ${g.peek("dir")}`; } return true; }],
    [2, "Other keys are ignored", g => { g.go(); g.poke("dir", 1); for (const k of [0x41, SPACE, 0x24, 0x29]) { g.key(k); if (g.peek("dir") !== 1) return `key 0x${k.toString(16)} changed dir to ${g.peek("dir")}`; } return true; }],
    [3, "Moves the right way for each direction", g => { g.go(); for (const [d, x, y] of [[0, 9, 7], [1, 10, 6], [2, 11, 7], [3, 10, 8]]) { g.poke("cell_x", 10); g.poke("cell_y", 7); g.poke("dir", d); g.call("tick"); if (g.peek("cell_x") !== x || g.peek("cell_y") !== y) return `direction ${d} from 10, 7 went to ${g.peek("cell_x")}, ${g.peek("cell_y")}`; } return true; }],
    [4, "Wraps at all four edges", g => { g.go(); for (const [d, x, y, nx, ny] of [[0, 0, 7, 19, 7], [2, 19, 7, 0, 7], [1, 10, 0, 10, 14], [3, 10, 14, 10, 0]]) { g.poke("cell_x", x); g.poke("cell_y", y); g.poke("dir", d); g.call("tick"); if (g.peek("cell_x") !== nx || g.peek("cell_y") !== ny) return `direction ${d} from ${x}, ${y} went to ${g.peek("cell_x")}, ${g.peek("cell_y")}`; } return true; }]
  ],
  "05-body": [
    [1, "Cell 151 unpacks to x = 11, y = 7", g => { g.go(); const r = g.call("cell_to_xy", { rax: 151 }), x = u32(r[2]), y = u32(r[0]); return (x === 11 && y === 7) || `got x = ${x}, y = ${y}`; }],
    [2, "The new head goes in the next slot", g => { g.go(); g.call("tick"); if (g.peek("head") !== 3) return `head is ${g.peek("head")}, not 3`; return g.peek("snake", 16, 3) === 151 || `slot 3 holds ${g.peek("snake", 16, 3)}, not 151`; }],
    [2, "The head index wraps from 511 to 0", g => { g.go(); g.poke("snake", 150, 16, 511); g.poke("head", 511); g.call("tick"); return g.peek("head") === 0 || `head became ${g.peek("head")}`; }],
    [3, "All three segments are drawn", g => { g.go(); g.log.length = 0; g.call("draw_snake"); const x = g.log.filter(e => e[1] === GREEN).map(e => (e[2] - 1) / 32 + "," + (e[3] - 1) / 32); return x.join(" ") === "10,7 9,7 8,7" || `drew cells ${x.join(" and ") || "nowhere"}`; }]
  ],
  "06-food": [
    [1, "From 1, the next number is 270369", g => { g.go(); g.poke("rng_state", 1); const v = u32(g.call("next_random")[0]); return v === 270369 || `got ${v}`; }],
    [2, "Food lands on the board, never on the snake", g => {
      g.go(); const body = []; for (let i = 0; i < 150; i++) body.push(i * 2); g.lay(body, 2); const seen = new Set();
      for (let i = 0; i < 200; i++) { g.poke("rng_state", i * 7919 + 1); g.call("place_food"); const f = g.peek("food"); if (f < 0 || f > 299) return `food is on cell ${f}`; if (f % 2 === 0) return `food landed on the snake, at cell ${f}`; seen.add(f); }
      return seen.size > 50 || "it keeps landing in the same few places";
    }],
    [3, "Eating grows the snake and moves the food", g => { g.go(); g.lay([cell(8, 7), cell(9, 7), cell(10, 7)], 2); g.poke("food", cell(11, 7)); g.call("tick"); if (g.peek("length") !== 4) return `length is ${g.peek("length")}, not 4`; return g.peek("food") !== cell(11, 7) || "the food didn't move"; }],
    [3, "Not eating doesn't", g => { g.go(); g.lay([cell(8, 7), cell(9, 7), cell(10, 7)], 2); g.poke("food", 0); g.call("tick"); return g.peek("length") === 3 || `length is ${g.peek("length")}, not 3`; }]
  ],
  "07-collisions": [
    [1, "All four walls end the game", g => { g.go(); for (const [d, x, y] of [[0, 0, 7], [1, 10, 0], [2, 19, 7], [3, 10, 14]]) { g.call("reset_game"); g.lay([cell(x, y)], d); g.poke("food", 150); g.call("tick"); if (!g.peek("dead")) return `it went straight through the ${["left", "top", "right", "bottom"][d]} wall`; } return true; }],
    [2, "Biting yourself ends the game", g => { g.go(); g.lay([cell(9, 7), cell(10, 7), cell(11, 7), cell(11, 6), cell(10, 6)], 3); g.poke("food", 0); g.call("tick"); return g.peek("dead") === 1 || "it went through itself"; }],
    [2, "Following the tail is fine", g => { g.go(); g.lay([cell(10, 7), cell(11, 7), cell(11, 6), cell(10, 6)], 3); g.poke("food", 0); g.call("tick"); return g.peek("dead") === 0 || "it died moving into the cell the tail was leaving"; }],
    [3, "Space restarts, but only after dying", g => { g.go(); g.poke("length", 9); g.key(SPACE); if (g.peek("length") !== 9) return "Space restarted a game in progress"; g.poke("dead", 1); g.key(SPACE); return (g.peek("dead") === 0 && g.peek("length") === 3) || "the game didn't restart"; }],
    [4, "U-turns are refused", g => { g.go(); for (const [d, k] of [[2, LEFT], [0, RIGHT], [1, DOWN], [3, UP]]) { g.poke("dir", d); g.poke("next_dir", d); g.key(k); if (g.peek("next_dir") !== d) return "it reversed into itself"; } return true; }],
    [4, "Normal turns still work", g => { g.go(); g.poke("dir", 2); g.key(UP); return g.peek("next_dir") === 1 || "a normal turn was refused"; }]
  ],
  "08-polish": [
    [1, "The picture reaches the window", g => { g.go(); return g.log.some(e => e[0] === 0 && e[1] === "blit") || "BitBlt didn't copy anything to the window"; }],
    [2, "WndProc returns 1 for WM_ERASEBKGND", g => { g.go(); const v = u32(g.call("WndProc", { rcx: g.m.window.h, rdx: 0x14 })[0]); return v === 1 || `it returned ${v}`; }],
    [3, "0, 7 and 297 turn into text", g => { g.go(); for (const n of [0, 7, 297, 4294967295]) { const r = g.call("number_to_text", { rax: n }), len = u32(r[2]); const s = len <= 12 ? g.m.text(r[0], len) : "?"; if (s !== String(n)) return `${n} came out as "${s}"`; } return true; }],
    [4, "The timer goes from 140 ms down to 60", g => { g.go(); for (const [score, ms] of [[0, 140], [5, 120], [20, 60], [100, 60]]) { g.poke("length", score + 3); g.call("set_speed"); if (g.timer() !== ms) return `at score ${score} the timer is ${g.timer() || "not set"}, not ${ms}`; } return true; }]
  ]
};

// Returns [{ todo, name, ok, why }]. Assembly errors are thrown.
function run(lesson, source, includes) {
  E.assemble(source, includes, "main.asm");
  return (CHECKS[lesson] || []).map(([todo, name, fn]) => {
    let r; try { r = fn(boot(source, includes)); } catch (e) { if (!(e instanceof E.AsmError)) throw e; r = e.message + (e.line ? ` (${e.file === "main.asm" ? "" : e.file + " "}line ${e.line})` : ""); }
    return { todo, name, ok: r === true, why: r === true ? "" : r };
  });
}
const api = { boot, run, CHECKS };
if (typeof module !== "undefined" && module.exports) module.exports = api; else root.AsmChecks = api;
})(typeof window !== "undefined" ? window : globalThis);
