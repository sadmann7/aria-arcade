import {
  type ControlId,
  getControlSpec,
  type GhostId,
  LOOP_DURATION_MS,
  MIN_SPAN_MS,
  type PresentOccupancy,
  type PuzzleLevel,
  SPAN_STEP_MS,
} from "./levels";

const DEFAULT_HOLD_EXTENSION_MS = 2800;

export interface RecordedSpan {
  id: string;
  controlId: ControlId;
  start: number;
  end: number;
}

export interface GhostTrack {
  id: GhostId;
  label: string;
  color: string;
  spans: RecordedSpan[];
}

export interface OpenSpan {
  id: string;
  start: number;
}

export type OpenSpanMap = Partial<Record<ControlId, OpenSpan>>;

export interface EditableSpanItem {
  id: string;
  track: string;
  start: number;
  end: number;
  ghostId: GhostId;
  controlId: ControlId;
  controlLabel: string;
  color: string;
}

interface SpanBounds {
  start: number;
  end: number;
}

export function snapTime(ms: number): number {
  const clamped = Math.max(0, Math.min(LOOP_DURATION_MS, ms));
  return Math.round(clamped / SPAN_STEP_MS) * SPAN_STEP_MS;
}

function clampSpanBounds(start: number, end: number): SpanBounds {
  const snappedStart = Math.max(
    0,
    Math.min(LOOP_DURATION_MS - MIN_SPAN_MS, snapTime(start)),
  );
  const snappedEnd = Math.max(
    snappedStart + MIN_SPAN_MS,
    Math.min(LOOP_DURATION_MS, snapTime(end)),
  );
  return { start: snappedStart, end: snappedEnd };
}

export function shiftSpanBounds(span: SpanBounds, deltaMs: number): SpanBounds {
  const duration = Math.max(MIN_SPAN_MS, span.end - span.start);
  const start = Math.max(
    0,
    Math.min(LOOP_DURATION_MS - duration, snapTime(span.start + deltaMs)),
  );
  return { start, end: start + duration };
}

export function resizeSpanBounds(
  span: SpanBounds,
  deltaEndMs: number,
): SpanBounds {
  const minEnd = Math.min(LOOP_DURATION_MS, span.start + MIN_SPAN_MS);
  const end = Math.max(
    minEnd,
    Math.min(LOOP_DURATION_MS, snapTime(span.end + deltaEndMs)),
  );
  return { start: span.start, end };
}

export function finalizeRecordingSpans(
  completedSpans: RecordedSpan[],
  openSpans: OpenSpanMap,
  rewindTimeMs: number,
  ghostId: GhostId,
  level: PuzzleLevel,
): RecordedSpan[] {
  const finalized: RecordedSpan[] = completedSpans.map((span, index) => {
    const bounds = clampSpanBounds(span.start, span.end);
    return {
      id: `${ghostId}-${span.controlId}-${index + 1}`,
      controlId: span.controlId,
      start: bounds.start,
      end: bounds.end,
    };
  });

  const openEntries = Object.entries(openSpans) as [
    ControlId,
    OpenSpan | undefined,
  ][];

  for (const [controlId, open] of openEntries) {
    if (!open) continue;
    const rawStart = snapTime(open.start);
    const heldMs = Math.max(0, rewindTimeMs - open.start);
    let targetEnd =
      heldMs >= 1200
        ? Math.max(rawStart + MIN_SPAN_MS, snapTime(rewindTimeMs))
        : rawStart + DEFAULT_HOLD_EXTENSION_MS;

    if (
      level.securityWindow &&
      controlId === "safety-breaker" &&
      rawStart >= level.securityWindow.start &&
      rawStart < level.securityWindow.end
    ) {
      targetEnd = Math.min(targetEnd, level.securityWindow.end);
    }

    const bounds = clampSpanBounds(rawStart, targetEnd);
    finalized.push({
      id: `${ghostId}-${controlId}-${finalized.length + 1}`,
      controlId,
      start: bounds.start,
      end: bounds.end,
    });
  }

  return mergeRecordedSpans(finalized).map((span, index) => ({
    ...span,
    id: `${ghostId}-${span.controlId}-${index + 1}`,
  }));
}

export function mergeRecordedSpans(spans: RecordedSpan[]): RecordedSpan[] {
  const byControl = new Map<ControlId, RecordedSpan[]>();
  for (const span of spans) {
    const start = Math.max(0, Math.min(LOOP_DURATION_MS, span.start));
    const end = Math.max(start, Math.min(LOOP_DURATION_MS, span.end));
    if (end <= start) continue;
    const list = byControl.get(span.controlId) ?? [];
    list.push({ ...span, start, end });
    byControl.set(span.controlId, list);
  }

  const merged: RecordedSpan[] = [];
  for (const list of byControl.values()) {
    const sorted = [...list].sort((a, b) => a.start - b.start || a.end - b.end);
    for (const span of sorted) {
      const previous = merged[merged.length - 1];
      if (
        previous &&
        previous.controlId === span.controlId &&
        span.start <= previous.end
      ) {
        previous.end = Math.min(
          LOOP_DURATION_MS,
          Math.max(previous.end, span.end),
        );
      } else {
        merged.push({ ...span });
      }
    }
  }

  return merged.sort((a, b) => a.start - b.start || a.end - b.end);
}

