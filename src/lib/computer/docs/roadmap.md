# Roadmap

The end goal is Doom running on a CPU built from NAND gates on the board. Each
milestone leaves something to open and try, and every circuit is tested
against a software version of itself before the next one builds on it.

The gates can't play it. Doom on the emulator takes 2.4 million instructions
a tic at the median and 3.2 million at the most, so 35 tics a second is about
85 to 110 million instructions a second, each through about 10,000 NANDs, and
the simulator evaluates about a billion gates a second. So the goal has two
halves:

- The gate core draws single frames of Doom, about six minutes each.
- The software CPU, tested equal to the gates, plays at 35 frames a second
  and hands over to the gates at any moment.

Both halves are done. `findings.md` has the measurements behind these
numbers.

## Done

- **Adder** (`/computer/adder`): a 4-bit ripple-carry adder, 36 NANDs.
- **Clock and register** (`/computer/register`): a ring-oscillator clock and a 4-bit
  master-slave register, 45 NANDs.
- **CPU** (`/computer/cpu`): a 4-bit accumulator CPU with an eight-word switch program,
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

- **Toolchain and C runtime**: `programs/build.sh` compiles C with clang
  for rv32i, with startup code, a linker script, a small libc and the
  multiply and divide helpers, and checks the binaries in. The 40 official
  rv32ui tests, built with a bare environment, and two C programs pass on
  the emulator and on the gate core, instruction by instruction, printing
  what they print natively.
- **Screen, keys and timer** (`/computer/doom`): a 320 by 200 screen and palette
  in memory at `0xf0000000`, a ring of key events, a frame word a program
  writes when a frame is finished, and a timer that counts instructions
  retired. A bouncing square in C runs on the emulator and on the gate core
  in the browser, in a worker, and the gates draw the same frames as the
  emulator at the same instruction counts, keys included.

- **Doom on the emulator** (`/computer/doom`): doomgeneric with Freedoom, compiled
  for the core with multiply and no divide (`rv32i_zmmul`), playing at 35
  tics a second on a clock of 122.5 million instructions a second. The
  emulator gains the four multiplies, and a runner that compiles basic
  blocks to JavaScript, equal to the reference instruction by instruction,
  runs about 200 million a second. Division is done by multiplying by a
  reciprocal. Booting takes 52 million instructions, and Doom uses 7.3 MB of
  memory besides the WAD and 40 of the 43 instructions.
- **Multiply in gates**: `mul`, `mulh`, `mulhsu` and `mulhu` by shift and
  add, one bit a cycle, in a multiplier of 1,687 NANDs: a 64-bit product
  register, an adder and a step counter. A multiply takes 35 cycles, and the
  core is now 25,500 NANDs. It matches the emulator on every kind of
  multiply, on random programs that mix them with every other instruction,
  and on the C programs built with multiply, whose division runs through
  the reciprocal.
- **Hand-off** (`/computer/doom`): a running program moves between the emulator and
  the gate core at a fetch, the only point where the core holds nothing but
  the PC, the registers and memory. The gates' flip-flops are written
  directly, both latches of each, and the count of instructions retired goes
  along, so the timer doesn't jump. Switching CPU on the page hands the
  square over mid-run. The tests run the rest of a program on the other CPU
  in lockstep with the one that kept going, and hand a booted Doom to the
  gates and back with the same frames after.
- **Doom on the gates** (`/computer/doom`): the emulator boots Doom and hands over,
  and the gate core draws the next frame pixel for pixel as the emulator
  does, at the same instruction count: a title frame of 433,492
  instructions in 45 seconds and a level frame of 2,614,094 in 343, in
  cycle mode in Node. While the emulator plays, a second gate core in its
  own worker re-runs slices of its instructions and the page says whether
  they match, and the screen says which CPU drew the frame it shows.
- **Buses on the board** (`/computer/core`): pins labelled alike with consecutive
  numbers, like A0 to A31, show as one pin, and the wires between two buses
  as one wire with its value as a number. Only the drawing changes: the
  circuit keeps a wire per bit, and the Buses button shows every pin again
  for wiring single bits. The register file's 113 pins show as 8. The RV32I
  core is on the board too, with its read switches holding `addi x1, x1, 1`,
  so flipping the clock counts x1 up.

## Next

Every milestone toward the end goal is done.
