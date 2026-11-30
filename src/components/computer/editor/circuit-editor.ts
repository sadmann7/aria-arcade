"use client";

import {
  announce,
  type ConnectDraft,
  createChange,
  createConnect,
  createController,
  createLasso,
  createMove,
  createRovingFocus,
  createUndoStack,
  createViewport,
  css,
  definePrimitive,
  type LassoDraft,
  live,
  matchesShortcut,
  type MoveDraft,
  type MovePoint,
  selects,
  spatialMove,
} from "@ui-sdk/core";
import { createParts } from "@ui-sdk/react/primitive";

import {
  formatValue,
  type Link,
  linkKey,
  linksOf,
  linkValue,
} from "@/lib/computer/circuit/buses";
import { flat } from "@/lib/computer/circuit/chips";
import {
  busOf,
  type Chip,
  type Circuit,
  facePorts,
  type Gate,
  type GateKind,
  gateSize,
  type Layout,
  parsePort,
  pinLabel,
  portKey,
  portOffset,
  portsOf,
  type Signals,
  sizeOf,
  type Wire,
} from "@/lib/computer/circuit/circuit";
import {
  breakChip,
  canConnect,
  connect as connectWire,
  holds,
  makeChip,
  nextLabel,
  pruneWires,
  renameSignals,
  type Scope,
  withPins,
} from "@/lib/computer/circuit/edit";
import { compile } from "@/lib/computer/circuit/engine";
import { isSame, step } from "@/lib/computer/circuit/simulate";

// Lets the inspector rename gates and chips from outside the board.
export function createCircuitController() {
  return createController<{
    rename: (id: string, label: string) => void;
    renameChip: (name: string, label: string) => void;
  }>();
}

interface CircuitEditorOptions {
  layout: Layout;
  controller?: ReturnType<typeof createCircuitController>;
  tickMs?: number;
  fitTop?: number;
  summary?: (signals: Signals) => string;
}

interface Viewport {
  x: number;
  y: number;
  zoom: number;
}

interface Crumb {
  id: string;
  label: string;
}

interface CircuitEditorState {
  gates: Gate[];
  wires: Wire[];
  positions: Record<string, MovePoint>;
  chips: Record<string, Chip>;
  path: Crumb[];
  top: Scope;
  shown: Record<string, boolean>;
  values: Record<string, string>;
  buses: boolean;
  selected: string[];
  lasso: LassoDraft | null;
  moving: MoveDraft | null;
  connecting: ConnectDraft | null;
  viewport: Viewport;
  focused: string | null;
  switches: Signals;
  signals: Signals;
  tick: number;
  running: boolean;
  fast: boolean;
  rate: number;
  stable: boolean;
  canUndo: boolean;
  canRedo: boolean;
}

interface Rename {
  from: string;
  to: string;
}

interface Edit {
  top: Scope;
  chips: Record<string, Chip>;
  action: string;
  renames?: Rename[];
}

interface Snapshot {
  signals: Signals;
  switches: Signals;
  tick: number;
}

interface KeyedProps {
  value: string;
}

interface WireProps {
  value: string;
  from: string;
  to: string;
  width: number;
}

const portNames: Record<string, string> = {
  a: "input A",
  b: "input B",
  in: "input",
  out: "output",
};

function gateAt(state: CircuitEditorState, id: string): MovePoint {
  const at = state.positions[id] ?? { x: 0, y: 0 };
  const draft = state.moving;
  if (!draft?.keys.includes(id)) return at;
  return { x: at.x + draft.dx, y: at.y + draft.dy };
}

const indexes = new WeakMap<Gate[], Map<string, Gate>>();

function gateById(gates: Gate[], id: string) {
  let index = indexes.get(gates);
  if (!index) {
    index = new Map(gates.map((gate) => [gate.id, gate]));
    indexes.set(gates, index);
  }
  return index.get(id);
}

function portPoint(state: CircuitEditorState, key: string): MovePoint {
  const { id, port } = parsePort(key);
  const at = gateAt(state, id);
  const gate = gateById(state.gates, id);
  const offset = gate
    ? portOffset(gate, port, state.chips, state.buses)
    : { x: 0, y: 0 };
  return { x: at.x + offset.x, y: at.y + offset.y };
}

// With buses off, every wire is a link of its own.
const unbused = new WeakMap<Wire[], Link[]>();

export function linksOn(
  state: Pick<CircuitEditorState, "gates" | "wires" | "chips" | "buses">,
) {
  if (state.buses) return linksOf(state.gates, state.wires, state.chips);
  let links = unbused.get(state.wires);
  if (!links) {
    links = state.wires.map((wire) => ({
      key: linkKey(wire.from, wire.to),
      from: wire.from,
      to: wire.to,
      wires: [wire],
      bits: [0],
    }));
    unbused.set(state.wires, links);
  }
  return links;
}

function isShownInput(state: CircuitEditorState, key: string) {
  const { id, port } = parsePort(key);
  const gate = gateById(state.gates, id);
  return gate
    ? facePorts(gate, state.chips, state.buses).inputs.includes(port)
    : false;
}

function isShownOutput(state: CircuitEditorState, key: string) {
  const { id, port } = parsePort(key);
  const gate = gateById(state.gates, id);
  return gate
    ? facePorts(gate, state.chips, state.buses).outputs.includes(port)
    : false;
}

function busAt(state: CircuitEditorState, key: string) {
  const { id, port } = parsePort(key);
  const gate = gateById(state.gates, id);
  const bus = gate && busOf(gate, port, state.chips);
  return bus?.name === port ? bus.pins.map((pin) => portKey(id, pin)) : [];
}

function canWire(state: CircuitEditorState, from: string, to: string) {
  const sources = busAt(state, from);
  const targets = busAt(state, to);
  if (sources.length === 0 && targets.length === 0)
    return canConnect(state, from, to);
  if (sources.length > 0 && targets.length > 0) {
    if (sources.length !== targets.length) return false;
  }
  if (parsePort(from).id === parsePort(to).id) return false;
  if (isShownInput(state, from) || !isShownInput(state, to)) return false;
  if (sources.length > 0 || isShownOutput(state, from)) {
    // A single wire into a bus takes its lowest free pin, so a full bus
    // takes one only from a source already wired into it, to remove it.
    if (sources.length > 0 || targets.length === 0) return true;
    const used = new Set(state.wires.map((wire) => wire.to));
    return (
      targets.some((pin) => !used.has(pin)) ||
      state.wires.some(
        (wire) => wire.from === from && targets.includes(wire.to),
      )
    );
  }
  return false;
}

