#!/usr/bin/env python3
"""Describe the bytes of a small .exe, for the figure in stage 1.

Usage: python3 tools/pe_map.py stage1.exe > site/pe.json
"""
import json
import re
import struct
import sys

data = open(sys.argv[1], "rb").read()
u16 = lambda o: struct.unpack_from("<H", data, o)[0]
u32 = lambda o: struct.unpack_from("<I", data, o)[0]
regions = []


def add(name, at, size, color, about, lines=None):
    regions.append(dict(name=name, at=at, size=size, color=color, about=about, lines=lines))


pe = u32(0x3C)
optional = pe + 24
optional_size = u16(pe + 20)
sections = optional + optional_size
count = u16(pe + 6)
dirs = optional + 112
entry = u32(optional + 16)
table = []
for i in range(count):
    o = sections + i * 40
    table.append(dict(name=data[o:o + 8].rstrip(b"\0").decode(), vsize=u32(o + 8), va=u32(o + 12), raw=u32(o + 20), rawsize=u32(o + 16)))

add("DOS header", 0, 64, "#8a8a96", "Left over from MS-DOS. Windows checks for MZ at the start, then reads the offset of the real header from the last four bytes.",
    [f'{data[0]:02X} {data[1]:02X}         "MZ"', f"{data[0x3C:0x40].hex(' ').upper()}   offset of the PE header: 0x{pe:X}"])
if pe > 64:
    add("DOS stub", 64, pe - 64, "#5f6f8f", "A tiny DOS program. If you run the file in DOS, it prints an error and quits. Windows never touches it.")
add("PE header", pe, 24, "#ff5f56", "The real start. It names the CPU and says how many sections there are.",
    [f'{data[pe:pe + 4].hex(" ").upper()}   "PE"', f"{data[pe + 4:pe + 6].hex(' ').upper()}         machine: x64", f"{data[pe + 6:pe + 8].hex(' ').upper()}         {count} sections"])
add("Optional header", optional, 112, "#e6b450", "Not optional. It has the entry point, where the program would like to be loaded, and whether it's a console or window program.",
    [f"entry point    0x{entry:X}", f"image base     0x{struct.unpack_from('<Q', data, optional + 24)[0]:X}", f"subsystem      {u16(optional + 68)} (console)"])
add("Data directories", dirs, optional_size - 112, "#c4a5f5", "Sixteen pairs of address and size, pointing at things like imports and exports. Most are empty here.",
    [f"imports        0x{u32(dirs + 8):X}, {u32(dirs + 12)} bytes"])
add("Section table", sections, count * 40, "#7cb7ff", "One 40-byte entry per section: its name, where it sits in the file, and where it goes in memory.",
    [f"{s['name']:<8} file 0x{s['raw']:<5X} memory 0x{s['va']:X}" for s in table])
for s in table:
    if s["name"] == ".text":
        at = s["raw"]
        assert data[at:at + 9] == bytes.fromhex("4883EC28B92A000000"), "stage 1 code changed: update pe_map.py"
        rows = [(4, "sub rsp, 40"), (5, "mov ecx, 42"), (5, "call ExitProcess"), (1, "int3")]
        lines, o = [], at
        for n, text in rows:
            lines.append(f"{data[o:o + n].hex(' ').upper():<16} {text}")
            o += n
        add("Your code", at, s["vsize"], "#40d060", "The .text section. Four instructions you wrote, plus a short jump the linker added to reach ExitProcess through the import table.", lines)
    elif s["vsize"]:
        add("Imports" if s["va"] <= u32(dirs + 8) < s["va"] + s["vsize"] else s["name"], s["raw"], min(s["vsize"], s["rawsize"]), "#ff9f5a",
            "The names of the functions you call and the DLLs they live in. Windows writes their real addresses here before your code starts.",
            [t.decode() for t in re.findall(rb"[A-Za-z0-9_.]{6,}", data[s["raw"]:s["raw"] + s["vsize"]])])
json.dump(dict(hex=data.hex(), regions=regions), sys.stdout)
