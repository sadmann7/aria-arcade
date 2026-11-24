/**
 * Zmmul's multiplies by shift and add, one bit of the multiplier a clock
 * cycle. `start` loads B into the low half of a 64-bit product and clears
 * the high half. Each cycle with `run` on adds A to the high half when the
 * product's low bit is set, in 33 bits, and shifts the 65 bits right by
 * one. After 32 steps `done` turns on and Y holds the word funct3 asks for.
 * For `mulh` and `mulhsu` the high half and A are signed, and for `mulh` the
 * last step subtracts, since B's top bit weighs -2^31.
 */
import { column, defineChip } from "@/lib/builds/builder";
import { flipFlopChip } from "@/lib/builds/chips";
import { adder32Chip } from "@/lib/builds/riscv/arith";
import { bus, connectOut, gates } from "@/lib/builds/riscv/gates";
import { register32Chip } from "@/lib/builds/riscv/units";

const width = 32;
const counterBits = 6;

function at(x: number, y: number) {
  return { x: x * column, y };
}

export const multiplierChip = defineChip("multiplier", "Multiplier", (chip) => {
  const { not, and, or, xor, pick, andAll } = gates(chip);
  const a = bus(chip, "a", "A", width, "input", { x: 0, y: 0 });
  const b = bus(chip, "b", "B", width, "input", {
    x: 0,
    y: width * 40 + 40,
  });
  const pin = (id: string, label: string, index: number) =>
    chip.add(id, "input", label, { x: 0, y: width * 80 + 80 + index * 40 });
  const start = pin("start", "Start", 0);
  const run = pin("run", "Run", 1);
  const f0 = pin("f0", "funct3.0", 2);
  const f1 = pin("f1", "funct3.1", 3);
  const clock = pin("clk", "Clock", 4);

  const runNot = not(run, at(1, -400), "run-not");
  const hold = not(clock, at(1, -320), "hold");
  const copy = not(hold, at(2, -320), "copy");

  const count = Array.from({ length: counterBits }, (_, bit) => `c${bit}:q`);
  const done = count[counterBits - 1] ?? "";
  const lastStep = andAll(
    [...count.slice(0, counterBits - 1), not(done, at(3, -560), "not-done")],
    at(4, -560),
    "last-step",
  );
  const signedA = xor(f0, f1, at(1, -720), "signed-a");
  const signedB = and(
    f0,
    not(f1, at(1, -640), "f1-not"),
    at(2, -640),
    "signed-b",
  );
  const subtract = and(signedB, lastStep, at(5, -640), "subtract");
  const low = "lo:q0";
  const negate = and(subtract, low, at(6, -640), "negate");

  chip.chip("hi", register32Chip, "Product high", at(10, 0));
  chip.chip("lo", register32Chip, "Product low", at(10, 6000));
  chip.chip("adder", adder32Chip, "Adder", at(6, 0));
  for (let bit = 0; bit < width; bit++) {
    chip.wire(`hi:q${bit}`, "adder", `a${bit}`);
    const addend = and(
      xor(a[bit] ?? "", subtract, at(3, bit * 160)),
      low,
      at(4, bit * 160),
    );
    chip.wire(addend, "adder", `b${bit}`);
  }
  chip.wire(negate, "adder", "cin");
  const topHigh = and(signedA, `hi:q${width - 1}`, at(7, -800), "top-hi");
  const topA = and(signedA, a[width - 1] ?? "", at(7, -720), "top-a");
  const topAddend = and(xor(topA, subtract, at(8, -720)), low, at(9, -720));
  const top = xor(
    xor(topHigh, topAddend, at(10, -800)),
    "adder:cout",
    at(11, -800),
    "sum-top",
  );
  const sum = (bit: number) => (bit === width ? top : `adder:s${bit}`);

  const working = and(run, not(done, at(3, -480), "busy-n"), at(4, -480));
  const loads = or(start, working, at(5, -480), "loads");
  for (const half of ["hi", "lo"]) {
    chip.wire(loads, half, "en");
    chip.wire(clock, half, "clk");
  }
  for (let bit = 0; bit < width; bit++) {
    chip.wire(and(sum(bit + 1), run, at(9, bit * 160)), "hi", `d${bit}`);
    const shifted = bit === width - 1 ? sum(0) : `lo:q${bit + 1}`;
    const next = pick(
      b[bit] ?? "",
      shifted,
      run,
      runNot,
      at(8, 6000 + bit * 160),
    );
    chip.wire(next, "lo", `d${bit}`);
  }

  // Counts the steps from 0 at start to 32, then holds.
  const counts = or(start, working, at(5, -400), "counts");
  const countsNot = not(counts, at(6, -400), "counts-n");
  let carry = run;
  for (let bit = 0; bit < counterBits; bit++) {
    const flop = `c${bit}`;
    const plus = xor(count[bit] ?? "", carry, at(12, -1600 + bit * 200));
    carry = and(count[bit] ?? "", carry, at(13, -1600 + bit * 200));
    const next = pick(
      count[bit] ?? "",
      and(plus, run, at(14, -1600 + bit * 200)),
      counts,
      countsNot,
      at(15, -1600 + bit * 200),
    );
    chip.chip(flop, flipFlopChip, `Count ${bit}`, at(16, -1600 + bit * 200));
    chip.wire(next, flop, "d");
    chip.wire(hold, flop, "hold");
    chip.wire(copy, flop, "copy");
  }
  connectOut(chip, "done", "Done", done, at(18, -800));

  const high = or(f0, f1, at(17, 0), "high");
  const highNot = not(high, at(17, 80), "high-n");
  for (let bit = 0; bit < width; bit++) {
    connectOut(
      chip,
      `y${bit}`,
      `Y${bit}`,
      pick(`lo:q${bit}`, `hi:q${bit}`, high, highNot, at(18, bit * 160)),
      at(20, bit * 160),
    );
  }
});
