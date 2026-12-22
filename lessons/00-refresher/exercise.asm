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
    ; Copy ecx into eax with mov, then add edx to it.

    ; --- END 1 ---
    ret

; 2. max_of(ecx, edx): return the larger one. Both are signed.
max_of:
    ; --- TODO 2 ---
    ; Start by assuming ecx is the answer: put it in eax. Compare it
    ; with edx, skip ahead if it's greater or equal (jge), and
    ; otherwise overwrite eax. You'll need a label, like .done:

    ; --- END 2 ---
    ret

; 3. sum_array(rcx, edx): rcx points to edx 32-bit numbers. Add them up.
sum_array:
    ; --- TODO 3 ---
    ; Zero eax. Then loop: stop if edx is 0, add the dword at [rcx],
    ; move rcx forward by 4 bytes, decrement edx, and jump back.
    ; Test before the first add, so an empty array gives 0.

    ; --- END 3 ---
    ret

; 4. mod_any(ecx, edx): return ecx % edx. Both are unsigned.
mod_any:
    ; --- TODO 4 ---
    ; div divides the 64-bit number edx:eax by its operand. The
    ; quotient lands in eax and the remainder in edx. So: move the
    ; divisor out of edx, put ecx in eax, zero edx, div, and then
    ; copy the remainder into eax.

    ; --- END 4 ---
    ret

; 5. mod_8(ecx): return ecx % 8, without dividing.
mod_8:
    ; --- TODO 5 ---
    ; 8 is a power of two, so the remainder is just the low 3 bits.

    ; --- END 5 ---
    ret

; 6. sum_of_squares(ecx, edx): return ecx*ecx + edx*edx by calling
;    square(ecx), which is in check.inc.
sum_of_squares:
    ; --- TODO 6 ---
    ; square may wipe ecx, edx and r8 to r11, so keep the second
    ; number in rbx. rbx belongs to your caller: push it first and
    ; pop it at the end.
    ; On entry rsp is 8 past a multiple of 16. push rbx fixes that,
    ; so sub rsp, 32 (just the shadow space) keeps it aligned.

    ; --- END 6 ---
    ret
