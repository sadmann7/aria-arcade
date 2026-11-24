import type { Layout, Point, Signals } from "@/lib/circuit/circuit";

import { column, createBuilder } from "@/lib/builds/builder";
import { flipFlop, fullAdder, nand } from "@/lib/builds/parts";
import { powerOn } from "@/lib/circuit/simulate";

export const words = 4;

export const wordBits = 6;

export const dataBits = 4;

export const pcBits = 2;

export const ringLength = 19;

export const opcodes = ["LDA", "ADD", "SUB", "JMP"] as const;

export type Opcode = (typeof opcodes)[number];

export const clockOn = "cpu-clock-on";

export const clockLamp = "cpu-clock";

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

function bitName(bit: number) {
  return bit < dataBits ? `n${bit}` : `op${bit - dataBits}`;
}

function ring(index: number) {
  return `cpu-ring${index}`;
}

// An even stage of the ring, so the clock rests low while it's off.
const clockTap = ring(ringLength - 1);

const band = 288;

const bandTop = 160;

// Opcode bits get the top two bands and operand bits the rest, bit 0 first,
// so each operand bit lines up with its slice of the datapath.
function bandOf(bit: number) {
  return bit < dataBits ? 2 + bit : wordBits - 1 - bit;
}

function place(col: number, bandIndex: number, offset: number): Point {
  return { x: col * column, y: bandTop + bandIndex * band + offset };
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
  const hold = gate(
    "cpu-hold",
    "NAND hold",
    { x: 21 * column, y: 0 },
    clockTap,
  );
  const copy = gate("cpu-copy", "NAND copy", { x: 22 * column, y: 0 }, hold);
  add(clockLamp, "lamp", "Clock", { x: 23.25 * column, y: 0 });
  wire(clockTap, clockLamp, "in");

  const held: Signals = {};
  const pc = Array.from({ length: pcBits }, (_, bit) => ({
    q: `pc${bit}sq`,
    qn: `pc${bit}sn`,
  }));
  const select = (bit: number, high: boolean) => {
    const flop = pc[bit];
    if (!flop) throw new Error(`No program counter bit ${bit}.`);
    return high ? flop.q : flop.qn;
  };

  const fetched: string[] = [];
  for (let bit = 0; bit < wordBits; bit++) {
    const at = (col: number, offset: number) => place(col, bandOf(bit), offset);
    const name = bitName(bit);
    const id = (part: string) => `rom${bit}${part}`;
    const label = (part: string) => `NAND ${name}.${part}`;

    for (let word = 0; word < words; word++) {
      add(programSwitch(word, bit), "switch", `${word} ${name}`, at(word, 108));
    }
    const picks = Array.from({ length: words }, (_, word) =>
      gate(
        id(`t${word}`),
        label(`t${word}`),
        at(4, word * 72),
        programSwitch(word, bit),
        select(0, word % 2 === 1),
      ),
    );
    const low = gate(
      id("lo"),
      label("lo"),
      at(5, 36),
      picks[0] ?? "",
      picks[1] ?? "",
    );
    const high = gate(
      id("hi"),
      label("hi"),
      at(5, 180),
      picks[2] ?? "",
      picks[3] ?? "",
    );
    const lowPick = gate(
      id("ul"),
      label("ul"),
      at(6, 36),
      low,
      select(1, false),
    );
    const highPick = gate(
      id("uh"),
      label("uh"),
      at(6, 180),
      high,
      select(1, true),
    );
    const out = gate(id("out"), label("out"), at(7, 108), lowPick, highPick);
    add(instructionLamp(bit), "lamp", name, at(8, 196));
    wire(out, instructionLamp(bit), "in");
    fetched.push(out);
  }
  const operand = (bit: number) => fetched[bit] ?? "";
  const op0 = fetched[dataBits] ?? "";
  const op1 = fetched[dataBits + 1] ?? "";

  const notOp1 = gate("not-op1", "NAND not op1", place(9, 0, 0), op1);
  const notOp0 = gate("not-op0", "NAND not op0", place(9, 1, 0), op0);
  const notJump = gate("not-jmp", "NAND not JMP", place(10, 0, 144), op1, op0);
  const jump = gate("jmp", "NAND JMP", place(11, 0, 144), notJump);
  const notSub = gate("not-sub", "NAND not SUB", place(10, 1, 72), op1, notOp0);
  const sub = gate("sub", "NAND SUB", place(11, 1, 72), notSub);
  const keepA = gate(
    "keep-a",
    "NAND not LDA",
    place(10, 1, 216),
    notOp1,
    notOp0,
  );

  let carry = sub;
  for (let bit = 0; bit < dataBits; bit++) {
    const bandIndex = bandOf(bit);
    const at = (col: number, offset: number) => place(col, bandIndex, offset);
    const id = (part: string) => `alu${bit}${part}`;
    const label = (part: string) => `NAND ${bit}.${part}`;

    const masked = gate(id("m"), label("m"), at(9, 108), operand(bit), notJump);
    const kept = gate(id("k"), label("k"), at(10, 108), masked);
    const either = gate(id("x1"), label("x1"), at(11, 108), kept, sub);
    const left = gate(id("x2"), label("x2"), at(12, 36), kept, either);
    const right = gate(id("x3"), label("x3"), at(12, 180), sub, either);
    const b = gate(id("b"), label("b"), at(13, 108), left, right);
    const notA = gate(id("na"), label("na"), at(11, 0), `acc${bit}sq`, keepA);
    const a = gate(id("a"), label("a"), at(13, 0), notA);

    const result = fullAdder(builder, {
      id: (part) => id(`fa${part}`),
      label: (part) => label(`fa${part}`),
      at: (col, offset) => at(14 + col, offset + 20),
      a,
      b,
      carry,
    });
    carry = result.carry;

    const flop = flipFlop(builder, {
      id: (part) => `acc${bit}${part}`,
      label: (part) => `NAND A${bit}.${part}`,
      at: (col, offset) => at(19 + col, offset + 20),
      d: result.sum,
      hold,
      copy,
    });
    Object.assign(held, flop.held);
    add(accumulatorLamp(bit), "lamp", `A${bit}`, at(25.25, 76));
    wire(flop.q, accumulatorLamp(bit), "in");
  }

  const pc0 = select(0, true);
  const pc1 = select(1, true);
  const carried = gate("inc1", "NAND inc.1", place(12, 1, 108), pc1, pc0);
  const incLeft = gate("inc2", "NAND inc.2", place(13, 1, 36), pc1, carried);
  const incRight = gate("inc3", "NAND inc.3", place(13, 1, 180), pc0, carried);
  const incremented = [
    select(0, false),
    gate("inc4", "NAND inc.4", place(14, 1, 108), incLeft, incRight),
  ];

  for (let bit = 0; bit < pcBits; bit++) {
    const at = (col: number, offset: number) => place(col, bit, offset);
    const id = (part: string) => `pc${bit}${part}`;
    const label = (part: string) => `NAND PC${bit}.${part}`;

    const target = gate(id("j"), label("j"), at(15, 36), operand(bit), jump);
    const next = gate(
      id("i"),
      label("i"),
      at(15, 180),
      incremented[bit] ?? "",
      notJump,
    );
    const d = gate(id("d"), label("d"), at(16, 108), target, next);
    const flop = flipFlop(builder, {
      id,
      label,
      at: (col, offset) => at(16 + col, offset + 52),
      d,
      hold,
      copy,
    });
    Object.assign(held, flop.held);
    add(pcLamp(bit), "lamp", `PC${bit}`, at(22.25, 108));
    wire(flop.q, pcLamp(bit), "in");
  }

  const circuit = builder.layout();
  const switches = programSwitches(counter);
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

export const counter: Instruction[] = [
  { op: "LDA", operand: 0 },
  { op: "ADD", operand: 1 },
  { op: "JMP", operand: 1 },
  { op: "LDA", operand: 0 },
];

export function encode({ op, operand }: Instruction) {
  return (opcodes.indexOf(op) << dataBits) | (operand & 0b1111);
}

export function decode(word: number): Instruction {
  return {
    op: opcodes[(word >> dataBits) & 0b11] ?? "LDA",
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
}

export function execute(program: Instruction[], machine: Machine): Machine {
  const instruction = program[machine.pc];
  const pc = (machine.pc + 1) % words;
  if (!instruction) return { ...machine, pc };
  const { op, operand } = instruction;
  if (op === "JMP") return { ...machine, pc: operand % words };
  if (op === "LDA") return { pc, a: operand };
  if (op === "ADD") return { pc, a: (machine.a + operand) & 0b1111 };
  return { pc, a: (machine.a - operand) & 0b1111 };
}

export function clockIsHigh(signals: Signals) {
  return signals[clockTap] ?? false;
}
