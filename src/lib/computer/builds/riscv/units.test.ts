import { describe, expect, test } from "vitest";

import { benchFor, readWord, word } from "@/lib/builds/riscv/bench";
import {
  decoderChip,
  immediateChip,
  loadUnitChip,
  register32Chip,
  registerFileChip,
  storeUnitChip,
} from "@/lib/builds/riscv/units";
import { decode, encode, opcodes } from "@/lib/riscv/isa";

function random(seed: number) {
  let value = seed;
  return () => {
    value = (Math.imul(value, 1103515245) + 12345) | 0;
    return value;
  };
}

function bits(value: number, count: number, name: string) {
  return word(name, value, count);
}

describe("risc-v units", () => {
  test("a register loads on the rising edge only while enabled", () => {
    const bench = benchFor(register32Chip);
    const tick = (inputs: Record<string, boolean>) => {
      bench.set({ ...inputs, clk: false });
      bench.set({ clk: true });
    };
    tick({ ...word("d", 0x12345678), en: true });
    expect(readWord(bench.get, "q")).toBe(0x12345678);
    bench.set({ ...word("d", -1), clk: false });
    expect(readWord(bench.get, "q")).toBe(0x12345678);
    tick({ ...word("d", -1), en: false });
    expect(readWord(bench.get, "q")).toBe(0x12345678);
    tick({ ...word("d", -2), en: true });
    expect(readWord(bench.get, "q")).toBe(-2);
  });

  test("the register file writes, reads two ports and keeps x0 at 0", () => {
    const bench = benchFor(registerFileChip);
    const next = random(11);
    const model = new Int32Array(32);
    const write = (rd: number, value: number) => {
      bench.set({
        ...bits(rd, 5, "rd"),
        ...word("wd", value),
        we: true,
        clk: false,
      });
      bench.set({ clk: true });
      bench.set({ we: false, clk: false });
      if (rd !== 0) model[rd] = value;
    };
    for (let rd = 0; rd < 32; rd++) write(rd, next());
    for (let round = 0; round < 40; round++) write(next() & 31, next());
    for (let a = 0; a < 32; a++) {
      const b = (a * 7 + 3) & 31;
      bench.set({ ...bits(a, 5, "ra"), ...bits(b, 5, "rb") });
      expect(readWord(bench.get, "a"), `x${a}`).toBe(model[a]);
      expect(readWord(bench.get, "b"), `x${b}`).toBe(model[b]);
    }
    expect(model[0]).toBe(0);
  });

  test("the immediate generator builds every format's immediate", () => {
    const bench = benchFor(immediateChip);
    const next = random(13);
    for (const op of opcodes.filter(
      (item) => item.name !== "ecall" && item.name !== "fence",
    )) {
      for (let round = 0; round < 12; round++) {
        const instruction =
          (encode(op, { rd: 0, rs1: 0, rs2: 0, imm: 0 }) | (next() & ~0x7f)) >>>
          0;
        const decoded = decode(instruction);
        if (!decoded || decoded.op.name !== op.name || op.funct7 !== undefined)
          continue;
        bench.set({
          ...word("i", instruction),
          fI: op.format === "I",
          fS: op.format === "S",
          fB: op.format === "B",
          fU: op.format === "U",
          fJ: op.format === "J",
        });
        expect(
          readWord(bench.get, "imm"),
          `${op.name} ${instruction.toString(16)}`,
        ).toBe(decoded.imm);
      }
    }
  });

  test("the decoder sets the lines for each instruction", () => {
    const bench = benchFor(decoderChip);
    const lines = [
      "fI",
      "fS",
      "fB",
      "fU",
      "fJ",
      "sub",
      "arith",
      "a-pc",
      "a-zero",
      "b-imm",
      "writes",
      "link",
      "load",
      "store",
      "branch",
      "jal",
      "jalr",
      "mul",
    ];
    const expected: Record<string, string[]> = {
      lui: ["fU", "a-zero", "b-imm", "writes"],
      auipc: ["fU", "a-pc", "b-imm", "writes"],
      jal: ["fJ", "b-imm", "writes", "link", "jal"],
      jalr: ["fI", "b-imm", "writes", "link", "jalr"],
      beq: ["fB", "sub", "branch"],
      lw: ["fI", "b-imm", "load"],
      sw: ["fS", "b-imm", "store"],
      addi: ["fI", "b-imm", "writes"],
      slti: ["fI", "b-imm", "writes", "sub"],
      sltiu: ["fI", "b-imm", "writes", "sub"],
      srai: ["fI", "b-imm", "writes", "arith"],
      srli: ["fI", "b-imm", "writes"],
      add: ["writes"],
      sub: ["writes", "sub"],
      slt: ["writes", "sub"],
      sra: ["writes", "arith"],
      xor: ["writes"],
      mul: ["mul"],
      mulh: ["mul"],
      mulhsu: ["mul", "sub"],
      mulhu: ["mul", "sub"],
    };
    for (const [name, on] of Object.entries(expected)) {
      const op = opcodes.find((item) => item.name === name);
      if (!op) throw new Error(name);
      const instruction = encode(op, {
        rd: 1,
        rs1: 2,
        rs2: 3,
        imm: op.funct7 !== undefined ? 5 : 0,
      });
      bench.set({
        ...word("o", instruction >>> 2, 5),
        ...word("f", instruction >>> 12, 3),
        alt: ((instruction >>> 30) & 1) === 1,
        m: ((instruction >>> 25) & 1) === 1,
      });
      const lit = lines.filter((line) => bench.get(`${line}-out`));
      expect(lit.sort(), name).toEqual([...on].sort());
      const funct3 = [0, 1, 2].reduce(
        (total, bit) => total | (bench.get(`alu${bit}-out`) ? 1 << bit : 0),
        0,
      );
      const arithmetic = op.opcode === 0b0010011 || op.opcode === 0b0110011;
      expect(funct3, name).toBe(arithmetic ? (op.funct3 ?? 0) : 0);
    }
    bench.set({
      ...word("o", 0b0110011 >>> 2, 5),
      ...word("f", 4, 3),
      alt: false,
      m: true,
    });
    expect(
      lines.filter((line) => bench.get(`${line}-out`)),
      "div, which Zmmul leaves out",
    ).toEqual([]);
  });

  test("the load unit picks bytes and halves and extends their sign", () => {
    const bench = benchFor(loadUnitChip);
    const value = 0x80f17f81 | 0;
    for (const [funct3, size, signed] of [
      [0, 1, true],
      [1, 2, true],
      [2, 4, true],
      [4, 1, false],
      [5, 2, false],
    ] as const) {
      for (let offset = 0; offset < 4; offset += size) {
        bench.set({
          ...word("w", value),
          ...bits(offset, 2, "a"),
          ...bits(funct3, 3, "f"),
        });
        const raw =
          (value >>> (offset * 8)) & (size === 4 ? -1 : (1 << (size * 8)) - 1);
        const shift = 32 - size * 8;
        const expected = signed ? (raw << shift) >> shift : raw;
        expect(readWord(bench.get, "r"), `${funct3} ${offset}`).toBe(
          expected | 0,
        );
      }
    }
  });

  test("the store unit spreads data across lanes and masks them", () => {
    const bench = benchFor(storeUnitChip);
    const value = 0x12345678;
    for (const [funct3, size] of [
      [0, 1],
      [1, 2],
      [2, 4],
    ] as const) {
      for (let offset = 0; offset < 4; offset += size) {
        for (const enable of [true, false]) {
          bench.set({
            ...word("v", value),
            ...bits(offset, 2, "a"),
            ...bits(funct3, 2, "f"),
            en: enable,
          });
          const lanes = [0, 1, 2, 3].map((lane) => bench.get(`m${lane}`));
          const expected = [0, 1, 2, 3].map(
            (lane) => enable && lane >= offset && lane < offset + size,
          );
          expect(lanes, `${funct3} ${offset}`).toEqual(expected);
          const data = readWord(bench.get, "wd");
          for (let lane = offset; lane < offset + size; lane++) {
            expect((data >>> (lane * 8)) & 0xff).toBe(
              (value >>> ((lane - offset) * 8)) & 0xff,
            );
          }
        }
      }
    }
  });
});
