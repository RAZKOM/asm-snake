/* The interactive figures in the lessons. Each fills <div data-widget="name">. */
{
const { $, $$, el, highlight } = window.AsmUI, Emu = window.AsmEmu;
const hex8 = v => "0x" + (v >>> 0).toString(16).toUpperCase().padStart(8, "0"), fmt = n => n.toLocaleString("en-US");
const range = (label, min, max, value, on, step) => { const i = el("input", { type: "range", min, max, value, step: step || 1, "aria-label": label, oninput: () => on(+i.value) }); return i; };
const btn = (t, on, attrs) => el("button", { class: "btn", type: "button", onclick: on, ...attrs }, t);
const svg = (w, h, body, label) => { const d = el("div"); d.innerHTML = `<svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${label}">${body}</svg>`; return d; };

const W = {
  /* Stage 0: step through a snippet, watching the registers. */
  stepper(box) {
    const P = {
      "Add": ["demo:\n    mov     eax, ecx\n    add     eax, edx\n    ret", 2, 3],
      "Pick the larger": ["demo:\n    mov     eax, ecx\n    cmp     eax, edx\n    jge     .done\n    mov     eax, edx\n.done:\n    ret", 3, 9],
      "Loop": ["; adds ecx, ecx-1, ... down to 1\ndemo:\n    xor     eax, eax\n.loop:\n    test    ecx, ecx\n    jz      .done\n    add     eax, ecx\n    dec     ecx\n    jmp     .loop\n.done:\n    ret", 4, 0],
      "Divide": ["demo:\n    mov     r8d, edx\n    mov     eax, ecx\n    xor     edx, edx\n    div     r8d\n    ret", 17, 5],
      "Call": ["demo:\n    push    rbx\n    sub     rsp, 32\n    mov     ebx, edx\n    call    double\n    add     eax, ebx\n    add     rsp, 32\n    pop     rbx\n    ret\n\ndouble:\n    lea     eax, [rcx + rcx]\n    ret", 5, 1]
    };
    let name = "Add", m, prev, code = el("div", { class: "code" }), regs = el("table", { class: "regs" }), say = el("p", { class: "say", "aria-live": "polite" });
    const tabs = Object.keys(P).map(k => btn(k, () => { name = k; c.value = P[k][1]; d.value = P[k][2]; reset(); }, { "data-k": k }));
    const c = el("input", { type: "number", value: 2, "aria-label": "ecx", oninput: () => reset() }), d = el("input", { type: "number", value: 3, "aria-label": "edx", oninput: () => reset() });
    const step = btn("Step", () => go()), all = btn("Run to the end", () => { for (let i = 0; i < 5000 && m.state === "running"; i++) go(true); draw(); });
    step.classList.add("red");
    const R = [["rax", 0], ["rcx", 1], ["rdx", 2], ["rbx", 3], ["r8", 8], ["rsp", 4]];
    function reset() {
      m = new Emu.Machine(Emu.assemble(P[name][0], {}, "main.asm"), { entry: "demo" }); m.steps = 0;
      for (let i = 0; i < 16; i++) if (i !== 4) m.r[i] = 0n; m.r[1] = BigInt.asUintN(32, BigInt(Math.trunc(+c.value) || 0)); m.r[2] = BigInt.asUintN(32, BigInt(Math.trunc(+d.value) || 0));
      prev = m.r.slice(); tabs.forEach(t => t.setAttribute("aria-pressed", t.dataset.k === name)); say.textContent = "The highlighted line runs next."; draw();
    }
    function go(quiet) {
      if (m.state !== "running") return; prev = m.r.slice(); const n = m.where(); m.run(1);
      if (m.state === "running" && !m.where()) m.run(1);
      if (m.state === "fault") say.textContent = m.error.message[0].toUpperCase() + m.error.message.slice(1) + ".";
      else if (m.state === "exited") say.textContent = `Returned. eax is ${m.exitCode}.`;
      else { const f = m.f, ch = R.filter(([, i]) => m.r[i] !== prev[i]).map(([r, i]) => `${r} is now ${r === "rsp" ? Emu.hex(m.r[i]) : BigInt.asIntN(32, m.r[i])}`); const jumped = /^j/.test(n.op) && n.op !== "jmp" ? (m.rip === n.addr + 4n ? "Condition false, so no jump" : "Condition true, so it jumps") : ""; say.textContent = (ch.join(", ") || jumped || (n.op === "cmp" || n.op === "test" ? `Flags set: zero ${f.z ? 1 : 0}, sign ${f.s ? 1 : 0}, carry ${f.c ? 1 : 0}, overflow ${f.o ? 1 : 0}` : n.op === "jmp" ? "Jumps" : "No register changed")) + "."; }
      if (!quiet) draw();
    }
    function draw() {
      const at = m.state === "running" && m.where(); code.innerHTML = P[name][0].split("\n").map((l, i) => `<div class="${at && at.line === i + 1 ? "at" : ""}">${highlight(l) || " "}</div>`).join("");
      regs.replaceChildren(...R.map(([r, i]) => el("tr", { class: m.r[i] !== prev[i] ? "chg" : "" }, el("td", {}, r), el("td", {}, Emu.hex(m.r[i])), el("td", {}, i === 4 ? (m.r[4] % 16n ? "off by 8" : "aligned") : String(BigInt.asIntN(32, m.r[i]))))));
      step.disabled = all.disabled = m.state !== "running";
    }
    box.append(el("div", { class: "row" }, tabs), el("div", { class: "row" }, el("label", {}, "ecx ", c), el("label", {}, "edx ", d)), el("div", { class: "cols" }, code, regs), say, el("div", { class: "row" }, step, all, btn("Reset", reset))); reset();
  },

  modulus(box) {
    let v = 17, n = 5; const ring = el("div"), text = el("div", { class: "big" });
    const bs = [5, 8, 20].map(k => btn("% " + k, () => { n = k; draw(); }, { "data-k": k }));
    function draw() {
      bs.forEach(b => b.setAttribute("aria-pressed", +b.dataset.k === n)); let s = "";
      for (let i = 0; i < n; i++) { const a = i / n * 2 * Math.PI - Math.PI / 2, x = 110 + 82 * Math.cos(a), y = 110 + 82 * Math.sin(a), on = i === v % n; s += `<circle cx="${x}" cy="${y}" r="${n > 12 ? 11 : 17}" fill="${on ? "#40d060" : "#26262c"}"/><text x="${x}" y="${y + 4.5}" text-anchor="middle" font-size="${n > 12 ? 11 : 13}" fill="${on ? "#06210d" : "#a3a3ab"}">${i}</text>`; }
      s += `<text x="110" y="106" text-anchor="middle" font-size="26" font-weight="700" fill="#ececee">${v}</text><text x="110" y="126" text-anchor="middle" font-size="12" fill="#a3a3ab">${Math.floor(v / n)} full lap${Math.floor(v / n) === 1 ? "" : "s"}</text>`;
      ring.replaceChildren(svg(220, 220, s, `${v} modulo ${n} is ${v % n}`));
      const bin = v.toString(2).padStart(6, "0"); text.innerHTML = `eax = ${v}, ecx = ${n}\ndiv ecx\n  eax = ${Math.floor(v / n)}   quotient, the laps\n  edx = <b class="good">${v % n}</b>   remainder, where you stop` + (n === 8 ? `\n\n8 is a power of two:\n  ${v} = ${bin.slice(0, 3)}<b class="good">${bin.slice(3)}</b> in binary\n  and eax, 7 keeps the last 3 bits` : `\n\n${n} isn't a power of two, so there's\nno shortcut with and.`);
    }
    box.append(el("div", { class: "row" }, bs), el("div", { class: "cols" }, ring, text), range("Number to divide", 0, 60, v, x => { v = x; draw(); })); draw();
  },

  /* Stage 1: how much stack to reserve. */
  stack(box) {
    let n = 0; const slots = el("div", { class: "slots" }), say = el("p", { class: "say", "aria-live": "polite" }), title = el("div", { class: "big" });
    function draw() {
      title.innerHTML = highlight(`    sub     rsp, ${n}`).trim(); const rows = [["return address, pushed by the call that got us here", "ret"]];
      for (let o = n - 8; o >= 0; o -= 8) rows.push([o < 32 ? "shadow space" : "ours", o < 32 ? "shadow" : "", `[rsp + ${o}]`]); for (let k = Math.min(4, 4 - n / 8); k > 0; k--) rows.push(["shadow space, but we didn't reserve it", "empty"]);
      slots.replaceChildren(...rows.map(([t, c, a]) => el("div", { class: c }, el("span", {}, t), el("span", {}, a || ""))));
      const al = (n + 8) % 16 === 0, room = n >= 32; say.className = "say " + (al && room ? "good" : "bad");
      say.textContent = al && room ? (n === 40 ? "Aligned, with room for the shadow space. This is the smallest that works." : "Works, but it's more than you need here.") : !room && !al ? "Not aligned, and the shadow space would overwrite something." : !room ? "Aligned, but there isn't enough room for the shadow space." : `Enough room, but rsp is 8 off a multiple of 16: 8 + ${n} = ${n + 8}.`;
    }
    box.append(title, range("Bytes to reserve", 0, 64, 0, x => { n = x; draw(); }, 8), slots, say); draw();
  },

  /* Stage 1: the bytes of the real file. */
  pe(box) {
    const D = window.ASM_PE, bytes = D.hex.match(/../g).map(h => parseInt(h, 16)), cols = 64, S = 12, cv = el("canvas", { class: "bytes", width: cols * S, height: bytes.length / cols * S, "aria-hidden": "true" }), g = cv.getContext("2d");
    let cur = D.regions.findIndex(r => r.name === "Your code"); const info = el("div", { "aria-live": "polite" }), who = bytes.map((_, i) => D.regions.findIndex(r => i >= r.at && i < r.at + r.size));
    const bs = D.regions.map((r, i) => btn(r.name, () => { cur = i; draw(); })); bs.forEach((b, i) => { b.className = ""; b.style.borderLeftColor = D.regions[i].color; });
    cv.addEventListener("click", e => { const b = cv.getBoundingClientRect(), i = Math.floor((e.clientY - b.top) / b.height * bytes.length / cols) * cols + Math.floor((e.clientX - b.left) / b.width * cols); if (who[i] >= 0) { cur = who[i]; draw(); } });
    function draw() {
      g.fillStyle = "#0c0c0e"; g.fillRect(0, 0, cv.width, cv.height);
      bytes.forEach((b, i) => { const k = who[i]; g.globalAlpha = k === cur ? (b ? 1 : .5) : (b ? .5 : .16); g.fillStyle = k < 0 ? "#3a3a42" : D.regions[k].color; g.fillRect(i % cols * S + 1, Math.floor(i / cols) * S + 1, S - 2, S - 2); }); g.globalAlpha = 1;
      bs.forEach((b, i) => b.setAttribute("aria-pressed", i === cur)); const r = D.regions[cur], part = bytes.slice(r.at, r.at + Math.min(r.size, 32)).map(b => b.toString(16).toUpperCase().padStart(2, "0")).join(" ");
      info.replaceChildren(el("p", {}, el("strong", {}, r.name), `, ${r.size} bytes from offset 0x${r.at.toString(16).toUpperCase()}`), el("p", { style: "margin:6px 0 10px" }, r.about), el("div", { class: "big" }, r.lines ? r.lines.join("\n") : part + (r.size > 32 ? " ..." : "")));
    }
    box.append(cv, el("div", { class: "regions" }, bs), info); draw();
  },

  /* Stage 2: the message queue. */
  pump(box) {
    let q = [], stage = -1, cur = null, on = true, done = false; const qe = el("div", { class: "queue" }), pipe = el("div", { class: "pipe" }), say = el("p", { class: "say", "aria-live": "polite" });
    const does = { WM_KEYDOWN: "DefWindowProcA ignores it", WM_MOUSEMOVE: "DefWindowProcA ignores it", WM_PAINT: "DefWindowProcA says it's painted", WM_DESTROY: "PostQuitMessage, so the loop ends" };
    const add = (n, k) => btn(k, () => { if (!done && q.length < 12) { q.push(n); draw(); } });
    const tog = btn("Stop the loop", () => { if (done) { done = false; q = []; on = true; stage = -1; } else on = !on; draw(); });
    function draw() {
      qe.replaceChildren(...(q.length ? q.map((n, i) => el("span", { class: "chip" + (i === 0 && on ? " hot" : "") }, n)) : [el("span", { class: "dim" }, "The queue is empty. GetMessageA is asleep.")]));
      pipe.replaceChildren(...["GetMessageA", "DispatchMessageA", "WndProc", "Result"].map((t, i) => el("div", { class: stage === i ? "hot" : "" }, t, el("br"), stage === i ? el("strong", {}, i === 3 ? does[cur] : cur) : "")));
      tog.textContent = done ? "Restart the program" : on ? "Stop the loop" : "Start the loop"; say.className = "say" + (!on && q.length > 4 ? " bad" : "");
      say.textContent = done ? "GetMessageA returned 0, so the program exited." : on ? "The loop is running." : q.length > 4 ? "Messages are piling up. Windows now adds \"(Not Responding)\" to the title." : "The loop is stopped. Add some messages.";
    }
    const tick = () => { if (!box.isConnected) return; if (on && !done && !document.hidden) { if (stage === -1 && q.length) { cur = q.shift(); stage = 0; draw(); } else if (stage >= 0) { if (stage === 3) { if (cur === "WM_DESTROY") done = true; stage = -1; } else stage++; draw(); } } setTimeout(tick, 480); };
    box.append(el("div", { class: "row" }, add("WM_KEYDOWN", "Press a key"), add("WM_MOUSEMOVE", "Move the mouse"), add("WM_PAINT", "Uncover the window"), add("WM_DESTROY", "Close it")), qe, pipe, say, el("div", { class: "row" }, tog)); draw(); tick();
  },

  /* Stage 3 */
  grid(box) {
    let x = 10, y = 7; const pic = el("div"), text = el("div", { class: "big" });
    const rx = range("cell_x", 0, 19, x, v => { x = v; draw(); }), ry = range("cell_y", 0, 14, y, v => { y = v; draw(); });
    pic.addEventListener("click", e => { const b = pic.firstChild.getBoundingClientRect(); x = Math.min(19, Math.floor((e.clientX - b.left) / b.width * 20)); y = Math.min(14, Math.floor((e.clientY - b.top) / b.height * 15)); rx.value = x; ry.value = y; draw(); });
    function draw() {
      let s = `<rect width="640" height="480" fill="#141820"/>`; for (let i = 1; i < 20; i++) s += `<path d="M${i * 32} 0V480" stroke="#26303a"/>`; for (let i = 1; i < 15; i++) s += `<path d="M0 ${i * 32}H640" stroke="#26303a"/>`;
      pic.innerHTML = svg(640, 480, s + `<rect x="${x * 32}" y="${y * 32}" width="32" height="32" fill="#40d060"/>`, `Cell ${x}, ${y}`).innerHTML;
      text.textContent = `cell_x = ${x}, cell_y = ${y}\n\nleft   = ${x} * 32 = ${x * 32}\ntop    = ${y} * 32 = ${y * 32}\nright  = ${x * 32} + 32 = ${x * 32 + 32}\nbottom = ${y * 32} + 32 = ${y * 32 + 32}`;
    }
    box.append(el("p", {}, "Click a cell, or use the sliders."), el("div", { class: "cols" }, pic, el("div", {}, text, el("label", {}, "cell_x", rx), el("label", {}, "cell_y", ry)))); draw();
  },
  color(box) {
    const i = el("input", { type: "color", value: "#40d060", "aria-label": "Pick a color", oninput: draw }), t = el("div", { class: "big" });
    function draw() { const [r, g, b] = i.value.slice(1).toUpperCase().match(/../g); t.innerHTML = `Web:  #<b style="color:#ff8f88">${r}</b><b class="good">${g}</b><b style="color:#7cb7ff">${b}</b>\nGDI:  0x00<b style="color:#7cb7ff">${b}</b><b class="good">${g}</b><b style="color:#ff8f88">${r}</b>`; }
    box.append(el("div", { class: "row" }, i, t)); draw();
  },

  /* Stage 4 */
  wrap(box) {
    let x = 1, fix = true, last = ""; const strip = el("div", { class: "strip" }), t = el("div", { class: "big" }), c = el("input", { type: "checkbox", checked: true, onchange: () => { fix = c.checked; } });
    const move = d => { const sum = x + d + (fix ? 20 : 0), u = sum >>> 0, r = u % 20; last = `(${x} ${d < 0 ? "- 1" : "+ 1"}${fix ? " + 20" : ""}) = ${sum}${sum < 0 ? `, which div reads as ${fmt(u)}` : ""}\n${fmt(u)} % 20 = ${r}`; const bad = sum < 0; x = r; draw(bad); };
    function draw(bad) { strip.replaceChildren(...Array.from({ length: 20 }, (_, i) => el("i", { class: i === x ? "on" : "" }))); t.textContent = last || "Press Left a few times."; t.className = "big" + (bad ? " bad" : ""); }
    box.append(strip, el("div", { class: "row" }, btn("Left", () => move(-1)), btn("Right", () => move(1)), el("label", { class: "row" }, c, "Add 20 first")), t); draw();
  },

  /* Stage 5 */
  ring(box) {
    const path = []; for (let x = 0; x < 8; x++) path.push([x, 0]); for (const x of [7, 6, 5, 4, 3, 2, 1, 0]) path.push([x, 1]); for (let x = 0; x < 8; x++) path.push([x, 2]); for (const x of [7, 6, 5, 4, 3, 2, 1, 0]) path.push([x, 3]);
    let pos, head, len, mem; const ring = el("div", { class: "ring" }), pic = el("div"), t = el("div", { class: "big" });
    const cellAt = p => { const [x, y] = path[p % 32]; return y * 8 + x; };
    const reset = () => { pos = 2; head = 2; len = 3; mem = Array(16).fill(null); [0, 1, 2].forEach(i => mem[i] = cellAt(i)); t.textContent = "head = 2, length = 3"; draw(); };
    const move = eat => { const o = head; head = (head + 1) & 15; pos++; mem[head] = cellAt(pos); if (eat && len < 15) len++; t.textContent = `head = (${o} + 1) & 15 = ${head}\nsnake[${head}] = ${mem[head]}${eat ? `\nlength = ${len}` : ""}`; draw(); };
    function draw() {
      const inside = i => ((head - i) & 15) < len; ring.replaceChildren(...mem.map((v, i) => el("div", { class: i === head ? "head" : inside(i) ? "in" : "" }, el("small", {}, i), v === null ? "-" : v)));
      let s = `<rect width="320" height="160" fill="#141820"/>`; for (let i = len - 1; i >= 0; i--) { const c = mem[(head - i) & 15]; s += `<rect x="${c % 8 * 40 + 1}" y="${(c >> 3) * 40 + 1}" width="38" height="38" fill="${i ? "#1f7a38" : "#40d060"}"/><text x="${c % 8 * 40 + 20}" y="${(c >> 3) * 40 + 25}" font-size="13" text-anchor="middle" fill="${i ? "#d9f7e0" : "#06210d"}">${c}</text>`; }
      pic.replaceChildren(svg(320, 160, s, `Snake of length ${len}`));
    }
    box.append(el("p", {}, "A small version, with 16 slots and an 8 by 4 board. Green slots are the snake, and the brightest is the head. Gray numbers are leftovers."), ring, el("div", { class: "cols" }, pic, el("div", {}, t, el("div", { class: "row", style: "margin-top:12px" }, btn("Move", () => move()), btn("Eat and move", () => move(true)), btn("Reset", reset))))); reset();
  },

  /* Stage 6 */
  rng(box) {
    let s = 1; const seen = new Map(), bits = el("div", { class: "bits", "aria-hidden": "true" }), pic = el("div"), t = el("div", { class: "big" });
    const next = () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; const c = (s >>> 0) % 300; seen.set(c, (seen.get(c) || 0) + 1); return c; };
    function draw(c) {
      bits.replaceChildren(...[...(s >>> 0).toString(2).padStart(32, "0")].map(b => el("i", { class: b === "1" ? "on" : "" })));
      let g = `<rect width="400" height="300" fill="#141820"/>`; for (const [k, n] of seen) g += `<rect x="${k % 20 * 20 + 1}" y="${(k / 20 | 0) * 20 + 1}" width="18" height="18" fill="#ff5f56" opacity="${k === c ? 1 : Math.min(.65, .12 + n * .09)}"/>`; pic.replaceChildren(svg(400, 300, g, "Where food has landed"));
      t.textContent = c === undefined ? "state = 1" : `state = ${fmt(s >>> 0)}\nstate % 300 = ${c}\ncolumn ${c % 20}, row ${c / 20 | 0}\n\n${fmt([...seen.values()].reduce((a, b) => a + b, 0))} so far`;
    }
    box.append(bits, el("div", { class: "cols" }, pic, el("div", {}, t, el("div", { class: "row", style: "margin-top:12px" }, btn("Next", () => draw(next())), btn("Next 300", () => { let c; for (let i = 0; i < 300; i++) c = next(); draw(c); }))))); draw();
  },

  /* Stage 7 */
  bounds(box) {
    const t = el("div", { class: "big" }), strip = el("div", { class: "strip" });
    const draw = x => { const u = x >>> 0, out = u >= 20; strip.replaceChildren(...Array.from({ length: 20 }, (_, i) => el("i", { class: i === x ? "on" : "" }))); t.innerHTML = `edx = ${x}   bits: ${hex8(x)}\nas unsigned: ${fmt(u)}\n\ncmp edx, 20\njae .crash    ${out ? `<b class="bad">${fmt(u)} >= 20, so it jumps</b>` : `<b class="good">${u} < 20, so it carries on</b>`}`; };
    box.append(range("Column", -4, 23, -1, draw), strip, t); draw(-1);
  },

  /* Stage 8 */
  buffer(box) {
    const old = [[6, 4], [5, 4], [4, 4], [3, 4], [2, 4]], now = [[7, 4], [6, 4], [5, 4], [4, 4], [3, 4]], a = el("div"), b = el("div"), say = el("p", { class: "say" });
    const pic = (cells, food, blank) => `<rect width="240" height="160" fill="#141820"/>` + (blank ? "" : (food ? `<rect x="181" y="41" width="18" height="18" fill="#ff5f56"/>` : "") + cells.map(([x, y]) => `<rect x="${x * 20 + 1}" y="${y * 20 + 1}" width="18" height="18" fill="#40d060"/>`).join(""));
    const draw = v => { const k = v < 12 ? -1 : v < 25 ? 0 : v < 38 ? 1 : Math.min(6, 2 + Math.floor((v - 38) / 9)); a.replaceChildren(svg(240, 160, k < 0 ? pic(old, true) : pic(now.slice(0, Math.max(0, k - 1)), k >= 1, k === 0), "Drawing straight to the window")); b.replaceChildren(svg(240, 160, v < 88 ? pic(old, true) : pic(now, true), "Double buffered")); say.textContent = v < 12 ? "The last frame is on screen." : v < 25 ? "The left window was just erased. If the monitor refreshes now, you see a blank." : v < 38 ? "Food is drawn. The snake isn't." : k < 6 ? `${k - 1} of 5 segments drawn on the left.` : v < 88 ? "The left is finished. The right is about to copy." : "BitBlt copied the whole picture at once on the right."; };
    box.append(el("div", { class: "cols" }, el("div", {}, a, el("p", { style: "margin-top:8px" }, "Straight to the window")), el("div", {}, b, el("p", { style: "margin-top:8px" }, "Off screen, then one copy"))), range("Time inside one frame", 0, 100, 18, draw), say); draw(18);
  },
  digits(box) {
    const i = el("input", { type: "number", min: 0, max: 4294967295, value: 297, "aria-label": "Number", oninput: draw }), t = el("div", { class: "big" });
    function draw() { let n = Math.min(4294967295, Math.max(0, Math.floor(+i.value) || 0)), out = "", s = ""; do { const d = n % 10; out = d + out; s += `${String(n).padStart(10)} / 10 = ${String(Math.floor(n / 10)).padEnd(9)} remainder <b class="good">${d}</b>   "${out}"\n`; n = Math.floor(n / 10); } while (n); t.innerHTML = s.trimEnd(); t.style.whiteSpace = "pre"; t.style.overflowX = "auto"; }
    box.append(el("label", {}, "Number ", i), t); draw();
  }
};
$$("[data-widget]").forEach(b => W[b.dataset.widget](b));
}
