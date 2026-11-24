import {
  type Gate,
  type GateKind,
  type Layout,
  type Point,
  portKey,
  type Wire,
} from "@/lib/circuit/circuit";

export const column = 128;

export function createBuilder() {
  const gates: Gate[] = [];
  const wires: Wire[] = [];
  const positions: Record<string, Point> = {};

  return {
    add(id: string, kind: GateKind, label: string, at: Point) {
      if (id in positions) throw new Error(`Gate ${id} already exists.`);
      gates.push({ id, kind, label });
      positions[id] = at;
      return id;
    },
    wire(from: string, to: string, port: string) {
      wires.push({ from: portKey(from, "out"), to: portKey(to, port) });
    },
    layout(): Layout {
      return {
        gates: [...gates],
        wires: [...wires],
        positions: { ...positions },
      };
    },
  };
}
