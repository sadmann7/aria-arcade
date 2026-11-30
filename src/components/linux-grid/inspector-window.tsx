"use client";

import type { Viewport, VirtualItem, Virtualizer } from "@ui-sdk/core";

import { Button } from "@ui-sdk/react/button";
import { Dialog, DialogContent, DialogTitle } from "@ui-sdk/react/dialog";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Textarea } from "@ui-sdk/react/textarea";
import * as React from "react";

import type { VmRuntimeKind } from "@/lib/linux-grid/demo-shell";

import { TERMINAL_COLS } from "@/lib/linux-grid/terminal-buffer";

import { DesktopCanvasTitlebar } from "./desktop-canvas-parts";
import {
  parseShellPaste,
  type TerminalSelectionSnapshot,
} from "./terminal-grid";

const EMPTY_VIRTUAL_ITEMS: VirtualItem[] = [];

interface InspectorWindowProps {
  runtimeKind: VmRuntimeKind | "loading";
  rowCount: number;
  virtualizer: Virtualizer;
  vgaWrites: number;
  vgaSize: { cols: number; rows: number };
  selection: TerminalSelectionSnapshot;
  lastCopiedText: string;
  pasteDraft: string;
  viewport: Viewport;
  onPasteDraftChange: (value: string) => void;
  onCopySelection: () => void;
  onSendPasteToLinux: (rawText: string) => void;
  onTile: () => void;
  onCascade: () => void;
  onResetCanvas: () => void;
  onPan: (dx: number, dy: number) => void;
}

