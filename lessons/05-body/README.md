# Stage 5: A body

One square becomes three, and the tail follows the head.

![A three-segment snake](screenshot.png)

## Don't move the snake

The obvious way is to shift every segment forward one place on each move. For a 300-segment snake that's 300 copies per tick.

Look at what really changes, though: a new head appears and the tail disappears. The middle stays where it is. So keep the cells in an array, write each new head one slot further along, and remember only two things: where the head is, and how long the snake is. When you reach the end of the array, go back to the start. That's a **ring buffer**.

<!-- widget: ring -->

Nothing is ever erased. The old tail is still in memory. It just falls outside the last `length` entries, and that pays off in stage 6.

## A mask instead of a division

The board has 300 cells, so the ring needs at least 300 slots. We use 512, the next power of two, because then wrapping is one instruction:

```nasm
and  ecx, 511           ; ecx % 512
```

It also works below zero. Walking backwards from the head, index -1 is `0xFFFFFFFF` in binary, and its low nine bits are 511. The last slot, exactly as you'd want.

## One number per cell

Each segment is stored as a single 16-bit number, `y * 20 + x`. To unpack it, one `div` gives you both parts: the quotient is `y` and the remainder is `x`. On most problems you throw one of them away. Here you use both.

## Your turn

### 1. Unpack a cell number

<!-- answer 1 -->

### 2. Add the new head

<!-- answer 2 -->

### 3. Find segment number `ebx`

Segment 0 is the head, and higher numbers are closer to the tail.

`movzx` loads a small value and fills the rest of the register with zeros. A plain `mov ax, [...]` would leave the old top bits of `eax` in place.

<!-- answer 3 -->

<!-- workbench -->

## Alignment, with a push

`draw_snake` keeps its counter in `rbx` because `FillRect` wipes the usual registers. That means saving the caller's `rbx` with a push, and a push moves `rsp` by 8. So this function reserves 32 bytes, not 40.

## Things to try

- Start with ten segments.
- Make the head a different color. You already know which segment it is.
- Press left while moving right. The snake folds through itself. Stage 7 fixes that.
