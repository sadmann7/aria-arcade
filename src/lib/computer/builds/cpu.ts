import type { Layout, Point, Signals } from "@/lib/circuit/circuit";

import { type Builder, createBuilder, defineChip } from "@/lib/builds/builder";
import {
  flipFlopChip,
  fullAdderChip,
  mux4Chip,
  mux8Chip,
  pickChip,
} from "@/lib/builds/chips";
import { nand } from "@/lib/builds/parts";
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
  return `ram/cell${word}${bit}/lamp`;
}

function bitName(bit: number) {
  return bit < dataBits ? `n${bit}` : `op${bit - dataBits}`;
}

function ring(index: number) {
  return `ring${index}`;
}

// An even stage of the ring, so the clock rests low while it's off.
export const clockTap = `clock/${ring(ringLength - 1)}`;

const column = 128;

function inputs(chip: Builder, pins: [string, string][], x = 0) {
  return pins.map(([id, label], index) =>
    chip.add(id, "input", label, { x, y: index * 72 }),
  );
}

function outputs(chip: Builder, pins: [string, string, string][], x: number) {
  pins.forEach(([id, label, source], index) => {
    chip.add(id, "output", label, { x, y: index * 72 });
    chip.wire(source, id, "in");
  });
}

function gateIn(chip: Builder) {
  return (id: string, at: Point, a: string, b: string = a) =>
    nand(chip, id, `NAND ${id}`, at, a, b);
}

function andIn(chip: Builder) {
  const gate = gateIn(chip);
  return (id: string, at: Point, a: string, b: string) =>
    gate(id, { x: at.x + column, y: at.y }, gate(`${id}n`, at, a, b));
}

const clockChip = defineChip("clock", "Clock", (chip) => {
  const gate = gateIn(chip);
  const [on = ""] = inputs(chip, [["on", "On"]]);
  for (let index = 1; index <= ringLength; index++) {
    chip.add(ring(index), "nand", `NAND ring.${index}`, {
      x: index * column,
      y: 160,
    });
  }
  chip.wire(on, ring(1), "a");
  chip.wire(ring(ringLength), ring(1), "b");
  for (let index = 2; index <= ringLength; index++) {
    chip.wire(ring(index - 1), ring(index), "a");
    chip.wire(ring(index - 1), ring(index), "b");
  }
  const tap = ring(ringLength - 1);
  const hold = gate("hold-gate", { x: (ringLength - 1) * column, y: 320 }, tap);
  const copy = gate("copy-gate", { x: ringLength * column, y: 320 }, hold);
  outputs(
    chip,
    [
      ["tick", "Tick", tap],
      ["hold", "Hold", hold],
      ["copy", "Copy", copy],
    ],
    (ringLength + 2) * column,
  );
});

const decoderChip = defineChip("decoder", "Decoder", (chip) => {
  const gate = gateIn(chip);
  const and = andIn(chip);
  const [op0 = "", op1 = "", op2 = "", zero = ""] = inputs(chip, [
    ["op0", "op0"],
    ["op1", "op1"],
    ["op2", "op2"],
    ["zero", "Zero"],
  ]);
  const at = (col: number, row: number) => ({ x: col * column, y: row * 72 });
  const notOp0 = gate("not-op0", at(1, 0), op0);
  const notOp1 = gate("not-op1", at(1, 1), op1);
  const notOp2 = gate("not-op2", at(1, 2), op2);
  const keepA = gate("keep-a", at(2, 0), notOp1, notOp0);
  const late = gate("late", at(2, 2), notOp0, notOp2);
  const notLate = gate("not-late", at(3, 2), late);
  const passB = gate("pass-b", at(3, 1), op1, late);
  const sub = and("sub", at(4, 2), op1, notLate);
  const jumps = and("jumps", at(2, 4), op1, op0);
  const firstStore = and("store1", at(2, 6), op1, notOp0);
  const store = and("store", at(4, 6), firstStore, op2);
  const allowed = gate("allowed", at(2, 5), op2, zero);
  const take = and("take", at(4, 4), jumps, allowed);
  outputs(
    chip,
    [
      ["keep-a-out", "Keep A", keepA],
      ["pass-b-out", "Pass B", passB],
      ["sub-out", "SUB", sub],
      ["op2n", "op2 not", notOp2],
      ["take-out", "Jump", take],
      ["take-not", "Jump not", `${take}n`],
      ["store-out", "STA", store],
    ],
    7 * column,
  );
});

