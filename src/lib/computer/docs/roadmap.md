# Roadmap

The end goal is Doom running on a CPU built from NAND gates on the board. Each
milestone leaves something to open and try, and every circuit is tested
against a software version of itself before the next one builds on it.

The gates can't play it. 35 frames a second takes roughly 70 to 100 million
instructions a second, each through about 10,000 NANDs, and the simulator
evaluates about a billion gates a second. So the goal has two halves:

- The gate core draws single frames of Doom, 30 seconds or more each.
- The software CPU, tested equal to the gates, plays at 35 frames a second
  and hands over to the gates at any moment.

These numbers are estimates until Doom runs on the emulator. `findings.md`
has the measurements behind them.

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
- **RISC-V reference**: an RV32I emulator and a small assembler, the software
  version the gate core is checked against.
- **RISC-V datapath chips**: the ALU, register file, immediate, decoder, load
  and store units, 21,540 NANDs, each tested on its own.

## Next

1. **Engine at core size.** The compiled engine runs the 18,387-gate
   register file at 1,803 ticks a second, 50 times slower per gate than the
   4-bit CPU. Split into functions of 100 to 500 gates it ran at 40,000.
   Split the generated code, tested equal to `step` as before.
2. **RISC-V core.** RV32I from the datapath chips, plus the PC, the control
   and a memory part. RAM is plain memory, not gates, so the board gets a
   fourth kind of part beside switches, NANDs and lamps. The core runs one
   instruction per clock cycle and keeps all its state in the PC, the
   registers and memory, which is what lets the software CPU hand over to
   it. Checked in lockstep against the emulator: the same PC, registers and
   memory after every instruction.
3. **Cycle mode.** Find the core's flip-flops and clock and evaluate the
   logic between them once per clock cycle, tested equal to the tick
   simulator at every clock edge. Tick mode is too slow to run the core's
   tests, so this comes straight after it. Packing a bus's 32 identical
   slices into one word operation, and WASM, come later if profiling says so.
4. **Toolchain and C runtime.** A C compiler for the core, startup code, a
   linker script and a small libc. The official RISC-V tests run on the
   emulator first, since everything else is checked against it, then on the
   gate core, and then a C program runs on both. The tests' usual startup
   code uses CSRs, which the core doesn't have, so they're built with a bare
   one. The built binaries are checked in, so tests don't need the compiler.
5. **Screen, keys and timer.** A block of memory drawn to a canvas, keys
   written to memory, and a timer that counts instructions, not wall time,
   so the gates and the software CPU always agree. On the emulator first,
   then on the board. A small program, like a bouncing square, runs on both.
6. **Doom on the emulator.** doomgeneric compiled for the core with multiply
   and no divide (`rv32i_zmmul`), playing at 35 frames a second. The
   emulator gains multiply here; the gates gain it in step 7. It runs 25.6
   million instructions a second and needs three to four times that, so it
   predecodes instructions and runs in a worker. This measures what the
   gates have to meet: instructions per frame and to boot, memory, and which
   instructions Doom uses.
7. **Multiply in gates.** A multiplier for `mul`, `mulh`, `mulhsu` and
   `mulhu`, checked against the emulator. Its long carry path stretches the
   clock, so it's tested in cycle mode.
8. **Hand-off.** Copy the software CPU's PC, registers and memory into the
   gate core's flip-flops and memory, and back. Tested by running the same
   stretch of a program on each from the same state. Booting Doom takes too
   long on the gates, so this is how they reach a frame.
9. **Buses on the board.** Pins named `a0` to `a31` shown as one pin, and
   their wires as one wire with its value as a number. Only the drawing
   changes: the circuit and how it flattens stay the same. The register file
   chip alone has 113 pins. Nothing before this depends on it, so it can
   land any time after the core.
10. **Doom on the gates.** The software CPU boots Doom and hands over, and
   the gate core draws a frame, pixel for pixel what the software CPU draws.
   While the software CPU plays, the gates re-run a slice of its
   instructions and are checked against it live. The screen always says
   which CPU is drawing.
