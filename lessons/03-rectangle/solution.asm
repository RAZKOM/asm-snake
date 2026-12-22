; Lesson 03: draw one grid cell. This square becomes the snake's head.

default rel
bits 64
%include "win64.inc"

extern ExitProcess, GetModuleHandleA
extern RegisterClassExA, CreateWindowExA, DefWindowProcA, LoadCursorA
extern GetMessageA, TranslateMessage, DispatchMessageA, PostQuitMessage
extern AdjustWindowRectEx, BeginPaint, EndPaint, FillRect
extern CreateSolidBrush

CELL_SHIFT  equ 5                       ; 1 << 5 = 32 pixels per cell
CELL        equ 1 << CELL_SHIFT
GRID_W      equ 20
GRID_H      equ 15

; COLORREF is 0x00BBGGRR. Blue is on the left, the reverse of web colors.
COLOR_BG    equ 0x00201814              ; R=14 G=18 B=20, near black
COLOR_SNAKE equ 0x0060D040              ; R=40 G=D0 B=60, green

section .data
class_name  db "AsmSnake", 0
title       db "Snake", 0
cell_x      dd 10                       ; position in cells, not pixels
cell_y      dd 7
; The drawing area we want, as a RECT: left, top, right, bottom
win_rect    dd 0, 0, GRID_W * CELL, GRID_H * CELL

section .bss
alignb 8
wc          resb WNDCLASSEXA_size
msg         resb MSG_size
ps          resb PAINTSTRUCT_size
cell_rect   resb RECT_size
snake_brush resq 1

section .text
global start

start:
    sub     rsp, 104                    ; see lesson 02

    xor     ecx, ecx
    call    GetModuleHandleA
    mov     [wc + WNDCLASSEXA.hInstance], rax

    xor     ecx, ecx
    mov     edx, IDC_ARROW
    call    LoadCursorA
    mov     [wc + WNDCLASSEXA.hCursor], rax

    ; Windows fills the background with this brush before we paint.
    mov     ecx, COLOR_BG
    call    CreateSolidBrush
    mov     [wc + WNDCLASSEXA.hbrBackground], rax

    ; Make the snake's brush once. Creating one per paint would leak it.
    mov     ecx, COLOR_SNAKE
    call    CreateSolidBrush
    mov     [snake_brush], rax

    mov     dword [wc + WNDCLASSEXA.cbSize], WNDCLASSEXA_size
    lea     rax, [WndProc]
    mov     [wc + WNDCLASSEXA.lpfnWndProc], rax
    lea     rax, [class_name]
    mov     [wc + WNDCLASSEXA.lpszClassName], rax

    lea     rcx, [wc]
    call    RegisterClassExA
    test    eax, eax
    jz      .fail

    ; CreateWindowExA's size includes the title bar and borders. This grows
    ; win_rect so that the inside ends up exactly GRID_W x GRID_H cells.
    lea     rcx, [win_rect]
    mov     edx, GAME_STYLE
    xor     r8d, r8d                    ; no menu
    xor     r9d, r9d                    ; no extended style
    call    AdjustWindowRectEx

    xor     ecx, ecx
    lea     rdx, [class_name]
    lea     r8,  [title]
    mov     r9d, GAME_STYLE | WS_VISIBLE
    mov     eax, CW_USEDEFAULT
    mov     [rsp + 32], eax             ; x
    mov     [rsp + 40], eax             ; y
    mov     eax, [win_rect + RECT.right]
    sub     eax, [win_rect + RECT.left] ; left is now negative
    mov     [rsp + 48], eax             ; width
    mov     eax, [win_rect + RECT.bottom]
    sub     eax, [win_rect + RECT.top]
    mov     [rsp + 56], eax             ; height
    mov     qword [rsp + 64], 0         ; parent
    mov     qword [rsp + 72], 0         ; menu
    mov     rax, [wc + WNDCLASSEXA.hInstance]
    mov     [rsp + 80], rax             ; instance
    mov     qword [rsp + 88], 0         ; param
    call    CreateWindowExA
    test    rax, rax
    jz      .fail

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

; rcx = hwnd, edx = message, r8 = wParam, r9 = lParam
WndProc:
    ; Our caller left us 32 bytes of shadow space, starting at [rsp + 8].
    ; Save hwnd there, because the calls below will overwrite rcx.
    mov     [rsp + 8], rcx
    sub     rsp, 40                     ; saved hwnd is now at [rsp + 48]

    cmp     edx, WM_PAINT
    je      .paint
    cmp     edx, WM_DESTROY
    je      .destroy
    call    DefWindowProcA
    add     rsp, 40
    ret

.paint:
    lea     rdx, [ps]                   ; rcx is still hwnd
    call    BeginPaint                  ; the HDC also lands in ps.hdc

    ; --- TODO 1 ---
    ; HINT: Fill in cell_rect, converting cells to pixels:
    ; HINT:   left = cell_x * CELL     right  = left + CELL
    ; HINT:   top  = cell_y * CELL     bottom = top  + CELL
    ; HINT: CELL is a power of two, so shl by CELL_SHIFT multiplies by it.
    mov     eax, [cell_x]
    shl     eax, CELL_SHIFT
    mov     [cell_rect + RECT.left], eax
    add     eax, CELL
    mov     [cell_rect + RECT.right], eax
    mov     eax, [cell_y]
    shl     eax, CELL_SHIFT
    mov     [cell_rect + RECT.top], eax
    add     eax, CELL
    mov     [cell_rect + RECT.bottom], eax
    ; --- END 1 ---

    ; --- TODO 2 ---
    ; HINT: FillRect(ps.hdc, &cell_rect, snake_brush)
    ; HINT: Two of these are values to load (mov) and one is an address (lea).
    mov     rcx, [ps + PAINTSTRUCT.hdc]
    lea     rdx, [cell_rect]
    mov     r8, [snake_brush]
    call    FillRect
    ; --- END 2 ---

    mov     rcx, [rsp + 48]             ; the hwnd we saved
    lea     rdx, [ps]
    call    EndPaint
    xor     eax, eax
    add     rsp, 40
    ret

.destroy:
    xor     ecx, ecx
    call    PostQuitMessage
    xor     eax, eax
    add     rsp, 40
    ret
