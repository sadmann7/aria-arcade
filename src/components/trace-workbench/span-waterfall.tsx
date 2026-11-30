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
  WaterfallHeaderRow,
  WaterfallIndicator,
  WaterfallMark,
  WaterfallRow,
  WaterfallRowHeader,
} from "@ui-sdk/react/waterfall";
import * as React from "react";

import { toWaterfallData, type TraceSpan } from "@/lib/trace-workbench/traces";

interface SpanWaterfallProps {
  spans: TraceSpan[];
  spanById: Map<string, TraceSpan>;
  value: string | null;
  onValueChange: (value: string | null) => void;
  timeWindow: [number, number];
  onResetWindow: () => void;
}

function spanBarColor(span: TraceSpan) {
  if (span.status >= 500) return "#e5484d";
  if (span.duration >= 200) return "#ffc23d";
  if (span.service === "db") return "#38bdf8";
  if (span.service === "auth") return "#a78bfa";
  return "#ff5fa2";
}

export function SpanWaterfall({
  spans,
  spanById,
  value,
  onValueChange,
  timeWindow,
  onResetWindow,
}: SpanWaterfallProps) {
  const headingId = React.useId();
  const [controller] = React.useState(createWaterfallController);
  const [expanded, setExpanded] = React.useState<string[]>([
    "edge-checkout",
    "api-cart",
    "payments-charge",
    "har-doc",
  ]);

  const items = toWaterfallData(spans);
  const visibleRows = visibleWaterfallRows(items, expanded);

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2
          id={headingId}
          className="font-ui text-sm font-semibold text-foreground"
        >
          Span waterfall
        </h2>
        <div className="flex items-center gap-1.5">
          <Button
            onClick={() => controller.expandAll()}
            className="rounded-control border border-border bg-white/5 px-2.5 py-1 font-ui text-xs text-foreground hover:bg-white/10"
          >
            Expand spans
          </Button>
          <Button
            onClick={() => controller.collapseAll()}
            className="rounded-control border border-border bg-white/5 px-2.5 py-1 font-ui text-xs text-foreground hover:bg-white/10"
          >
            Collapse spans
          </Button>
          <Button
            data-agent-confirm="Resets the time window to the full trace."
            onClick={onResetWindow}
            className="rounded-control border border-border bg-white/5 px-2.5 py-1 font-ui text-xs text-foreground hover:bg-white/10"
          >
            Reset window
          </Button>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto pr-1">
        {visibleRows.length === 0 ? (
          <p className="py-8 text-center font-mono text-xs text-muted-foreground">
            No spans match the active query chips.
          </p>
        ) : (
          <Waterfall
            aria-labelledby={headingId}
            items={items}
            range={timeWindow}
            controller={controller}
            expanded={expanded}
            onExpandedChange={setExpanded}
            value={value}
            onValueChange={(next, details) => {
              if (next !== null && !spanById.has(next)) {
                details.cancel();
                if (details.source === "agent") {
                  throw new Error(
                    `No span "${next}" in the span waterfall. Spans it shows: ${[...spanById.keys()].join(", ")}.`,
                  );
                }
                return;
              }
              onValueChange(next);
            }}
            format={{
              style: "unit",
              unit: "millisecond",
              unitDisplay: "narrow",
            }}
            className="grid w-full grid-cols-[minmax(170px,1.4fr)_110px_minmax(180px,2fr)] text-xs"
          >
            <WaterfallHeaderRow className="contents">
              <WaterfallColumnHeader className="border-b border-border px-2 py-1.5 text-left font-mono text-[11px] text-muted-foreground uppercase">
                Operation
              </WaterfallColumnHeader>
              <WaterfallColumnHeader className="border-b border-border px-2 py-1.5 text-right font-mono text-[11px] text-muted-foreground uppercase">
                Status / Dur
              </WaterfallColumnHeader>
              <WaterfallColumnHeader
                aria-label="Trace timeline"
                className="relative border-b border-border px-2 py-1.5"
              >
                <WaterfallAxis
                  maxTicks={5}
                  className="relative block h-4 w-full font-mono text-[10px] text-muted-foreground [&>[data-slot=waterfall-tick]]:absolute [&>[data-slot=waterfall-tick]]:[inset-inline-start:var(--waterfall-tick)] [&>[data-slot=waterfall-tick]]:top-0 [&>[data-slot=waterfall-tick]]:-translate-x-1/2"
                />
                <WaterfallMark
                  time={200}
                  className="pointer-events-none absolute [inset-inline-start:var(--waterfall-mark)] top-0 bottom-0 w-px bg-accent/70 data-outside:hidden"
                >
                  <span className="sr-only">200ms budget</span>
                </WaterfallMark>
              </WaterfallColumnHeader>
            </WaterfallHeaderRow>

            {visibleRows.map(({ item }) => {
              const span = spanById.get(item.value);
              if (!span) return null;
              return (
                <WaterfallRow
                  key={span.value}
                  value={span.value}
                  className="group col-span-3 grid grid-cols-subgrid"
                >
                  <WaterfallRowHeader className="flex items-center gap-1.5 border-b border-divider py-1.5 [padding-inline-start:calc((var(--waterfall-level)-1)*14px+8px)] pr-2 font-mono text-xs text-foreground group-data-selected:bg-primary/15">
                    {item.children ? (
                      <WaterfallIndicator className="inline-flex size-4 shrink-0 items-center justify-center text-muted-foreground transition-transform data-expanded:rotate-90">
                        <span aria-hidden="true">▸</span>
                      </WaterfallIndicator>
                    ) : (
                      <span
                        aria-hidden="true"
                        className="inline-block size-2 shrink-0 rounded-full"
                        style={{ backgroundColor: spanBarColor(span) }}
                      />
                    )}
                    <span className="truncate">{span.label}</span>
                  </WaterfallRowHeader>
                  <WaterfallCell className="flex items-center justify-end gap-2 border-b border-divider px-2 py-1.5 font-mono text-[11px] tabular-nums group-data-selected:bg-primary/15">
                    <span
                      className={
                        span.status >= 500
                          ? "font-semibold text-destructive"
                          : "text-emerald-400"
                      }
                    >
                      {span.status}
                    </span>
                    <span className="text-secondary-foreground">
                      {span.duration}ms
                    </span>
                  </WaterfallCell>
                  <WaterfallBar className="relative border-b border-divider py-1.5 group-data-selected:bg-primary/15">
                    <span
                      aria-hidden="true"
                      className="absolute inset-y-1.5 rounded-[4px]"
                      style={{
                        insetInlineStart: "var(--waterfall-start)",
                        width:
                          "max(min(6px, var(--waterfall-size) * 1000), var(--waterfall-size))",
                        backgroundColor: spanBarColor(span),
                      }}
                    />
                  </WaterfallBar>
                </WaterfallRow>
              );
            })}
          </Waterfall>
        )}
      </div>
    </>
  );
}
