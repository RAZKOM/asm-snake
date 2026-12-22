# Turning a game into a course

This works for a person or for a set of agents. Each step has something you can run at the end, so a mistake doesn't travel.

## 1. Build the game in stages

Don't write the whole game and cut it up afterwards. The pieces of a finished program depend on each other and don't run alone.

- Every stage is a complete program that builds and does something you can see.
- Each stage adds one idea. If the summary needs "and" twice, split it.
- Code that's been taught moves to an include file once it stops being interesting.

Done when every `solution.asm` builds, runs, and has been played on real Windows.

## 2. Mark the exercises

In `solution.asm`, wrap the lines the learner should write:

```nasm
    ; --- TODO 1 ---
    ; HINT: What to do, and which instructions help.
    mov     eax, ecx
    ; --- END 1 ---
```

`tools/make_exercises.py` removes the code and keeps the hints. Never edit `exercise.asm` by hand.

- Two to four per stage, each about 2 to 12 lines.
- Pick the lines that carry the idea, not setup code.
- The blank version must still assemble, and shouldn't hang.

## 3. Write a check for each one

Add them to `site/checks.js`. A check should test one TODO even if the others are blank, and its message should say what was expected and what happened.

`node tools/test_emulator.js` confirms that solutions pass every check and that every blank fails at least one. If the game calls a Windows function the emulator doesn't have, add it to `APIS` in `site/emu.js`.

## 4. Write the lesson

One `README.md` per stage. These markers are invisible on GitHub and become live parts of the site:

| Marker | Becomes |
|---|---|
| `<!-- widget: name -->` | A figure from `site/widgets.js` |
| `<!-- answer 1 -->` | A fold-out with the code from TODO 1 |
| `<!-- workbench -->` | The editor, the running program and the checks |

Say why before how. End with a few experiments that break something on purpose.

## 5. Check it with fresh eyes

A confident, wrong comment is the worst bug a course can have. Give this step to someone, or some agent, that didn't write the lesson:

- Does each comment match the instruction beside it? Check register names, sizes and signedness.
- Is every number in the text right? Offsets, stack sizes, constants.
- At each `call`, is `rsp` a multiple of 16, with 32 free bytes above it?
- Is anything in `rax`, `rcx`, `rdx` or `r8` to `r11` still needed after a call?
- Do the "things to try" really do what the text says?

Then build and play every stage on real Windows. The emulator is strict, but it isn't Windows.

## Working on this repo

```
lessons/   text, exercise and solution for each stage
inc/       Windows constants and structs, the stage 0 checker, shared window code
site/      the emulator, checks, figures and styles
tools/     the scripts below
docs/      the built site (generated, don't edit)
```

After a change, run these:

```
python tools/make_exercises.py      # exercise.asm comes from solution.asm
node tools/test_emulator.js         # runs every stage and every check
python tools/make_images.py         # the GIF and screenshots, if the game looks different
python tools/build_site.py          # writes docs/
```

The Python scripts need `pip install markdown pillow`.
