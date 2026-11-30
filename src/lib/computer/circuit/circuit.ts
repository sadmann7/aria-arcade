export type GateKind = "switch" | "nand" | "lamp" | "input" | "output" | "chip";

export interface Gate {
  id: string;
  kind: GateKind;
  label: string;
  chip?: string;
}

export interface Wire {
  from: string;
  to: string;
}

export type Signals = Record<string, boolean>;

export interface Circuit {
  gates: Gate[];
  wires: Wire[];
  chips?: Record<string, Chip>;
}

export interface Point {
  x: number;
  y: number;
}

// Its input and output gates are its pins, named by their ids.
export interface Chip {
  name: string;
  label: string;
  inputs: string[];
  outputs: string[];
  gates: Gate[];
  wires: Wire[];
  positions: Record<string, Point>;
  held?: Signals;
}

export interface Layout extends Circuit {
  positions: Record<string, Point>;
  switches?: Signals;
  signals?: Signals;
}

export const gateSize = { width: 72, height: 56 };

const chipWidth = 144;

const pinGap = 18;

export function sizeOf(
  gate: Gate,
  chips: Record<string, Chip> = {},
  buses = false,
) {
  if (gate.kind !== "chip") return gateSize;
  const { inputs, outputs } = facePorts(gate, chips, buses);
  const rows = Math.max(inputs.length, outputs.length, 1);
  return {
    width: chipWidth,
    height: Math.max(gateSize.height, 36 + rows * pinGap),
  };
}

const primitivePorts: Record<string, Point> = {
  a: { x: 0, y: 18 },
  b: { x: 0, y: 38 },
  in: { x: 0, y: 28 },
  out: { x: gateSize.width, y: 28 },
};

// Where a port sits on its gate, from the gate's top left corner. With buses,
// a pin in a bus sits where its bus does.
export function portOffset(
  gate: Gate,
  port: string,
  chips: Record<string, Chip> = {},
  buses = false,
): Point {
  if (gate.kind !== "chip") return primitivePorts[port] ?? { x: 0, y: 0 };
  const { inputs, outputs } = facePorts(gate, chips, buses);
  const shown = buses ? (busOf(gate, port, chips)?.name ?? port) : port;
  const input = inputs.indexOf(shown);
  if (input !== -1) return { x: 0, y: 36 + input * pinGap };
  return {
    x: chipWidth,
    y: 36 + Math.max(outputs.indexOf(shown), 0) * pinGap,
  };
}

export function pinLabel(
  gate: Gate,
  port: string,
  chips: Record<string, Chip> = {},
) {
  if (gate.kind !== "chip") return undefined;
  const bus = busOf(gate, port, chips);
  if (bus?.name === port) return bus.label;
  return chips[gate.chip ?? ""]?.gates.find((pin) => pin.id === port)?.label;
}

export interface Bus {
  name: string;
  label: string;
  pins: string[];
}

const numbered = /^(.*?)(\d+)(\D*)$/;

// Pins labelled alike but for consecutive numbers, like A0 to A31, form a
// bus. It's named for its first pin, since a label can hold any character.
function groupBuses(pins: string[], labelOf: (pin: string) => string) {
  const groups = new Map<string, { index: number; pin: string }[]>();
  for (const pin of pins) {
    const match = numbered.exec(labelOf(pin));
    if (!match) continue;
    const [, stem = "", digits = "", suffix = ""] = match;
    const key = `${stem}\u0000${suffix}`;
    const group = groups.get(key) ?? [];
    group.push({ index: Number(digits), pin });
    groups.set(key, group);
  }
  const buses: Bus[] = [];
  for (const [key, group] of groups) {
    if (group.length < 2) continue;
    group.sort((a, b) => a.index - b.index);
    const low = group[0]?.index ?? 0;
    if (group.some((item, offset) => item.index !== low + offset)) continue;
    const [stem, suffix] = key.split("\u0000");
    const pinsInOrder = group.map((item) => item.pin);
    buses.push({
      name: `*${pinsInOrder[0]}`,
      label: `${stem}${low}–${low + group.length - 1}${suffix}`,
      pins: pinsInOrder,
    });
  }
  return buses;
}

interface ChipBuses {
  byName: Map<string, Bus>;
  byPin: Map<string, Bus>;
  inputs: string[];
  outputs: string[];
}

const chipBuses = new WeakMap<Chip, ChipBuses>();

function busesOf(chip: Chip): ChipBuses {
  let found = chipBuses.get(chip);
  if (found) return found;
  const labels = new Map(chip.gates.map((gate) => [gate.id, gate.label]));
  const byName = new Map<string, Bus>();
  const byPin = new Map<string, Bus>();
  const face = (pins: string[]) => {
    for (const bus of groupBuses(pins, (pin) => labels.get(pin) ?? pin)) {
      byName.set(bus.name, bus);
      for (const pin of bus.pins) byPin.set(pin, bus);
    }
    const shown: string[] = [];
    for (const pin of pins) {
      const name = byPin.get(pin)?.name ?? pin;
      if (!shown.includes(name)) shown.push(name);
    }
    return shown;
  };
  found = {
    byName,
    byPin,
    inputs: face(chip.inputs),
    outputs: face(chip.outputs),
  };
  chipBuses.set(chip, found);
  return found;
}

// The bus a port names, or the bus a pin belongs to.
export function busOf(
  gate: Gate,
  port: string,
  chips: Record<string, Chip> = {},
) {
  const chip = gate.kind === "chip" ? chips[gate.chip ?? ""] : undefined;
  if (!chip) return undefined;
  const { byName, byPin } = busesOf(chip);
  return byName.get(port) ?? byPin.get(port);
}

// The ports a gate's block shows, with each bus as one port.
export function facePorts(
  gate: Gate,
  chips: Record<string, Chip> = {},
  buses = false,
) {
  const chip = gate.kind === "chip" ? chips[gate.chip ?? ""] : undefined;
  if (!buses || !chip) return portsOf(gate, chips);
  const { inputs, outputs } = busesOf(chip);
  return { inputs, outputs };
}

const inputPorts: Record<GateKind, string[]> = {
  switch: [],
  nand: ["a", "b"],
  lamp: ["in"],
  input: [],
  output: ["in"],
  chip: [],
};

export function inputsOf(kind: GateKind) {
  return inputPorts[kind];
}

export function hasOutput(kind: GateKind) {
  return kind !== "lamp" && kind !== "output";
}

export function portsOf(gate: Gate, chips: Record<string, Chip> = {}) {
  if (gate.kind === "chip") {
    const chip = chips[gate.chip ?? ""];
    return { inputs: chip?.inputs ?? [], outputs: chip?.outputs ?? [] };
  }
  return {
    inputs: inputsOf(gate.kind),
    outputs: hasOutput(gate.kind) ? ["out"] : [],
  };
}

export function portKey(id: string, port: string) {
  return `${id}:${port}`;
}

export function parsePort(key: string) {
  const index = key.lastIndexOf(":");
  return { id: key.slice(0, index), port: key.slice(index + 1) };
}

export function isOutputPort(
  gate: Gate | undefined,
  port: string,
  chips: Record<string, Chip> = {},
) {
  return gate ? portsOf(gate, chips).outputs.includes(port) : false;
}
