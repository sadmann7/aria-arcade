/**
 * A small two-pass RV32I assembler: labels, `.word`, `.org`, comments after
 * `#`, ABI register names, and the pseudo-instructions programs lean on
 * (`li`, `la`, `mv`, `j`, `call`, `ret`, `nop`, `not`, `neg`, `beqz`, `bnez`,
 * `bgt`, `ble`). Labels resolve to byte addresses from 0.
 */
import { byName, encode, type Fields } from "@/lib/riscv/isa";

const abi = [
  "zero",
  "ra",
  "sp",
  "gp",
  "tp",
  "t0",
  "t1",
  "t2",
  "s0",
  "s1",
  "a0",
  "a1",
  "a2",
  "a3",
  "a4",
  "a5",
  "a6",
  "a7",
  "s2",
  "s3",
  "s4",
  "s5",
  "s6",
  "s7",
  "s8",
  "s9",
  "s10",
  "s11",
  "t3",
  "t4",
  "t5",
  "t6",
];

function register(name: string, line: number) {
  const lower = name.toLowerCase();
  if (lower === "fp") return 8;
  const abiIndex = abi.indexOf(lower);
  if (abiIndex !== -1) return abiIndex;
  const match = /^x(\d+)$/.exec(lower);
  const index = match ? Number(match[1]) : Number.NaN;
  if (index >= 0 && index < 32) return index;
  throw new Error(`Line ${line}: no register ${name}.`);
}

interface Statement {
  line: number;
  name: string;
  args: string[];
  address: number;
}

// `li` needs one instruction when the value fits in 12 bits, two otherwise.
function fitsTwelveBits(value: number) {
  return value >= -2048 && value < 2048;
}

function sizeOf(
  name: string,
  args: string[],
  number: (text: string) => number,
) {
  if (name === "la" || name === "call") return name === "la" ? 8 : 4;
  if (name === "li") return fitsTwelveBits(number(args[1] ?? "0")) ? 4 : 8;
  return 4;
}

// Splits a value into the parts `lui` and `addi` rebuild it from.
function upperLower(value: number) {
  const lower = ((value & 0xfff) << 20) >> 20;
  const upper = (value - lower) | 0;
  return { upper, lower };
}

function literal(text: string, line: number) {
  const value = Number(text.replace(/_/g, ""));
  if (!Number.isFinite(value))
    throw new Error(`Line ${line}: not a number ${text}.`);
  return value | 0;
}

