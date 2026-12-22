; Lesson 00: six small functions to warm up on.
; Build and run it. The checker calls each function and prints PASS or FAIL.
;
; Every function here follows the Windows x64 rules:
;   arguments arrive in  ecx, edx  (rcx, rdx when they're pointers)
;   the result goes in   eax
;   free to overwrite    rax, rcx, rdx, r8, r9, r10, r11
;   must be preserved    rbx, rsi, rdi, rbp, r12 to r15

default rel
bits 64
%include "check.inc"

; 1. add_two(ecx, edx): return ecx + edx.
add_two:
    ; --- TODO 1 ---
    ; HINT: Copy ecx into eax with mov, then add edx to it.
    mov     eax, ecx
    add     eax, edx
    ; --- END 1 ---
    ret

; 2. max_of(ecx, edx): return the larger one. Both are signed.
max_of:
    ; --- TODO 2 ---
    ; HINT: Start by assuming ecx is the answer: put it in eax. Compare it
    ; HINT: with edx, skip ahead if it's greater or equal (jge), and
    ; HINT: otherwise overwrite eax. You'll need a label, like .done:
    mov     eax, ecx
    cmp     eax, edx
    jge     .done
    mov     eax, edx
.done:
    ; --- END 2 ---
    ret

; 3. sum_array(rcx, edx): rcx points to edx 32-bit numbers. Add them up.
sum_array:
    ; --- TODO 3 ---
    ; HINT: Zero eax. Then loop: stop if edx is 0, add the dword at [rcx],
    ; HINT: move rcx forward by 4 bytes, decrement edx, and jump back.
    ; HINT: Test before the first add, so an empty array gives 0.
    xor     eax, eax
.loop:
    test    edx, edx
    jz      .done
    add     eax, [rcx]
    add     rcx, 4
    dec     edx
    jmp     .loop
.done:
    ; --- END 3 ---
    ret

; 4. mod_any(ecx, edx): return ecx % edx. Both are unsigned.
mod_any:
    ; --- TODO 4 ---
    ; HINT: div divides the 64-bit number edx:eax by its operand. The
    ; HINT: quotient lands in eax and the remainder in edx. So: move the
    ; HINT: divisor out of edx, put ecx in eax, zero edx, div, and then
    ; HINT: copy the remainder into eax.
    mov     r8d, edx
    mov     eax, ecx
    xor     edx, edx
    div     r8d
    mov     eax, edx
    ; --- END 4 ---
    ret

; 5. mod_8(ecx): return ecx % 8, without dividing.
mod_8:
    ; --- TODO 5 ---
    ; HINT: 8 is a power of two, so the remainder is just the low 3 bits.
    mov     eax, ecx
    and     eax, 7
    ; --- END 5 ---
    ret

; 6. sum_of_squares(ecx, edx): return ecx*ecx + edx*edx by calling
;    square(ecx), which is in check.inc.
sum_of_squares:
    ; --- TODO 6 ---
    ; HINT: square may wipe ecx, edx and r8 to r11, so keep the second
    ; HINT: number in rbx. rbx belongs to your caller: push it first and
    ; HINT: pop it at the end.
    ; HINT: On entry rsp is 8 past a multiple of 16. push rbx fixes that,
    ; HINT: so sub rsp, 32 (just the shadow space) keeps it aligned.
    push    rbx
    sub     rsp, 32
    mov     ebx, edx                    ; the second number
    call    square
    mov     ecx, ebx
    mov     ebx, eax                    ; the first square
    call    square
    add     eax, ebx
    add     rsp, 32
    pop     rbx
    ; --- END 6 ---
    ret
