# Findings

What building this has taught, grouped by topic. Add to it when a measurement
or a dead end would save the next person time, and say how it was measured.

## Timing

- Every NAND reads the previous tick, so a path's delay is its gate count.
  Ripple carry costs 2 ticks per bit.
- A ring of `n` NANDs ticks with a period of `2n`. Tap an even stage, so the
  clock rests low when it's off.
- The master-slave flip-flop in `parts.ts` changes Q 4 ticks after a rising
  edge for a bit that sets and 5 for one that clears, so Q glitches briefly
  when bits move both ways. Logic reading Q has settled by the next edge, so
  it never matters.
- A clock's period has to cover the slowest path from a rising edge back into
  a flip-flop. The tests measure it: the 4-word CPU's was 31 ticks on a 38-tick
  clock, and the CPU with RAM's is 35 ticks on a 42-tick clock, 7 to spare.
- RAM is level-triggered latches written while the clock is low. The write
  enable ANDs the clock in last, so it closes 3 ticks after a rising edge,
  one tick before A can change. Moving the clock earlier in that chain
  corrupts writes.
- `STA` writes during the second half of its own cycle, so a test that reads
  RAM just before the next rising edge sees the write one instruction early.
  The CPU tests read on falling edges instead.
- A cross-coupled pair that starts with both outputs low oscillates forever.
  `powerOn` holds latches cleared while the rest settles.

## Simulation

- `step` compiles a circuit's gates and wires once and reuses it every tick,
  keyed on the lists. Edits replace the lists rather than change them, which
  keeps that safe. It halved the test suite's time.
- The CPU tests run every instruction against the reference interpreter and
  take about 14 seconds. Most of it is allocating a fresh signal object per
  tick.

## Chips

- Pins are aliases, not gates: flattening follows them to the gate that
  drives each input, so a circuit built from chips has exactly the netlist
  of the same gates laid out flat. The CPU went from flat to 26 chips with
  no change to its tests or its timing.
- A wire that names a missing pin would vanish silently and read as low, so
  `flat` throws on it. Ids are the other trap: a chip's output pin and a gate
  inside it, or a lamp and a chip at the same level, can't share a name, and
  the builder throws when they do. Both happened while building the CPU.
- Chip blocks are taller than gates, one row per pin. Seven 14-pin ROM chips
  stacked one per instruction bit made the CPU board 2,300 px tall; turning
  the program so each row is an instruction, with the ROM chips under their
  columns, roughly halved it.
- Part keys are only unique within a level, so the same key can mean a
  different gate after opening a chip. Everything a part shows comes from
  records keyed by part key (`shown`, `positions`), which `selects` diffs, so
  reused parts stay correct.

- Making a chip moves gates under a new path, so their signals are renamed
  to match, in the tick history too. Without that, latches inside the new
  chip would restart cleared. Undoing the edit renames them back.
- Editing a chip changes its definition, so every copy changes. A pin
  removed from a chip takes the wires to it everywhere the chip is used.
  `pruneWires` runs over the top level and every chip after each edit.
- The editor keeps the top-level circuit and the chip library as the truth,
  and the open level is a view of one of them. Each edit writes the view
  back with `commit`; undo restores both and rebuilds the view.
- A chip can't be placed inside itself, directly or through another chip.
  `holds` checks the whole tree.

- Breaking a chip apart is making one in reverse: wires through its pins
  become direct wires, and its gates keep their ids where the level has
  room, so making and then breaking a chip gives back the same netlist.
- Gates a chip held keep the chip's layout when it breaks apart, which can
  land them on top of other blocks. They come out selected so they can be
  dragged away together; laying them out automatically is still open.
- Text fields on the board need the board's own keys turned off while they
  have focus, or typing G makes a chip. The root's keydown skips inputs.
- The inspector lives outside the primitive's parts, so it renames through a
  controller (`createCircuitController`), UI SDK's way to call a primitive's
  api from outside.
- Fit leaves 352 px on the left for the help, inspector and chip panels on
  screens wider than 720 px, where they show.

## Fast mode

- Compiling the tick simulator to one straight-line function over byte
  arrays (`engine.ts`), one line per gate, ran the CPU at 2.5 million ticks
  a second in Node against 16,000 for `step`: 156 times faster. `step`
  spends its time building an object of signals every tick.
- The compiled engine ticks bit for bit like `step`, so it inherits the tick
  model's semantics, loops and oscillators included. That's why it came
  first: a simulator that evaluates each gate once per cycle has to find the
  flip-flops and the clock, and can only match `step` at clock edges.
