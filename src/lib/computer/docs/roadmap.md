# Roadmap

The end goal is Doom running on a CPU built from NAND gates on the board. Each
milestone leaves something to open and try, and every circuit is tested
against a software version of itself before the next one builds on it.

Expect frames to take minutes on the gates. The software version of a CPU,
once tested equal to its gates, can run Doom at playable speed and hand back
to the gates at any moment.

## Done

- **Adder** (`/`): a 4-bit ripple-carry adder, 36 NANDs.
- **Clock and register** (`/register`): a ring-oscillator clock and a 4-bit
  master-slave register, 45 NANDs.
- **CPU** (`/cpu`): a 4-bit accumulator CPU with an eight-word switch program,
  four words of RAM and `JNZ`, 477 NANDs.
- **Rendering**: dragging stays at 60 fps on the CPU board while it runs.
- **Chips, part one**: chips that flatten into their gates with no change in
  timing, shown as blocks that open to the gates inside, live. The CPU is
  rebuilt from 26 of them with the same 477 NANDs and tests.
- **Chips, part two**: select gates with Shift-click or a Shift-drag box and
  press G to make them a chip, with no change to how the circuit ticks. Edit
  inside any chip, which changes every copy of it, add pins, and place chips
  from the palette.
- **Chip polish**: an inspector renames the selected gate, pin or chip,
  with F2 from the keyboard; renaming a chip renames every copy. Break apart
  turns a chip back into its gates with no change to how it ticks, and new
  pins take the names of the switches and lamps they reach.
- **Fast mode, part one**: the tick simulator compiled to straight-line code
  over byte arrays, bit for bit equal to `step` on every circuit, 156 times
  faster. **Fast** runs it for most of each frame: 1.1 million ticks a
  second on the CPU in the browser, about 26,000 instructions a second.

## Next

1. **Cycle mode.** The RISC-V core will be too big to tick through every
   gate delay. Find its flip-flops and evaluate the logic between them once
   per clock cycle, tested equal to the tick simulator at every clock edge.
   Then WASM, and maybe GPU, if profiling says so.
2. **RISC-V core.** A 32-bit RISC-V core built from chips, multiply after,
   tested against a reference and the standard RISC-V test programs. RAM is
   plain memory, not gates.
3. **Screen and input.** A block of memory drawn to a canvas, and keys
   written to memory. A small program, like a bouncing square, first.
4. **Doom.** doomgeneric compiled for the core, drawing its first frame on
   the gates, with a switch to the software CPU to play.
