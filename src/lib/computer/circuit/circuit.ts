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

export interface Point {
  x: number;
  y: number;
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
