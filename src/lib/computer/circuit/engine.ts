/**
 * The tick simulator compiled to straight-line code over byte arrays. Every
 * gate still reads the previous tick, so it ticks exactly like `step`, just
 * without building an object of signals each tick.
 */
import type { Circuit, Signals, Wire } from "@/lib/circuit/circuit";

import { flat } from "@/lib/circuit/chips";
import { parsePort } from "@/lib/circuit/circuit";

type Tick = (
  current: Uint8Array,
  next: Uint8Array,
  switches: Uint8Array,
) => void;

export interface Engine {
  ids: string[];
  slotOf: (id: string) => number | undefined;
  load: (signals: Signals) => Uint8Array;
  read: (state: Uint8Array) => Signals;
  switchesOf: (switches: Signals) => Uint8Array;
  run: (
    state: Uint8Array,
    switches: Uint8Array,
    ticks: number,
    untilStable?: boolean,
  ) => { state: Uint8Array; ticks: number; stable: boolean };
}

const engines = new WeakMap<Wire[], Engine>();

export function compile(circuit: Circuit): Engine {
  const { gates, wires } = flat(circuit);
  const cached = engines.get(wires);
  if (cached) return cached;

  const ids = gates.map((gate) => gate.id);
  const index = new Map(ids.map((id, slot) => [id, slot]));
  const driver = new Map<string, number>();
  for (const wire of wires) {
    const slot = index.get(parsePort(wire.from).id);
    if (slot !== undefined) driver.set(wire.to, slot);
  }
  const source = (id: string, port: string) => driver.get(`${id}:${port}`);

  const lines = gates.map((gate, slot) => {
    if (gate.kind === "switch") return `n[${slot}] = s[${slot}];`;
    if (gate.kind === "lamp") {
      const input = source(gate.id, "in");
      return `n[${slot}] = ${input === undefined ? 0 : `c[${input}]`};`;
    }
    const a = source(gate.id, "a");
    const b = source(gate.id, "b");
    if (a === undefined || b === undefined) return `n[${slot}] = 1;`;
    return `n[${slot}] = 1 ^ (c[${a}] & c[${b}]);`;
  });
  // Straight-line code lets the JIT keep every gate in one tight function.
  // oxlint-disable-next-line typescript/no-implied-eval
  const tick = new Function("c", "n", "s", lines.join("\n")) as Tick;

  const size = ids.length;
  const engine: Engine = {
    ids,
    slotOf: (id) => index.get(id),
    load: (signals) => Uint8Array.from(ids, (id) => (signals[id] ? 1 : 0)),
    read: (state) => {
      const signals: Signals = {};
      ids.forEach((id, slot) => {
        signals[id] = state[slot] === 1;
      });
      return signals;
    },
    switchesOf: (switches) =>
      Uint8Array.from(ids, (id) => (switches[id] ? 1 : 0)),
    run: (state, switches, ticks, untilStable = false) => {
      let current: Uint8Array = state.slice();
      let next: Uint8Array = new Uint8Array(size);
      for (let count = 0; count < ticks; count++) {
        tick(current, next, switches);
        if (untilStable && isEqual(current, next)) {
          return { state: current, ticks: count, stable: true };
        }
        [current, next] = [next, current];
      }
      return { state: current, ticks, stable: false };
    },
  };
  engines.set(wires, engine);
  return engine;
}

function isEqual(a: Uint8Array, b: Uint8Array) {
  for (let slot = 0; slot < a.length; slot++) {
    if (a[slot] !== b[slot]) return false;
  }
  return true;
}
