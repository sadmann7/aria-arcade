import type { WaterfallData, WaterfallDataItem } from "@ui-sdk/react/waterfall";

import type { GhostTrack, OpenSpan, OpenSpanMap, RecordedSpan } from "./spans";

import {
  type ControlId,
  formatSeconds,
  formatSpanWindow,
  getControlSpec,
  type GhostId,
  LOOP_DURATION_MS,
  MIN_SPAN_MS,
  PRESENT_COLOR,
  type PuzzleLevel,
} from "./levels";

interface WaterfallRowMeta {
  kind: "present-root" | "present-span" | "ghost-root" | "ghost-span";
  ghostId?: GhostId;
  controlId?: ControlId;
  color: string;
  windowLabel: string;
}

export function buildTimelineWaterfall(
  level: PuzzleLevel,
  loopNumber: number,
  loopTimeMs: number,
  presentCompleted: RecordedSpan[],
  presentOpen: OpenSpanMap,
  ghosts: GhostTrack[],
): {
  items: WaterfallData;
  meta: Record<string, WaterfallRowMeta>;
} {
  const meta: Record<string, WaterfallRowMeta> = {};

  const presentChildren: WaterfallDataItem[] = [];
  for (const span of presentCompleted) {
    const control = getControlSpec(level, span.controlId);
    const start = Math.max(0, Math.min(LOOP_DURATION_MS, span.start));
    const end = Math.max(start, Math.min(LOOP_DURATION_MS, span.end));
    const duration = Math.max(0, end - start);
    presentChildren.push({
      value: span.id,
      label: control?.label ?? span.controlId,
      start,
      duration,
    });
    meta[span.id] = {
      kind: "present-span",
      controlId: span.controlId,
      color: PRESENT_COLOR,
      windowLabel: formatSpanWindow(start, end),
    };
  }

  const openEntries = Object.entries(presentOpen) as [
    ControlId,
    OpenSpan | undefined,
  ][];
  for (const [controlId, open] of openEntries) {
    if (!open) continue;
    const control = getControlSpec(level, controlId);
    const start = Math.max(0, Math.min(LOOP_DURATION_MS, open.start));
    const end = Math.min(LOOP_DURATION_MS, Math.max(start + 120, loopTimeMs));
    const duration = Math.max(0, end - start);
    presentChildren.push({
      value: open.id,
      label: `${control?.label ?? controlId} (live)`,
      start,
      duration,
    });
    meta[open.id] = {
      kind: "present-span",
      controlId,
      color: PRESENT_COLOR,
      windowLabel: `${formatSeconds(start)}–live`,
    };
  }

  const presentRootId = "present-loop";
  const presentStart =
    presentChildren.length > 0
      ? Math.min(...presentChildren.map((child) => child.start))
      : 0;
  const presentEnd =
    presentChildren.length > 0
      ? Math.min(
          LOOP_DURATION_MS,
          Math.max(
            ...presentChildren.map((child) => child.start + child.duration),
          ),
        )
      : Math.max(200, Math.min(LOOP_DURATION_MS, loopTimeMs));

  const items: WaterfallData = [
    {
      value: presentRootId,
      label: `Present · Loop ${loopNumber}`,
      start: presentStart,
      duration: Math.max(0, presentEnd - presentStart),
      ...(presentChildren.length > 0 ? { children: presentChildren } : {}),
    },
  ];
  meta[presentRootId] = {
    kind: "present-root",
    color: PRESENT_COLOR,
    windowLabel:
      presentChildren.length > 0
        ? `${presentChildren.length} ${presentChildren.length === 1 ? "span" : "spans"}`
        : "REC",
  };

  for (const ghost of ghosts) {
    const ghostChildren: WaterfallDataItem[] = ghost.spans.map((span) => {
      const start = Math.max(0, Math.min(LOOP_DURATION_MS, span.start));
      const end = Math.min(LOOP_DURATION_MS, Math.max(start, span.end));
      const duration = Math.max(0, end - start);
      const control = getControlSpec(level, span.controlId);
      meta[span.id] = {
        kind: "ghost-span",
        ghostId: ghost.id,
        controlId: span.controlId,
        color: ghost.color,
        windowLabel: formatSpanWindow(start, end),
      };
      return {
        value: span.id,
        label: control?.label ?? span.controlId,
        start,
        duration,
      };
    });

    const ghostStart =
      ghostChildren.length > 0
        ? Math.min(...ghostChildren.map((child) => child.start))
        : 0;
    const ghostEnd =
      ghostChildren.length > 0
        ? Math.max(
            ...ghostChildren.map((child) => child.start + child.duration),
          )
        : MIN_SPAN_MS;

    items.push({
      value: ghost.id,
      label: `${ghost.label} · agent`,
      start: ghostStart,
      duration: Math.max(0, Math.min(LOOP_DURATION_MS, ghostEnd) - ghostStart),
      ...(ghostChildren.length > 0 ? { children: ghostChildren } : {}),
    });
    meta[ghost.id] = {
      kind: "ghost-root",
      ghostId: ghost.id,
      color: ghost.color,
      windowLabel: `${ghostChildren.length} ${ghostChildren.length === 1 ? "act" : "acts"}`,
    };
  }

  return { items, meta };
}
