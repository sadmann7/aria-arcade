import type { Layout, Signals } from "@/lib/circuit/circuit";

import { column, createBuilder } from "@/lib/builds/builder";
import { flipFlop } from "@/lib/builds/parts";
import { powerOn } from "@/lib/circuit/simulate";

export const registerBits = 4;

export const ringLength = 7;

export const clockOn = "clock-on";

export const clockLamp = "clock";

export const load = "load";

export function dSwitch(bit: number) {
  return `d${bit}`;
}

export function qLamp(bit: number) {
  return `q${bit}`;
}

function ring(index: number) {
  return `ring${index}`;
}

// An even stage of the ring, so the clock rests low while it's off.
const clockTap = ring(ringLength - 1);

const row = 232;

export function clockAndRegister(): Layout {
  const builder = createBuilder();
  const { add, wire, layout } = builder;

  add(clockOn, "switch", "Clock on", { x: 0, y: 0 });
  for (let index = 1; index <= ringLength; index++) {
    add(ring(index), "nand", `NAND clock.${index}`, {
      x: index * column,
      y: 0,
    });
  }
  wire(clockOn, ring(1), "a");
  wire(ring(ringLength), ring(1), "b");
  for (let index = 2; index <= ringLength; index++) {
    wire(ring(index - 1), ring(index), "a");
    wire(ring(index - 1), ring(index), "b");
  }
  add(clockLamp, "lamp", "Clock", {
    x: (ringLength + 1.25) * column,
    y: 0,
  });
  wire(clockTap, clockLamp, "in");

  add(load, "switch", "Load", { x: 0, y: 128 });
  const hold = add("hold", "nand", "NAND hold", { x: 2 * column, y: 128 });
  const copy = add("copy", "nand", "NAND copy", { x: 4 * column, y: 128 });
  wire(clockTap, hold, "a");
  wire(load, hold, "b");
  wire(hold, copy, "a");
  wire(hold, copy, "b");

  const held: Signals = {};
  for (let bit = 0; bit < registerBits; bit++) {
    const top = 288 + bit * row;
    const at = (col: number, offset: number) => ({
      x: col * column,
      y: top + offset,
    });

    const d = add(dSwitch(bit), "switch", `D${bit}`, at(0, 56));
    const flop = flipFlop(builder, {
      id: (part) => `r${bit}${part}`,
      label: (part) => `NAND ${bit}.${part}`,
      at,
      d,
      hold,
      copy,
    });
    add(qLamp(bit), "lamp", `Q${bit}`, at(6.25, 56));
    wire(flop.q, qLamp(bit), "in");
    Object.assign(held, flop.held);
  }

  const circuit = layout();
  return { ...circuit, signals: powerOn(circuit, {}, held) };
}

export function registerSwitches(value: number, options: Signals = {}) {
  const switches: Signals = { ...options };
  for (let bit = 0; bit < registerBits; bit++) {
    switches[dSwitch(bit)] = ((value >> bit) & 1) === 1;
  }
  return switches;
}

export function clockIsHigh(signals: Signals) {
  return signals[clockTap] ?? false;
}
