"use client";

import type { ChangeDetails, SpansReason } from "@ui-sdk/core";

import { Button } from "@ui-sdk/react/button";
import { createParts } from "@ui-sdk/react/primitive";
import {
  visibleWaterfallRows,
  Waterfall,
  WaterfallAxis,
  WaterfallBar,
  WaterfallCell,
  WaterfallColumnHeader,
  type WaterfallController,
  WaterfallHeaderRow,
  WaterfallIndicator,
  WaterfallMark,
  WaterfallRow,
  WaterfallRowHeader,
} from "@ui-sdk/react/waterfall";
import * as React from "react";

import {
  formatSpanWindow,
  LOOP_DURATION_MS,
  MIN_SPAN_MS,
  type PuzzleLevel,
  SPAN_STEP_MS,
} from "@/lib/time-loop/levels";
import {
  type EditableSpanItem,
  flattenGhostEditableSpans,
  type GhostTrack,
  type OpenSpanMap,
  type RecordedSpan,
} from "@/lib/time-loop/spans";
import { buildTimelineWaterfall } from "@/lib/time-loop/timeline-waterfall";

import { timelineSpans } from "./timeline-spans";

const {
  Root: SpansRoot,
  Track: SpansTrack,
  Bar: SpansBar,
} = createParts(timelineSpans, {
  root: "div",
  track: "div",
  bar: "div",
});

interface ChronoWaterfallProps {
  level: PuzzleLevel;
  controller: WaterfallController;
  loopNumber: number;
  loopTimeMs: number;
  presentCompleted: RecordedSpan[];
  presentOpen: OpenSpanMap;
  ghosts: GhostTrack[];
  selectedRowId: string | null;
  onSelectRow: (id: string | null) => void;
  expanded: string[];
  onExpandedChange: (expanded: string[]) => void;
  onEditableSpansChange: (
    spans: EditableSpanItem[],
    details: ChangeDetails<SpansReason>,
  ) => void;
  onShiftSelected: (deltaMs: number) => void;
  onResizeSelected: (deltaEndMs: number) => void;
  onRemoveSelected: () => void;
}

const SPAN_BAR_SELECTOR = '[data-slot="timeline-spans-bar"]';

const BUTTON_CLASS =
  "rounded-control border border-border bg-foreground/5 px-2 py-1 font-mono text-[11px] text-foreground hover:bg-foreground/10 data-disabled:cursor-not-allowed data-disabled:opacity-40";

function toLoopPercent(ms: number) {
  return `${(ms / LOOP_DURATION_MS) * 100}%`;
}

function onSpanRowKeyDown(event: React.KeyboardEvent<HTMLElement>) {
  if (event.key !== "Enter" && event.key !== "F2") return;
  if (
    event.target instanceof HTMLElement &&
    event.target.closest(SPAN_BAR_SELECTOR)
  ) {
    return;
  }
  event.currentTarget.querySelector<HTMLElement>(SPAN_BAR_SELECTOR)?.focus();
}

function onSpanBarKeyDown(event: React.KeyboardEvent<HTMLElement>) {
  const bar = event.currentTarget;
  if (
    event.key !== "Escape" ||
    bar.hasAttribute("data-dragging") ||
    bar.hasAttribute("data-resizing")
  ) {
    return;
  }
  bar.closest<HTMLElement>('[data-slot="waterfall-bar"]')?.focus();
}

function formatAxisTick(ms: number): string {
  return ms % 1000 === 0 ? `${ms / 1000}s` : `${(ms / 1000).toFixed(1)}s`;
}

