import {
  type CanvasRect,
  createController,
  createMove,
  createResize,
  createViewport,
  css,
  definePrimitive,
  live,
  type MoveDraft,
  type MovePoint,
  type ResizeBox,
  type ResizeDraft,
  type ResizeHandle,
  type Viewport,
} from "@ui-sdk/core";

import {
  applyPositionsToBoxes,
  boundingRectOfWindows,
  bringWindowToFront,
  CASCADE_LAYOUT,
  DEFAULT_VIEWPORT,
  positionsFromBoxes,
  TILE_LAYOUT,
  WINDOW_IDS,
  WINDOW_MIN_SIZE,
  WINDOW_TITLES,
  type WindowId,
} from "@/lib/linux-grid/window-layout";

export interface DesktopCanvasController {
  zoomIn: () => boolean;
  zoomOut: () => boolean;
  zoomTo: (zoom: number) => boolean;
  panBy: (dx: number, dy: number) => boolean;
  fitWindows: () => boolean;
  resetView: () => boolean;
  tileWindows: () => boolean;
  cascadeWindows: () => boolean;
  applyLayout: (
    windows: Record<WindowId, ResizeBox>,
    viewport?: Viewport,
  ) => boolean;
  moveWindow: (id: WindowId, dx: number, dy: number) => boolean;
  resizeWindow: (
    id: WindowId,
    handle: ResizeHandle,
    dx: number,
    dy: number,
  ) => boolean;
  focusWindow: (id: WindowId) => void;
  getViewport: () => Viewport;
  getWindows: () => Record<WindowId, ResizeBox>;
}

export interface DesktopCanvasOptions {
  initialWindows?: Record<WindowId, ResizeBox>;
  initialViewport?: Viewport;
  onViewportChange?: (viewport: Viewport) => void;
  onWindowsChange?: (windows: Record<WindowId, ResizeBox>) => void;
  onLayoutPreset?: (preset: "tile" | "cascade" | "reset") => void;
  controller?: DesktopCanvasController;
}

export function createDesktopCanvasController() {
  return createController<DesktopCanvasController>();
}

interface DesktopCanvasState {
  viewport: Viewport;
  windows: Record<WindowId, ResizeBox>;
  positions: Record<WindowId, MovePoint>;
  moving: MoveDraft | null;
  resizing: ResizeDraft | null;
  order: WindowId[];
}

interface WindowSlotProps {
  value: WindowId;
}

interface TitlebarSlotProps {
  id: string;
  window: WindowId;
}

interface HandleSlotProps {
  id: string;
  window: WindowId;
  handle: ResizeHandle;
}

function isInteractiveTarget(target: EventTarget | null): boolean {
  return (
    target instanceof Element &&
    target.closest("button, input, textarea, select, a") !== null
  );
}

function isCanvasBackgroundTarget(
  target: EventTarget | null,
  root: HTMLElement | null | undefined,
): boolean {
  if (!target || !root) return false;
  if (target === root) return true;
  return (
    target instanceof Element && target.hasAttribute("data-canvas-background")
  );
}

function shouldScrollPaneTakeWheel(
  event: WheelEvent,
  root: HTMLElement | null | undefined,
): boolean {
  if (event.ctrlKey || event.metaKey) return false;
  if (!(event.target instanceof Element)) return false;
  const pane = event.target.closest<HTMLElement>("[data-scroll-pane]");
  if (!pane || !root?.contains(pane)) return false;
  const canScrollY = pane.scrollHeight > pane.clientHeight + 1;
  const canScrollX = pane.scrollWidth > pane.clientWidth + 1;
  return canScrollY || canScrollX;
}

function isWindowId(key: string): key is WindowId {
  return WINDOW_IDS.includes(key as WindowId);
}

