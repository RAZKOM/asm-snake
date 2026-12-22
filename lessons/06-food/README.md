# Stage 6: Food

Red squares appear in random places, and eating one makes the snake longer.

![The snake and one red food square](screenshot.png)

## Random numbers from three shifts

There's no `rand()` without a C runtime, so we make one. **xorshift** keeps a 32-bit number and scrambles it with three shift-and-xor steps:

```c
x ^= x << 13;
x ^= x >> 17;
x ^= x << 5;
```

With these shift amounts it visits every 32-bit number except zero before repeating. Zero stays zero forever, so the seed must never be zero. It's far too predictable for anything secret, and just right for snake food.

<!-- widget: rng -->

The state is a huge number, and the food needs a cell from 0 to 299. That's `eax % 300`. 300 isn't a power of two, so this one needs a real `div`.

## Try again until it's free

If the random cell is on the snake, pick another. That sounds slow, but even with half the board covered it takes two tries on average.

The danger is a full board, where no cell is free and the loop never ends. `place_food` checks for that first. Any "retry until it works" loop needs the same question: what if it never works?

## Growing for free

The old tail is still in the ring buffer. So growing takes one instruction: `inc dword [length]`. The segment that was about to vanish is counted again.

## Your turn

Do them in order. Number 2 depends on number 1 giving a new value each time.

### 1. Write xorshift

Each step needs a copy of the number to shift.

<!-- answer 1 -->

### 2. Find a free cell

<!-- answer 2 -->

### 3. Eat and grow

<!-- answer 3 -->

<!-- workbench -->

## Things to try

- Seed with a constant instead of `GetTickCount`. Every game now has the same food in the same order, which is handy for debugging.
- Put two pieces of food on the board.
- `snake_has` checks every segment. A 300-byte map of occupied cells would answer in one load. What would you have to update, and when?
