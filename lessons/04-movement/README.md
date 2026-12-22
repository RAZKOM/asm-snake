# Stage 4: Movement

The square moves on its own, turns when you press an arrow, and comes back on the other side when it leaves the board.

![The square, partway across the board](screenshot.png)

The window setup now lives in [`app.inc`](../../inc/app.inc). It's the code you wrote in stages 2 and 3. It calls your `game_init` once, then runs the message loop.

## A heartbeat

`SetTimer` asks Windows to send `WM_TIMER` every so many milliseconds. On each one we move a cell and call `InvalidateRect`, which marks the window as needing paint. We still never draw directly.

Timers are low priority. Windows only makes up a `WM_TIMER` when nothing else is waiting, and it won't stack several up if you're slow. That's fine at 7 moves a second. A shooter would need something better.

## Data instead of branches

The arrow keys are four numbers in a row: `VK_LEFT` is 0x25, then up, right and down. Subtract 0x25 and you have 0 to 3, which can index a table:

```nasm
dir_table   dd -1, 0,   0, -1,   1, 0,   0, 1
```

No chain of comparisons is needed. The table does have one trap. You can't write `[dir_table + rax*8]`. In 64-bit code, a label's address is stored relative to the instruction, and that form has no room for an index register. The linker complains about an `ADDR32` relocation. Load the address first:

```nasm
lea  r10, [dir_table]
mov  r8d, [r10 + rax*8]
```

## Wrapping with modulus

At column 19, moving right should give 0: `(19 + 1) % 20`. At column 0, moving left should give 19, but 0 - 1 is -1, and `div` is unsigned. It sees 4,294,967,295. Try it with and without the fix:

<!-- widget: wrap -->

Adding the size first keeps the number positive and doesn't change the remainder.

## Your turn

### 1. Start the timer

<!-- answer 1 -->

### 2. Turn a key into a direction

`ja` is an unsigned jump, so one comparison rejects keys above the arrows and below them.

<!-- answer 2 -->

### 3. Look up dx and dy

<!-- answer 3 -->

### 4. Move and wrap

<!-- answer 4 -->

<!-- workbench -->

## Things to try

- Set `TICK_MS` to 30.
- Add WASD. The letters aren't in a row, so you'll need either comparisons or a bigger table.
- Drop the `+ GRID_W` and go off the left edge. You'll come back at column 15, because 4,294,967,295 % 20 is 15.
