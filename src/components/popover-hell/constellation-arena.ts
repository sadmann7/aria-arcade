"use client";

import {
  createRovingFocus,
  definePrimitive,
  selects,
  spatialMove,
} from "@ui-sdk/core";
import { createParts } from "@ui-sdk/react/primitive";

import {
  type Direction,
  START_NODE_ID,
  WAYPOINT_BY_ID,
  WAYPOINTS,
} from "@/lib/popover-hell/engine";

export interface ConstellationArenaController {
  jumpTo: (nodeId: string) => void;
  moveDirection: (direction: Direction) => string;
  nudge: (direction: Direction) => string | undefined;
}

interface ConstellationArenaOptions {
  activeNodeId?: string;
  isDisabled?: boolean;
  onNodeFocus?: (nodeId: string) => void;
  onLaunchKey?: () => void;
  onEmpKey?: () => void;
  controller?: ConstellationArenaController;
}

interface ConstellationArenaState {
  focused: string | null;
  isDisabled: boolean;
}

interface WaypointNodeProps {
  value: string;
}

const WASD_TO_ARROW: Record<string, string> = {
  w: "ArrowUp",
  W: "ArrowUp",
  s: "ArrowDown",
  S: "ArrowDown",
  a: "ArrowLeft",
  A: "ArrowLeft",
  d: "ArrowRight",
  D: "ArrowRight",
};

const ARROW_TO_DIRECTION: Record<string, Direction> = {
  ArrowUp: "up",
  ArrowDown: "down",
  ArrowLeft: "left",
  ArrowRight: "right",
};

const DIRECTION_TO_ARROW: Record<Direction, string> = {
  up: "ArrowUp",
  down: "ArrowDown",
  left: "ArrowLeft",
  right: "ArrowRight",
};

const VALID_DIRECTIONS = new Set<string>(["up", "down", "left", "right"]);

function parseNodeId(input: unknown): string {
  if (typeof input !== "string") {
    throw new Error("Expected a waypoint node ID such as A1 through E6.");
  }
  const cleaned = input
    .trim()
    .toUpperCase()
    .replace(/^NODE\s+/, "");
  if (!WAYPOINT_BY_ID.has(cleaned)) {
    throw new Error(
      `Unknown waypoint node "${input}". Valid nodes are A1 through E6.`,
    );
  }
  return cleaned;
}

function parseDirection(input: unknown): Direction {
  if (typeof input !== "string") {
    throw new Error('Expected direction "up", "down", "left", or "right".');
  }
  const normalized = input.trim().toLowerCase();
  if (!VALID_DIRECTIONS.has(normalized)) {
    throw new Error(
      `Invalid direction "${input}". Use "up", "down", "left", or "right".`,
    );
  }
  return normalized as Direction;
}

