import { describe, expect, test } from "vitest";

import { fourBitAdder } from "@/lib/builds/adder";
import { type Circuit } from "@/lib/circuit/circuit";
import { connect, nextLabel, removeGate } from "@/lib/circuit/edit";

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