export const desktopCanvas = definePrimitive({
  name: "desktop-canvas",
  options: {
    initialWindows: "value",
    initialViewport: "value",
    onViewportChange: "callback",
    onWindowsChange: "callback",
    onLayoutPreset: "callback",
    controller: "value",
  },
  state: (options: DesktopCanvasOptions): DesktopCanvasState => {
    const windows = options.initialWindows ?? TILE_LAYOUT;
    return {
      viewport: options.initialViewport ?? DEFAULT_VIEWPORT,
      windows,
      positions: positionsFromBoxes(windows),
      moving: null,
      resizing: null,
      order: [...WINDOW_IDS],
    };
  },
  live: ["viewport", "moving", "resizing"],
  api: (context) => {
    const viewport = createViewport(context, {
      key: "viewport",
      surface: () => context.element("root"),
      minZoom: () => 0.45,
      maxZoom: () => 2,
      set: (nextViewport) => {
        context.store.set({ viewport: nextViewport });
        context.options().onViewportChange?.(nextViewport);
        return true;
      },
      message: (zoom) => `Canvas zoom ${Math.round(zoom * 100)} percent`,
    });

    const move = createMove(context, {
      key: "positions",
      draft: "moving",
      scale: () => context.store.get().viewport.zoom,
      step: () => 8,
      largeStep: () => 40,
      label: (key) => (isWindowId(key) ? WINDOW_TITLES[key] : key),
      set: (nextPositions) => {
        const current = context.store.get();
        const nextWindows = applyPositionsToBoxes(
          current.windows,
          nextPositions,
        );
        context.store.set({
          positions: positionsFromBoxes(nextWindows),
          windows: nextWindows,
        });
        context.options().onWindowsChange?.(nextWindows);
        return true;
      },
    });

    const resize = createResize(context, {
      boxes: (state) => state.windows,
      draft: "resizing",
      scale: () => context.store.get().viewport.zoom,
      min: (key) =>
        isWindowId(key) ? WINDOW_MIN_SIZE[key] : { width: 280, height: 180 },
      max: () => ({ width: 1280, height: 960 }),
      step: () => 8,
      largeStep: () => 40,
      label: (key) => (isWindowId(key) ? WINDOW_TITLES[key] : key),
      set: (nextBoxes) => {
        const current = context.store.get();
        const nextWindows: Record<WindowId, ResizeBox> = {
          terminal: nextBoxes.terminal ?? current.windows.terminal,
          dmesg: nextBoxes.dmesg ?? current.windows.dmesg,
          inspector: nextBoxes.inspector ?? current.windows.inspector,
        };
        context.store.set({
          windows: nextWindows,
          positions: positionsFromBoxes(nextWindows),
        });
        context.options().onWindowsChange?.(nextWindows);
        return true;
      },
    });

    const bringToFront = (id: WindowId) => {
      const current = context.store.get().order;
      const next = bringWindowToFront(current, id);
      if (next.at(-1) !== current.at(-1)) {
        context.store.set({ order: next });
      }
    };

    const applyLayout = (
      windows: Record<WindowId, ResizeBox>,
      nextViewport?: Viewport,
    ) => {
      context.store.set({
        windows,
        positions: positionsFromBoxes(windows),
      });
      context.options().onWindowsChange?.(windows);
      if (nextViewport) {
        viewport.setViewport(nextViewport, { reason: "imperative" });
      }
      return true;
    };

    const fitRect = (rect: CanvasRect) =>
      viewport.fit(rect, { padding: 16, maxZoom: 1 }, { reason: "imperative" });

    const fitWindows = () =>
      fitRect(boundingRectOfWindows(context.store.get().windows));

    const zoomIn = () =>
      viewport.zoomBy(1.15, undefined, { reason: "imperative" });
    const zoomOut = () =>
      viewport.zoomBy(1 / 1.15, undefined, { reason: "imperative" });
    const zoomTo = (zoom: number) =>
      viewport.zoomTo(zoom, undefined, { reason: "imperative" });
    const panBy = (dx: number, dy: number) =>
      viewport.panBy(dx, dy, { reason: "imperative" });

    const resetView = () => {
      const ok = viewport.setViewport(DEFAULT_VIEWPORT, {
        reason: "imperative",
      });
      context.options().onLayoutPreset?.("reset");
      return ok;
    };

    const tileWindows = () => {
      const ok = applyLayout(TILE_LAYOUT, DEFAULT_VIEWPORT);
      context.options().onLayoutPreset?.("tile");
      return ok;
    };

    const cascadeWindows = () => {
      const ok = applyLayout(CASCADE_LAYOUT, DEFAULT_VIEWPORT);
      context.options().onLayoutPreset?.("cascade");
      return ok;
    };

    const moveWindow = (id: WindowId, dx: number, dy: number) => {
      bringToFront(id);
      return move.moveBy([id], dx, dy, { reason: "imperative" });
    };

    const resizeWindow = (
      id: WindowId,
      handle: ResizeHandle,
      dx: number,
      dy: number,
    ) => {
      bringToFront(id);
      return resize.resizeBy(id, handle, dx, dy, { reason: "imperative" });
    };

    const focusWindow = (id: WindowId) => {
      bringToFront(id);
      const box = context.store.get().windows[id];
      viewport.reveal(
        {
          left: box.x,
          top: box.y,
          right: box.x + box.width,
          bottom: box.y + box.height,
        },
        { padding: 16 },
        { reason: "focus-in" },
      );
    };

    return {
      viewport,
      move,
      resize,
      bringToFront,
      zIndex: (state: DesktopCanvasState, id: string) => {
        const idx = state.order.indexOf(id as WindowId);
        return idx === -1 ? 1 : idx + 1;
      },
      zoomIn,
      zoomOut,
      zoomTo,
      panBy,
      fitWindows,
      resetView,
      tileWindows,
      cascadeWindows,
      applyLayout,
      moveWindow,
      resizeWindow,
      focusWindow,
      getViewport: () => context.store.get().viewport,
      getWindows: () => context.store.get().windows,
    };
  },
  slots: (slot) => ({
    root: slot({
      role: "region",
      attrs: () => ({
        tabindex: "0",
        style: css({
          position: "relative",
          overflow: "clip",
          "touch-action": "none",
        }),
      }),
      on: {
        wheel: (event, { el, api }) => {
          if (shouldScrollPaneTakeWheel(event, el)) return;
          api.viewport.wheel(event);
        },
        pointerdown: (event, { el, api }) => {
          if (isCanvasBackgroundTarget(event.target, el)) {
            api.viewport.pointerdown(event);
          }
        },
        keydown: (event, { el, api }) => {
          if (event.target === el) {
            api.viewport.keydown(event);
          }
        },
      },
    }),
    world: slot({
      attrs: () => ({
        style: css({
          position: "absolute",
          left: "0",
          top: "0",
        }),
      }),
      live: live((state, { api }) => ({
        style: api.viewport.style(state),
      })),
    }),
    window: slot<WindowSlotProps>({
      props: { value: "string" },
      attrs: (state, { key, api }) => {
        const boxStyle = api.resize.boxStyle(state, key);
        const z = api.zIndex(state, key);
        return {
          "data-window-id": key,
          style: `${boxStyle ? `${boxStyle};` : ""}position:absolute;z-index:${z}`,
        };
      },
      live: live((state, { key, api }) => {
        const styles = [
          api.move.style(state, key),
          api.resize.style(state, key),
        ].filter(Boolean);
        return {
          "data-dragging": api.move.dragging(state, key) ? "" : undefined,
          "data-resizing": api.resize.dragging(state, key) ? "" : undefined,
          style: styles.length > 0 ? styles.join(";") : undefined,
        };
      }),
      on: {
        pointerdown: (_event, { key, api }) => {
          if (isWindowId(key)) api.bringToFront(key);
        },
        focusin: (_event, { key, api }) => {
          if (isWindowId(key)) api.bringToFront(key);
        },
      },
    }),
    titlebar: slot<TitlebarSlotProps>({
      props: { id: "string", window: "string" },
      role: "group",
      attrs: () => ({
        tabindex: "0",
        "aria-roledescription": "movable window titlebar",
        style: css({ "touch-action": "none" }),
      }),
      on: {
        pointerdown: (event, { el, props, api }) => {
          if (!el || isInteractiveTarget(event.target)) return;
          if (isWindowId(props.window)) api.bringToFront(props.window);
          event.stopPropagation();
          api.move.pointerdown(event, props.window, el);
        },
        keydown: (event, { el, props, api }) => {
          if (event.target !== el) return;
          if (api.move.keydown(event, props.window)) {
            if (isWindowId(props.window)) api.bringToFront(props.window);
            event.stopPropagation();
          }
        },
      },
    }),
    handle: slot<HandleSlotProps>({
      props: { id: "string", window: "string", handle: "string" },
      attrs: (_state, { props, api }) => api.resize.handleAttrs(props.handle),
      on: {
        pointerdown: (event, { el, props, api }) => {
          if (!el) return;
          if (isWindowId(props.window)) api.bringToFront(props.window);
          event.stopPropagation();
          api.resize.pointerdown(event, props.window, props.handle, el);
        },
        keydown: (event, { props, api }) => {
          if (api.resize.keydown(event, props.window, props.handle)) {
            if (isWindowId(props.window)) api.bringToFront(props.window);
            event.stopPropagation();
          }
        },
      },
    }),
  }),
  agent: {
    actions: [
      "zoomIn",
      "zoomOut",
      "resetView",
      "fitWindows",
      "tileWindows",
      "cascadeWindows",
    ],
  },
});
