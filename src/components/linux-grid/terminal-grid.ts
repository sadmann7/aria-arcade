import {
  byCell,
  byCellRange,
  type CellBounds,
  type CellRange,
  cellsToText,
  createCellRange,
  createController,
  createGridFocus,
  definePrimitive,
  type GridCell,
  selects,
  textToCells,
  type Virtualizer,
} from "@ui-sdk/core";

export type TerminalMode = "select" | "shell";

export interface TerminalSelectionSnapshot {
  active: GridCell | null;
  bounds: CellBounds | null;
  tsv: string;
  text: string;
}

export interface TerminalCopyPayload {
  tsv: string;
  text: string;
  bounds: CellBounds;
}

export interface TerminalGridController {
  focusCell: (cell: GridCell) => boolean;
  selectRange: (
    startRow: number,
    startCol: number,
    endRow: number,
    endCol: number,
  ) => true | string;
  clearSelection: () => boolean;
  reset: () => void;
  copySelection: () => TerminalCopyPayload | null;
  getSelection: () => TerminalSelectionSnapshot;
}

export interface TerminalGridOptions {
  rows: number;
  columns: number;
  mode: TerminalMode;
  virtualizer: Virtualizer;
  readCell: (cell: GridCell) => string;
  onModeChange?: (mode: TerminalMode) => void;
  onSelectionChange?: (selection: TerminalSelectionSnapshot) => void;
  onCopyText?: (payload: TerminalCopyPayload) => void;
  onPasteRows?: (rows: string[][], rawText: string) => void;
  onShellInput?: (data: string) => void;
  controller?: TerminalGridController;
}

export function createTerminalGridController() {
  return createController<TerminalGridController>();
}

export function extractBlockText(
  bounds: CellBounds,
  readCell: (cell: GridCell) => string,
): { tsv: string; text: string } {
  const matrix: string[][] = [];
  for (let row = bounds.top; row <= bounds.bottom; row += 1) {
    const line: string[] = [];
    for (let col = bounds.left; col <= bounds.right; col += 1) {
      line.push(readCell({ row, col }));
    }
    matrix.push(line);
  }
  const tsv = cellsToText(matrix);
  const text = textToCells(tsv)
    .map((cells) => cells.join("").trimEnd())
    .join("\n");
  return { tsv, text };
}

export function parseShellPaste(rawText: string): {
  rows: string[][];
  lines: string[];
} {
  const rows = textToCells(rawText);
  const lines = rows
    .map((cells) => cells.join("").trimEnd())
    .filter((line) => line.length > 0);
  return { rows, lines };
}

