/* The code editor, the runner, the live game on the home page, and progress. */
{
const { ASM_INC: INC, ASM_SRC: SRC, AsmEmu: Emu, AsmChecks: Checks } = window;
const $ = (s, el) => (el || document).querySelector(s), $$ = (s, el) => [...(el || document).querySelectorAll(s)];
const el = (tag, attrs, ...kids) => {
  const n = document.createElement(tag);
  for (const k in attrs || {}) k.startsWith("on") ? n.addEventListener(k.slice(2), attrs[k]) : attrs[k] !== undefined && attrs[k] !== false && n.setAttribute(k, attrs[k] === true ? "" : attrs[k]);
  n.append(...kids.flat().filter(k => k !== null && k !== undefined && k !== false)); return n;
};
const store = { get(k) { try { return localStorage.getItem("asm-snake:" + k); } catch { return null; } }, set(k, v) { try { localStorage.setItem("asm-snake:" + k, v); } catch {} }, del(k) { try { localStorage.removeItem("asm-snake:" + k); } catch {} } };
window.AsmUI = { $, $$, el, store, highlight };

/* ----- Syntax colors ----- */
const DIRECTIVES = new Set("default bits section global extern equ db dw dd dq resb resw resd resq align alignb struc endstruc byte word dword qword".split(" "));
function highlight(code) {
  const esc = s => s.replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
  return code.split("\n").map(line => {
    if (/^\s*; --- (TODO|END)/.test(line)) return `<span class="c-todo">${esc(line)}</span>`;
    return line.replace(/(;.*$)|("[^"]*"|'[^']*')|(%\w+)|(\b0x[0-9a-fA-F]+\b|\b\d+\b)|(^\s*[.\w]+:)|([.\w]+)|([&<>])/g, (m, com, str, pct, num, lab, word) => {
      const c = com ? "com" : str ? "str" : pct ? "dir" : num ? "num" : lab ? "lab" : word && (Emu.REGS[word] ? "reg" : DIRECTIVES.has(word) ? "dir" : Emu.OPS.has(word) ? "op" : "");
      return c ? `<span class="c-${c}">${esc(m)}</span>` : esc(m);
    });
  }).join("\n");
}
$$("pre code.language-nasm").forEach(c => c.innerHTML = highlight(c.textContent));

/* ----- Progress ----- */
function paintProgress() { $$("[data-stage]").forEach(a => a.classList.toggle("done", store.get("done:" + a.dataset.stage) === "1")); }
paintProgress();

/* ----- Runs a program in the page ----- */
const KEYS = { ArrowLeft: 0x25, ArrowUp: 0x26, ArrowRight: 0x27, ArrowDown: 0x28, " ": 0x20 };
class Runner {
  // hooks: onWindow(win), onPrint(text), onEnd(machine)
  constructor(source, hooks) {
    this.hooks = hooks;
    this.m = new Emu.Machine(Emu.assemble(source, INC, "main.asm"), {
      now: () => performance.now(), tickBase: Date.now() & 0x7fffffff,
      makeCanvas: (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; },
      onWindow: hooks.onWindow, onPrint: hooks.onPrint, onMessage: hooks.onMessage
    });
  }
  start() { this.on = true; this.loop(); return this; }
  stop() { this.on = false; cancelAnimationFrame(this.raf); }
  loop() {
    if (!this.on) return;
    const until = performance.now() + 10; let s;
    do s = this.m.run(20000); while (s === "running" && performance.now() < until);
    if (this.hooks.onFrame) this.hooks.onFrame(this.m);
    if (s === "exited" || s === "fault") { this.on = false; this.hooks.onEnd(this.m); return; }
    this.raf = requestAnimationFrame(() => this.loop());
  }
  key(vk) { if (this.on) this.m.post(0x100, vk); }
}
function windowFrame(win, runner, onClose) {
  const box = el("div", { class: "win", tabindex: "0", role: "application", "aria-label": `${win.title} window. Use the arrow keys and Space.` },
    el("div", { class: "win-bar" }, el("span", {}, win.title), el("button", { type: "button", "aria-label": "Close the window", onclick: onClose }, "×")), win.canvas);
  box.addEventListener("keydown", e => { const k = KEYS[e.key] || (/^[a-z0-9]$/i.test(e.key) && !e.ctrlKey && !e.metaKey ? e.key.toUpperCase().charCodeAt(0) : 0); if (k) { runner().key(k); if (KEYS[e.key]) e.preventDefault(); } });
  return box;
}
function pad(send) {
  const b = (label, vk, name, cls) => el("button", { type: "button", "aria-label": name, class: cls, onpointerdown: e => { e.preventDefault(); send(vk); }, onclick: e => { if (e.detail === 0) send(vk); } }, label), gap = () => el("span");
  return el("div", { class: "pad" }, gap(), b("▲\uFE0E", 0x26, "Up"), gap(), b("◀\uFE0E", 0x25, "Left"), b("Space", 0x20, "Space", "sp"), b("▶\uFE0E", 0x27, "Right"), gap(), b("▼\uFE0E", 0x28, "Down"), gap());
}

