/**
 * The RV32I base instruction set and Zmmul's multiplies: how each
 * instruction is laid out in a 32-bit word, shared by the assembler, the
 * emulator and the gate core's tests.
 */

export type Format = "R" | "I" | "S" | "B" | "U" | "J";

export interface Opcode {
  name: string;
  format: Format;
  opcode: number;
  funct3?: number;
  funct7?: number;
}

export const opcodes: Opcode[] = [
  { name: "lui", format: "U", opcode: 0b0110111 },
  { name: "auipc", format: "U", opcode: 0b0010111 },
  { name: "jal", format: "J", opcode: 0b1101111 },
  { name: "jalr", format: "I", opcode: 0b1100111, funct3: 0 },
  { name: "beq", format: "B", opcode: 0b1100011, funct3: 0 },
  { name: "bne", format: "B", opcode: 0b1100011, funct3: 1 },
  { name: "blt", format: "B", opcode: 0b1100011, funct3: 4 },
  { name: "bge", format: "B", opcode: 0b1100011, funct3: 5 },
  { name: "bltu", format: "B", opcode: 0b1100011, funct3: 6 },
  { name: "bgeu", format: "B", opcode: 0b1100011, funct3: 7 },
  { name: "lb", format: "I", opcode: 0b0000011, funct3: 0 },
  { name: "lh", format: "I", opcode: 0b0000011, funct3: 1 },
  { name: "lw", format: "I", opcode: 0b0000011, funct3: 2 },
  { name: "lbu", format: "I", opcode: 0b0000011, funct3: 4 },
  { name: "lhu", format: "I", opcode: 0b0000011, funct3: 5 },
  { name: "sb", format: "S", opcode: 0b0100011, funct3: 0 },
  { name: "sh", format: "S", opcode: 0b0100011, funct3: 1 },
  { name: "sw", format: "S", opcode: 0b0100011, funct3: 2 },
  { name: "addi", format: "I", opcode: 0b0010011, funct3: 0 },
  { name: "slti", format: "I", opcode: 0b0010011, funct3: 2 },
  { name: "sltiu", format: "I", opcode: 0b0010011, funct3: 3 },
  { name: "xori", format: "I", opcode: 0b0010011, funct3: 4 },
  { name: "ori", format: "I", opcode: 0b0010011, funct3: 6 },
  { name: "andi", format: "I", opcode: 0b0010011, funct3: 7 },
  { name: "slli", format: "I", opcode: 0b0010011, funct3: 1, funct7: 0 },
  { name: "srli", format: "I", opcode: 0b0010011, funct3: 5, funct7: 0 },
  {
    name: "srai",
    format: "I",
    opcode: 0b0010011,
    funct3: 5,
    funct7: 0b0100000,
  },
  { name: "add", format: "R", opcode: 0b0110011, funct3: 0, funct7: 0 },
  { name: "sub", format: "R", opcode: 0b0110011, funct3: 0, funct7: 0b0100000 },
  { name: "sll", format: "R", opcode: 0b0110011, funct3: 1, funct7: 0 },
  { name: "slt", format: "R", opcode: 0b0110011, funct3: 2, funct7: 0 },
  { name: "sltu", format: "R", opcode: 0b0110011, funct3: 3, funct7: 0 },
  { name: "xor", format: "R", opcode: 0b0110011, funct3: 4, funct7: 0 },
  { name: "srl", format: "R", opcode: 0b0110011, funct3: 5, funct7: 0 },
  { name: "sra", format: "R", opcode: 0b0110011, funct3: 5, funct7: 0b0100000 },
  { name: "or", format: "R", opcode: 0b0110011, funct3: 6, funct7: 0 },
  { name: "and", format: "R", opcode: 0b0110011, funct3: 7, funct7: 0 },
  { name: "mul", format: "R", opcode: 0b0110011, funct3: 0, funct7: 1 },
  { name: "mulh", format: "R", opcode: 0b0110011, funct3: 1, funct7: 1 },
  { name: "mulhsu", format: "R", opcode: 0b0110011, funct3: 2, funct7: 1 },
  { name: "mulhu", format: "R", opcode: 0b0110011, funct3: 3, funct7: 1 },
  { name: "fence", format: "I", opcode: 0b0001111, funct3: 0 },
  { name: "ecall", format: "I", opcode: 0b1110011, funct3: 0 },
];

export const byName = new Map(opcodes.map((op) => [op.name, op]));

