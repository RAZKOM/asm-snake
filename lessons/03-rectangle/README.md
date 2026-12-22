# Stage 3: Draw a square

This square becomes the snake's head.

![A dark window with one green square near the middle](screenshot.png)

## Painting happens when Windows asks

You don't draw whenever you like. Windows sends `WM_PAINT` when part of the window needs drawing, and you answer:

1. `BeginPaint` gives you a **device context**, a handle that means "draw here".
2. You draw.
3. `EndPaint` says you're done.

Skip `BeginPaint` and Windows thinks the window still needs painting, so it asks again, forever.

## Cells and pixels

The board is 20 by 15 cells, each 32 pixels wide. The game thinks in cells, and only the drawing code thinks in pixels. `FillRect` wants a `RECT` with four edges. The right and bottom edges aren't included in the fill, so `right = left + 32` draws exactly 32 pixels.

<!-- widget: grid -->

32 is a power of two, so multiplying by it is a shift: `shl eax, 5`.

## Colors are backwards

GDI colors are `0x00BBGGRR`, with blue on the left. Web colors are the other way around. If your red comes out blue, this is why.

<!-- widget: color -->

## Saving a value across calls

`WndProc` receives the window handle in `rcx`, and `BeginPaint` is free to wipe it. We need it again for `EndPaint`. There's a neat place to put it: the shadow space our own caller reserved for us.

```nasm
mov  [rsp + 8], rcx     ; before sub rsp, 40
```

After `sub rsp, 40`, the same slot is at `[rsp + 48]`. You'll see compilers do this at the top of functions all the time.

## Your turn

### 1. Turn the cell into a rectangle

<!-- answer 1 -->

### 2. Fill it

<!-- answer 2 -->

<!-- workbench -->

## Things to try

- Change `cell_x` and `cell_y`. What are the largest values you can still see?
- Draw a second square in another color. You'll need another brush, created once in `start`.
- Move `CreateSolidBrush` into `.paint` without deleting the brush afterwards. It works, but every repaint leaks a handle. Task Manager's "GDI objects" column will show it climbing.