- In the browser, running the engine for 10 ms of each frame gives about 1.1
  million ticks a second on the CPU at 60 fps. Reading the result back into
  signals and rendering takes the rest of the frame.
- A 10 ms budget made dragging during fast mode take 37 ms a move. Dropping
  to 3 ms while something is being dragged brought it back to 19 ms.
- The CPU tests moved to the engine, which its own tests prove equal to
  `step`: the whole suite went from about 15 seconds to 2.
- `new Function` builds the engine. A strict Content Security Policy without
  `unsafe-eval` would block it; WASM would need `wasm-unsafe-eval` instead.
- One long function stops being fast as circuits grow. In Node the 566-gate
  CPU ran at 2.8 million ticks a second and the 18,387-gate register file at
  1,803: 1,600 million gate evaluations a second against 33 million. The
  same lines split into functions of 500 gates ran at 40,800 ticks a second,
  and 100 gates at 44,300. The cause wasn't checked; V8 declining to
  optimize very large functions fits. Measured with a throwaway test that
  timed the generated tick function on each chip's bench.
- Benchmarks of the engine need a long warm-up. The 2,275-gate ALU measured
  17,000 ticks a second after 2,000 warm-up ticks and 548,000 after 20,000.

## RISC-V core

- NAND counts of the RV32I chips: ALU 2,171 (adder 288, shifter 680),
  register file 18,274, immediate 406, decoder 152, load unit 273 and store
  unit 264, 21,540 in all. About 12,000 are the register file's 31 registers
  at 387 each, so roughly 10,000 NANDs sit between flip-flops. The PC and
  the control aren't built yet.
- The ALU's worst case settles in 84 ticks: subtract turning on with both
  inputs 0, a carry through all 32 bits. The core's clock period isn't known
  until the control is built; 150 to 200 ticks is a guess.
- The reference emulator ran 25.6 million instructions a second in Node, on
  a seven-instruction loop with a load and a store.
- The speed budget for Doom, all estimates until it runs on the emulator: 2
  to 3 million instructions a frame, a guess from the PCs Doom ran well on,
  so 35 frames a second is 70 to 100 million instructions a second. Through
  10,000 NANDs each that's 700 to 1,000 billion gate evaluations a second
  against about 1 billion measured, so no tuning lets the gates play it.
  Evaluating 10,000 gates once per instruction gives under 100,000
  instructions a second: a frame every 30 seconds or more.

## RISC-V core

- V8 won't optimize a function of thousands of lines. The core compiled to
  one 27,000-line function ran 1,100 ticks a second; split into functions of
  500 lines it runs 11,000. Chunks of 125 to 1,000 lines all land near that.
- Tick mode needs about 74 ticks per clock cycle on the core, so it manages
  about 140 cycles a second. Cycle mode does each gate once per cycle: about
  12,700 cycles, 6,000 instructions, a second once V8 has warmed up.
- Memory answers on clock edges like synchronous RAM. The harness samples
  the core's address and write lines with the clock low, and changes the
  read lines only after the rising edge, while the flip-flops' masters are
  closed, so new data can't race the edge.
- The core is multi-cycle: fetch, execute, and a memory state only for
  loads, so two cycles an instruction and three for a load. x0 is the read
  muxes' unwired input 0, which reads low for free.
- Random programs only branch forward so they end, but a branch that lands
  between an `auipc` and the `jalr` reading it jumps through a stale base
  and loops forever. The generator never puts a label there, and its own
  test checks that every program halts.
- A test that hangs holds the `heavy` lock for every agent on the box. One
  tick-mode run held it for 32 minutes and kept another agent's install
  waiting. Long runs belong in cycle mode, with a guard on instruction count.

## Toolchain

- clang and lld 21 target rv32i with nothing else installed:
  `--target=riscv32-unknown-elf -march=rv32i -mabi=ilp32 -nostdlib`. On
  this box `llvm-objcopy` lives in `/usr/lib/llvm-21/bin`, not on the PATH,
  so `programs/build.sh` puts that first.
- With no M extension clang calls `__mulsi3`, `__divsi3` and friends, and
  `__muldi3` and `__divdi3` for 64-bit math, which nothing supplies without
  libgcc or compiler-rt. `runtime/arith.c` has them as shift-and-add and
  shift-and-subtract.
