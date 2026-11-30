/**
 * The reference machine's instructions compiled a basic block at a time into
 * JavaScript functions, for programs too big for the reference's speed. It
 * keeps the same `Machine` state, so the two can take turns, and leaves
 * anything unusual to `stepMachine`: devices, faults, `ecall`, code outside
 * memory and the last few instructions before a limit. Code changed by
 * anything but the runner itself needs a new runner.
 */
import { ioBase, ioSize, readIoWord, timerOffset } from "@/lib/riscv/devices";
import {
  load,
  type Machine,
  mulhu,
  stepMachine,
  store,
} from "@/lib/riscv/emulator";
import { decode, type Decoded } from "@/lib/riscv/isa";

const longestBlock = 64;

interface Helpers {
  ran: number;
  base: number;
  timer: boolean;
  load: (pc: number, offset: number, at: number, bytes: number) => number;
  store: (
    pc: number,
    offset: number,
    at: number,
    bytes: number,
    value: number,
  ) => void;
  fault: (pc: number, offset: number) => never;
  changed: (next: number, ran: number) => number;
  codeEnd: number;
  mulhu: (a: number, b: number) => number;
}

type Block = (
  x: Int32Array,
  u8: Uint8Array,
  i8: Int8Array,
  u16: Uint16Array,
  i16: Int16Array,
  i32: Int32Array,
  s: Helpers,
) => number;

interface Compiled {
  run: Block;
  length: number;
}

const register = (index: number) => (index === 0 ? "0" : `x[${index}]`);
const write = (rd: number, value: string) =>
  rd === 0 ? `t = ${value};` : `x[${rd}] = ${value};`;

const arithmetic: Record<
  string,
  (a: string, b: string, imm: number) => string
> = {
  addi: (a, _, imm) => `${a} + ${imm}`,
  slti: (a, _, imm) => `${a} < ${imm} ? 1 : 0`,
  sltiu: (a, _, imm) => `${a} >>> 0 < ${imm >>> 0} ? 1 : 0`,
  xori: (a, _, imm) => `${a} ^ ${imm}`,
  ori: (a, _, imm) => `${a} | ${imm}`,
  andi: (a, _, imm) => `${a} & ${imm}`,
  slli: (a, _, imm) => `${a} << ${imm}`,
  srli: (a, _, imm) => `${a} >>> ${imm}`,
  srai: (a, _, imm) => `${a} >> ${imm}`,
  add: (a, b) => `${a} + ${b}`,
  sub: (a, b) => `${a} - ${b}`,
  sll: (a, b) => `${a} << (${b} & 31)`,
  slt: (a, b) => `${a} < ${b} ? 1 : 0`,
  sltu: (a, b) => `${a} >>> 0 < ${b} >>> 0 ? 1 : 0`,
  xor: (a, b) => `${a} ^ ${b}`,
  srl: (a, b) => `${a} >>> (${b} & 31)`,
  sra: (a, b) => `${a} >> (${b} & 31)`,
  or: (a, b) => `${a} | ${b}`,
  and: (a, b) => `${a} & ${b}`,
  mul: (a, b) => `Math.imul(${a}, ${b})`,
  mulh: (a, b) =>
    `s.mulhu(${a} >>> 0, ${b} >>> 0) - (${a} < 0 ? ${b} : 0) - (${b} < 0 ? ${a} : 0)`,
  mulhsu: (a, b) => `s.mulhu(${a} >>> 0, ${b} >>> 0) - (${a} < 0 ? ${b} : 0)`,
  mulhu: (a, b) => `s.mulhu(${a} >>> 0, ${b} >>> 0)`,
};

const branches: Record<string, (a: string, b: string) => string> = {
  beq: (a, b) => `${a} === ${b}`,
  bne: (a, b) => `${a} !== ${b}`,
  blt: (a, b) => `${a} < ${b}`,
  bge: (a, b) => `${a} >= ${b}`,
  bltu: (a, b) => `${a} >>> 0 < ${b} >>> 0`,
  bgeu: (a, b) => `${a} >>> 0 >= ${b} >>> 0`,
};

