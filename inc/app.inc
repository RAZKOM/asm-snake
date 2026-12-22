; The window setup you wrote in lessons 02 and 03, moved out of the way so
; later lessons can focus on the game.
;
; Before including this file, define:
;   CLIENT_W, CLIENT_H   size of the drawing area in pixels
;   COLOR_BG             background color
; and somewhere in your file, provide:
;   WndProc              the window procedure
;   game_init            called once, after the window exists

%include "win64.inc"

extern ExitProcess, GetModuleHandleA
extern RegisterClassExA, CreateWindowExA, DefWindowProcA, LoadCursorA
extern GetMessageA, TranslateMessage, DispatchMessageA, PostQuitMessage
extern AdjustWindowRectEx, CreateSolidBrush

section .data
class_name  db "AsmSnake", 0
title       db "Snake", 0
align 4
win_rect    dd 0, 0, CLIENT_W, CLIENT_H

section .bss
alignb 8
hwnd        resq 1
wc          resb WNDCLASSEXA_size
msg         resb MSG_size

section .text
global start

start:
    sub     rsp, 104

    xor     ecx, ecx
    call    GetModuleHandleA
    mov     [wc + WNDCLASSEXA.hInstance], rax
    xor     ecx, ecx
    mov     edx, IDC_ARROW
    call    LoadCursorA
    mov     [wc + WNDCLASSEXA.hCursor], rax
    mov     ecx, COLOR_BG
    call    CreateSolidBrush
    mov     [wc + WNDCLASSEXA.hbrBackground], rax

    mov     dword [wc + WNDCLASSEXA.cbSize], WNDCLASSEXA_size
    lea     rax, [WndProc]
    mov     [wc + WNDCLASSEXA.lpfnWndProc], rax
    lea     rax, [class_name]
    mov     [wc + WNDCLASSEXA.lpszClassName], rax
    lea     rcx, [wc]
    call    RegisterClassExA
    test    eax, eax
    jz      .fail

    lea     rcx, [win_rect]
    mov     edx, GAME_STYLE
    xor     r8d, r8d
    xor     r9d, r9d
    call    AdjustWindowRectEx

    xor     ecx, ecx
    lea     rdx, [class_name]
    lea     r8,  [title]
    mov     r9d, GAME_STYLE | WS_VISIBLE
    mov     eax, CW_USEDEFAULT
    mov     [rsp + 32], eax
    mov     [rsp + 40], eax
    mov     eax, [win_rect + RECT.right]
    sub     eax, [win_rect + RECT.left]
    mov     [rsp + 48], eax
    mov     eax, [win_rect + RECT.bottom]
    sub     eax, [win_rect + RECT.top]
    mov     [rsp + 56], eax
    mov     qword [rsp + 64], 0
    mov     qword [rsp + 72], 0
    mov     rax, [wc + WNDCLASSEXA.hInstance]
    mov     [rsp + 80], rax
    mov     qword [rsp + 88], 0
    call    CreateWindowExA
    test    rax, rax
    jz      .fail
    mov     [hwnd], rax

    call    game_init

.loop:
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

.quit:
    xor     ecx, ecx
    call    ExitProcess

.fail:
    mov     ecx, 1
    call    ExitProcess