export interface Fields {
  rd: number;
  rs1: number;
  rs2: number;
  imm: number;
}

function bits(value: number, high: number, low: number) {
  return (value >>> low) & ((1 << (high - low + 1)) - 1);
}

function signed(value: number, width: number) {
  const shift = 32 - width;
  return (value << shift) >> shift;
}

export function encode(op: Opcode, { rd, rs1, rs2, imm }: Fields) {
  const base = op.opcode | ((op.funct3 ?? 0) << 12);
  let word: number;
  switch (op.format) {
    case "R":
      word =
        base | (rd << 7) | (rs1 << 15) | (rs2 << 20) | ((op.funct7 ?? 0) << 25);
      break;
    case "I": {
      const shift = op.funct7 !== undefined;
      const value = shift ? (imm & 31) | ((op.funct7 ?? 0) << 5) : imm & 0xfff;
      word = base | (rd << 7) | (rs1 << 15) | (value << 20);
      break;
    }
    case "S":
      word =
        base |
        (bits(imm, 4, 0) << 7) |
        (rs1 << 15) |
        (rs2 << 20) |
        (bits(imm, 11, 5) << 25);
      break;
    case "B":
      word =
        base |
        (bits(imm, 11, 11) << 7) |
        (bits(imm, 4, 1) << 8) |
        (rs1 << 15) |
        (rs2 << 20) |
        (bits(imm, 10, 5) << 25) |
        (bits(imm, 12, 12) << 31);
      break;
    case "U":
      word = op.opcode | (rd << 7) | (imm & 0xfffff000);
      break;
    case "J":
      word =
        op.opcode |
        (rd << 7) |
        (bits(imm, 19, 12) << 12) |
        (bits(imm, 11, 11) << 20) |
        (bits(imm, 10, 1) << 21) |
        (bits(imm, 20, 20) << 31);
      break;
  }
  return word >>> 0;
}

export interface Decoded extends Fields {
  op: Opcode;
}

export function decode(word: number): Decoded | undefined {
  const opcode = bits(word, 6, 0);
  const funct3 = bits(word, 14, 12);
  const funct7 = bits(word, 31, 25);
  const op = opcodes.find(
    (item) =>
      item.opcode === opcode &&
      (item.funct3 === undefined || item.funct3 === funct3) &&
      (item.funct7 === undefined ||
        item.funct7 === funct7 ||
        (item.format === "I" && item.funct3 !== 1 && item.funct3 !== 5)),
  );
  if (!op) return undefined;
  const rd = bits(word, 11, 7);
  const rs1 = bits(word, 19, 15);
  const rs2 = bits(word, 24, 20);
  let imm = 0;
  switch (op.format) {
    case "I":
      imm = op.funct7 !== undefined ? rs2 : signed(bits(word, 31, 20), 12);
      break;
    case "S":
      imm = signed((bits(word, 31, 25) << 5) | bits(word, 11, 7), 12);
      break;
    case "B":
      imm = signed(
        (bits(word, 31, 31) << 12) |
          (bits(word, 7, 7) << 11) |
          (bits(word, 30, 25) << 5) |
          (bits(word, 11, 8) << 1),
        13,
      );
      break;
    case "U":
      imm = (word & 0xfffff000) | 0;
      break;
    case "J":
      imm = signed(
        (bits(word, 31, 31) << 20) |
          (bits(word, 19, 12) << 12) |
          (bits(word, 20, 20) << 11) |
          (bits(word, 30, 21) << 1),
        21,
      );
      break;
  }
  return { op, rd, rs1, rs2, imm };
}

export function disassemble(word: number) {
  const decoded = decode(word);
  if (!decoded) return undefined;
  const { op, rd, rs1, rs2, imm } = decoded;
  switch (op.format) {
    case "R":
      return `${op.name} x${rd}, x${rs1}, x${rs2}`;
    case "I":
      return op.opcode === 0b0000011 || op.name === "jalr"
        ? `${op.name} x${rd}, ${imm}(x${rs1})`
        : `${op.name} x${rd}, x${rs1}, ${imm}`;
    case "S":
      return `${op.name} x${rs2}, ${imm}(x${rs1})`;
    case "B":
      return `${op.name} x${rs1}, x${rs2}, ${imm}`;
    case "U":
      return `${op.name} x${rd}, ${imm >>> 12}`;
    case "J":
      return `${op.name} x${rd}, ${imm}`;
  }
}
