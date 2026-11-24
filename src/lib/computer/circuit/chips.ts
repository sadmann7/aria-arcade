/**
 * Chips flatten into the gates inside them before simulating. Pins add no
 * delay, so a circuit built from chips ticks exactly like the same gates laid
 * out flat. A gate inside a chip is named by the path of chips around it, like
 * `alu/carry/n5`.
 */
import {
  type Circuit,
  type Gate,
  type GateKind,
  inputsOf,
  parsePort,
  portKey,
  type Signals,
  type Wire,
} from "@/lib/circuit/circuit";

const deepest = 64;

function isPrimitive(kind: GateKind) {
  return kind === "switch" || kind === "nand" || kind === "lamp";
}

function scopeOf(id: string) {
  const slash = id.lastIndexOf("/");
  return slash === -1
    ? undefined
    : { chip: id.slice(0, slash), pin: id.slice(slash + 1) };
}

export function flatten(circuit: Circuit) {
  const chips = circuit.chips ?? {};
  const gates: Gate[] = [];
  const kinds = new Map<string, GateKind>();
  const driver = new Map<string, string>();
  const held: Signals = {};

  const visit = (inner: Circuit, prefix: string, depth: number) => {
    if (depth > deepest) throw new Error(`Chips nest deeper than ${deepest}.`);
    for (const gate of inner.gates) {
      const id = prefix + gate.id;
      kinds.set(id, gate.kind);
      if (isPrimitive(gate.kind)) gates.push({ ...gate, id });
      if (gate.kind !== "chip") continue;
      const chip = chips[gate.chip ?? ""];
      if (!chip) throw new Error(`No chip named ${gate.chip}.`);
      visit(chip, `${id}/`, depth + 1);
      for (const [key, value] of Object.entries(chip.held ?? {})) {
        held[`${id}/${key}`] = value;
      }
    }
    for (const wire of inner.wires) {
      driver.set(prefix + wire.to, prefix + wire.from);
    }
  };
  visit(circuit, "", 0);

  // Follows pins until it reaches the gate that drives an output port.
  const resolve = (key: string, hops = 0): string | undefined => {
    if (hops > deepest * 4) return undefined;
    const { id, port } = parsePort(key);
    const kind = kinds.get(id);
    if (kind === "switch" || kind === "nand") return id;
    let next: string | undefined;
    if (kind === "chip") next = driver.get(portKey(`${id}/${port}`, "in"));
    const scope = kind === "input" ? scopeOf(id) : undefined;
    if (scope) next = driver.get(portKey(scope.chip, scope.pin));
    return next === undefined ? undefined : resolve(next, hops + 1);
  };

  const wires: Wire[] = [];
  for (const gate of gates) {
    for (const port of inputsOf(gate.kind)) {
      const to = portKey(gate.id, port);
      const from = driver.get(to);
      const source = from === undefined ? undefined : resolve(from);
      if (source !== undefined)
        wires.push({ from: portKey(source, "out"), to });
    }
  }
  return { gates, wires, held, resolve };
}

type Flat = ReturnType<typeof flatten>;

const noChips = {};

// Edits replace a circuit's lists rather than change them, so they're safe
// keys.
const flattened = new WeakMap<Gate[], WeakMap<Wire[], WeakMap<object, Flat>>>();

export function flat(circuit: Circuit): Flat {
  let byWires = flattened.get(circuit.gates);
  if (!byWires) {
    byWires = new WeakMap();
    flattened.set(circuit.gates, byWires);
  }
  let byChips = byWires.get(circuit.wires);
  if (!byChips) {
    byChips = new WeakMap();
    byWires.set(circuit.wires, byChips);
  }
  const chips = circuit.chips ?? noChips;
  let result = byChips.get(chips);
  if (!result) {
    result = flatten(circuit);
    byChips.set(chips, result);
  }
  return result;
}
