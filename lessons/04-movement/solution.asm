; Lesson 04: make the square move. A timer drives it, the arrows steer it,
; and modulus wraps it around the edges.

default rel
bits 64

CELL_SHIFT  equ 5
CELL        equ 1 << CELL_SHIFT
GRID_W      equ 20
GRID_H      equ 15
CLIENT_W    equ GRID_W * CELL
CLIENT_H    equ GRID_H * CELL
TICK_MS     equ 140                     ; time between moves

COLOR_BG    equ 0x00201814
COLOR_SNAKE equ 0x0060D040

%include "app.inc"                      ; start and the message loop

extern SetTimer, InvalidateRect, BeginPaint, EndPaint, FillRect

section .data
align 4
cell_x      dd 10
cell_y      dd 7
dir         dd 2                        ; 0 left, 1 up, 2 right, 3 down
; dx, dy for each direction. Up is -1 because y grows downward.
dir_table   dd -1, 0,   0, -1,   1, 0,   0, 1

section .bss
alignb 8
ps          resb PAINTSTRUCT_size
cell_rect   resb RECT_size
snake_brush resq 1

section .text

game_init:
    sub     rsp, 40
    mov     ecx, COLOR_SNAKE
    call    CreateSolidBrush
    mov     [snake_brush], rax

    ; --- TODO 1 ---
    ; HINT: SetTimer(hwnd, 1, TICK_MS, NULL). The 1 is an ID we choose.
    ; HINT: Windows will then send us WM_TIMER every TICK_MS milliseconds.
    mov     rcx, [hwnd]
    mov     edx, 1
    mov     r8d, TICK_MS
    xor     r9d, r9d
    call    SetTimer
    ; --- END 1 ---

    add     rsp, 40
    ret

; Called for every key press. ecx = virtual-key code.
on_key:
    ; --- TODO 2 ---
    ; HINT: Subtract VK_LEFT, so the arrows become 0, 1, 2 and 3. If the
    ; HINT: result is above 3, it wasn't an arrow: skip to the end with ja.
    ; HINT: ja compares unsigned, so keys below VK_LEFT wrap around to huge
    ; HINT: numbers and get skipped too. Otherwise store ecx in dir.
    sub     ecx, VK_LEFT
    cmp     ecx, 3
    ja      .done
    mov     [dir], ecx
.done:
    ; --- END 2 ---
    ret

; Called on every timer tick: move one cell.
tick:
    ; --- TODO 3 ---
    ; HINT: Look up dx and dy: r8d = dir_table[dir].dx, r9d = the dy after it.
    ; HINT: Each entry is 8 bytes. Load the table's address into r10 with lea
    ; HINT: first, because [dir_table + rax*8] won't link in a 64-bit .exe.
    mov     eax, [dir]
    lea     r10, [dir_table]
    mov     r8d, [r10 + rax*8]
    mov     r9d, [r10 + rax*8 + 4]
    ; --- END 3 ---

    ; --- TODO 4 ---
    ; HINT: cell_x = (cell_x + dx + GRID_W) % GRID_W
    ; HINT: cell_y = (cell_y + dy + GRID_H) % GRID_H
    ; HINT: Adding the size first keeps the number from going below zero.
    mov     eax, [cell_x]
    add     eax, r8d
    add     eax, GRID_W
    xor     edx, edx
    mov     ecx, GRID_W
    div     ecx
    mov     [cell_x], edx

    mov     eax, [cell_y]
    add     eax, r9d
    add     eax, GRID_H
    xor     edx, edx
    mov     ecx, GRID_H
    div     ecx
    mov     [cell_y], edx
    ; --- END 4 ---
    ret

; draw_cell(ecx = x, edx = y, r8 = brush)
draw_cell:
    sub     rsp, 40
    shl     ecx, CELL_SHIFT
    mov     [cell_rect + RECT.left], ecx
    add     ecx, CELL
    mov     [cell_rect + RECT.right], ecx
    shl     edx, CELL_SHIFT
    mov     [cell_rect + RECT.top], edx
    add     edx, CELL
    mov     [cell_rect + RECT.bottom], edx
    mov     rcx, [ps + PAINTSTRUCT.hdc]
    lea     rdx, [cell_rect]
    call    FillRect                    ; r8 already holds the brush
    add     rsp, 40
    ret

; rcx = hwnd, edx = message, r8 = wParam, r9 = lParam
WndProc:
    mov     [rsp + 8], rcx
    sub     rsp, 40
    cmp     edx, WM_TIMER
    je      .timer
    cmp     edx, WM_KEYDOWN
    je      .key
    cmp     edx, WM_PAINT
    je      .paint
    cmp     edx, WM_DESTROY
    je      .destroy
    call    DefWindowProcA
    add     rsp, 40
    ret

.timer:
    call    tick
    mov     rcx, [rsp + 48]
    xor     edx, edx                    ; NULL: the whole window
    mov     r8d, 1                      ; erase the old picture first
    call    InvalidateRect              ; ask for a WM_PAINT
    jmp     .handled

.key:
    mov     ecx, r8d                    ; wParam is the key code
    call    on_key
    jmp     .handled

.paint:
    lea     rdx, [ps]
    call    BeginPaint
    mov     ecx, [cell_x]
    mov     edx, [cell_y]
    mov     r8, [snake_brush]
    call    draw_cell
    mov     rcx, [rsp + 48]
    lea     rdx, [ps]
    call    EndPaint
    jmp     .handled

.destroy:
    xor     ecx, ecx
    call    PostQuitMessage
.handled:
    xor     eax, eax
    add     rsp, 40
    ret
