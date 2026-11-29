"use client";

import { createAgent, registerTools } from "@ui-sdk/react/agent";
import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import {
  Resizable,
  ResizableHandle,
  ResizablePanel,
} from "@ui-sdk/react/resizable";
import {
  createScrollAreaController,
  ScrollArea,
  ScrollAreaContent,
  ScrollAreaScrollbar,
  ScrollAreaScrollToEnd,
  ScrollAreaThumb,
  ScrollAreaViewport,
} from "@ui-sdk/react/scroll-area";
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
import { Switch, SwitchThumb } from "@ui-sdk/react/switch";
import {
  createTokenInputController,
  TokenInput,
  TokenInputEditor,
  TokenInputToken,
  TokenInputTokenRemove,
  type TokenInputValue,
} from "@ui-sdk/react/token-input";
import {
  Tree,
  TreeGroup,
  TreeItem,
  type TreeItemData,
  TreeItemIndicator,
  TreeItemLabel,
} from "@ui-sdk/react/tree";
import {
  type TriggerDefinition,
  TriggerMenu,
  TriggerMenuContent,
  type TriggerMenuDataItem,
  TriggerMenuEmpty,
  TriggerMenuItem,
  TriggerMenuList,
} from "@ui-sdk/react/trigger-menu";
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
import Link from "next/link";
import * as React from "react";

import {
  createLogEntry,
  type DatasetKind,
  filterSpans,
  flattenSpans,
  HAR_SPANS,
  INITIAL_LOGS,
  LATENCY_SUGGESTIONS,
  type LogEntry,
  OTEL_SPANS,
  parseFilterQuery,
  payloadToTree,
  SERVICE_SUGGESTIONS,
  STATUS_SUGGESTIONS,
  toWaterfallData,
  type TraceSpan,
} from "./traces";

const FULL_WINDOW: [number, number] = [0, 1000];

const QUERY_TRIGGERS: TriggerDefinition[] = [
  { char: "@", type: "service", items: SERVICE_SUGGESTIONS },
  { char: "#", type: "status", items: STATUS_SUGGESTIONS },
  { char: ">", type: "latency", items: LATENCY_SUGGESTIONS },
];

const KEY_HINTS = [
  { key: "At sign", cap: "@", hint: "Service chip" },
  { key: "Hash", cap: "#", hint: "Status chip" },
  { key: "Greater than", cap: ">", hint: "Latency chip" },
  { key: "Arrow keys", cap: "↑ ↓ ← →", hint: "Waterfall & Tree" },
];

function spanBarColor(span: TraceSpan) {
  if (span.status >= 500) return "#e5484d";
  if (span.duration >= 200) return "#ffc23d";
  if (span.service === "db") return "#38bdf8";
  if (span.service === "auth") return "#a78bfa";
  return "#ff5fa2";
}

function PayloadTreeNodes({ items }: { items: TreeItemData[] }) {
  return items.map((item) => (
    <TreeItem key={item.value} value={item.value} className="select-none">
      <TreeItemLabel className="flex items-center gap-1.5 rounded-[6px] px-2 py-1 font-mono text-xs text-foreground hover:bg-white/6 data-selected:bg-primary/20 data-selected:text-foreground">
        {item.children ? (
          <TreeItemIndicator className="inline-flex size-4 shrink-0 items-center justify-center text-muted-foreground transition-transform data-expanded:rotate-90">
            <span aria-hidden="true">▸</span>
          </TreeItemIndicator>
        ) : (
          <span
            aria-hidden="true"
            className="inline-block size-1.5 shrink-0 rounded-full bg-accent"
          />
        )}
        <span className="truncate">{item.label}</span>
      </TreeItemLabel>
      {item.children && (
        <TreeGroup className="ml-3 border-l border-divider pl-1.5">
          <PayloadTreeNodes items={item.children} />
        </TreeGroup>
      )}
    </TreeItem>
  ));
}

