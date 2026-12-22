# Stage 7: Losing

Walls, biting yourself, and starting over. After this stage it's a real game.

![A gray snake against the left wall](screenshot.png)

## Two checks for the price of one

A column is valid from 0 to 19. That looks like two comparisons, one for each end. But -1 as an unsigned number is 4,294,967,295, so a single unsigned comparison catches both:

```nasm
cmp  edx, 20
jae  .crash             ; true for 20 and up, and for anything negative
```

<!-- widget: bounds -->

Compilers do this constantly. When you see a lone `jae` or `ja` guarding an array access in disassembly, it's usually a check on both ends.

## Biting the tail

Before moving, look for the new cell among the snake's segments. There's one catch: the very last segment is about to move out of the way, so following your own tail closely is legal. Check `length - 1` segments.

## The U-turn bug

Moving right, you press left. That should do nothing, because you'd reverse into your own neck.

So compare the new direction with the current one. With directions numbered 0 to 3, opposites are 2 apart, and flipping one bit turns one into the other: `xor 2`.

There's a subtler version. Moving right, you press up and then left, both before the next tick. If each key press changed `dir` right away, left would be compared with up and allowed. The snake never actually moved up, so it reverses into itself. That's why there are two variables. `dir` is the direction of the last real move, and `next_dir` is what you've asked for.

## Your turn

### 1. Hit the walls

<!-- answer 1 -->

### 2. Bite yourself

<!-- answer 2 -->

### 3. Start over with Space

<!-- answer 3 -->

### 4. Refuse U-turns

<!-- answer 4 -->

<!-- workbench -->

## A color without a branch

`draw_game` uses `cmovne`, a move that only happens if the flags say so. It picks the gray brush when the snake is dead, with no jump. For choosing between two values, it's often tidier than a branch.

## Things to try

- Remember two key presses instead of one, so quick double turns both count.
- Bring back wrap-around as an option.
- Set `length` to 300 in `reset_game` and see what happens. Why isn't that a fair test of a full board?
