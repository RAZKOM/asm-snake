#!/usr/bin/env python3
"""Build the static site into docs/ from lessons/, inc/ and site/.

Needs: pip install markdown
"""
import html
import json
import pathlib
import re
import shutil

import markdown


def write(path, text):
    path.write_text(text, encoding="utf-8", newline="\n")

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "docs"
SITE = ROOT / "site"
# Set these if you want links to the repo and a CNAME file for GitHub Pages.
CONFIG = json.loads((SITE / "config.json").read_text(encoding="utf-8"))

BLURBS = {
    "00": "Registers, jumps, memory, three kinds of modulus, and calling functions. Six short exercises.",
    "01": "The smallest useful .exe, byte by byte, and the stack rule that trips everyone up.",
    "02": "A message loop, a window procedure, and a function with twelve arguments.",
    "03": "WM_PAINT, cells and pixels, and why your red comes out blue.",
    "04": "A timer, arrow keys, a lookup table, and wrapping around the edges with modulus.",
    "05": "A ring buffer, so a 300-segment snake moves as fast as a 3-segment one.",
    "06": "A random number generator in nine instructions, and growing for free.",
    "07": "Walls, biting yourself, restarting, and the U-turn bug every Snake has once.",
    "08": "Double buffering, a score, and speeding up. The finished game.",
}
THUMBS = {
    "00": "PASS  4  mod_any\nPASS  5  mod_8\n\n6 of 6 pass",
    "01": "> 01-exit\n> echo %errorlevel%\n42",
}


