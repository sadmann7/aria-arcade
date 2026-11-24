# Nandboard

A computer built from NAND gates, wired up in the browser with
[UI SDK](https://ui-sdk.dev). The first build is a 4-bit ripple-carry adder
made of 36 NAND gates. The second build, at `/register`, adds a clock and a
4-bit register made of 45 NAND gates. The third, at `/cpu`, is a 4-bit CPU
made of 477 NAND gates: a program counter, an eight-word program you set with
switches, four words of RAM, and an accumulator that runs LDA, ADD, SUB, JMP,
LDM, ADM, STA and JNZ.

```bash
pnpm install
pnpm dev
```

- Click a switch to flip it. Signals move through one gate per tick, so you
  can watch a carry ripple from bit 0 to the carry out.
- **Back** and **Step** move through time one tick at a time. **Settle** runs
  until nothing changes.
- Drag a gate to move it. Drag from an output dot to an input dot to wire it.
  Wiring into an input that already has a wire replaces it; wiring the same
  pair again removes it.
- Keyboard: arrows move between gates by where they sit, Alt with an arrow
  moves a gate, C starts a wire from the focused gate's output (arrows pick
  an input, Enter connects), Delete removes a gate.

`src/lib/circuit` holds the simulation and `src/lib/builds/adder.ts` builds the
adder. The tests check the adder against every pair of 4-bit numbers, with and
without a carry in, the register against every value it can load, and the CPU
against a reference interpreter for every instruction, operand and
accumulator value.
