import {
  type Chip,
  type Gate,
  type GateKind,
  type Layout,
  type Point,
  portKey,
  type Signals,
  type Wire,
} from "@/lib/computer/circuit/circuit";

export const column = 128;

export interface ChipBuild {
  chip: Chip;
  library: Record<string, Chip>;
}

export function createBuilder() {
  const gates: Gate[] = [];
  const wires: Wire[] = [];
  const positions: Record<string, Point> = {};
  const library: Record<string, Chip> = {};
  const held: Signals = {};

  const place = (gate: Gate, at: Point) => {
    if (/[/:]/.test(gate.id)) throw new Error(`Gate ${gate.id} has / or :.`);
    if (gate.id in positions)
      throw new Error(`Gate ${gate.id} already exists.`);
    gates.push(gate);
    positions[gate.id] = at;
    return gate.id;
  };

  return {
    add(id: string, kind: GateKind, label: string, at: Point) {
      return place({ id, kind, label }, at);
    },
    chip(
      id: string,
      { chip, library: uses }: ChipBuild,
      label: string,
      at: Point,
    ) {
      for (const [name, used] of Object.entries(uses)) {
        if (library[name] && library[name] !== used) {
          throw new Error(`Two chips are named ${name}.`);
        }
        library[name] = used;
      }
      return place({ id, kind: "chip", label, chip: chip.name }, at);
    },
    // A chip's output is `id:pin`; any other gate's is its id.
    wire(from: string, to: string, port: string) {
      const source = from.includes(":") ? from : portKey(from, "out");
      wires.push({ from: source, to: portKey(to, port) });
    },
    hold(signals: Signals) {
      Object.assign(held, signals);
    },
    held: () => ({ ...held }),
    layout(): Layout {
      return {
        gates: [...gates],
        wires: [...wires],
        positions: { ...positions },
        ...(Object.keys(library).length ? { chips: { ...library } } : {}),
      };
    },
  };
}

export type Builder = ReturnType<typeof createBuilder>;

export function defineChip(
  name: string,
  label: string,
  build: (builder: Builder) => void,
): ChipBuild {
  const builder = createBuilder();
  build(builder);
  const { gates, wires, positions, chips = {} } = builder.layout();
  const pins = (kind: GateKind) =>
    gates.filter((gate) => gate.kind === kind).map((gate) => gate.id);
  const held = builder.held();
  const chip: Chip = {
    name,
    label,
    inputs: pins("input"),
    outputs: pins("output"),
    gates,
    wires,
    positions,
    ...(Object.keys(held).length ? { held } : {}),
  };
  return { chip, library: { ...chips, [name]: chip } };
}
