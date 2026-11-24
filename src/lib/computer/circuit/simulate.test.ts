import { describe, expect, test } from "vitest";

import { type Circuit } from "@/lib/circuit/circuit";
import { settle, step } from "@/lib/circuit/simulate";

const latch: Circuit = {
  gates: [
    { id: "set", kind: "switch", label: "Set" },
    { id: "reset", kind: "switch", label: "Reset" },
    { id: "q", kind: "nand", label: "NAND" },
    { id: "nq", kind: "nand", label: "NAND" },
  ],
  wires: [
    { from: "set:out", to: "q:a" },
    { from: "nq:out", to: "q:b" },
    { from: "reset:out", to: "nq:b" },
    { from: "q:out", to: "nq:a" },
  ],
};

describe("step", () => {
  test("moves a signal through one gate per tick", () => {
    const circuit: Circuit = {
      gates: [
        { id: "s", kind: "switch", label: "S" },
        { id: "n", kind: "nand", label: "NAND" },
        { id: "l", kind: "lamp", label: "L" },
      ],
      wires: [
        { from: "s:out", to: "n:a" },
        { from: "s:out", to: "n:b" },
        { from: "n:out", to: "l:in" },
      ],
    };
    const first = step(circuit, {}, { s: true });
    expect(first).toEqual({ s: true, n: true, l: false });
    const second = step(circuit, first, { s: true });
    expect(second).toEqual({ s: true, n: false, l: true });
    const third = step(circuit, second, { s: true });
    expect(third.l).toBe(false);
  });
});

describe("a NAND latch", () => {
  test("remembers the last input it was given", () => {
    let signals = settle(latch, {}, { set: false, reset: true }).signals;
    expect(signals.q).toBe(true);
    signals = settle(latch, signals, { set: true, reset: true }).signals;
    expect(signals.q).toBe(true);
    signals = settle(latch, signals, { set: true, reset: false }).signals;
    expect(signals.q).toBe(false);
    signals = settle(latch, signals, { set: true, reset: true }).signals;
    expect(signals.q).toBe(false);
  });
});
