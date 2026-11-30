/**
 * Every NAND reads its inputs from the previous tick, so each tick moves a
 * signal through one gate.
 */
import { flat } from "@/lib/circuit/chips";
import {
  type Circuit,
  type GateKind,
  inputsOf,
  parsePort,
  portKey,
  type Signals,
  type Wire,
} from "@/lib/circuit/circuit";

interface Compiled {
  id: string;
  kind: GateKind;
  a?: string;
  b?: string;
}

const compiled = new WeakMap<Wire[], Compiled[]>();

// Keyed on the flat wire list, which `flat` makes once per circuit.
function compile(circuit: Circuit) {
  const { gates, wires } = flat(circuit);
  let result = compiled.get(wires);
  if (!result) {
    const driver = new Map<string, string>();
    for (const wire of wires) driver.set(wire.to, parsePort(wire.from).id);
    result = gates.map(({ id, kind }) => {
      const [a, b] = inputsOf(kind).map((port) =>
        driver.get(portKey(id, port)),
      );
      return { id, kind, a, b };
    });
    compiled.set(wires, result);
  }
  return result;
}

export function step(
  circuit: Circuit,
  signals: Signals,
  switches: Signals,
): Signals {
  const read = (source: string | undefined) =>
    source === undefined ? false : (signals[source] ?? false);

  const next: Signals = {};
  for (const { id, kind, a, b } of compile(circuit)) {
    if (kind === "switch") next[id] = switches[id] ?? false;
    else if (kind === "nand") next[id] = !(read(a) && read(b));
    else next[id] = read(a);
  }
  return next;
}

export function isSame(a: Signals, b: Signals) {
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every((key) => a[key] === b[key])
  );
}

export function settle(
  circuit: Circuit,
  signals: Signals,
  switches: Signals,
  limit = 1000,
) {
  let current = signals;
  for (let ticks = 0; ticks < limit; ticks++) {
    const next = step(circuit, current, switches);
    if (isSame(next, current)) return { signals: current, ticks, stable: true };
    current = next;
  }
  return { signals: current, ticks: limit, stable: false };
}

// A cross-coupled pair that starts with both outputs low flips together
// forever, so latches are held cleared until the rest settles.
export function powerOn(
  circuit: Circuit,
  switches: Signals,
  extra: Signals = {},
) {
  const held = { ...flat(circuit).held, ...extra };
  let current: Signals = { ...held };
  for (let ticks = 0; ticks < 1000; ticks++) {
    const next = { ...step(circuit, current, switches), ...held };
    if (isSame(next, current)) break;
    current = next;
  }
  return current;
}
