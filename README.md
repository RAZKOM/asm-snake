<div align="center">

# asm-snake

**Snake for Windows in pure x86-64 assembly, and a course that teaches you to write it.**

<a href="https://asm.razkom.com"><img src="https://img.shields.io/badge/Start_the_course-asm.razkom.com-ff5f56?style=for-the-badge&labelColor=1a1a1e" alt="Start the course at asm.razkom.com"></a>

<img src="assets/demo.gif" alt="A game of Snake: the green snake chases red food, gets longer and speeds up as the score climbs to 25" width="640">

</div>

The whole game is a 5,632-byte `.exe`. It has no C runtime and no engine, just calls to the DLLs that come with Windows.

You build it yourself in nine stages. Each one is a complete program with a few pieces missing, and you write those pieces. If you can already program in something, you can start at stage 0.

**You don't need to install anything.** The site runs your assembly in the browser, on a phone too, and checks each piece as you go. If you misalign the stack or forget to clear a register, it tells you which line. When you want the real thing, build the `.exe`.

## A taste

The board is 20 columns wide. Has the snake hit the left or right wall? That sounds like two checks, but it only takes one:

```nasm
cmp     edx, 20         ; edx = the column the head is moving to
jae     .crash          ; too far right, or too far left
```

`jae` treats the number as unsigned, so column -1 looks like 4,294,967,295. That's also "20 or more".

## The stages

| | You make | You learn |
|---|---|---|
| [0](lessons/00-refresher) | Six small functions | Registers, flags, memory, modulus, calling conventions |
| [1](lessons/01-exit) | A program that exits | What's inside an `.exe`, stack alignment |
| [2](lessons/02-window) | An empty window | The message loop, structs, a call with 12 arguments |
| [3](lessons/03-rectangle) | A green square | Painting, pixels, colors |
| [4](lessons/04-movement) | A square you can steer | Timers, keyboard input, lookup tables |
| [5](lessons/05-body) | A snake | Ring buffers, bit masks |
| [6](lessons/06-food) | Food | Random numbers |
| [7](lessons/07-collisions) | A way to lose | Bounds checks, collisions, restarting |
| [8](lessons/08-polish) | The finished game | Double buffering, printing numbers |

Just here to read the code? The finished game is [`solution.asm`](lessons/08-polish/solution.asm) in stage 8, about 540 commented lines. The window setup is in [`app.inc`](inc/app.inc).

## Build the game

You need Windows, [NASM](https://www.nasm.us), and Visual Studio with the "Desktop development with C++" workload, which includes the linker.

```
winget install NASM.NASM
git clone https://github.com/RAZKOM/asm-snake
cd asm-snake
.\build.bat 08-polish solution
.\bin\08-polish-solution.exe
```

Steer with the arrow keys. Space starts a new game.

To do the course on your own machine, edit `exercise.asm` in a stage's folder and build it with `.\build.bat 04-movement`. On Linux or WSL, `build.sh` makes the same Windows programs.

Want to fix something, or turn another game into a course like this? See [AUTHORING.md](AUTHORING.md).
