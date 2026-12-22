; Lesson 07: walls, biting yourself, U-turns, and starting over.

default rel
bits 64

CELL_SHIFT  equ 5
CELL        equ 1 << CELL_SHIFT
GRID_W      equ 20
GRID_H      equ 15
GRID_CELLS  equ GRID_W * GRID_H         ; 300
CLIENT_W    equ GRID_W * CELL
CLIENT_H    equ GRID_H * CELL
TICK_MS     equ 140
GAP         equ 1

RING_SIZE   equ 512
RING_MASK   equ RING_SIZE - 1

COLOR_BG    equ 0x00201814
COLOR_SNAKE equ 0x0060D040
COLOR_FOOD  equ 0x00565FFF              ; R=FF G=5F B=56, red
COLOR_DEAD  equ 0x00807870              ; gray
NO_FOOD     equ -1

%include "app.inc"

extern SetTimer, InvalidateRect, BeginPaint, EndPaint, FillRect
extern GetTickCount

section .data
align 4
dir_table   dd -1, 0,   0, -1,   1, 0,   0, 1

section .bss
alignb 8
ps          resb PAINTSTRUCT_size
cell_rect   resb RECT_size
snake_brush resq 1
food_brush  resq 1
dead_brush  resq 1
dir         resd 1                      ; the direction of the last move
next_dir    resd 1                      ; the direction of the next one
dead        resd 1
head        resd 1                      ; index of the head in snake
length      resd 1                      ; how many segments are in use
food        resd 1                      ; cell number, or NO_FOOD
rng_state   resd 1
; Each segment is one 16-bit cell number: y * GRID_W + x
snake       resw RING_SIZE

section .text

game_init:
    sub     rsp, 40
    mov     ecx, COLOR_SNAKE
    call    CreateSolidBrush
    mov     [snake_brush], rax
    mov     ecx, COLOR_FOOD
    call    CreateSolidBrush
    mov     [food_brush], rax
    mov     ecx, COLOR_DEAD
    call    CreateSolidBrush
    mov     [dead_brush], rax

    ; Seed the generator with the time since boot, so games differ.
    ; Zero would get stuck at zero forever, so force one bit on.
    call    GetTickCount
    or      eax, 1
    mov     [rng_state], eax

    call    reset_game
    mov     rcx, [hwnd]
    mov     edx, 1
    mov     r8d, TICK_MS
    xor     r9d, r9d
    call    SetTimer
    add     rsp, 40
    ret

; Three segments in the middle, heading right, and some food.
reset_game:
    sub     rsp, 40
    lea     r10, [snake]
    mov     word [r10],     7 * GRID_W + 8      ; tail
    mov     word [r10 + 2], 7 * GRID_W + 9
    mov     word [r10 + 4], 7 * GRID_W + 10     ; head
    mov     dword [head], 2
    mov     dword [length], 3
    mov     dword [dir], 2
    mov     dword [next_dir], 2
    mov     dword [dead], 0
    call    place_food
    add     rsp, 40
    ret

; next_random: returns a new 32-bit random number in eax. Overwrites ecx.
next_random:
    mov     eax, [rng_state]
    mov     ecx, eax
    shl     ecx, 13
    xor     eax, ecx
    mov     ecx, eax
    shr     ecx, 17
    xor     eax, ecx
    mov     ecx, eax
    shl     ecx, 5
    xor     eax, ecx
    mov     [rng_state], eax
    ret

; snake_has(ecx = cell number, edx = how many segments to check):
; returns 1 in eax if one of them is on that cell, otherwise 0.
snake_has:
    lea     r10, [snake]
    mov     r8d, [head]
.check:
    test    edx, edx
    jz      .no
    movzx   eax, word [r10 + r8*2]
    cmp     eax, ecx
    je      .yes
    dec     r8d                         ; one segment closer to the tail
    and     r8d, RING_MASK
    dec     edx
    jmp     .check
.yes:
    mov     eax, 1
    ret
.no:
    xor     eax, eax
    ret

; Put food on a random cell that the snake isn't on.
place_food:
    sub     rsp, 40
    cmp     dword [length], GRID_CELLS
    jae     .full                       ; no free cell: don't search forever
.again:
    call    next_random
    xor     edx, edx
    mov     ecx, GRID_CELLS
    div     ecx
    mov     [food], edx
    mov     ecx, edx
    mov     edx, [length]
    call    snake_has
    test    eax, eax
    jnz     .again
    add     rsp, 40
    ret
.full:
    mov     dword [food], NO_FOOD
    add     rsp, 40
    ret

on_key:
    sub     rsp, 40
    ; --- TODO 3 ---
    ; HINT: If ecx is VK_SPACE and dead isn't 0, call reset_game and jump
    ; HINT: to .done.
    cmp     ecx, VK_SPACE
    jne     .not_space
    cmp     dword [dead], 0
    je      .done
    call    reset_game
    jmp     .done
