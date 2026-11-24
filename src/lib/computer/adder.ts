import type { MovePoint } from "@ui-sdk/core";

import {
  type Circuit,
  type Gate,
  type GateKind,
  portKey,
  type Wire,
} from "@/lib/circuit";

export const bits = 4;

export const gateSize = { width: 72, height: 56 };

const column = 128;
const row = 232;

export interface Layout extends Circuit {
  positions: Record<string, MovePoint>;
}

export function aSwitch(bit: number) {
  return `a${bit}`;
}

export function bSwitch(bit: number) {
  return `b${bit}`;
}

export function sumLamp(bit: number) {
  return `s${bit}`;
}

export const carryIn = "cin";

export const carryOut = "cout";

export function fourBitAdder(): Layout {
  const gates: Gate[] = [];
  const wires: Wire[] = [];
  const positions: Record<string, MovePoint> = {};

  const add = (id: string, kind: GateKind, label: string, at: MovePoint) => {
    gates.push({ id, kind, label });
    positions[id] = at;
  };
  const wire = (from: string, to: string, port: string) => {
    wires.push({ from: portKey(from, "out"), to: portKey(to, port) });
  };

  add(carryIn, "switch", "Carry in", { x: 0, y: 0 });

  let carry = carryIn;
  for (let bit = 0; bit < bits; bit++) {
    const top = 104 + bit * row;
    const a = aSwitch(bit);
    const b = bSwitch(bit);
    const n = (index: number) => `fa${bit}n${index}`;
    const at = (col: number, offset: number) => ({
      x: column + col * column,
      y: top + offset,
    });

    add(a, "switch", `A${bit}`, { x: 0, y: top });
    add(b, "switch", `B${bit}`, { x: 0, y: top + 112 });

    add(n(1), "nand", `NAND ${bit}.1`, at(0, 56));
    add(n(2), "nand", `NAND ${bit}.2`, at(1, 0));
    add(n(3), "nand", `NAND ${bit}.3`, at(1, 112));
    add(n(4), "nand", `NAND ${bit}.4`, at(2, 56));
    add(n(5), "nand", `NAND ${bit}.5`, at(3, 112));
    add(n(6), "nand", `NAND ${bit}.6`, at(4, 0));
    add(n(7), "nand", `NAND ${bit}.7`, at(4, 160));
    add(n(8), "nand", `NAND ${bit}.8`, at(5, 56));
    add(n(9), "nand", `NAND ${bit}.9`, at(5, 160));
    add(sumLamp(bit), "lamp", `S${bit}`, at(6.25, 56));

    wire(a, n(1), "a");
    wire(b, n(1), "b");
    wire(a, n(2), "a");
    wire(n(1), n(2), "b");
    wire(b, n(3), "a");
    wire(n(1), n(3), "b");
    wire(n(2), n(4), "a");
    wire(n(3), n(4), "b");
    wire(n(4), n(5), "a");
    wire(carry, n(5), "b");
    wire(n(4), n(6), "a");
    wire(n(5), n(6), "b");
    wire(carry, n(7), "a");
    wire(n(5), n(7), "b");
    wire(n(6), n(8), "a");
    wire(n(7), n(8), "b");
    wire(n(5), n(9), "a");
    wire(n(1), n(9), "b");
    wire(n(8), sumLamp(bit), "in");

    carry = n(9);
  }

  add(carryOut, "lamp", "Carry out", {
    x: column + 6.25 * column,
    y: 104 + bits * row,
  });
  wire(carry, carryOut, "in");

  return { gates, wires, positions };
}

export function switchesFor(a: number, b: number, cin = false) {
  const switches: Record<string, boolean> = { [carryIn]: cin };
  for (let bit = 0; bit < bits; bit++) {
    switches[aSwitch(bit)] = ((a >> bit) & 1) === 1;
    switches[bSwitch(bit)] = ((b >> bit) & 1) === 1;
  }
  return switches;
}

export function readNumber(
  values: Record<string, boolean>,
  idOf: (bit: number) => string,
  count = bits,
) {
  let total = 0;
  for (let bit = 0; bit < count; bit++) {
    if (values[idOf(bit)]) total += 1 << bit;
  }
  return total;
}

export function readSum(signals: Record<string, boolean>) {
  return readNumber(signals, sumLamp) + (signals[carryOut] ? 1 << bits : 0);
}
