/**
 * Every NAND reads its inputs from the previous tick, so each tick moves a
 * signal through one gate.
 */
import {
  type Circuit,
  parsePort,
  portKey,
  type Signals,
  type Wire,
} from "@/lib/circuit/circuit";

// Edits replace the wire list rather than change it, so it's a safe key.
const drivers = new WeakMap<Wire[], Map<string, string>>();

function driversOf(wires: Wire[]) {
  let driver = drivers.get(wires);
  if (!driver) {
    driver = new Map();
    for (const wire of wires) driver.set(wire.to, parsePort(wire.from).id);
    drivers.set(wires, driver);
  }
  return driver;
}

export function step(
  circuit: Circuit,
  signals: Signals,
  switches: Signals,
): Signals {
  const driver = driversOf(circuit.wires);
  const read = (id: string, port: string) => {
    const source = driver.get(portKey(id, port));
    return source === undefined ? false : (signals[source] ?? false);
  };

  const next: Signals = {};
  for (const gate of circuit.gates) {
    if (gate.kind === "switch") next[gate.id] = switches[gate.id] ?? false;
    if (gate.kind === "nand") {
      next[gate.id] = !(read(gate.id, "a") && read(gate.id, "b"));
    }
    if (gate.kind === "lamp") next[gate.id] = read(gate.id, "in");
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
export function powerOn(circuit: Circuit, switches: Signals, held: Signals) {
  let current: Signals = { ...held };
  for (let ticks = 0; ticks < 1000; ticks++) {
    const next = { ...step(circuit, current, switches), ...held };
    if (isSame(next, current)) break;
    current = next;
  }
  return current;
}
