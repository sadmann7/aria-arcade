"use client";

import { createParts } from "@ui-sdk/react/primitive";

import { terminalGrid } from "./terminal-grid";

const {
  Root: TerminalGridRoot,
  Row: TerminalGridRow,
  Cell: TerminalGridCell,
} = createParts(terminalGrid, {
  root: "div",
  row: "div",
  cell: "span",
});

export { TerminalGridCell, TerminalGridRoot, TerminalGridRow };
