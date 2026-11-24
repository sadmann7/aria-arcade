import { createGateMachine } from "@/lib/builds/riscv/machine";
import { createMachine, hex, stepMachine } from "@/lib/riscv/emulator";

// Runs the gate core and the emulator side by side from the same memory,
// throwing at the first instruction after which the PC or a register differs.
export function lockstep(memory: Uint8Array, limit = 20_000) {
  const gateMemory = memory.slice();
  const gate = createGateMachine(gateMemory);
  const reference = createMachine(memory.slice());
  let count = 0;
  for (;;) {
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
  return { count, gate, gateMemory, reference };
}
