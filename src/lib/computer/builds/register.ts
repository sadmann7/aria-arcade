import type { Layout, Signals } from "@/lib/circuit/circuit";

import { column, createBuilder } from "@/lib/builds/builder";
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
  const { add, wire, layout } = createBuilder();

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
    const n = (name: string) => `r${bit}${name}`;
    const at = (col: number, offset: number) => ({
      x: col * column,
      y: top + offset,
    });

    const d = add(dSwitch(bit), "switch", `D${bit}`, at(0, 56));
    const notD = add(n("nd"), "nand", `NAND ${bit}.not`, at(1, 112));
    const masterSet = add(n("ms"), "nand", `NAND ${bit}.ms`, at(2, 0));
    const masterReset = add(n("mr"), "nand", `NAND ${bit}.mr`, at(2, 112));
    const master = add(n("mq"), "nand", `NAND ${bit}.mq`, at(3, 0));
    const masterNot = add(n("mn"), "nand", `NAND ${bit}.mn`, at(3, 112));
    const slaveSet = add(n("ss"), "nand", `NAND ${bit}.ss`, at(4, 0));
    const slaveReset = add(n("sr"), "nand", `NAND ${bit}.sr`, at(4, 112));
    const slave = add(n("sq"), "nand", `NAND ${bit}.sq`, at(5, 0));
    const slaveNot = add(n("sn"), "nand", `NAND ${bit}.sn`, at(5, 112));
    const q = add(qLamp(bit), "lamp", `Q${bit}`, at(6.25, 56));

    wire(d, notD, "a");
    wire(d, notD, "b");
    wire(d, masterSet, "a");
    wire(hold, masterSet, "b");
    wire(notD, masterReset, "a");
    wire(hold, masterReset, "b");
    wire(masterSet, master, "a");
    wire(masterNot, master, "b");
    wire(masterReset, masterNot, "a");
    wire(master, masterNot, "b");
    wire(master, slaveSet, "a");
    wire(copy, slaveSet, "b");
    wire(masterNot, slaveReset, "a");
    wire(copy, slaveReset, "b");
    wire(slaveSet, slave, "a");
    wire(slaveNot, slave, "b");
    wire(slaveReset, slaveNot, "a");
    wire(slave, slaveNot, "b");
    wire(slave, q, "in");

    held[master] = false;
    held[masterNot] = true;
    held[slave] = false;
    held[slaveNot] = true;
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
