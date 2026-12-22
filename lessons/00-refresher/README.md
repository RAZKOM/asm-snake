# Stage 0: Refresher

Six tiny functions, each about one idea. If you've read disassembly before, most of this is recall. If you haven't, it's enough to start on.

## Registers

A register is a 64-bit variable built into the CPU. You get sixteen, and three facts about them cover most of this course:

- **They have smaller views.** `eax` is the low 32 bits of `rax`. `ax` is the low 16, `al` the low 8. Same storage, different width.
- **Writing `eax` clears the top half of `rax`.** Writing `ax` or `al` doesn't.
- **Some are yours to wreck and some aren't.** On Windows x64, a function may freely overwrite `rax rcx rdx r8 r9 r10 r11`. It must hand back `rbx rsi rdi rbp r12 r13 r14 r15` unchanged.

Arguments arrive in `rcx`, `rdx`, `r8` and `r9`, in that order. The result goes back in `rax`.

Step through a few snippets and watch what changes. You can edit `ecx` and `edx` first.

<!-- widget: stepper -->

## Flags and jumps

There is no `if`. `cmp a, b` subtracts, throws the answer away, and keeps four one-bit notes about it, called flags. A conditional jump then reads them.

| After `cmp a, b` | Signed | Unsigned |
|---|---|---|
| jump if a > b | `jg` | `ja` |
| jump if a >= b | `jge` | `jae` |
| jump if a < b | `jl` | `jb` |
| jump if a = b | `je` | `je` |

The CPU doesn't know whether your number is signed. `0xFFFFFFFF` is -1 to `jl` and 4,294,967,295 to `jb`. You pick by picking the jump, and stage 7 turns that into a trick.

## Memory

Square brackets mean "the memory at this address".

```nasm
mov  eax, [rcx]         ; load 4 bytes from the address in rcx
mov  [rcx], eax         ; store them
mov  eax, [r10 + rax*4] ; index into an array of 4-byte numbers
lea  rdx, [name]        ; no load: just compute the address
```

`lea` looks like a load, but it only does the arithmetic inside the brackets. It's how you get a pointer.

## Modulus

There are three patterns, and you'll meet all three in disassembly.

**Any divisor.** `div ecx` divides the 64-bit number `edx:eax` by `ecx`. The quotient lands in `eax` and the remainder in `edx`. Zero `edx` first, or you're dividing a much bigger number than you meant to.

```nasm
xor  edx, edx
div  ecx                ; eax = quotient, edx = remainder
```

**A power of two.** The remainder is just the low bits, so `x % 8` is `and eax, 7`. This only works for unsigned numbers.

**A constant, as compilers do it.** Division is slow, so compilers multiply by a scaled reciprocal instead. If you see a multiply by something like `0xCCCCCCCD` followed by a right shift, that's a division (that one is by 5, or by 10 with one more bit of shift). For modulus, the compiler then multiplies back and subtracts. You won't write this one here. You just want to recognize it.

<!-- widget: modulus -->

## Calling a function

Before each `call` on Windows x64:

1. `rsp` must be a multiple of 16.
2. There must be 32 free bytes at `[rsp]`, called shadow space, that the callee may scribble on.

`call` pushes an 8-byte return address, so on entry to any function `rsp` is always 8 past a multiple of 16. That's why you see `sub rsp, 40` everywhere: 32 bytes of shadow space plus 8 to fix the alignment. If you've also pushed one register, that push already fixed it, and `sub rsp, 32` is enough.

## Your turn

The checker prints PASS or FAIL for each function. `got 57005` means you never set `eax`: that's `0xDEAD`, which the checker leaves there before each call.

### 1. Add two numbers

<!-- answer 1 -->

### 2. Pick the larger one

The inputs are signed, so use a signed jump.

<!-- answer 2 -->

### 3. Add up an array

Test the count before the first load. Otherwise an empty array reads memory it shouldn't.

<!-- answer 3 -->

### 4. Modulus with any divisor

The divisor arrives in `edx`, which `div` needs for itself. Move it first.

<!-- answer 4 -->

### 5. Modulus by 8, without `div`

<!-- answer 5 -->

### 6. Call another function twice

The hard one. `square` wipes every register it's allowed to, so think about where the second number is waiting while the first call runs.

<!-- answer 6 -->

<!-- workbench -->

## Things to try

- In exercise 4, delete the `xor edx, edx` and see what the checker reports.
- In exercise 6, change `sub rsp, 32` to `sub rsp, 40`. The answer is still right, but the stack isn't.
- Read [`check.inc`](../../inc/check.inc). It's a complete console program, and you now know nearly everything in it.
