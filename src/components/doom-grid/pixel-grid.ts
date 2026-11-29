import {
  byCell,
  createController,
  createGridFocus,
  definePrimitive,
  type GridCell,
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
  isPaused?: boolean;
  reveal?: (cell: GridCell) => void;
  controller?: PixelGridController;
}

export function createPixelGridController() {
  return createController<PixelGridController>();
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
    isPaused: "boolean",
    reveal: "callback",
    controller: "value",
  },
  state: (options: PixelGridOptions) => ({
    active: null as GridCell | null,
    isPaused: options.isPaused ?? false,
  }),
  sync: (options) => ({ isPaused: options.isPaused ?? false }),
  api: (context) => {
    let canvas: HTMLCanvasElement | null = null;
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
    return {
      grid,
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
        grid.focus(cellAt(el, event), { reason: "item-press", event }),
      focusCell: (cell: GridCell) => grid.focus(cell, { reason: "imperative" }),
    };
  },
  slots: (slot) => ({
    root: slot({
      role: "grid",
      keys: { none: "Focus stays on a cell, whose keydown handles them." },
      attrs: (_state, { api }) => ({ "aria-rowcount": String(api.rows()) }),
      on: {
        // Only the rows near focus are mounted, so a press on the rest lands
        // here and finds its cell from where it fell.
        pointerdown: (event, { el, api }) => {
          if (el && event.target === el) api.pressGrid(el, event);
        },
        mousedown: (event, { el }) => {
          if (event.target === el) event.preventDefault();
        },
      },
    }),
    canvas: slot({
      selects: selects({ active: [], isPaused: [] }),
      attrs: () => ({ "aria-hidden": "true" }),
      bind: (el, { api }) => {
        if (el instanceof HTMLCanvasElement) return api.bindCanvas(el);
      },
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
      selects: selects({ active: byCell }),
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
      ],
      attrs: (state, { props, api }) => {
        const isActive = api.grid.isActive(state, props);
        const tabindex = api.grid.tabIndex(state, props);
        return {
          tabindex,
          "aria-label":
            isActive || tabindex === "0" ? api.describe(props) : undefined,
          "data-active": isActive ? "" : undefined,
        };
      },
      on: {
        keydown: (event, { api }) => {
          api.grid.keydown(event);
        },
        pointerdown: (event, { api, props }) =>
          api.grid.focus(props, { reason: "item-press", event }),
      },
      bind: (el, { api, props }) => api.grid.bind(el, props),
    }),
  }),
  agent: { actions: ["focusCell"] },
});
