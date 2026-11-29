"use client";

import { Button } from "@ui-sdk/react/button";
import {
  createWaterfallController,
  visibleWaterfallRows,
  Waterfall,
  WaterfallAxis,
  WaterfallBar,
  WaterfallCell,
  WaterfallColumnHeader,
  type WaterfallData,
  WaterfallHeaderRow,
  WaterfallIndicator,
  WaterfallMark,
  WaterfallRow,
  WaterfallRowHeader,
} from "@ui-sdk/react/waterfall";
import * as React from "react";

import { buildArrangement, type TrackPattern } from "@/lib/chiptune-daw/engine";

function findLabel(items: WaterfallData, value: string): string | undefined {
  for (const item of items) {
    if (item.value === value) return item.label;
    const nested = item.children ? findLabel(item.children, value) : undefined;
    if (nested) return nested;
  }
  return undefined;
}

interface ArrangementProps {
  pattern: TrackPattern;
  bpm: number;
  loopBounds: [number, number];
  playheadMs: number;
}

export function Arrangement({
  pattern,
  bpm,
  loopBounds,
  playheadMs,
}: ArrangementProps) {
  const headingId = React.useId();
  const [controller] = React.useState(createWaterfallController);
  const [expanded, setExpanded] = React.useState<string[]>([
    "bus-drums",
    "bus-synth",
  ]);
  const [selected, setSelected] = React.useState<string | null>("bus-drums");

  const arrangement = buildArrangement(pattern, bpm, loopBounds);
  const visibleRows = visibleWaterfallRows(arrangement.items, expanded);
  const selectedLabel = selected
    ? findLabel(arrangement.items, selected)
    : undefined;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2
            id={headingId}
            className="font-ui text-sm font-semibold text-foreground"
          >
            Arrangement timeline
          </h2>
          <p className="font-mono text-[11px] text-muted-foreground">
            {selectedLabel
              ? `Selected clip: ${selectedLabel}`
              : "Arrow through tracks & press Right to expand"}
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <Button
            onClick={() => controller.expandAll()}
            className="rounded-control border border-border bg-white/5 px-2.5 py-1 font-ui text-xs font-medium text-foreground hover:bg-white/10"
          >
            Expand tracks
          </Button>
          <Button
            onClick={() => controller.collapseAll()}
            className="rounded-control border border-border bg-white/5 px-2.5 py-1 font-ui text-xs font-medium text-foreground hover:bg-white/10"
          >
            Collapse tracks
          </Button>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto pr-1">
        <Waterfall
          aria-labelledby={headingId}
          items={arrangement.items}
          range={[0, arrangement.totalDuration]}
          controller={controller}
          expanded={expanded}
          onExpandedChange={setExpanded}
          value={selected}
          onValueChange={setSelected}
          format={{
            style: "unit",
            unit: "millisecond",
            unitDisplay: "narrow",
          }}
          className="grid w-full grid-cols-[minmax(140px,1.2fr)_64px_minmax(180px,2fr)] text-xs"
        >
          <WaterfallHeaderRow className="contents">
            <WaterfallColumnHeader className="border-b border-border px-2 py-1.5 text-left font-mono text-[11px] text-muted-foreground uppercase">
              Track / Clip
            </WaterfallColumnHeader>
            <WaterfallColumnHeader className="border-b border-border px-2 py-1.5 text-right font-mono text-[11px] text-muted-foreground uppercase">
              Hits
            </WaterfallColumnHeader>
            <WaterfallColumnHeader
              aria-label="Bar timeline"
              className="relative border-b border-border px-2 py-1.5"
            >
              <WaterfallAxis
                maxTicks={4}
                className="relative block h-4 w-full font-mono text-[10px] text-muted-foreground [&>[data-slot=waterfall-tick]]:absolute [&>[data-slot=waterfall-tick]]:[inset-inline-start:var(--waterfall-tick)] [&>[data-slot=waterfall-tick]]:top-0 [&>[data-slot=waterfall-tick]]:-translate-x-1/2"
              />
              <WaterfallMark
                time={playheadMs}
                className="pointer-events-none absolute [inset-inline-start:var(--waterfall-mark)] top-0 bottom-0 z-10 w-0.5 bg-primary"
              >
                <span className="sr-only">Playhead</span>
              </WaterfallMark>
            </WaterfallColumnHeader>
          </WaterfallHeaderRow>

          {visibleRows.map(({ item }) => {
            const info = arrangement.meta[item.value];
            return (
              <WaterfallRow
                key={item.value}
                value={item.value}
                className="group col-span-3 grid grid-cols-subgrid"
              >
                <WaterfallRowHeader className="flex items-center gap-1.5 border-b border-divider py-1.5 [padding-inline-start:calc((var(--waterfall-level)-1)*14px+8px)] pr-2 font-ui text-xs text-foreground group-data-selected:bg-primary/15">
                  {item.children ? (
                    <WaterfallIndicator className="inline-flex size-4 shrink-0 items-center justify-center text-muted-foreground transition-transform data-expanded:rotate-90">
                      <span aria-hidden="true">▸</span>
                    </WaterfallIndicator>
                  ) : (
                    <span
                      aria-hidden="true"
                      className="inline-block size-2 shrink-0 rounded-full"
                      style={{ backgroundColor: info?.color ?? "#ff5fa2" }}
                    />
                  )}
                  <span className="truncate">{item.label}</span>
                </WaterfallRowHeader>
                <WaterfallCell className="flex items-center justify-end border-b border-divider px-2 py-1.5 font-mono text-[11px] text-muted-foreground tabular-nums group-data-selected:bg-primary/15">
                  {info?.hits ?? 1}
                </WaterfallCell>
                <WaterfallBar className="relative border-b border-divider py-1.5 group-data-selected:bg-primary/15">
                  <span
                    aria-hidden="true"
                    className="absolute inset-y-1.5 rounded-[4px] opacity-90"
                    style={{
                      insetInlineStart: "var(--waterfall-start)",
                      width: "max(6px, var(--waterfall-size))",
                      backgroundColor: info?.color ?? "#ff5fa2",
                    }}
                  />
                </WaterfallBar>
              </WaterfallRow>
            );
          })}
        </Waterfall>
      </div>
    </>
  );
}
