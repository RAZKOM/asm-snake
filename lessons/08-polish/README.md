# Stage 8: Polish

No flicker, a score, and it speeds up. This is the finished game, in a file of about 6 KB.

![The finished game with a score bar and a longer snake](screenshot.png)

## Why it flickers

On a real PC, stages 4 to 7 flicker a little. Each frame erases the window and then draws the squares one by one, and sometimes the monitor catches it halfway. Drag the slider to stop time inside a single frame:

<!-- widget: buffer -->

The fix is **double buffering**. Draw everything into a bitmap in memory, then copy the finished picture to the window with one `BitBlt`. The window never shows a half-drawn frame.

Windows also has to stop erasing the background for us. It asks first, with `WM_ERASEBKGND`, and returning 1 means "leave it to me".

(The browser version never flickers, because it only shows finished frames. You'll see the difference in the real `.exe`.)

## A classic trap

To make the bitmap you need `CreateCompatibleBitmap`, and it's tempting to pass it the memory DC you just created. That gives you a black and white bitmap. A new memory DC starts out holding a one-pixel monochrome bitmap, and "compatible" means compatible with that. Pass the window's DC.

## Printing a number

There's no `printf` here either. To turn 297 into text, divide by 10 over and over. Each remainder is a digit, and they come out last digit first, so fill the buffer from the end.

<!-- widget: digits -->

Adding `'0'` (48) turns the digit 7 into the character `7`.

## Your turn

### 1. Copy the picture to the window

Nine arguments. Until this works, the window stays blank.

<!-- answer 1 -->

### 2. Stop the background erase

<!-- answer 2 -->

### 3. Turn the score into text

Check for zero at the bottom of the loop, not the top. Otherwise a score of 0 prints nothing.

<!-- answer 3 -->

### 4. Speed up

This also starts the timer, so nothing moves until it's done.

<!-- answer 4 -->

<!-- workbench -->

Windows timers aren't precise. Steps of a few milliseconds get rounded to the system's clock tick, usually about 16 ms, so on a real PC the speed goes up in small jumps.

## Where to go from here

- **Sound.** `PlaySoundA` in `winmm.dll`, or `Beep` in `kernel32.dll` if you don't mind it pausing the game.
- **A high score** that survives. `CreateFileA`, `ReadFile` and `WriteFile`.
- **Look at it from the other side.** Open your `.exe` in Ghidra or x64dbg. You know exactly what the source was, so it's great practice for recognizing patterns.
- **Smaller.** How few bytes can it be? Headers can overlap, and much of the setup can be cut.
- **Another game.** `app.inc` doesn't know anything about snakes. Breakout is a good next one.
