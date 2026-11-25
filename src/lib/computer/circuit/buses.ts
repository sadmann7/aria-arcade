/**
 * Draws a chip's numbered pins as buses. Wires that join the same two ports
 * once each pin is shown as its bus become one link, drawn as one wire with
 * its value as a number. Only the drawing changes: the circuit keeps a wire
 * per bit.
 */
import {
  busOf,
  type Chip,
  type Gate,
  parsePort,
  portKey,
  type Wire,
} from "@/lib/circuit/circuit";

export interface Link {
  key: string;
  from: string;
  to: string;
  wires: Wire[];
  // Each wire's place in the number the link shows: its pin's place in the
  // bus it goes into, so a partly wired bus reads as that bus would.
  bits: number[];
}

export function linkKey(from: string, to: string) {
  return `${from}>${to}`;
}

// The port a pin is drawn at: its bus, when it's in one.
export function shownPort(
  key: string,
  gateOf: (id: string) => Gate | undefined,
  chips: Record<string, Chip>,
) {
  const { id, port } = parsePort(key);
  const gate = gateOf(id);
  const bus = gate && busOf(gate, port, chips);
  return bus ? portKey(id, bus.name) : key;
}

function placeIn(
  key: string,
  gateOf: (id: string) => Gate | undefined,
  chips: Record<string, Chip>,
) {
  const { id, port } = parsePort(key);
  const gate = gateOf(id);
  const bus = gate && busOf(gate, port, chips);
  return bus ? bus.pins.indexOf(port) : -1;
}

const cached = new WeakMap<Wire[], WeakMap<Gate[], WeakMap<object, Link[]>>>();

export function linksOf(
  gates: Gate[],
  wires: Wire[],
  chips: Record<string, Chip>,
): Link[] {
  let byGates = cached.get(wires);
  if (!byGates) {
    byGates = new WeakMap();
    cached.set(wires, byGates);
  }
  let byChips = byGates.get(gates);
  if (!byChips) {
    byChips = new WeakMap();
    byGates.set(gates, byChips);
  }
  const found = byChips.get(chips);
  if (found) return found;

  const index = new Map(gates.map((gate) => [gate.id, gate]));
  const gateOf = (id: string) => index.get(id);
  const links = new Map<string, Link>();
  for (const wire of wires) {
    const from = shownPort(wire.from, gateOf, chips);
    const to = shownPort(wire.to, gateOf, chips);
    const key = linkKey(from, to);
    const link = links.get(key) ?? { key, from, to, wires: [], bits: [] };
    link.wires.push(wire);
    const place = placeIn(wire.to, gateOf, chips);
    link.bits.push(place === -1 ? placeIn(wire.from, gateOf, chips) : place);
    links.set(key, link);
  }
  const result = [...links.values()];
  byChips.set(chips, result);
  return result;
}

export function linkValue(link: Link, on: (wire: Wire) => boolean) {
  let value = 0;
  link.wires.forEach((wire, index) => {
    if (on(wire)) value += 2 ** (link.bits[index] ?? 0);
  });
  return value;
}

export function formatValue(value: number, width: number) {
  if (width <= 8) return String(value);
  const digits = value.toString(16).padStart(Math.ceil(width / 4), "0");
  return `0x${digits}`;
}
