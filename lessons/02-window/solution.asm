; Lesson 02: open a window and keep it alive with a message loop.

default rel
bits 64
%include "win64.inc"

extern ExitProcess, GetModuleHandleA
extern RegisterClassExA, CreateWindowExA, DefWindowProcA, LoadCursorA
extern GetMessageA, TranslateMessage, DispatchMessageA, PostQuitMessage

section .data
class_name  db "AsmSnake", 0
title       db "Snake", 0

section .bss
alignb 8
wc          resb WNDCLASSEXA_size       ; .bss starts out as all zeros
msg         resb MSG_size

section .text
global start

start:
    ; CreateWindowExA takes 12 arguments. Four go in registers and eight
    ; on the stack: 32 shadow + 8*8 args = 96, plus 8 to align = 104.
    ; Reserving the largest amount once covers every call in this function.
    sub     rsp, 104

    xor     ecx, ecx                    ; NULL means "this .exe"
    call    GetModuleHandleA
    mov     [wc + WNDCLASSEXA.hInstance], rax

    xor     ecx, ecx
    mov     edx, IDC_ARROW
    call    LoadCursorA
    mov     [wc + WNDCLASSEXA.hCursor], rax

    ; Fields we don't set stay zero, which means "none" or "default".
    mov     dword [wc + WNDCLASSEXA.cbSize], WNDCLASSEXA_size

    ; --- TODO 1 ---
    ; HINT: Store the address of WndProc in wc's lpfnWndProc field, and the
    ; HINT: address of class_name in lpszClassName. An address is 64 bits,
    ; HINT: so go through a register: lea, then mov.
    lea     rax, [WndProc]
    mov     [wc + WNDCLASSEXA.lpfnWndProc], rax
    lea     rax, [class_name]
    mov     [wc + WNDCLASSEXA.lpszClassName], rax
    ; --- END 1 ---

    lea     rcx, [wc]
    call    RegisterClassExA
    test    eax, eax                    ; 0 means it failed
    jz      .fail

    ; CreateWindowExA(exStyle, class, title, style,
    ;                 x, y, width, height, parent, menu, instance, param)
    xor     ecx, ecx
    lea     rdx, [class_name]
    lea     r8,  [title]
    mov     r9d, GAME_STYLE | WS_VISIBLE
    mov     eax, CW_USEDEFAULT
    mov     [rsp + 32], eax             ; arg 5: x
    mov     [rsp + 40], eax             ; arg 6: y
    mov     dword [rsp + 48], 640       ; arg 7: width
    mov     dword [rsp + 56], 480       ; arg 8: height
    mov     qword [rsp + 64], 0         ; arg 9: parent
    mov     qword [rsp + 72], 0         ; arg 10: menu
    mov     rax, [wc + WNDCLASSEXA.hInstance]
    mov     [rsp + 80], rax             ; arg 11: instance
    mov     qword [rsp + 88], 0         ; arg 12: param
    call    CreateWindowExA
    test    rax, rax
    jz      .fail

.loop:
    ; --- TODO 2 ---
    ; HINT: GetMessageA(&msg, NULL, 0, 0) waits for the next message.
    ; HINT: It returns 0 when it's time to quit and -1 on error, so leave
    ; HINT: for .quit if eax <= 0. Otherwise call TranslateMessage(&msg),
    ; HINT: then DispatchMessageA(&msg), and jump back to .loop.
    lea     rcx, [msg]
    xor     edx, edx
    xor     r8d, r8d
    xor     r9d, r9d
    call    GetMessageA
    test    eax, eax
    jle     .quit
    lea     rcx, [msg]
    call    TranslateMessage
    lea     rcx, [msg]
    call    DispatchMessageA
    jmp     .loop
    ; --- END 2 ---

.quit:
    xor     ecx, ecx
    call    ExitProcess

.fail:
    mov     ecx, 1
    call    ExitProcess

; Windows calls this function for us whenever something happens.
; rcx = hwnd, edx = message, r8 = wParam, r9 = lParam
WndProc:
    sub     rsp, 40

    ; --- TODO 3 ---
    ; HINT: If the message in edx is WM_DESTROY, jump to .destroy.
    cmp     edx, WM_DESTROY
    je      .destroy
    ; --- END 3 ---

    ; Not ours, so pass it on. The four arguments are still sitting in the
    ; right registers because we haven't touched them.
    call    DefWindowProcA
    add     rsp, 40
    ret

.destroy:
    xor     ecx, ecx
    call    PostQuitMessage             ; makes GetMessageA return 0
    xor     eax, eax                    ; return 0: "handled"
    add     rsp, 40
    ret