/* ----- The workbench on lesson pages ----- */
// iOS zooms in on small text fields. This stops that without blocking pinch zoom there.
if (/iPhone|iPad/.test(navigator.userAgent)) $("meta[name=viewport]").content += ", maximum-scale=1";
const bench = $("[data-bench]");
if (bench) {
  const id = bench.dataset.bench, src = SRC[id], saved = store.get("code:" + id), hasWindow = +id.slice(0, 2) >= 2, hasKeys = +id.slice(0, 2) >= 4;
  let mine = saved || src.exercise, showing = "mine", runner = null;
  const area = el("textarea", { spellcheck: "false", autocapitalize: "off", autocomplete: "off", autocorrect: "off", wrap: "off", "aria-label": "Assembly source. Press Escape, then Tab, to leave the editor." });
  const pre = el("pre", { "aria-hidden": "true" }), gutter = el("div", { class: "gutter", "aria-hidden": "true" }), bad = el("div", { class: "badline", hidden: true });
  const editor = el("div", { class: "editor" }, el("div", { class: "editor-in" }, bad, gutter, pre, area));
  const out = el("div", { class: "out", "aria-live": "polite" });
  const runBtn = el("button", { class: "btn red", type: "button", onclick: run }, "Run");
  const solBtn = el("button", { class: "btn", type: "button", "aria-pressed": "false", onclick: () => show(showing === "mine" ? "solution" : "mine") }, "Show solution");
  const copyBtn = el("button", { class: "btn", type: "button", onclick: () => navigator.clipboard.writeText(area.value).then(() => flash(copyBtn, "Copied"), () => flash(copyBtn, "Couldn't copy")) }, "Copy code");
  const resetBtn = el("button", { class: "btn", type: "button", onclick: reset }, "Start over");
  const todos = el("div", { class: "todos" }, "Go to TODO", (src.exercise.match(/--- TODO \d+/g) || []).map(t => { const n = t.match(/\d+/)[0]; return el("button", { type: "button", "data-n": n, "aria-label": "Go to TODO " + n, onclick: () => goTodo(n) }, n); }));
  bench.append(el("div", { class: "bench-bar" }, runBtn, solBtn, copyBtn, resetBtn, todos), el("div", { class: "bench-main" }, editor, out));

  const paint = () => { pre.innerHTML = highlight(area.value) + "\n"; gutter.textContent = area.value.split("\n").map((_, i) => i + 1).join("\n"); };
  const flash = (b, t) => { const o = b.textContent; b.textContent = t; setTimeout(() => b.textContent = o, 1500); };
  function show(what) { showing = what; area.value = what === "mine" ? mine : src.solution; area.readOnly = what !== "mine"; solBtn.textContent = what === "mine" ? "Show solution" : "Back to my code"; solBtn.setAttribute("aria-pressed", what !== "mine"); bad.hidden = true; paint(); }
  function goLine(n) { editor.scrollTo({ top: Math.max(0, (n - 4) * 20), left: 0 }); }
  function goTodo(n) { const i = area.value.split("\n").findIndex(l => l.includes(`--- TODO ${n} ---`)); if (i >= 0) goLine(i + 1); }
  let armed = 0;
  function reset() {
    if (Date.now() - armed > 4000) { armed = Date.now(); resetBtn.textContent = "Erase my code?"; setTimeout(() => resetBtn.textContent = "Start over", 4000); return; }
    armed = 0; resetBtn.textContent = "Start over"; mine = src.exercise; store.del("code:" + id); show("mine");
  }
  area.addEventListener("input", () => { mine = area.value; store.set("code:" + id, mine); bad.hidden = true; paint(); });
  let leaving = false;
  area.addEventListener("keydown", e => {
    if (e.key === "Escape") { leaving = true; return; }
    if (e.key === "Tab" && !leaving && !area.readOnly && !e.shiftKey) { e.preventDefault(); area.setRangeText("    ", area.selectionStart, area.selectionEnd, "end"); area.dispatchEvent(new Event("input")); }
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); run(); }
    if (e.key === "Enter" && !e.ctrlKey && !e.metaKey && !area.readOnly) { const pad = /^[ \t]*/.exec(area.value.slice(area.value.lastIndexOf("\n", area.selectionStart - 1) + 1))[0]; if (pad) { e.preventDefault(); area.setRangeText("\n" + pad, area.selectionStart, area.selectionEnd, "end"); area.dispatchEvent(new Event("input")); } }
    leaving = false;
  });
  function problem(e, title) {
    const here = e.file === "main.asm";
    if (here && e.line) { bad.hidden = false; bad.style.top = 12 + (e.line - 1) * 20 + "px"; }
    return el("div", { class: "problem" }, el("b", {}, title + (e.line ? `, ${here ? "" : e.file + " "}line ${e.line}` : "")), e.message[0].toUpperCase() + e.message.slice(1) + (/[.?]$/.test(e.message) ? "" : "."), here && e.line ? el("div", {}, el("button", { class: "btn", type: "button", onclick: () => goLine(e.line) }, "Go to the line")) : null);
  }
  function run() {
    if (runner) runner.stop();
    bad.hidden = true; out.replaceChildren();
    const status = el("p", { class: "hint" }), screen = el("div"), text = el("pre", { class: "console" }), list = el("ul", { class: "checks" });
    let next;
    try {
      next = new Runner(area.value, {
        onPrint: s => text.append(s),
        onWindow: w => {
          const f = windowFrame(w, () => runner, () => next.m.post(0x10)); screen.replaceChildren(f);
          if (matchMedia("(pointer: fine)").matches) f.focus({ preventScroll: true });
          status.textContent = hasKeys ? (matchMedia("(pointer: fine)").matches ? "Running. Arrow keys steer when the window is selected." : "Running. Steer with the buttons below.") : "Running. Close the window with the × to stop.";
        },
        onFrame: m => { if (m.window && !m.window.open && m.state === "waiting") { screen.replaceChildren(); status.textContent = "The window is gone, but the program is still running. On a real PC you'd find it in Task Manager."; } },
        onEnd: m => {
          if (m.state === "fault") { status.textContent = "Crashed."; status.after(problem(m.error, "Stopped")); }
          else { status.textContent = `The program exited with code ${m.exitCode}.`; if (m.window) screen.replaceChildren(); if (id === "00-refresher" && m.exitCode === 0 && showing === "mine") finished(); }
          if (id === "00-refresher") { const failing = new Set([...text.textContent.matchAll(/FAIL\s+(\d)/g)].map(x => x[1])), passing = new Set([...text.textContent.matchAll(/PASS\s+(\d)/g)].map(x => x[1])); mark(n => passing.has(n) ? true : failing.has(n) ? false : null); }
        }
      });
    } catch (e) { if (!(e instanceof Emu.AsmError)) throw e; out.append(problem(e, "Doesn't assemble")); if (e.line && e.file === "main.asm") goLine(e.line); return; }
    out.append(status, hasWindow ? screen : text);
    if (hasKeys) out.append(pad(k => runner.key(k)));
    runner = next.start();
    if (Checks.CHECKS[id]) {
      const res = Checks.run(id, area.value, INC);
      list.append(...res.map(r => el("li", { class: r.ok ? "ok" : "no" }, `${r.todo}. ${r.name}`, r.ok ? el("small", {}, "Passes") : el("small", {}, r.why[0].toUpperCase() + r.why.slice(1)))));
      out.append(list); mark(n => { const mineR = res.filter(r => r.todo === +n); return mineR.length ? mineR.every(r => r.ok) : res.every(r => r.ok); });
      if (res.every(r => r.ok) && showing === "mine" && next.m.state !== "fault") finished();
    }
    if (innerWidth <= 900) out.scrollIntoView({ block: "nearest" });
  }
  function mark(f) { $$("button", todos).forEach(b => { const v = f(b.dataset.n); b.classList.toggle("ok", v === true); b.classList.toggle("no", v === false); }); }
  function finished() { store.set("done:" + id, "1"); paintProgress(); const n = $("[data-next]"); out.append(el("p", {}, el("strong", {}, "Stage complete. "), n ? el("a", { href: n.getAttribute("href") }, "Go to the next one") : "You've written Snake in assembly.")); }
  show("mine"); goTodo(1);
  out.append(el("p", { class: "hint" }, "Fill in a TODO on the left and press Run. It runs right here, in a small emulator that also checks your work. Your code is saved in this browser."));
}

