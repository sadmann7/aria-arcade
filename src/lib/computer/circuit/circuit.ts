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

export function isOutput(key: string) {
  return parsePort(key).port === "out";
}