const zeroChip = defineChip("zero", "Zero test", (chip) => {
  const and = andIn(chip);
  const [q0 = "", q1 = "", q2 = "", q3 = ""] = inputs(chip, [
    ["qn0", "A0 not"],
    ["qn1", "A1 not"],
    ["qn2", "A2 not"],
    ["qn3", "A3 not"],
  ]);
  const low = and("zero01", { x: column, y: 36 }, q0, q1);
  const high = and("zero23", { x: column, y: 180 }, q2, q3);
  const zero = and("zero", { x: 3 * column, y: 108 }, low, high);
  outputs(chip, [["out", "Zero", zero]], 5 * column);
});

const aluChip = defineChip("alu-slice", "ALU slice", (chip) => {
  const gate = gateIn(chip);
  const and = andIn(chip);
  const [
    n = "",
    m = "",
    op2 = "",
    op2n = "",
    passB = "",
    sub = "",
    a = "",
    keepA = "",
    cin = "",
  ] = inputs(chip, [
    ["n", "Operand"],
    ["m", "Memory"],
    ["op2", "op2"],
    ["op2n", "op2 not"],
    ["pass-b", "Pass B"],
    ["sub", "SUB"],
    ["a", "A"],
    ["keep-a", "Keep A"],
    ["cin", "Carry in"],
  ]);
  chip.chip("src", pickChip, "Operand or memory", { x: column, y: 0 });
  chip.wire(n, "src", "low");
  chip.wire(m, "src", "high");
  chip.wire(op2, "src", "sel");
  chip.wire(op2n, "src", "seln");
  const masked = gate("m-gate", { x: 3 * column, y: 72 }, "src:out", passB);
  const kept = gate("k", { x: 4 * column, y: 72 }, masked);
  const either = gate("x1", { x: 5 * column, y: 144 }, kept, sub);
  const left = gate("x2", { x: 6 * column, y: 72 }, kept, either);
  const right = gate("x3", { x: 6 * column, y: 216 }, sub, either);
  const b = gate("b", { x: 7 * column, y: 144 }, left, right);
  const kept2 = and("a-gate", { x: 5 * column, y: 432 }, a, keepA);
  chip.chip("adder", fullAdderChip, "Full adder", { x: 8 * column, y: 216 });
  chip.wire(kept2, "adder", "a");
  chip.wire(b, "adder", "b");
  chip.wire(cin, "adder", "cin");
  outputs(
    chip,
    [
      ["sum", "Sum", "adder:sum"],
      ["cout", "Carry out", "adder:cout"],
    ],
    10 * column,
  );
});

const incrementerChip = defineChip("incrementer", "Incrementer", (chip) => {
  const gate = gateIn(chip);
  const [q0 = "", q0n = "", q1 = "", q2 = ""] = inputs(chip, [
    ["q0", "PC0"],
    ["q0n", "PC0 not"],
    ["q1", "PC1"],
    ["q2", "PC2"],
  ]);
  const xor = (name: string, row: number, x: string, y: string) => {
    const both = gate(`${name}1`, { x: column, y: row + 72 }, x, y);
    const left = gate(`${name}2`, { x: 2 * column, y: row }, x, both);
    const right = gate(`${name}3`, { x: 2 * column, y: row + 144 }, y, both);
    return {
      both,
      sum: gate(name, { x: 3 * column, y: row + 72 }, left, right),
    };
  };
  const first = xor("inc1", 0, q1, q0);
  const carried = gate("carry", { x: 2 * column, y: 288 }, first.both);
  const second = xor("inc2", 288, q2, carried);
  outputs(
    chip,
    [
      ["i0", "PC0 + 1", q0n],
      ["i1", "PC1 + 1", first.sum],
      ["i2", "PC2 + 1", second.sum],
    ],
    5 * column,
  );
});

const ramCellChip = defineChip("ram-cell", "Memory cell", (chip) => {
  const gate = gateIn(chip);
  const [d = "", dn = "", write = ""] = inputs(chip, [
    ["d", "D"],
    ["dn", "D not"],
    ["write", "Write"],
  ]);
  const set = gate("s", { x: column, y: 0 }, d, write);
  const reset = gate("r", { x: column, y: 144 }, dn, write);
  chip.add("q-gate", "nand", "NAND q", { x: 2 * column, y: 0 });
  chip.add("qn-gate", "nand", "NAND q not", { x: 2 * column, y: 144 });
  chip.wire(set, "q-gate", "a");
  chip.wire("qn-gate", "q-gate", "b");
  chip.wire(reset, "qn-gate", "a");
  chip.wire("q-gate", "qn-gate", "b");
  chip.hold({ "q-gate": false, "qn-gate": true });
  chip.add("lamp", "lamp", "Bit", { x: 3 * column, y: 160 });
  chip.wire("q-gate", "lamp", "in");
  outputs(chip, [["q", "Q", "q-gate"]], 4 * column);
});

