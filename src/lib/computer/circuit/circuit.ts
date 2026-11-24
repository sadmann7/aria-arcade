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

export function sizeOf(gate: Gate, chips: Record<string, Chip> = {}) {
  if (gate.kind !== "chip") return gateSize;
  const { inputs, outputs } = portsOf(gate, chips);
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

// Where a port sits on its gate, from the gate's top left corner.
export function portOffset(
  gate: Gate,
  port: string,
  chips: Record<string, Chip> = {},
): Point {
  if (gate.kind !== "chip") return primitivePorts[port] ?? { x: 0, y: 0 };
  const { inputs, outputs } = portsOf(gate, chips);
  const input = inputs.indexOf(port);
  if (input !== -1) return { x: 0, y: 36 + input * pinGap };
  return {
    x: chipWidth,
    y: 36 + Math.max(outputs.indexOf(port), 0) * pinGap,
  };
}

export function pinLabel(
  gate: Gate,
  port: string,
  chips: Record<string, Chip> = {},
) {
  if (gate.kind !== "chip") return undefined;
  return chips[gate.chip ?? ""]?.gates.find((pin) => pin.id === port)?.label;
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
