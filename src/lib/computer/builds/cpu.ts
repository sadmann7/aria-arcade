import type { Layout, Point, Signals } from "@/lib/circuit/circuit";

import { createBuilder } from "@/lib/builds/builder";
import { flipFlop, fullAdder, nand } from "@/lib/builds/parts";
import { powerOn } from "@/lib/circuit/simulate";

export const words = 8;

export const wordBits = 7;

export const dataBits = 4;

export const pcBits = 3;

export const ramWords = 4;

export const ringLength = 21;

export const opcodes = [
  "LDA",
  "ADD",
  "SUB",
  "JMP",
  "LDM",
  "ADM",
  "STA",
  "JNZ",
] as const;

export type Opcode = (typeof opcodes)[number];

export const clockOn = "cpu-clock-on";

export const clockLamp = "cpu-clock";

export const zeroLamp = "zero-lamp";

export function programSwitch(word: number, bit: number) {
  return `w${word}b${bit}`;
}

export function accumulatorLamp(bit: number) {
  return `acc${bit}`;
}

export function pcLamp(bit: number) {
  return `pc${bit}`;
}

export function instructionLamp(bit: number) {
  return `ir${bit}`;
}

export function ramLamp(word: number, bit: number) {
  return `ram${word}b${bit}`;
}

function bitName(bit: number) {
  return bit < dataBits ? `n${bit}` : `op${bit - dataBits}`;
}

function ring(index: number) {
  return `cpu-ring${index}`;
}

// An even stage of the ring, so the clock rests low while it's off.
const clockTap = ring(ringLength - 1);

const column = 112;

const band = 288;

const bandTop = 160;

// Opcode bits take the top three bands, op2 first, and operand bits the rest,
// bit 0 first, so each operand bit lines up with its slice of the datapath.
function bandOf(bit: number) {
  return bit < dataBits ? 3 + bit : wordBits - 1 - bit;
}

function place(col: number, bandIndex: number, offset: number): Point {
  return { x: col * column, y: bandTop + bandIndex * band + offset };
}

function rowAt(col: number, row: number) {
  return place(col, 0, row * 72);
}

function clockAt(col: number): Point {
  return { x: col * column, y: 0 };
}

function pcSignal(bit: number, high: boolean) {
  return `pc${bit}${high ? "sq" : "sn"}`;
}

function accumulatorSignal(bit: number, high: boolean) {
  return `acc${bit}${high ? "sq" : "sn"}`;
}

function bitOf(value: string | undefined) {
  if (value === undefined) throw new Error("Missing signal.");
  return value;
}