const ramEnableChip = defineChip("ram-enable", "Write select", (chip) => {
  const gate = gateIn(chip);
  const and = andIn(chip);
  const [n0 = "", n1 = "", store = "", hold = ""] = inputs(chip, [
    ["n0", "n0"],
    ["n1", "n1"],
    ["store", "STA"],
    ["hold", "Hold"],
  ]);
  const notN0 = gate("n0-not", { x: column, y: 0 }, n0);
  const notN1 = gate("n1-not", { x: column, y: 144 }, n1);
  const rows = [notN1, n1].map((row, high) =>
    and(`row${high}`, { x: 2 * column, y: high * 144 + 288 }, store, row),
  );
  const writes = Array.from({ length: ramWords }, (_, word) => {
    const row = rows[word >> 1] ?? "";
    const picked = word & 1 ? n0 : notN0;
    const at = { x: 4 * column, y: word * 144 };
    const chosen = and(`word${word}`, at, row, picked);
    // The clock closes the write before A can change on the next edge.
    return and(`write${word}`, { x: 6 * column, y: word * 144 }, chosen, hold);
  });
  outputs(
    chip,
    [
      ...writes.map((write, word): [string, string, string] => [
        `w${word}`,
        `Write ${word}`,
        write,
      ]),
      ["n0n", "n0 not", notN0],
      ["n1n", "n1 not", notN1],
    ],
    8 * column,
  );
});

const ramChip = defineChip("ram", "RAM", (chip) => {
  const pins = inputs(chip, [
    ...Array.from({ length: dataBits }, (_, bit): [string, string] => [
      `d${bit}`,
      `A${bit}`,
    ]),
    ...Array.from({ length: dataBits }, (_, bit): [string, string] => [
      `dn${bit}`,
      `A${bit} not`,
    ]),
    ["n0", "n0"],
    ["n1", "n1"],
    ["store", "STA"],
    ["hold", "Hold"],
  ]);
  const pin = (index: number) => pins[index] ?? "";
  chip.chip("enable", ramEnableChip, "Write select", { x: column * 1.5, y: 0 });
  for (const [index, name] of ["n0", "n1", "store", "hold"].entries()) {
    chip.wire(pin(2 * dataBits + index), "enable", name);
  }
  for (let bit = 0; bit < dataBits; bit++) {
    const cells = Array.from({ length: ramWords }, (_, word) => {
      const id = `cell${word}${bit}`;
      chip.chip(id, ramCellChip, `M${word}.${bit}`, {
        x: column * (4 + 1.5 * word),
        y: bit * 180,
      });
      chip.wire(pin(bit), id, "d");
      chip.wire(pin(dataBits + bit), id, "dn");
      chip.wire(`enable:w${word}`, id, "write");
      return `${id}:q`;
    });
    const read = `read${bit}`;
    chip.chip(read, mux4Chip, `Read ${bit}`, {
      x: column * 10.5,
      y: bit * 220,
    });
    cells.forEach((cell, word) => chip.wire(cell, read, `i${word}`));
    chip.wire(pin(2 * dataBits), read, "s0");
    chip.wire("enable:n0n", read, "s0n");
    chip.wire(pin(2 * dataBits + 1), read, "s1");
    chip.wire("enable:n1n", read, "s1n");
    chip.add(`m${bit}`, "output", `M${bit}`, {
      x: column * 12.5,
      y: bit * 220 + 40,
    });
    chip.wire(`${read}:out`, `m${bit}`, "in");
  }
});

const programTop = 120;

const bitColumn = 168;

// Each row of switches is one instruction, written with op2 on the left and
// n0 on the right, and each column feeds the ROM chip under it.
function columnOf(bit: number) {
  return wordBits - 1 - bit;
}

const right = wordBits * bitColumn + 120;

function operand(bit: number) {
  return `rom${bit}:out`;
}

function op(bit: number) {
  return `rom${dataBits + bit}:out`;
}