// Wires a bus to a bus pin by pin, a single output into a bus's lowest free
// pin, or a bus's first unwired pin into a single input. Wiring the same
// pair again removes what it wired.
function wireBuses(state: CircuitEditorState, from: string, to: string) {
  const sources = busAt(state, from);
  const targets = busAt(state, to);
  if (sources.length === 0 && targets.length === 0)
    return connectWire(state, from, to);
  if (targets.length === 0) {
    const wired = state.wires.find(
      (wire) => wire.to === to && sources.includes(wire.from),
    );
    const used = new Set(state.wires.map((wire) => wire.from));
    const pin =
      wired?.from ?? sources.find((item) => !used.has(item)) ?? sources[0];
    return connectWire(state, pin ?? from, to);
  }
  if (sources.length === 0) {
    const into = state.wires.filter(
      (wire) => wire.from === from && targets.includes(wire.to),
    );
    if (into.length > 0)
      return state.wires.filter((wire) => !into.includes(wire));
    const used = new Set(state.wires.map((wire) => wire.to));
    const pin = targets.find((item) => !used.has(item));
    return pin ? [...state.wires, { from, to: pin }] : state.wires;
  }
  const pairs = sources.map((source, bit) => ({
    from: source,
    to: targets[bit] ?? "",
  }));
  const has = new Set(state.wires.map((wire) => `${wire.from}>${wire.to}`));
  const all = pairs.every((pair) => has.has(`${pair.from}>${pair.to}`));
  const taken = new Set(targets);
  const others = state.wires.filter((wire) => !taken.has(wire.to));
  return all ? others : [...others, ...pairs];
}

function simulated(state: CircuitEditorState): Circuit {
  const { gates, wires } = state.top;
  return { gates, wires, chips: state.chips };
}

// The level the path points at, cut short where a chip on it is gone.
function scopeAt(top: Scope, chips: Record<string, Chip>, path: Crumb[]) {
  let scope = top;
  let name: string | undefined;
  const valid: Crumb[] = [];
  for (const crumb of path) {
    const gate = gateById(scope.gates, crumb.id);
    const chip = chips[gate?.chip ?? ""];
    if (!gate || !chip) break;
    scope = chip;
    name = chip.name;
    valid.push({ id: crumb.id, label: gate.label });
  }
  return { scope, name, path: valid };
}

function prefixOf(path: Crumb[]) {
  return path.map((crumb) => `${crumb.id}/`).join("");
}

// What each gate, port and wire on the open level shows, through the pins of
// the chips around it.
function shownOf(state: CircuitEditorState) {
  const { resolve, driven } = flat(simulated(state));
  const prefix = prefixOf(state.path);
  const on = (id: string | undefined) =>
    id === undefined ? false : Boolean(state.signals[id]);
  const shown: Record<string, boolean> = {};
  for (const gate of state.gates) {
    const { inputs, outputs } = portsOf(gate, state.chips);
    for (const port of outputs) {
      shown[portKey(gate.id, port)] = on(
        resolve(prefix + portKey(gate.id, port)),
      );
    }
    for (const port of inputs) {
      shown[portKey(gate.id, port)] = on(
        driven(prefix + portKey(gate.id, port)),
      );
    }
    shown[gate.id] =
      gate.kind === "switch"
        ? Boolean(state.switches[gate.id])
        : gate.kind === "nand" || gate.kind === "lamp"
          ? on(prefix + gate.id)
          : gate.kind === "input"
            ? Boolean(shown[portKey(gate.id, "out")])
            : gate.kind === "output"
              ? Boolean(shown[portKey(gate.id, "in")])
              : false;
  }
  const values: Record<string, string> = {};
  if (state.buses) {
    for (const gate of state.gates) {
      const { inputs, outputs } = facePorts(gate, state.chips, true);
      for (const port of [...inputs, ...outputs]) {
        const pins = busAt(state, portKey(gate.id, port));
        if (pins.length > 0)
          shown[portKey(gate.id, port)] = pins.some((pin) => shown[pin]);
      }
    }
  }
  for (const link of linksOn(state)) {
    const on = (wire: Wire) => Boolean(shown[wire.from]);
    shown[link.key] = link.wires.some(on);
    if (link.wires.length > 1) {
      values[link.key] = formatValue(
        linkValue(link, on),
        Math.max(...link.bits) + 1,
      );
    }
  }
  return { shown, values };
}

function curve(from: MovePoint, to: MovePoint) {
  const reach = Math.abs(to.x - from.x) / 2;
  // A wire that runs backwards would loop as far out as it is long.
  const bend = Math.max(32, to.x < from.x ? Math.min(reach, 96) : reach);
  return `M ${from.x} ${from.y} C ${from.x + bend} ${from.y}, ${to.x - bend} ${to.y}, ${to.x} ${to.y}`;
}

