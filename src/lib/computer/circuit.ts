/**
 * A circuit of switches, NAND gates and lamps. Every NAND reads its inputs
 * from the previous tick, so each tick moves a signal through one gate.
 */
export type GateKind = "switch" | "nand" | "lamp";

export interface Gate {
  id: string;
  kind: GateKind;
  label: string;
}

export interface Wire {
  from: string;
  to: string;
}

export type Signals = Record<string, boolean>;

export interface Circuit {
  gates: Gate[];
  wires: Wire[];
}

const inputPorts: Record<GateKind, string[]> = {
  switch: [],
  nand: ["a", "b"],
  lamp: ["in"],
};

export function inputsOf(kind: GateKind) {
  return inputPorts[kind];
}

export function hasOutput(kind: GateKind) {
  return kind !== "lamp";
}

export function portKey(id: string, port: string) {
  return `${id}:${port}`;
}

export function parsePort(key: string) {
  const index = key.lastIndexOf(":");
  return { id: key.slice(0, index), port: key.slice(index + 1) };
}

export function isOutput(key: string) {
  return parsePort(key).port === "out";
}

export function canConnect(from: string, to: string) {
  if (!isOutput(from) || isOutput(to)) return false;
  return parsePort(from).id !== parsePort(to).id;
}

export function connect(circuit: Circuit, from: string, to: string): Wire[] {
  const exists = circuit.wires.some(
    (wire) => wire.from === from && wire.to === to,
  );
  const others = circuit.wires.filter((wire) => wire.to !== to);
  return exists ? others : [...others, { from, to }];
}

const kindNames: Record<GateKind, string> = {
  switch: "Switch",
  nand: "NAND",
  lamp: "Lamp",
};

export function nextLabel(gates: Gate[], kind: GateKind) {
  const taken = new Set(gates.map((gate) => gate.label));
  let number = 1;
  while (taken.has(`${kindNames[kind]} ${number}`)) number++;
  return `${kindNames[kind]} ${number}`;
}

export function removeGate(circuit: Circuit, id: string): Circuit {
  return {
    gates: circuit.gates.filter((gate) => gate.id !== id),
    wires: circuit.wires.filter(
      (wire) => parsePort(wire.from).id !== id && parsePort(wire.to).id !== id,
    ),
  };
}

export function step(
  circuit: Circuit,
  signals: Signals,
  switches: Signals,
): Signals {
  const driver = new Map<string, string>();
  for (const wire of circuit.wires) {
    driver.set(wire.to, parsePort(wire.from).id);
  }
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