.not_space:
    ; --- END 3 ---

    sub     ecx, VK_LEFT
    cmp     ecx, 3
    ja      .done

    ; --- TODO 4 ---
    ; HINT: Ignore a U-turn. Opposite directions are 2 apart (0 and 2, 1 and
    ; HINT: 3), so xor with 2 turns a direction into its opposite. If
    ; HINT: ecx xor 2 equals dir, jump to .done. Keep ecx itself intact.
    mov     eax, ecx
    xor     eax, 2
    cmp     eax, [dir]
    je      .done
    ; --- END 4 ---

    mov     [next_dir], ecx
.done:
    add     rsp, 40
    ret

; cell_to_xy(eax = cell number): returns y in eax and x in edx.
; Overwrites ecx.
cell_to_xy:
    xor     edx, edx
    mov     ecx, GRID_W
    div     ecx
    ret

tick:
    sub     rsp, 40
    cmp     dword [dead], 0
    jne     .done                       ; frozen until the player restarts
    mov     eax, [next_dir]
    mov     [dir], eax
    ; Where is the head now?
    mov     eax, [head]
    lea     r10, [snake]
    movzx   eax, word [r10 + rax*2]
    call    cell_to_xy

    ; Add the direction.
    mov     ecx, [dir]
    lea     r11, [dir_table]
    add     edx, [r11 + rcx*8]          ; x + dx
    add     eax, [r11 + rcx*8 + 4]      ; y + dy

    ; --- TODO 1 ---
    ; HINT: If x (edx) is outside 0 to GRID_W-1, jump to .crash. Do the same
    ; HINT: for y (eax) and GRID_H. One cmp and one jae each is enough: as an
    ; HINT: unsigned number, -1 is 4294967295, so it counts as too big.
    cmp     edx, GRID_W
    jae     .crash
    cmp     eax, GRID_H
    jae     .crash
    ; --- END 1 ---

    imul    eax, eax, GRID_W
    add     eax, edx                    ; eax = the new head's cell number
    mov     [rsp + 32], eax             ; keep it safe across the next call

    ; --- TODO 2 ---
    ; HINT: Call snake_has(new cell, length - 1) and jump to .crash if it
    ; HINT: returns 1. The -1 skips the tail, which is about to move away.
    mov     ecx, eax
    mov     edx, [length]
    dec     edx
    call    snake_has
    test    eax, eax
    jnz     .crash
    ; --- END 2 ---

    mov     eax, [rsp + 32]
    lea     r10, [snake]

    mov     ecx, [head]
    inc     ecx
    and     ecx, RING_MASK
    mov     [head], ecx
    mov     [r10 + rcx*2], ax

    cmp     eax, [food]
    jne     .done
    inc     dword [length]
    call    place_food
.done:
    add     rsp, 40
    ret
.crash:
    mov     dword [dead], 1
    add     rsp, 40
    ret

; draw_cell(eax = cell number, r8 = brush)
draw_cell:
    sub     rsp, 40
    call    cell_to_xy                  ; eax = y, edx = x
    shl     edx, CELL_SHIFT
    lea     ecx, [rdx + GAP]
    mov     [cell_rect + RECT.left], ecx
    lea     ecx, [rdx + CELL - GAP]
    mov     [cell_rect + RECT.right], ecx
    shl     eax, CELL_SHIFT
    lea     ecx, [rax + GAP]
    mov     [cell_rect + RECT.top], ecx
    lea     ecx, [rax + CELL - GAP]
    mov     [cell_rect + RECT.bottom], ecx
    mov     rcx, [ps + PAINTSTRUCT.hdc]
    lea     rdx, [cell_rect]
    call    FillRect
    add     rsp, 40
    ret

; Draw the food, then every segment, starting at the head.
draw_game:
    push    rbx                         ; survives the calls below
    sub     rsp, 32                     ; push + 32 keeps rsp aligned
    mov     eax, [food]
    cmp     eax, NO_FOOD
    je      .no_food
    mov     r8, [food_brush]
    call    draw_cell
.no_food:
    xor     ebx, ebx                    ; ebx = how far behind the head
.segment:
    cmp     ebx, [length]
    jae     .done

    mov     eax, [head]
    sub     eax, ebx
    and     eax, RING_MASK
    lea     r10, [snake]
    movzx   eax, word [r10 + rax*2]

    mov     r8, [snake_brush]
    cmp     dword [dead], 0
    cmovne  r8, [dead_brush]            ; a dead snake is gray
    call    draw_cell
    inc     ebx
    jmp     .segment
.done:
    add     rsp, 32
    pop     rbx
    ret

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
    xor     edx, edx
    mov     r8d, 1
    call    InvalidateRect
    jmp     .handled

.key:
    mov     ecx, r8d
    call    on_key
    jmp     .handled

.paint:
    lea     rdx, [ps]
    call    BeginPaint
    call    draw_game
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
