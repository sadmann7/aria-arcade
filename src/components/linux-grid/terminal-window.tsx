"use client";

import type { VirtualItem, Virtualizer } from "@ui-sdk/core";

import { Button } from "@ui-sdk/react/button";
import { Dialog, DialogContent, DialogTitle } from "@ui-sdk/react/dialog";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import * as React from "react";

import {
  TERMINAL_COLS,
  type TerminalRowData,
  type TerminalSnapshot,
} from "@/lib/linux-grid/terminal-buffer";

import { DesktopCanvasTitlebar } from "./desktop-canvas-parts";
import {
  terminalCellKey,
  type TerminalCopyPayload,
  type TerminalGridController,
  type TerminalMode,
  terminalRowKey,
  type TerminalSelectionSnapshot,
} from "./terminal-grid";
import {
  TerminalGridCell,
  TerminalGridRoot,
  TerminalGridRow,
} from "./terminal-grid-parts";

export const TERMINAL_ROW_HEIGHT = 18;

const QUICK_COMMANDS = [
  { label: "uname -a", command: "uname -a" },
  { label: "ls /", command: "ls /" },
  { label: "cat /proc/cpuinfo", command: "cat /proc/cpuinfo" },
  { label: "free -m", command: "free -m" },
] as const;

const COL_INDICES = Array.from({ length: TERMINAL_COLS }, (_, index) => index);

const TONE_CLASS: Record<string, string> = {
  "0": "text-foreground",
  "1": "text-muted-foreground",
  "2": "text-emerald-400 font-semibold",
  "3": "text-amber-300 font-medium",
  "4": "text-accent font-medium",
  "5": "text-sky-300",
  "6": "text-[#fff8eb] font-medium",
};

interface TerminalScreenRowProps {
  rowIndex: number;
  start: number;
  chars: string;
  tones: string;
  cursorCol: number;
  isShellMode: boolean;
}

const TerminalScreenRow = React.memo(function TerminalScreenRow({
  rowIndex,
  start,
  chars,
  tones,
  cursorCol,
  isShellMode,
}: TerminalScreenRowProps) {
  return (
    <TerminalGridRow
      id={terminalRowKey(rowIndex)}
      row={rowIndex}
      className="absolute right-0 left-0 flex items-center whitespace-pre select-none"
      style={{ top: `${start}px`, height: `${TERMINAL_ROW_HEIGHT}px` }}
    >
      <span
        aria-hidden="true"
        className="w-10 shrink-0 pr-2 text-right font-mono text-[10px] leading-[18px] text-faint-foreground/70 tabular-nums"
      >
        {rowIndex + 1}
      </span>
      <span className="inline-flex shrink-0 font-mono text-[12px] leading-[18px]">
        {COL_INDICES.map((col) => {
          const ch = chars[col] ?? " ";
          const tone = tones[col] ?? "0";
          const isCursor = col === cursorCol;
          return (
            <TerminalGridCell
              key={col}
              id={terminalCellKey(rowIndex, col)}
              row={rowIndex}
              col={col}
              data-cursor={isCursor ? "" : undefined}
              data-shell-cursor={isCursor && isShellMode ? "" : undefined}
              className={[
                "inline-block w-[1ch] h-[18px] text-center align-top outline-none",
                TONE_CLASS[tone] ?? "text-foreground",
                "data-selected:bg-emerald-500/25 data-selected:text-[#fff8eb]",
                "data-active:bg-primary/35 data-active:text-[#fff8eb] data-active:shadow-[inset_0_0_0_1px_#e6cf9a]",
                "data-cursor:bg-amber-300/25 data-shell-cursor:bg-emerald-400/80 data-shell-cursor:text-background",
                "[&[data-range-edge~='top']]:border-t [&[data-range-edge~='top']]:border-emerald-400",
                "[&[data-range-edge~='bottom']]:border-b [&[data-range-edge~='bottom']]:border-emerald-400",
                "[&[data-range-edge~='left']]:border-l [&[data-range-edge~='left']]:border-emerald-400",
                "[&[data-range-edge~='right']]:border-r [&[data-range-edge~='right']]:border-emerald-400",
              ].join(" ")}
            >
              {ch}
            </TerminalGridCell>
          );
        })}
      </span>
    </TerminalGridRow>
  );
});

