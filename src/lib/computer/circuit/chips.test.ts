import { describe, expect, test } from "vitest";

import {
  aSwitch,
  bits,
  bSwitch,
  carryIn,
  carryOut,
  fourBitAdder,
  readSum,
  sumLamp,
  switchesFor,
} from "@/lib/computer/builds/adder";
import { createBuilder, defineChip } from "@/lib/computer/builds/builder";
import { flipFlopChip, fullAdderChip } from "@/lib/computer/builds/chips";
import {
  clockAndRegister,
  dSwitch,
  qLamp,
} from "@/lib/computer/builds/register";

import type { Circuit, Signals } from "./circuit";

import { flat } from "./chips";
import { powerOn, step } from "./simulate";

function trace(circuit: Circuit, start: Signals, switches: Signals[]) {
  const reads: Signals[] = [];
  let signals = start;
  for (const set of switches) {
    signals = step(circuit, signals, set);
    reads.push(signals);
  }
  return reads;
}

function nands(circuit: Circuit) {
  return flat(circuit).gates.filter((gate) => gate.kind === "nand").length;
}

function chipAdder() {
  const builder = createBuilder();
  builder.add(carryIn, "switch", "Carry in", { x: 0, y: 0 });
  let carry = carryIn;
  for (let bit = 0; bit < bits; bit++) {
    builder.add(aSwitch(bit), "switch", `A${bit}`, { x: 0, y: bit * 200 });
    builder.add(bSwitch(bit), "switch", `B${bit}`, {
      x: 0,
      y: bit * 200 + 100,
    });
    const adder = builder.chip(`fa${bit}`, fullAdderChip, `Adder ${bit}`, {
      x: 200,
      y: bit * 200,
    });
    builder.wire(aSwitch(bit), adder, "a");
    builder.wire(bSwitch(bit), adder, "b");
    builder.wire(carry, adder, "cin");
    builder.add(sumLamp(bit), "lamp", `S${bit}`, { x: 400, y: bit * 200 });
    builder.wire(`${adder}:sum`, sumLamp(bit), "in");
    carry = `${adder}:cout`;
  }
  builder.add(carryOut, "lamp", "Carry out", { x: 400, y: 800 });
  builder.wire(carry, carryOut, "in");
  return builder.layout();
}

