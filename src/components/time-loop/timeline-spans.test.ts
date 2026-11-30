import { describe, expect, test } from "vitest";

import type { EditableSpanItem } from "@/lib/time-loop/spans";

import { LOOP_DURATION_MS, MIN_SPAN_MS } from "@/lib/time-loop/levels";

import { timelineSpans } from "./timeline-spans";

describe("timelineSpans", () => {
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
      expect(instance.api.moveSpan("g1-a", Number.NaN)).toBe(false);
      expect(instance.api.moveSpan("g1-a", Number.POSITIVE_INFINITY)).toBe(
        false,
      );
      expect(instance.api.resizeSpan("g1-a", Number.NaN)).toBe(false);
      expect(instance.api.resizeSpan("g1-a", Number.NEGATIVE_INFINITY)).toBe(
        false,
      );
      expect(latest[0]).toMatchObject({ start: 1000, end: 3000 });
    } finally {
      instance.destroy();
    }
  });
});