interface TerminalGridState {
  active: GridCell | null;
  range: CellRange | null;
  mode: TerminalMode;
  rowCount: number;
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

const byInitialTabStop = {
  values: ({ props }: { props: CellProps }) =>
    props.col === 0 ? [`tab:${props.row}`] : [],
  moved(
    previous: number | undefined,
    next: number | undefined,
    notify: (name: string) => void,
  ) {
    if (previous === next) return;
    if (previous !== undefined) notify(`tab:${Math.max(0, previous - 1)}`);
    if (next !== undefined) notify(`tab:${Math.max(0, next - 1)}`);
  },
};

export function terminalRowKey(row: number) {
  return `trow-${row}`;
}

export function terminalCellKey(row: number, col: number) {
  return `${row}:${col}`;
}

function keyToShellData(event: KeyboardEvent): string | null {
  if (event.metaKey || event.altKey) return null;
  if (event.ctrlKey) {
    const lower = event.key.toLowerCase();
    if (lower === "c") return "\x03";
    if (lower === "d") return "\x04";
    if (lower === "l") return "\x0c";
    return null;
  }
  if (event.key === "Enter") return "\n";
  if (event.key === "Backspace") return "\x7f";
  if (event.key === "ArrowUp") return "\x1b[A";
  if (event.key === "ArrowDown") return "\x1b[B";
  if (event.key === "ArrowRight") return "\x1b[C";
  if (event.key === "ArrowLeft") return "\x1b[D";
  if (event.key.length === 1) return event.key;
  return null;
}

function fits(value: unknown, count: number): value is number {
  return (
    Number.isInteger(value) &&
    (value as number) >= 0 &&
    (value as number) < count
  );
}

export const terminalGrid = definePrimitive({
  name: "terminal-grid",
  options: {
    rows: "number",
    columns: "number",
    mode: "string",
    virtualizer: "value",
    readCell: "action",
    onModeChange: "callback",
    onSelectionChange: "callback",
    onCopyText: "callback",
    onPasteRows: "callback",
    onShellInput: "callback",
    controller: "value",
  },
  state: (options: TerminalGridOptions): TerminalGridState => ({
    active: null,
    range: null,
    mode: options.mode,
    rowCount: options.rows,
  }),
  sync: (options): Partial<TerminalGridState> => ({
    mode: options.mode,
    rowCount: options.rows,
  }),
  api: (context) => {
    const revealCell = (cell: GridCell) => {
      context.options().virtualizer.scrollToIndex(cell.row, { align: "auto" });
    };

    const grid = createGridFocus(context, {
      key: "active",
      rows: () => context.options().rows,
      cols: () => context.options().columns,
      pageSize: () => 12,
      reveal: revealCell,
      onMove: () => {
        emitSelection();
      },
    });

    const range = createCellRange(context, {
      key: "range",
      grid,
      rows: () => context.options().rows,
      cols: () => context.options().columns,
      reveal: revealCell,
      set: (nextRange) => {
        context.store.set({ range: nextRange });
        emitSelection();
        return true;
      },
    });

    const buildSelection = (): TerminalSelectionSnapshot => {
      const state = context.store.get();
      const bounds = range.bounds(state);
      if (!bounds) {
        return { active: state.active, bounds: null, tsv: "", text: "" };
      }
      const { tsv, text } = extractBlockText(
        bounds,
        context.options().readCell,
      );
      return { active: state.active, bounds, tsv, text };
    };

    const emitSelection = () => {
      context.options().onSelectionChange?.(buildSelection());
    };

    const copySelection = (): TerminalCopyPayload | null => {
      const selection = buildSelection();
      if (!selection.bounds) return null;
      const payload: TerminalCopyPayload = {
        tsv: selection.tsv,
        text: selection.text,
        bounds: selection.bounds,
      };
      context.options().onCopyText?.(payload);
      return payload;
    };

    const handleCopy = (event: ClipboardEvent) => {
      const payload = copySelection();
      if (!payload) return;
      event.preventDefault();
      event.clipboardData?.setData("text/plain", payload.text);
    };

    const handlePaste = (event: ClipboardEvent) => {
      const raw = event.clipboardData?.getData("text/plain");
      if (!raw) return;
      event.preventDefault();
      const { rows } = parseShellPaste(raw);
      context.options().onPasteRows?.(rows, raw);
    };

    const setMode = (next: TerminalMode) => {
      context.store.set({ mode: next });
      context.options().onModeChange?.(next);
    };

    const handleCellKeydown = (event: KeyboardEvent) => {
      const { mode } = context.store.get();
      if (mode === "shell") {
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          setMode("select");
          return;
        }
        if (event.key === "Tab") return;
        const data = keyToShellData(event);
        if (data === null) return;
        event.preventDefault();
        event.stopPropagation();
        context.options().onShellInput?.(data);
        return;
      }

      if (
        (event.key === "i" || event.key === "Enter") &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey &&
        !event.shiftKey
      ) {
        event.preventDefault();
        event.stopPropagation();
        setMode("shell");
        return;
      }

      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "c") {
        const payload = copySelection();
        if (payload) {
          event.preventDefault();
          event.stopPropagation();
          if (typeof navigator !== "undefined" && navigator.clipboard) {
            void navigator.clipboard.writeText(payload.text).catch(() => {});
          }
        }
        return;
      }

      if (range.keydown(event)) {
        event.stopPropagation();
      }
    };

    const checkCell = (row: unknown, col: unknown): GridCell => {
      const { rows, columns } = context.options();
      if (!fits(row, rows) || !fits(col, columns)) {
        throw new Error(
          rows === 0
            ? "The terminal has no rows yet."
            : `The terminal has rows 0 to ${rows - 1} and columns 0 to ${columns - 1}, so it has no cell at row ${JSON.stringify(row)}, column ${JSON.stringify(col)}.`,
        );
      }
      return { row, col };
    };

    const focusCell = (cell: GridCell) => {
      if (typeof cell !== "object" || cell === null) {
        throw new Error(
          `focusCell takes a cell like { row: 0, col: 0 }, not ${JSON.stringify(cell)}.`,
        );
      }
      return grid.focus(checkCell(cell.row, cell.col), {
        reason: "imperative",
      });
    };

    const selectRange = (
      startRow: number,
      startCol: number,
      endRow: number,
      endCol: number,
    ) => {
      const anchor = checkCell(startRow, startCol);
      const end = checkCell(endRow, endCol);
      context.store.set({ active: anchor });
      const selected = range.select({ anchor, end }, { reason: "imperative" });
      if (!selected) emitSelection();
      revealCell(anchor);
      context.options().virtualizer.refresh();
      if (selected) return true;
      const held = context.store.get().range;
      if (
        held?.anchor.row === anchor.row &&
        held.anchor.col === anchor.col &&
        held.end.row === end.row &&
        held.end.col === end.col
      ) {
        return "That range is already selected, so nothing changed.";
      }
      throw new Error("selectRange didn't take: the selection is unchanged.");
    };

    const clearSelection = () => range.select(null, { reason: "imperative" });

    const reset = () => {
      context.store.set({ active: null, range: null });
      emitSelection();
    };

    context.onOptions((nextOptions) => {
      const state = context.store.get();
      const maxRow = Math.max(0, nextOptions.rows - 1);
      const isActiveOut = state.active !== null && state.active.row > maxRow;
      const isRangeOut =
        state.range !== null &&
        (state.range.anchor.row > maxRow || state.range.end.row > maxRow);
      if (isActiveOut || isRangeOut) {
        context.store.set({
          active: isActiveOut ? null : state.active,
          range: isRangeOut ? null : state.range,
        });
        emitSelection();
      }
    });

    return {
      grid,
      range,
      emitSelection,
      setMode,
      bindRoot: (el: HTMLElement) => context.options().virtualizer.connect(el),
      rows: () => context.options().rows,
      columns: () => context.options().columns,
      readCell: (cell: GridCell) => context.options().readCell(cell),
      handleCopy,
      handlePaste,
      handleCellKeydown,
      focusCell,
      selectRange,
      clearSelection,
      reset,
      copySelection,
      getSelection: buildSelection,
    };
  },
  slots: (slot) => ({
    root: slot({
      role: "grid",
      keys: { none: "Focus stays on a gridcell, whose keydown handles keys." },
      attrs: (state, { api }) => ({
        "aria-rowcount": String(api.rows()),
        "aria-colcount": String(api.columns()),
        "aria-multiselectable": "true",
        "data-mode": state.mode,
      }),
      on: {
        copy: (event, { api }) => api.handleCopy(event),
        paste: (event, { api }) => api.handlePaste(event),
      },
      bind: (el, { api }) => api.bindRoot(el),
    }),
    row: slot<RowProps>({
      props: { id: "string", row: "number" },
      role: "row",
      selects: selects({ active: [], range: [] }),
      attrs: (_state, { props }) => ({
        "aria-rowindex": String(props.row + 1),
      }),
    }),
    cell: slot<CellProps>({
      props: { id: "string", row: "number", col: "number" },
      role: "gridcell",
      focus: "roving",
      selects: selects({
        active: byCell,
        range: byCellRange,
        rowCount: byInitialTabStop,
      }),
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
        "Enter",
        "Escape",
      ],
      attrs: (state, { props, api }) => {
        const isActive = api.grid.isActive(state, props);
        const tabindex =
          state.active === null
            ? props.row === Math.max(0, state.rowCount - 1) && props.col === 0
              ? "0"
              : "-1"
            : api.grid.tabIndex(state, props);
        return {
          tabindex,
          "aria-colindex": String(props.col + 1),
          "data-active": isActive ? "" : undefined,
          ...api.range.cellAttrs(state, props),
        };
      },
      on: {
        focus: (_event, { api, props, store }) => {
          const active = store.get().active;
          if (!active || active.row !== props.row || active.col !== props.col) {
            store.set({ active: { row: props.row, col: props.col } });
            api.emitSelection();
          }
        },
        keydown: (event, { api }) => api.handleCellKeydown(event),
        pointerdown: (event, { api, props }) => {
          api.range.pointerdown(event, props);
        },
      },
      bind: (el, { api, props }) => api.range.bind(el, props),
    }),
  }),
  agent: {
    actions: ["focusCell", "selectRange", "clearSelection", "copySelection"],
  },
});
