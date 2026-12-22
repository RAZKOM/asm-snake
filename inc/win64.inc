; Windows constants and struct layouts used by the lessons.
; Values come from the Windows SDK headers (winuser.h, wingdi.h).

; Window messages
WM_DESTROY          equ 0x0002
WM_PAINT            equ 0x000F
WM_ERASEBKGND       equ 0x0014
WM_KEYDOWN          equ 0x0100
WM_TIMER            equ 0x0113

; Virtual-key codes. The arrows are four numbers in a row, which lesson 04
; takes advantage of.
VK_SPACE            equ 0x20
VK_LEFT             equ 0x25
VK_UP               equ 0x26
VK_RIGHT            equ 0x27
VK_DOWN             equ 0x28

; Window styles
WS_VISIBLE          equ 0x10000000
WS_CAPTION          equ 0x00C00000
WS_SYSMENU          equ 0x00080000
WS_MINIMIZEBOX      equ 0x00020000
; A normal title bar, but no resizing and no maximize button.
GAME_STYLE          equ WS_CAPTION | WS_SYSMENU | WS_MINIMIZEBOX

CW_USEDEFAULT       equ 0x80000000
IDC_ARROW           equ 32512

; Drawing
SRCCOPY             equ 0x00CC0020
TRANSPARENT         equ 1
FW_SEMIBOLD         equ 600
CLEARTYPE_QUALITY   equ 5
DT_CENTER           equ 0x01
DT_VCENTER          equ 0x04
DT_SINGLELINE       equ 0x20

; struc only defines offsets. WNDCLASSEXA.style is just the number 4.
; The pad fields are the gaps a C compiler inserts to keep 8-byte
; fields on 8-byte boundaries. In assembly, you add them yourself.
struc WNDCLASSEXA
    .cbSize         resd 1
    .style          resd 1
    .lpfnWndProc    resq 1
    .cbClsExtra     resd 1
    .cbWndExtra     resd 1
    .hInstance      resq 1
    .hIcon          resq 1
    .hCursor        resq 1
    .hbrBackground  resq 1
    .lpszMenuName   resq 1
    .lpszClassName  resq 1
    .hIconSm        resq 1
endstruc                        ; 80 bytes

struc MSG
    .hwnd           resq 1
    .message        resd 1
    .pad0           resd 1
    .wParam         resq 1
    .lParam         resq 1
    .time           resd 1
    .pt_x           resd 1
    .pt_y           resd 1
    .pad1           resd 1
endstruc                        ; 48 bytes

struc RECT
    .left           resd 1
    .top            resd 1
    .right          resd 1
    .bottom         resd 1
endstruc                        ; 16 bytes

struc PAINTSTRUCT
    .hdc            resq 1
    .fErase         resd 1
    .rcPaint        resb RECT_size
    .fRestore       resd 1
    .fIncUpdate     resd 1
    .rgbReserved    resb 32
    .pad0           resd 1
endstruc                        ; 72 bytes