export function simpleCpu(): Layout {
  const builder = createBuilder();
  const { add, wire } = builder;
  const gate = (
    id: string,
    label: string,
    at: Point,
    a: string,
    b: string = a,
  ) => nand(builder, id, label, at, a, b);
  const and = (
    id: string,
    label: string,
    at: Point,
    next: Point,
    a: string,
    b: string,
  ) => gate(id, label, next, gate(`${id}n`, `${label} not`, at, a, b));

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
  const hold = gate("cpu-hold", "NAND hold", clockAt(ringLength + 2), clockTap);
  const copy = gate("cpu-copy", "NAND copy", clockAt(ringLength + 3), hold);
  add(clockLamp, "lamp", "Clock", clockAt(ringLength + 4.25));
  wire(clockTap, clockLamp, "in");

  const held: Signals = {};

  // A two-way pick: low when the select is low, high when it's high.
  const pick = (
    id: string,
    label: string,
    at: (col: number, offset: number) => Point,
    col: number,
    offset: number,
    low: string,
    high: string,
    select: string,
    selectNot: string,
  ) => {
    const top = gate(`${id}l`, `${label}.l`, at(col, offset), low, selectNot);
    const bottom = gate(
      `${id}h`,
      `${label}.h`,
      at(col, offset + 72),
      high,
      select,
    );
    return gate(id, label, at(col + 1, offset + 36), top, bottom);
  };

  const fetched: string[] = [];
  for (let bit = 0; bit < wordBits; bit++) {
    const at = (col: number, offset: number) => place(col, bandOf(bit), offset);
    const name = bitName(bit);

    for (let word = 0; word < words; word++) {
      add(programSwitch(word, bit), "switch", `${word} ${name}`, at(word, 108));
    }
    const pairs = [0, 1, 2, 3].map((pair) =>
      pick(
        `rom${bit}p${pair}`,
        `NAND ${name}.p${pair}`,
        (col, offset) => at(col, offset),
        8 + 2 * Math.floor(pair / 2),
        (pair % 2) * 144,
        programSwitch(2 * pair, bit),
        programSwitch(2 * pair + 1, bit),
        pcSignal(0, true),
        pcSignal(0, false),
      ),
    );
    const quads = [0, 1].map((quad) =>
      pick(
        `rom${bit}q${quad}`,
        `NAND ${name}.q${quad}`,
        at,
        12,
        quad * 144,
        bitOf(pairs[2 * quad]),
        bitOf(pairs[2 * quad + 1]),
        pcSignal(1, true),
        pcSignal(1, false),
      ),
    );
    const out = pick(
      `rom${bit}`,
      `NAND ${name}`,
      at,
      14,
      72,
      bitOf(quads[0]),
      bitOf(quads[1]),
      pcSignal(2, true),
      pcSignal(2, false),
    );
    add(instructionLamp(bit), "lamp", name, at(16.25, 108));
    wire(out, instructionLamp(bit), "in");
    fetched.push(out);
  }
  const operand = (bit: number) => bitOf(fetched[bit]);
  const op = (bit: number) => bitOf(fetched[dataBits + bit]);

  const notOp0 = gate("not-op0", "NAND not op0", rowAt(17, 0), op(0));
  const notOp1 = gate("not-op1", "NAND not op1", rowAt(17, 2), op(1));
  const notOp2 = gate("not-op2", "NAND not op2", rowAt(17, 4), op(2));
  const keepA = gate("keep-a", "NAND keep A", rowAt(18, 1), notOp1, notOp0);
  const late = gate("late", "NAND op0 or op2", rowAt(18, 4), notOp0, notOp2);
  const notLate = gate("not-late", "NAND not late", rowAt(19, 4), late);
  const passB = gate("pass-b", "NAND pass B", rowAt(19, 6), op(1), late);
  const sub = and(
    "sub",
    "NAND SUB",
    rowAt(20, 4),
    rowAt(21, 4),
    op(1),
    notLate,
  );
  const jumps = and(
    "jumps",
    "NAND jumps",
    rowAt(18, 7),
    rowAt(19, 8),
    op(1),
    op(0),
  );
  const firstStore = and(
    "store1",
    "NAND store.1",
    rowAt(18, 9),
    rowAt(19, 10),
    op(1),
    notOp0,
  );
  const store = and(
    "store",
    "NAND STA",
    rowAt(20, 9),
    rowAt(21, 10),
    firstStore,
    op(2),
  );

  const lowZero = and(
    "zero01",
    "NAND zero.01",
    rowAt(35, 4),
    rowAt(36, 4),
    accumulatorSignal(0, false),
    accumulatorSignal(1, false),
  );
  const highZero = and(
    "zero23",
    "NAND zero.23",
    rowAt(35, 6),
    rowAt(36, 6),
    accumulatorSignal(2, false),
    accumulatorSignal(3, false),
  );
  const zero = and(
    "zero",
    "NAND zero",
    rowAt(37, 5),
    rowAt(38, 5),
    lowZero,
    highZero,
  );
  add(zeroLamp, "lamp", "Zero", rowAt(39.25, 5));
  wire(zero, zeroLamp, "in");
  const allowed = gate("allowed", "NAND allowed", rowAt(20, 7), op(2), zero);
  const take = and(
    "take",
    "NAND take",
    rowAt(21, 7),
    rowAt(22, 8),
    jumps,
    allowed,
  );
  const takeNot = `${take}n`;

  const address = [0, 1].map((bit) => ({
    high: operand(bit),
    low: gate(
      `addr${bit}n`,
      `NAND not n${bit}`,
      rowAt(41, 4 + 2 * bit),
      operand(bit),
    ),
  }));
  const storeRows = [0, 1].map((high) =>
    and(
      `store-row${high}`,
      `NAND store row ${high}`,
      rowAt(42, 4 + 2 * high),
      rowAt(43, 4 + 2 * high),
      store,
      high ? bitOf(address[1]?.high) : bitOf(address[1]?.low),
    ),
  );
  const enables = Array.from({ length: ramWords }, (_, word) => {
    const row = bitOf(storeRows[word >> 1]);
    const column = word & 1 ? bitOf(address[0]?.high) : bitOf(address[0]?.low);
    const at = (col: number) => rowAt(col, 2 * word);
    const chosen = and(
      `store-word${word}`,
      `NAND store ${word}`,
      at(44),
      at(45),
      row,
      column,
    );
    // The clock closes the enable before A can change on the next edge.
    return and(
      `write${word}`,
      `NAND write ${word}`,
      at(46),
      at(47),
      chosen,
      hold,
    );
  });

  const memory: string[] = [];
  for (let bit = 0; bit < dataBits; bit++) {
    const at = (col: number, offset: number) => place(col, 3 + bit, offset);
    const cells = enables.map((enable, word) => {
      const id = (part: string) => `ram${word}b${bit}${part}`;
      const label = (part: string) => `NAND M${word}.${bit}${part}`;
      const col = 37 + 2 * word;
      const set = gate(
        id("s"),
        label("s"),
        at(col, 0),
        accumulatorSignal(bit, true),
        enable,
      );
      const reset = gate(
        id("r"),
        label("r"),
        at(col, 72),
        accumulatorSignal(bit, false),
        enable,
      );
      const q = id("q");
      const qn = id("qn");
      gate(q, label("q"), at(col + 1, 0), set, qn);
      gate(qn, label("qn"), at(col + 1, 72), reset, q);
      held[q] = false;
      held[qn] = true;
      add(ramLamp(word, bit), "lamp", `M${word}.${bit}`, at(col + 0.5, 176));
      wire(q, ramLamp(word, bit), "in");
      return q;
    });
    const low = pick(
      `read${bit}a`,
      `NAND read ${bit}.a`,
      at,
      45,
      0,
      bitOf(cells[0]),
      bitOf(cells[1]),
      bitOf(address[0]?.high),
      bitOf(address[0]?.low),
    );
    const high = pick(
      `read${bit}b`,
      `NAND read ${bit}.b`,
      at,
      45,
      144,
      bitOf(cells[2]),
      bitOf(cells[3]),
      bitOf(address[0]?.high),
      bitOf(address[0]?.low),
    );
    memory.push(
      pick(
        `read${bit}`,
        `NAND read ${bit}`,
        at,
        47,
        72,
        low,
        high,
        bitOf(address[1]?.high),
        bitOf(address[1]?.low),
      ),
    );
  }

  let carry = sub;
  for (let bit = 0; bit < dataBits; bit++) {
    const at = (col: number, offset: number) => place(col, 3 + bit, offset);
    const id = (part: string) => `alu${bit}${part}`;
    const label = (part: string) => `NAND ${bit}.${part}`;

    const source = pick(
      id("src"),
      label("src"),
      at,
      17,
      36,
      operand(bit),
      bitOf(memory[bit]),
      op(2),
      notOp2,
    );
    const masked = gate(id("m"), label("m"), at(19, 108), source, passB);
    const kept = gate(id("k"), label("k"), at(20, 108), masked);
    const either = gate(id("x1"), label("x1"), at(21, 108), kept, sub);
    const left = gate(id("x2"), label("x2"), at(22, 36), kept, either);
    const right = gate(id("x3"), label("x3"), at(22, 180), sub, either);
    const b = gate(id("b"), label("b"), at(23, 108), left, right);
    const a = and(
      id("a"),
      label("a"),
      at(21, 0),
      at(23, 0),
      accumulatorSignal(bit, true),
      keepA,
    );

    const result = fullAdder(builder, {
      id: (part) => id(`fa${part}`),
      label: (part) => label(`fa${part}`),
      at: (col, offset) => at(24 + col, offset + 20),
      a,
      b,
      carry,
    });
    carry = result.carry;

    const flop = flipFlop(builder, {
      id: (part) => `acc${bit}${part}`,
      label: (part) => `NAND A${bit}.${part}`,
      at: (col, offset) => at(29 + col, offset + 20),
      d: result.sum,
      hold,
      copy,
    });
    Object.assign(held, flop.held);
    add(accumulatorLamp(bit), "lamp", `A${bit}`, at(35.25, 76));
    wire(flop.q, accumulatorLamp(bit), "in");
  }

  const xor = (
    name: string,
    col: number,
    row: number,
    x: string,
    y: string,
  ) => {
    const both = gate(`${name}1`, `NAND ${name}.1`, rowAt(col, row + 5), x, y);
    const left = gate(
      `${name}2`,
      `NAND ${name}.2`,
      rowAt(col + 1, row + 4),
      x,
      both,
    );
    const right = gate(
      `${name}3`,
      `NAND ${name}.3`,
      rowAt(col + 1, row + 6),
      y,
      both,
    );
    return {
      both,
      sum: gate(name, `NAND ${name}`, rowAt(col + 2, row + 5), left, right),
    };
  };
  const first = xor("inc1", 23, 0, pcSignal(1, true), pcSignal(0, true));
  const carried = gate("inc-carry", "NAND inc.carry", rowAt(23, 8), first.both);
  const second = xor("inc2", 24, 3, pcSignal(2, true), carried);
  const incremented = [pcSignal(0, false), first.sum, second.sum];

  for (let bit = 0; bit < pcBits; bit++) {
    const at = (col: number, offset: number) => place(col, bit, offset);
    const id = (part: string) => `pc${bit}${part}`;
    const label = (part: string) => `NAND PC${bit}.${part}`;
    const d = pick(
      id("d"),
      label("d"),
      at,
      26,
      72,
      bitOf(incremented[bit]),
      operand(bit),
      take,
      takeNot,
    );
    const flop = flipFlop(builder, {
      id,
      label,
      at: (col, offset) => at(27 + col, offset + 52),
      d,
      hold,
      copy,
    });
    Object.assign(held, flop.held);
    add(pcLamp(bit), "lamp", `PC${bit}`, at(33.25, 108));
    wire(flop.q, pcLamp(bit), "in");
  }

  const circuit = builder.layout();
  const switches = programSwitches(sumDown);
  switches[clockOn] = true;
  return {
    ...circuit,
    switches,
    signals: powerOn(circuit, { ...switches, [clockOn]: false }, held),
  };
}

