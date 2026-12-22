// Play each stage in the emulator and print what it draws, as JSON.
// tools/make_images.py turns this into the screenshots and the GIF.
const fs = require("fs"), path = require("path"), emu = require("../site/emu.js");
const root = path.join(__dirname, ".."), read = f => fs.readFileSync(path.join(root, f), "utf8");
const inc = Object.fromEntries(fs.readdirSync(root + "/inc").map(f => [f, read("inc/" + f)]));

function boot(stage, seed) {
  let now = 0;
  // Each canvas is a list of the shapes on it. A fill that covers the whole
  // canvas starts the list again.
  const makeCanvas = (width, height) => {
    const c = { width, height, ops: [] };
    c.getContext = () => c.ctx || (c.ctx = {
      fillRect(x, y, w, h) { if (w >= width && h >= height) c.ops = []; c.ops.push({ x, y, w, h, color: this.fillStyle }); },
      fillText(s, x, y) { c.ops.push({ text: s, x, y, center: this.textAlign === "center", color: this.fillStyle, px: +/(\d+)px/.exec(this.font)[1] }); },
      drawImage(src) { c.ops = src.ops.slice(); }
    });
    return c;
  };
  const m = new emu.Machine(emu.assemble(read(`lessons/${stage}/solution.asm`), inc, "main.asm"), { now: () => now, tickBase: seed, makeCanvas });
  const go = () => { while (m.run(1e5) === "running"); if (m.error) throw m.error; };
  const g = {
    peek: (n, bits, i) => m.peek(n, bits, i),
    dead: () => m.p.syms.has("dead") && m.peek("dead") === 1,
    key(k) { m.post(0x100, k); go(); },
    tick() { const ms = m.timers.get(1n).ms; now += ms; go(); return ms; },
    frame: () => ({ w: m.window.w, h: m.window.height, ops: m.window.canvas.ops })
  };
  go(); return g;
}

const LEFT = 0x25, UP = 0x26, RIGHT = 0x27, DOWN = 0x28;
const STEPS = [[-1, 0, LEFT], [0, -1, UP], [1, 0, RIGHT], [0, 1, DOWN]];

// All free cells next to cell c, with the key that goes there.
function next(c, blocked) {
  return STEPS.flatMap(([dx, dy, key]) => {
    const x = c % 20 + dx, y = Math.floor(c / 20) + dy, n = y * 20 + x;
    return x < 0 || y < 0 || x > 19 || y > 14 || blocked.has(n) ? [] : [[n, key]];
  });
}
// The shortest path from one cell to another, as [cell, key] steps, or null.
function route(from, to, blocked) {
  const came = new Map([[from, null]]), queue = [from];
  for (const c of queue) {
    if (c === to) { const steps = []; for (let n = c; came.get(n); n = came.get(n)[0]) steps.unshift([n, came.get(n)[1]]); return steps; }
    for (const [n, key] of next(c, blocked)) if (!came.has(n)) { came.set(n, [c, key]); queue.push(n); }
  }
  return null;
}
// The key to press next: toward the food, as long as the snake could still
// reach its own tail afterwards. Otherwise, take the long way to the tail.
function think(g) {
  const len = g.peek("length"), head = g.peek("head"), food = g.peek("food");
  const body = Array.from({ length: len }, (_, i) => g.peek("snake", 16, (head - i) & 511)), blocked = new Set(body.slice(0, -1));
  const path = route(body[0], food, blocked);
  if (path && path.length) {
    const after = [...path.map(s => s[0]).reverse(), ...body].slice(0, len + 1);
    if (route(after[0], after[len], new Set(after.slice(0, -1)))) return path[0][1];
  }
  const ways = next(body[0], blocked).map(([n, key]) => { const t = route(n, body[len - 1], blocked); return [t ? t.length : -1, key]; });
  return ways.sort((a, b) => b[0] - a[0])[0][1];
}
// Play until the snake is this long, and return every frame.
function play(g, length) {
  const frames = [];
  while (g.peek("length") < length) {
    g.key(think(g)); const ms = g.tick(); frames.push({ ms, ...g.frame() });
    if (g.dead() || frames.length > 5000) throw new Error("the autopilot got stuck");
  }
  return frames;
}
// Press these keys, one move apart. 0 means no key.
function walk(g, keys) { for (const k of keys) { if (k) g.key(k); g.tick(); } return g.frame(); }

const shots = {};
let g = boot("03-rectangle", 1); shots["03-rectangle"] = g.frame();
g = boot("04-movement", 1); shots["04-movement"] = walk(g, [0, 0, UP, 0, RIGHT, 0]);
g = boot("05-body", 1); shots["05-body"] = walk(g, [0, 0, UP]);
g = boot("06-food", 3); play(g, 8); shots["06-food"] = g.frame();
g = boot("07-collisions", 5); play(g, 10);
while (!g.dead()) { g.key(g.peek("dir") === 2 ? UP : LEFT); g.tick(); }
shots["07-collisions"] = g.frame();

// A whole game, from the start to a score of 25.
g = boot("08-polish", 2);
const game = [{ ms: 500, ...g.frame() }, ...play(g, 28)];
shots["08-polish"] = game[game.length - 1];
process.stdout.write(JSON.stringify({ shots, game }));
