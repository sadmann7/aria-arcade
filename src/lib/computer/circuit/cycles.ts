/**
 * Cycle mode: evaluates a circuit once per clock cycle instead of once per
 * gate delay. Every flip-flop chip becomes a register that takes its D on the
 * clock's rising edge, and the logic between them has to be free of loops, so
 * it can run in order, each gate once. It agrees with the tick simulator at
 * every clock edge for circuits built that way, like the RISC-V core; latches
 * and ring oscillators can't run in it.
 */
import type { Circuit, Signals } from "@/lib/circuit/circuit";

import { flat } from "@/lib/circuit/chips";
import { parsePort } from "@/lib/circuit/circuit";

const flipFlop = "flip-flop";

// The flip-flop chip's gates, by the ids `flipFlop` in parts.ts gives them.
const flipFlopParts = ["not", "ms", "mr", "mq", "mn", "ss", "sr", "sq", "sn"];

type Evaluate = (values: Uint8Array, switches: Uint8Array) => void;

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

  const lines = [
    ...gates.flatMap((gate, slot) =>
      gate.kind === "switch" ? [`v[${slot}] = s[${slot}];`] : [],
    ),
    ...order.map((slot) => {
      const gate = gates[slot];
      const [a, b] = inputsOf(slot);
      if (gate?.kind === "lamp")
        return `v[${slot}] = ${a === undefined ? 0 : `v[${a}]`};`;
      if (a === undefined || b === undefined) return `v[${slot}] = 1;`;
      return `v[${slot}] = 1 ^ (v[${a}] & v[${b}]);`;
    }),
  ];
  const chunks: Evaluate[] = [];
  for (let start = 0; start < lines.length; start += chunkSize) {
    // oxlint-disable-next-line typescript/no-implied-eval
    const chunk = new Function(
      "v",
      "s",
      lines.slice(start, start + chunkSize).join("\n"),
    );
    chunks.push(chunk as Evaluate);
  }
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
      for (const chunk of chunks) chunk(values, switches);
    },
    edge: (values) => {
      registers.forEach(({ d }, at) => {
        taken[at] = d === undefined ? 0 : (values[d] ?? 0);
      });
      registers.forEach(({ q, qn }, at) => {
        values[q] = taken[at] ?? 0;
        values[qn] = 1 - (taken[at] ?? 0);
      });
    },
  };
  compiled.set(wires, cycles);
  return cycles;
}
