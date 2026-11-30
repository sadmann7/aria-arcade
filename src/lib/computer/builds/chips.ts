import { type Builder, column, defineChip } from "@/lib/builds/builder";
import { flipFlop, fullAdder, nand } from "@/lib/builds/parts";

const at = (col: number, offset: number) => ({
  x: (col + 1) * column,
  y: offset,
});

export const fullAdderChip = defineChip("full-adder", "Full adder", (chip) => {
  const a = chip.add("a", "input", "A", { x: 0, y: 0 });
  const b = chip.add("b", "input", "B", { x: 0, y: 112 });
  const carry = chip.add("cin", "input", "Carry in", { x: 0, y: 224 });
  const result = fullAdder(chip, {
    id: (part) => part,
    label: (part) => `NAND ${part}`,
    at,
    a,
    b,
    carry,
  });
  chip.add("sum", "output", "Sum", at(6.25, 56));
  chip.add("cout", "output", "Carry out", at(6.25, 160));
  chip.wire(result.sum, "sum", "in");
  chip.wire(result.carry, "cout", "in");
});

export const flipFlopChip = defineChip("flip-flop", "Flip-flop", (chip) => {
  const d = chip.add("d", "input", "D", { x: 0, y: 56 });
  const hold = chip.add("hold", "input", "Hold", { x: 0, y: 168 });
  const copy = chip.add("copy", "input", "Copy", { x: 0, y: 280 });
  const flop = flipFlop(chip, {
    id: (part) => part,
    label: (part) => `NAND ${part}`,
    at,
    d,
    hold,
    copy,
  });
  chip.hold(flop.held);
  chip.add("q", "output", "Q", at(6.25, 0));
  chip.add("qn", "output", "Q not", at(6.25, 112));
  chip.wire(flop.q, "q", "in");
  chip.wire(flop.qn, "qn", "in");
});

// Low when the select is low and high when it's high. Takes the select both
// ways, like a flip-flop's Q and Q not, so it needs no inverter of its own.
export const pickChip = defineChip("pick", "Pick", (chip) => {
  const low = chip.add("low", "input", "0", { x: 0, y: 0 });
  const high = chip.add("high", "input", "1", { x: 0, y: 72 });
  const select = chip.add("sel", "input", "S", { x: 0, y: 144 });
  const selectNot = chip.add("seln", "input", "S not", { x: 0, y: 216 });
  const top = nand(chip, "l", "NAND l", { x: 128, y: 36 }, low, selectNot);
  const bottom = nand(chip, "h", "NAND h", { x: 128, y: 180 }, high, select);
  const out = nand(
    chip,
    "out-gate",
    "NAND out",
    { x: 256, y: 108 },
    top,
    bottom,
  );
  chip.add("out", "output", "Out", { x: 384, y: 108 });
  chip.wire(out, "out", "in");
});

function selectPins(chip: Builder, count: number, top: number) {
  return Array.from({ length: count }, (_, level) => ({
    high: chip.add(`s${level}`, "input", `S${level}`, {
      x: 0,
      y: top + level * 144,
    }),
    low: chip.add(`s${level}n`, "input", `S${level} not`, {
      x: 0,
      y: top + level * 144 + 72,
    }),
  }));
}

function pickTree(
  chip: Builder,
  inputs: string[],
  selects: { high: string; low: string }[],
) {
  let level = inputs;
  selects.forEach((select, depth) => {
    level = Array.from({ length: level.length / 2 }, (_, index) => {
      const id = `p${depth}${index}`;
      const height = 2 ** depth * 160;
      chip.chip(id, pickChip, `Pick ${depth}.${index}`, {
        x: 160 + depth * 240,
        y: index * height + (height - 160) / 2,
      });
      chip.wire(level[2 * index] ?? "", id, "low");
      chip.wire(level[2 * index + 1] ?? "", id, "high");
      chip.wire(select.high, id, "sel");
      chip.wire(select.low, id, "seln");
      return `${id}:out`;
    });
  });
  return level[0] ?? "";
}

export function muxChip(name: string, label: string, levels: number) {
  return defineChip(name, label, (chip) => {
    const count = 2 ** levels;
    const inputs = Array.from({ length: count }, (_, index) =>
      chip.add(`i${index}`, "input", `${index}`, { x: 0, y: index * 72 }),
    );
    const selects = selectPins(chip, levels, count * 72 + 40);
    const out = pickTree(chip, inputs, selects);
    chip.add("out", "output", "Out", {
      x: 160 + levels * 240,
      y: (2 ** (levels - 1) * 160 - 56) / 2,
    });
    chip.wire(out, "out", "in");
  });
}

export const mux4Chip = muxChip("mux4", "4-way mux", 2);

export const mux8Chip = muxChip("mux8", "8-way mux", 3);
