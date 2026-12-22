# Stage 1: Exit

The smallest useful Windows program. It starts, exits with code 42, and proves your toolchain works.

## What's in the file

An `.exe` is a set of headers describing how to load it, followed by your code and data. For a program this small, the headers are most of it. This is the finished stage 1 program, all 2,048 bytes. Tap a region to see what it is.

<!-- widget: pe -->

When you run it, Windows maps the file into memory, fills in the addresses of the functions it imports, and jumps to the **entry point**. Here that's our `start` label. There's no `main` and no C runtime.

## Asking Windows to do something

A Linux program can talk to the kernel directly with `syscall`. On Windows the syscall numbers change between versions, so programs call functions in DLLs instead. `ExitProcess` lives in `kernel32.dll`.

```nasm
extern ExitProcess      ; "someone else defines this"
```

The linker sees that name, finds it in `kernel32.lib`, and adds it to the import table.

## The stack at a call

Windows calls your entry point like any other function, so the rules from stage 0 apply. `rsp` is 8 past a multiple of 16, and `ExitProcess` wants it aligned with 32 bytes of shadow space. Find the smallest number that works:

<!-- widget: stack -->

Getting this wrong is the classic Windows assembly bug. The function you call may work anyway, or it may crash deep inside a DLL on an instruction like `movaps`, which requires aligned memory. If you ever see an access violation on a `movaps`, check your stack first.

## Your turn

### 1. Reserve the stack space

<!-- answer 1 -->

### 2. Call ExitProcess with 42

<!-- answer 2 -->

<!-- workbench -->

Until you fill it in, the program runs straight into `int3`, a breakpoint instruction placed there to catch exactly that.

On your own machine, check the exit code after running it: `echo %errorlevel%` in Command Prompt, or `$LASTEXITCODE` in PowerShell.

## Things to try

- Change the stack space to 32 and run it here. Then build it and see whether real Windows complains. It might not, which is what makes this bug nasty.
- Open the `.exe` in x64dbg or PE-bear and find `B9 2A 00 00 00`. That's `mov ecx, 42`.
