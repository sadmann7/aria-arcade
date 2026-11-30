import { describe, expect, test } from "vitest";

import { fourBitAdder, readSum, switchesFor } from "@/lib/builds/adder";
import { settle } from "@/lib/circuit/simulate";

describe("four-bit adder", () => {
  const circuit = fourBitAdder();

  test("is built from 36 NAND gates", () => {
    const nands = circuit.gates.filter((gate) => gate.kind === "nand");
    expect(nands).toHaveLength(36);
  });

  test("gives every gate a position", () => {
    for (const gate of circuit.gates) {
      expect(circuit.positions[gate.id]).toBeDefined();
    }
  });

  test("adds every pair of four-bit numbers, with and without a carry", () => {
    for (const cin of [false, true]) {
      for (let a = 0; a < 16; a++) {
        for (let b = 0; b < 16; b++) {
          const result = settle(circuit, {}, switchesFor(a, b, cin));
          expect(result.stable).toBe(true);
          expect(readSum(result.signals)).toBe(a + b + (cin ? 1 : 0));
        }
      }
    }
  });

  test("settles from one input to the next without starting over", () => {
    let signals = settle(circuit, {}, switchesFor(15, 0)).signals;
    const result = settle(circuit, signals, switchesFor(15, 1));
    signals = result.signals;
    expect(readSum(signals)).toBe(16);
    expect(result.ticks).toBeGreaterThan(4);
  });
});
