import { describe, expect, test } from "vitest";

import { benchFor, readWord, word } from "@/lib/builds/riscv/bench";
import { multiplierChip } from "@/lib/builds/riscv/multiply";
import { flat } from "@/lib/circuit/chips";
import { mulhu } from "@/lib/riscv/emulator";

const edges = [0, 1, -1, 3, 0x7fffffff, -0x80000000, 0x80000001];

const kinds = [
  {
    name: "mul",
    funct3: 0,
    expected: (a: number, b: number) => Math.imul(a, b),
  },
  {
    name: "mulh",
    funct3: 1,
    expected: (a: number, b: number) =>
      (mulhu(a >>> 0, b >>> 0) - (a < 0 ? b : 0) - (b < 0 ? a : 0)) | 0,
  },
  {
    name: "mulhsu",
    funct3: 2,
    expected: (a: number, b: number) =>
      (mulhu(a >>> 0, b >>> 0) - (a < 0 ? b : 0)) | 0,
  },
  {
    name: "mulhu",
    funct3: 3,
    expected: (a: number, b: number) => mulhu(a >>> 0, b >>> 0) | 0,
  },
];

describe("risc-v multiplier", () => {
  test("multiplies to every word zmmul asks for in 32 steps", () => {
    const bench = benchFor(multiplierChip);
    const edge = (inputs: Record<string, boolean>) => {
      bench.set({ ...inputs, clk: false });
      bench.set({ clk: true });
    };
    let seed = 11;
    const pairs: [number, number][] = [];
    for (const a of edges) for (const b of edges) pairs.push([a | 0, b | 0]);
    for (let round = 0; round < 8; round++) {
      seed = (Math.imul(seed, 1103515245) + 12345) | 0;
      const a = seed;
      seed = (Math.imul(seed, 1103515245) + 12345) | 0;
      pairs.push([a, seed]);
    }
    for (const kind of kinds) {
      for (const [a, b] of pairs) {
        edge({
          ...word("a", a),
          ...word("b", b),
          f0: (kind.funct3 & 1) === 1,
          f1: (kind.funct3 & 2) === 2,
          start: true,
          run: false,
        });
        for (let step = 0; step < 32; step++) {
          expect(bench.get("done"), `done before step ${step}`).toBe(false);
          edge({ start: false, run: true });
        }
        expect(bench.get("done")).toBe(true);
        expect(readWord(bench.get, "y"), `${kind.name} ${a} ${b}`).toBe(
          kind.expected(a, b),
        );
        edge({ run: true });
        expect(readWord(bench.get, "y"), "holds once done").toBe(
          kind.expected(a, b),
        );
        bench.set({ run: false });
      }
    }
  }, 30_000);

  test("counts its gates", () => {
    const nands = flat({ ...benchFor(multiplierChip).circuit }).gates.filter(
      (gate) => gate.kind === "nand",
    );
    expect(nands.length).toMatchInlineSnapshot(`1687`);
  });
});