/* ----- Home page: the finished game, with the code that's running lit up ----- */
const live = $("[data-live]");
if (live) {
  const source = SRC["08-polish"].solution, lines = source.split("\n"), from = lines.indexOf("tick:"), to = lines.findIndex((l, i) => i > from && l.startsWith("; draw_cell"));
  const shown = []; for (let i = from; i < to; i++) if (lines[i].trim() && !/^\s*;/.test(lines[i])) shown.push(i);
  const rows = new Map(shown.map(i => [i + 1, el("div")])); for (const [n, d] of rows) d.innerHTML = highlight(lines[n - 1].replace(/\s+;.*$/, "").replace(/^    /, "  ").replace(/^(\s*\w+)\s+/, (m, a) => a.trim().endsWith(":") ? m : a.padEnd(8))) || " ";
  $("[data-trace]", live).append(...rows.values());
  let auto = true, deadAt = 0, runner; const stage = $("[data-screen]", live), note = $("[data-mode]", live);
  const peek = (n, b, i) => runner.m.peek(n, b, i);
  const go = () => {
    runner = new Runner(source, {
      onWindow: w => {
        const f = windowFrame(w, () => ({ key: user }), () => { runner.stop(); go(); }); stage.replaceChildren(f, pad(user)); f.addEventListener("pointerdown", () => f.focus());
      },
      onMessage: id => { if (id === 15) { flush(); runner.m.hits = new Set(); if (auto) steer(); } },
      onEnd: m => { if (m.error) console.error(m.error.message); }
    });
    runner.m.hits = new Set(); runner.start();
  };
  const flush = () => { const h = runner.m.hits; for (const [n, d] of rows) d.classList.toggle("hit", h.has(n)); };
  function user(k) { if (auto) { auto = false; note.textContent = "You're playing. "; } runner.key(k); }
  // Autopilot: shortest path to the food, or failing that, any free cell.
  function steer() {
    if (peek("dead")) { if (!deadAt) deadAt = performance.now(); if (performance.now() - deadAt > 1800) { deadAt = 0; runner.m.post(0x100, 0x20); } return; }
    const len = peek("length"), head = peek("head"), food = peek("food"), body = new Set(); for (let i = 0; i < len - 1; i++) body.add(peek("snake", 16, (head - i) & 511));
    const start = peek("snake", 16, head), D = [[-1, 0, 0x25], [0, -1, 0x26], [1, 0, 0x27], [0, 1, 0x28]], cur = peek("dir");
    const near = c => D.map(([dx, dy, k], d) => { const x = c % 20 + dx, y = (c / 20 | 0) + dy; return x < 0 || y < 0 || x > 19 || y > 14 || body.has(y * 20 + x) ? null : [y * 20 + x, k, d]; }).filter(Boolean);
    const seen = new Set([start]), q = []; for (const [c, k, d] of near(start)) if ((d ^ 2) !== cur) { q.push([c, k]); seen.add(c); }
    let pick = null, best = null, size = -1;
    for (const [c, k] of q.slice()) { const s2 = new Set([c]), st = [c]; while (st.length) for (const [n] of near(st.pop())) if (!s2.has(n)) { s2.add(n); st.push(n); } if (s2.size > size) { size = s2.size; best = k; } }
    for (let i = 0; i < q.length && !pick; i++) { const [c, k] = q[i]; if (c === food) pick = k; for (const [n] of near(c)) if (!seen.has(n)) { seen.add(n); q.push([n, k]); } }
    if (pick || best) runner.m.queue.unshift([runner.m.window.h, 0x100n, BigInt(pick || best), 0n]);
  }
  go();
}
}
