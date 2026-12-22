; Lesson 08: polish. No more flicker, a score, and it speeds up.
; This is the finished game.

default rel
bits 64

CELL_SHIFT  equ 5
CELL        equ 1 << CELL_SHIFT
GRID_W      equ 20
GRID_H      equ 15
GRID_CELLS  equ GRID_W * GRID_H         ; 300
CLIENT_W    equ GRID_W * CELL
HUD_H       equ 40                      ; the strip on top with the score
CLIENT_H    equ GRID_H * CELL + HUD_H
START_LEN   equ 3
SLOWEST_MS  equ 140
FASTEST_MS  equ 60
GAP         equ 1

RING_SIZE   equ 512
RING_MASK   equ RING_SIZE - 1

COLOR_BG    equ 0x00201814
COLOR_SNAKE equ 0x0060D040
COLOR_FOOD  equ 0x00565FFF              ; R=FF G=5F B=56, red
COLOR_DEAD  equ 0x00807870              ; gray
COLOR_HUD   equ 0x00302820
COLOR_TEXT  equ 0x00EEECEC
NO_FOOD     equ -1

%include "app.inc"

extern SetTimer, InvalidateRect, BeginPaint, EndPaint, FillRect
extern GetTickCount, GetDC, ReleaseDC
extern CreateCompatibleDC, CreateCompatibleBitmap, SelectObject, BitBlt
extern CreateFontA, SetBkMode, SetTextColor, TextOutA, DrawTextA

section .data
align 4
dir_table   dd -1, 0,   0, -1,   1, 0,   0, 1
board_rect  dd 0, HUD_H, CLIENT_W, CLIENT_H
hud_rect    dd 0, 0, CLIENT_W, HUD_H
all_rect    dd 0, 0, CLIENT_W, CLIENT_H
font_name   db "Segoe UI", 0
t_score     db "Score"
T_SCORE_LEN equ $ - t_score
t_over      db "Game over. Press Space to play again.", 0
t_won       db "You filled the board!", 0

section .bss
alignb 8
ps          resb PAINTSTRUCT_size
cell_rect   resb RECT_size
snake_brush resq 1
food_brush  resq 1
dead_brush  resq 1
hud_brush   resq 1
mem_dc      resq 1                      ; we draw here, off screen
mem_bitmap  resq 1
dir         resd 1                      ; the direction of the last move
next_dir    resd 1                      ; the direction of the next one
dead        resd 1
head        resd 1                      ; index of the head in snake
length      resd 1                      ; how many segments are in use
food        resd 1                      ; cell number, or NO_FOOD
rng_state   resd 1
digits      resb 12                     ; room for any 32-bit number
; Each segment is one 16-bit cell number: y * GRID_W + x
snake       resw RING_SIZE

section .text

game_init:
    sub     rsp, 120                    ; CreateFontA takes 14 arguments
    mov     ecx, COLOR_SNAKE
    call    CreateSolidBrush
    mov     [snake_brush], rax
    mov     ecx, COLOR_FOOD
    call    CreateSolidBrush
    mov     [food_brush], rax
    mov     ecx, COLOR_DEAD
    call    CreateSolidBrush
    mov     [dead_brush], rax
    mov     ecx, COLOR_HUD
    call    CreateSolidBrush
    mov     [hud_brush], rax
    call    create_back_buffer

    ; Seed the generator with the time since boot, so games differ.
    ; Zero would get stuck at zero forever, so force one bit on.
    call    GetTickCount
    or      eax, 1
    mov     [rng_state], eax

    ; CreateFontA(height, width, escapement, orientation, weight, italic,
    ;             underline, strikeout, charset, outPrecision,
    ;             clipPrecision, quality, pitchAndFamily, name)
    mov     ecx, 24
    xor     edx, edx
    xor     r8d, r8d
    xor     r9d, r9d
    mov     dword [rsp + 32], FW_SEMIBOLD
    mov     dword [rsp + 40], 0
    mov     dword [rsp + 48], 0
    mov     dword [rsp + 56], 0
    mov     dword [rsp + 64], 0
    mov     dword [rsp + 72], 0
    mov     dword [rsp + 80], 0
    mov     dword [rsp + 88], CLEARTYPE_QUALITY
    mov     dword [rsp + 96], 0
    lea     rax, [font_name]
    mov     [rsp + 104], rax
    call    CreateFontA
    mov     rcx, [mem_dc]
    mov     rdx, rax
    call    SelectObject
    mov     rcx, [mem_dc]
    mov     edx, TRANSPARENT
    call    SetBkMode
    mov     rcx, [mem_dc]
    mov     edx, COLOR_TEXT
    call    SetTextColor

    call    reset_game
    add     rsp, 120
    ret

