"use client";

import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import {
  Resizable,
  ResizableHandle,
  ResizablePanel,
} from "@ui-sdk/react/resizable";
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control";
import {
  Slider,
  SliderControl,
  SliderIndicator,
  SliderThumb,
  SliderTrack,
  SliderValue,
} from "@ui-sdk/react/slider";
import {
  createTokenInputController,
  TokenInput,
  TokenInputEditor,
  TokenInputToken,
  TokenInputTokenRemove,
  type TokenInputValue,
} from "@ui-sdk/react/token-input";
import {
  type TriggerDefinition,
  TriggerMenu,
  TriggerMenuContent,
  type TriggerMenuDataItem,
  TriggerMenuEmpty,
  TriggerMenuItem,
  TriggerMenuList,
} from "@ui-sdk/react/trigger-menu";
import Link from "next/link";
import * as React from "react";

import {
  hasWebMcp,
  registerTraceAgent,
  setTraceSpans,
} from "@/lib/trace-workbench/agent";
import {
  type DatasetKind,
  filterSpans,
  flattenSpans,
  HAR_SPANS,
  LATENCY_SUGGESTIONS,
  OTEL_SPANS,
  parseFilterQuery,
  SERVICE_SUGGESTIONS,
  STATUS_SUGGESTIONS,
  type TraceSpan,
} from "@/lib/trace-workbench/traces";

import { LogTailer } from "./log-tailer";
import { PayloadInspector } from "./payload-inspector";
import { SpanWaterfall } from "./span-waterfall";

const FULL_WINDOW: [number, number] = [0, 1000];

const DATASET_SPANS: Record<DatasetKind, TraceSpan[]> = {
  otel: OTEL_SPANS,
  har: HAR_SPANS,
};

const DATASET_SERVICES: Record<DatasetKind, Set<string>> = {
  otel: new Set(flattenSpans(OTEL_SPANS).map((span) => span.service)),
  har: new Set(flattenSpans(HAR_SPANS).map((span) => span.service)),
};

const QUERY_TRIGGERS: Record<DatasetKind, TriggerDefinition[]> = {
  otel: queryTriggers("otel"),
  har: queryTriggers("har"),
};

const PRESET_CHIPS = [
  { type: "service", value: "api", label: "service:api", tone: "neutral" },
  { type: "status", value: "5xx", label: "status:5xx", tone: "error" },
  { type: "latency", value: "200", label: ">200ms", tone: "latency" },
] as const;

const PRESET_TONE_CLASS = {
  neutral: "border-border bg-white/5 hover:bg-white/10",
  error: "border-destructive/40 bg-destructive/15 hover:bg-destructive/25",
  latency: "border-accent/40 bg-accent/15 hover:bg-accent/25",
};

function queryTriggers(dataset: DatasetKind): TriggerDefinition[] {
  return [
    {
      char: "@",
      type: "service",
      items: SERVICE_SUGGESTIONS.filter((item) =>
        DATASET_SERVICES[dataset].has(item.value),
      ),
    },
    { char: "#", type: "status", items: STATUS_SUGGESTIONS },
    { char: ">", type: "latency", items: LATENCY_SUGGESTIONS },
  ];
}

function keepDatasetChips(
  value: TokenInputValue,
  dataset: DatasetKind,
): TokenInputValue {
  const kept = value.filter(
    (segment) =>
      typeof segment === "string" ||
      segment.type !== "service" ||
      DATASET_SERVICES[dataset].has(segment.value),
  );
  const isBlank = kept.every(
    (segment) => typeof segment === "string" && !segment.trim(),
  );
  return isBlank ? [] : kept;
}

const KEY_HINTS = [
  { key: "At sign", cap: "@", hint: "Service chip" },
  { key: "Hash", cap: "#", hint: "Status chip" },
  { key: "Greater than", cap: ">", hint: "Latency chip" },
  { key: "Arrow keys", cap: "↑ ↓ ← →", hint: "Waterfall & Tree" },
];

function useSettledValue<T>(value: T, delayMs: number) {
  const [settled, setSettled] = React.useState(value);
  React.useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return settled;
}

function subscribeToNothing() {
  return () => {};
}

