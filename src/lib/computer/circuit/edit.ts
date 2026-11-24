import {
  type Circuit,
  type Gate,
  type GateKind,
  isOutput,
  parsePort,
  type Wire,
} from "@/lib/circuit/circuit";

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
  input: "Input",
  output: "Output",
  chip: "Chip",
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
