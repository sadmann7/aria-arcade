import type { Layout } from "@/lib/circuit/circuit";

import { column, createBuilder } from "@/lib/builds/builder";
import { fullAdder } from "@/lib/builds/parts";

export const bits = 4;

const row = 232;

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
  const builder = createBuilder();

  builder.add(carryIn, "switch", "Carry in", { x: 0, y: 0 });

  let carry = carryIn;
  for (let bit = 0; bit < bits; bit++) {
    const top = 104 + bit * row;
    const a = aSwitch(bit);
    const b = bSwitch(bit);
    const at = (col: number, offset: number) => ({
      x: column + col * column,
      y: top + offset,
    });

    builder.add(a, "switch", `A${bit}`, { x: 0, y: top });
    builder.add(b, "switch", `B${bit}`, { x: 0, y: top + 112 });
    const result = fullAdder(builder, {
      id: (part) => `fa${bit}n${part}`,
      label: (part) => `NAND ${bit}.${part}`,
      at,
      a,
      b,
      carry,
    });
    builder.add(sumLamp(bit), "lamp", `S${bit}`, at(6.25, 56));
    builder.wire(result.sum, sumLamp(bit), "in");

    carry = result.carry;
  }

  builder.add(carryOut, "lamp", "Carry out", {
    x: column + 6.25 * column,
    y: 104 + bits * row,
  });
  builder.wire(carry, carryOut, "in");

  return builder.layout();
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
