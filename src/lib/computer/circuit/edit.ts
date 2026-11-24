import {
  type Circuit,
  type Gate,
  type GateKind,
  isOutputPort,
  parsePort,
  type Wire,
} from "@/lib/circuit/circuit";

export function canConnect(circuit: Circuit, from: string, to: string) {
  const source = parsePort(from);
  const target = parsePort(to);
  if (source.id === target.id) return false;
  const gateOf = (id: string) => circuit.gates.find((gate) => gate.id === id);
  return (
    isOutputPort(gateOf(source.id), source.port, circuit.chips) &&
    !isOutputPort(gateOf(target.id), target.port, circuit.chips)
  );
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