export function wrapPresentOpenSpans(
  present: PresentOccupancy,
  openSpans: OpenSpanMap,
  createSpanId: (controlId: ControlId) => string,
  existingCompleted: RecordedSpan[] = [],
): {
  closedSpans: RecordedSpan[];
  completedSpans: RecordedSpan[];
  reopenedSpans: OpenSpanMap;
} {
  const closedSpans: RecordedSpan[] = [];
  const openEntries = Object.entries(openSpans) as [
    ControlId,
    OpenSpan | undefined,
  ][];
  for (const [controlId, open] of openEntries) {
    if (!open) continue;
    if (LOOP_DURATION_MS > open.start) {
      closedSpans.push({
        id: open.id,
        controlId,
        start: open.start,
        end: LOOP_DURATION_MS,
      });
    }
  }

  const completedSpans = mergeRecordedSpans([
    ...existingCompleted,
    ...closedSpans,
  ]);

  const reopenedSpans: OpenSpanMap = {};
  const heldControls: ControlId[] = [
    ...(present.plateId ? [present.plateId] : []),
    ...present.breakers,
  ];
  for (const controlId of heldControls) {
    reopenedSpans[controlId] = {
      id: createSpanId(controlId),
      start: 0,
    };
  }

  return { closedSpans, completedSpans, reopenedSpans };
}

export function flattenGhostEditableSpans(
  ghosts: GhostTrack[],
  level: PuzzleLevel,
): EditableSpanItem[] {
  const result: EditableSpanItem[] = [];
  for (const ghost of ghosts) {
    for (const span of ghost.spans) {
      const control = getControlSpec(level, span.controlId);
      result.push({
        id: span.id,
        track: span.id,
        start: span.start,
        end: span.end,
        ghostId: ghost.id,
        controlId: span.controlId,
        controlLabel: control?.label ?? span.controlId,
        color: ghost.color,
      });
    }
  }
  return result;
}

export function applyEditableSpansToGhosts(
  ghosts: GhostTrack[],
  editableSpans: EditableSpanItem[],
): GhostTrack[] {
  const byGhost = new Map<GhostId, RecordedSpan[]>();
  for (const span of editableSpans) {
    const bounds = clampSpanBounds(span.start, span.end);
    const list = byGhost.get(span.ghostId) ?? [];
    list.push({
      id: span.id,
      controlId: span.controlId,
      start: bounds.start,
      end: bounds.end,
    });
    byGhost.set(span.ghostId, list);
  }

  return ghosts
    .map((ghost) => ({
      ...ghost,
      spans: (byGhost.get(ghost.id) ?? []).sort((a, b) => a.start - b.start),
    }))
    .filter((ghost) => ghost.spans.length > 0);
}

function updateGhostSpan(
  ghosts: GhostTrack[],
  spanId: string,
  update: (span: RecordedSpan) => SpanBounds,
): GhostTrack[] {
  return ghosts.map((ghost) => ({
    ...ghost,
    spans: ghost.spans
      .map((span) => (span.id === spanId ? { ...span, ...update(span) } : span))
      .sort((a, b) => a.start - b.start),
  }));
}

export function shiftGhostSpan(
  ghosts: GhostTrack[],
  spanId: string,
  deltaMs: number,
): GhostTrack[] {
  return updateGhostSpan(ghosts, spanId, (span) =>
    shiftSpanBounds(span, deltaMs),
  );
}

export function resizeGhostSpan(
  ghosts: GhostTrack[],
  spanId: string,
  deltaEndMs: number,
): GhostTrack[] {
  return updateGhostSpan(ghosts, spanId, (span) =>
    resizeSpanBounds(span, deltaEndMs),
  );
}

export function removeGhostSpan(
  ghosts: GhostTrack[],
  spanId: string,
): GhostTrack[] {
  return ghosts
    .map((ghost) => ({
      ...ghost,
      spans: ghost.spans.filter((span) => span.id !== spanId),
    }))
    .filter((ghost) => ghost.spans.length > 0);
}

export function removeGhostTrack(
  ghosts: GhostTrack[],
  ghostId: GhostId,
): GhostTrack[] {
  return ghosts.filter((ghost) => ghost.id !== ghostId);
}

export function areGhostsEqual(
  left: GhostTrack[],
  right: GhostTrack[],
): boolean {
  if (left.length !== right.length) return false;
  for (let ghostIndex = 0; ghostIndex < left.length; ghostIndex++) {
    const leftGhost = left[ghostIndex];
    const rightGhost = right[ghostIndex];
    if (!leftGhost || !rightGhost) return false;
    if (
      leftGhost.id !== rightGhost.id ||
      leftGhost.spans.length !== rightGhost.spans.length
    ) {
      return false;
    }
    for (let spanIndex = 0; spanIndex < leftGhost.spans.length; spanIndex++) {
      const leftSpan = leftGhost.spans[spanIndex];
      const rightSpan = rightGhost.spans[spanIndex];
      if (!leftSpan || !rightSpan) return false;
      if (
        leftSpan.id !== rightSpan.id ||
        leftSpan.controlId !== rightSpan.controlId ||
        leftSpan.start !== rightSpan.start ||
        leftSpan.end !== rightSpan.end
      ) {
        return false;
      }
    }
  }
  return true;
}

export function pickNextSelectedSpan(
  ghosts: GhostTrack[],
  removedSpanId?: string,
): string {
  const remaining = ghosts.flatMap((ghost) => ghost.spans);
  if (remaining.length === 0) return "present-loop";
  if (removedSpanId) {
    const match = remaining.find((span) => span.id !== removedSpanId);
    if (match) return match.id;
  }
  return remaining[0]?.id ?? "present-loop";
}
