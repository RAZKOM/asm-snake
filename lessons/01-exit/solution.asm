; Lesson 01: the smallest useful Windows program.
; It does one thing: exit with code 42.

default rel                     ; address memory relative to rip
bits 64

extern ExitProcess              ; lives in kernel32.dll

section .text
global start

start:
    ; --- TODO 1 ---
    ; HINT: Reserve 32 bytes of shadow space, plus 8 to align the stack.
    ; HINT: One instruction.
    sub     rsp, 40
    ; --- END 1 ---

    ; --- TODO 2 ---
    ; HINT: ExitProcess(42). The first argument goes in ecx.
    ; HINT: Two instructions.
    mov     ecx, 42
    call    ExitProcess
    ; --- END 2 ---

    int3                        ; never reached: ExitProcess doesn't return
