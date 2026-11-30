# Computer

A computer built from NAND gates, wired up in the browser with
[UI SDK](https://ui-sdk.dev). The first build is a 4-bit ripple-carry adder
made of 36 NAND gates. The second build, at `/computer/register`, adds a clock and a
4-bit register made of 45 NAND gates. The third, at `/computer/cpu`, is a 4-bit CPU
made of 477 NAND gates: a program counter, an eight-word program you set with
switches, four words of RAM, and an accumulator that runs LDA, ADD, SUB, JMP,
LDM, ADM, STA and JNZ.

Run `pnpm dev` from the repo root and open `/computer`.

- Click a switch to flip it. Signals move through one gate per tick, so you
  can watch a carry ripple from bit 0 to the carry out.
- **Run** starts and stops the clock, and **Fast** runs the compiled
  simulator as fast as it goes, about a million ticks a second. **Back** and **Step** move through time
  one tick at a time, **Settle** runs until nothing changes, **Reset** restarts
  the signals from tick 0, and **Fit** fits the board to the screen.
- **Switch**, **NAND** and **Lamp** add a gate. Drag a gate to move it. Drag
  from an output dot to an input dot to wire it. Wiring into an input that
  already has a wire replaces it; wiring the same pair again removes it.
- **Undo** and **Redo** step through edits, separately from Back and Step,
  which only move the signals. The shortcuts are Ctrl+Z (⌘Z) and
  Ctrl+Shift+Z (⌘⇧Z) or Ctrl+Y.
- Click a gate to select it, Shift-click to add to the selection, or
  Shift-drag a box. A selection moves and deletes together; Escape clears it.
- **Make chip**, or G, turns the selection into a chip, with a pin for every
  wire that crosses its edge. Double-click a chip, or press Enter on it, to
  open it; Escape or the breadcrumb goes back. Editing inside a chip changes
  every copy of it, and **In pin** and **Out pin** add pins there.
- **Break apart** turns the selected chips back into their gates. The
  **Chips** panel places a copy of any chip.
- With one gate selected, the inspector renames it. For a chip, it also
  renames the chip, on every copy.
- Keyboard: arrows move between gates by where they sit, Alt with an arrow
  moves a gate, C starts a wire from the focused gate's output (arrows pick
  an input, Enter connects), F2 renames a gate, Delete removes it.

`src/lib/computer/circuit` holds the simulation and chips, and `src/lib/computer/builds` builds
the adder, the register and the CPU from NAND gates, the CPU from chips. The tests check the adder against
every pair of 4-bit numbers, with and without a carry in, the register against
every value it can load, and the CPU against a reference interpreter for every
instruction, operand and accumulator value.

`docs/roadmap.md` has where this is going, Doom on a CPU built from NAND
gates, and `docs/findings.md` what building it has taught.