- printf formatting every number as 64-bit made it call `__udivdi3` twice a
  digit: 102,000 of the C test's 137,000 instructions. Dividing in 32 bits
  whenever the value fits and starting at the dividend's top bit took it to
  60,000. Later, one division a digit and a binary search for the top bit took
  the larger C test from 95,000 to 79,000. Found by counting instructions per
  function on the emulator against `llvm-nm` addresses.
- Constant operands let clang fold a division away, and the host compiler too,
  so a broken signed or 64-bit helper would have passed every test. The C test
  reads its operands through `volatile`, so every division helper runs in it.
- The official rv32ui tests need only a bare `riscv_test.h`: pass and fail
  become an `ecall` with `gp` at 1, or at `(case << 1) | 1`. `fence_i` needs
  `fence.i` and self-modifying code, and `ma_data` misaligned access, so
  those two are left out. The other 40 run 11,748 instructions in all.
- Each C program also runs natively on the host, and its output is what the
  tests expect, so the emulator and the gates are checked against glibc
  rather than a hand-written answer. Programs avoid `long`, pointer sizes and
  the sign of plain `char`, which differ from the host.
- In lockstep with the emulator, comparing every register after every
  instruction, the gate core runs the 40 tests in about 4 seconds and the
  79,000-instruction C test in 7.1: about 11,000 instructions a second.

## Screen, keys and timer

- The gate harness reads whatever address the core shows at every clock
  edge, not only on loads, so device reads must have no side effects. Keys
  sit in a ring whose tail the program writes back, rather than a register
  that empties when read.
- A test that stopped the bouncing square at an arbitrary instruction caught
  it half erased, and so would a canvas sampling the screen. The program
  stores to a frame word when a frame is finished, and the host copies the
  screen during that store. A load of the frame word must not count: the
  harness sees the same address on the read, with every byte lane off.
- Time is instructions retired, read through the timer's two words. The
  emulator counts after each instruction and the gates when the core gets
  back to fetch, so a load of the timer sees the same number on both. The
  square's frames match between the two at the same instruction counts.
- In the browser the gate core builds in about 1.8 seconds and runs about
  7,000 instructions a second in a worker, measured on the `/riscv` page in
  Chrome on this box. The emulator is held to a set rate, so a program's
  time keeps pace with the wall clock there and runs slow on the gates.
- The square draws a frame in about 600 instructions, which with a pixel
  every 400 instructions keeps it busy, so it never idles between frames.

## Doom on the emulator

- The canonical doomgeneric repository moved from `ozkriff` to
  `ozkl/doomgeneric`; the old URL is gone. It needs only a small libc, and
  three spots of float math: `mouse_acceleration`, a timedemo's fps and
  reading floats from the config. `doom/doomgeneric.patch` makes them ints,
  so no soft-float helpers are needed. With `CMAP256` at 320 by 200,
  `DG_ScreenBuffer` can point straight at the screen device.
- Freedoom: Phase 1 boots in about 52 million instructions to its first
  frame. Memory tops out at 7.3 MB below the stack, 6 MB of it Doom's zone
  and 645 KB the program, plus the 28.8 MB WAD on the disk. The deepest stack
  write found was 1.7 KB down, by scanning for the lowest non-zero byte.
- `-timedemo demo1` costs 2.4 million instructions a tic at the median, 2.9
  million at the 90th percentile and 3.2 million at the most, measured from
  the instruction counts of successive frames. Doom's clock is 3.5 million
  instructions a tic, 122.5 million a second, so the costliest tics fit.
- Over 20 million instructions of the timedemo: `lw` 17%, `addi` 16%, `add`
  15%, `lbu` 7%, `sw` 6%, `slli` 6%, `srli` 4%, `bne` 4%, `sb` 3%; `mul` 1%,
  `mulhu` 0.6% and `mulh` 0.2%. 40 of the 43 instructions ran; `mulhsu`,
  `fence` and `ecall` never did.
- With shift-and-subtract division, 46% of the timedemo's instructions were
  in `__udivsi3` and `__divdi3`: `R_RenderSegLoop` divides once per wall
  column. Stepping only through the quotient's bits took it to 29%. A
  reciprocal from a 256-entry table and two Newton steps, then a short
  correction, took it to about 9%. The estimate must never be too big, or
  the remainder wraps and the correction loop never ends, which is why
  `build.sh` runs `check/arith.c` under a timeout. That check compares the
  helpers with the host's division on 80 million operands.
