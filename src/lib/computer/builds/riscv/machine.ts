/**
 * Runs the gate core against plain memory, like synchronous RAM: with the
 * clock low the core settles and shows an address, write data and byte
 * mask; on the rising edge memory takes the write and puts the addressed word
 * on the core's read lines while the clock is high. With devices, addresses
 * from `ioBase` reach the screen, keys and timer, as on the emulator.
 */
import type { Signals } from "@/lib/computer/circuit/circuit";

import { compileCycles } from "@/lib/computer/circuit/cycles";
import { compile } from "@/lib/computer/circuit/engine";
import { powerOn } from "@/lib/computer/circuit/simulate";
import {
  type Devices,
  ioBase,
  readIoWord,
  writeIoWord,
} from "@/lib/computer/riscv/devices";

import {
  addressLamp,
  clockPin,
  executeState,
  maskLamp,
  memoryState,
  multiplyState,
  pcBit,
  readDataSwitch,
  registerBit,
  riscvCore,
  writeDataLamp,
} from "./core";

let shared: ReturnType<typeof build> | undefined;

function build() {
  const circuit = riscvCore();
  const start = powerOn(circuit, {});
  return { circuit, start };
}

function core() {
  shared ??= build();
  return shared;
}

// Ticks runs every gate delay, like the board; cycles runs each gate once
// per clock cycle and agrees with ticks at every clock edge.
export type Mode = "ticks" | "cycles";

/** What the core holds at a fetch, besides memory. */
export interface CoreState {
  pc: number;
  registers: Int32Array;
  count: number;
}