describe("chips", () => {
  test("an adder of full-adder chips ticks exactly like the flat adder", () => {
    const chips = chipAdder();
    const gates = fourBitAdder();
    expect(nands(chips)).toBe(36);
    for (let a = 0; a < 16; a++) {
      for (let b = 0; b < 16; b++) {
        const inputs = Array.from({ length: 40 }, (_, tick) =>
          tick < 20 ? switchesFor(15 - a, b) : switchesFor(a, b, true),
        );
        const sums = (circuit: Circuit) =>
          trace(circuit, {}, inputs).map(readSum);
        expect(sums(chips)).toEqual(sums(gates));
      }
    }
  });

  test("a register of flip-flop chips ticks exactly like the flat one", () => {
    const gates = clockAndRegister();
    const builder = createBuilder();
    const copied = (id: string) => !/^r\d/.test(id);
    for (const gate of gates.gates.filter((item) => copied(item.id))) {
      builder.add(gate.id, gate.kind, gate.label, { x: 0, y: 0 });
    }
    for (const wire of gates.wires) {
      const [from] = wire.from.split(":");
      const [to, port] = wire.to.split(":");
      if (copied(from ?? "") && copied(to ?? "")) {
        builder.wire(from ?? "", to ?? "", port ?? "");
      }
    }
    for (let bit = 0; bit < 4; bit++) {
      const flop = builder.chip(`r${bit}`, flipFlopChip, `Bit ${bit}`, {
        x: 0,
        y: 0,
      });
      builder.wire(dSwitch(bit), flop, "d");
      builder.wire("hold", flop, "hold");
      builder.wire("copy", flop, "copy");
      builder.wire(`${flop}:q`, qLamp(bit), "in");
    }
    const chips = builder.layout();
    expect(nands(chips)).toBe(nands(gates));

    const inputs = Array.from({ length: 300 }, (_, tick) => ({
      "clock-on": tick > 10,
      load: tick % 90 < 60,
      d0: tick % 37 < 18,
      d1: tick % 53 < 20,
      d2: tick % 71 < 40,
      d3: tick % 29 < 9,
    }));
    const qs = (circuit: Circuit, start: Signals) =>
      trace(circuit, start, inputs).map((signals) =>
        [0, 1, 2, 3].map((bit) => signals[qLamp(bit)]),
      );
    const changes = new Set(qs(gates, gates.signals ?? {}).map(String));
    expect(changes.size).toBeGreaterThan(5);
    expect(qs(chips, powerOn(chips, {}))).toEqual(
      qs(gates, gates.signals ?? {}),
    );
  });

  test("passes signals through pins and nested chips without delay", () => {
    const not = defineChip("not", "Not", (chip) => {
      chip.add("x", "input", "X", { x: 0, y: 0 });
      chip.add("n", "nand", "NAND", { x: 100, y: 0 });
      chip.wire("x", "n", "a");
      chip.wire("x", "n", "b");
      chip.add("y", "output", "Y", { x: 200, y: 0 });
      chip.wire("n", "y", "in");
    });
    const buffer = defineChip("buffer", "Buffer", (chip) => {
      chip.add("x", "input", "X", { x: 0, y: 0 });
      chip.chip("first", not, "Not", { x: 100, y: 0 });
      chip.chip("second", not, "Not", { x: 200, y: 0 });
      chip.wire("x", "first", "x");
      chip.wire("first:y", "second", "x");
      chip.add("y", "output", "Y", { x: 300, y: 0 });
      chip.wire("second:y", "y", "in");
      chip.add("through", "output", "Through", { x: 300, y: 100 });
      chip.wire("x", "through", "in");
      chip.add("idle", "input", "Idle", { x: 0, y: 100 });
      chip.chip("unwired", not, "Not", { x: 100, y: 100 });
      chip.wire("idle", "unwired", "x");
      chip.add("high", "output", "High", { x: 300, y: 200 });
      chip.wire("unwired:y", "high", "in");
    });

    const builder = createBuilder();
    builder.add("s", "switch", "S", { x: 0, y: 0 });
    builder.chip("buf", buffer, "Buffer", { x: 100, y: 0 });
    builder.wire("s", "buf", "x");
    for (const pin of ["y", "through", "high"]) {
      builder.add(pin, "lamp", pin, { x: 200, y: 0 });
      builder.wire(`buf:${pin}`, pin, "in");
    }
    const circuit = builder.layout();

    expect(flat(circuit).wires).toContainEqual({
      from: "s:out",
      to: "through:in",
    });
    expect(nands(circuit)).toBe(3);

    const plain = createBuilder();
    plain.add("s", "switch", "S", { x: 0, y: 0 });
    plain.add("n1", "nand", "NAND", { x: 0, y: 0 });
    plain.add("n2", "nand", "NAND", { x: 0, y: 0 });
    plain.add("n3", "nand", "NAND", { x: 0, y: 0 });
    for (const [from, to] of [
      ["s", "n1"],
      ["n1", "n2"],
    ]) {
      plain.wire(from ?? "", to ?? "", "a");
      plain.wire(from ?? "", to ?? "", "b");
    }
    for (const [pin, source] of [
      ["y", "n2"],
      ["through", "s"],
      ["high", "n3"],
    ]) {
      plain.add(pin ?? "", "lamp", pin ?? "", { x: 0, y: 0 });
      plain.wire(source ?? "", pin ?? "", "in");
    }
    const lamps = (layout: Circuit) =>
      trace(
        layout,
        {},
        Array.from({ length: 6 }, () => ({ s: true })),
      ).map((signals) => [signals.y, signals.through, signals.high]);
    expect(lamps(circuit)).toEqual(lamps(plain.layout()));
    expect(lamps(circuit).at(-1)).toEqual([true, true, true]);
  });

  test("starts flip-flops cleared through their chips", () => {
    const builder = createBuilder();
    builder.chip("bit", flipFlopChip, "Bit", { x: 0, y: 0 });
    const held = flat(builder.layout()).held;
    expect(held).toEqual({
      "bit/mq": false,
      "bit/mn": true,
      "bit/sq": false,
      "bit/sn": true,
    });
  });

  test("refuses a wire to a pin the chip doesn't have", () => {
    const builder = createBuilder();
    builder.add("s", "switch", "S", { x: 0, y: 0 });
    builder.chip("adder", fullAdderChip, "Adder", { x: 0, y: 0 });
    builder.wire("s", "adder", "carry");
    expect(() => flat(builder.layout())).toThrow("No input adder:carry.");
  });

  test("refuses a chip it doesn't know and one that contains itself", () => {
    const circuit: Circuit = {
      gates: [{ id: "x", kind: "chip", label: "X", chip: "loop" }],
      wires: [],
    };
    expect(() => flat(circuit)).toThrow("No chip named loop.");
    const loop = {
      name: "loop",
      label: "Loop",
      inputs: [],
      outputs: [],
      gates: [{ id: "x", kind: "chip" as const, label: "X", chip: "loop" }],
      wires: [],
      positions: {},
    };
    expect(() => flat({ ...circuit, chips: { loop } })).toThrow(
      "Chips nest deeper than 64.",
    );
  });
});