- Even at the right speed, Doom draws more frames than tics: about 60 to 70
  a second against 35. `TryRunTics` returns to redraw when a tic boundary
  passes with no new tic, so the extra frames fill time the CPU would
  otherwise spend in `I_Sleep`.
- An interpreter over predecoded instructions, a switch on small integers,
  ran Doom at 52 to 100 million instructions a second in Node: barely the
  clock. Compiling each basic block into a JavaScript function with
  `new Function` runs 200 to 300 million. Faults, `ecall` and the last few
  instructions before a limit go to the reference's `stepMachine`, so the
  two stay equal; the tests run them side by side on the official tests,
  random programs, the square, and stretches of Doom.
- Two things kept the block runner slow while Doom idled, at 42 million a
  second: the timer loop's loads went through the reference's `load`, and
  the block table was a sparse array indexed by word, which V8 keeps as a
  dictionary. Reading the timer inside the compiled code, and filling the
  table densely, brought idling to about 190 million.
- In Chrome on this box the worker holds the 122.5 million clock within a
  second or two of starting, and the page shows about 72 frames a second
  while playing.

## Multiply in gates

- Cycle mode evaluates every gate every cycle, so a multiplier's size costs
  every instruction, not just multiplies. An array multiplier of about
  11,000 NANDs would have made each cycle about 46% slower. Shift and add
  over 32 cycles costs only the multiplies, which are 1.8% of Doom's
  instructions: about 2.8 cycles an instruction on Doom instead of 2.25.
- The shift-and-add multiplier came to 1,687 NANDs, not the few hundred
  guessed: the 64-bit product needs 64 flip-flops, about 780 NANDs. The rest
  is the adder (288), the addend's gates, the shift and result picks, and a
  6-bit step counter. The core went from 23,672 to 25,500.
- `rs1` needs no register of its own. The multiply state reads the
  instruction from the instruction register, as the memory state does, so
  the register file keeps showing `rs1`, and `rd` isn't written until the
  product is ready.
- Signed multiplies need no correction pass. For `mulh` and `mulhsu` the high
  half and A are sign-extended into a 33-bit add, and for `mulh` the last
  step subtracts A, since B's top bit weighs -2^31.
- The core runs about 21,000 cycles a second in cycle mode in Node, about 5%
  slower per cycle than without the multiplier (22,000 to 23,000), measured
  on the C runtime test after 3,000 instructions of warm-up. Built with
  multiply, that test runs 40,419 instructions at 2.85 cycles each instead
  of 68,349 at 2.06, and finishes sooner on the gates. At 2.8 cycles an
  instruction, a Doom tic of 2.4 million instructions takes the gates about
  5 minutes.
- The Doom build wasn't reproducible: `assert` and `z_zone.h` put `__FILE__`
  into the binary, and the build compiles in a fresh `mktemp` directory.
  `-ffile-prefix-map` maps it to a fixed name.

## Hand-off

- At a fetch the core's state is the PC, the 31 registers and memory. The
  instruction register, the three state flip-flops and the multiplier are
  all rewritten before anything reads them, so they can hold anything.
- Cycle mode keeps a flip-flop as its slave latch, `sq` and `sn`. Tick mode
  needs the master too: between cycles the clock is high, the slave copies
  the master, and a slave written alone flips back to the old master on the
  next settle. `restore` writes both latches, and the slave's set and reset
  gates when they're copying.
- The first tick-mode test only handed over to a fresh core, whose clock
  starts low, so the master follows D anyway, and leaving the master out
  passed. Handing over a second time, to a core that has run, catches it.
  Found by deleting that line on purpose.
- The count of instructions retired goes along with the state, or the
  timer would jump and a program like Doom would see time move.
- `stepInstruction` returns false at an `ecall` with the core still in
  execute, so a program that has reached its end can't be handed back.
- Comparing two 64 MB memories with `toEqual` took about 16 seconds of a
  20-second test; `Buffer.equals` takes milliseconds.

## Doom on the gates

- The gates draw a Doom frame pixel for pixel as the emulator does, at the
  same instruction count, measured with `GATES_FRAME` in
  `gates-frame.test.ts`, which hands over after that many frames:
  - frame 4, the title: 433,492 instructions, 956,678 cycles, 45 seconds;
  - frame 11 of `-timedemo demo1`, the wipe into the level: 3,557,818
    instructions, 8,092,652 cycles, 370 seconds;
  - frame 61, the level: 2,614,094 instructions, 7,541,694 cycles, 343
    seconds, 2.9 cycles an instruction.
  All in cycle mode in Node at about 22,000 cycles a second. In Chrome, with
  that test running on another core, the gates finished a level frame about
  five minutes after the hand-off.
