#!/usr/bin/env python3
"""Draw assets/demo.gif and every stage's screenshot.png from the game itself.

record_game.js plays the real .asm files in the emulator, and this turns what
they draw into images. Needs Node and: pip install pillow
"""
import json
import os
import pathlib
import re
import subprocess

from PIL import Image, ImageDraw, ImageFont

ROOT = pathlib.Path(__file__).resolve().parent.parent
# The game asks Windows for Segoe UI. Set GAME_FONT to use another file.
FONTS = [os.environ.get("GAME_FONT", ""), "C:/Windows/Fonts/seguisb.ttf", "DejaVuSans.ttf"]


def font(px):
    for name in filter(None, FONTS):
        try:
            return ImageFont.truetype(name, px)
        except OSError:
            pass
    return ImageFont.load_default(px)


def draw(frame):
    image = Image.new("RGB", (frame["w"], frame["h"]), (20, 24, 32))
    pen = ImageDraw.Draw(image)
    for op in frame["ops"]:
        color = tuple(map(int, re.findall(r"\d+", op["color"])))
        if "text" in op:
            pen.text((op["x"], op["y"]), op["text"], fill=color, font=font(op["px"]), anchor="mm" if op["center"] else "lm")
        else:
            pen.rectangle((op["x"], op["y"], op["x"] + op["w"] - 1, op["y"] + op["h"] - 1), fill=color)
    return image


run = subprocess.run(["node", str(ROOT / "tools" / "record_game.js")], stdout=subprocess.PIPE, check=True, encoding="utf-8")
data = json.loads(run.stdout)
for stage, frame in data["shots"].items():
    draw(frame).quantize(32, dither=Image.Dither.NONE).save(ROOT / "lessons" / stage / "screenshot.png", optimize=True)

frames = [draw(f) for f in data["game"]]
palette = frames[-1].quantize(32, dither=Image.Dither.NONE)
frames = [f.quantize(palette=palette, dither=Image.Dither.NONE) for f in frames]
(ROOT / "assets").mkdir(exist_ok=True)
out = ROOT / "assets" / "demo.gif"
frames[0].save(out, save_all=True, append_images=frames[1:], duration=[f["ms"] for f in data["game"]], loop=0, optimize=False)
print(f"{len(frames)} frames, {sum(f['ms'] for f in data['game']) / 1000:.0f} seconds, {out.stat().st_size // 1024} KB")
