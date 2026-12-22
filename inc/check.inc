; The checker for lesson 00. It calls each of your functions with known
; inputs and prints PASS or FAIL. You don't need to read this file to do the
; lesson, but it's ordinary assembly, so it makes good reading afterwards.

extern ExitProcess, GetStdHandle, WriteFile, wsprintfA

STD_OUTPUT_HANDLE   equ -11
EXERCISES           equ 6

; Left in eax before every call. Seeing "got 57005" means your function
; returned without ever setting eax.
POISON              equ 0xDEAD

; Placed in rbx, rsi and rdi, which a function must hand back unchanged.
KEEP_RBX            equ 0x1111
KEEP_RSI            equ 0x2222
KEEP_RDI            equ 0x3333

struc CASE
    .func           resq 1
    .label          resq 1
    .a              resq 1
    .b              resq 1
    .expected       resd 1
    .exercise       resd 1
endstruc

section .data
numbers     dd 3, 1, 4, 1, 5

align 8
cases:
    dq add_two, t_add1, 2, 3
    dd 5, 1
    dq add_two, t_add2, 40, 2
    dd 42, 1
    dq max_of, t_max1, 3, 9
    dd 9, 2
    dq max_of, t_max2, 9, 3
    dd 9, 2
    dq max_of, t_max3, -5, 3
    dd 3, 2
    dq sum_array, t_sum1, numbers, 5
    dd 14, 3
    dq sum_array, t_sum2, numbers, 1
    dd 3, 3
    dq sum_array, t_sum3, numbers, 0
    dd 0, 3
    dq mod_any, t_mod1, 17, 5
    dd 2, 4
    dq mod_any, t_mod2, 20, 20
    dd 0, 4
    dq mod_any, t_mod3, 7, 300
    dd 7, 4
    dq mod_8, t_and1, 13, 0
    dd 5, 5
    dq mod_8, t_and2, 64, 0
    dd 0, 5
    dq sum_of_squares, t_sq1, 3, 4
    dd 25, 6
    dq sum_of_squares, t_sq2, 10, 1
    dd 101, 6
cases_end:

names       dq n1, n2, n3, n4, n5, n6

n1          db "add_two", 0
n2          db "max_of", 0
n3          db "sum_array", 0
n4          db "mod_any", 0
n5          db "mod_8", 0
n6          db "sum_of_squares", 0

t_add1      db "add_two(2, 3)", 0
t_add2      db "add_two(40, 2)", 0
t_max1      db "max_of(3, 9)", 0
t_max2      db "max_of(9, 3)", 0
t_max3      db "max_of(-5, 3)", 0
t_sum1      db "sum_array([3,1,4,1,5], 5)", 0
t_sum2      db "sum_array([3,1,4,1,5], 1)", 0
t_sum3      db "sum_array([3,1,4,1,5], 0)", 0
t_mod1      db "mod_any(17, 5)", 0
t_mod2      db "mod_any(20, 20)", 0
t_mod3      db "mod_any(7, 300)", 0
t_and1      db "mod_8(13)", 0
t_and2      db "mod_8(64)", 0
t_sq1       db "sum_of_squares(3, 4)", 0
t_sq2       db "sum_of_squares(10, 1)", 0

f_pass      db "PASS  %u  %s", 13, 10, 0
f_wrong     db "FAIL  %u  %s: expected %d, got %d", 13, 10, 0
f_regs      db "FAIL  %u  %s: changed rbx, rsi or rdi and didn't restore it", 13, 10, 0
f_align     db "FAIL  %u  %s: rsp wasn't a multiple of 16 at the call", 13, 10, 0
f_total     db 13, 10, "%u of %u exercises pass", 13, 10, 0

section .bss
alignb 8
stdout      resq 1
case        resq 1
exercise    resd 1
passed      resd 1
got         resd 1
misaligned  resd 1
written     resd 1
line        resb 256

section .text
global start

start:
    sub     rsp, 56                     ; 32 shadow + 2 stack args + 8 to align
    mov     ecx, STD_OUTPUT_HANDLE
    call    GetStdHandle
    mov     [stdout], rax
    mov     dword [exercise], 1

.exercise:
    lea     rax, [cases]
    mov     [case], rax

.case:
    mov     r10, [case]
    lea     rax, [cases_end]
    cmp     r10, rax
    jae     .passed                     ; ran out of cases with no failure
    mov     eax, [r10 + CASE.exercise]
    cmp     eax, [exercise]
    jne     .next

    mov     dword [misaligned], 0
    mov     rcx, [r10 + CASE.a]
    mov     rdx, [r10 + CASE.b]
    mov     ebx, KEEP_RBX
    mov     esi, KEEP_RSI
    mov     edi, KEEP_RDI
    mov     eax, POISON
    call    [r10 + CASE.func]
    mov     [got], eax

    lea     rdx, [f_align]
    cmp     dword [misaligned], 0
    jne     .failed
    lea     rdx, [f_regs]
    cmp     rbx, KEEP_RBX
    jne     .failed
    cmp     rsi, KEEP_RSI
    jne     .failed
    cmp     rdi, KEEP_RDI
    jne     .failed
    lea     rdx, [f_wrong]
    mov     r10, [case]
    mov     eax, [got]
    cmp     eax, [r10 + CASE.expected]
    jne     .failed

.next:
    add     qword [case], CASE_size
    jmp     .case

.failed:                                ; rdx = format string
    lea     rcx, [line]
    mov     r8d, [exercise]
    mov     r10, [case]
    mov     r9, [r10 + CASE.label]
    mov     eax, [r10 + CASE.expected]
    mov     [rsp + 32], rax
    mov     eax, [got]
    mov     [rsp + 40], rax
    call    wsprintfA
    call    print_line
    jmp     .advance

.passed:
    inc     dword [passed]
    lea     rcx, [line]
    lea     rdx, [f_pass]
    mov     r8d, [exercise]
    lea     r10, [names]
    mov     r9, [r10 + r8*8 - 8]
    call    wsprintfA
    call    print_line

.advance:
    inc     dword [exercise]
    cmp     dword [exercise], EXERCISES
    jbe     .exercise

    lea     rcx, [line]
    lea     rdx, [f_total]
    mov     r8d, [passed]
    mov     r9d, EXERCISES
    call    wsprintfA
    call    print_line

    mov     ecx, EXERCISES              ; exit code = how many failed
    sub     ecx, [passed]
    call    ExitProcess

; Write eax characters of line to the console.
print_line:
    sub     rsp, 40
    mov     rcx, [stdout]
    lea     rdx, [line]
    mov     r8d, eax
    lea     r9, [written]
    mov     qword [rsp + 32], 0
    call    WriteFile
    add     rsp, 40
    ret

; square(ecx) returns ecx * ecx in eax. Exercise 6 calls this.
; It's rude on purpose: it wipes everything a function is allowed to wipe,
; including its shadow space. Real Windows functions may do the same.
square:
    lea     rax, [rsp + 8]              ; what rsp was before the call
    test    eax, 15
    jz      .aligned
    mov     dword [misaligned], 1
.aligned:
    imul    ecx, ecx
    mov     eax, ecx
    mov     rcx, -1
    mov     rdx, rcx
    mov     r8, rcx
    mov     r9, rcx
    mov     r10, rcx
    mov     r11, rcx
    mov     [rsp + 8], rcx
    mov     [rsp + 16], rcx
    mov     [rsp + 24], rcx
    mov     [rsp + 32], rcx
    ret
