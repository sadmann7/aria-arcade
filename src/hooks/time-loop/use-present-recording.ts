"use client";

import * as React from "react";

import {
  type ControlId,
  LOOP_DURATION_MS,
  MIN_SPAN_MS,
  type PresentOccupancy,
} from "@/lib/time-loop/levels";
import {
  mergeRecordedSpans,
  type OpenSpanMap,
  type RecordedSpan,
  snapTime,
  wrapPresentOpenSpans,
} from "@/lib/time-loop/spans";

export function usePresentRecording() {
  const [completed, setCompleted] = React.useState<RecordedSpan[]>([]);
  const [open, setOpen] = React.useState<OpenSpanMap>({});
  const completedRef = React.useRef<RecordedSpan[]>([]);
  const openRef = React.useRef<OpenSpanMap>({});
  const seqRef = React.useRef(0);

  function createSpanId(controlId: ControlId) {
    seqRef.current += 1;
    return `present-${controlId}-${seqRef.current}`;
  }

  function writeOpen(next: OpenSpanMap) {
    openRef.current = next;
    setOpen(next);
  }

  function writeCompleted(next: RecordedSpan[]) {
    completedRef.current = next;
    setCompleted(next);
  }

  function record(controlId: ControlId, active: boolean, timeMs: number) {
    const clampedTime = Math.max(0, Math.min(LOOP_DURATION_MS, timeMs));
    if (active) {
      if (openRef.current[controlId]) return;
      writeOpen({
        ...openRef.current,
        [controlId]: {
          id: createSpanId(controlId),
          start: snapTime(clampedTime),
        },
      });
      return;
    }

    const openSpan = openRef.current[controlId];
    if (!openSpan) return;
    const nextOpen: OpenSpanMap = { ...openRef.current };
    delete nextOpen[controlId];
    writeOpen(nextOpen);

    const closedEnd = Math.min(
      LOOP_DURATION_MS,
      Math.max(openSpan.start + MIN_SPAN_MS, snapTime(clampedTime)),
    );
    writeCompleted(
      mergeRecordedSpans([
        ...completedRef.current,
        { id: openSpan.id, controlId, start: openSpan.start, end: closedEnd },
      ]),
    );
  }

  function wrap(present: PresentOccupancy) {
    const { closedSpans, completedSpans, reopenedSpans } = wrapPresentOpenSpans(
      present,
      openRef.current,
      createSpanId,
      completedRef.current,
    );
    if (closedSpans.length > 0) writeCompleted(completedSpans);
    writeOpen(reopenedSpans);
  }

  function clear() {
    writeCompleted([]);
    writeOpen({});
  }

  function read() {
    return { completed: completedRef.current, open: openRef.current };
  }

  return { completed, open, record, wrap, clear, read };
}
