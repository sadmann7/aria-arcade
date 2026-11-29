import {
  byCell,
  byCellRange,
  type CellRange,
  createCellRange,
  createController,
  createGridFocus,
  definePrimitive,
  type GridCell,
  live,
  selects,
} from "@ui-sdk/core";

import { type CellBrush, createCellBrush } from "@/lib/doom-grid/cell-brush";

export interface PixelGridController {
  paintCells: (colors: Int32Array, changed: Int32Array, count: number) => void;
  focusCell: (cell: GridCell) => boolean;
}

export interface PixelGridOptions {
  rows: number;
  columns: number;
  describe?: (cell: GridCell) => string;
  read?: (cell: GridCell) => string;
  isPaused?: boolean;
  reveal?: (cell: GridCell) => void;
  controller?: PixelGridController;
}

export function createPixelGridController() {
  return createController<PixelGridController>();
}

interface PixelGridState {
  active: GridCell | null;
  range: CellRange | null;
  isPaused: boolean;
}

interface RowProps {
  id: string;
  row: number;
}

interface CellProps {
  id: string;
  row: number;
  col: number;
}

export function pixelKey(row: number, col: number) {
  return `${row}:${col}`;
}

export function rowKey(row: number) {
  return `row-${row}`;
}

function fraction(offset: number, size: number) {
  return Math.min(Math.max(offset / size, 0), 0.999_999);
}

