"use client";

import { Button } from "@ui-sdk/react/button";
import { Dialog, DialogContent, DialogTitle } from "@ui-sdk/react/dialog";

import type { DmesgEntry } from "@/lib/linux-grid/terminal-buffer";

import { useStickToBottom } from "@/hooks/linux-grid/use-stick-to-bottom";

import { DesktopCanvasTitlebar } from "./desktop-canvas-parts";

const DMESG_TONE: Record<DmesgEntry["kind"], string> = {
  boot: "text-ring",
  kernel: "text-secondary-foreground",
  shell: "text-primary",
  warn: "text-accent",
};

interface DmesgWindowProps {
  lines: DmesgEntry[];
  bootGeneration: number;
  onCopyAll: () => void;
}

export function DmesgWindow({
  lines,
  bootGeneration,
  onCopyAll,
}: DmesgWindowProps) {
  const scroller = useStickToBottom<HTMLDivElement>({
    resetKey: bootGeneration,
    contentKey: lines.at(-1)?.id ?? 0,
    threshold: 24,
  });

  return (
    <Dialog open modal={false} dismissible={false}>
      <DialogContent
        inline
        initialFocus="none"
        finalFocus="none"
        className="flex h-full w-full flex-col overflow-hidden rounded-card border border-border bg-background/95 shadow-[0_20px_50px_#00000088]"
      >
        <DesktopCanvasTitlebar
          id="titlebar-dmesg"
          window="dmesg"
          aria-label="Move ttyS0 Kernel Boot and dmesg window"
          className="flex shrink-0 cursor-grab items-center justify-between gap-2 border-b border-border bg-muted px-3 py-2 active:cursor-grabbing"
        >
          <div className="flex min-w-0 items-center gap-2">
            <DialogTitle className="truncate font-mono text-xs leading-4 font-semibold text-foreground">
              ttyS0 · Kernel Boot &amp; dmesg
            </DialogTitle>
            <span className="rounded-control border border-border bg-background/60 px-1.5 py-0.5 font-mono text-[11px] leading-none text-muted-foreground tabular-nums">
              {lines.length} lines
            </span>
          </div>
          <Button
            type="button"
            onClick={onCopyAll}
            className="shrink-0 rounded-control border border-border bg-foreground/5 px-2 py-0.5 font-ui text-[11px] leading-4 font-medium text-secondary-foreground hover:bg-foreground/10 hover:text-foreground"
          >
            Copy dmesg
          </Button>
        </DesktopCanvasTitlebar>

        <div
          ref={scroller.ref}
          data-scroll-pane=""
          onScroll={scroller.handleScroll}
          className="min-h-0 flex-1 overflow-auto bg-background px-2.5 py-2 font-mono text-[11px] leading-[17px]"
        >
          {lines.length === 0 ? (
            <p className="text-muted-foreground">
              Waiting for serial0 kernel stream…
            </p>
          ) : (
            <ol className="flex flex-col gap-0.5">
              {lines.map((entry, idx) => (
                <li key={entry.id} className="flex gap-2">
                  <span
                    aria-hidden="true"
                    className="w-7 shrink-0 text-right text-faint-foreground/65 tabular-nums select-none"
                  >
                    {idx + 1}
                  </span>
                  <span
                    className={`min-w-0 break-all whitespace-pre-wrap ${DMESG_TONE[entry.kind]}`}
                  >
                    {entry.text}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