export interface Instruction {
  op: Opcode;
  operand: number;
}

// Adds 4 + 3 + 2 + 1 into RAM word 0, keeping the count in word 1, then halts.
export const sumDown: Instruction[] = [
  { op: "LDA", operand: 4 },
  { op: "STA", operand: 1 },
  { op: "ADM", operand: 0 },
  { op: "STA", operand: 0 },
  { op: "LDM", operand: 1 },
  { op: "SUB", operand: 1 },
  { op: "JNZ", operand: 1 },
  { op: "JMP", operand: 7 },
];

export function encode({ op, operand }: Instruction) {
  return (opcodes.indexOf(op) << dataBits) | (operand & 0b1111);
}

export function decode(word: number): Instruction {
  return {
    op: opcodes[(word >> dataBits) & 0b111] ?? "LDA",
    operand: word & 0b1111,
  };
}

export function programSwitches(program: Instruction[]) {
  const switches: Signals = {};
  program.forEach((instruction, word) => {
    const value = encode(instruction);
    for (let bit = 0; bit < wordBits; bit++) {
      switches[programSwitch(word, bit)] = ((value >> bit) & 1) === 1;
    }
  });
  return switches;
}

export function readProgram(switches: Signals) {
  return Array.from({ length: words }, (_, word) => {
    let value = 0;
    for (let bit = 0; bit < wordBits; bit++) {
      if (switches[programSwitch(word, bit)]) value |= 1 << bit;
    }
    return decode(value);
  });
}

export interface Machine {
  pc: number;
  a: number;
  ram: number[];
}

export function execute(program: Instruction[], machine: Machine): Machine {
  const instruction = program[machine.pc] ?? { op: "LDA", operand: 0 };
  const next = { ...machine, pc: (machine.pc + 1) % words };
  const { op, operand } = instruction;
  const address = operand % ramWords;
  const stored = machine.ram[address] ?? 0;
  if (op === "LDA") return { ...next, a: operand };
  if (op === "ADD") return { ...next, a: (machine.a + operand) & 0b1111 };
  if (op === "SUB") return { ...next, a: (machine.a - operand) & 0b1111 };
  if (op === "JMP") return { ...next, pc: operand % words };
  if (op === "LDM") return { ...next, a: stored };
  if (op === "ADM") return { ...next, a: (machine.a + stored) & 0b1111 };
  if (op === "STA") {
    return {
      ...next,
      ram: machine.ram.map((value, index) =>
        index === address ? machine.a : value,
      ),
    };
  }
  return machine.a === 0 ? next : { ...next, pc: operand % words };
}

export function clockIsHigh(signals: Signals) {
  return signals[clockTap] ?? false;
}
