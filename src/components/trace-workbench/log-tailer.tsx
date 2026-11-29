"use client";

import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import {
  ScrollArea,
  ScrollAreaContent,
  ScrollAreaScrollbar,
  ScrollAreaScrollToEnd,
  ScrollAreaThumb,
  ScrollAreaViewport,
} from "@ui-sdk/react/scroll-area";
import { Switch, SwitchThumb } from "@ui-sdk/react/switch";
import * as React from "react";

import {
  createLogEntry,
  INITIAL_LOGS,
  type LogEntry,
} from "@/lib/trace-workbench/traces";

const LEVEL_CLASS: Record<LogEntry["level"], string> = {
  error: "font-semibold text-destructive",
  warn: "text-accent",
  info: "text-sky-400",
};

function describeLogEntry(entry: LogEntry) {
  return `${entry.timestamp}, ${entry.level}, ${entry.service}, ${entry.message}`;
}

export function LogTailer() {
  const headingId = React.useId();
  const [logs, setLogs] = React.useState<LogEntry[]>(INITIAL_LOGS);
  const [isStreaming, setIsStreaming] = React.useState(false);
  const [isErrorsOnly, setIsErrorsOnly] = React.useState(false);
  const [announcement, setAnnouncement] = React.useState("");
  const sequenceRef = React.useRef(INITIAL_LOGS.length + 1);

  React.useEffect(() => {
    if (!isStreaming) return;
    const timer = setInterval(() => {
      const next = createLogEntry(sequenceRef.current++);
      setLogs((current) => [...current.slice(-119), next]);
      if (next.level === "error") setAnnouncement(describeLogEntry(next));
    }, 900);
    return () => clearInterval(timer);
  }, [isStreaming]);

  const visibleLogs = isErrorsOnly
    ? logs.filter((entry) => entry.level === "error")
    : logs;

  function emitErrorBurst() {
    const burst = [
      createLogEntry(sequenceRef.current++, true),
      createLogEntry(sequenceRef.current++, true),
    ];
    setLogs((current) => [...current.slice(-118), ...burst]);
    setAnnouncement(burst.map(describeLogEntry).join(". "));
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <h2
            id={headingId}
            className="font-ui text-sm font-semibold text-foreground"
          >
            Live log tailer
          </h2>
          <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
            {visibleLogs.length} lines
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Field className="flex items-center gap-2">
            <FieldLabel className="font-ui text-xs text-secondary-foreground">
              Stream logs
            </FieldLabel>
            <Switch
              checked={isStreaming}
              onCheckedChange={setIsStreaming}
              className="relative inline-flex h-5 w-9 items-center rounded-full bg-white/15 p-0.5 transition-colors data-checked:bg-primary"
            >
              <SwitchThumb className="block size-4 rounded-full bg-foreground transition-transform data-checked:translate-x-4" />
            </Switch>
          </Field>

          <Field className="flex items-center gap-2">
            <FieldLabel className="font-ui text-xs text-secondary-foreground">
              Errors only
            </FieldLabel>
            <Switch
              checked={isErrorsOnly}
              onCheckedChange={setIsErrorsOnly}
              className="relative inline-flex h-5 w-9 items-center rounded-full bg-white/15 p-0.5 transition-colors data-checked:bg-destructive"
            >
              <SwitchThumb className="block size-4 rounded-full bg-foreground transition-transform data-checked:translate-x-4" />
            </Switch>
          </Field>

          <Button
            data-agent-confirm="Adds two error lines to the live log."
            onClick={emitErrorBurst}
            className="rounded-control border border-destructive/40 bg-destructive/15 px-2.5 py-1 font-ui text-xs font-medium text-foreground hover:bg-destructive/25"
          >
            Emit error burst
          </Button>
        </div>
      </div>

      <ScrollArea
        stickToEnd
        type="auto"
        className="relative min-h-0 flex-1 overflow-hidden rounded-control border border-divider bg-background/75"
      >
        <ScrollAreaViewport
          role="log"
          aria-live="off"
          aria-labelledby={headingId}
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
                  <span className="sr-only">,</span>
                </span>
                <span className={`uppercase ${LEVEL_CLASS[entry.level]}`}>
                  {entry.level}
                  <span className="sr-only">,</span>
                </span>
                <span className="truncate text-primary">
                  {entry.service}
                  <span className="sr-only">,</span>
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
        <ScrollAreaScrollToEnd className="pointer-events-none absolute right-4 bottom-2 rounded-control bg-primary px-3 py-1 font-ui text-xs font-semibold text-primary-foreground opacity-0 shadow transition-opacity data-visible:pointer-events-auto data-visible:opacity-100">
          Jump to latest
        </ScrollAreaScrollToEnd>
      </ScrollArea>
      <div role="status" className="sr-only">
        {announcement}
      </div>
    </>
  );
}
