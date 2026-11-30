"use client";

import {
  announce,
  createVirtualizer,
  type GridCell,
  prepareAnnouncements,
  type Viewport,
} from "@ui-sdk/core";
import { Button } from "@ui-sdk/react/button";
import Link from "next/link";
import * as React from "react";

import { useLinuxVm } from "@/hooks/linux-grid/use-linux-vm";
import { registerLinuxGridWebMcp } from "@/lib/linux-grid/agent";
import { TERMINAL_COLS } from "@/lib/linux-grid/terminal-buffer";
import { MISSING_ENGINE_BANNER } from "@/lib/linux-grid/v86-client";
import {
  createMobileLayout,
  DEFAULT_VIEWPORT,
  TILE_LAYOUT,
  type WindowId,
} from "@/lib/linux-grid/window-layout";

import { createDesktopCanvasController } from "./desktop-canvas";
import {
  DesktopCanvasHandle,
  DesktopCanvasRoot,
  DesktopCanvasWindow,
  DesktopCanvasWorld,
} from "./desktop-canvas-parts";
import { DmesgWindow } from "./dmesg-window";
import { InspectorWindow } from "./inspector-window";
import {
  createTerminalGridController,
  parseShellPaste,
  type TerminalCopyPayload,
  type TerminalMode,
  terminalRowKey,
  type TerminalSelectionSnapshot,
} from "./terminal-grid";
import { TERMINAL_ROW_HEIGHT, TerminalWindow } from "./terminal-window";

const KEY_HINTS = [
  { key: "Arrows", caps: ["↑", "↓", "←", "→"], hint: "Grid cells" },
  { key: "Shift + Drag", caps: ["Shift", "Drag"], hint: "Select block" },
  { key: "Copy", caps: ["Ctrl", "C"], hint: "cellsToText" },
  { key: "Shell mode", caps: ["i", "Enter"], hint: "Shell input" },
  { key: "Escape", caps: ["Esc"], hint: "Exit shell" },
  { key: "Move window", caps: ["Alt", "←→"], hint: "Move dialog" },
] as const;

const EMPTY_SELECTION: TerminalSelectionSnapshot = {
  active: null,
  bounds: null,
  tsv: "",
  text: "",
};

const HANDLE_LABELS: Record<WindowId, { e: string; s: string; se: string }> = {
  terminal: {
    e: "Resize tty0 window right edge",
    s: "Resize tty0 window bottom edge",
    se: "Resize tty0 window bottom-right corner",
  },
  dmesg: {
    e: "Resize dmesg window right edge",
    s: "Resize dmesg window bottom edge",
    se: "Resize dmesg window bottom-right corner",
  },
  inspector: {
    e: "Resize inspector window right edge",
    s: "Resize inspector window bottom edge",
    se: "Resize inspector window bottom-right corner",
  },
};

function WindowResizeHandles({ windowId }: { windowId: WindowId }) {
  const labels = HANDLE_LABELS[windowId];
  return (
    <>
      <DesktopCanvasHandle
        id={`${windowId}-e`}
        window={windowId}
        handle="e"
        type="button"
        aria-label={labels.e}
        className="absolute top-9 -right-1 bottom-4 w-2 rounded-full bg-transparent hover:bg-primary/40 focus-visible:bg-primary/60"
      />
      <DesktopCanvasHandle
        id={`${windowId}-s`}
        window={windowId}
        handle="s"
        type="button"
        aria-label={labels.s}
        className="absolute right-4 -bottom-1 left-4 h-2 rounded-full bg-transparent hover:bg-primary/40 focus-visible:bg-primary/60"
      />
      <DesktopCanvasHandle
        id={`${windowId}-se`}
        window={windowId}
        handle="se"
        type="button"
        aria-label={labels.se}
        className="absolute right-0.5 bottom-0.5 grid size-4 place-items-center rounded-xs text-muted-foreground/75 hover:bg-primary/20 hover:text-primary"
      >
        <svg aria-hidden="true" viewBox="0 0 12 12" className="size-2.5">
          <path
            d="M3 11L11 3M7 11L11 7"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
      </DesktopCanvasHandle>
    </>
  );
}

function createActiveRowTracker(getRowCount: () => number) {
  let activeRow: number | null = null;
  return {
    set: (row: number | null) => {
      activeRow = row;
    },
    keep: () => {
      const lastRow = Math.max(0, getRowCount() - 1);
      if (activeRow === null) return [lastRow];
      return [Math.min(activeRow, lastRow)];
    },
  };
}