export function createGateMachine(
  memory: Uint8Array,
  mode: Mode = "cycles",
  devices?: Devices,
) {
  const { circuit, start: signals } = core();
  const engine = mode === "ticks" ? compile(circuit) : compileCycles(circuit);
  const slot = (id: string) => {
    const found = engine.slotOf(id);
    if (found === undefined) throw new Error(`No gate ${id}.`);
    return found;
  };
  const slots = {
    clock: slot(clockPin),
    read: Array.from({ length: 32 }, (_, bit) => slot(readDataSwitch(bit))),
    address: Array.from({ length: 32 }, (_, bit) => slot(addressLamp(bit))),
    write: Array.from({ length: 32 }, (_, bit) => slot(writeDataLamp(bit))),
    mask: Array.from({ length: 4 }, (_, lane) => slot(maskLamp(lane))),
    pc: Array.from({ length: 32 }, (_, bit) => slot(pcBit(bit))),
    registers: Array.from({ length: 32 }, (_, register) =>
      register === 0
        ? []
        : Array.from({ length: 32 }, (_, bit) =>
            slot(registerBit(register, bit)),
          ),
    ),
    execute: slot(executeState),
    memory: slot(memoryState),
    multiply: slot(multiplyState),
  };
  let state = engine.load(signals);
  const switches = new Uint8Array(engine.ids.length);
  let ticks = 0;
  let cycles = 0;
  let count = 0;

  const settle = () => {
    if ("evaluate" in engine) {
      engine.evaluate(state, switches);
      return;
    }
    const result = engine.run(state, switches, 100_000, true);
    if (!result.stable) throw new Error("The core never settled.");
    state = result.state;
    ticks += result.ticks;
  };
  settle();
  const readWord = (list: number[]) =>
    list.reduce((value, at, bit) => value | ((state[at] ?? 0) << bit), 0);
  const word = (address: number) => {
    if (devices && address >>> 0 >= ioBase) {
      return readIoWord(devices, (address >>> 0) - ioBase, count);
    }
    const at = address & ~3;
    if (at < 0 || at + 4 > memory.length) return 0;
    return (
      (memory[at] ?? 0) |
      ((memory[at + 1] ?? 0) << 8) |
      ((memory[at + 2] ?? 0) << 16) |
      ((memory[at + 3] ?? 0) << 24)
    );
  };

  // The gates of each flip-flop that holds a bit of the PC or a register,
  // found from its slave's id.
  const flops = (slave: string) => {
    const path = slave.slice(0, -"sq".length);
    const of = (part: string) => slot(`${path}${part}`);
    return {
      mq: of("mq"),
      mn: of("mn"),
      ss: of("ss"),
      sr: of("sr"),
      sq: of("sq"),
      sn: of("sn"),
    };
  };
  const held = {
    pc: Array.from({ length: 32 }, (_, bit) => flops(pcBit(bit))),
    registers: Array.from({ length: 32 }, (_, register) =>
      register === 0
        ? []
        : Array.from({ length: 32 }, (_, bit) =>
            flops(registerBit(register, bit)),
          ),
    ),
  };
  // Stores a bit in both latches. While the clock is high the slave copies
  // the master, so its set and reset gates follow too; while it's low they
  // both rest high and the master follows D on the next settle anyway.
  const store = (flop: ReturnType<typeof flops>, on: boolean) => {
    const value = on ? 1 : 0;
    const copying = state[flop.ss] === 0 || state[flop.sr] === 0;
    state[flop.mq] = value;
    state[flop.mn] = 1 - value;
    state[flop.sq] = value;
    state[flop.sn] = 1 - value;
    if (copying) {
      state[flop.ss] = 1 - value;
      state[flop.sr] = value;
    }
  };

  const phase = () =>
    state[slots.execute] === 1
      ? "execute"
      : state[slots.memory] === 1
        ? "memory"
        : state[slots.multiply] === 1
          ? "multiply"
          : "fetch";

  const cycle = () => {
    const before = phase();
    switches[slots.clock] = 0;
    settle();
    const address = readWord(slots.address) >>> 0;
    const data = readWord(slots.write);
    const lanes = slots.mask.map((at) => state[at] === 1);
    switches[slots.clock] = 1;
    if ("edge" in engine) engine.edge(state);
    settle();
    const at = address & ~3;
    if (devices && address >= ioBase) {
      writeIoWord(devices, address - ioBase, data, lanes);
    } else {
      lanes.forEach((on, lane) => {
        if (on && at + lane < memory.length)
          memory[at + lane] = (data >>> (lane * 8)) & 0xff;
      });
    }
    const value = word(address);
    slots.read.forEach((bit, index) => {
      switches[bit] = (value >>> index) & 1;
    });
    settle();
    cycles++;
    if (before !== "fetch" && phase() === "fetch") count++;
  };

  // Runs cycles until the next instruction has finished, or returns false at
  // an `ecall`.
  const stepInstruction = () => {
    for (let guard = 0; guard < 40; guard++) {
      const before = phase();
      if (before === "execute" && readWord(slots.read) === 0x73) return false;
      cycle();
      const after = phase();
      if (after === "fetch" && before !== "fetch") return true;
    }
    throw new Error("The core is stuck.");
  };

  const snapshot = (): CoreState => ({
    pc: readWord(slots.pc) | 0,
    registers: Int32Array.from({ length: 32 }, (_, index) =>
      index === 0 ? 0 : readWord(slots.registers[index] ?? []) | 0,
    ),
    count,
  });

  // Puts a CPU's state into the flip-flops. Only at a fetch does nothing
  // else in the core hold state that the next instruction reads.
  const restore = (from: CoreState) => {
    if (phase() !== "fetch") throw new Error("The core isn't at a fetch.");
    held.pc.forEach((flop, bit) => store(flop, ((from.pc >>> bit) & 1) === 1));
    held.registers.forEach((bits, register) =>
      bits.forEach((flop, bit) =>
        store(flop, (((from.registers[register] ?? 0) >>> bit) & 1) === 1),
      ),
    );
    count = from.count;
    if ("invalidate" in engine) engine.invalidate(state);
    settle();
  };

  return {
    cycle,
    snapshot,
    restore,
    memory,
    stepInstruction,
    phase,
    pc: () => readWord(slots.pc) | 0,
    register: (index: number) =>
      index === 0 ? 0 : readWord(slots.registers[index] ?? []) | 0,
    count: () => count,
    stats: () => ({ ticks, cycles }),
    signals: (): Signals => engine.read(state),
  };
}