export function ChronoWaterfall({
  level,
  controller,
  loopNumber,
  loopTimeMs,
  presentCompleted,
  presentOpen,
  ghosts,
  selectedRowId,
  onSelectRow,
  expanded,
  onExpandedChange,
  onEditableSpansChange,
  onShiftSelected,
  onResizeSelected,
  onRemoveSelected,
}: ChronoWaterfallProps) {
  const headingId = React.useId();

  const editableSpans = React.useMemo(
    () => flattenGhostEditableSpans(ghosts, level),
    [ghosts, level],
  );
  const timeline = buildTimelineWaterfall(
    level,
    loopNumber,
    loopTimeMs,
    presentCompleted,
    presentOpen,
    ghosts,
  );
  const visibleRows = visibleWaterfallRows(timeline.items, expanded);

  const selectedGhostSpan = editableSpans.find(
    (span) => span.id === selectedRowId,
  );
  const securityWindow = level.securityWindow;

  return (
    <section
      aria-labelledby={headingId}
      className="silk-glass flex min-h-0 flex-col gap-2.5 rounded-card p-3.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h2
            id={headingId}
            className="font-ui text-sm font-semibold text-foreground"
          >
            Chrono timeline
          </h2>
          <p className="font-mono text-[11px] text-muted-foreground">
            {selectedGhostSpan
              ? `Editing ${selectedGhostSpan.controlLabel} (${formatSpanWindow(selectedGhostSpan.start, selectedGhostSpan.end)}) — drag the bar or its edges, or press [ ] and { }`
              : "Drag Ghost bars to shift replay time, drag edges to resize, or press Enter on a span to edit it"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            disabled={!selectedGhostSpan}
            focusableWhenDisabled
            onClick={() => onShiftSelected(-SPAN_STEP_MS)}
            className={BUTTON_CLASS}
          >
            Shift earlier
          </Button>
          <Button
            disabled={!selectedGhostSpan}
            focusableWhenDisabled
            onClick={() => onShiftSelected(SPAN_STEP_MS)}
            className={BUTTON_CLASS}
          >
            Shift later
          </Button>
          <Button
            disabled={!selectedGhostSpan}
            focusableWhenDisabled
            onClick={() => onResizeSelected(-SPAN_STEP_MS)}
            className={BUTTON_CLASS}
          >
            Shorten span
          </Button>
          <Button
            disabled={!selectedGhostSpan}
            focusableWhenDisabled
            onClick={() => onResizeSelected(SPAN_STEP_MS)}
            className={BUTTON_CLASS}
          >
            Extend span
          </Button>
          <Button
            disabled={!selectedGhostSpan}
            focusableWhenDisabled
            onClick={onRemoveSelected}
            className="rounded-control border border-destructive/40 bg-destructive/15 px-2 py-1 font-mono text-[11px] text-red-200 hover:bg-destructive/25 data-disabled:cursor-not-allowed data-disabled:opacity-40"
          >
            Remove span
          </Button>
          <Button
            onClick={() => controller.expandAll()}
            className="rounded-control border border-border bg-foreground/5 px-2 py-1 font-ui text-[11px] text-secondary-foreground hover:bg-foreground/10 hover:text-foreground"
          >
            Expand tracks
          </Button>
          <Button
            onClick={() => controller.collapseAll()}
            className="rounded-control border border-border bg-foreground/5 px-2 py-1 font-ui text-[11px] text-secondary-foreground hover:bg-foreground/10 hover:text-foreground"
          >
            Collapse tracks
          </Button>
        </div>
      </div>

      <SpansRoot
        aria-label="Ghost span editor"
        spans={editableSpans}
        onSpansChange={onEditableSpansChange}
        duration={LOOP_DURATION_MS}
        step={SPAN_STEP_MS}
        minSize={MIN_SPAN_MS}
        className="min-h-0 flex-1 overflow-x-auto overflow-y-auto"
      >
        <Waterfall
          aria-label="Loop tracks"
          items={timeline.items}
          range={[0, LOOP_DURATION_MS]}
          controller={controller}
          expanded={expanded}
          onExpandedChange={onExpandedChange}
          value={selectedRowId}
          onValueChange={onSelectRow}
          format={formatAxisTick}
          getBarLabel={(item, { start, duration }) =>
            `${item.label}, starts at ${start}, lasts ${duration}`
          }
          className="grid w-full min-w-[360px] grid-cols-[minmax(108px,1fr)_76px_minmax(176px,2.4fr)] text-xs sm:min-w-[440px] sm:grid-cols-[minmax(160px,1.1fr)_104px_minmax(220px,2.6fr)]"
        >
          <WaterfallHeaderRow className="contents">
            <WaterfallColumnHeader className="border-b border-border px-2 py-1.5 text-left font-mono text-[11px] text-muted-foreground uppercase">
              Actor / Node
            </WaterfallColumnHeader>
            <WaterfallColumnHeader className="border-b border-border py-1.5 pr-4 pl-2 text-right font-mono text-[11px] text-muted-foreground uppercase">
              Window
            </WaterfallColumnHeader>
            <WaterfallColumnHeader
              aria-label="Loop timeline"
              className="relative border-b border-border px-0 py-1.5"
            >
              <WaterfallAxis
                maxTicks={5}
                className="relative block h-4 w-full font-mono text-[10px] text-muted-foreground [&>[data-slot=waterfall-tick]]:absolute [&>[data-slot=waterfall-tick]]:[inset-inline-start:var(--waterfall-tick)] [&>[data-slot=waterfall-tick]]:top-0 [&>[data-slot=waterfall-tick]]:-translate-x-1/2 [&>[data-slot=waterfall-tick]:first-child]:translate-x-0 [&>[data-slot=waterfall-tick]:last-child]:-translate-x-full"
              />
              {securityWindow && (
                <>
                  <WaterfallMark
                    time={securityWindow.start}
                    className="pointer-events-none absolute [inset-inline-start:var(--waterfall-mark)] top-0 bottom-0 w-px bg-emerald-400/75"
                  >
                    <span className="sr-only">Security window start</span>
                  </WaterfallMark>
                  <WaterfallMark
                    time={securityWindow.end}
                    className="pointer-events-none absolute [inset-inline-start:var(--waterfall-mark)] top-0 bottom-0 w-px bg-emerald-400/75"
                  >
                    <span className="sr-only">Security window end</span>
                  </WaterfallMark>
                </>
              )}
              <WaterfallMark
                time={loopTimeMs}
                className="pointer-events-none absolute [inset-inline-start:var(--waterfall-mark)] top-0 bottom-0 z-20 w-0.5 bg-amber-300 shadow-[0_0_8px_#ffc23d]"
              >
                <span className="sr-only">Loop playhead</span>
              </WaterfallMark>
            </WaterfallColumnHeader>
          </WaterfallHeaderRow>

          {visibleRows.map(({ item }) => {
            const meta = timeline.meta[item.value];
            if (!meta) return null;
            const isEditableGhostSpan = meta.kind === "ghost-span";
            const isBranch = Boolean(item.children);

            return (
              <WaterfallRow
                key={item.value}
                value={item.value}
                data-row-value={item.value}
                onKeyDown={isEditableGhostSpan ? onSpanRowKeyDown : undefined}
                className="group col-span-3 grid grid-cols-subgrid"
              >
                <WaterfallRowHeader className="flex items-center gap-1.5 border-b border-divider py-1.5 [padding-inline-start:calc((var(--waterfall-level)-1)*14px+8px)] pr-2 font-ui text-xs text-foreground group-data-selected:bg-primary/15">
                  {isBranch ? (
                    <WaterfallIndicator className="inline-flex size-4 shrink-0 items-center justify-center text-muted-foreground transition-transform data-expanded:rotate-90">
                      <span aria-hidden="true">▸</span>
                    </WaterfallIndicator>
                  ) : (
                    <span
                      aria-hidden="true"
                      className="inline-block size-2 shrink-0 rounded-full"
                      style={{ backgroundColor: meta.color }}
                    />
                  )}
                  <span className="truncate font-medium">{item.label}</span>
                </WaterfallRowHeader>

                <WaterfallCell className="flex items-center justify-end border-b border-divider py-1.5 pr-4 pl-2 font-mono text-[10px] whitespace-nowrap text-secondary-foreground tabular-nums group-data-selected:bg-primary/15">
                  {meta.windowLabel}
                </WaterfallCell>

                <WaterfallBar className="relative border-b border-divider px-0 py-1 group-data-selected:bg-primary/15">
                  {securityWindow && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-0 border-x border-emerald-400/25 bg-emerald-500/10"
                      style={{
                        insetInlineStart: toLoopPercent(securityWindow.start),
                        width: toLoopPercent(
                          securityWindow.end - securityWindow.start,
                        ),
                      }}
                    />
                  )}
                  <WaterfallMark
                    aria-hidden="true"
                    time={loopTimeMs}
                    className="pointer-events-none absolute [inset-inline-start:var(--waterfall-mark)] top-0 bottom-0 z-20 w-0.5 bg-amber-300/80"
                  />

                  {isEditableGhostSpan ? (
                    <SpansTrack
                      value={item.value}
                      className="relative block h-7 w-full touch-none"
                    >
                      <SpansBar
                        value={item.value}
                        role="group"
                        aria-roledescription="editable timeline span"
                        tabIndex={-1}
                        aria-label={`Edit ${item.label} span, ${meta.windowLabel}`}
                        aria-keyshortcuts="ArrowLeft ArrowRight Shift+ArrowLeft Shift+ArrowRight Delete Escape"
                        onPointerDown={() => onSelectRow(item.value)}
                        onFocus={() => onSelectRow(item.value)}
                        onKeyDown={onSpanBarKeyDown}
                        className={`absolute inset-y-0.5 z-10 flex cursor-grab touch-none items-center justify-center overflow-hidden rounded-[4px] border border-foreground/25 select-none active:cursor-grabbing data-dragging:ring-2 data-dragging:ring-ring data-resizing:ring-2 data-resizing:ring-ring ${
                          meta.ghostId === "ghost-1"
                            ? "bg-sky-400/90 text-background hover:bg-sky-300"
                            : "bg-violet-400/90 text-background hover:bg-violet-300"
                        } ${selectedRowId === item.value ? "ring-2 ring-ring" : ""}`}
                      >
                        {(barState) => {
                          const live = barState.span;
                          const labelText = live
                            ? formatSpanWindow(live.start, live.end)
                            : meta.windowLabel;
                          return (
                            <>
                              <span
                                data-span-edge="start"
                                aria-hidden="true"
                                className="absolute inset-y-0 left-0 w-2.5 cursor-ew-resize bg-black/25 hover:bg-black/45"
                              />
                              <span className="pointer-events-none truncate px-3 font-mono text-[10px] font-bold">
                                {item.label} · {labelText}
                              </span>
                              <span
                                data-span-edge="end"
                                aria-hidden="true"
                                className="absolute inset-y-0 right-0 w-2.5 cursor-ew-resize bg-black/25 hover:bg-black/45"
                              />
                            </>
                          );
                        }}
                      </SpansBar>
                    </SpansTrack>
                  ) : (
                    <div className="relative h-6 w-full">
                      <span
                        aria-hidden="true"
                        className={
                          meta.kind === "present-span"
                            ? "absolute inset-y-1 rounded-[4px] bg-amber-400/90"
                            : meta.kind === "ghost-root"
                              ? meta.ghostId === "ghost-1"
                                ? "absolute inset-y-2 rounded-[3px] bg-sky-400/35"
                                : "absolute inset-y-2 rounded-[3px] bg-violet-400/35"
                              : "absolute inset-y-2 rounded-[3px] bg-amber-400/25"
                        }
                        style={{
                          insetInlineStart: "var(--waterfall-start)",
                          width: "max(6px, var(--waterfall-size))",
                        }}
                      />
                    </div>
                  )}
                </WaterfallBar>
              </WaterfallRow>
            );
          })}
        </Waterfall>
      </SpansRoot>
    </section>
  );
}
