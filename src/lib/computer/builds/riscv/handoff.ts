/**
 * Moves a running program between the emulator and the gate core at an
 * instruction boundary: the PC, the registers, the count of instructions
 * retired, and memory when the two don't already share it. Devices go with
 * the program only if both were made with the same ones.
 */
import type { createGateMachine } from "@/lib/builds/riscv/machine";
import type { Machine } from "@/lib/riscv/emulator";

type GateMachine = ReturnType<typeof createGateMachine>;

function copyMemory(from: Uint8Array, to: Uint8Array) {
  if (from === to) return;
  if (from.length !== to.length) {
    throw new Error("The two CPUs' memories are different sizes.");
  }
  to.set(from);
}

export function handToGates(machine: Machine, gates: GateMachine) {
  if (machine.halted) throw new Error("The program has halted.");
  copyMemory(machine.memory, gates.memory);
  gates.restore({
    pc: machine.pc,
    registers: machine.registers,
    count: machine.count,
  });
}

// The emulator's fast runner keeps compiled code, so after the gates have
// run, make a new one.
export function handToEmulator(gates: GateMachine, machine: Machine) {
  if (gates.phase() !== "fetch") throw new Error("The core isn't at a fetch.");
  copyMemory(gates.memory, machine.memory);
  const { pc, registers, count } = gates.snapshot();
  machine.pc = pc;
  machine.registers.set(registers);
  machine.count = count;
  machine.halted = false;
}
