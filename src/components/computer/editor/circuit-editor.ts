"use client";

import {
  announce,
  type ConnectDraft,
  createChange,
  createConnect,
  createMove,
  createRovingFocus,
  createUndoStack,
  createViewport,
  css,
  definePrimitive,
  live,
  matchesShortcut,
  type MoveDraft,
  type MovePoint,
  selects,
  spatialMove,
} from "@ui-sdk/core";
import { createParts } from "@ui-sdk/react/primitive";

import { flat } from "@/lib/circuit/chips";
import {
  type Chip,
  type Circuit,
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
} from "@/lib/circuit/circuit";
import {
  canConnect,
  connect as connectWire,
  nextLabel,
  removeGate,
} from "@/lib/circuit/edit";
import { isSame, step } from "@/lib/circuit/simulate";

interface CircuitEditorOptions {
  layout: Layout;
  tickMs?: number;
  fitTop?: number;
  summary?: (signals: Signals) => string;
}

interface Viewport {
  x: number;
  y: number;
  zoom: number;
}

interface Scope {
  gates: Gate[];
  wires: Wire[];
  positions: Record<string, MovePoint>;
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
  outside: Scope | null;
  shown: Record<string, boolean>;
  moving: MoveDraft | null;
  connecting: ConnectDraft | null;
  viewport: Viewport;
  focused: string | null;
  switches: Signals;
  signals: Signals;
  tick: number;
  running: boolean;
  stable: boolean;
  canUndo: boolean;
  canRedo: boolean;
}

interface Edit {
  gates: Gate[];
  wires: Wire[];
  positions: Record<string, MovePoint>;
  action: string;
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
  const offset = gate ? portOffset(gate, port, state.chips) : { x: 0, y: 0 };
  return { x: at.x + offset.x, y: at.y + offset.y };
}

function wireKey(wire: Wire) {
  return `${wire.from}>${wire.to}`;
}

function simulated(state: CircuitEditorState): Circuit {
  const { gates, wires } = state.outside ?? state;
  return { gates, wires, chips: state.chips };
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
  for (const wire of state.wires)
    shown[wireKey(wire)] = Boolean(shown[wire.from]);
  return shown;
}

