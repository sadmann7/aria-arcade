import { column, defineChip } from "@/lib/builds/builder";
import { flipFlop, fullAdder } from "@/lib/builds/parts";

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
