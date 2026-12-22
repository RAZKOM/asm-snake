#!/usr/bin/env python3
"""Generate each lesson's exercise.asm from its solution.asm.

Code between "; --- TODO n ---" and "; --- END n ---" is removed.
"; HINT:" lines inside the block are kept. Edit solution.asm, never
exercise.asm, then run this again.
"""
import pathlib
import re

root = pathlib.Path(__file__).resolve().parent.parent
for solution in sorted(root.glob("lessons/*/solution.asm")):
    out, inside = [], None
    for number, line in enumerate(solution.read_text(encoding="utf-8").splitlines(), 1):
        begin = re.match(r"\s*; --- TODO (\d+) ---$", line)
        end = re.match(r"\s*; --- END (\d+) ---$", line)
        if begin:
            assert inside is None, f"{solution}:{number}: nested TODO"
            inside = begin[1]
        elif end:
            assert inside == end[1], f"{solution}:{number}: unmatched END"
            out.append("")
            inside = None
        elif inside and "; HINT:" not in line:
            continue
        out.append(line.replace("; HINT:", ";"))
    assert inside is None, f"{solution}: TODO {inside} never ends"
    solution.with_name("exercise.asm").write_text("\n".join(out) + "\n", encoding="utf-8", newline="\n")
    print(solution.parent.name)