export function InspectorWindow({
  runtimeKind,
  rowCount,
  virtualizer,
  vgaWrites,
  vgaSize,
  selection,
  lastCopiedText,
  pasteDraft,
  viewport,
  onPasteDraftChange,
  onCopySelection,
  onSendPasteToLinux,
  onTile,
  onCascade,
  onResetCanvas,
  onPan,
}: InspectorWindowProps) {
  const virtualItems = React.useSyncExternalStore(
    virtualizer.subscribe,
    virtualizer.items,
    () => EMPTY_VIRTUAL_ITEMS,
  );
  const renderedRows =
    virtualItems.length > 0 ? virtualItems.length : Math.min(24, rowCount);
  const bounds = selection.bounds;
  const selectedRows = bounds ? bounds.bottom - bounds.top + 1 : 0;
  const selectedCols = bounds ? bounds.right - bounds.left + 1 : 0;
  const selectedCellCount = selectedRows * selectedCols;
  const previewText = selection.text || lastCopiedText;
  const parsedPaste = parseShellPaste(pasteDraft);
  const parsedCellTotal = parsedPaste.rows.reduce(
    (sum, row) => sum + row.length,
    0,
  );
  const totalCells = rowCount * TERMINAL_COLS;
  const zoomPercent = Math.round(viewport.zoom * 100);

  return (
    <Dialog open modal={false} dismissible={false}>
      <DialogContent
        inline
        initialFocus="none"
        finalFocus="none"
        className="flex h-full w-full flex-col overflow-hidden rounded-card border border-border bg-background/95 shadow-[0_20px_50px_#00000088]"
      >
        <DesktopCanvasTitlebar
          id="titlebar-inspector"
          window="inspector"
          aria-label="Move x86 Grid Inspector and Clipboard window"
          className="flex shrink-0 cursor-grab items-center justify-between gap-2 border-b border-border bg-muted px-3 py-2 active:cursor-grabbing"
        >
          <DialogTitle className="truncate font-mono text-xs leading-4 font-semibold text-foreground">
            x86 · Grid Inspector &amp; Clipboard
          </DialogTitle>
          <span
            data-runtime={runtimeKind}
            className="shrink-0 rounded-control border border-primary/40 bg-primary/15 px-1.5 py-0.5 font-mono text-[10px] leading-3 font-medium text-primary data-[runtime=demo]:border-accent/40 data-[runtime=demo]:bg-accent/15 data-[runtime=demo]:text-accent"
          >
            {runtimeKind === "v86"
              ? "v86 WASM · Buildroot x86"
              : runtimeKind === "demo"
                ? "Demo Kernel Shell"
                : "Booting VM…"}
          </span>
        </DesktopCanvasTitlebar>

        <div
          data-scroll-pane=""
          className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3 text-xs leading-4"
        >
          <section className="flex flex-col gap-2 rounded-control border border-border bg-card/90 p-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-ui text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                Virtualized ARIA Grid
              </h3>
              <span className="font-mono text-[11px] text-primary tabular-nums">
                {totalCells.toLocaleString("en-US")} cells
              </span>
            </div>
            <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 font-mono text-[11px] tabular-nums">
              <div className="flex justify-between gap-2">
                <dt className="text-muted-foreground">Active cell</dt>
                <dd className="text-foreground">
                  {selection.active
                    ? `R${selection.active.row + 1}:C${selection.active.col + 1}`
                    : "None"}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-muted-foreground">Rendered</dt>
                <dd className="whitespace-nowrap text-foreground">
                  {renderedRows} / {rowCount} rows
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-muted-foreground">Range</dt>
                <dd className="text-primary">
                  {bounds
                    ? `R${bounds.top + 1}:C${bounds.left + 1}→R${bounds.bottom + 1}:C${bounds.right + 1}`
                    : "—"}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-muted-foreground">Selected</dt>
                <dd className="text-foreground">
                  {selectedCellCount > 0
                    ? `${selectedRows}×${selectedCols} (${selectedCellCount})`
                    : "0 cells"}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-muted-foreground">VGA text</dt>
                <dd className="text-secondary-foreground">
                  {vgaSize.cols}×{vgaSize.rows}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-muted-foreground">VGA writes</dt>
                <dd className="text-secondary-foreground">
                  {vgaWrites.toLocaleString("en-US")}
                </dd>
              </div>
            </dl>
          </section>

          <section className="flex flex-col gap-2 rounded-control border border-border bg-card/90 p-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-ui text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                cellsToText() Preview
              </h3>
              <Button
                type="button"
                onClick={onCopySelection}
                className="rounded-control border border-primary/40 bg-primary/15 px-2 py-0.5 font-ui text-[11px] leading-4 font-medium text-primary hover:bg-primary/25"
              >
                Copy selection
              </Button>
            </div>
            <pre
              data-testid="cells-to-text-preview"
              className="max-h-28 min-h-14 overflow-auto rounded-control border border-divider bg-background p-2 font-mono text-[10.5px] leading-4 break-words whitespace-pre-wrap text-primary"
            >
              {previewText ||
                "Drag or Shift+Arrow over Linux cells to extract text."}
            </pre>
          </section>

          <section className="flex flex-col gap-2 rounded-control border border-border bg-card/90 p-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-ui text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                textToCells() Paste
              </h3>
              <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                {parsedPaste.lines.length} lines · {parsedCellTotal} cells
              </span>
            </div>
            <Field className="flex flex-col gap-1.5">
              <FieldLabel className="sr-only">Paste to Linux shell</FieldLabel>
              <Textarea
                rows={3}
                value={pasteDraft}
                onValueChange={(value) => onPasteDraftChange(value)}
                placeholder={"uname -a\nls /"}
                className="w-full resize-none rounded-control border border-input bg-background p-2 font-mono text-[11px] leading-4 text-foreground placeholder:text-faint-foreground"
              />
            </Field>
            <div className="flex justify-end">
              <Button
                type="button"
                onClick={() => onSendPasteToLinux(pasteDraft)}
                className="rounded-control bg-primary px-3 py-1 font-ui text-[11px] leading-4 font-semibold text-primary-foreground hover:bg-primary/90"
              >
                Send to Linux
              </Button>
            </div>
          </section>

          <section className="flex flex-col gap-2 rounded-control border border-border bg-card/90 p-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-ui text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                Canvas &amp; Window Manager
              </h3>
              <span className="font-mono text-[11px] text-secondary-foreground tabular-nums">
                {zoomPercent}% · ({Math.round(viewport.x)},{" "}
                {Math.round(viewport.y)})
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              <Button
                type="button"
                onClick={onTile}
                className="rounded-control border border-border bg-foreground/5 px-2 py-1 font-ui text-[11px] leading-4 font-medium text-foreground hover:bg-foreground/10"
              >
                Tile
              </Button>
              <Button
                type="button"
                onClick={onCascade}
                className="rounded-control border border-border bg-foreground/5 px-2 py-1 font-ui text-[11px] leading-4 font-medium text-foreground hover:bg-foreground/10"
              >
                Cascade
              </Button>
              <Button
                type="button"
                onClick={onResetCanvas}
                className="rounded-control border border-border bg-foreground/5 px-2 py-1 font-ui text-[11px] leading-4 font-medium text-foreground hover:bg-foreground/10"
              >
                Reset Canvas
              </Button>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              <Button
                type="button"
                onClick={() => onPan(80, 0)}
                className="rounded-control border border-border bg-background/70 px-1.5 py-1 font-ui text-[11px] leading-4 text-secondary-foreground hover:bg-foreground/10 hover:text-foreground"
              >
                Pan left
              </Button>
              <Button
                type="button"
                onClick={() => onPan(0, 80)}
                className="rounded-control border border-border bg-background/70 px-1.5 py-1 font-ui text-[11px] leading-4 text-secondary-foreground hover:bg-foreground/10 hover:text-foreground"
              >
                Pan up
              </Button>
              <Button
                type="button"
                onClick={() => onPan(0, -80)}
                className="rounded-control border border-border bg-background/70 px-1.5 py-1 font-ui text-[11px] leading-4 text-secondary-foreground hover:bg-foreground/10 hover:text-foreground"
              >
                Pan down
              </Button>
              <Button
                type="button"
                onClick={() => onPan(-80, 0)}
                className="rounded-control border border-border bg-background/70 px-1.5 py-1 font-ui text-[11px] leading-4 text-secondary-foreground hover:bg-foreground/10 hover:text-foreground"
              >
                Pan right
              </Button>
            </div>
          </section>
        </div>
      </DialogContent>
    </Dialog>
  );
}
