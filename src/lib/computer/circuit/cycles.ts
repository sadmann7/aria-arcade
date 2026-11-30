/**
 * Cycle mode: evaluates a circuit once per clock cycle instead of once per
 * gate delay. Every flip-flop chip becomes a register that takes its D on the
 * clock's rising edge, and the logic between them has to be free of loops, so
 * it can run in order, each gate once. It agrees with the tick simulator at
 * every clock edge for circuits built that way, like the RISC-V core; latches
 * and ring oscillators can't run in it. The gates run in blocks, and a block
 * runs only when one of the gates it reads from outside has changed.
 */
import type { Circuit, Signals } from "@/lib/circuit/circuit";

import { flat } from "@/lib/circuit/chips";
import { parsePort } from "@/lib/circuit/circuit";

const flipFlop = "flip-flop";

// The flip-flop chip's gates, by the ids `flipFlop` in parts.ts gives them.
const flipFlopParts = ["not", "ms", "mr", "mq", "mn", "ss", "sr", "sq", "sn"];

type Evaluate = (values: Uint8Array, switches: Uint8Array) => void;
type Run = (
  values: Uint8Array,
  switches: Uint8Array,
  dirty: Uint8Array,
) => void;

export interface Cycles {
  ids: string[];
  slotOf: (id: string) => number | undefined;
  load: (signals: Signals) => Uint8Array;
  read: (values: Uint8Array) => Signals;
  switchesOf: (switches: Signals) => Uint8Array;
  // Settles the logic between the flip-flops for the inputs and state given.
  evaluate: Evaluate;
  // The rising edge: every flip-flop takes its D. Call `evaluate` after.
  edge: (values: Uint8Array) => void;
  // Runs every gate on the next `evaluate`, for values changed outside it
  // and `edge`.
  invalidate: (values: Uint8Array) => void;
}

const compiled = new WeakMap<object, Cycles>();

function flipFlopPaths(circuit: Circuit) {
  const chips = circuit.chips ?? {};
  const paths: string[] = [];
  const visit = (gates: Circuit["gates"], prefix: string) => {
    for (const gate of gates) {
      if (gate.kind !== "chip") continue;
      const path = `${prefix}${gate.id}`;
      if (gate.chip === flipFlop) paths.push(path);
      else visit(chips[gate.chip ?? ""]?.gates ?? [], `${path}/`);
    }
  };
  visit(circuit.gates, "");
  return paths;
}

const chunkSize = 500;
const blockSize = 32;

