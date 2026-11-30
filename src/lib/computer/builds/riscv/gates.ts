import type { Builder } from "@/lib/computer/builds/builder";
import type { Point } from "@/lib/computer/circuit/circuit";

import { column } from "@/lib/computer/builds/builder";
import { pickChip } from "@/lib/computer/builds/chips";
import { nand } from "@/lib/computer/builds/parts";

// Small gate shapes for the RISC-V chips, each a few NANDs. `at` places the
// gate; ids must be unique within the chip being built.
export function gates(chip: Builder) {
  let count = 0;
  const fresh = (base: string) => `${base}_${count++}`;
  const not = (a: string, at: Point, id = fresh("not")) =>
    nand(chip, id, "NAND not", at, a, a);
  const andNot = (a: string, b: string, at: Point, id = fresh("nand")) =>
    nand(chip, id, "NAND", at, a, b);
  const and = (a: string, b: string, at: Point, id = fresh("and")) =>
    not(andNot(a, b, at, `${id}n`), { x: at.x + column / 2, y: at.y }, id);
  const or = (a: string, b: string, at: Point, id = fresh("or")) =>
    andNot(
      not(a, at, `${id}a`),
      not(b, { x: at.x, y: at.y + 64 }, `${id}b`),
      { x: at.x + column / 2, y: at.y },
      id,
    );
  const xor = (a: string, b: string, at: Point, id = fresh("xor")) => {
    const both = andNot(a, b, at, `${id}p`);
    const left = andNot(a, both, { x: at.x + 40, y: at.y - 32 }, `${id}l`);
    const right = andNot(b, both, { x: at.x + 40, y: at.y + 32 }, `${id}r`);
    return andNot(left, right, { x: at.x + 80, y: at.y }, id);
  };
  const pick = (
    low: string,
    high: string,
    select: string,
    selectNot: string,
    at: Point,
    id = fresh("pick"),
  ) => {
    chip.chip(id, pickChip, "Pick", at);
    chip.wire(low, id, "low");
    chip.wire(high, id, "high");
    chip.wire(select, id, "sel");
    chip.wire(selectNot, id, "seln");
    return `${id}:out`;
  };
  // ORs any number of signals: NOT each, AND them all, NOT the result.
  const orAll = (inputs: string[], at: Point, id = fresh("any")) => {
    if (inputs.length === 0) return undefined;
    if (inputs.length === 1) return inputs[0];
    let level = inputs.map((input, index) =>
      not(input, { x: at.x, y: at.y + index * 40 }, `${id}n${index}`),
    );
    let depth = 0;
    while (level.length > 1) {
      depth++;
      const next: string[] = [];
      for (let index = 0; index < level.length; index += 2) {
        const a = level[index] ?? "";
        const b = level[index + 1];
        next.push(
          b === undefined
            ? a
            : and(
                a,
                b,
                { x: at.x + depth * column, y: at.y + index * 40 },
                `${id}a${depth}x${index}`,
              ),
        );
      }
      level = next;
    }
    return not(level[0] ?? "", { x: at.x + (depth + 1) * column, y: at.y }, id);
  };
  const andAll = (inputs: string[], at: Point, id = fresh("all")) => {
    let level = inputs;
    let depth = 0;
    while (level.length > 1) {
      depth++;
      const next: string[] = [];
      for (let index = 0; index < level.length; index += 2) {
        const a = level[index] ?? "";
        const b = level[index + 1];
        next.push(
          b === undefined
            ? a
            : and(
                a,
                b,
                { x: at.x + depth * column, y: at.y + index * 40 },
                `${id}a${depth}x${index}`,
              ),
        );
      }
      level = next;
    }
    return level[0] ?? "";
  };
  return { not, andNot, and, or, xor, pick, orAll, andAll, fresh };
}

export function bus(
  chip: Builder,
  name: string,
  label: string,
  width: number,
  kind: "input" | "output",
  at: Point,
  gap = 40,
) {
  return Array.from({ length: width }, (_, bit) =>
    chip.add(`${name}${bit}`, kind, `${label}${bit}`, {
      x: at.x,
      y: at.y + bit * gap,
    }),
  );
}

export function pin(
  chip: Builder,
  id: string,
  label: string,
  kind: "input" | "output",
  at: Point,
) {
  return chip.add(id, kind, label, at);
}

export function connectOut(
  chip: Builder,
  id: string,
  label: string,
  source: string,
  at: Point,
) {
  chip.add(id, "output", label, at);
  chip.wire(source, id, "in");
}