export function LinuxGrid() {
  const vm = useLinuxVm();
  const {
    getRowCount,
    readCell: readVmCell,
    runCommand: runVmCommand,
    sendInput: sendVmInput,
    reboot: rebootVm,
  } = vm;
  const [mode, setMode] = React.useState<TerminalMode>("select");
  const [selection, setSelection] =
    React.useState<TerminalSelectionSnapshot>(EMPTY_SELECTION);
  const [lastCopiedText, setLastCopiedText] = React.useState("");
  const [pasteDraft, setPasteDraft] = React.useState("uname -a\nls /");
  const [viewport, setViewport] = React.useState<Viewport>(DEFAULT_VIEWPORT);

  const [canvasController] = React.useState(createDesktopCanvasController);
  const [terminalController] = React.useState(createTerminalGridController);
  const canvasFrameRef = React.useRef<HTMLDivElement | null>(null);
  const [activeRowTracker] = React.useState(() =>
    createActiveRowTracker(getRowCount),
  );
  const announcedReadyRef = React.useRef(false);
  const layoutModeRef = React.useRef<"desktop" | "mobile" | null>(null);

  const [virtualizer] = React.useState(() =>
    createVirtualizer({
      count: getRowCount,
      estimate: () => TERMINAL_ROW_HEIGHT,
      key: (index) => terminalRowKey(index),
      overscan: 4,
      keep: activeRowTracker.keep,
    }),
  );

  React.useEffect(() => {
    prepareAnnouncements(document);
    const unregister = registerLinuxGridWebMcp();
    return () => {
      unregister();
    };
  }, []);

  React.useEffect(() => {
    if (vm.bootPhase === "ready" && !announcedReadyRef.current) {
      announcedReadyRef.current = true;
      announce(
        vm.runtimeKind === "v86"
          ? "x86 Buildroot Linux booted and ready."
          : "Demo Kernel Shell ready.",
      );
    }
  }, [vm.bootPhase, vm.runtimeKind]);

  React.useEffect(() => {
    const frame = canvasFrameRef.current;
    if (!frame || typeof ResizeObserver === "undefined") return;
    const syncLayout = (width: number) => {
      if (width <= 0) return;
      const nextKind = width < 768 ? "mobile" : "desktop";
      if (layoutModeRef.current === nextKind) return;
      layoutModeRef.current = nextKind;
      if (nextKind === "mobile") {
        canvasController.applyLayout(
          createMobileLayout(width),
          DEFAULT_VIEWPORT,
        );
      } else {
        canvasController.applyLayout(TILE_LAYOUT, DEFAULT_VIEWPORT);
      }
    };
    syncLayout(frame.clientWidth);
    const observer = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width ?? frame.clientWidth;
      syncLayout(width);
    });
    observer.observe(frame);
    return () => observer.disconnect();
  }, [canvasController]);

  const readCellAt = React.useCallback(
    (cell: GridCell) => readVmCell(cell.row, cell.col),
    [readVmCell],
  );

  const handleModeChange = React.useCallback((next: TerminalMode) => {
    setMode(next);
    announce(
      next === "shell"
        ? "Shell Input mode. Type commands for Linux; press Escape to return to Grid Select."
        : "Grid Select mode. Arrow keys navigate cells; Shift and arrows select a block.",
    );
  }, []);

  const handleSelectionChange = React.useCallback(
    (next: TerminalSelectionSnapshot) => {
      activeRowTracker.set(next.active?.row ?? null);
      virtualizer.refresh();
      setSelection(next);
    },
    [activeRowTracker, virtualizer],
  );

  const handleCopyText = React.useCallback((payload: TerminalCopyPayload) => {
    setLastCopiedText(payload.text);
    const rows = payload.bounds.bottom - payload.bounds.top + 1;
    const cols = payload.bounds.right - payload.bounds.left + 1;
    announce(`Copied ${rows} by ${cols} cell block with cellsToText.`);
  }, []);

  const executePasteText = React.useCallback(
    (rawText: string) => {
      const { lines } = parseShellPaste(rawText);
      if (lines.length === 0) return;
      for (const line of lines) {
        runVmCommand(line);
      }
      announce(
        `Sent ${lines.length} ${lines.length === 1 ? "line" : "lines"} to Linux shell via textToCells.`,
      );
    },
    [runVmCommand],
  );

  const handlePasteRows = React.useCallback(
    (_rows: string[][], rawText: string) => {
      setPasteDraft(rawText);
      executePasteText(rawText);
    },
    [executePasteText],
  );

  const triggerCopySelection = () => {
    const payload = terminalController.copySelection();
    if (!payload) {
      announce("No cells selected to copy.");
      return;
    }
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(payload.text).catch(() => {});
    }
  };

  const triggerPasteClipboard = async () => {
    if (typeof navigator !== "undefined" && navigator.clipboard?.readText) {
      try {
        const text = await navigator.clipboard.readText();
        if (text.trim()) {
          setPasteDraft(text);
          executePasteText(text);
          return;
        }
      } catch {
        // Fall through to the current paste draft when clipboard permission is unavailable.
      }
    }
    executePasteText(pasteDraft);
  };

  const copyDmesg = () => {
    const text = vm.snapshot.dmesg.map((entry) => entry.text).join("\n");
    if (!text) return;
    setLastCopiedText(text);
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(text).catch(() => {});
    }
    announce(`Copied ${vm.snapshot.dmesg.length} kernel log lines.`);
  };

  const handleTile = () => {
    const width = canvasFrameRef.current?.clientWidth ?? 1280;
    if (width > 0 && width < 768) {
      canvasController.applyLayout(createMobileLayout(width), DEFAULT_VIEWPORT);
    } else {
      canvasController.tileWindows();
    }
    announce("Tiled all three dialog windows.");
  };

  const handleCascade = () => {
    canvasController.cascadeWindows();
    announce("Cascaded dialog windows.");
  };

  const handleResetCanvas = () => {
    canvasController.resetView();
    announce("Canvas viewport reset to 100 percent.");
  };

  const handleReboot = () => {
    announcedReadyRef.current = false;
    activeRowTracker.set(null);
    terminalController.reset();
    setSelection(EMPTY_SELECTION);
    rebootVm();
    announce("Rebooting Linux kernel.");
  };

  const totalCells = vm.snapshot.rowCount * TERMINAL_COLS;
  const zoomPercent = Math.round(viewport.zoom * 100);

  return (
    <main className="relative isolate flex min-h-dvh flex-col gap-3 overflow-x-clip px-3 pt-3.5 pb-4 sm:px-6 lg:h-dvh lg:min-h-[46rem]">
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href="/"
            aria-label="Back to gallery"
            className="silk-glass grid size-10 shrink-0 place-items-center rounded-control text-foreground hover:border-primary/60 hover:bg-foreground/10"
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4">
              <path
                d="M15 6l-6 6 6 6"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="square"
              />
            </svg>
          </Link>
          <div className="flex min-w-0 flex-col gap-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-xl leading-6 tracking-[-0.03em]">
                Linux Grid
              </h1>
              <span
                data-runtime={vm.runtimeKind}
                className="rounded-control border border-emerald-400/40 bg-emerald-500/15 px-2 py-0.5 font-mono text-[11px] leading-4 font-medium text-emerald-300 data-[runtime=demo]:border-amber-400/40 data-[runtime=demo]:bg-amber-400/15 data-[runtime=demo]:text-amber-200"
              >
                {vm.runtimeKind === "v86"
                  ? "v86 x86 Linux"
                  : vm.runtimeKind === "demo"
                    ? "Demo Shell"
                    : "Booting…"}
              </span>
            </div>
            <p className="font-ui text-xs leading-4 text-muted-foreground">
              Real x86 Linux rendered in a virtualized ARIA grid inside movable
              UI SDK dialogs
            </p>
          </div>
        </div>

        <div className="flex max-w-full min-w-0 flex-wrap items-center gap-2">
          <dl className="silk-glass flex min-h-9 flex-wrap items-center rounded-control px-1 py-1 sm:flex-nowrap">
            <div className="flex shrink-0 items-baseline gap-1.5 px-2.5">
              <dt className="font-ui text-[11px] leading-4 text-muted-foreground">
                Cells
              </dt>
              <dd className="font-mono text-sm leading-5 font-semibold text-primary tabular-nums">
                {totalCells.toLocaleString("en-US")}
              </dd>
            </div>
            <div className="flex shrink-0 items-baseline gap-1.5 border-l border-border px-2.5">
              <dt className="font-ui text-[11px] leading-4 text-muted-foreground">
                Boot
              </dt>
              <dd className="font-mono text-sm leading-5 font-semibold text-foreground tabular-nums">
                {vm.bootMs ? `${(vm.bootMs / 1000).toFixed(1)}s` : "…"}
              </dd>
            </div>
            <div className="flex shrink-0 items-baseline gap-1.5 border-l border-border px-2.5">
              <dt className="font-ui text-[11px] leading-4 text-muted-foreground">
                Zoom
              </dt>
              <dd className="font-mono text-sm leading-5 font-semibold text-foreground tabular-nums">
                {zoomPercent}%
              </dd>
            </div>
          </dl>

          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              type="button"
              onClick={() => canvasController.zoomOut()}
              className="silk-glass h-9 rounded-control px-2.5 font-ui text-xs leading-4 font-medium text-foreground hover:bg-foreground/10"
            >
              Zoom out
            </Button>
            <Button
              type="button"
              onClick={() => canvasController.zoomIn()}
              className="silk-glass h-9 rounded-control px-2.5 font-ui text-xs leading-4 font-medium text-foreground hover:bg-foreground/10"
            >
              Zoom in
            </Button>
            <Button
              type="button"
              onClick={() => canvasController.fitWindows()}
              className="silk-glass h-9 rounded-control px-2.5 font-ui text-xs leading-4 font-medium text-foreground hover:bg-foreground/10"
            >
              Fit canvas
            </Button>
            <Button
              type="button"
              data-agent-confirm="Reboots the running x86 Linux VM and clears the terminal buffer."
              onClick={handleReboot}
              className="h-9 rounded-control border border-accent/50 bg-accent/15 px-3 font-ui text-xs leading-4 font-semibold text-accent hover:bg-accent/25"
            >
              Reboot Linux
            </Button>
          </div>
        </div>
      </header>

      {vm.isMissingEngine ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-amber-400/35 bg-amber-400/10 px-3 py-2 font-ui text-xs leading-4 text-amber-200"
        >
          <span>{MISSING_ENGINE_BANNER}</span>
        </div>
      ) : null}

      {vm.errorMessage ? (
        <div
          role="alert"
          className="rounded-control border border-destructive/50 bg-destructive/15 px-3 py-2 font-ui text-xs leading-4 text-foreground"
        >
          {vm.errorMessage}
        </div>
      ) : null}

      <DesktopCanvasRoot
        ref={canvasFrameRef}
        aria-label="Linux Grid workspace canvas"
        controller={canvasController}
        onViewportChange={setViewport}
        className="silk-stage min-h-[1140px] w-full flex-1 rounded-stage bg-[radial-gradient(#ede4d314_1px,transparent_1px)] bg-[length:20px_20px] md:min-h-[600px]"
      >
        <div
          aria-hidden="true"
          data-canvas-background=""
          className="absolute inset-0"
        />
        <DesktopCanvasWorld>
          <DesktopCanvasWindow
            value="terminal"
            className="select-none data-dragging:opacity-95"
          >
            <TerminalWindow
              snapshot={vm.snapshot}
              bootGeneration={vm.bootGeneration}
              virtualizer={virtualizer}
              controller={terminalController}
              mode={mode}
              isReady={vm.bootPhase === "ready"}
              readCell={readCellAt}
              onModeChange={handleModeChange}
              onSelectionChange={handleSelectionChange}
              onCopyText={handleCopyText}
              onPasteRows={handlePasteRows}
              onShellInput={sendVmInput}
              onRunCommand={runVmCommand}
              onTriggerCopy={triggerCopySelection}
              onTriggerPaste={() => void triggerPasteClipboard()}
            />
            <WindowResizeHandles windowId="terminal" />
          </DesktopCanvasWindow>

          <DesktopCanvasWindow
            value="dmesg"
            className="select-none data-dragging:opacity-95"
          >
            <DmesgWindow
              lines={vm.snapshot.dmesg}
              bootGeneration={vm.bootGeneration}
              onCopyAll={copyDmesg}
            />
            <WindowResizeHandles windowId="dmesg" />
          </DesktopCanvasWindow>

          <DesktopCanvasWindow
            value="inspector"
            className="select-none data-dragging:opacity-95"
          >
            <InspectorWindow
              runtimeKind={vm.runtimeKind}
              rowCount={vm.snapshot.rowCount}
              virtualizer={virtualizer}
              vgaWrites={vm.vgaWrites}
              vgaSize={vm.vgaSize}
              selection={selection}
              lastCopiedText={lastCopiedText}
              pasteDraft={pasteDraft}
              viewport={viewport}
              onPasteDraftChange={setPasteDraft}
              onCopySelection={triggerCopySelection}
              onSendPasteToLinux={executePasteText}
              onTile={handleTile}
              onCascade={handleCascade}
              onResetCanvas={handleResetCanvas}
              onPan={(dx, dy) => canvasController.panBy(dx, dy)}
            />
            <WindowResizeHandles windowId="inspector" />
          </DesktopCanvasWindow>
        </DesktopCanvasWorld>
      </DesktopCanvasRoot>

      <footer className="flex flex-wrap items-center justify-between gap-2">
        <ul
          aria-label="Key hints"
          className="silk-glass flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-sheet px-3 py-2"
        >
          {KEY_HINTS.map(({ key, caps, hint }) => (
            <li key={key} className="flex items-center gap-1.5">
              <kbd className="flex gap-1">
                {caps.map((cap) => (
                  <span
                    key={cap}
                    aria-hidden="true"
                    className="silk-keycap h-6 min-w-6 px-1.5 text-[11px]"
                  >
                    {cap}
                  </span>
                ))}
                <span className="sr-only">{key}</span>
              </kbd>
              <span className="font-ui text-xs leading-4 whitespace-nowrap text-secondary-foreground">
                {hint}
              </span>
            </li>
          ))}
        </ul>
        <p className="font-mono text-[11px] leading-4 text-muted-foreground">
          v86 BSD-2 · SeaBIOS LGPL-3 · Buildroot Linux GPL-2
        </p>
      </footer>
    </main>
  );
}