export function compileCycles(circuit: Circuit): Cycles {
  const { gates, wires } = flat(circuit);
  const cached = compiled.get(wires);
  if (cached) return cached;

  const ids = gates.map((gate) => gate.id);
  const index = new Map(ids.map((id, slot) => [id, slot]));
  const driver = new Map<string, number>();
  for (const wire of wires) {
    const slot = index.get(parsePort(wire.from).id);
    if (slot !== undefined) driver.set(wire.to, slot);
  }

  const registers = flipFlopPaths(circuit).map((path) => ({
    q: index.get(`${path}/sq`) ?? -1,
    qn: index.get(`${path}/sn`) ?? -1,
    d: driver.get(`${path}/not:a`),
  }));
  const inside = new Set(
    flipFlopPaths(circuit).flatMap((path) =>
      flipFlopParts.map((part) => index.get(`${path}/${part}`) ?? -1),
    ),
  );

  const inputsOf = (slot: number) => {
    const gate = gates[slot];
    if (!gate) return [];
    const ports =
      gate.kind === "nand" ? ["a", "b"] : gate.kind === "lamp" ? ["in"] : [];
    return ports.map((port) => driver.get(`${gate.id}:${port}`));
  };

  // Orders the logic so each gate comes after the gates it reads. Flip-flop
  // outputs and switches are already known when evaluation starts.
  const order: number[] = [];
  const mark = new Uint8Array(ids.length);
  const visit = (start: number) => {
    const stack: [number, number][] = [[start, 0]];
    while (stack.length) {
      const top = stack[stack.length - 1];
      if (!top) break;
      const [slot, next] = top;
      if (next === 0) {
        if (mark[slot] === 2) {
          stack.pop();
          continue;
        }
        if (mark[slot] === 1) {
          throw new Error(
            `The logic loops through ${ids[slot]}, so it can't run in cycle mode.`,
          );
        }
        mark[slot] = 1;
      }
      const inputs = inputsOf(slot);
      if (next < inputs.length) {
        top[1] = next + 1;
        const input = inputs[next];
        if (
          input !== undefined &&
          !inside.has(input) &&
          gates[input]?.kind !== "switch"
        ) {
          if (mark[input] !== 2) stack.push([input, 0]);
        }
        continue;
      }
      mark[slot] = 2;
      order.push(slot);
      stack.pop();
    }
  };
  gates.forEach((gate, slot) => {
    if (gate.kind !== "switch" && !inside.has(slot) && mark[slot] !== 2)
      visit(slot);
  });

  const blockOf = new Int32Array(ids.length).fill(-1);
  order.forEach((slot, at) => {
    blockOf[slot] = Math.floor(at / blockSize);
  });
  const blocks = Math.ceil(order.length / blockSize);
  const readers: number[][] = ids.map(() => []);
  for (const slot of order) {
    for (const input of inputsOf(slot)) {
      const block = blockOf[slot] ?? -1;
      if (input === undefined || blockOf[input] === block) continue;
      const list = readers[input];
      if (list && !list.includes(block)) list.push(block);
    }
  }
  const marks = (slot: number) =>
    (readers[slot] ?? []).map((block) => `d[${block}] = 1;`).join(" ");

  const lines = order.flatMap((slot, at) => {
    const gate = gates[slot];
    const [a, b] = inputsOf(slot);
    const value =
      gate?.kind === "lamp"
        ? a === undefined
          ? "0"
          : `v[${a}]`
        : a === undefined || b === undefined
          ? "1"
          : `1 ^ (v[${a}] & v[${b}])`;
    const mark = marks(slot);
    const line = mark
      ? `t = ${value}; if (t !== v[${slot}]) { v[${slot}] = t; ${mark} }`
      : `v[${slot}] = ${value};`;
    const block = Math.floor(at / blockSize);
    const first = at % blockSize === 0;
    const last = at % blockSize === blockSize - 1 || at === order.length - 1;
    return [
      ...(first ? [`if (d[${block}] === 1) {`, `d[${block}] = 0;`] : []),
      line,
      ...(last ? ["}"] : []),
    ];
  });
  const runs: Run[] = [];
  let start = 0;
  while (start < lines.length) {
    let end = Math.min(start + chunkSize, lines.length);
    while (end < lines.length && lines[end - 1] !== "}") end++;
    // oxlint-disable-next-line typescript/no-implied-eval
    const run = new Function(
      "v",
      "s",
      "d",
      ["let t;", ...lines.slice(start, end)].join("\n"),
    );
    runs.push(run as Run);
    start = end;
  }

  const switchSlots = gates.flatMap((gate, slot) =>
    gate.kind === "switch" ? [slot] : [],
  );
  const switchReaders = switchSlots.map((slot) => readers[slot] ?? []);
  const registerReaders = registers.map(({ q, qn }) => [
    ...(readers[q] ?? []),
    ...(readers[qn] ?? []),
  ]);
  const dirtyOf = new WeakMap<Uint8Array, Uint8Array>();
  const dirty = (values: Uint8Array) => {
    let found = dirtyOf.get(values);
    if (!found) {
      found = new Uint8Array(blocks).fill(1);
      dirtyOf.set(values, found);
    }
    return found;
  };
  const taken = new Uint8Array(registers.length);

  const cycles: Cycles = {
    ids,
    slotOf: (id) => index.get(id),
    load: (signals) => Uint8Array.from(ids, (id) => (signals[id] ? 1 : 0)),
    read: (values) =>
      Object.fromEntries(ids.map((id, slot) => [id, values[slot] === 1])),
    switchesOf: (switches) =>
      Uint8Array.from(ids, (id) => (switches[id] ? 1 : 0)),
    evaluate: (values, switches) => {
      const d = dirty(values);
      switchSlots.forEach((slot, at) => {
        if (values[slot] === switches[slot]) return;
        values[slot] = switches[slot] ?? 0;
        for (const block of switchReaders[at] ?? []) d[block] = 1;
      });
      for (const run of runs) run(values, switches, d);
    },
    edge: (values) => {
      const d = dirty(values);
      registers.forEach(({ d: input }, at) => {
        taken[at] = input === undefined ? 0 : (values[input] ?? 0);
      });
      registers.forEach(({ q, qn }, at) => {
        const value = taken[at] ?? 0;
        if (values[q] === value && values[qn] === 1 - value) return;
        values[q] = value;
        values[qn] = 1 - value;
        for (const block of registerReaders[at] ?? []) d[block] = 1;
      });
    },
    invalidate: (values) => {
      dirty(values).fill(1);
    },
  };
  compiled.set(wires, cycles);
  return cycles;
}
