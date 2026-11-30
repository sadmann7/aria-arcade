import { describe, expect, test } from "vitest";

import { adder32Chip, aluChip, shifterChip } from "@/lib/builds/riscv/arith";
import { benchFor, readWord, word } from "@/lib/builds/riscv/bench";
import { flat } from "@/lib/circuit/chips";

function random(seed: number) {
  let value = seed;
  return () => {
    value = (Math.imul(value, 1103515245) + 12345) | 0;
    return value;
  };
}

const edges = [
  0, 1, -1, 2, 0x7fffffff, -0x80000000, 0x80000001, 31, 32, 0x55555555,
  -0x55555556,
];

function operands(seed: number, count: number) {
  const next = random(seed);
  const pairs: [number, number][] = [];
  for (const a of edges) for (const b of edges) pairs.push([a | 0, b | 0]);
  for (let index = 0; index < count; index++) pairs.push([next(), next()]);
  return pairs;
}

describe("risc-v arithmetic chips", () => {
  test("the adder adds 32-bit words with carries in and out", () => {
    const bench = benchFor(adder32Chip);
    for (const [a, b] of operands(1, 200)) {
      for (const cin of [false, true]) {
        bench.set({ ...word("a", a), ...word("b", b), cin });
        const total = (a >>> 0) + (b >>> 0) + (cin ? 1 : 0);
        expect(readWord(bench.get, "s") >>> 0).toBe(total % 2 ** 32);
        expect(bench.get("cout")).toBe(total >= 2 ** 32);
      }
    }
  });

  test("the shifter shifts left, right and arithmetically by 0 to 31", () => {
    const bench = benchFor(shifterChip);
    const next = random(5);
    for (const value of [...edges, next(), next(), next()]) {
      for (let amount = 0; amount < 32; amount++) {
        for (const [right, arith] of [
          [false, false],
          [true, false],
          [true, true],
        ] as const) {
          bench.set({
            ...word("a", value),
            ...word("s", amount, 5),
            right,
            arith,
          });
          const expected = !right
            ? value << amount
            : arith
              ? value >> amount
              : value >>> amount;
          expect(
            readWord(bench.get, "y"),
            `${value} ${right} ${arith} ${amount}`,
          ).toBe(expected | 0);
        }
      }
    }
  });

  test("the alu computes every operation and compares for branches", () => {
    const bench = benchFor(aluChip);
    const operations: [
      number,
      boolean,
      boolean,
      (a: number, b: number) => number,
    ][] = [
      [0, false, false, (a, b) => a + b],
      [0, true, false, (a, b) => a - b],
      [1, false, false, (a, b) => a << (b & 31)],
      [2, true, false, (a, b) => (a < b ? 1 : 0)],
      [3, true, false, (a, b) => (a >>> 0 < b >>> 0 ? 1 : 0)],
      [4, false, false, (a, b) => a ^ b],
      [5, false, false, (a, b) => a >>> (b & 31)],
      [5, false, true, (a, b) => a >> (b & 31)],
      [6, false, false, (a, b) => a | b],
      [7, false, false, (a, b) => a & b],
    ];
    for (const [a, b] of operands(9, 40)) {
      for (const [funct3, sub, arith, expected] of operations) {
        bench.set({
          ...word("a", a),
          ...word("b", b),
          ...word("f", funct3, 3),
          sub,
          arith,
        });
        expect(readWord(bench.get, "r"), `${funct3} ${sub} ${a} ${b}`).toBe(
          expected(a, b) | 0,
        );
        if (sub && funct3 === 0) {
          expect(bench.get("eq")).toBe(a === b);
          expect(bench.get("lt")).toBe(a < b);
          expect(bench.get("ltu")).toBe(a >>> 0 < b >>> 0);
        }
      }
    }
  });

  test("counts its gates", () => {
    const count = (build: typeof aluChip) =>
      flat({ ...benchFor(build).circuit }).gates.filter(
        (gate) => gate.kind === "nand",
      ).length;
    expect({
      adder: count(adder32Chip),
      shifter: count(shifterChip),
      alu: count(aluChip),
    }).toMatchInlineSnapshot(`
      {
        "adder": 288,
        "alu": 2171,
        "shifter": 680,
      }
    `);
  });
});
