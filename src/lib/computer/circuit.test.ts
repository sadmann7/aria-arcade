import { describe, expect, test } from "vitest";

import { fourBitAdder } from "@/lib/adder";
import {
  type Circuit,
  connect,
  nextLabel,
  removeGate,
  settle,
  step,
} from "@/lib/circuit";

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

describe("editing", () => {
  test("replaces the wire into an input that already has one", () => {
    const wires = connect(latch, "set:out", "q:b");
    expect(wires.filter((wire) => wire.to === "q:b")).toEqual([
      { from: "set:out", to: "q:b" },
    ]);
  });

  test("removes a wire when the same pair is connected again", () => {
    const wires = connect(latch, "set:out", "q:a");
    expect(wires.some((wire) => wire.to === "q:a")).toBe(false);
  });

  test("removes a gate's wires with it", () => {
    const circuit = removeGate(latch, "q");
    expect(circuit.wires).toEqual([{ from: "reset:out", to: "nq:b" }]);
  });

  test("numbers new gates from 1 for each kind", () => {
    const { gates } = fourBitAdder();
    expect(nextLabel(gates, "lamp")).toBe("Lamp 1");
    expect(nextLabel(gates, "nand")).toBe("NAND 1");
    expect(nextLabel(gates, "switch")).toBe("Switch 1");
  });

  test("reuses the lowest free number", () => {
    const gates = [
      { id: "x", kind: "lamp" as const, label: "Lamp 1" },
      { id: "y", kind: "lamp" as const, label: "Lamp 3" },
    ];
    expect(nextLabel(gates, "lamp")).toBe("Lamp 2");
  });
});
