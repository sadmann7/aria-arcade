/**
 * An RV32I core with Zmmul's multiplies, built from NAND gates. It takes four
 * states: fetch puts PC on the memory address, execute decodes the word that
 * comes back and runs it, memory finishes a load, and multiply runs the
 * multiplier's 32 steps and writes the product. Memory sits outside the
 * gates and answers on clock edges, like synchronous RAM: see `machine.ts`.
 */
import type { Layout } from "@/lib/circuit/circuit";

import { column, createBuilder, defineChip } from "@/lib/builds/builder";
import { flipFlopChip } from "@/lib/builds/chips";
import { adder32Chip, aluChip } from "@/lib/builds/riscv/arith";
import { bus, connectOut, gates } from "@/lib/builds/riscv/gates";
import { multiplierChip } from "@/lib/builds/riscv/multiply";
import {
  decoderChip,
  immediateChip,
  loadUnitChip,
  register32Chip,
  registerFileChip,
  storeUnitChip,
} from "@/lib/builds/riscv/units";

const width = 32;

export const pick32Chip = defineChip("pick32", "Word pick", (chip) => {
  const { not, pick } = gates(chip);
  const low = bus(chip, "l", "0.", width, "input", { x: 0, y: 0 });
  const high = bus(chip, "h", "1.", width, "input", {
    x: 0,
    y: width * 40 + 40,
  });
  const select = chip.add("sel", "input", "Select", {
    x: 0,
    y: width * 80 + 80,
  });
  const selectNot = not(select, { x: column, y: width * 80 + 80 });
  for (let bit = 0; bit < width; bit++) {
    const out = pick(low[bit] ?? "", high[bit] ?? "", select, selectNot, {
      x: 2 * column,
      y: bit * 160,
    });
    connectOut(chip, `y${bit}`, `Y${bit}`, out, {
      x: 4 * column,
      y: bit * 160,
    });
  }
});

export const mask32Chip = defineChip("mask32", "Word mask", (chip) => {
  const { and } = gates(chip);
  const a = bus(chip, "a", "A", width, "input", { x: 0, y: 0 });
  const enable = chip.add("en", "input", "Pass", { x: 0, y: width * 40 + 40 });
  for (let bit = 0; bit < width; bit++) {
    connectOut(
      chip,
      `y${bit}`,
      `Y${bit}`,
      and(a[bit] ?? "", enable, { x: column, y: bit * 80 }),
      {
        x: 3 * column,
        y: bit * 80,
      },
    );
  }
});

export const plus4Chip = defineChip("plus4", "Plus 4", (chip) => {
  const { not, and, xor } = gates(chip);
  const p = bus(chip, "p", "PC", width, "input", { x: 0, y: 0 });
  connectOut(chip, "y0", "Y0", p[0] ?? "", { x: 4 * column, y: 0 });
  connectOut(chip, "y1", "Y1", p[1] ?? "", { x: 4 * column, y: 160 });
  connectOut(chip, "y2", "Y2", not(p[2] ?? "", { x: column, y: 320 }), {
    x: 4 * column,
    y: 320,
  });
  let carry = p[2] ?? "";
  for (let bit = 3; bit < width; bit++) {
    const at = { x: column, y: bit * 160 };
    connectOut(chip, `y${bit}`, `Y${bit}`, xor(p[bit] ?? "", carry, at), {
      x: 4 * column,
      y: bit * 160,
    });
    carry = and(p[bit] ?? "", carry, { x: 2.5 * column, y: bit * 160 + 80 });
  }
});

export const clockPin = "clk";

export function readDataSwitch(bit: number) {
  return `rdata${bit}`;
}

export function addressLamp(bit: number) {
  return `addr${bit}`;
}

export function writeDataLamp(bit: number) {
  return `wdata${bit}`;
}

export function maskLamp(lane: number) {
  return `mask${lane}`;
}

export function registerBit(register: number, bit: number) {
  return `regs/x${register}/bit${bit}/sq`;
}

export function pcBit(bit: number) {
  return `pc/bit${bit}/sq`;
}

export const executeState = "state-e/sq";

