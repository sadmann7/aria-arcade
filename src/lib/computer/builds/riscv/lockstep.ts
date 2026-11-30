import {
  createDevices,
  type Devices,
  pushKey,
} from "@/lib/computer/riscv/devices";
import { createMachine, hex, stepMachine } from "@/lib/computer/riscv/emulator";

import { createGateMachine } from "./machine";

export interface KeyEvent {
  at: number;
  key: number;
  pressed: boolean;
}

interface LockstepOptions {
  limit?: number;
  devices?: boolean;
  keys?: KeyEvent[];
  onFrame?: (
    cpu: "gates" | "reference",
    count: number,
    devices: Devices,
  ) => void;
}

// Runs the gate core and the emulator side by side from the same memory,
// throwing at the first instruction after which the PC or a register differs.
// Keys reach both before the instruction numbered `at`.
export function lockstep(
  memory: Uint8Array,
  { limit = 20_000, devices = false, keys = [], onFrame }: LockstepOptions = {},
) {
  let count = 0;
  const withFrames = (cpu: "gates" | "reference") => {
    const created: Devices = createDevices(() =>
      onFrame?.(cpu, count, created),
    );
    return created;
  };
  const gateDevices = devices ? withFrames("gates") : undefined;
  const referenceDevices = devices ? withFrames("reference") : undefined;
  const gateMemory = memory.slice();
  const gate = createGateMachine(gateMemory, "cycles", gateDevices);
  const reference = createMachine(memory.slice(), 0, referenceDevices);
  for (;;) {
    for (const event of keys) {
      if (event.at !== count) continue;
      for (const target of [gateDevices, referenceDevices]) {
        if (target) pushKey(target, event.key, event.pressed);
      }
    }
    const gateRan = gate.stepInstruction();
    const referenceRan = stepMachine(reference);
    if (gateRan !== referenceRan) {
      throw new Error(
        `After ${count} instructions the gates ${gateRan ? "ran on" : "halted"} and the reference ${referenceRan ? "ran on" : "halted"}.`,
      );
    }
    if (!referenceRan) break;
    count++;
    if (count > limit) {
      throw new Error(`No ecall after ${limit} instructions.`);
    }
    if (gate.pc() !== reference.pc) {
      throw new Error(
        `PC after instruction ${count}: gates ${hex(gate.pc())}, reference ${hex(reference.pc)}.`,
      );
    }
    for (let register = 1; register < 32; register++) {
      if (gate.register(register) !== reference.registers[register]) {
        throw new Error(
          `x${register} after instruction ${count} at ${hex(reference.pc)}: gates ${hex(gate.register(register))}, reference ${hex(reference.registers[register] ?? 0)}.`,
        );
      }
    }
  }
  return { count, gate, gateMemory, gateDevices, reference, referenceDevices };
}
