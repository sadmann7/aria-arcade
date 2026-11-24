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

- **Engine at core size**: the compiled engine splits big circuits into
  functions of 500 gates, which V8 optimizes: 11,000 ticks a second on the
  whole core instead of 1,100.
- **RISC-V core**: RV32I from the datapath chips, 23,672 NANDs, with memory
  outside the gates answering on clock edges like synchronous RAM. It's
  multi-cycle, two cycles an instruction and three for a load, but at every
  fetch its state is only the PC, the registers and memory. It matches the
  emulator instruction by instruction, every register, on programs and 30
  random 400-instruction programs.
- **Cycle mode**: flip-flop chips become registers and the logic between
  them runs once per clock cycle, equal to the tick simulator at every edge.
  About 12,700 cycles a second on the core, 90 times tick mode.

## Next

1. **Toolchain and C runtime.** A C compiler for the core, startup code, a
   linker script and a small libc. The official RISC-V tests run on the
   emulator first, since everything else is checked against it, then on the
   gate core, and then a C program runs on both. The tests' usual startup
   code uses CSRs, which the core doesn't have, so they're built with a bare
   one. The built binaries are checked in, so tests don't need the compiler.
2. **Screen, keys and timer.** A block of memory drawn to a canvas, keys
   written to memory, and a timer that counts instructions, not wall time,
   so the gates and the software CPU always agree. On the emulator first,
   then on the board. A small program, like a bouncing square, runs on both.
3. **Doom on the emulator.** doomgeneric compiled for the core with multiply
   and no divide (`rv32i_zmmul`), playing at 35 frames a second. The
   emulator gains multiply here; the gates gain it in step 4. It runs 25.6
   million instructions a second and needs three to four times that, so it
   predecodes instructions and runs in a worker. This measures what the
   gates have to meet: instructions per frame and to boot, memory, and which
   instructions Doom uses.
4. **Multiply in gates.** A multiplier for `mul`, `mulh`, `mulhsu` and
   `mulhu`, checked against the emulator. Its long carry path stretches the
   clock, so it's tested in cycle mode.
5. **Hand-off.** Copy the software CPU's PC, registers and memory into the
   gate core's flip-flops and memory, and back, at a fetch, when nothing
   else in the core holds state. Tested by running the same
   stretch of a program on each from the same state. Booting Doom takes too
   long on the gates, so this is how they reach a frame.
6. **Buses on the board.** Pins named `a0` to `a31` shown as one pin, and
   their wires as one wire with its value as a number. Only the drawing
   changes: the circuit and how it flattens stay the same. The register file
   chip alone has 113 pins. Nothing before this depends on it, so it can
   land any time after the core.
7. **Doom on the gates.** The software CPU boots Doom and hands over, and
   the gate core draws a frame, pixel for pixel what the software CPU draws.
   While the software CPU plays, the gates re-run a slice of its
   instructions and are checked against it live. The screen always says
   which CPU is drawing.