; Make a bitmap the size of the window, and a DC that draws into it.
create_back_buffer:
    push    rbx
    sub     rsp, 32
    mov     rcx, [hwnd]
    call    GetDC
    mov     rbx, rax                    ; the window's own DC
    mov     rcx, rbx
    call    CreateCompatibleDC
    mov     [mem_dc], rax
    ; Match the window's DC, not mem_dc. A new memory DC is black and white,
    ; so a bitmap that matches it would be too.
    mov     rcx, rbx
    mov     edx, CLIENT_W
    mov     r8d, CLIENT_H
    call    CreateCompatibleBitmap
    mov     [mem_bitmap], rax
    mov     rcx, [mem_dc]
    mov     rdx, rax
    call    SelectObject
    mov     rcx, [hwnd]
    mov     rdx, rbx
    call    ReleaseDC
    add     rsp, 32
    pop     rbx
    ret

; Restart the timer at the right speed for the current score.
set_speed:
    sub     rsp, 40
    ; --- TODO 4 ---
    ; HINT: r8d = SLOWEST_MS - 4 * score, where score = length - START_LEN.
    ; HINT: If that's below FASTEST_MS, use FASTEST_MS. cmp then cmovl does
    ; HINT: it without a jump, but cmovl needs a register, not a constant.
    ; HINT: Then SetTimer(hwnd, 1, r8d, NULL). Reusing ID 1 replaces the
    ; HINT: old timer.
    mov     eax, [length]
    sub     eax, START_LEN
    shl     eax, 2
    mov     r8d, SLOWEST_MS
    sub     r8d, eax
    mov     ecx, FASTEST_MS
    cmp     r8d, ecx
    cmovl   r8d, ecx
    mov     rcx, [hwnd]
    mov     edx, 1
    xor     r9d, r9d
    call    SetTimer
    ; --- END 4 ---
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
    mov     dword [length], START_LEN
    mov     dword [dir], 2
    mov     dword [next_dir], 2
    mov     dword [dead], 0
    call    place_food
    call    set_speed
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
    mov     dword [dead], 1             ; won, but the game is over either way
    add     rsp, 40
    ret

on_key:
    sub     rsp, 40
    cmp     ecx, VK_SPACE
    jne     .not_space
    cmp     dword [dead], 0
    je      .done
    call    reset_game
    jmp     .done
.not_space:

    sub     ecx, VK_LEFT
    cmp     ecx, 3
    ja      .done

    mov     eax, ecx
    xor     eax, 2
    cmp     eax, [dir]
    je      .done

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

    cmp     edx, GRID_W
    jae     .crash
    cmp     eax, GRID_H
    jae     .crash

    imul    eax, eax, GRID_W
    add     eax, edx                    ; eax = the new head's cell number
    mov     [rsp + 32], eax             ; keep it safe across the next call

    mov     ecx, eax
    mov     edx, [length]
    dec     edx
    call    snake_has
    test    eax, eax
    jnz     .crash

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
    call    set_speed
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
    lea     ecx, [rax + HUD_H + GAP]
    mov     [cell_rect + RECT.top], ecx
    lea     ecx, [rax + HUD_H + CELL - GAP]
    mov     [cell_rect + RECT.bottom], ecx
    mov     rcx, [mem_dc]
    lea     rdx, [cell_rect]
    call    FillRect
    add     rsp, 40
    ret

; number_to_text(eax = number): writes it in decimal at the end of digits.
; Returns the address of the first digit in rax and the count in edx.
number_to_text:
    lea     r10, [digits + 12]          ; one past the end
    mov     r8, r10
    mov     ecx, 10
    ; --- TODO 3 ---
    ; HINT: Loop: divide eax by 10. The remainder is the last digit; add '0'
    ; HINT: to make it a character. Move r8 back one byte and store dl there.
    ; HINT: Repeat until the quotient in eax is 0. Zero edx before each div.