// A wire's curve is symmetric, so it passes halfway between its ends.
function midpoint(
  state: CircuitEditorState,
  wire: { from: string; to: string },
) {
  const from = portPoint(state, wire.from);
  const to = portPoint(state, wire.to);
  return { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
}

function draftPath(state: CircuitEditorState) {
  const draft = state.connecting;
  if (!draft) return "";
  const from = portPoint(state, draft.from);
  const to = draft.to ? portPoint(state, draft.to) : { x: draft.x, y: draft.y };
  return curve(from, to);
}

function sourceOf(key: string) {
  return parsePort(key).id;
}

// The board's parts read signals only through `shown`, so a tick reaches just
// the gates, ports and wires whose signal changed.
const ticking = {
  values: [],
  signals: [],
  switches: [],
  tick: [],
  fast: [],
  rate: [],
  stable: [],
  running: [],
  canUndo: [],
  canRedo: [],
  viewport: [],
} as const;

function movedWith<Props>(
  values: (part: { key: string; props: Props }) => readonly string[],
) {
  return {
    values,
    moved: (
      previous: MoveDraft | null,
      next: MoveDraft | null,
      notify: (name: string) => void,
    ) => {
      for (const key of previous?.keys ?? []) notify(key);
      for (const key of next?.keys ?? []) notify(key);
    },
  };
}

// The toolbar floats over the bottom of the board and, on wide screens, the
// help, inspector and chip panels down its left, so fitting leaves room.
const fitInset = { top: 24, right: 32, bottom: 88, left: 32 };

const panelsLeft = 352;

const panelsShown = 720;

let nextId = 0;

function freshId(base: string) {
  return `${base}-${Date.now().toString(36)}-${nextId++}`;
}

export const circuitEditor = definePrimitive({
  name: "circuit-editor",
  options: {
    layout: "value",
    controller: "value",
    tickMs: "number",
    fitTop: "number",
    summary: "value",
  },
  state: (options: CircuitEditorOptions) => ({
    gates: options.layout.gates,
    wires: options.layout.wires,
    positions: options.layout.positions,
    chips: options.layout.chips ?? {},
    path: [] as Crumb[],
    top: {
      gates: options.layout.gates,
      wires: options.layout.wires,
      positions: options.layout.positions,
    },
    shown: {} as Record<string, boolean>,
    values: {} as Record<string, string>,
    buses: true,
    selected: [] as string[],
    lasso: null as LassoDraft | null,
    moving: null as MoveDraft | null,
    connecting: null as ConnectDraft | null,
    viewport: { x: 24, y: 24, zoom: 1 },
    focused: null as string | null,
    switches: options.layout.switches ?? {},
    signals: options.layout.signals ?? {},
    tick: 0,
    running: true,
    fast: false,
    rate: 0,
    stable: false,
    canUndo: false,
    canRedo: false,
  }),
  live: ["viewport", "moving", "connecting", "lasso"],
  api: (context) => {
    const { store } = context;
    const change = createChange(context);
    const root = () => context.element("root");
    const gateLabel = (id: string) =>
      store.get().gates.find((gate) => gate.id === id)?.label ?? id;

    const editOf = (action: string, renames?: Rename[]): Edit => {
      const { top, chips } = store.get();
      return { top, chips, action, ...(renames ? { renames } : {}) };
    };
    let current = editOf("");
    const edits = createUndoStack<Edit>(current, {
      limit: 200,
      groupDelay: 800,
    });
    const syncEdits = () =>
      store.set({ canUndo: edits.canUndo(), canRedo: edits.canRedo() });

    // Writes the open level back to where it lives: the top-level circuit, or
    // the chip it shows, which changes every copy of that chip.
    const writeBack = () => {
      const state = store.get();
      const scope = {
        gates: state.gates,
        wires: state.wires,
        positions: state.positions,
      };
      const { name } = scopeAt(state.top, state.chips, state.path);
      const chip = name ? state.chips[name] : undefined;
      if (!name || !chip) {
        store.set({ top: scope });
        return;
      }
      const edited = {
        ...state.chips,
        [name]: withPins({ ...chip, ...scope }),
      };
      const chips = Object.fromEntries(
        Object.entries(edited).map(([key, item]) => [
          key,
          pruneWires(item, edited),
        ]),
      );
      store.set({ chips, top: pruneWires(state.top, chips) });
    };
    const commit = (
      action: string,
      options: { group?: string; renames?: Rename[] } = {},
    ) => {
      writeBack();
      current = editOf(action, options.renames);
      edits.record(
        current,
        options.group ? { group: options.group } : undefined,
      );
      syncEdits();
    };
    const refreshScope = () => {
      const state = store.get();
      const { scope, path } = scopeAt(state.top, state.chips, state.path);
      const kept = new Set(scope.gates.map((gate) => gate.id));
      store.set({
        path: path.length === state.path.length ? state.path : path,
        gates: scope.gates,
        wires: scope.wires,
        positions: scope.positions,
        selected: state.selected.filter((id) => kept.has(id)),
        focused:
          state.focused && kept.has(state.focused) ? state.focused : null,
        moving: null,
        connecting: null,
      });
      views.splice(path.length);
    };
    const applyRenames = (renames: Rename[]) => {
      store.set({ signals: renameSignals(store.get().signals, renames) });
      history.map((entry) => ({
        ...entry,
        signals: renameSignals(entry.signals, renames),
      }));
    };
    const restoreEdit = (edit: Edit, message: string) => {
      store.set({ top: edit.top, chips: edit.chips, stable: false });
      refreshScope();
      current = edit;
      syncEdits();
      announce(message);
    };
    const undoEdit = () => {
      const undone = current;
      const previous = edits.undo();
      if (!previous) return;
      restoreEdit(previous, `Undid ${undone.action}.`);
      if (undone.renames) {
        applyRenames(
          undone.renames.map(({ from, to }) => ({ from: to, to: from })),
        );
      }
    };
    const redoEdit = () => {
      const next = edits.redo();
      if (!next) return;
      restoreEdit(next, `Redid ${next.action}.`);
      if (next.renames) applyRenames(next.renames);
    };

    const viewport = createViewport<CircuitEditorState>(context, {
      key: "viewport",
      surface: root,
      minZoom: () => 0.2,
      maxZoom: () => 3,
      message: (zoom) => `Board at ${Math.round(zoom * 100)} percent`,
    });

    const move = createMove<CircuitEditorState>(context, {
      key: "positions",
      draft: "moving",
      step: () => 8,
      scale: () => store.get().viewport.zoom,
      label: gateLabel,
      group: (key) => {
        const { selected } = store.get();
        return selected.includes(key) ? selected : [key];
      },
      set: (positions, details) => {
        const moved = Object.keys(positions).filter(
          (id) => positions[id] !== store.get().positions[id],
        );
        if (!change("positions", positions, details)) return false;
        const label = moved.length === 1 ? gateLabel(moved[0] ?? "") : "gates";
        commit(`moving ${label}`, {
          group:
            details.reason === "move-key"
              ? `move:${moved.join(",")}`
              : undefined,
        });
        return true;
      },
    });

    const inside = () => store.get().path.length > 0;

    const lasso = createLasso<CircuitEditorState>(context, {
      slot: "gate",
      draft: "lasso",
      selected: () => store.get().selected,
      set: (keys) => {
        store.set({ selected: keys });
        return true;
      },
      message: (count) => `${count} ${count === 1 ? "gate" : "gates"} selected`,
    });
    const select = (keys: string[]) => store.set({ selected: keys });
    const toggleSelected = (key: string) => {
      const { selected } = store.get();
      const next = selected.includes(key)
        ? selected.filter((item) => item !== key)
        : [...selected, key];
      select(next);
      announce(
        `${next.length} ${next.length === 1 ? "gate" : "gates"} selected.`,
      );
    };

    const connect = createConnect<CircuitEditorState>(context, {
      slot: "port",
      draft: "connecting",
      canConnect: (from, to) => canWire(store.get(), from, to),
      point: (x, y) => viewport.toCanvas(x, y),
      label: (key) => {
        const { id, port } = parsePort(key);
        const gate = gateById(store.get().gates, id);
        const pin = gate && pinLabel(gate, port, store.get().chips);
        return `${gateLabel(id)} ${pin ?? portNames[port] ?? port}`;
      },
      connect: (from, to, details) => {
        const state = store.get();
        const wires = wireBuses(state, from, to);
        if (!change("wires", wires, details)) return false;
        const added = wires.length >= state.wires.length;
        commit(
          `${added ? "wiring" : "unwiring"} ${gateLabel(sourceOf(from))} to ${gateLabel(sourceOf(to))}`,
        );
        return true;
      },
    });

    const roving = createRovingFocus<CircuitEditorState, KeyedProps>(context, {
      slot: "gate",
      key: "focused",
      move: spatialMove(),
    });

    const startSignals = () => context.options().layout.signals ?? {};
    const history = createUndoStack<Snapshot>(
      {
        signals: startSignals(),
        switches: context.options().layout.switches ?? {},
        tick: 0,
      },
      { limit: 2000 },
    );
    const snapshot = (): Snapshot => {
      const { signals, switches, tick } = store.get();
      return { signals, switches, tick };
    };

    const advance = (limit: number) => {
      const state = store.get();
      let signals = state.signals;
      let count = 0;
      let settled = false;
      while (count < limit) {
        const next = step(simulated(state), signals, state.switches);
        if (isSame(next, signals)) {
          settled = true;
          break;
        }
        signals = next;
        count++;
        history.record({
          signals,
          switches: state.switches,
          tick: state.tick + count,
        });
      }
      const announced = settled && !state.stable;
      if (count > 0 || announced) {
        store.set({ signals, tick: state.tick + count, stable: settled });
      }
      if (announced) {
        const summary = context.options().summary?.(signals);
        announce(
          `Settled after ${state.tick + count} ticks.${summary ? ` ${summary}.` : ""}`,
        );
      }
      return count;
    };

    let shownFrom: unknown[] = [];
    const showSignals = () => {
      const state = store.get();
      const from = [
        state.signals,
        state.switches,
        state.gates,
        state.wires,
        state.path,
        state.chips,
        state.buses,
      ];
      if (from.every((value, index) => value === shownFrom[index])) return;
      shownFrom = from;
      store.set(shownOf(state));
    };
    showSignals();
    context.onDestroy(store.subscribe(showSignals));

    const views: Viewport[] = [];
    const open = (id: string) => {
      const state = store.get();
      const gate = gateById(state.gates, id);
      const chip = state.chips[gate?.chip ?? ""];
      if (!gate || !chip) return;
      views.push(state.viewport);
      store.set({
        path: [...state.path, { id, label: gate.label }],
        selected: [],
        gates: chip.gates,
        wires: chip.wires,
        positions: chip.positions,
        focused: null,
        moving: null,
        connecting: null,
      });
      announce(`Opened ${gate.label}, ${chip.label}. Press Escape to go back.`);
      requestAnimationFrame(() => {
        fit();
        root()?.focus();
      });
    };
    const leaveTo = (depth: number) => {
      const state = store.get();
      if (depth >= state.path.length) return;
      const { scope, path } = scopeAt(
        state.top,
        state.chips,
        state.path.slice(0, depth),
      );
      const left = state.path[depth];
      store.set({
        path,
        selected: [],
        gates: scope.gates,
        wires: scope.wires,
        positions: scope.positions,
        focused: null,
        moving: null,
        connecting: null,
      });
      const view = views.splice(depth).at(0);
      if (view) viewport.setViewport(view, { reason: "imperative" });
      announce(`Back to ${path.at(-1)?.label ?? "the board"}.`);
      if (left) requestAnimationFrame(() => roving.focus(left.id));
    };

    // Runs the compiled engine for most of a frame, then shows where it got
    // to. It ticks exactly like `step`, so only the frames in between are
    // skipped.
    let measured = { ticks: 0, since: 0 };
    const fastFrame = (budget: number) => {
      const state = store.get();
      const engine = compile(simulated(state));
      const switches = engine.switchesOf(state.switches);
      let current = engine.load(state.signals);
      const start = performance.now();
      let ticks = 0;
      let settled = false;
      while (!settled && performance.now() - start < budget) {
        const result = engine.run(current, switches, 512, true);
        current = result.state;
        ticks += result.ticks;
        settled = result.stable;
      }
      const now = performance.now();
      measured.ticks += ticks;
      if (now - measured.since >= 500) {
        store.set({
          rate: Math.round((measured.ticks * 1000) / (now - measured.since)),
        });
        measured = { ticks: 0, since: now };
      }
      if (ticks === 0) {
        if (settled && !state.stable) store.set({ stable: true });
        return;
      }
      const signals = engine.read(current);
      store.set({ signals, tick: state.tick + ticks, stable: settled });
      history.record({
        signals,
        switches: state.switches,
        tick: state.tick + ticks,
      });
    };

    let timer: ReturnType<typeof setInterval> | undefined;
    let frame: number | undefined;
    const stopTimer = () => {
      clearInterval(timer);
      timer = undefined;
      if (frame !== undefined) cancelAnimationFrame(frame);
      frame = undefined;
    };
    const startTimer = () => {
      stopTimer();
      if (!store.get().fast) {
        timer = setInterval(() => advance(1), context.options().tickMs ?? 90);
        return;
      }
      measured = { ticks: 0, since: performance.now() };
      // A drag or a wire being drawn gets most of each frame, so it keeps up.
      const loop = () => {
        const { moving, connecting, lasso } = store.get();
        fastFrame(moving || connecting || lasso ? 3 : 10);
        frame = requestAnimationFrame(loop);
      };
      frame = requestAnimationFrame(loop);
    };
    context.onDestroy(stopTimer);

    const setFast = (fast: boolean) => {
      store.set({ fast, rate: 0 });
      if (store.get().running) startTimer();
      announce(fast ? "Fast mode on." : "Fast mode off. One tick at a time.");
    };

    const setRunning = (running: boolean) => {
      store.set({ running });
      if (running) startTimer();
      else stopTimer();
    };

    const settle = () => {
      const limit = 500;
      if (advance(limit) === limit) {
        announce(`Still changing after ${limit} ticks. Something oscillates.`);
      }
    };

    const toggle = (id: string) => {
      const { switches } = store.get();
      store.set({
        switches: { ...switches, [id]: !switches[id] },
        stable: false,
      });
      history.record(snapshot());
    };

    const back = () => {
      setRunning(false);
      const previous = history.undo();
      if (previous) store.set({ ...previous, stable: false });
    };

    const forward = () => {
      const next = history.redo();
      if (next) store.set({ ...next, stable: false });
      else advance(1);
    };

    const reset = () => {
      store.set({ signals: startSignals(), tick: 0, stable: false });
      history.reset(snapshot());
    };

    const center = () => {
      const frame = root()?.getBoundingClientRect();
      return frame
        ? viewport.toCanvas(
            frame.left + frame.width / 2,
            frame.top + frame.height / 2,
          )
        : { x: 0, y: 0 };
    };

    const place = (gate: Gate, size = gateSize) => {
      const state = store.get();
      const at = center();
      store.set({
        gates: [...state.gates, gate],
        positions: {
          ...state.positions,
          [gate.id]: {
            x: Math.round(at.x - size.width / 2),
            y: Math.round(at.y - size.height / 2),
          },
        },
        stable: false,
      });
      commit(`adding ${gate.label}`);
      announce(`Added ${gate.label}.`);
      queueMicrotask(() => roving.focus(gate.id));
    };

    // Switches belong on the top level and pins inside a chip.
    const addGate = (kind: GateKind) => {
      if (kind === "switch" && inside()) return;
      if ((kind === "input" || kind === "output") && !inside()) return;
      const state = store.get();
      place({ id: freshId(kind), kind, label: nextLabel(state.gates, kind) });
    };

    const placeChip = (name: string) => {
      const state = store.get();
      const chip = state.chips[name];
      const { name: open } = scopeAt(state.top, state.chips, state.path);
      if (!chip) return;
      if (open && holds(state.chips, name, open)) {
        announce(`${chip.label} holds this chip, so it can't go inside it.`);
        return;
      }
      const taken = new Set(state.gates.map((gate) => gate.label));
      let number = 1;
      while (taken.has(`${chip.label} ${number}`)) number++;
      const gate: Gate = {
        id: freshId("chip"),
        kind: "chip",
        label: `${chip.label} ${number}`,
        chip: name,
      };
      place(gate, sizeOf(gate, state.chips, state.buses));
    };

    const remove = (id: string) => {
      const state = store.get();
      const ids = state.selected.includes(id) ? state.selected : [id];
      const gone = new Set(ids);
      const label = ids.length === 1 ? gateLabel(id) : `${ids.length} gates`;
      store.set({
        gates: state.gates.filter((gate) => !gone.has(gate.id)),
        wires: state.wires.filter(
          (wire) =>
            !gone.has(parsePort(wire.from).id) &&
            !gone.has(parsePort(wire.to).id),
        ),
        selected: state.selected.filter((key) => !gone.has(key)),
        stable: false,
      });
      commit(`removing ${label}`);
      announce(`Removed ${label}.`);
    };

    const breakSelected = () => {
      const state = store.get();
      const ids = state.selected.filter(
        (id) => gateById(state.gates, id)?.kind === "chip",
      );
      if (ids.length === 0) {
        announce("Select a chip to break it apart.");
        return;
      }
      const prefix = prefixOf(state.path);
      let scope: Scope = state;
      const renames: Rename[] = [];
      const moved: string[] = [];
      for (const id of ids) {
        const broken = breakChip(scope, state.chips, id);
        if (!broken) continue;
        scope = broken.scope;
        for (const rename of broken.moved) {
          renames.push({ from: prefix + rename.from, to: prefix + rename.to });
          moved.push(rename.to);
        }
      }
      const label =
        ids.length === 1 ? gateLabel(ids[0] ?? "") : `${ids.length} chips`;
      store.set({
        gates: scope.gates,
        wires: scope.wires,
        positions: scope.positions,
        selected: moved,
        stable: false,
      });
      applyRenames(renames);
      commit(`breaking ${label} apart`, { renames });
      announce(`Broke ${label} apart into ${moved.length} gates.`);
    };

    const rename = (id: string, label: string) => {
      const state = store.get();
      const gate = gateById(state.gates, id);
      const name = label.trim();
      if (!gate || !name || name === gate.label) return;
      store.set({
        gates: state.gates.map((item) =>
          item.id === id ? { ...item, label: name } : item,
        ),
      });
      commit(`renaming ${gate.label} to ${name}`);
      announce(`Renamed ${gate.label} to ${name}.`);
    };

    const renameChip = (name: string, label: string) => {
      const state = store.get();
      const chip = state.chips[name];
      const next = label.trim();
      if (!chip || !next || next === chip.label) return;
      store.set({
        chips: { ...state.chips, [name]: { ...chip, label: next } },
      });
      commit(`renaming chip ${chip.label} to ${next}`);
      announce(`Renamed chip ${chip.label} to ${next} on every copy.`);
    };

    // F2 picks the focused gate and moves to its name in the inspector.
    const startRename = (id: string) => {
      select([id]);
      requestAnimationFrame(() =>
        root()?.querySelector<HTMLInputElement>("[data-rename]")?.focus(),
      );
    };

    const makeChipOfSelection = () => {
      const state = store.get();
      const taken = new Set(Object.keys(state.chips));
      let number = 1;
      while (taken.has(`chip-${number}`)) number++;
      const name = `chip-${number}`;
      const label = `Chip ${number}`;
      const id = freshId("chip");
      const made = makeChip(state, state.chips, state.selected, {
        id,
        name,
        label,
      });
      if (!made) {
        announce(
          "Select gates to make a chip. Switches and pins stay outside.",
        );
        return;
      }
      const prefix = prefixOf(state.path);
      const renames = made.moved.map((gate) => ({
        from: prefix + gate,
        to: `${prefix}${id}/${gate}`,
      }));
      store.set({
        ...made.scope,
        chips: made.chips,
        selected: [],
        stable: false,
      });
      applyRenames(renames);
      commit(`making ${label}`, { renames });
      announce(
        `Made ${label} from ${made.moved.length} gates. Double-click it to open it.`,
      );
      queueMicrotask(() => roving.focus(id));
    };

    const gateKeydown = (
      event: KeyboardEvent,
      key: string,
      el: HTMLElement,
    ) => {
      if (connect.active()) {
        connect.keydown(event);
        return;
      }
      const state = store.get();
      const gate = gateById(state.gates, key);
      if (!gate) return;
      if (event.key === "F2") {
        event.preventDefault();
        startRename(key);
        return;
      }
      if (event.key === "Enter" && gate.kind === "chip") {
        event.preventDefault();
        open(key);
        return;
      }
      const output = facePorts(gate, state.chips, state.buses).outputs[0];
      if (event.key === "c" && output) {
        event.preventDefault();
        connect.start(portKey(key, output));
        return;
      }
      if (event.key === "Delete" || event.key === "Backspace") {
        event.preventDefault();
        remove(key);
        return;
      }
      if (move.keydown(event, key)) return;
      roving.keydown(event, el);
    };

    const fit = () => {
      const { gates, positions, chips, buses } = store.get();
      const boxes = gates.map((gate) => ({
        at: positions[gate.id] ?? { x: 0, y: 0 },
        size: sizeOf(gate, chips, buses),
      }));
      const frame = root()?.getBoundingClientRect();
      if (boxes.length === 0 || !frame) return;
      const left = Math.min(...boxes.map(({ at }) => at.x));
      const top = Math.min(...boxes.map(({ at }) => at.y));
      const width =
        Math.max(...boxes.map(({ at, size }) => at.x + size.width)) - left;
      const height =
        Math.max(...boxes.map(({ at, size }) => at.y + size.height)) - top;
      const inset = {
        ...fitInset,
        top: context.options().fitTop ?? fitInset.top,
        left: frame.width > panelsShown ? panelsLeft : fitInset.left,
      };
      const room = {
        width: frame.width - inset.left - inset.right,
        height: frame.height - inset.top - inset.bottom,
      };
      const zoom = Math.min(1, room.width / width, room.height / height);
      viewport.setViewport(
        {
          x: inset.left + (room.width - width * zoom) / 2 - left * zoom,
          y: inset.top + (room.height - height * zoom) / 2 - top * zoom,
          zoom,
        },
        { reason: "imperative" },
      );
    };

    const setBuses = (buses: boolean) => {
      store.set({ buses, connecting: null });
      announce(
        buses
          ? "Buses on. Numbered pins show as one pin."
          : "Buses off. Every pin shows on its own.",
      );
    };

    const command = (name: string) => {
      if (name === "run") setRunning(!store.get().running);
      if (name === "buses") setBuses(!store.get().buses);
      if (name === "fast") setFast(!store.get().fast);
      if (name === "step") {
        setRunning(false);
        forward();
      }
      if (name === "back") back();
      if (name === "settle") settle();
      if (name === "reset") reset();
      if (name === "fit") fit();
      if (name === "undo") undoEdit();
      if (name === "redo") redoEdit();
      if (name === "add-nand") addGate("nand");
      if (name === "add-switch") addGate("switch");
      if (name === "add-lamp") addGate("lamp");
      if (name === "add-input") addGate("input");
      if (name === "add-output") addGate("output");
      if (name === "make-chip") makeChipOfSelection();
      if (name === "break-chip") breakSelected();
      if (name.startsWith("chip:")) placeChip(name.slice("chip:".length));
    };

    return {
      viewport,
      move,
      connect,
      roving,
      advance,
      toggle,
      back,
      forward,
      reset,
      settle,
      setRunning,
      setFast,
      setBuses,
      fastFrame,
      addGate,
      remove,
      gateKeydown,
      undoEdit,
      redoEdit,
      open,
      leaveTo,
      lasso,
      select,
      toggleSelected,
      placeChip,
      makeChipOfSelection,
      breakSelected,
      rename,
      renameChip,
      startRename,
      selectedCount: () => store.get().selected.length,
      isSelected: (key: string) => store.get().selected.includes(key),
      editKeydown: (event: KeyboardEvent) => {
        if (connect.active()) return false;
        if (event.key === "Escape" && store.get().selected.length > 0) {
          event.preventDefault();
          select([]);
          announce("Selection cleared.");
          return true;
        }
        if (event.key === "Escape" && inside()) {
          event.preventDefault();
          leaveTo(store.get().path.length - 1);
          return true;
        }
        if (
          matchesShortcut(event, "mod+shift+z") ||
          matchesShortcut(event, "mod+y")
        ) {
          event.preventDefault();
          redoEdit();
          return true;
        }
        if (matchesShortcut(event, "mod+z")) {
          event.preventDefault();
          undoEdit();
          return true;
        }
        return false;
      },
      fit,
      command,
      canBack: () => history.canUndo(),
      start: () => {
        history.reset(snapshot());
        if (store.get().running) startTimer();
      },
    };
  },
  slots: (slot) => ({
    root: slot<
      {},
      Pick<
        CircuitEditorState,
        "gates" | "wires" | "chips" | "path" | "running" | "buses"
      >
    >({
      state: (state) => ({
        gates: state.gates,
        wires: state.wires,
        chips: state.chips,
        path: state.path,
        running: state.running,
        buses: state.buses,
      }),
      attrs: () => ({
        tabindex: "0",
        "aria-roledescription": "circuit board",
        style: css({
          position: "relative",
          overflow: "clip",
          "touch-action": "none",
          "user-select": "none",
        }),
      }),
      bind: (_el, { api }) => {
        api.start();
        requestAnimationFrame(() => api.fit());
      },
      on: {
        wheel: (event, { api }) => api.viewport.wheel(event),
        pointerdown: (event, { el, api }) => {
          if (!el || event.target !== el) return;
          if (event.shiftKey) {
            api.lasso.pointerdown(event, el);
            return;
          }
          api.select([]);
          api.viewport.pointerdown(event);
        },
        keydown: (event, { el, api }) => {
          if (event.target instanceof HTMLInputElement) return;
          if (api.editKeydown(event)) return;
          if (
            event.key === "g" &&
            !event.metaKey &&
            !event.ctrlKey &&
            api.selectedCount() > 0
          ) {
            event.preventDefault();
            api.makeChipOfSelection();
            return;
          }
          if (event.target === el) api.viewport.keydown(event);
        },
      },
    }),
    world: slot({
      attrs: () => ({
        style: css({ position: "absolute", left: "0", top: "0" }),
      }),
      live: live<
        CircuitEditorState,
        { viewport: ReturnType<typeof createViewport<CircuitEditorState>> },
        {}
      >((state, { api }) => ({ style: api.viewport.style(state) })),
    }),
    gate: slot<KeyedProps>({
      props: { value: "string" },
      selects: selects<CircuitEditorState, unknown, KeyedProps>({
        ...ticking,
        shown: ({ key }) => [key],
        positions: ({ key }) => [key],
        selected: ({ key }) => [key],
        moving: movedWith(({ key }) => [key]),
        connecting: [],
      }),
      role: (state, { key }) =>
        gateById(state.gates, key)?.kind === "switch" ? "switch" : undefined,
      roles: ["switch"],
      focus: "roving",
      press: ({ api, key, store }, event) => {
        if (event instanceof MouseEvent && event.shiftKey) return;
        const gate = gateById(store.get().gates, key);
        if (gate?.kind === "switch") api.toggle(key);
      },
      attrs: (state, part) => {
        const gate = gateById(state.gates, part.key);
        const at = state.positions[part.key] ?? { x: 0, y: 0 };
        const size = gate ? sizeOf(gate, state.chips, state.buses) : gateSize;
        const on = Boolean(state.shown[part.key]);
        const wires =
          gate && facePorts(gate, state.chips, state.buses).outputs.length > 0;
        return {
          type: "button",
          tabindex: part.api.roving.tabIndex(state, part),
          "aria-checked": gate?.kind === "switch" ? String(on) : undefined,
          "aria-label":
            gate?.kind === "lamp"
              ? `${gate.label}, ${on ? "lit" : "dark"}`
              : gate?.kind === "nand"
                ? `${gate.label}, output ${on ? "high" : "low"}`
                : gate?.kind === "chip"
                  ? `${gate.label}, ${state.chips[gate.chip ?? ""]?.label ?? "chip"}`
                  : gate?.kind === "input" || gate?.kind === "output"
                    ? `${gate.label} pin, ${on ? "high" : "low"}`
                    : gate?.label,
          "aria-keyshortcuts":
            [
              gate?.kind === "chip" ? "Enter" : "",
              wires ? "C" : "",
              "F2",
              "Delete",
            ]
              .filter(Boolean)
              .join(" ") || undefined,
          "data-kind": gate?.kind,
          "data-on": on ? "" : undefined,
          "data-selected": state.selected.includes(part.key) ? "" : undefined,
          style: css({
            position: "absolute",
            left: `${at.x}px`,
            top: `${at.y}px`,
            width: `${size.width}px`,
            height: `${size.height}px`,
            "touch-action": "none",
          }),
        };
      },
      live: live<
        CircuitEditorState,
        {
          move: ReturnType<typeof createMove<CircuitEditorState>>;
          lasso: ReturnType<typeof createLasso<CircuitEditorState>>;
        },
        KeyedProps
      >((state, { api, key }) => ({
        style: api.move.style(state, key),
        "data-dragging": api.move.dragging(state, key) ? "" : undefined,
        "data-lassoed": api.lasso.touches(state, key) ? "" : undefined,
      })),
      bind: (el, part) => part.api.roving.bind(el, part),
      on: {
        keydown: (event, { api, el, key }) => {
          if (el) api.gateKeydown(event, key, el);
        },
        pointerdown: (event, { api, el, key }) => {
          if (!el) return;
          if (event.shiftKey) {
            api.toggleSelected(key);
            return;
          }
          if (!api.isSelected(key)) api.select([key]);
          api.move.pointerdown(event, key, el);
        },
        dblclick: (_event, { api, key }) => api.open(key),
      },
    }),
    port: slot<KeyedProps>({
      props: { value: "string" },
      selects: selects<CircuitEditorState, unknown, KeyedProps>({
        ...ticking,
        shown: ({ key }) => [key],
        positions: ({ key }) => [sourceOf(key)],
        moving: movedWith(({ key }) => [sourceOf(key)]),
        selected: [],
        lasso: [],
        connecting: {
          values: ({ key }) => [key],
          moved: (previous, next, notify) => {
            if (previous?.from !== next?.from) return true;
            if (previous?.to) notify(previous.to);
            if (next?.to) notify(next.to);
          },
        },
        focused: [],
      }),
      attrs: (state, { key }) => {
        const at = portPoint(state, key);
        const { id, port } = parsePort(key);
        const gate = gateById(state.gates, id);
        const output =
          gate &&
          facePorts(gate, state.chips, state.buses).outputs.includes(port);
        return {
          type: "button",
          tabindex: "-1",
          "aria-hidden": "true",
          "data-direction": output ? "out" : "in",
          "data-on": state.shown[key] ? "" : undefined,
          style: css({
            position: "absolute",
            left: `${at.x}px`,
            top: `${at.y}px`,
            "touch-action": "none",
          }),
        };
      },
      live: live<
        CircuitEditorState,
        { connect: ReturnType<typeof createConnect<CircuitEditorState>> },
        KeyedProps
      >((state, { api, key }) => {
        const at = portPoint(state, key);
        return {
          style: `left:${at.x}px;top:${at.y}px`,
          "data-connect": api.connect.role(state, key),
        };
      }),
      on: {
        pointerdown: (event, { api, el, key }) => {
          event.stopPropagation();
          if (el) api.connect.pointerdown(event, key, el);
        },
      },
    }),
    wire: slot<WireProps>({
      props: {
        value: "string",
        from: "string",
        to: "string",
        width: "number",
      },
      selects: selects<CircuitEditorState, unknown, WireProps>({
        ...ticking,
        shown: ({ key }) => [key],
        positions: ({ props }) => [sourceOf(props.from), sourceOf(props.to)],
        moving: movedWith(({ props }) => [
          sourceOf(props.from),
          sourceOf(props.to),
        ]),
        connecting: [],
        selected: [],
        lasso: [],
        focused: [],
      }),
      attrs: (state, { key, props }) => ({
        d: curve(portPoint(state, props.from), portPoint(state, props.to)),
        "data-on": state.shown[key] ? "" : undefined,
        "data-bus": props.width > 1 ? "" : undefined,
      }),
      live: live<CircuitEditorState, unknown, WireProps>(
        (state, { props }) => ({
          d: curve(portPoint(state, props.from), portPoint(state, props.to)),
        }),
      ),
    }),
    value: slot<WireProps, { text: string }>({
      props: {
        value: "string",
        from: "string",
        to: "string",
        width: "number",
      },
      selects: selects<CircuitEditorState, unknown, WireProps>({
        ...ticking,
        values: ({ key }) => [key],
        shown: ({ key }) => [key],
        positions: ({ props }) => [sourceOf(props.from), sourceOf(props.to)],
        moving: movedWith(({ props }) => [
          sourceOf(props.from),
          sourceOf(props.to),
        ]),
        connecting: [],
        selected: [],
        lasso: [],
        focused: [],
      }),
      state: (state, { key }) => ({ text: state.values[key] ?? "" }),
      attrs: (state, { key, props }) => {
        const at = midpoint(state, props);
        return {
          x: String(at.x),
          y: String(at.y),
          "data-on": state.shown[key] ? "" : undefined,
        };
      },
      live: live<CircuitEditorState, unknown, WireProps>((state, { props }) => {
        const at = midpoint(state, props);
        return { x: String(at.x), y: String(at.y) };
      }),
    }),
    readout: slot<
      {},
      Pick<
        CircuitEditorState,
        "signals" | "switches" | "tick" | "stable" | "fast" | "rate"
      >
    >({
      state: (state) => ({
        signals: state.signals,
        switches: state.switches,
        tick: state.tick,
        stable: state.stable,
        fast: state.fast,
        rate: state.rate,
      }),
    }),
    inspector: slot<
      {},
      Pick<CircuitEditorState, "selected" | "gates" | "chips" | "path">
    >({
      state: (state) => ({
        selected: state.selected,
        gates: state.gates,
        chips: state.chips,
        path: state.path,
      }),
    }),
    lasso: slot({
      attrs: () => ({ "aria-hidden": "true" }),
      live: live<
        CircuitEditorState,
        { lasso: ReturnType<typeof createLasso<CircuitEditorState>> },
        {}
      >((state, { api }) => ({ style: api.lasso.style(state) })),
    }),
    crumb: slot<{ value: string; depth: number }>({
      props: { value: "string", depth: "number" },
      attrs: (state, { props }) => ({
        type: "button",
        "aria-current": props.depth === state.path.length ? "page" : undefined,
      }),
      press: ({ api, props }) => api.leaveTo(props.depth),
    }),
    control: slot<KeyedProps>({
      props: { value: "string" },
      attrs: (state, { key }) => ({
        type: "button",
        "aria-pressed":
          key === "run"
            ? String(state.running)
            : key === "fast"
              ? String(state.fast)
              : key === "buses"
                ? String(state.buses)
                : undefined,
        "aria-disabled":
          (key === "undo" && !state.canUndo) ||
          (key === "redo" && !state.canRedo) ||
          (key === "make-chip" && state.selected.length === 0) ||
          (key === "break-chip" &&
            !state.selected.some(
              (id) => gateById(state.gates, id)?.kind === "chip",
            )) ||
          (key === "add-switch" && state.path.length > 0) ||
          (/^add-(input|output)$/.test(key) && state.path.length === 0)
            ? "true"
            : undefined,
        "aria-keyshortcuts":
          key === "undo"
            ? "Control+Z Meta+Z"
            : key === "redo"
              ? "Control+Shift+Z Meta+Shift+Z"
              : undefined,
      }),
      press: ({ api, key }) => api.command(key),
    }),
    draft: slot({
      attrs: (state) => ({ d: draftPath(state) }),
      live: live<CircuitEditorState, unknown, {}>((state) => ({
        d: draftPath(state),
      })),
    }),
  }),
});

const parts = createParts(circuitEditor, {
  root: "div",
  world: "div",
  gate: "button",
  port: "button",
  wire: "path",
  value: "text",
  draft: "path",
  control: "button",
  readout: "div",
  crumb: "button",
  lasso: "div",
  inspector: "div",
});

export const CircuitEditor = parts.Root;
export const CircuitWorld = parts.World;
export const CircuitGate = parts.Gate;
export const CircuitPort = parts.Port;
export const CircuitWire = parts.Wire;
export const CircuitWireValue = parts.Value;
export const CircuitDraft = parts.Draft;
export const CircuitControl = parts.Control;
export const CircuitReadout = parts.Readout;
export const CircuitCrumb = parts.Crumb;
export const CircuitLasso = parts.Lasso;
export const CircuitInspector = parts.Inspector;
