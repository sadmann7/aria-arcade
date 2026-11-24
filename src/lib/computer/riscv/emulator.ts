/**
 * A reference RV32I machine with Zmmul's multiplies in plain TypeScript, the
 * one the gate core is checked against instruction by instruction. Memory
 * is little-endian bytes; accesses must be aligned, and `ecall` halts. With
 * devices, addresses from `ioBase` reach the screen, keys and timer instead
 * of memory.
 */
import {
  type Devices,
  ioBase,
  ioSize,
  readIoWord,
  writeIoWord,
} from "@/lib/riscv/devices";
import { decode } from "@/lib/riscv/isa";

export interface Machine {
  pc: number;
  registers: Int32Array;
  memory: Uint8Array;
  devices: Devices | undefined;
  count: number;
  halted: boolean;
}

export function createMachine(
  memory: Uint8Array,
  pc = 0,
  devices?: Devices,
): Machine {
  return {
    pc,
    registers: new Int32Array(32),
    memory,
    devices,
    count: 0,
    halted: false,
  };
}

function device(machine: Machine, at: number, size: number) {
  if (!machine.devices || at < ioBase) return undefined;
  if (at - ioBase + size > ioSize) {
    throw new Error(`Access outside the devices at ${hex(at)}.`);
  }
  return machine.devices;
}

function check(machine: Machine, address: number, size: number) {
  if (address % size !== 0) {
    throw new Error(`Misaligned ${size}-byte access at ${hex(address)}.`);
  }
  if (address < 0 || address + size > machine.memory.length) {
    throw new Error(`Access outside memory at ${hex(address)}.`);
  }
}

export function load(machine: Machine, address: number, size: number) {
  const at = address >>> 0;
  if (at % size !== 0) check(machine, at, size);
  const devices = device(machine, at, size);
  if (devices) {
    const word = readIoWord(devices, at - ioBase, machine.count);
    const shift = 8 * (at & 3);
    return size === 4 ? word : (word >>> shift) & (2 ** (8 * size) - 1);
  }
  check(machine, at, size);
  let value = 0;
  for (let byte = size - 1; byte >= 0; byte--) {
    value = (value << 8) | (machine.memory[at + byte] ?? 0);
  }
  return value >>> 0;
}

export function store(
  machine: Machine,
  address: number,
  size: number,
  value: number,
) {
  const at = address >>> 0;
  if (at % size !== 0) check(machine, at, size);
  const devices = device(machine, at, size);
  if (devices) {
    const lanes = [0, 1, 2, 3].map(
      (lane) => lane >= (at & 3) && lane < (at & 3) + size,
    );
    writeIoWord(devices, at - ioBase, value << (8 * (at & 3)), lanes);
    return;
  }
  check(machine, at, size);
  for (let byte = 0; byte < size; byte++) {
    machine.memory[at + byte] = (value >>> (8 * byte)) & 0xff;
  }
}

// The high word of the 64-bit product of two unsigned words, from 16-bit
// halves so every partial product stays exact in a double.
export function mulhu(a: number, b: number) {
  const al = a & 0xffff;
  const ah = a >>> 16;
  const bl = b & 0xffff;
  const bh = b >>> 16;
  const low = al * bl;
  const across = ah * bl;
  const down = al * bh;
  const middle = (low >>> 16) + (across & 0xffff) + (down & 0xffff);
  return (ah * bh + (across >>> 16) + (down >>> 16) + (middle >>> 16)) >>> 0;
}

export function hex(value: number) {
  return `0x${(value >>> 0).toString(16).padStart(8, "0")}`;
}

// Runs one instruction. Returns false once the machine has halted.
export function stepMachine(machine: Machine) {
  if (machine.halted) return false;
  const { registers: x } = machine;
  const word = load(machine, machine.pc, 4);
  const instruction = decode(word);
  if (!instruction) {
    throw new Error(`No instruction ${hex(word)} at ${hex(machine.pc)}.`);
  }
  const { op, rd, rs1, rs2, imm } = instruction;
  const a = x[rs1] ?? 0;
  const b = x[rs2] ?? 0;
  const ua = a >>> 0;
  const ub = b >>> 0;
  let next = (machine.pc + 4) | 0;
  let result: number | undefined;

  switch (op.name) {
    case "lui":
      result = imm;
      break;
    case "auipc":
      result = (machine.pc + imm) | 0;
      break;
    case "jal":
      result = next;
      next = (machine.pc + imm) | 0;
      break;
    case "jalr":
      result = next;
      next = ((a + imm) & ~1) | 0;
      break;
    case "beq":
    case "bne":
    case "blt":
    case "bge":
    case "bltu":
    case "bgeu": {
      const taken = {
        beq: a === b,
        bne: a !== b,
        blt: a < b,
        bge: a >= b,
        bltu: ua < ub,
        bgeu: ua >= ub,
      }[op.name];
      if (taken) next = (machine.pc + imm) | 0;
      break;
    }
    case "lb":
      result = (load(machine, a + imm, 1) << 24) >> 24;
      break;
    case "lh":
      result = (load(machine, a + imm, 2) << 16) >> 16;
      break;
    case "lw":
      result = load(machine, a + imm, 4) | 0;
      break;
    case "lbu":
      result = load(machine, a + imm, 1);
      break;
    case "lhu":
      result = load(machine, a + imm, 2);
      break;
    case "sb":
      store(machine, a + imm, 1, b);
      break;
    case "sh":
      store(machine, a + imm, 2, b);
      break;
    case "sw":
      store(machine, a + imm, 4, b);
      break;
    case "addi":
      result = (a + imm) | 0;
      break;
    case "slti":
      result = a < imm ? 1 : 0;
      break;
    case "sltiu":
      result = ua < imm >>> 0 ? 1 : 0;
      break;
    case "xori":
      result = a ^ imm;
      break;
    case "ori":
      result = a | imm;
      break;
    case "andi":
      result = a & imm;
      break;
    case "slli":
      result = a << imm;
      break;
    case "srli":
      result = (ua >>> imm) | 0;
      break;
    case "srai":
      result = a >> imm;
      break;
    case "add":
      result = (a + b) | 0;
      break;
    case "sub":
      result = (a - b) | 0;
      break;
    case "sll":
      result = a << (b & 31);
      break;
    case "slt":
      result = a < b ? 1 : 0;
      break;
    case "sltu":
      result = ua < ub ? 1 : 0;
      break;
    case "xor":
      result = a ^ b;
      break;
    case "srl":
      result = (ua >>> (b & 31)) | 0;
      break;
    case "sra":
      result = a >> (b & 31);
      break;
    case "or":
      result = a | b;
      break;
    case "and":
      result = a & b;
      break;
    case "mul":
      result = Math.imul(a, b);
      break;
    case "mulh":
      result = (mulhu(ua, ub) - (a < 0 ? b : 0) - (b < 0 ? a : 0)) | 0;
      break;
    case "mulhsu":
      result = (mulhu(ua, ub) - (a < 0 ? b : 0)) | 0;
      break;
    case "mulhu":
      result = mulhu(ua, ub) | 0;
      break;
    case "fence":
      break;
    case "ecall":
      machine.halted = true;
      return false;
  }

  if (next % 4 !== 0) {
    throw new Error(`Misaligned jump to ${hex(next)} at ${hex(machine.pc)}.`);
  }
  if (result !== undefined && rd !== 0) x[rd] = result;
  machine.pc = next;
  machine.count++;
  return true;
}

export function run(machine: Machine, limit = 1_000_000) {
  let count = 0;
  while (count < limit && stepMachine(machine)) count++;
  return count;
}