export function TraceWorkbench() {
  const [dataset, setDataset] = React.useState<DatasetKind>("otel");
  const [queryValue, setQueryValue] = React.useState<TokenInputValue>([]);
  const [tokenController] = React.useState(createTokenInputController);

  const [timeWindow, setTimeWindow] =
    React.useState<[number, number]>(FULL_WINDOW);
  const [selectedSpanId, setSelectedSpanId] = React.useState<string | null>(
    "payments-charge",
  );

  const rawSpans = DATASET_SPANS[dataset];
  const filteredSpans = filterSpans(rawSpans, parseFilterQuery(queryValue));
  const flatFiltered = flattenSpans(filteredSpans);
  const spanById = new Map(flatFiltered.map((span) => [span.value, span]));

  const spanValues = flatFiltered.map((span) => span.value).join(" ");

  const isWebMcp = React.useSyncExternalStore(
    subscribeToNothing,
    hasWebMcp,
    () => false,
  );

  React.useEffect(registerTraceAgent, []);
  React.useEffect(() => setTraceSpans(spanValues.split(" ")), [spanValues]);

  const activeSpan =
    (selectedSpanId ? spanById.get(selectedSpanId) : undefined) ??
    flatFiltered[0];

  const totalSpanCount = flattenSpans(rawSpans).length;
  const spanCountMessage =
    flatFiltered.length === totalSpanCount
      ? `Showing all ${totalSpanCount} spans`
      : flatFiltered.length === 0
        ? "No spans match the query"
        : `${flatFiltered.length} of ${totalSpanCount} spans match`;
  const settledSpanCountMessage = useSettledValue(spanCountMessage, 600);

  const errorCount = flatFiltered.filter((span) => span.status >= 500).length;
  const totalDurationMs =
    flatFiltered.reduce(
      (maxEnd, span) => Math.max(maxEnd, span.start + span.duration),
      0,
    ) || 1000;

  function switchDataset(next: string | null) {
    if (next !== "otel" && next !== "har") return;
    setDataset(next);
    setQueryValue((current) => keepDatasetChips(current, next));
    setSelectedSpanId(next === "otel" ? "payments-charge" : "har-recs");
  }

  return (
    <main className="relative isolate flex min-h-dvh flex-col gap-3.5 overflow-x-clip px-4 pt-4 pb-5 sm:px-6 lg:h-dvh lg:min-h-[46rem]">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href="/"
            aria-label="All experiments"
            className="silk-glass grid size-10 shrink-0 place-items-center text-foreground hover:border-primary/60 hover:bg-foreground/10"
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" className="size-[18px]">
              <path
                d="M15 6l-6 6 6 6"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="square"
              />
            </svg>
          </Link>
          <div className="min-w-0">
            <h1 className="font-display text-[22px] leading-7 tracking-[-0.03em]">
              Trace Workbench
            </h1>
            <p className="font-ui text-xs leading-4 text-muted-foreground">
              OpenTelemetry &amp; HAR waterfall, Token Input query chips,
              payload Tree &amp; follow-to-end log tailer
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Field className="flex items-center gap-2">
            <FieldLabel className="sr-only">Dataset mode</FieldLabel>
            <SegmentedControl
              value={dataset}
              onValueChange={switchDataset}
              className="relative isolate inline-flex rounded-control border border-border bg-card p-1"
            >
              <SegmentedControlIndicator className="pointer-events-none absolute top-(--segmented-control-indicator-top) left-(--segmented-control-indicator-left) -z-10 h-(--segmented-control-indicator-height) w-(--segmented-control-indicator-width) rounded-control bg-primary transition-[left,width] duration-150 data-[activation-direction=none]:transition-none" />
              <SegmentedControlItem
                value="otel"
                className="rounded-control px-3 py-1 font-ui text-xs font-medium text-secondary-foreground data-checked:font-semibold data-checked:text-primary-foreground"
              >
                OpenTelemetry
              </SegmentedControlItem>
              <SegmentedControlItem
                value="har"
                className="rounded-control px-3 py-1 font-ui text-xs font-medium text-secondary-foreground data-checked:font-semibold data-checked:text-primary-foreground"
              >
                HAR capture
              </SegmentedControlItem>
            </SegmentedControl>
          </Field>

          <dl className="silk-glass flex items-center rounded-control px-1.5 py-1.5">
            <div className="flex items-baseline gap-1.5 px-3">
              <dt className="font-ui text-xs text-muted-foreground">Spans</dt>
              <dd className="font-mono text-sm font-semibold text-foreground tabular-nums">
                {flatFiltered.length}
              </dd>
            </div>
            <div className="flex items-baseline gap-1.5 border-l border-white/10 px-3">
              <dt className="font-ui text-xs text-muted-foreground">5xx</dt>
              <dd className="font-mono text-sm font-semibold text-destructive tabular-nums">
                {errorCount}
              </dd>
            </div>
            <div className="flex items-baseline gap-1.5 border-l border-white/10 px-3">
              <dt className="font-ui text-xs text-muted-foreground">Total</dt>
              <dd className="font-mono text-sm font-semibold text-accent tabular-nums">
                {totalDurationMs}ms
              </dd>
            </div>
          </dl>
        </div>
      </header>

      <section
        aria-label="Trace filters"
        className="silk-glass flex flex-wrap items-end gap-3 rounded-card p-3"
      >
        <div className="min-w-[260px] flex-1">
          <Field className="flex flex-col gap-1">
            <FieldLabel className="silk-label">Trace query</FieldLabel>
            <TokenInput
              controller={tokenController}
              value={queryValue}
              onValueChange={setQueryValue}
              getTokenDescription={() => "filter"}
              renderToken={(token) => (
                <TokenInputToken className="mx-0.5 inline-flex items-center gap-1 rounded-[6px] border border-primary/40 bg-primary/20 px-1.5 py-0.5 font-mono text-xs text-foreground">
                  <span>{token.label}</span>
                  <TokenInputTokenRemove className="rounded px-0.5 text-muted-foreground hover:text-foreground">
                    ×
                  </TokenInputTokenRemove>
                </TokenInputToken>
              )}
            >
              <TokenInputEditor
                placeholder="Type @service, #status, >latency, or span text…"
                className="min-h-9 w-full rounded-control border border-border bg-background/80 px-3 py-1.5 font-mono text-xs text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring data-empty:before:pointer-events-none data-empty:before:text-muted-foreground data-empty:before:content-[attr(aria-placeholder)]"
              />
              <TriggerMenu triggers={QUERY_TRIGGERS[dataset]}>
                <TriggerMenuContent className="silk-popup z-50 min-w-52 p-1">
                  <TriggerMenuEmpty className="px-2.5 py-2 font-mono text-xs text-muted-foreground">
                    No matching filter chips
                  </TriggerMenuEmpty>
                  <TriggerMenuList>
                    {(state) =>
                      (state.items as TriggerMenuDataItem[]).map((item) => (
                        <TriggerMenuItem
                          key={item.value}
                          value={item.value}
                          label={item.label}
                          className="flex items-center justify-between rounded-control px-2.5 py-1.5 font-mono text-xs text-foreground data-highlighted:bg-primary/20"
                        >
                          {item.label}
                        </TriggerMenuItem>
                      ))
                    }
                  </TriggerMenuList>
                </TriggerMenuContent>
              </TriggerMenu>
            </TokenInput>
          </Field>
          <p role="status" className="sr-only">
            {settledSpanCountMessage}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {PRESET_CHIPS.map((chip) => (
            <Button
              key={chip.label}
              aria-label={`Add ${chip.label} filter`}
              onClick={() =>
                tokenController.insert(
                  { type: chip.type, value: chip.value, label: chip.label },
                  { at: "end" },
                )
              }
              className={`rounded-control border px-2.5 py-1.5 font-mono text-xs text-foreground ${PRESET_TONE_CLASS[chip.tone]}`}
            >
              <span aria-hidden="true" className="text-muted-foreground">
                +{" "}
              </span>
              {chip.label}
            </Button>
          ))}
          <Button
            data-agent-confirm="Removes every chip and word from the trace query."
            onClick={() => tokenController.clear()}
            className="rounded-control border border-border bg-white/5 px-2.5 py-1.5 font-ui text-xs text-secondary-foreground hover:bg-white/10 hover:text-foreground"
          >
            Clear query
          </Button>
        </div>

        <div className="w-56 shrink-0">
          <Field className="flex flex-col gap-1">
            <Slider
              value={timeWindow}
              onValueChange={(next) =>
                setTimeWindow([next[0] ?? 0, next[1] ?? 1000])
              }
              min={0}
              max={1000}
              step={20}
              minStepsBetweenThumbs={4}
              format={(val) => `${val}ms`}
            >
              <div className="flex items-center justify-between">
                <FieldLabel className="silk-label">Time window</FieldLabel>
                <SliderValue className="font-mono text-[11px] text-accent tabular-nums" />
              </div>
              <SliderControl className="flex h-6 items-center">
                <SliderTrack className="relative h-1.5 w-full rounded-full bg-white/12">
                  <SliderIndicator className="absolute h-full rounded-full bg-sky-400" />
                  <SliderThumb
                    index={0}
                    aria-label="Window start"
                    className="top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-background bg-sky-300"
                  />
                  <SliderThumb
                    index={1}
                    aria-label="Window end"
                    className="top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-background bg-sky-300"
                  />
                </SliderTrack>
              </SliderControl>
            </Slider>
          </Field>
        </div>
      </section>

      <div className="silk-stage flex min-h-0 flex-1 flex-col overflow-hidden rounded-stage p-3">
        <Resizable
          aria-label="Workbench layout"
          orientation="vertical"
          defaultLayout={[66, 34]}
          className="flex min-h-0 flex-1 flex-col gap-2"
        >
          <ResizablePanel
            id="trace-upper"
            minSize={35}
            className="flex min-h-0 flex-col overflow-hidden"
          >
            <Resizable
              aria-label="Spans and payload"
              defaultLayout={[62, 38]}
              className="flex min-h-0 flex-1 gap-2"
            >
              <ResizablePanel
                id="trace-waterfall-panel"
                minSize={35}
                className="silk-glass flex min-h-0 flex-col gap-2 overflow-hidden rounded-card p-3"
              >
                <SpanWaterfall
                  spans={filteredSpans}
                  spanById={spanById}
                  value={activeSpan?.value ?? null}
                  onValueChange={setSelectedSpanId}
                  timeWindow={timeWindow}
                  onResetWindow={() => setTimeWindow(FULL_WINDOW)}
                />
              </ResizablePanel>

              <ResizableHandle
                aria-label="Resize payload tree"
                className="flex w-2 shrink-0 cursor-col-resize items-center justify-center rounded-full bg-white/5 hover:bg-primary/40 data-dragging:bg-primary"
              >
                <span
                  aria-hidden="true"
                  className="h-8 w-0.5 rounded-full bg-white/30"
                />
              </ResizableHandle>

              <ResizablePanel
                id="trace-payload-panel"
                minSize={25}
                className="silk-glass flex min-h-0 flex-col gap-2 overflow-hidden rounded-card p-3"
              >
                <PayloadInspector key={activeSpan?.value} span={activeSpan} />
              </ResizablePanel>
            </Resizable>
          </ResizablePanel>

          <ResizableHandle
            aria-label="Resize log tailer"
            className="flex h-2 shrink-0 cursor-row-resize items-center justify-center rounded-full bg-white/5 hover:bg-primary/40 data-dragging:bg-primary"
          >
            <span
              aria-hidden="true"
              className="h-0.5 w-10 rounded-full bg-white/30"
            />
          </ResizableHandle>

          <ResizablePanel
            id="trace-logs-panel"
            minSize={22}
            className="silk-glass flex min-h-0 flex-col gap-2 overflow-hidden rounded-card p-3"
          >
            <LogTailer />
          </ResizablePanel>
        </Resizable>
      </div>

      <footer className="flex flex-wrap items-center justify-between gap-2">
        <ul
          aria-label="Keyboard hints"
          className="silk-glass flex flex-wrap items-center gap-x-5 gap-y-1.5 rounded-control px-4 py-2"
        >
          {KEY_HINTS.map(({ key, cap, hint }) => (
            <li key={key} className="flex items-center gap-2">
              <kbd className="silk-keycap">
                <span aria-hidden="true">{cap}</span>
                <span className="sr-only">{key}</span>
              </kbd>
              <span className="font-ui text-xs text-secondary-foreground">
                {hint}
              </span>
            </li>
          ))}
        </ul>
        <span className="font-mono text-xs text-muted-foreground">
          {isWebMcp
            ? "WebMCP & window.traceAgent ready"
            : "window.traceAgent ready"}
        </span>
      </footer>
    </main>
  );
}
