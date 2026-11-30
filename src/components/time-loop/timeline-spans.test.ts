import { describe, expect, test } from "vitest";

import type { EditableSpanItem } from "@/lib/time-loop/spans";

import { LOOP_DURATION_MS, MIN_SPAN_MS } from "@/lib/time-loop/levels";

import { timelineSpans } from "./timeline-spans";

function plateSpan(start: number, end: number): EditableSpanItem {
  return {
    id: "g1-a",
    track: "g1-a",
    start,
    end,
    ghostId: "ghost-1",
    controlId: "plate-a",
    controlLabel: "Plate A",
    color: "#38bdf8",
  };
}

function editor(span: EditableSpanItem) {
  const changes: EditableSpanItem[][] = [];
  const instance = timelineSpans({
    id: "test-spans-agent",
    spans: [span],
    onSpansChange: (next) => {
      changes.push(next);
    },
    duration: LOOP_DURATION_MS,
    step: 200,
    minSize: MIN_SPAN_MS,
  });
  return { instance, changes };
}

describe("timelineSpans", () => {
  test("names the spans when an agent asks for one that isn't there", () => {
    const { instance, changes } = editor(plateSpan(1000, 3000));
    try {
      for (const run of [
        () => instance.api.moveSpan("zzz", 200),
        () => instance.api.resizeSpan("zzz", 200),
        () => instance.api.removeSpan("zzz"),
      ]) {
        expect(run).toThrow(
          'No span "zzz" in the ghost span editor. Spans: g1-a.',
        );
      }
      expect(changes).toEqual([]);
    } finally {
      instance.destroy();
    }
  });

  test("reports a shift the loop cut short", () => {
    const { instance, changes } = editor(plateSpan(1000, 3000));
    try {
      expect(instance.api.moveSpan("g1-a", 99_999)).toBe(
        "Moved the Plate A span at 1.0s–3.0s by 5000 ms, not 99999: the loop is 8000 ms long. It runs 6.0s–8.0s now.",
      );
      expect(changes.at(-1)?.[0]).toMatchObject({ start: 6000, end: 8000 });
      expect(instance.api.moveSpan("g1-a", 400)).toBe(true);
    } finally {
      instance.destroy();
    }
  });

  test("refuses a move or resize that would leave the span where it is", () => {
    const { instance, changes } = editor(plateSpan(6000, 8000));
    try {
      expect(() => instance.api.moveSpan("g1-a", 200)).toThrow(
        "The Plate A span at 6.0s–8.0s can't move later: it already ends with the loop.",
      );
      expect(() => instance.api.resizeSpan("g1-a", 200)).toThrow(
        "The Plate A span at 6.0s–8.0s can't get longer: it already ends with the loop.",
      );
      expect(() => instance.api.moveSpan("g1-a", -50)).toThrow(
        "Spans move in steps of 200 ms, so -50 ms leaves the Plate A span at 6.0s–8.0s where it is.",
      );
      expect(changes).toEqual([]);
    } finally {
      instance.destroy();
    }
  });

  test("rejects NaN and Infinity deltas in timelineSpans moveSpan and resizeSpan", () => {
    const initialSpans: EditableSpanItem[] = [
      {
        id: "g1-a",
        track: "g1-a",
        start: 1000,
        end: 3000,
        ghostId: "ghost-1",
        controlId: "plate-a",
        controlLabel: "Plate A",
        color: "#38bdf8",
      },
    ];
    let latest: EditableSpanItem[] = initialSpans;
    const instance = timelineSpans({
      id: "test-spans",
      spans: initialSpans,
      onSpansChange: (next) => {
        latest = next;
      },
      duration: LOOP_DURATION_MS,
      step: 200,
      minSize: MIN_SPAN_MS,
    });

    try {
      for (const delta of [Number.NaN, Number.POSITIVE_INFINITY]) {
        expect(() => instance.api.moveSpan("g1-a", delta)).toThrow(
          /^moveSpan takes milliseconds as a number/,
        );
        expect(() => instance.api.resizeSpan("g1-a", -delta)).toThrow(
          /^resizeSpan takes milliseconds as a number/,
        );
      }
      expect(latest[0]).toMatchObject({ start: 1000, end: 3000 });
    } finally {
      instance.destroy();
    }
  });
});