export function TraceWorkbench() {
  const [dataset, setDataset] = React.useState<DatasetKind>("otel");
  const [queryValue, setQueryValue] = React.useState<TokenInputValue>([]);
  const [tokenController] = React.useState(createTokenInputController);
  const [waterfallController] = React.useState(createWaterfallController);
  const [logScrollController] = React.useState(createScrollAreaController);

  const [timeWindow, setTimeWindow] =
    React.useState<[number, number]>(FULL_WINDOW);
  const [expandedSpans, setExpandedSpans] = React.useState<string[]>([
    "edge-checkout",
    "api-cart",
    "payments-charge",
    "har-doc",
  ]);
  const [selectedSpanId, setSelectedSpanId] = React.useState<string | null>(
    "payments-charge",
  );
  const [expandedPayload, setExpandedPayload] = React.useState<string[]>([
    "group:attributes",
    "group:headers",
    "group:events",
  ]);
  const [selectedPayloadNode, setSelectedPayloadNode] = React.useState<
    string | null
  >("group:attributes");

  const [logs, setLogs] = React.useState<LogEntry[]>(INITIAL_LOGS);
  const [isStreaming, setIsStreaming] = React.useState(false);
  const [errorsOnly, setErrorsOnly] = React.useState(false);
  const logSeqRef = React.useRef(INITIAL_LOGS.length + 1);

  React.useEffect(() => {
    const agent = createAgent();
    if (typeof window !== "undefined") {
      Object.assign(window, { traceAgent: agent });
    }
    return registerTools(agent, { allow: () => true });
  }, []);

  React.useEffect(() => {
    if (!isStreaming) return;
    const timer = setInterval(() => {
      const next = createLogEntry(logSeqRef.current++);
      setLogs((current) => [...current.slice(-119), next]);
    }, 900);
    return () => clearInterval(timer);
  }, [isStreaming]);

  const rawSpans = dataset === "otel" ? OTEL_SPANS : HAR_SPANS;
  const parsedQuery = React.useMemo(
    () => parseFilterQuery(queryValue),
    [queryValue],
  );
  const filteredSpans = React.useMemo(
    () => filterSpans(rawSpans, parsedQuery),
    [rawSpans, parsedQuery],
  );
  const flatFiltered = React.useMemo(
    () => flattenSpans(filteredSpans),
    [filteredSpans],
  );
  const spanById = React.useMemo(
    () => new Map(flatFiltered.map((span) => [span.value, span])),
    [flatFiltered],
  );

  const waterfallItems = React.useMemo(
    () => toWaterfallData(filteredSpans),
    [filteredSpans],
  );
  const visibleRows = React.useMemo(
    () => visibleWaterfallRows(waterfallItems, expandedSpans),
    [waterfallItems, expandedSpans],
  );

  const activeSpan =
    (selectedSpanId ? spanById.get(selectedSpanId) : undefined) ??
    flatFiltered[0] ??
    rawSpans[0];

  const payloadTree = React.useMemo(
    () => (activeSpan ? payloadToTree(activeSpan) : { items: [], details: {} }),
    [activeSpan],
  );

  const visibleLogs = React.useMemo(
    () => (errorsOnly ? logs.filter((entry) => entry.level === "error") : logs),
    [logs, errorsOnly],
  );

  const errorCount = flatFiltered.filter((span) => span.status >= 500).length;
  const totalDurationMs =
    flatFiltered.reduce(
      (maxEnd, span) => Math.max(maxEnd, span.start + span.duration),
      0,
    ) || 1000;

  function switchDataset(next: string | null) {
    if (next !== "otel" && next !== "har") return;
    setDataset(next);
    setSelectedSpanId(next === "otel" ? "payments-charge" : "har-recs");
  }

  function insertChip(
    type: "service" | "status" | "latency",
    value: string,
    label: string,
  ) {
    tokenController.insert({ type, value, label }, { at: "end" });
  }

  function emitErrorBurst() {
    const burst = [
      createLogEntry(logSeqRef.current++, true),
      createLogEntry(logSeqRef.current++, true),
    ];
    setLogs((current) => [...current.slice(-118), ...burst]);
  }

  return (
    <main className="relative isolate flex min-h-dvh flex-col gap-3.5 overflow-x-clip px-4 pt-4 pb-5 sm:px-6 lg:h-dvh lg:min-h-[46rem]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-48 right-0 -z-10 h-[460px] w-[660px] max-w-full rounded-full bg-sky-500/14 blur-[150px]"
      />

      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href="/"
            aria-label="All experiments"
            className="silk-glass grid size-10 shrink-0 place-items-center rounded-full text-foreground hover:bg-white/10"
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" className="size-[18px]">
              <path
                d="M15 6l-6 6 6 6"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </Link>
          <div className="min-w-0">
            <h1 className="font-ui text-lg leading-6 font-semibold tracking-[-0.01em]">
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
              className="relative isolate inline-flex rounded-full border border-border bg-card p-1"
            >
              <SegmentedControlIndicator className="pointer-events-none absolute top-(--segmented-control-indicator-top) left-(--segmented-control-indicator-left) -z-10 h-(--segmented-control-indicator-height) w-(--segmented-control-indicator-width) rounded-full bg-primary transition-[left,width] duration-150 data-[activation-direction=none]:transition-none" />
              <SegmentedControlItem
                value="otel"
                className="rounded-full px-3 py-1 font-ui text-xs font-medium text-secondary-foreground data-checked:font-semibold data-checked:text-primary-foreground"
              >
                OpenTelemetry
              </SegmentedControlItem>
              <SegmentedControlItem
                value="har"
                className="rounded-full px-3 py-1 font-ui text-xs font-medium text-secondary-foreground data-checked:font-semibold data-checked:text-primary-foreground"
              >
                HAR capture
              </SegmentedControlItem>
            </SegmentedControl>
          </Field>

          <dl className="silk-glass flex items-center rounded-full px-1.5 py-1.5">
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
              renderToken={(token) => (
                <TokenInputToken className="mx-0.5 inline-flex items-center gap-1 rounded-[6px] border border-primary/40 bg-primary/20 px-1.5 py-0.5 font-mono text-xs text-foreground">
                  <span>{token.label}</span>
                  <TokenInputTokenRemove
                    aria-label={`Remove ${token.label}`}
                    className="rounded px-0.5 text-muted-foreground hover:text-foreground"
                  >
                    ×
                  </TokenInputTokenRemove>
                </TokenInputToken>
              )}
            >
              <TokenInputEditor
                placeholder="Type @service, #status, >latency, or span text…"
                className="min-h-9 w-full rounded-control border border-border bg-background/80 px-3 py-1.5 font-mono text-xs text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring data-empty:before:pointer-events-none data-empty:before:text-muted-foreground data-empty:before:content-[attr(aria-placeholder)]"
              />
              <TriggerMenu triggers={QUERY_TRIGGERS}>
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
                          className="flex items-center justify-between rounded-[8px] px-2.5 py-1.5 font-mono text-xs text-foreground data-highlighted:bg-primary/20"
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
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            onClick={() => insertChip("service", "api", "service:api")}
            className="rounded-control border border-border bg-white/5 px-2.5 py-1.5 font-mono text-xs text-foreground hover:bg-white/10"
          >
            Chip service:api
          </Button>
          <Button
            onClick={() => insertChip("status", "5xx", "status:5xx")}
            className="rounded-control border border-destructive/40 bg-destructive/15 px-2.5 py-1.5 font-mono text-xs text-foreground hover:bg-destructive/25"
          >
            Chip status:5xx
          </Button>
          <Button
            onClick={() => insertChip("latency", "200", ">200ms")}
            className="rounded-control border border-accent/40 bg-accent/15 px-2.5 py-1.5 font-mono text-xs text-foreground hover:bg-accent/25"
          >
            Chip &gt;200ms
          </Button>
          <Button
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
              aria-label="Inspector split"
              defaultLayout={[62, 38]}
              className="flex min-h-0 flex-1 gap-2"
            >
              <ResizablePanel
                id="trace-waterfall-panel"
                minSize={35}
                className="silk-glass flex min-h-0 flex-col gap-2 overflow-hidden rounded-card p-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-ui text-sm font-semibold text-foreground">
                    Span Waterfall
                  </h2>
                  <div className="flex items-center gap-1.5">
                    <Button
                      onClick={() => waterfallController.expandAll()}
                      className="rounded-control border border-border bg-white/5 px-2.5 py-1 font-ui text-xs text-foreground hover:bg-white/10"
                    >
                      Expand spans
                    </Button>
                    <Button
                      onClick={() => waterfallController.collapseAll()}
                      className="rounded-control border border-border bg-white/5 px-2.5 py-1 font-ui text-xs text-foreground hover:bg-white/10"
                    >
                      Collapse spans
                    </Button>
                    <Button
                      onClick={() => setTimeWindow(FULL_WINDOW)}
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
                      aria-label="Trace waterfall"
                      items={waterfallItems}
                      range={timeWindow}
                      controller={waterfallController}
                      expanded={expandedSpans}
                      onExpandedChange={setExpandedSpans}
                      value={activeSpan?.value ?? null}
                      onValueChange={setSelectedSpanId}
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
                            className="pointer-events-none absolute [inset-inline-start:var(--waterfall-mark)] top-0 bottom-0 w-px bg-accent/70"
                          >
                            <span className="sr-only">200ms budget</span>
                          </WaterfallMark>
                        </WaterfallColumnHeader>
                      </WaterfallHeaderRow>

                      {visibleRows.map(({ item }) => {
                        const span = spanById.get(item.value);
                        if (!span) return null;
                        const isError = span.status >= 500;
                        return (
                          <WaterfallRow
                            key={span.value}
                            value={span.value}
                            className="group contents"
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
                                  style={{
                                    backgroundColor: spanBarColor(span),
                                  }}
                                />
                              )}
                              <span className="truncate">{span.label}</span>
                            </WaterfallRowHeader>
                            <WaterfallCell className="flex items-center justify-end gap-2 border-b border-divider px-2 py-1.5 font-mono text-[11px] tabular-nums group-data-selected:bg-primary/15">
                              <span
                                className={
                                  isError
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
                                  width: "max(6px, var(--waterfall-size))",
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
                <div className="flex items-baseline justify-between gap-2 border-b border-divider pb-2">
                  <div className="min-w-0">
                    <h2 className="truncate font-ui text-sm font-semibold text-foreground">
                      {activeSpan ? activeSpan.label : "Payload Inspector"}
                    </h2>
                    {activeSpan && (
                      <p className="font-mono text-[11px] text-muted-foreground">
                        {activeSpan.service} · {activeSpan.protocol} ·{" "}
                        {activeSpan.duration}ms
                      </p>
                    )}
                  </div>
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto">
                  <Tree
                    aria-label="Payload inspector"
                    items={payloadTree.items}
                    expanded={expandedPayload}
                    onExpandedChange={setExpandedPayload}
                    value={selectedPayloadNode}
                    onValueChange={setSelectedPayloadNode}
                    className="flex flex-col gap-0.5"
                  >
                    <PayloadTreeNodes items={payloadTree.items} />
                  </Tree>
                </div>

                <div className="rounded-[8px] border border-divider bg-background/70 px-2.5 py-2 font-mono text-[11px] text-secondary-foreground">
                  {selectedPayloadNode
                    ? (payloadTree.details[selectedPayloadNode] ??
                      selectedPayloadNode)
                    : "Select a payload entry to inspect its value."}
                </div>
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
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <h2 className="font-ui text-sm font-semibold text-foreground">
                  Live Log Tailer
                </h2>
                <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                  {visibleLogs.length} lines
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 font-ui text-xs text-secondary-foreground">
                  Stream logs
                  <Switch
                    checked={isStreaming}
                    onCheckedChange={setIsStreaming}
                    className="relative inline-flex h-5 w-9 items-center rounded-full bg-white/15 p-0.5 transition-colors data-checked:bg-primary"
                  >
                    <SwitchThumb className="block size-4 rounded-full bg-foreground transition-transform data-checked:translate-x-4" />
                  </Switch>
                </label>

                <label className="flex items-center gap-2 font-ui text-xs text-secondary-foreground">
                  Errors only
                  <Switch
                    checked={errorsOnly}
                    onCheckedChange={setErrorsOnly}
                    className="relative inline-flex h-5 w-9 items-center rounded-full bg-white/15 p-0.5 transition-colors data-checked:bg-destructive"
                  >
                    <SwitchThumb className="block size-4 rounded-full bg-foreground transition-transform data-checked:translate-x-4" />
                  </Switch>
                </label>

                <Button
                  onClick={emitErrorBurst}
                  className="rounded-control border border-destructive/40 bg-destructive/15 px-2.5 py-1 font-ui text-xs font-medium text-foreground hover:bg-destructive/25"
                >
                  Emit error burst
                </Button>
              </div>
            </div>

            <ScrollArea
              aria-label="Live logs scroll area"
              stickToEnd
              type="auto"
              controller={logScrollController}
              className="relative min-h-0 flex-1 overflow-hidden rounded-[10px] border border-divider bg-background/75"
            >
              <ScrollAreaViewport
                role="log"
                aria-label="Live log stream"
                className="h-full w-full p-2.5"
              >
                <ScrollAreaContent className="flex flex-col gap-1">
                  {visibleLogs.map((entry) => (
                    <div
                      key={entry.id}
                      className="grid grid-cols-[88px_52px_72px_1fr] items-baseline gap-2 font-mono text-[11px] leading-5"
                    >
                      <span className="text-muted-foreground tabular-nums">
                        {entry.timestamp}
                      </span>
                      <span
                        className={`uppercase ${
                          entry.level === "error"
                            ? "font-semibold text-destructive"
                            : entry.level === "warn"
                              ? "text-accent"
                              : "text-sky-400"
                        }`}
                      >
                        {entry.level}
                      </span>
                      <span className="truncate text-primary">
                        {entry.service}
                      </span>
                      <span className="text-foreground">{entry.message}</span>
                    </div>
                  ))}
                </ScrollAreaContent>
              </ScrollAreaViewport>
              <ScrollAreaScrollbar
                orientation="vertical"
                className="absolute top-1 right-1 bottom-1 w-1.5 rounded-full bg-white/5 opacity-0 transition-opacity data-visible:opacity-100"
              >
                <ScrollAreaThumb className="w-full rounded-full bg-white/30" />
              </ScrollAreaScrollbar>
              <ScrollAreaScrollToEnd
                aria-label="Jump to latest log"
                className="pointer-events-none absolute right-4 bottom-2 rounded-full bg-primary px-3 py-1 font-ui text-xs font-semibold text-primary-foreground opacity-0 shadow transition-opacity data-visible:pointer-events-auto data-visible:opacity-100"
              >
                Jump to latest
              </ScrollAreaScrollToEnd>
            </ScrollArea>
          </ResizablePanel>
        </Resizable>
      </div>

      <footer className="flex flex-wrap items-center justify-between gap-2">
        <ul
          aria-label="Keyboard hints"
          className="silk-glass flex flex-wrap items-center gap-x-5 gap-y-1.5 rounded-full px-4 py-2"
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
          WebMCP &amp; window.traceAgent active
        </span>
      </footer>
    </main>
  );
}