.digit:
    xor     edx, edx
    div     ecx
    add     edx, '0'
    dec     r8
    mov     [r8], dl
    test    eax, eax
    jnz     .digit
    ; --- END 3 ---
    mov     rax, r8
    sub     r10, r8
    mov     edx, r10d
    ret

draw_hud:
    sub     rsp, 40
    mov     rcx, [mem_dc]
    lea     rdx, [hud_rect]
    mov     r8, [hud_brush]
    call    FillRect
    ; TextOutA(hdc, x, y, text, length)
    mov     rcx, [mem_dc]
    mov     edx, 12
    mov     r8d, 8
    lea     r9, [t_score]
    mov     dword [rsp + 32], T_SCORE_LEN
    call    TextOutA
    mov     eax, [length]
    sub     eax, START_LEN
    call    number_to_text
    mov     [rsp + 32], edx
    mov     r9, rax
    mov     rcx, [mem_dc]
    mov     edx, 76
    mov     r8d, 8
    call    TextOutA
    add     rsp, 40
    ret

; Draw everything into the back buffer.
draw_game:
    push    rbx
    sub     rsp, 48                     ; DrawTextA has a fifth argument
    mov     rcx, [mem_dc]
    lea     rdx, [all_rect]
    mov     r8, [wc + WNDCLASSEXA.hbrBackground]
    call    FillRect
    call    draw_hud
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
    cmp     dword [dead], 0
    je      .no_message
    lea     rdx, [t_over]
    lea     rax, [t_won]
    cmp     dword [food], NO_FOOD
    cmove   rdx, rax
    mov     rcx, [mem_dc]
    mov     r8d, -1                     ; the text ends with a zero byte
    lea     r9, [board_rect]
    mov     dword [rsp + 32], DT_CENTER | DT_VCENTER | DT_SINGLELINE
    call    DrawTextA
.no_message:
    add     rsp, 48
    pop     rbx
    ret

; Copy the finished picture to the window in one go.
present:
    sub     rsp, 72                     ; 32 shadow + 5 args = 72, aligned
    ; --- TODO 1 ---
    ; HINT: BitBlt(ps.hdc, 0, 0, CLIENT_W, CLIENT_H, mem_dc, 0, 0, SRCCOPY)
    ; HINT: Nine arguments. The fifth goes at [rsp + 32], the sixth at
    ; HINT: [rsp + 40], and so on. mem_dc is 64 bits, so load it into rax first.
    mov     rcx, [ps + PAINTSTRUCT.hdc]
    xor     edx, edx
    xor     r8d, r8d
    mov     r9d, CLIENT_W
    mov     dword [rsp + 32], CLIENT_H
    mov     rax, [mem_dc]
    mov     [rsp + 40], rax
    mov     dword [rsp + 48], 0
    mov     dword [rsp + 56], 0
    mov     dword [rsp + 64], SRCCOPY
    call    BitBlt
    ; --- END 1 ---
    add     rsp, 72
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
    cmp     edx, WM_ERASEBKGND
    je      .erase
    cmp     edx, WM_DESTROY
    je      .destroy
    call    DefWindowProcA
    add     rsp, 40
    ret

.timer:
    call    tick
    mov     rcx, [rsp + 48]
    xor     edx, edx
    xor     r8d, r8d                    ; don't erase: we repaint every pixel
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
    call    present
    mov     rcx, [rsp + 48]
    lea     rdx, [ps]
    call    EndPaint
    jmp     .handled

.erase:
    ; --- TODO 2 ---
    ; HINT: Return 1, which tells Windows the background is taken care of.
    ; HINT: Don't fall through to .handled, because that returns 0. Undo the
    ; HINT: sub rsp yourself, then ret.
    mov     eax, 1
    add     rsp, 40
    ret
    ; --- END 2 ---

.destroy:
    xor     ecx, ecx
    call    PostQuitMessage
.handled:
    xor     eax, eax
    add     rsp, 40
    ret
