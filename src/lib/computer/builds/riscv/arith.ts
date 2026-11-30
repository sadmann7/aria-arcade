import { column, defineChip } from "@/lib/computer/builds/builder";
import { fullAdderChip, mux8Chip } from "@/lib/computer/builds/chips";

import { bus, connectOut, gates } from "./gates";

export const width = 32;

function sum(index: number) {
  return `adder:s${index}`;
}

export const adder32Chip = defineChip("adder32", "32-bit adder", (chip) => {
  const a = bus(chip, "a", "A", width, "input", { x: 0, y: 0 });
  const b = bus(chip, "b", "B", width, "input", { x: 0, y: width * 40 + 40 });
  let carry = chip.add("cin", "input", "Carry in", {
    x: 0,
    y: width * 80 + 80,
  });
  for (let bit = 0; bit < width; bit++) {
    const id = `fa${bit}`;
    chip.chip(id, fullAdderChip, `Bit ${bit}`, { x: 2 * column, y: bit * 160 });
    chip.wire(a[bit] ?? "", id, "a");
    chip.wire(b[bit] ?? "", id, "b");
    chip.wire(carry, id, "cin");
    connectOut(chip, `s${bit}`, `S${bit}`, `${id}:sum`, {
      x: 4 * column,
      y: bit * 160,
    });
    carry = `${id}:cout`;
  }
  connectOut(chip, "cout", "Carry out", carry, {
    x: 4 * column,
    y: width * 160,
  });
});

// Shifts left by default; for a right shift it reverses the word, shifts left
// and reverses back, filling with the sign bit for `sra`.
export const shifterChip = defineChip("shifter", "Barrel shifter", (chip) => {
  const { not, and, pick } = gates(chip);
  const a = bus(chip, "a", "A", width, "input", { x: 0, y: 0 });
  const amount = bus(chip, "s", "S", 5, "input", { x: 0, y: width * 40 + 40 });
  const right = chip.add("right", "input", "Right", {
    x: 0,
    y: width * 40 + 280,
  });
  const arith = chip.add("arith", "input", "Arith", {
    x: 0,
    y: width * 40 + 320,
  });
  const notRight = not(right, { x: column, y: width * 40 + 280 });
  const fill = and(arith, a[width - 1] ?? "", {
    x: column,
    y: width * 40 + 320,
  });
  let level = a.map((bit, index) =>
    pick(bit, a[width - 1 - index] ?? "", right, notRight, {
      x: 2 * column,
      y: index * 160,
    }),
  );
  amount.forEach((select, stage) => {
    const selectNot = not(select, { x: (3 + stage * 2) * column, y: -120 });
    const distance = 2 ** stage;
    level = level.map((bit, index) =>
      pick(
        bit,
        index >= distance ? (level[index - distance] ?? "") : fill,
        select,
        selectNot,
        { x: (3 + stage * 2) * column, y: index * 160 },
      ),
    );
  });
  level.forEach((_, index) => {
    const out = pick(
      level[index] ?? "",
      level[width - 1 - index] ?? "",
      right,
      notRight,
      { x: 14 * column, y: index * 160 },
    );
    connectOut(chip, `y${index}`, `Y${index}`, out, {
      x: 16 * column,
      y: index * 160,
    });
  });
});

// funct3 picks the result: add or sub, shift left, set if less than (signed
// and unsigned), xor, shift right, or, and. The flags compare A and B for
// branches when `sub` is on.
export const aluChip = defineChip("alu32", "ALU", (chip) => {
  const { not, and, or, xor, andNot, orAll } = gates(chip);
  const a = bus(chip, "a", "A", width, "input", { x: 0, y: 0 });
  const b = bus(chip, "b", "B", width, "input", { x: 0, y: width * 40 + 40 });
  const top = width * 80 + 80;
  const f = bus(chip, "f", "funct3.", 3, "input", { x: 0, y: top });
  const sub = chip.add("sub", "input", "Subtract", { x: 0, y: top + 160 });
  const arith = chip.add("arith", "input", "Arith", { x: 0, y: top + 200 });

  const flipped = b.map((bit, index) =>
    xor(bit, sub, { x: column, y: index * 120 }),
  );
  chip.chip("adder", adder32Chip, "32-bit adder", { x: 3 * column, y: 0 });
  a.forEach((bit, index) => chip.wire(bit, "adder", `a${index}`));
  flipped.forEach((bit, index) => chip.wire(bit, "adder", `b${index}`));
  chip.wire(sub, "adder", "cin");

  chip.chip("shift", shifterChip, "Barrel shifter", { x: 3 * column, y: 3000 });
  a.forEach((bit, index) => chip.wire(bit, "shift", `a${index}`));
  for (let bit = 0; bit < 5; bit++) chip.wire(b[bit] ?? "", "shift", `s${bit}`);
  chip.wire(f[2] ?? "", "shift", "right");
  chip.wire(arith, "shift", "arith");

  const sign = sum(width - 1);
  const topA = a[width - 1] ?? "";
  const topB = flipped[width - 1] ?? "";
  const sameSigns = not(xor(topA, topB, { x: 5 * column, y: -400 }), {
    x: 6 * column,
    y: -400,
  });
  const flippedSign = xor(sign, topA, { x: 5 * column, y: -300 });
  const overflow = and(sameSigns, flippedSign, { x: 6 * column, y: -300 });
  const less = xor(sign, overflow, { x: 7 * column, y: -350 });
  const lessUnsigned = not("adder:cout", { x: 7 * column, y: -250 });
  const nonzero =
    orAll(
      Array.from({ length: width }, (_, index) => sum(index)),
      { x: 5 * column, y: -2000 },
    ) ?? "";
  const zero = not(nonzero, { x: 9 * column, y: -1000 });

  const fn = f.map((bit, index) =>
    not(bit, { x: 8 * column, y: top + index * 60 }),
  );
  for (let bit = 0; bit < width; bit++) {
    const id = `out${bit}`;
    chip.chip(id, mux8Chip, `Result ${bit}`, { x: 9 * column, y: bit * 200 });
    const ai = a[bit] ?? "";
    const bi = b[bit] ?? "";
    const inputs = [
      sum(bit),
      `shift:y${bit}`,
      bit === 0 ? less : undefined,
      bit === 0 ? lessUnsigned : undefined,
      xor(ai, bi, { x: 8 * column, y: bit * 200 }),
      `shift:y${bit}`,
      or(ai, bi, { x: 8 * column, y: bit * 200 + 60 }),
      not(andNot(ai, bi, { x: 8 * column, y: bit * 200 + 120 }), {
        x: 8.5 * column,
        y: bit * 200 + 120,
      }),
    ];
    inputs.forEach((input, index) => {
      if (input) chip.wire(input, id, `i${index}`);
    });
    for (let select = 0; select < 3; select++) {
      chip.wire(f[select] ?? "", id, `s${select}`);
      chip.wire(fn[select] ?? "", id, `s${select}n`);
    }
    connectOut(chip, `r${bit}`, `R${bit}`, `${id}:out`, {
      x: 11 * column,
      y: bit * 200,
    });
  }
  connectOut(chip, "eq", "Equal", zero, { x: 11 * column, y: width * 200 });
  connectOut(chip, "lt", "Less", less, { x: 11 * column, y: width * 200 + 40 });
  connectOut(chip, "ltu", "Less unsigned", lessUnsigned, {
    x: 11 * column,
    y: width * 200 + 80,
  });
});