def page(title, description, body, scripts, current=None):
    trail = "".join(
        f'<li><a href="{l["id"]}.html" data-stage="{l["id"]}" title="Stage {l["n"]}: {html.escape(l["title"])}"'
        f'{" class=now aria-current=page" if l is current else ""}>{l["n"]}</a></li>'
        for l in LESSONS)
    tags = "".join(f'<script src="{s}"></script>\n' for s in scripts)
    repo = f'<a href="{CONFIG["repo"]}">Source on GitHub</a>. ' if CONFIG.get("repo") else ""
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{html.escape(title)}</title>
<meta name="description" content="{html.escape(description)}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#0c0c0e">
<link rel="icon" href="favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&amp;family=JetBrains+Mono:wght@400;500;600;700&amp;display=swap">
<link rel="stylesheet" href="style.css">
</head>
<body>
<header class="site-head"><div class="wrap">
<div class="brand"><a href="https://razkom.com/">RAZKOM</a><span>/</span><a class="here" href="index.html">asm-snake</a></div>
<nav aria-label="Stages"><ol class="trail">{trail}</ol></nav>
</div></header>
<main>
{body}
</main>
<footer><div class="wrap">{repo}The browser version is a small emulator, not Windows. The .exe you build is the real thing.</div></footer>
{tags}</body>
</html>
"""


def snippet(source, n):
    """The solution lines inside TODO n, without the hints."""
    block = re.search(rf"; --- TODO {n} ---\n(.*?)\n\s*; --- END {n} ---", source, re.S)[1]
    lines = [l for l in block.split("\n") if "; HINT:" not in l]
    return "\n".join(l[4:] if l.startswith("    ") else l for l in lines)


def render(lesson):
    text = (lesson["dir"] / "README.md").read_text(encoding="utf-8")
    solution = (lesson["dir"] / "solution.asm").read_text(encoding="utf-8")
    text = re.sub(r"<!-- widget: (\w+) -->", r'<div class="fig" data-widget="\1"></div>', text)
    text = text.replace("<!-- workbench -->", f'<div class="bench wide" data-bench="{lesson["id"]}"></div>')
    text = re.sub(r"<!-- answer (\d+) -->", lambda m:
                  '<details class="answer"><summary>Show the answer</summary><pre><code class="language-nasm">'
                  + html.escape(snippet(solution, m[1])) + "</code></pre></details>", text)
    text = text.replace("(screenshot.png)", f'({lesson["id"]}.png)')
    repo = CONFIG.get("repo")
    # Links into the repo only work on the site when it knows where the repo is.
    text = re.sub(r"\[([^\]]+)\]\(\.\./\.\./([^)]+)\)", lambda m: f"[{m[1]}]({repo}/blob/main/{m[2]})" if repo else m[1], text)
    body = markdown.markdown(text, extensions=["fenced_code", "tables", "sane_lists"])
    i = LESSONS.index(lesson)
    back = f'<a class="btn" href="{LESSONS[i - 1]["id"]}.html">Back to stage {i - 1}</a>' if i else "<span></span>"
    on = (f'<a class="btn" data-next href="{LESSONS[i + 1]["id"]}.html">Stage {i + 1}: {html.escape(LESSONS[i + 1]["title"])}</a>'
          if i + 1 < len(LESSONS) else '<a class="btn" href="index.html">All stages</a>')
    return f'<article class="lesson wrap prose">{body}<nav class="next wide" aria-label="Previous and next stage">{back}{on}</nav></article>'


def home():
    rows = []
    for l in LESSONS:
        if l["n"] == 2:
            thumb = '<div class="thumb mini" aria-hidden="true"><div class="win-bar">Snake <span>×</span></div></div>'
        elif l["n"] < 2:
            thumb = f'<div class="thumb term" aria-hidden="true">{THUMBS[l["num"]]}</div>'
        else:
            thumb = f'<img class="thumb" src="{l["id"]}.png" alt="" loading="lazy">'
        rows.append(f'<li><a href="{l["id"]}.html" data-stage="{l["id"]}"><span class="num">{l["n"]}</span>'
                    f'<div><h3>{html.escape(l["title"])}</h3><p>{html.escape(BLURBS[l["num"]])}</p></div>{thumb}</a></li>')
    return (SITE / "home.html").read_text(encoding="utf-8").replace("{{stages}}", "\n".join(rows))


LESSONS = []
for d in sorted((ROOT / "lessons").iterdir()):
    title = re.match(r"# Stage \d+: (.+)", (d / "README.md").read_text(encoding="utf-8"))[1]
    LESSONS.append(dict(id=d.name, num=d.name[:2], n=int(d.name[:2]), title=title, dir=d))

OUT.mkdir(exist_ok=True)
for old in OUT.iterdir():
    if old.is_file():
        old.unlink()
for name in ("style.css", "emu.js", "checks.js", "course.js", "widgets.js", "favicon.svg"):
    shutil.copy(SITE / name, OUT / name)
write(OUT / ".nojekyll", "")
if CONFIG.get("domain"):
    write(OUT / "CNAME", CONFIG["domain"] + "\n")

inc = {p.name: p.read_text(encoding="utf-8") for p in sorted((ROOT / "inc").iterdir())}
src = {l["id"]: {k: (l["dir"] / f"{k}.asm").read_text(encoding="utf-8") for k in ("exercise", "solution")} for l in LESSONS}
write(OUT / "sources.js",
    "// Built from lessons/ and inc/ by tools/build_site.py. Don't edit.\n"
    f"window.ASM_INC = {json.dumps(inc, indent=1)};\nwindow.ASM_SRC = {json.dumps(src, indent=1)};\n"
    f"window.ASM_PE = {(SITE / 'pe.json').read_text(encoding='utf-8')};\n")

scripts = ["sources.js", "emu.js", "checks.js", "course.js"]
write(OUT / "index.html", page("Write Snake in x86-64 assembly", "A guided course: nine stages from a refresher to a real Windows .exe, with exercises that run in your browser.", home(), scripts))
for l in LESSONS:
    if (l["dir"] / "screenshot.png").exists():
        shutil.copy(l["dir"] / "screenshot.png", OUT / f'{l["id"]}.png')
    write(OUT / f'{l["id"]}.html', page(f'Stage {l["n"]}: {l["title"]} | asm-snake', BLURBS[l["num"]], render(l), scripts + ["widgets.js"], l))
print(f"Built {len(LESSONS) + 1} pages in {OUT}")
