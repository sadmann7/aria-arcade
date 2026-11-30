import type { Layout, Signals } from "@/lib/computer/circuit/circuit";

import { powerOn } from "@/lib/computer/circuit/simulate";

import {
  clockPin,
  executeState,
  memoryState,
  multiplyState,
  pcBit,
  readDataSwitch,
  registerBit,
  riscvCore,
} from "./core";

export { clockPin };

// addi x1, x1, 1. The read switches stand in for memory, so every fetch
// reads it and x1 counts up by one an instruction.
export const boardInstruction = 0x00108093;

export function readWord(values: Signals, idOf: (bit: number) => string) {
  let word = 0;
  for (let bit = 0; bit < 32; bit++) if (values[idOf(bit)]) word |= 1 << bit;
  return word >>> 0;
}

export function readPc(signals: Signals) {
  return readWord(signals, pcBit);
}

export function readRegister(signals: Signals, register: number) {
  return readWord(signals, (bit) => registerBit(register, bit));
}

export function readInstruction(switches: Signals) {
  return readWord(switches, readDataSwitch);
}

export function phaseOf(signals: Signals) {
  if (signals[executeState]) return "execute";
  if (signals[memoryState]) return "memory";
  if (signals[multiplyState]) return "multiply";
  return "fetch";
}

export function coreBoard(): Layout {
  const circuit = riscvCore();
  const switches: Signals = {};
  for (let bit = 0; bit < 32; bit++) {
    switches[readDataSwitch(bit)] = Boolean((boardInstruction >>> bit) & 1);
  }
  return { ...circuit, switches, signals: powerOn(circuit, switches) };
}
