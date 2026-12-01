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
  createCascadeLayout,
  createTileLayout,
  DEFAULT_VIEWPORT,
  positionsFromBoxes,
  TILE_HEIGHT,
  TILE_LAYOUT,
  TILE_WIDTH,
  WINDOW_IDS,
  WINDOW_MIN_SIZE,
  WINDOW_TITLES,
  type WindowId,
} from "@/lib/linux-grid/window-layout";

export interface DesktopCanvasController {
  zoomIn: () => boolean;
  zoomOut: () => boolean;
  panBy: (dx: number, dy: number) => boolean;
  fitWindows: () => boolean;
  resetView: () => boolean;
  tileWindows: () => boolean;
  cascadeWindows: () => boolean;
  applyLayout: (
    windows: Record<WindowId, ResizeBox>,
    viewport?: Viewport,
  ) => boolean;
  rearrange: () => boolean;
}

export interface DesktopCanvasOptions {
  onViewportChange?: (viewport: Viewport) => void;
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
  arrangement: "tile" | "cascade" | null;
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
    onViewportChange: "callback",
    controller: "value",
  },
  state: (_options: DesktopCanvasOptions): DesktopCanvasState => ({
    viewport: DEFAULT_VIEWPORT,
    windows: TILE_LAYOUT,
    positions: positionsFromBoxes(TILE_LAYOUT),
    moving: null,
    resizing: null,
    order: [...WINDOW_IDS],
    arrangement: "tile",
  }),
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
          arrangement: null,
        });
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
          arrangement: null,
        });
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
    const panBy = (dx: number, dy: number) =>
      viewport.panBy(dx, dy, { reason: "imperative" });

    const resetView = () =>
      viewport.setViewport(DEFAULT_VIEWPORT, { reason: "imperative" });

    const arrange = (
      arrangement: "tile" | "cascade",
      nextViewport?: Viewport,
    ) => {
      const root = context.element("root");
      const width = root?.clientWidth || TILE_WIDTH;
      const height = root?.clientHeight || TILE_HEIGHT;
      context.store.set({ arrangement });
      return applyLayout(
        arrangement === "tile"
          ? createTileLayout(width, height)
          : createCascadeLayout(width, height),
        nextViewport,
      );
    };

    const tileWindows = () => arrange("tile", DEFAULT_VIEWPORT);

    const cascadeWindows = () => arrange("cascade", DEFAULT_VIEWPORT);

    const rearrange = () => {
      const { arrangement, moving, resizing } = context.store.get();
      if (!arrangement || moving || resizing) return false;
      return arrange(arrangement);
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
      panBy,
      fitWindows,
      resetView,
      tileWindows,
      cascadeWindows,
      rearrange,
      applyLayout,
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
