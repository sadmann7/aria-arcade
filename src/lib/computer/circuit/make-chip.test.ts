import { describe, expect, test } from "vitest";

import type { Chip, Circuit, Layout, Signals } from "@/lib/circuit/circuit";

import { fourBitAdder } from "@/lib/builds/adder";
import { createBuilder } from "@/lib/builds/builder";
import { fullAdderChip } from "@/lib/builds/chips";
import { simpleCpu } from "@/lib/builds/cpu";
import { flat } from "@/lib/circuit/chips";
import { holds, makeChip, pruneWires, renameSignals } from "@/lib/circuit/edit";
import { step } from "@/lib/circuit/simulate";

const made = { id: "made", name: "made-chip", label: "Made" };

function make(layout: Layout, ids: string[]) {
  const result = makeChip(layout, layout.chips ?? {}, ids, made);
  if (!result) throw new Error("No chip made.");
  return {
    circuit: { ...result.scope, chips: result.chips },
    renames: result.moved.map((id) => ({ from: id, to: `${made.id}/${id}` })),
  };
}

function netlist(circuit: Circuit, rename = (id: string) => id) {
  const key = (port: string) => {
    const at = port.lastIndexOf(":");
    return `${rename(port.slice(0, at))}${port.slice(at)}`;
  };
  const { gates, wires } = flat(circuit);
  return {
    gates: gates.map((gate) => `${rename(gate.id)} ${gate.kind}`).sort(),
    wires: wires.map((wire) => `${key(wire.from)}>${key(wire.to)}`).sort(),
  };
}

function renamer(renames: { from: string; to: string }[]) {
  return (id: string) => {
    const rename = renames.find(
      ({ from }) => id === from || id.startsWith(`${from}/`),
    );
    return rename ? rename.to + id.slice(rename.from.length) : id;
  };
}

describe("making a chip", () => {
  test("keeps an adder's netlist, with the moved gates renamed", () => {
    const adder = fourBitAdder();
    const ids = adder.gates
      .filter((gate) => gate.id.startsWith("fa1n"))
      .map((gate) => gate.id);
    const { circuit, renames } = make(adder, ids);
    expect(circuit.gates.filter((gate) => gate.kind === "chip")).toHaveLength(
      1,
    );
    expect(circuit.chips["made-chip"]?.inputs).toHaveLength(3);
    expect(circuit.chips["made-chip"]?.outputs).toHaveLength(2);
    expect(netlist(circuit)).toEqual(netlist(adder, renamer(renames)));
  });

  test("keeps the netlist when the chosen gates are chips themselves", () => {
    const builder = createBuilder();
    builder.add("x", "switch", "X", { x: 0, y: 0 });
    for (const index of [0, 1]) {
      const id = `fa${index}`;
      builder.chip(id, fullAdderChip, `Adder ${index}`, {
        x: 200,
        y: index * 300,
      });
      builder.wire("x", id, "a");
      builder.wire("x", id, "b");
    }
    builder.wire("fa0:cout", "fa1", "cin");
    builder.add("s", "lamp", "S", { x: 400, y: 0 });
    builder.wire("fa1:sum", "s", "in");
    const layout = builder.layout();
    const { circuit, renames } = make(layout, ["fa0", "fa1"]);
    expect(netlist(circuit)).toEqual(netlist(layout, renamer(renames)));
  });

  test("lets the CPU run on with its state after part of it becomes a chip", () => {
    const cpu = simpleCpu();
    const switches = cpu.switches ?? {};
    const run = (circuit: Circuit, signals: Signals, ticks: number) => {
      let current = signals;
      for (let tick = 0; tick < ticks; tick++) {
        current = step(circuit, current, switches);
      }
      return current;
    };
    const halfway = run(cpu, cpu.signals ?? {}, 300);
    const { circuit, renames } = make(cpu, ["decoder", "alu0", "acc0-flop"]);
    const before = run(cpu, halfway, 400);
    const after = run(circuit, renameSignals(halfway, renames), 400);
    expect(renameSignals(before, renames)).toEqual(after);
    expect(after).not.toEqual(renameSignals(halfway, renames));
  });

  test("refuses switches and pins, and an empty choice", () => {
    const adder = fourBitAdder();
    expect(makeChip(adder, {}, ["a0", "fa0n1"], made)).toBeUndefined();
    expect(makeChip(adder, {}, [], made)).toBeUndefined();
  });

  test("drops wires to a pin a chip no longer has", () => {
    const { chip } = fullAdderChip;
    const fewer: Chip = {
      ...chip,
      gates: chip.gates.filter((gate) => gate.id !== "cin"),
      inputs: chip.inputs.filter((pin) => pin !== "cin"),
    };
    const builder = createBuilder();
    builder.add("x", "switch", "X", { x: 0, y: 0 });
    builder.chip("fa", fullAdderChip, "Adder", { x: 200, y: 0 });
    builder.wire("x", "fa", "a");
    builder.wire("x", "fa", "cin");
    const pruned = pruneWires(builder.layout(), { [chip.name]: fewer });
    expect(pruned.wires).toEqual([{ from: "x:out", to: "fa:a" }]);
  });

  test("knows which chips hold which", () => {
    const chips = simpleCpu().chips ?? {};
    expect(holds(chips, "alu-slice", "full-adder")).toBe(true);
    expect(holds(chips, "ram", "pick")).toBe(true);
    expect(holds(chips, "full-adder", "alu-slice")).toBe(false);
  });
});