const constellationArena = definePrimitive({
  name: "constellation-arena",
  options: {
    activeNodeId: "string",
    isDisabled: "boolean",
    onNodeFocus: "callback",
    onLaunchKey: "callback",
    onEmpKey: "callback",
    controller: "value",
  },
  state: (options: ConstellationArenaOptions): ConstellationArenaState => ({
    focused: options.activeNodeId ?? START_NODE_ID,
    isDisabled: options.isDisabled ?? false,
  }),
  sync: (options): Partial<ConstellationArenaState> => ({
    ...(options.activeNodeId ? { focused: options.activeNodeId } : {}),
    isDisabled: options.isDisabled ?? false,
  }),
  api: (context) => {
    const baseSpatial = spatialMove();

    const roving = createRovingFocus(context, {
      slot: "node",
      key: "focused",
      remember: true,
      focusable: () => !context.store.get().isDisabled,
      preferred: (item) =>
        item.key === (context.options().activeNodeId ?? START_NODE_ID),
      claims: (state, item) => item.key === (state.focused ?? START_NODE_ID),
      move: (event, moveContext) => {
        const mapped = WASD_TO_ARROW[event.key];
        if (!mapped) {
          return ARROW_TO_DIRECTION[event.key]
            ? baseSpatial(event, moveContext)
            : undefined;
        }
        const synthetic = {
          key: mapped,
          altKey: event.altKey,
          ctrlKey: event.ctrlKey,
          metaKey: event.metaKey,
          shiftKey: event.shiftKey,
        } as KeyboardEvent;
        return baseSpatial(synthetic, moveContext);
      },
    });

    function jumpTo(nodeId: string) {
      if (context.store.get().isDisabled) {
        throw new Error(
          "Constellation arena is locked while paused or game over.",
        );
      }
      const normalized = parseNodeId(nodeId);
      roving.focus(normalized);
      context.options().onNodeFocus?.(normalized);
    }

    function nudge(direction: Direction): string | undefined {
      if (context.store.get().isDisabled) {
        throw new Error(
          "Constellation arena is locked while paused or game over.",
        );
      }
      const validDirection = parseDirection(direction);
      const items = roving.items();
      if (items.length === 0) return undefined;
      const currentKey =
        context.store.get().focused ??
        context.options().activeNodeId ??
        START_NODE_ID;
      const from = items.find((item) => item.key === currentKey) ?? items[0];
      if (!from) return undefined;
      const synthetic = {
        key: DIRECTION_TO_ARROW[validDirection],
        altKey: false,
        ctrlKey: false,
        metaKey: false,
        shiftKey: false,
      } as KeyboardEvent;
      const nextKey = baseSpatial(synthetic, {
        from,
        items,
        rtl: false,
      });
      if (!nextKey) return undefined;
      roving.focus(nextKey);
      context.options().onNodeFocus?.(nextKey);
      return nextKey;
    }

    function handleNodeKeyDown(event: KeyboardEvent, el: HTMLElement) {
      if (context.store.get().isDisabled) return;
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key === " ") {
        event.preventDefault();
        context.options().onEmpKey?.();
        return;
      }
      const mapped = WASD_TO_ARROW[event.key] ?? event.key;
      if (ARROW_TO_DIRECTION[mapped]) {
        context.options().onLaunchKey?.();
      }
      const moved = roving.keydown(event, el);
      if (moved) {
        context.options().onNodeFocus?.(moved.key);
      }
    }

    function moveDirection(direction: Direction): string {
      const from =
        context.store.get().focused ??
        context.options().activeNodeId ??
        START_NODE_ID;
      const next = nudge(direction);
      if (!next) {
        throw new Error(
          `No node ${parseDirection(direction)} of ${from}, so the cursor stays there. Try another direction.`,
        );
      }
      return next;
    }

    return {
      roving,
      jumpTo,
      moveDirection,
      nudge,
      handleNodeKeyDown,
      handleNodeFocus: (key: string) => {
        if (context.store.get().isDisabled) return;
        context.store.set({ focused: key });
        context.options().onNodeFocus?.(key);
      },
    };
  },
  slots: (slot) => ({
    root: slot({
      role: "group",
    }),
    node: slot<WaypointNodeProps>({
      props: { value: "string" },
      role: "button",
      focus: "roving",
      selects: selects({
        focused: ({ key }) => [key, null],
        isDisabled: () => [true, false],
      }),
      keys: ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"],
      press: ({ api, key }) => api.jumpTo(key),
      attrs: (state, part) => ({
        type: "button",
        disabled: state.isDisabled ? "" : undefined,
        tabindex: state.isDisabled
          ? "-1"
          : part.api.roving.tabIndex(state, part),
        "data-node-id": part.key,
      }),
      on: {
        keydown: (event, { el, api }) => {
          if (el) api.handleNodeKeyDown(event, el);
        },
        focus: (_event, { api, key }) => api.handleNodeFocus(key),
      },
      bind: (el, part) => part.api.roving.bind(el, part),
    }),
  }),
  agent: {
    actions: ["jumpTo", "moveDirection"],
    items: () =>
      WAYPOINTS.map((node) => ({
        value: node.id,
        label: node.label,
      })),
  },
});

const { Root: ConstellationArena, Node: WaypointButton } = createParts(
  constellationArena,
  {
    root: "div",
    node: "button",
  },
);

export { ConstellationArena, WaypointButton };