export function assemble(source: string, size = 0) {
  const labels = new Map<string, number>();
  const statements: Statement[] = [];

  let address = 0;
  source.split("\n").forEach((raw, index) => {
    const line = index + 1;
    let text = raw.replace(/#.*$/, "").trim();
    for (;;) {
      const label = /^([A-Za-z_.][\w.]*):\s*/.exec(text);
      if (!label) break;
      labels.set(label[1] ?? "", address);
      text = text.slice(label[0].length);
    }
    if (!text) return;
    const [name = "", ...rest] = text.split(/\s+/);
    const args = rest
      .join(" ")
      .split(",")
      .map((arg) => arg.trim())
      .filter(Boolean);
    if (name === ".org") {
      address = literal(args[0] ?? "0", line);
      return;
    }
    statements.push({ line, name: name.toLowerCase(), args, address });
    address +=
      name === ".word"
        ? 4
        : sizeOf(name.toLowerCase(), args, (arg) => literal(arg, line));
  });

  const memory = new Uint8Array(Math.max(size, address));
  const view = new DataView(memory.buffer);
  for (const statement of statements) {
    const words = translate(statement, labels, literal);
    words.forEach((word, offset) => {
      view.setUint32(statement.address + offset * 4, word >>> 0, true);
    });
  }
  return { memory, labels, end: address };
}

function translate(
  { line, name, args, address }: Statement,
  labels: Map<string, number>,
  literal: (text: string, line: number) => number,
): number[] {
  const reg = (index: number) => register(args[index] ?? "", line);
  const value = (text: string) =>
    labels.has(text) ? (labels.get(text) ?? 0) : literal(text, line);
  const target = (text: string) => value(text) - address;
  const op = (opName: string, fields: Partial<Fields>) => {
    const found = byName.get(opName);
    if (!found) throw new Error(`Line ${line}: no instruction ${opName}.`);
    return encode(found, { rd: 0, rs1: 0, rs2: 0, imm: 0, ...fields });
  };

  switch (name) {
    case ".word":
      return [value(args[0] ?? "0")];
    case "nop":
      return [op("addi", {})];
    case "mv":
      return [op("addi", { rd: reg(0), rs1: reg(1) })];
    case "not":
      return [op("xori", { rd: reg(0), rs1: reg(1), imm: -1 })];
    case "neg":
      return [op("sub", { rd: reg(0), rs2: reg(1) })];
    case "j":
      return [op("jal", { imm: target(args[0] ?? "") })];
    case "call":
      return [op("jal", { rd: 1, imm: target(args[0] ?? "") })];
    case "ret":
      return [op("jalr", { rs1: 1 })];
    case "jr":
      return [op("jalr", { rs1: reg(0) })];
    case "beqz":
      return [op("beq", { rs1: reg(0), imm: target(args[1] ?? "") })];
    case "bnez":
      return [op("bne", { rs1: reg(0), imm: target(args[1] ?? "") })];
    case "bgt":
      return [
        op("blt", { rs1: reg(1), rs2: reg(0), imm: target(args[2] ?? "") }),
      ];
    case "ble":
      return [
        op("bge", { rs1: reg(1), rs2: reg(0), imm: target(args[2] ?? "") }),
      ];
    case "li":
    case "la": {
      const rd = reg(0);
      const number = value(args[1] ?? "0");
      if (name === "li" && fitsTwelveBits(number)) {
        return [op("addi", { rd, imm: number })];
      }
      const { upper, lower } = upperLower(number);
      return [
        op("lui", { rd, imm: upper }),
        op("addi", { rd, rs1: rd, imm: lower }),
      ];
    }
  }

  const found = byName.get(name);
  if (!found) throw new Error(`Line ${line}: no instruction ${name}.`);
  switch (found.format) {
    case "R":
      return [op(name, { rd: reg(0), rs1: reg(1), rs2: reg(2) })];
    case "I": {
      if (name === "ecall" || name === "fence") return [op(name, {})];
      const memory = /^(-?\w+)\((\w+)\)$/.exec(args[1] ?? "");
      if (memory) {
        return [
          op(name, {
            rd: reg(0),
            rs1: register(memory[2] ?? "", line),
            imm: value(memory[1] ?? "0"),
          }),
        ];
      }
      if (name === "jalr" && args.length === 1)
        return [op(name, { rd: 1, rs1: reg(0) })];
      return [
        op(name, { rd: reg(0), rs1: reg(1), imm: value(args[2] ?? "0") }),
      ];
    }
    case "S": {
      const memory = /^(-?\w+)\((\w+)\)$/.exec(args[1] ?? "");
      if (!memory)
        throw new Error(`Line ${line}: ${name} needs offset(register).`);
      return [
        op(name, {
          rs2: reg(0),
          rs1: register(memory[2] ?? "", line),
          imm: value(memory[1] ?? "0"),
        }),
      ];
    }
    case "B":
      return [
        op(name, { rs1: reg(0), rs2: reg(1), imm: target(args[2] ?? "") }),
      ];
    case "U":
      return [op(name, { rd: reg(0), imm: value(args[1] ?? "0") << 12 })];
    case "J":
      return args.length === 1
        ? [op(name, { rd: 1, imm: target(args[0] ?? "") })]
        : [op(name, { rd: reg(0), imm: target(args[1] ?? "") })];
  }
}