export const pixelGrid = definePrimitive({
  name: "pixel-grid",
  options: {
    rows: "number",
    columns: "number",
    describe: "action",
    read: "action",
    isPaused: "boolean",
    reveal: "callback",
    controller: "value",
  },
  state: (options: PixelGridOptions): PixelGridState => ({
    active: null,
    range: null,
    isPaused: options.isPaused ?? false,
  }),
  sync: (options): Partial<PixelGridState> =>
    options.isPaused ? { isPaused: true } : { isPaused: false, range: null },
  api: (context) => {
    let canvas: HTMLCanvasElement | null = null;
    let root: HTMLElement | null = null;
    let stopDrag: (() => void) | null = null;
    let brush: CellBrush | null = null;
    const painting = () => {
      if (!canvas) return null;
      const { rows, columns } = context.options();
      brush ??= createCellBrush(canvas, columns, rows);
      return brush;
    };
    const grid = createGridFocus(context, {
      key: "active",
      rows: () => context.options().rows,
      cols: () => context.options().columns,
      pageSize: () => 8,
      reveal: (cell) => context.options().reveal?.(cell),
    });
    const range = createCellRange(context, {
      key: "range",
      grid,
      rows: () => context.options().rows,
      cols: () => context.options().columns,
    });
    const cellAt = (el: HTMLElement, event: PointerEvent) => {
      const { rows, columns } = context.options();
      const box = el.getBoundingClientRect();
      return {
        row: Math.floor(fraction(event.clientY - box.top, box.height) * rows),
        col: Math.floor(
          fraction(event.clientX - box.left, box.width) * columns,
        ),
      };
    };
    // The range's own drag only finds rendered cells, and most rows aren't.
    const dragFrom = (event: PointerEvent) => {
      stopDrag?.();
      const el = root;
      const state = context.store.get();
      const anchor = state.range?.anchor ?? state.active;
      if (!el || !anchor || event.button !== 0) return;
      const id = event.pointerId;
      const move = (next: PointerEvent) => {
        if (next.pointerId !== id) return;
        const { range: current, isPaused } = context.store.get();
        if (next.buttons === 0 || !isPaused) {
          stopDrag?.();
          return;
        }
        const end = cellAt(el, next);
        const last = current?.end ?? anchor;
        if (last.row === end.row && last.col === end.col) return;
        const isAnchor = end.row === anchor.row && end.col === anchor.col;
        range.select(isAnchor ? null : { anchor, end }, {
          reason: "drag",
          event: next,
        });
      };
      const stop = (next: PointerEvent) => {
        if (next.pointerId === id) stopDrag?.();
      };
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", stop);
      window.addEventListener("pointercancel", stop);
      stopDrag = () => {
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", stop);
        window.removeEventListener("pointercancel", stop);
        stopDrag = null;
      };
    };
    context.onDestroy(() => stopDrag?.());
    const press = (event: PointerEvent, cell: GridCell) => {
      if (!context.store.get().isPaused) {
        grid.focus(cell, { reason: "item-press", event });
        return;
      }
      range.pointerdown(event, cell);
      dragFrom(event);
    };
    return {
      grid,
      range,
      press,
      bindRoot: (el: HTMLElement) => {
        root = el;
        return () => {
          if (root === el) root = null;
        };
      },
      rows: () => context.options().rows,
      describe: (cell: GridCell) => context.options().describe?.(cell) ?? "",
      bindCanvas: (el: HTMLCanvasElement) => {
        const { rows, columns } = context.options();
        el.width = columns;
        el.height = rows;
        canvas = el;
        return () => {
          if (canvas !== el) return;
          canvas = null;
          brush?.dispose();
          brush = null;
        };
      },
      paintCells: (colors: Int32Array, changed: Int32Array, count: number) =>
        painting()?.paint(colors, changed, count),
      pressGrid: (el: HTMLElement, event: PointerEvent) =>
        press(event, cellAt(el, event)),
      rangeStyle: (state: PixelGridState) => {
        const bounds = state.range ? range.bounds(state) : null;
        if (!bounds) return "display: none";
        const { rows, columns } = context.options();
        return [
          `top: ${(bounds.top * 100) / rows}%`,
          `left: ${(bounds.left * 100) / columns}%`,
          `height: ${((bounds.bottom - bounds.top + 1) * 100) / rows}%`,
          `width: ${((bounds.right - bounds.left + 1) * 100) / columns}%`,
        ].join("; ");
      },
      copyRange: (event: ClipboardEvent) => {
        const { read } = context.options();
        if (!read) return;
        const text = range.text(context.store.get(), read);
        if (!text) return;
        event.preventDefault();
        event.clipboardData?.setData("text/plain", text);
      },
      focusCell: (cell: GridCell) => grid.focus(cell, { reason: "imperative" }),
    };
  },
  slots: (slot) => ({
    root: slot({
      role: "grid",
      keys: { none: "Focus stays on a cell, whose keydown handles them." },
      attrs: (_state, { api }) => ({
        "aria-rowcount": String(api.rows()),
        "aria-multiselectable": "true",
      }),
      on: {
        copy: (event, { api }) => api.copyRange(event),
        // Only the rows near focus are mounted, so a press on the rest lands
        // here and finds its cell from where it fell.
        pointerdown: (event, { el, api }) => {
          if (el && event.target === el) api.pressGrid(el, event);
        },
        mousedown: (event, { el }) => {
          if (event.target === el) event.preventDefault();
        },
      },
      bind: (el, { api }) => api.bindRoot(el),
    }),
    canvas: slot({
      selects: selects({ active: [], isPaused: [] }),
      attrs: () => ({ "aria-hidden": "true" }),
      bind: (el, { api }) => {
        if (el instanceof HTMLCanvasElement) return api.bindCanvas(el);
      },
    }),
    range: slot({
      attrs: () => ({ "aria-hidden": "true" }),
      live: live((state, { api }) => ({ style: api.rangeStyle(state) })),
    }),
    row: slot<RowProps>({
      props: { id: "string", row: "number" },
      role: "row",
      selects: selects({ active: [], isPaused: [] }),
      attrs: (_state, { props }) => ({
        "aria-rowindex": String(props.row + 1),
      }),
    }),
    cell: slot<CellProps>({
      props: { id: "string", row: "number", col: "number" },
      role: "gridcell",
      focus: "roving",
      selects: selects({ active: byCell, range: byCellRange }),
      keys: [
        "ArrowUp",
        "ArrowDown",
        "ArrowLeft",
        "ArrowRight",
        "Home",
        "End",
        "mod+Home",
        "mod+End",
        "PageUp",
        "PageDown",
        "shift+ArrowUp",
        "shift+ArrowDown",
        "shift+ArrowLeft",
        "shift+ArrowRight",
        "shift+Home",
        "shift+End",
        "shift+ ",
        "mod+ ",
        "mod+a",
        "Escape",
      ],
      attrs: (state, { props, api }) => {
        const isActive = api.grid.isActive(state, props);
        const tabindex = api.grid.tabIndex(state, props);
        return {
          tabindex,
          "aria-label":
            isActive || tabindex === "0" ? api.describe(props) : undefined,
          "data-active": isActive ? "" : undefined,
          ...api.range.cellAttrs(state, props),
        };
      },
      on: {
        keydown: (event, { api, store }) => {
          if (store.get().isPaused) api.range.keydown(event);
          else api.grid.keydown(event);
        },
        pointerdown: (event, { api, props }) => api.press(event, props),
      },
      bind: (el, { api, props }) => api.range.bind(el, props),
    }),
  }),
  agent: { actions: ["focusCell"] },
});