export const memoryState = "state-m/sq";

export const multiplyState = "state-x/sq";

function wireWord(
  chip: ReturnType<typeof createBuilder>,
  from: (bit: number) => string,
  to: string,
  pin: string,
  count = width,
) {
  for (let bit = 0; bit < count; bit++)
    chip.wire(from(bit), to, `${pin}${bit}`);
}

function row(index: number) {
  return index * 1500;
}

function ins(bit: number) {
  return `instruction:y${bit}`;
}

function control(name: string) {
  return `decoder:${name}-out`;
}

function immediate(bit: number) {
  return `imm:imm${bit}`;
}

function pc(bit: number) {
  return `pc:q${bit}`;
}

function result(bit: number) {
  return `alu:r${bit}`;
}

export function riscvCore(): Layout {
  const builder = createBuilder();
  const { add, wire } = builder;
  const { not, and, or, xor, pick, andAll, orAll } = gates(builder);

  add(clockPin, "switch", "Clock", { x: 0, y: -400 });
  for (let bit = 0; bit < width; bit++) {
    add(readDataSwitch(bit), "switch", `Read ${bit}`, { x: 0, y: bit * 70 });
  }
  const hold = not(clockPin, { x: column, y: -400 }, "clk-hold");
  const copy = not(hold, { x: 2 * column, y: -400 }, "clk-copy");

  const states = [
    ["state-e", "Execute"],
    ["state-m", "Memory"],
    ["state-x", "Multiply"],
  ];
  states.forEach(([state = "", label = ""], index) => {
    builder.chip(state, flipFlopChip, label, {
      x: 3 * column,
      y: -600 + index * 200,
    });
    wire(hold, state, "hold");
    wire(copy, state, "copy");
  });
  const execute = "state-e:q";
  const memory = "state-m:q";
  const multiplying = "state-x:q";
  const fetch = andAll(
    ["state-e:qn", "state-m:qn", "state-x:qn"],
    { x: 5 * column, y: -500 },
    "fetch",
  );
  wire(fetch, "state-e", "d");

  builder.chip("ir", register32Chip, "Instruction", {
    x: 2 * column,
    y: row(0),
  });
  wireWord(builder, readDataSwitch, "ir", "d");
  wire(execute, "ir", "en");
  wire(clockPin, "ir", "clk");

  builder.chip("instruction", pick32Chip, "Instruction pick", {
    x: 4 * column,
    y: row(0),
  });
  wireWord(builder, readDataSwitch, "instruction", "l");
  wireWord(builder, (bit) => `ir:q${bit}`, "instruction", "h");
  wire(
    or(memory, multiplying, { x: 3 * column, y: row(0) - 200 }, "held"),
    "instruction",
    "sel",
  );

  builder.chip("decoder", decoderChip, "Decoder", { x: 6 * column, y: row(0) });
  for (let bit = 0; bit < 5; bit++) wire(ins(bit + 2), "decoder", `o${bit}`);
  for (let bit = 0; bit < 3; bit++) wire(ins(bit + 12), "decoder", `f${bit}`);
  wire(ins(30), "decoder", "alt");
  wire(ins(25), "decoder", "m");

  const isLoad = control("load");
  const isMultiply = control("mul");
  const done = "multiplier:done";
  const finishing = and(
    multiplying,
    done,
    { x: 7 * column, y: -200 },
    "finish",
  );
  const toMultiply = and(
    execute,
    isMultiply,
    { x: 5 * column, y: -200 },
    "to-multiply",
  );
  wire(
    or(
      toMultiply,
      and(multiplying, not(done, { x: 5 * column, y: -100 }), {
        x: 5.5 * column,
        y: -100,
      }),
      { x: 6 * column, y: -200 },
    ),
    "state-x",
    "d",
  );
  wire(
    and(execute, isLoad, { x: 5 * column, y: -400 }, "to-memory"),
    "state-m",
    "d",
  );

  builder.chip("imm", immediateChip, "Immediate", { x: 6 * column, y: row(1) });
  wireWord(builder, ins, "imm", "i");
  for (const format of ["I", "S", "B", "U", "J"])
    wire(control(`f${format}`), "imm", `f${format}`);

  builder.chip("regs", registerFileChip, "Registers", {
    x: 10 * column,
    y: row(0),
  });
  for (let bit = 0; bit < 5; bit++) {
    wire(ins(7 + bit), "regs", `rd${bit}`);
    wire(ins(15 + bit), "regs", `ra${bit}`);
    wire(ins(20 + bit), "regs", `rb${bit}`);
  }
  wire(clockPin, "regs", "clk");
  const writes =
    orAll(
      [
        and(execute, control("writes"), { x: 8 * column, y: -600 }),
        memory,
        finishing,
      ],
      { x: 9 * column, y: -600 },
      "reg-write",
    ) ?? "";
  wire(writes, "regs", "we");

  builder.chip("pc", register32Chip, "PC", { x: 2 * column, y: row(2) });
  wire(clockPin, "pc", "clk");
  const pcWrite =
    orAll(
      [
        and(
          execute,
          not(or(isLoad, isMultiply, { x: 7.5 * column, y: -500 }), {
            x: 8 * column,
            y: -500,
          }),
          { x: 8.5 * column, y: -500 },
        ),
        memory,
        finishing,
      ],
      { x: 9 * column, y: -500 },
      "pc-write",
    ) ?? "";
  wire(pcWrite, "pc", "en");

  builder.chip("a-pick", pick32Chip, "A source", { x: 14 * column, y: row(0) });
  wireWord(builder, (bit) => `regs:a${bit}`, "a-pick", "l");
  wireWord(builder, pc, "a-pick", "h");
  wire(control("a-pc"), "a-pick", "sel");
  builder.chip("a-mask", mask32Chip, "A or zero", {
    x: 16 * column,
    y: row(0),
  });
  wireWord(builder, (bit) => `a-pick:y${bit}`, "a-mask", "a");
  wire(
    not(control("a-zero"), { x: 15 * column, y: -400 }, "a-live"),
    "a-mask",
    "en",
  );

  builder.chip("b-pick", pick32Chip, "B source", { x: 14 * column, y: row(1) });
  wireWord(builder, (bit) => `regs:b${bit}`, "b-pick", "l");
  wireWord(builder, immediate, "b-pick", "h");
  wire(control("b-imm"), "b-pick", "sel");

  builder.chip("alu", aluChip, "ALU", { x: 18 * column, y: row(0) });
  wireWord(builder, (bit) => `a-mask:y${bit}`, "alu", "a");
  wireWord(builder, (bit) => `b-pick:y${bit}`, "alu", "b");
  for (let bit = 0; bit < 3; bit++)
    wire(control(`alu${bit}`), "alu", `f${bit}`);
  wire(control("sub"), "alu", "sub");
  wire(control("arith"), "alu", "arith");

  const [f0 = "", f1 = "", f2 = ""] = [12, 13, 14].map(ins);
  const less = pick(
    "alu:lt",
    "alu:ltu",
    f1,
    not(f1, { x: 20 * column, y: -600 }),
    { x: 21 * column, y: -600 },
    "cond-less",
  );
  const compared = pick(
    "alu:eq",
    less,
    f2,
    not(f2, { x: 20 * column, y: -500 }),
    { x: 22 * column, y: -600 },
    "cond-pick",
  );
  const taken = and(
    control("branch"),
    xor(compared, f0, { x: 23 * column, y: -600 }),
    { x: 24 * column, y: -600 },
    "taken",
  );
  const jumps = or(taken, control("jal"), { x: 25 * column, y: -600 }, "jumps");

  builder.chip("plus4", plus4Chip, "PC + 4", { x: 4 * column, y: row(2) });
  wireWord(builder, pc, "plus4", "p");
  builder.chip("target", adder32Chip, "PC + imm", { x: 6 * column, y: row(2) });
  wireWord(builder, pc, "target", "a");
  wireWord(builder, immediate, "target", "b");

  builder.chip("next-jump", pick32Chip, "Jump or next", {
    x: 8 * column,
    y: row(2),
  });
  wireWord(builder, (bit) => `plus4:y${bit}`, "next-jump", "l");
  wireWord(builder, (bit) => `target:s${bit}`, "next-jump", "h");
  wire(jumps, "next-jump", "sel");
  builder.chip("next-pc", pick32Chip, "Next PC", { x: 10 * column, y: row(2) });
  wireWord(builder, (bit) => `next-jump:y${bit}`, "next-pc", "l");
  for (let bit = 1; bit < width; bit++) wire(result(bit), "next-pc", `h${bit}`);
  wire(control("jalr"), "next-pc", "sel");
  wireWord(builder, (bit) => `next-pc:y${bit}`, "pc", "d");

  builder.chip("load", loadUnitChip, "Load unit", {
    x: 20 * column,
    y: row(1),
  });
  wireWord(builder, readDataSwitch, "load", "w");
  wire(result(0), "load", "a0");
  wire(result(1), "load", "a1");
  wire(f0, "load", "f0");
  wire(f1, "load", "f1");
  wire(f2, "load", "f2");

  builder.chip("link-pick", pick32Chip, "Result or link", {
    x: 22 * column,
    y: row(0),
  });
  wireWord(builder, result, "link-pick", "l");
  wireWord(builder, (bit) => `plus4:y${bit}`, "link-pick", "h");
  wire(control("link"), "link-pick", "sel");
  builder.chip("writeback", pick32Chip, "Write back", {
    x: 24 * column,
    y: row(0),
  });
  wireWord(builder, (bit) => `link-pick:y${bit}`, "writeback", "l");
  wireWord(builder, (bit) => `load:r${bit}`, "writeback", "h");
  wire(memory, "writeback", "sel");

  builder.chip("multiplier", multiplierChip, "Multiplier", {
    x: 18 * column,
    y: row(3),
  });
  wireWord(builder, (bit) => `regs:a${bit}`, "multiplier", "a");
  wireWord(builder, (bit) => `regs:b${bit}`, "multiplier", "b");
  wire(toMultiply, "multiplier", "start");
  wire(multiplying, "multiplier", "run");
  wire(f0, "multiplier", "f0");
  wire(f1, "multiplier", "f1");
  wire(clockPin, "multiplier", "clk");
  builder.chip("product", pick32Chip, "Result or product", {
    x: 26 * column,
    y: row(0),
  });
  wireWord(builder, (bit) => `writeback:y${bit}`, "product", "l");
  wireWord(builder, (bit) => `multiplier:y${bit}`, "product", "h");
  wire(multiplying, "product", "sel");
  wireWord(builder, (bit) => `product:y${bit}`, "regs", "wd");

  builder.chip("store", storeUnitChip, "Store unit", {
    x: 20 * column,
    y: row(2),
  });
  wireWord(builder, (bit) => `regs:b${bit}`, "store", "v");
  wire(result(0), "store", "a0");
  wire(result(1), "store", "a1");
  wire(f0, "store", "f0");
  wire(f1, "store", "f1");
  wire(
    and(execute, control("store"), { x: 19 * column, y: -400 }, "storing"),
    "store",
    "en",
  );

  builder.chip("address", pick32Chip, "Address", { x: 22 * column, y: row(2) });
  wireWord(builder, result, "address", "l");
  wireWord(builder, pc, "address", "h");
  wire(fetch, "address", "sel");

  for (let bit = 0; bit < width; bit++) {
    add(addressLamp(bit), "lamp", `Addr ${bit}`, {
      x: 26 * column,
      y: bit * 70,
    });
    wire(`address:y${bit}`, addressLamp(bit), "in");
    add(writeDataLamp(bit), "lamp", `Write ${bit}`, {
      x: 27 * column,
      y: bit * 70,
    });
    wire(`store:wd${bit}`, writeDataLamp(bit), "in");
  }
  for (let lane = 0; lane < 4; lane++) {
    add(maskLamp(lane), "lamp", `Mask ${lane}`, {
      x: 28 * column,
      y: lane * 70,
    });
    wire(`store:m${lane}`, maskLamp(lane), "in");
  }
  return builder.layout();
}