const loads: Record<string, [bytes: number, fast: string, slow: string]> = {
  lb: [1, "i8[a]", "(s.load(P, K, a, 1) << 24) >> 24"],
  lbu: [1, "u8[a]", "s.load(P, K, a, 1)"],
  lh: [2, "i16[a >>> 1]", "(s.load(P, K, a, 2) << 16) >> 16"],
  lhu: [2, "u16[a >>> 1]", "s.load(P, K, a, 2)"],
  lw: [
    4,
    "i32[a >>> 2]",
    `a === ${(ioBase + timerOffset) >>> 0} && s.timer ? (s.base + K) | 0 : a === ${(ioBase + timerOffset + 4) >>> 0} && s.timer ? ((s.base + K) / 4294967296) | 0 : s.load(P, K, a, 4) | 0`,
  ],
};

const stores: Record<string, [bytes: number, fast: string]> = {
  sb: [1, "u8[a]"],
  sh: [2, "u16[a >>> 1]"],
  sw: [4, "i32[a >>> 2]"],
};

const ends = new Set(["jal", "jalr", ...Object.keys(branches)]);

// The JavaScript for one instruction at `pc`, `offset` instructions into its
// block, or undefined for one only the reference runs.
function emit({ op, rd, rs1, rs2, imm }: Decoded, pc: number, offset: number) {
  const a = register(rs1);
  const b = register(rs2);
  const next = (pc + 4) | 0;
  const leave = (target: string) => `s.ran = ${offset + 1}; return ${target};`;
  const fault = `s.fault(${pc}, ${offset});`;
  const math = arithmetic[op.name];
  if (math) return write(rd, math(a, b, imm));
  const branch = branches[op.name];
  if (branch) {
    const target = (pc + imm) | 0;
    const taken = target & 3 ? fault : leave(String(target));
    return `if (${branch(a, b)}) { ${taken} } ${leave(String(next))}`;
  }
  const loaded = loads[op.name];
  if (loaded) {
    const [bytes, fast, slow] = loaded;
    const aligned = bytes === 1 ? "" : ` && (a & ${bytes - 1}) === 0`;
    const fallback = slow
      .replaceAll("P", String(pc))
      .replaceAll("K", String(offset));
    return `a = (${a} + ${imm}) >>> 0; ${write(rd, `a < L${aligned} ? ${fast} : ${fallback}`)}`;
  }
  const stored = stores[op.name];
  if (stored) {
    const [bytes, fast] = stored;
    const aligned = bytes === 1 ? "" : ` && (a & ${bytes - 1}) === 0`;
    return `a = (${a} + ${imm}) >>> 0; if (a < L${aligned}) { ${fast} = ${b}; if (a < s.codeEnd) return s.changed(${next}, ${offset + 1}); } else s.store(${pc}, ${offset}, a, ${bytes}, ${b});`;
  }
  switch (op.name) {
    case "lui":
      return write(rd, String(imm));
    case "auipc":
      return write(rd, String((pc + imm) | 0));
    case "jal": {
      const target = (pc + imm) | 0;
      if (target & 3) return fault;
      return `${write(rd, String(next))} ${leave(String(target))}`;
    }
    case "jalr":
      return `a = (${a} + ${imm}) & ~1; if (a & 2) ${fault} ${write(rd, String(next))} ${leave("a")}`;
    case "fence":
      return "";
  }
  return undefined;
}

/**
 * Returns a function that runs `machine` for up to `limit` instructions and
 * says how many ran, stopping early when it halts.
 */
