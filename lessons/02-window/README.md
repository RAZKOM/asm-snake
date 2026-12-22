# Stage 2: A window

About a hundred lines for an empty window. You'll only write it once, because stage 4 moves it into an include file.

## How a Windows program runs

A console program runs top to bottom. A window program sets things up and then waits. Windows puts messages in a queue for you: a key went down, the window needs painting, the user clicked the X. Your job is a loop that takes them out one at a time.

<!-- widget: pump -->

Three functions do the work:

- `GetMessageA` waits until there's a message, then fills in a struct.
- `DispatchMessageA` hands it to your **window procedure**.
- `WndProc` is yours. Windows calls it with the window, the message number and two parameters. Handle what you care about and pass the rest to `DefWindowProcA`.

Stop the loop in the diagram and keep pressing keys. That pile-up is what "Not Responding" means.

## Structs are just offsets

`RegisterClassExA` wants a pointer to an 80-byte struct. In assembly, a struct is an agreement about which bytes mean what. NASM's `struc` gives the offsets names:

```nasm
mov  [wc + WNDCLASSEXA.hInstance], rax   ; same as [wc + 24]
```

They're all in [`win64.inc`](../../inc/win64.inc). Watch for the padding fields. A C compiler adds those silently, and here you do it yourself.

## Twelve arguments

`CreateWindowExA` takes twelve. Four go in registers, and the rest go on the stack right after the shadow space:

| Argument | Where |
|---|---|
| 1 to 4 | `rcx`, `rdx`, `r8`, `r9` |
| 5 | `[rsp + 32]` |
| 6 | `[rsp + 40]` |
| ... | 8 bytes apart |
| 12 | `[rsp + 88]` |

So `start` reserves 32 + 64 bytes, plus 8 for alignment: `sub rsp, 104`. It does that once, for the biggest call, and every smaller call reuses the space.

## Your turn

### 1. Tell Windows where WndProc is

You're storing a function's address in a struct. That's all a callback is.

<!-- answer 1 -->

### 2. Write the message loop

`GetMessageA` returns a 32-bit result that can be positive, 0 (time to quit) or -1 (error). A single signed jump covers the last two.

<!-- answer 2 -->

### 3. Notice when the window closes

Closing the window destroys it, but doesn't end your program. `PostQuitMessage` does that, by making `GetMessageA` return 0.

<!-- answer 3 -->

<!-- workbench -->

The window may look black, white or transparent on a real machine. We never said what the background should be, so nobody paints it. That's stage 3.

## Things to try

- Leave out number 3 and close the window. The program keeps running with nothing on screen. On a real PC you'd find it in Task Manager.
- Change `title`, or the width and height.
- In `WndProc`, `DefWindowProcA` is called without setting up any arguments. Why does that work?
