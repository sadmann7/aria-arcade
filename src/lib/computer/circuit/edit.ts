import {
  type Chip,
  type Circuit,
  type Gate,
  type GateKind,
  isOutputPort,
  parsePort,
  pinLabel,
  type Point,
  portKey,
  portsOf,
  type Signals,
  sizeOf,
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

export interface Scope {
  gates: Gate[];
  wires: Wire[];
  positions: Record<string, Point>;
}

// A chip's pins follow their places inside it, top to bottom, so its block
// lists them in the order they're drawn.
export function withPins(chip: Chip): Chip {
  const pins = (kind: GateKind) =>
    chip.gates
      .filter((gate) => gate.kind === kind)
      .map((gate) => ({ id: gate.id, at: chip.positions[gate.id] }))
      .sort(
        (a, b) =>
          (a.at?.y ?? 0) - (b.at?.y ?? 0) || (a.at?.x ?? 0) - (b.at?.x ?? 0),
      )
      .map((pin) => pin.id);
  return { ...chip, inputs: pins("input"), outputs: pins("output") };
}

// Whether a chip named `outer` is `inner` or holds it at any depth.
export function holds(
  chips: Record<string, Chip>,
  outer: string,
  inner: string,
  seen = new Set<string>(),
): boolean {
  if (outer === inner) return true;
  if (seen.has(outer)) return false;
  seen.add(outer);
  return (chips[outer]?.gates ?? []).some(
    (gate) =>
      gate.kind === "chip" && holds(chips, gate.chip ?? "", inner, seen),
  );
}

// Drops wires whose gate or pin is gone, like the wires to a pin deleted from
// a chip, wherever that chip is used.
export function pruneWires<T extends Scope>(
  scope: T,
  chips: Record<string, Chip>,
): T {
  const gates = new Map(scope.gates.map((gate) => [gate.id, gate]));
  const valid = (key: string, side: "inputs" | "outputs") => {
    const { id, port } = parsePort(key);
    const gate = gates.get(id);
    return gate ? portsOf(gate, chips)[side].includes(port) : false;
  };
  const wires = scope.wires.filter(
    (wire) => valid(wire.from, "outputs") && valid(wire.to, "inputs"),
  );
  return wires.length === scope.wires.length ? scope : { ...scope, wires };
}

interface MakeChipOptions {
  id: string;
  name: string;
  label: string;
}

function freeId(taken: Set<string>, base: string) {
  let number = 1;
  while (taken.has(`${base}${number}`)) number++;
  const id = `${base}${number}`;
  taken.add(id);
  return id;
}

// Moves the chosen gates into a new chip and wires it where they were. Each
// signal that crosses the edge gets a pin, so the circuit ticks exactly as
// before, with the moved gates renamed `id/gate`.
export function makeChip(
  scope: Scope,
  chips: Record<string, Chip>,
  ids: string[],
  { id, name, label }: MakeChipOptions,
) {
  const chosen = new Set(ids);
  const inner = scope.gates.filter((gate) => chosen.has(gate.id));
  if (inner.length === 0) return undefined;
  if (inner.some((gate) => ["switch", "input", "output"].includes(gate.kind))) {
    return undefined;
  }
  const inside = (key: string) => chosen.has(parsePort(key).id);
  // A pin takes the name of a switch, lamp, pin or chip it's wired to, since
  // those carry names people gave them; a bare NAND only gets a number.
  const named = (key: string) => {
    const { id: gateId, port } = parsePort(key);
    const gate = scope.gates.find((item) => item.id === gateId);
    if (!gate || gate.kind === "nand") return undefined;
    return [gate.label, pinLabel(gate, port, chips)].filter(Boolean).join(" ");
  };
  const outsideTargets = (from: string) =>
    scope.wires
      .filter((wire) => wire.from === from && !inside(wire.to))
      .map((wire) => wire.to);

  const boxes = inner.map((gate) => {
    const at = scope.positions[gate.id] ?? { x: 0, y: 0 };
    const size = sizeOf(gate, chips);
    return { gate, at, right: at.x + size.width };
  });
  const left = Math.min(...boxes.map(({ at }) => at.x));
  const top = Math.min(...boxes.map(({ at }) => at.y));
  const right = Math.max(...boxes.map((box) => box.right));
  const gap = 160;

  const taken = new Set(inner.map((gate) => gate.id));
  const gates: Gate[] = [...inner];
  const positions: Record<string, Point> = {};
  for (const { gate, at } of boxes) {
    positions[gate.id] = { x: at.x - left + gap, y: at.y - top };
  }
  const wires: Wire[] = scope.wires.filter(
    (wire) => inside(wire.from) && inside(wire.to),
  );
  const outerWires: Wire[] = scope.wires.filter(
    (wire) => !inside(wire.from) && !inside(wire.to),
  );

  const incoming = new Map<string, string>();
  for (const wire of scope.wires.filter(
    (item) => !inside(item.from) && inside(item.to),
  )) {
    let pin = incoming.get(wire.from);
    if (!pin) {
      pin = freeId(taken, "in");
      incoming.set(wire.from, pin);
      gates.push({
        id: pin,
        kind: "input",
        label: named(wire.from) ?? `In ${incoming.size}`,
      });
      positions[pin] = { x: 0, y: (incoming.size - 1) * 72 };
      outerWires.push({ from: wire.from, to: portKey(id, pin) });
    }
    wires.push({ from: portKey(pin, "out"), to: wire.to });
  }

  const outgoing = new Map<string, string>();
  for (const wire of scope.wires.filter(
    (item) => inside(item.from) && !inside(item.to),
  )) {
    let pin = outgoing.get(wire.from);
    if (!pin) {
      pin = freeId(taken, "out");
      outgoing.set(wire.from, pin);
      const target = outsideTargets(wire.from).map(named).find(Boolean);
      gates.push({
        id: pin,
        kind: "output",
        label: target ?? named(wire.from) ?? `Out ${outgoing.size}`,
      });
      positions[pin] = {
        x: right - left + 2 * gap,
        y: (outgoing.size - 1) * 72,
      };
      wires.push({ from: wire.from, to: portKey(pin, "in") });
    }
    outerWires.push({ from: portKey(id, pin), to: wire.to });
  }

  const chip = withPins({
    name,
    label,
    inputs: [],
    outputs: [],
    gates,
    wires,
    positions,
  });
  const outerPositions = Object.fromEntries(
    Object.entries(scope.positions).filter(([key]) => !chosen.has(key)),
  );
  return {
    scope: {
      gates: [
        ...scope.gates.filter((gate) => !chosen.has(gate.id)),
        { id, kind: "chip" as const, label, chip: name },
      ],
      wires: outerWires,
      positions: { ...outerPositions, [id]: { x: left, y: top } },
    },
    chips: { ...chips, [name]: chip },
    moved: inner.map((gate) => gate.id),
  };
}

// Renames flat signal ids after gates move into a chip, so latches inside
// keep their state.
export function renameSignals(
  signals: Signals,
  renames: { from: string; to: string }[],
) {
  const renamed: Signals = {};
  for (const [key, value] of Object.entries(signals)) {
    const rename = renames.find(
      ({ from }) => key === from || key.startsWith(`${from}/`),
    );
    renamed[rename ? rename.to + key.slice(rename.from.length) : key] = value;
  }
  return renamed;
}

// Puts a chip's gates back where it was, wired through its pins, so the
// circuit ticks exactly as before. Each moved gate keeps its id unless the
// level already has one, and `moved` says how they were renamed.
export function breakChip(
  scope: Scope,
  chips: Record<string, Chip>,
  id: string,
) {
  const instance = scope.gates.find((gate) => gate.id === id);
  const chip = chips[instance?.chip ?? ""];
  if (!instance || instance.kind !== "chip" || !chip) return undefined;
  const isPin = (gateId: string) => {
    const kind = chip.gates.find((gate) => gate.id === gateId)?.kind;
    return kind === "input" || kind === "output";
  };
  const inner = chip.gates.filter((gate) => !isPin(gate.id));

  const taken = new Set(
    scope.gates.map((gate) => gate.id).filter((key) => key !== id),
  );
  const names = new Map<string, string>();
  for (const gate of inner) {
    let name = gate.id;
    for (let number = 2; taken.has(name); number++)
      name = `${id}-${gate.id}-${number}`;
    taken.add(name);
    names.set(gate.id, name);
  }
  const renamed = (key: string) => {
    const { id: gateId, port } = parsePort(key);
    return portKey(names.get(gateId) ?? gateId, port);
  };

  const base = scope.positions[id] ?? { x: 0, y: 0 };
  const left = Math.min(
    ...inner.map((gate) => chip.positions[gate.id]?.x ?? 0),
  );
  const positions = Object.fromEntries(
    Object.entries(scope.positions).filter(([key]) => key !== id),
  );
  for (const gate of inner) {
    const at = chip.positions[gate.id] ?? { x: 0, y: 0 };
    positions[names.get(gate.id) ?? gate.id] = {
      x: base.x + at.x - left,
      y: base.y + at.y,
    };
  }

  const touches = (key: string) => parsePort(key).id === id;
  const into = new Map(
    scope.wires
      .filter((wire) => touches(wire.to))
      .map((wire) => [parsePort(wire.to).port, wire.from]),
  );
  const outOf = new Map<string, string>();
  const wires: Wire[] = scope.wires.filter(
    (wire) => !touches(wire.from) && !touches(wire.to),
  );
  for (const wire of chip.wires) {
    const from = parsePort(wire.from);
    const source = isPin(from.id) ? into.get(from.id) : renamed(wire.from);
    if (source === undefined) continue;
    const to = parsePort(wire.to);
    if (isPin(to.id)) outOf.set(to.id, source);
    else wires.push({ from: source, to: renamed(wire.to) });
  }
  for (const wire of scope.wires.filter((item) => touches(item.from))) {
    const source = outOf.get(parsePort(wire.from).port);
    if (source !== undefined) wires.push({ from: source, to: wire.to });
  }

  return {
    scope: {
      gates: [
        ...scope.gates.filter((gate) => gate.id !== id),
        ...inner.map((gate) => ({
          ...gate,
          id: names.get(gate.id) ?? gate.id,
        })),
      ],
      wires,
      positions,
    },
    moved: inner.map((gate) => ({
      from: `${id}/${gate.id}`,
      to: names.get(gate.id) ?? gate.id,
    })),
  };
}