export function createFastRunner(machine: Machine) {
  const { memory } = machine;
  const { buffer, byteOffset, length } = memory;
  if (byteOffset % 4 !== 0 || length % 4 !== 0) {
    throw new Error("Memory must start and end on a word boundary.");
  }
  const words = new Int32Array(buffer, byteOffset, length / 4);
  const i8 = new Int8Array(buffer, byteOffset, length);
  const u16 = new Uint16Array(buffer, byteOffset, length / 2);
  const i16 = new Int16Array(buffer, byteOffset, length / 2);
  // Filled densely and grown as code runs further up, since V8 turns a
  // sparse array into a slow dictionary.
  let blocks: (Compiled | null | undefined)[] = [];
  let base = 0;

  const place = (pc: number, offset: number) => {
    machine.pc = pc;
    machine.count = base + offset;
  };
  const helpers: Helpers = {
    ran: 0,
    base: 0,
    timer: machine.devices !== undefined,
    load: (pc, offset, at, bytes) => {
      const { devices } = machine;
      const io = at - ioBase;
      if (devices && io >= 0 && io + bytes <= ioSize && !(at & (bytes - 1))) {
        const word = readIoWord(devices, io, base + offset);
        if (bytes === 4) return word;
        return (word >>> (8 * (at & 3))) & (bytes === 1 ? 0xff : 0xffff);
      }
      place(pc, offset);
      return load(machine, at, bytes);
    },
    store: (pc, offset, at, bytes, value) => {
      place(pc, offset);
      store(machine, at, bytes, value);
    },
    fault: (pc, offset) => {
      place(pc, offset);
      stepMachine(machine);
      throw new Error(`The instruction at ${pc} should have faulted.`);
    },
    // A store into compiled code throws every block away.
    changed: (next, ran) => {
      blocks = [];
      helpers.codeEnd = 0;
      helpers.ran = ran;
      return next;
    },
    codeEnd: 0,
    mulhu,
  };

  // The block that starts at `pc`, or null when its first instruction is
  // one only the reference runs.
  const compile = (pc: number): Compiled | null => {
    const lines: string[] = [];
    let address = pc;
    let ended = false;
    while (lines.length < longestBlock && address >>> 0 < length) {
      const decoded = decode(words[address >>> 2] ?? 0);
      const line = decoded && emit(decoded, address, lines.length);
      if (decoded === undefined || line === undefined) break;
      lines.push(line);
      address = (address + 4) | 0;
      if (ends.has(decoded.op.name)) {
        ended = true;
        break;
      }
    }
    if (lines.length === 0) return null;
    const count = lines.length;
    if (!ended) lines.push(`s.ran = ${count}; return ${address};`);
    helpers.codeEnd = Math.max(helpers.codeEnd, address >>> 0);
    const body = `"use strict"; const L = ${length}; let a = 0, t = 0;\n${lines.join("\n")}`;
    // oxlint-disable-next-line typescript/no-implied-eval
    const run = new Function("x", "u8", "i8", "u16", "i16", "i32", "s", body);
    return { run: run as Block, length: count };
  };

  // Runs one instruction on the reference, forgetting compiled code that it
  // stores over, as a compiled store would.
  const stepOne = () => {
    const pc = machine.pc;
    const decoded =
      pc >>> 0 < length && (pc & 3) === 0
        ? decode(words[pc >>> 2] ?? 0)
        : undefined;
    const target =
      decoded && stores[decoded.op.name]
        ? ((machine.registers[decoded.rs1] ?? 0) + decoded.imm) >>> 0
        : -1;
    const stepped = stepMachine(machine);
    if (target >= 0 && target < helpers.codeEnd) helpers.changed(0, 0);
    return stepped;
  };

  return (limit: number) => {
    const x = machine.registers;
    let ran = 0;
    while (ran < limit && !machine.halted) {
      const pc = machine.pc;
      const index = pc >>> 2;
      if (index >= blocks.length && pc >>> 0 < length) {
        const grown = Math.max(index + 1, blocks.length * 2, 1024);
        blocks = blocks.concat(
          Array.from<undefined>({ length: grown - blocks.length }),
        );
      }
      let block = pc >>> 0 < length && (pc & 3) === 0 ? blocks[index] : null;
      if (block === undefined) {
        block = compile(pc);
        blocks[index] = block;
      }
      if (block === null || block.length > limit - ran) {
        if (!stepOne()) break;
        ran++;
        continue;
      }
      base = machine.count;
      helpers.base = base;
      const next = block.run(x, memory, i8, u16, i16, words, helpers);
      x[0] = 0;
      machine.pc = next | 0;
      machine.count = base + helpers.ran;
      ran += helpers.ran;
    }
    return ran;
  };
}