- Little of the core moves in a settle. On Doom's level, about 470 of its
  25,600 gates change in each of a cycle's three settles, and about 1,040 of
  the 15,400 gates cycle mode evaluates read one that changed: 7%. Cycle
  mode now runs its order in blocks of 32 gates and skips a block none of
  whose outside inputs changed, which evaluates about a quarter of the
  gates. That took Doom's level from 18,200 to 46,800 cycles a second in
  Node, ending on the same state after 220,000 cycles. Blocks of 8 ran at
  31,600, 16 at 39,800, 24 at 44,800, 48 at 44,100 and 64 at 42,800.
- A queue of single gates, as event-driven simulators keep, would evaluate
  only that 7%, but it isn't tried here. A line of the compiled order costs
  about 1.2 ns, so the queue would have to handle a gate in under about 18 ns
  just to match the old speed.
- A frame on the gates is the instructions since the last frame, so a
  hand-off just after a frame is a whole frame's wait. The page counts the
  instructions into the next frame so the wait shows.
- The live check first ran in the emulator's worker, and building its gate
  core there froze play for the couple of seconds it takes. It now runs in
  a worker of its own, connected to the emulator's by a `MessageChannel`:
  the emulator's worker copies its 64 MB of memory and the devices, runs the
  slice, and transfers the copy across. With Doom at its full clock that's
  a slice of 5,000 instructions about every 1.5 seconds, so it checks a
  sample, not the game. Measured on `/riscv` in Chrome: 10 slices in 15
  seconds, and the status kept updating every half second, so nothing
  froze.
- A slice runs the emulator ahead all at once, so it's capped at 5,000
  instructions and at a fiftieth of a second of the emulator's time, which
  matters for the square at 10,000 instructions a second, where 5,000 would
  be a visible jump.
- The check compares the PC, the registers and the count at the end of each
  slice. Stores that went wrong show up there once something loads them.

## Buses

- Buses go by pin labels, not ids. `makeChip` names its pins `in1`, `in2`
  and so on, so grouping by id made every made chip's inputs one bus. Labels
  carry the names people give, like the switches' A0 to A3. A bus is named
  for its first pin, `*d0`, since a label can hold a colon.
- A bus needs consecutive numbers with the same text around them, so
  `rs1.0` to `rs1.4` and `rs2.0` to `rs2.4` stay apart, and `funct7.5` and
  `funct7.0` on the decoder don't group.
- The 4-bit CPU gains little: every bit comes from its own flip-flop chip,
  so no wire runs bus to bus and none shows a number. Ports drop from 315 to
  218, mostly the program ROM's selects. The RISC-V core's top level is
  where it pays: 1,292 wires draw as 368, 40 of them buses.
- A pin inside a bus has no port of its own, so wiring a single pin to a bus
  can't choose the bit: a wire into a bus takes its lowest free pin, and a
  wire out of one its first unwired pin, or bit 0 once every pin has a wire.
  Turning Buses off is the way to reach any particular bit.
- `mount` in `@ui-sdk/core/testing` lowercases tag names, so a camelCase
  slot like `wireValue` never binds in test markup. Single-word slot names
  avoid it.
- The core on the board powers on with `powerOn`, which ticks `step` until
  it settles: 1.2 s in Node. Board layouts are built when their page opens
  so the other boards don't pay for it. A tick of the core with `step` costs
  about 6 ms, and a clock edge settles in 5 to 41 ticks.

## Rendering

- Each gate, port and wire is a UI SDK part, about 2,700 on the CPU board.
  Measured with Playwright on a production build, dragging a gate while the
  CPU ran took 216 ms per pointer move.
- The root's render function must not read state that changes every tick, or
  every tick runs the whole board's JSX. The readout has a part of its own
  for that.
- `selects` on the gate, port and wire slots lets a tick reach only the parts
  whose signal changed. That halved the drag cost.
- A `drop-shadow` filter on lit wires cost about 80 ms of paint per frame on
  the CPU board. Without it, dragging takes 19 ms per move at 60 fps.
- UI SDK caches parsed style strings, 500 at a time. A board with thousands of
  unique positions churns through it. It showed in profiles but cost little.