function curve(from: MovePoint, to: MovePoint) {
  const reach = Math.abs(to.x - from.x) / 2;
  // A wire that runs backwards would loop as far out as it is long.
  const bend = Math.max(32, to.x < from.x ? Math.min(reach, 96) : reach);
  return `M ${from.x} ${from.y} C ${from.x + bend} ${from.y}, ${to.x - bend} ${to.y}, ${to.x} ${to.y}`;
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
  signals: [],
  switches: [],
  tick: [],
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

// The toolbar floats over the bottom of the board, so fitting leaves room for it.
const fitInset = { top: 24, right: 32, bottom: 88, left: 32 };

let nextId = 0;

export const circuitEditor = definePrimitive({
  name: "circuit-editor",
  options: {
    layout: "value",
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
    outside: null as Scope | null,
    shown: {} as Record<string, boolean>,
    moving: null as MoveDraft | null,
    connecting: null as ConnectDraft | null,
    viewport: { x: 24, y: 24, zoom: 1 },
    focused: null as string | null,
    switches: options.layout.switches ?? {},
    signals: options.layout.signals ?? {},
    tick: 0,
    running: true,
    stable: false,
    canUndo: false,
    canRedo: false,
  }),
  live: ["viewport", "moving", "connecting"],
  api: (context) => {
    const { store } = context;
    const change = createChange(context);
    const root = () => context.element("root");
    const gateLabel = (id: string) =>
      store.get().gates.find((gate) => gate.id === id)?.label ?? id;

    const editOf = (action: string): Edit => {
      const { gates, wires, positions } = store.get();
      return { gates, wires, positions, action };
    };
    let current = editOf("");
    const edits = createUndoStack<Edit>(current, {
      limit: 200,
      groupDelay: 800,
    });
    const syncEdits = () =>
      store.set({ canUndo: edits.canUndo(), canRedo: edits.canRedo() });
    const recordEdit = (action: string, group?: string) => {
      current = editOf(action);
      edits.record(current, group ? { group } : undefined);
      syncEdits();
    };
    const restoreEdit = (edit: Edit, message: string) => {
      const { focused } = store.get();
      const { gates, wires, positions } = edit;
      store.set({
        gates,
        wires,
        positions,
        moving: null,
        connecting: null,
        focused: gates.some((gate) => gate.id === focused) ? focused : null,
        stable: false,
      });
      current = edit;
      syncEdits();
      announce(message);
    };
    const undoEdit = () => {
      if (store.get().path.length > 0) return;
      const undone = current.action;
      const previous = edits.undo();
      if (previous) restoreEdit(previous, `Undid ${undone}.`);
    };
    const redoEdit = () => {
      if (store.get().path.length > 0) return;
      const next = edits.redo();
      if (next) restoreEdit(next, `Redid ${next.action}.`);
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
      set: (positions, details) => {
        if (inside()) return false;
        const moved = Object.keys(positions).filter(
          (id) => positions[id] !== store.get().positions[id],
        );
        if (!change("positions", positions, details)) return false;
        const label = moved.length === 1 ? gateLabel(moved[0] ?? "") : "gates";
        recordEdit(
          `moving ${label}`,
          details.reason === "move-key" ? `move:${moved.join(",")}` : undefined,
        );
        return true;
      },
    });

    const inside = () => store.get().path.length > 0;

    const connect = createConnect<CircuitEditorState>(context, {
      slot: "port",
      draft: "connecting",
      canConnect: (from, to) => !inside() && canConnect(store.get(), from, to),
      point: (x, y) => viewport.toCanvas(x, y),
      label: (key) => {
        const { id, port } = parsePort(key);
        const gate = gateById(store.get().gates, id);
        const pin = gate && pinLabel(gate, port, store.get().chips);
        return `${gateLabel(id)} ${pin ?? portNames[port] ?? port}`;
      },
      connect: (from, to, details) => {
        const state = store.get();
        const wires = connectWire(state, from, to);
        if (!change("wires", wires, details)) return false;
        const added = wires.length >= state.wires.length;
        recordEdit(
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
      ];
      if (from.every((value, index) => value === shownFrom[index])) return;
      shownFrom = from;
      store.set({ shown: shownOf(state) });
    };
    showSignals();
    context.onDestroy(store.subscribe(showSignals));

    const views: Viewport[] = [];
    const scopeAt = (path: Crumb[]): Scope | undefined => {
      const state = store.get();
      let scope: Scope | undefined = state.outside ?? state;
      for (const crumb of path) {
        const gate: Gate | undefined = scope && gateById(scope.gates, crumb.id);
        scope = state.chips[gate?.chip ?? ""];
      }
      return scope;
    };
    const open = (id: string) => {
      const state = store.get();
      const gate = gateById(state.gates, id);
      const chip = state.chips[gate?.chip ?? ""];
      if (!gate || !chip) return;
      views.push(state.viewport);
      const { gates, wires, positions } = state;
      store.set({
        outside: state.outside ?? { gates, wires, positions },
        path: [...state.path, { id, label: gate.label }],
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
      const path = state.path.slice(0, depth);
      const scope = scopeAt(path);
      if (!scope) return;
      const left = state.path[depth];
      store.set({
        path,
        outside: depth === 0 ? null : state.outside,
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

    let timer: ReturnType<typeof setInterval> | undefined;
    const stopTimer = () => {
      clearInterval(timer);
      timer = undefined;
    };
    const startTimer = () => {
      stopTimer();
      timer = setInterval(() => advance(1), context.options().tickMs ?? 90);
    };
    context.onDestroy(stopTimer);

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

    const addGate = (kind: GateKind) => {
      if (inside()) return;
      const state = store.get();
      const frame = root()?.getBoundingClientRect();
      const center = frame
        ? viewport.toCanvas(
            frame.left + frame.width / 2,
            frame.top + frame.height / 2,
          )
        : { x: 0, y: 0 };
      const id = `${kind}-${Date.now().toString(36)}-${nextId++}`;
      const label = nextLabel(state.gates, kind);
      store.set({
        gates: [...state.gates, { id, kind, label }],
        positions: {
          ...state.positions,
          [id]: {
            x: Math.round(center.x - gateSize.width / 2),
            y: Math.round(center.y - gateSize.height / 2),
          },
        },
        stable: false,
      });
      recordEdit(`adding ${label}`);
      announce(`Added ${label}.`);
      queueMicrotask(() => roving.focus(id));
    };

    const remove = (id: string) => {
      if (inside()) return;
      const state = store.get();
      const label = gateLabel(id);
      store.set({ ...removeGate(state, id), stable: false });
      recordEdit(`removing ${label}`);
      announce(`Removed ${label}.`);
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
      if (event.key === "Enter" && gate.kind === "chip") {
        event.preventDefault();
        open(key);
        return;
      }
      if (inside()) {
        roving.keydown(event, el);
        return;
      }
      const output = portsOf(gate, state.chips).outputs[0];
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
      const { gates, positions, chips } = store.get();
      const boxes = gates.map((gate) => ({
        at: positions[gate.id] ?? { x: 0, y: 0 },
        size: sizeOf(gate, chips),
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

    const command = (name: string) => {
      if (name === "run") setRunning(!store.get().running);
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
      addGate,
      remove,
      gateKeydown,
      undoEdit,
      redoEdit,
      open,
      leaveTo,
      editKeydown: (event: KeyboardEvent) => {
        if (connect.active()) return false;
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
      Pick<CircuitEditorState, "gates" | "wires" | "chips" | "path" | "running">
    >({
      state: (state) => ({
        gates: state.gates,
        wires: state.wires,
        chips: state.chips,
        path: state.path,
        running: state.running,
      }),
      attrs: () => ({
        tabindex: "0",
        "aria-roledescription": "circuit board",
        style: css({
          position: "relative",
          overflow: "clip",
          "touch-action": "none",
        }),
      }),
      bind: (_el, { api }) => {
        api.start();
        requestAnimationFrame(() => api.fit());
      },
      on: {
        wheel: (event, { api }) => api.viewport.wheel(event),
        pointerdown: (event, { el, api }) => {
          if (event.target === el) api.viewport.pointerdown(event);
        },
        keydown: (event, { el, api }) => {
          if (api.editKeydown(event)) return;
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
        moving: movedWith(({ key }) => [key]),
        connecting: [],
      }),
      role: (state, { key }) =>
        gateById(state.gates, key)?.kind === "switch" ? "switch" : undefined,
      roles: ["switch"],
      focus: "roving",
      press: ({ api, key, store }) => {
        const gate = gateById(store.get().gates, key);
        if (gate?.kind === "switch") api.toggle(key);
      },
      attrs: (state, part) => {
        const gate = gateById(state.gates, part.key);
        const at = state.positions[part.key] ?? { x: 0, y: 0 };
        const size = gate ? sizeOf(gate, state.chips) : gateSize;
        const on = Boolean(state.shown[part.key]);
        const editable = state.path.length === 0;
        const wires = gate && portsOf(gate, state.chips).outputs.length > 0;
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
              editable && wires ? "C" : "",
              editable ? "Delete" : "",
            ]
              .filter(Boolean)
              .join(" ") || undefined,
          "data-kind": gate?.kind,
          "data-on": on ? "" : undefined,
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
        { move: ReturnType<typeof createMove<CircuitEditorState>> },
        KeyedProps
      >((state, { api, key }) => ({
        style: api.move.style(state, key),
        "data-dragging": api.move.dragging(state, key) ? "" : undefined,
      })),
      bind: (el, part) => part.api.roving.bind(el, part),
      on: {
        keydown: (event, { api, el, key }) => {
          if (el) api.gateKeydown(event, key, el);
        },
        pointerdown: (event, { api, el, key, store }) => {
          if (el && store.get().path.length === 0) {
            api.move.pointerdown(event, key, el);
          }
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
          gate && portsOf(gate, state.chips).outputs.includes(port);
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
        pointerdown: (event, { api, el, key, store }) => {
          event.stopPropagation();
          if (el && store.get().path.length === 0) {
            api.connect.pointerdown(event, key, el);
          }
        },
      },
    }),
    wire: slot<WireProps>({
      props: { value: "string", from: "string", to: "string" },
      selects: selects<CircuitEditorState, unknown, WireProps>({
        ...ticking,
        shown: ({ key }) => [key],
        positions: ({ props }) => [sourceOf(props.from), sourceOf(props.to)],
        moving: movedWith(({ props }) => [
          sourceOf(props.from),
          sourceOf(props.to),
        ]),
        connecting: [],
        focused: [],
      }),
      attrs: (state, { props }) => ({
        d: curve(portPoint(state, props.from), portPoint(state, props.to)),
        "data-on": state.shown[`${props.from}>${props.to}`] ? "" : undefined,
      }),
      live: live<CircuitEditorState, unknown, WireProps>(
        (state, { props }) => ({
          d: curve(portPoint(state, props.from), portPoint(state, props.to)),
        }),
      ),
    }),
    readout: slot<
      {},
      Pick<CircuitEditorState, "signals" | "switches" | "tick" | "stable">
    >({
      state: (state) => ({
        signals: state.signals,
        switches: state.switches,
        tick: state.tick,
        stable: state.stable,
      }),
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
        "aria-pressed": key === "run" ? String(state.running) : undefined,
        "aria-disabled":
          (key === "undo" && !state.canUndo) ||
          (key === "redo" && !state.canRedo) ||
          (state.path.length > 0 && /^(undo|redo|add-)/.test(key))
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
  draft: "path",
  control: "button",
  readout: "div",
  crumb: "button",
});

export const CircuitEditor = parts.Root;
export const CircuitWorld = parts.World;
export const CircuitGate = parts.Gate;
export const CircuitPort = parts.Port;
export const CircuitWire = parts.Wire;
export const CircuitDraft = parts.Draft;
export const CircuitControl = parts.Control;
export const CircuitReadout = parts.Readout;
export const CircuitCrumb = parts.Crumb;