export function simpleCpu(): Layout {
  const builder = createBuilder();
  const { add, wire } = builder;
  const place = (
    id: string,
    chip: Parameters<Builder["chip"]>[1],
    label: string,
    point: Point,
  ) => builder.chip(id, chip, label, point);

  add(clockOn, "switch", "Clock on", { x: 0, y: 0 });
  place("clock", clockChip, "Clock", { x: 140, y: 0 });
  wire(clockOn, "clock", "on");
  add(clockLamp, "lamp", "Clock", { x: 340, y: 20 });
  wire("clock:tick", clockLamp, "in");
  const hold = "clock:hold";
  const copy = "clock:copy";

  for (let bit = 0; bit < wordBits; bit++) {
    const name = bitName(bit);
    for (let word = 0; word < words; word++) {
      add(programSwitch(word, bit), "switch", `${word} ${name}`, {
        x: columnOf(bit) * bitColumn,
        y: programTop + word * 72,
      });
      wire(programSwitch(word, bit), `rom${bit}`, `i${word}`);
    }
    place(`rom${bit}`, mux8Chip, `Program ${name}`, {
      x: columnOf(bit) * bitColumn,
      y: programTop + words * 72 + 40,
    });
    for (let level = 0; level < pcBits; level++) {
      wire(`pc${level}-flop:q`, `rom${bit}`, `s${level}`);
      wire(`pc${level}-flop:qn`, `rom${bit}`, `s${level}n`);
    }
    add(instructionLamp(bit), "lamp", name, {
      x: columnOf(bit) * bitColumn + 36,
      y: programTop + words * 72 + 380,
    });
    wire(`rom${bit}:out`, instructionLamp(bit), "in");
  }

  place("decoder", decoderChip, "Decoder", { x: right, y: programTop });
  wire(op(0), "decoder", "op0");
  wire(op(1), "decoder", "op1");
  wire(op(2), "decoder", "op2");
  wire("zero:out", "decoder", "zero");

  place("zero", zeroChip, "Zero test", { x: right + 840, y: 560 });
  add(zeroLamp, "lamp", "Zero", { x: right + 1040, y: 580 });
  wire("zero:out", zeroLamp, "in");

  place("inc", incrementerChip, "Incrementer", {
    x: right,
    y: programTop + 260,
  });
  for (const [pin, source] of [
    ["q0", "pc0-flop:q"],
    ["q0n", "pc0-flop:qn"],
    ["q1", "pc1-flop:q"],
    ["q2", "pc2-flop:q"],
  ] as const) {
    wire(source, "inc", pin);
  }

  for (let bit = 0; bit < pcBits; bit++) {
    const next = `next${bit}`;
    place(next, pickChip, `Next PC${bit}`, {
      x: right + 260,
      y: programTop + bit * 140,
    });
    wire(`inc:i${bit}`, next, "low");
    wire(operand(bit), next, "high");
    wire("decoder:take-out", next, "sel");
    wire("decoder:take-not", next, "seln");
    place(`pc${bit}-flop`, flipFlopChip, `PC${bit}`, {
      x: right + 480,
      y: programTop + bit * 140,
    });
    wire(`${next}:out`, `pc${bit}-flop`, "d");
    wire(hold, `pc${bit}-flop`, "hold");
    wire(copy, `pc${bit}-flop`, "copy");
    add(pcLamp(bit), "lamp", `PC${bit}`, {
      x: right + 680,
      y: programTop + bit * 140 + 10,
    });
    wire(`pc${bit}-flop:q`, pcLamp(bit), "in");
  }

  for (let bit = 0; bit < dataBits; bit++) {
    const alu = `alu${bit}`;
    const acc = `acc${bit}-flop`;
    place(alu, aluChip, `ALU ${bit}`, { x: right + 260, y: 560 + bit * 230 });
    wire(operand(bit), alu, "n");
    wire(`ram:m${bit}`, alu, "m");
    wire(op(2), alu, "op2");
    wire("decoder:op2n", alu, "op2n");
    wire("decoder:pass-b-out", alu, "pass-b");
    wire("decoder:sub-out", alu, "sub");
    wire(`${acc}:q`, alu, "a");
    wire("decoder:keep-a-out", alu, "keep-a");
    wire(bit === 0 ? "decoder:sub-out" : `alu${bit - 1}:cout`, alu, "cin");
    place(acc, flipFlopChip, `A${bit}`, {
      x: right + 480,
      y: 560 + bit * 230 + 40,
    });
    wire(`${alu}:sum`, acc, "d");
    wire(hold, acc, "hold");
    wire(copy, acc, "copy");
    add(accumulatorLamp(bit), "lamp", `A${bit}`, {
      x: right + 680,
      y: 560 + bit * 230 + 50,
    });
    wire(`${acc}:q`, accumulatorLamp(bit), "in");
    wire(`${acc}:qn`, "zero", `qn${bit}`);
    wire(`${acc}:q`, "ram", `d${bit}`);
    wire(`${acc}:qn`, "ram", `dn${bit}`);
  }

  place("ram", ramChip, "RAM", { x: right + 840, y: 760 });
  wire(operand(0), "ram", "n0");
  wire(operand(1), "ram", "n1");
  wire("decoder:store-out", "ram", "store");
  wire(hold, "ram", "hold");

  const circuit = builder.layout();
  const switches = programSwitches(sumDown);
  switches[clockOn] = true;
  return {
    ...circuit,
    switches,
    signals: powerOn(circuit, { ...switches, [clockOn]: false }),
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
