import type { createBuilder } from "@/lib/builds/builder";
import type { Point, Signals } from "@/lib/circuit/circuit";

type Builder = ReturnType<typeof createBuilder>;

interface Placement {
  id: (part: string) => string;
  label: (part: string) => string;
  at: (col: number, offset: number) => Point;
}

export function nand(
  builder: Builder,
  id: string,
  label: string,
  at: Point,
  a: string,
  b: string,
) {
  builder.add(id, "nand", label, at);
  builder.wire(a, id, "a");
  builder.wire(b, id, "b");
  return id;
}

interface FullAdderOptions extends Placement {
  a: string;
  b: string;
  carry: string;
}

export function fullAdder(builder: Builder, options: FullAdderOptions) {
  const { id, label, at, a, b, carry } = options;
  const gate = (
    part: string,
    col: number,
    offset: number,
    x: string,
    y: string,
  ) => nand(builder, id(part), label(part), at(col, offset), x, y);

  const both = gate("1", 0, 56, a, b);
  const left = gate("2", 1, 0, a, both);
  const right = gate("3", 1, 112, b, both);
  const half = gate("4", 2, 56, left, right);
  const carried = gate("5", 3, 112, half, carry);
  const top = gate("6", 4, 0, half, carried);
  const bottom = gate("7", 4, 160, carry, carried);
  const sum = gate("8", 5, 56, top, bottom);
  const out = gate("9", 5, 160, carried, both);
  return { sum, carry: out };
}

interface FlipFlopOptions extends Placement {
  d: string;
  hold: string;
  copy: string;
}

// The master follows D while hold is high and the slave copies it while copy
// is high. Its latches start from `held`, so pass that to `powerOn`.
export function flipFlop(builder: Builder, options: FlipFlopOptions) {
  const { id, label, at, d, hold, copy } = options;
  const gate = (part: string, col: number, offset: number) =>
    builder.add(id(part), "nand", label(part), at(col, offset));

  const notD = gate("not", 1, 112);
  const masterSet = gate("ms", 2, 0);
  const masterReset = gate("mr", 2, 112);
  const master = gate("mq", 3, 0);
  const masterNot = gate("mn", 3, 112);
  const slaveSet = gate("ss", 4, 0);
  const slaveReset = gate("sr", 4, 112);
  const slave = gate("sq", 5, 0);
  const slaveNot = gate("sn", 5, 112);

  const { wire } = builder;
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

  const held: Signals = {
    [master]: false,
    [masterNot]: true,
    [slave]: false,
    [slaveNot]: true,
  };
  return { q: slave, qn: slaveNot, held };
}