const EMPTY_VIRTUAL_ITEMS: VirtualItem[] = [];

interface TerminalWindowProps {
  snapshot: TerminalSnapshot;
  bootGeneration: number;
  virtualizer: Virtualizer;
  controller: TerminalGridController;
  mode: TerminalMode;
  isReady: boolean;
  readCell: (cell: { row: number; col: number }) => string;
  onModeChange: (mode: TerminalMode) => void;
  onSelectionChange: (selection: TerminalSelectionSnapshot) => void;
  onCopyText: (payload: TerminalCopyPayload) => void;
  onPasteRows: (rows: string[][], rawText: string) => void;
  onShellInput: (data: string) => void;
  onRunCommand: (command: string) => void;
  onTriggerCopy: () => void;
  onTriggerPaste: () => void;
}

export function TerminalWindow({
  snapshot,
  bootGeneration,
  virtualizer,
  controller,
  mode,
  isReady,
  readCell,
  onModeChange,
  onSelectionChange,
  onCopyText,
  onPasteRows,
  onShellInput,
  onRunCommand,
  onTriggerCopy,
  onTriggerPaste,
}: TerminalWindowProps) {
  const [commandText, setCommandText] = React.useState("");
  const [scrolledUpAtGeneration, setScrolledUpAtGeneration] = React.useState<
    number | null
  >(null);
  const scrollerRef = React.useRef<HTMLDivElement | null>(null);
  const stickBottomRef = React.useRef(true);
  const lastBootGenerationRef = React.useRef(bootGeneration);
  const isAutoScrollingRef = React.useRef(false);
  const autoScrollRafRef = React.useRef<number | null>(null);

  const isScrolledUp = scrolledUpAtGeneration === bootGeneration;

  const virtualItems = React.useSyncExternalStore(
    virtualizer.subscribe,
    virtualizer.items,
    () => EMPTY_VIRTUAL_ITEMS,
  );

  const releaseAutoScrollNextFrame = React.useCallback(() => {
    if (autoScrollRafRef.current !== null) {
      cancelAnimationFrame(autoScrollRafRef.current);
    }
    autoScrollRafRef.current = requestAnimationFrame(() => {
      autoScrollRafRef.current = null;
      isAutoScrollingRef.current = false;
    });
  }, []);

  React.useEffect(() => {
    return () => {
      if (autoScrollRafRef.current !== null) {
        cancelAnimationFrame(autoScrollRafRef.current);
        autoScrollRafRef.current = null;
      }
    };
  }, []);

  React.useLayoutEffect(() => {
    if (lastBootGenerationRef.current !== bootGeneration) {
      lastBootGenerationRef.current = bootGeneration;
      stickBottomRef.current = true;
    }
    virtualizer.refresh();
    if (stickBottomRef.current && snapshot.rowCount > 0) {
      isAutoScrollingRef.current = true;
      virtualizer.scrollToIndex(
        Math.min(snapshot.rowCount - 1, Math.max(0, snapshot.cursorRow)),
        { align: "end" },
      );
      const el = scrollerRef.current;
      if (el) el.scrollTop = el.scrollHeight;
      releaseAutoScrollNextFrame();
    }
  }, [
    bootGeneration,
    snapshot.rowCount,
    snapshot.cursorRow,
    virtualizer,
    releaseAutoScrollNextFrame,
  ]);

  const handleScroll = (event: React.UIEvent<HTMLDivElement>) => {
    if (isAutoScrollingRef.current) return;
    const el = event.currentTarget;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const isNearBottom = distanceFromBottom <= 36;
    stickBottomRef.current = isNearBottom;
    setScrolledUpAtGeneration(
      !isNearBottom && snapshot.rowCount > 24 ? bootGeneration : null,
    );
  };

  const jumpToBottom = () => {
    stickBottomRef.current = true;
    setScrolledUpAtGeneration(null);
    isAutoScrollingRef.current = true;
    if (snapshot.rowCount > 0) {
      virtualizer.scrollToIndex(snapshot.rowCount - 1, { align: "end" });
    }
    const el = scrollerRef.current;
    if (el) el.scrollTop = el.scrollHeight;
    releaseAutoScrollNextFrame();
  };

  const toggleMode = () => {
    const nextMode: TerminalMode = mode === "shell" ? "select" : "shell";
    onModeChange(nextMode);
    if (nextMode === "shell") {
      const target = controller.getSelection().active ?? {
        row: Math.max(0, snapshot.rowCount - 1),
        col: 0,
      };
      controller.focusCell(target);
    }
  };

  const handleSubmitCommand = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = commandText.trim();
    if (!trimmed) return;
    stickBottomRef.current = true;
    setScrolledUpAtGeneration(null);
    onRunCommand(trimmed);
    setCommandText("");
  };

  const fallbackRows: VirtualItem[] =
    virtualItems.length > 0
      ? virtualItems
      : snapshot.rows.slice(-24).map((row) => ({
          index: row.index,
          key: terminalRowKey(row.index),
          start: row.index * TERMINAL_ROW_HEIGHT,
          size: TERMINAL_ROW_HEIGHT,
        }));

  const totalHeight = Math.max(
    virtualizer.size(),
    snapshot.rowCount * TERMINAL_ROW_HEIGHT,
  );

  const getRow = (index: number): TerminalRowData | undefined =>
    snapshot.rows[index];

  return (
    <Dialog open modal={false} dismissible={false}>
      <DialogContent
        inline
        initialFocus="none"
        finalFocus="none"
        onKeyDown={(event) => {
          if (mode === "shell" && event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            onModeChange("select");
          }
        }}
        className="flex h-full w-full flex-col overflow-hidden rounded-card border border-primary/35 bg-[#120f0c]/95 shadow-[0_24px_60px_#00000099]"
      >
        <DesktopCanvasTitlebar
          id="titlebar-terminal"
          window="terminal"
          aria-label="Move tty0 Linux Kernel Grid window"
          className="flex shrink-0 cursor-grab items-center justify-between gap-2 border-b border-border bg-[#1c1713] px-3 py-2 active:cursor-grabbing"
        >
          <div className="flex min-w-0 items-center gap-2">
            <span
              aria-hidden="true"
              className={`size-2 shrink-0 rounded-full ${isReady ? "bg-emerald-400" : "animate-pulse bg-amber-400"}`}
            />
            <DialogTitle className="truncate font-mono text-xs leading-4 font-semibold text-foreground">
              tty0 · Linux Kernel Grid
            </DialogTitle>
            <span className="hidden rounded-control border border-border bg-background/60 px-1.5 py-0.5 font-mono text-[11px] leading-none text-muted-foreground tabular-nums sm:inline-block">
              {fallbackRows.length}/{snapshot.rowCount} rows
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <span
              data-mode={mode}
              className="hidden rounded-control border border-primary/35 bg-primary/15 px-2 py-0.5 font-mono text-[11px] leading-4 font-medium text-primary data-[mode=shell]:border-emerald-400/40 data-[mode=shell]:bg-emerald-500/15 data-[mode=shell]:text-emerald-300 sm:inline-block"
            >
              {mode === "shell" ? "Shell Input" : "Grid Select"}
            </span>
            <Button
              type="button"
              onClick={toggleMode}
              className="rounded-control border border-border bg-white/6 px-2 py-0.5 font-ui text-[11px] leading-4 font-medium text-foreground hover:bg-white/12"
            >
              {mode === "shell"
                ? "Switch to Grid Select"
                : "Switch to Shell Input"}
            </Button>
          </div>
        </DesktopCanvasTitlebar>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-1.5 border-b border-divider bg-[#17130f] px-2.5 py-1.5">
          <div className="flex flex-wrap items-center gap-1">
            {QUICK_COMMANDS.map((item) => (
              <Button
                key={item.label}
                type="button"
                onClick={() => {
                  stickBottomRef.current = true;
                  setScrolledUpAtGeneration(null);
                  onRunCommand(item.command);
                }}
                className="rounded-control border border-border bg-background/70 px-2 py-0.5 font-mono text-[11px] leading-4 text-secondary-foreground hover:border-primary/50 hover:text-foreground"
              >
                {item.label}
              </Button>
            ))}
          </div>
          <div className="flex items-center gap-1">
            <Button
              type="button"
              onClick={onTriggerCopy}
              className="rounded-control border border-primary/35 bg-primary/12 px-2 py-0.5 font-ui text-[11px] leading-4 font-medium text-primary hover:bg-primary/22"
            >
              Copy block
            </Button>
            <Button
              type="button"
              onClick={onTriggerPaste}
              className="rounded-control border border-border bg-white/6 px-2 py-0.5 font-ui text-[11px] leading-4 font-medium text-secondary-foreground hover:bg-white/12 hover:text-foreground"
            >
              Paste clipboard
            </Button>
          </div>
        </div>

        <div className="relative flex min-h-0 flex-1 flex-col bg-[#0b0908]">
          <TerminalGridRoot
            ref={scrollerRef}
            aria-label="Linux terminal screen grid"
            data-scroll-pane=""
            rows={snapshot.rowCount}
            columns={TERMINAL_COLS}
            mode={mode}
            virtualizer={virtualizer}
            readCell={readCell}
            controller={controller}
            onModeChange={onModeChange}
            onSelectionChange={onSelectionChange}
            onCopyText={onCopyText}
            onPasteRows={onPasteRows}
            onShellInput={onShellInput}
            onScroll={handleScroll}
            className="min-h-0 flex-1 overflow-auto p-1.5 focus-within:ring-1 focus-within:ring-primary/40"
          >
            <div
              className="relative min-w-[680px]"
              style={{ height: `${totalHeight}px` }}
            >
              {fallbackRows.map((item) => {
                const rowData = getRow(item.index);
                if (!rowData) return null;
                return (
                  <TerminalScreenRow
                    key={item.key}
                    rowIndex={item.index}
                    start={item.start}
                    chars={rowData.chars}
                    tones={rowData.tones}
                    cursorCol={
                      item.index === snapshot.cursorRow
                        ? snapshot.cursorCol
                        : -1
                    }
                    isShellMode={mode === "shell"}
                  />
                );
              })}
            </div>
          </TerminalGridRoot>

          {isScrolledUp ? (
            <Button
              type="button"
              onClick={jumpToBottom}
              className="absolute right-3 bottom-2 rounded-control border border-primary/50 bg-[#1c1713]/95 px-2.5 py-1 font-ui text-[11px] leading-4 font-medium text-primary shadow-md hover:bg-primary/20"
            >
              Jump to bottom
            </Button>
          ) : null}
        </div>

        <form
          onSubmit={handleSubmitCommand}
          className="flex shrink-0 items-center gap-2 border-t border-border bg-[#17130f] px-2.5 py-1.5"
        >
          <span
            aria-hidden="true"
            className="font-mono text-xs leading-4 font-semibold text-emerald-400"
          >
            ~%
          </span>
          <Field className="min-w-0 flex-1">
            <FieldLabel className="sr-only">Shell command</FieldLabel>
            <Input
              value={commandText}
              onValueChange={(value) => setCommandText(value)}
              placeholder="Run Linux command (uname -a, ls /, dmesg)…"
              className="h-7 w-full rounded-control border border-input bg-background/80 px-2 font-mono text-xs leading-4 text-foreground placeholder:text-faint-foreground"
            />
          </Field>
          <Button
            type="submit"
            className="h-7 shrink-0 rounded-control bg-primary px-3 font-ui text-xs leading-4 font-semibold text-primary-foreground hover:bg-primary/90"
          >
            Execute
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
