"use client";

import { Button } from "@ui-sdk/react/button";
import { Dialog, DialogContent, DialogTitle } from "@ui-sdk/react/dialog";
import * as React from "react";

import type { DmesgEntry } from "@/lib/linux-grid/terminal-buffer";

import { DesktopCanvasTitlebar } from "./desktop-canvas-parts";

const DMESG_TONE: Record<DmesgEntry["kind"], string> = {
  boot: "text-amber-300",
  kernel: "text-secondary-foreground",
  shell: "text-emerald-400",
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
  const scrollerRef = React.useRef<HTMLDivElement | null>(null);
  const stickBottomRef = React.useRef(true);
  const lastBootGenerationRef = React.useRef(bootGeneration);
  const isAutoScrollingRef = React.useRef(false);
  const autoScrollRafRef = React.useRef<number | null>(null);
  const lastLineId = lines.at(-1)?.id ?? 0;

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
    const el = scrollerRef.current;
    if (el && stickBottomRef.current && lastLineId > 0) {
      isAutoScrollingRef.current = true;
      el.scrollTop = el.scrollHeight;
      if (autoScrollRafRef.current !== null) {
        cancelAnimationFrame(autoScrollRafRef.current);
      }
      autoScrollRafRef.current = requestAnimationFrame(() => {
        autoScrollRafRef.current = null;
        isAutoScrollingRef.current = false;
      });
    }
  }, [bootGeneration, lastLineId]);

  const handleScroll = (event: React.UIEvent<HTMLDivElement>) => {
    if (isAutoScrollingRef.current) return;
    const el = event.currentTarget;
    stickBottomRef.current =
      el.scrollHeight - el.scrollTop - el.clientHeight <= 24;
  };

  return (
    <Dialog open modal={false} dismissible={false}>
      <DialogContent
        inline
        initialFocus="none"
        finalFocus="none"
        className="flex h-full w-full flex-col overflow-hidden rounded-card border border-border bg-[#120f0c]/95 shadow-[0_20px_50px_#00000088]"
      >
        <DesktopCanvasTitlebar
          id="titlebar-dmesg"
          window="dmesg"
          aria-label="Move ttyS0 Kernel Boot and dmesg window"
          className="flex shrink-0 cursor-grab items-center justify-between gap-2 border-b border-border bg-[#1c1713] px-3 py-2 active:cursor-grabbing"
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
            className="shrink-0 rounded-control border border-border bg-white/6 px-2 py-0.5 font-ui text-[11px] leading-4 font-medium text-secondary-foreground hover:bg-white/12 hover:text-foreground"
          >
            Copy dmesg
          </Button>
        </DesktopCanvasTitlebar>

        <div
          ref={scrollerRef}
          data-scroll-pane=""
          onScroll={handleScroll}
          className="min-h-0 flex-1 overflow-auto bg-[#0b0908] px-2.5 py-2 font-mono text-[11px] leading-[17px]"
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
