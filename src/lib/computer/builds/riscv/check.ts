/**
 * Checks the emulator against the gate core while it plays. `takeSlice`
 * copies the emulator's state, memory and devices, lets it run a slice of
 * instructions, and keeps where it ended. A slice checker re-runs the slice
 * on its own gate core, in another worker, and the PC, registers and count
 * must come out the same.
 */
import { handToGates } from "@/lib/builds/riscv/handoff";
import { type CoreState, createGateMachine } from "@/lib/builds/riscv/machine";
import { createDevices } from "@/lib/riscv/devices";
import { createMachine, hex, type Machine } from "@/lib/riscv/emulator";

export interface Slice {
  start: CoreState;
  end: CoreState;
  memory: Uint8Array;
  io: Uint8Array;
}

export interface CheckStats {
  slices: number;
  instructions: number;
  mismatch?: string;
}

function copyState(machine: Machine): CoreState {
  return {
    pc: machine.pc,
    registers: machine.registers.slice(),
    count: machine.count,
  };
}

// Copies the emulator's state, then runs it `size` instructions with
// `advance`, which says how many ran. A slice cut short by a halt is none.
export function takeSlice(
  machine: Machine,
  size: number,
  advance: (count: number) => number,
): Slice | undefined {
  if (machine.halted) return undefined;
  const start = copyState(machine);
  const memory = machine.memory.slice();
  const io = machine.devices?.io.slice() ?? new Uint8Array();
  if (advance(size) < size) return undefined;
  return { start, end: copyState(machine), memory, io };
}

function difference(gates: CoreState, emulator: CoreState) {
  if (gates.count !== emulator.count)
    return `the gates ran ${gates.count} instructions and the emulator ${emulator.count}`;
  if (gates.pc !== emulator.pc)
    return `the gates reached ${hex(gates.pc)} and the emulator ${hex(emulator.pc)}`;
  for (let register = 1; register < 32; register++) {
    const a = gates.registers[register] ?? 0;
    const b = emulator.registers[register] ?? 0;
    if (a !== b)
      return `x${register} is ${hex(a)} on the gates and ${hex(b)} on the emulator`;
  }
  return undefined;
}

export function createSliceChecker() {
  let gates: ReturnType<typeof createGateMachine> | undefined;
  const devices = createDevices();
  let slice: Slice | undefined;
  let left = 0;

  // Puts a slice's start state into the gate core, building a new one when
  // the memory size changes or the last slice left it mid-instruction.
  const load = (next: Slice) => {
    if (
      !gates ||
      gates.memory.length !== next.memory.length ||
      gates.phase() !== "fetch"
    ) {
      gates = createGateMachine(
        new Uint8Array(next.memory.length),
        "cycles",
        devices,
      );
    }
    devices.io.set(next.io.subarray(0, devices.io.length));
    const from = createMachine(next.memory, next.start.pc);
    from.registers.set(next.start.registers);
    from.count = next.start.count;
    handToGates(from, gates);
    slice = next;
    left = next.end.count - next.start.count;
  };

  // Runs the slice for up to `milliseconds` of wall time. Returns undefined
  // while it runs, then what differs, or an empty string when nothing does.
  const work = (milliseconds: number) => {
    if (!gates || !slice) return undefined;
    const end = performance.now() + milliseconds;
    while (left > 0 && performance.now() < end) {
      gates.stepInstruction();
      left--;
    }
    if (left > 0) return undefined;
    const found = difference(gates.snapshot(), slice.end) ?? "";
    slice = undefined;
    return found;
  };

  return { load, work };
}
