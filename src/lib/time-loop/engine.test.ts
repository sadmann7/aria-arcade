import { describe, expect, test } from "vitest";

import {
  applyEditableSpansToGhosts,
  applyPresentControlChange,
  areGhostsEqual,
  buildTimelineWaterfall,
  computeGhostOccupancyMap,
  createTimelineUndoStack,
  type EditableSpanItem,
  emptyPresentOccupancy,
  evaluateRoom,
  finalizeRecordingSpans,
  flattenGhostEditableSpans,
  getLevelById,
  type GhostTrack,
  LOOP_DURATION_MS,
  mergeRecordedSpans,
  MIN_SPAN_MS,
  PUZZLE_LEVELS,
  removeGhostSpan,
  resizeGhostSpan,
  shiftGhostSpan,
  spawnGhostTrack,
  wrapPresentOpenSpans,
} from "./engine";
import { timelineSpans } from "./timeline-spans";

describe("time-loop engine", () => {
  test("enforces single-actor plate exclusion so Present Self cannot solve Level 1 alone", () => {
    const level = getLevelById("twin-plates");
    const step1 = applyPresentControlChange(
      emptyPresentOccupancy(),
      level,
      "plate-a",
      true,
    );
    expect(step1.next.plateId).toBe("plate-a");
    expect(step1.autoReleasedPlate).toBeNull();

    const step2 = applyPresentControlChange(step1.next, level, "plate-b", true);
    expect(step2.next.plateId).toBe("plate-b");
    expect(step2.autoReleasedPlate).toBe("plate-a");

    const evaluation = evaluateRoom(
      level,
      step2.next,
      computeGhostOccupancyMap(level, [], 1000),
      1000,
    );
    expect(evaluation.isUnlocked).toBe(false);
    expect(evaluation.energizedCount).toBe(1);
  });

  test("unlocks all 4 handcrafted chambers when Ghosts and Present Self cooperate", () => {
    const level1 = getLevelById("twin-plates");
    const ghost1L1: GhostTrack = {
      id: "ghost-1",
      label: "Ghost 1",
      color: "#38bdf8",
      spans: [{ id: "g1-a", controlId: "plate-a", start: 0, end: 4000 }],
    };
    const evalL1 = evaluateRoom(
      level1,
      { plateId: "plate-b", breakers: [] },
      computeGhostOccupancyMap(level1, [ghost1L1], 1200),
      1200,
      [ghost1L1],
    );
    expect(evalL1.isUnlocked).toBe(true);

    const level2 = getLevelById("airlock-relay");
    const ghost1L2: GhostTrack = {
      id: "ghost-1",
      label: "Ghost 1",
      color: "#38bdf8",
      spans: [
        { id: "g1-a", controlId: "plate-a", start: 0, end: 4000 },
        { id: "g1-brk", controlId: "breaker-alpha", start: 200, end: 4000 },
      ],
    };
    const evalL2WithoutRelay = evaluateRoom(
      level2,
      { plateId: "plate-b", breakers: [] },
      computeGhostOccupancyMap(level2, [], 1000),
      1000,
    );
    expect(evalL2WithoutRelay.isRelayPowered).toBe(false);
    expect(evalL2WithoutRelay.isUnlocked).toBe(false);

    const evalL2Solved = evaluateRoom(
      level2,
      { plateId: "plate-b", breakers: [] },
      computeGhostOccupancyMap(level2, [ghost1L2], 1200),
      1200,
      [ghost1L2],
    );
    expect(evalL2Solved.isRelayPowered).toBe(true);
    expect(evalL2Solved.isUnlocked).toBe(true);

    const level3 = getLevelById("chrono-triad");
    const ghost1L3: GhostTrack = {
      id: "ghost-1",
      label: "Ghost 1",
      color: "#38bdf8",
      spans: [{ id: "g1-a", controlId: "plate-a", start: 1000, end: 5000 }],
    };
    const ghost2L3: GhostTrack = {
      id: "ghost-2",
      label: "Ghost 2",
      color: "#a78bfa",
      spans: [{ id: "g2-b", controlId: "plate-b", start: 2000, end: 6000 }],
    };
    const evalL3OneGhost = evaluateRoom(
      level3,
      { plateId: "plate-c", breakers: [] },
      computeGhostOccupancyMap(level3, [ghost1L3], 2400),
      2400,
      [ghost1L3],
    );
    expect(evalL3OneGhost.isUnlocked).toBe(false);

    const evalL3TwoGhosts = evaluateRoom(
      level3,
      { plateId: "plate-c", breakers: [] },
      computeGhostOccupancyMap(level3, [ghost1L3, ghost2L3], 2400),
      2400,
      [ghost1L3, ghost2L3],
    );
    expect(evalL3TwoGhosts.isUnlocked).toBe(true);

    const level4 = getLevelById("paradox-vault");
    const trippedGhost: GhostTrack = {
      id: "ghost-1",
      label: "Ghost 1",
      color: "#38bdf8",
      spans: [
        { id: "g1-a", controlId: "plate-a", start: 2400, end: 5600 },
        { id: "g1-s", controlId: "safety-breaker", start: 1000, end: 5200 },
      ],
    };
    const evalL4Tripped = evaluateRoom(
      level4,
      { plateId: "plate-b", breakers: [] },
      computeGhostOccupancyMap(level4, [trippedGhost], 3200),
      3200,
      [trippedGhost],
    );
    expect(evalL4Tripped.isBarrierTripped).toBe(true);
    expect(evalL4Tripped.isUnlocked).toBe(false);

    const alignedGhost: GhostTrack = {
      ...trippedGhost,
      spans: [
        { id: "g1-a", controlId: "plate-a", start: 2400, end: 5600 },
        { id: "g1-s", controlId: "safety-breaker", start: 2600, end: 5200 },
      ],
    };
    const evalL4Outside = evaluateRoom(
      level4,
      { plateId: "plate-b", breakers: [] },
      computeGhostOccupancyMap(level4, [alignedGhost], 1200),
      1200,
      [alignedGhost],
    );
    expect(evalL4Outside.isSecurityWindowOpen).toBe(false);
    expect(evalL4Outside.isUnlocked).toBe(false);

    const evalL4Solved = evaluateRoom(
      level4,
      { plateId: "plate-b", breakers: [] },
      computeGhostOccupancyMap(level4, [alignedGhost], 3200),
      3200,
      [alignedGhost],
    );
    expect(evalL4Solved.isSecurityWindowOpen).toBe(true);
    expect(evalL4Solved.isBarrierTripped).toBe(false);
    expect(evalL4Solved.isUnlocked).toBe(true);
  });

  test("records, undoes, and redoes timeline snapshots with createUndoStack", () => {
    const stack = createTimelineUndoStack({ ghosts: [], loopNumber: 1 });
    expect(stack.canUndo()).toBe(false);
    expect(stack.canRedo()).toBe(false);

    const ghost1: GhostTrack = {
      id: "ghost-1",
      label: "Ghost 1",
      color: "#38bdf8",
      spans: [{ id: "g1-a", controlId: "plate-a", start: 400, end: 3200 }],
    };
    stack.record({ ghosts: [ghost1], loopNumber: 2 });
    expect(stack.canUndo()).toBe(true);
    expect(stack.canRedo()).toBe(false);

    const shifted = shiftGhostSpan([ghost1], "g1-a", 600);
    stack.record({ ghosts: shifted, loopNumber: 2 });

    const undoneOnce = stack.undo();
    expect(undoneOnce?.ghosts[0]?.spans[0]?.start).toBe(400);
    expect(stack.canRedo()).toBe(true);

    const undoneTwice = stack.undo();
    expect(undoneTwice?.ghosts).toEqual([]);
    expect(stack.canUndo()).toBe(false);

    const redone = stack.redo();
    expect(redone?.ghosts[0]?.spans[0]?.start).toBe(400);

    const redoneAgain = stack.redo();
    expect(redoneAgain?.ghosts[0]?.spans[0]?.start).toBe(1000);
    expect(stack.canRedo()).toBe(false);
  });

  test("shifts, resizes, clamps, deletes spans and builds waterfall items", () => {
    const level = getLevelById("twin-plates");
    const finalized = finalizeRecordingSpans(
      [],
      { "plate-a": { id: "live-1", start: 200 } },
      400,
      "ghost-1",
      level,
    );
    const spawned = spawnGhostTrack([], finalized);
    expect(spawned).not.toBeNull();
    const ghosts = spawned?.nextGhosts ?? [];
    const spanId = ghosts[0]?.spans[0]?.id ?? "";

    const moved = shiftGhostSpan(ghosts, spanId, 1000);
    expect(moved[0]?.spans[0]?.start).toBe(1200);

    const extended = resizeGhostSpan(moved, spanId, 10000);
    expect(extended[0]?.spans[0]?.end).toBe(LOOP_DURATION_MS);

    const shortened = resizeGhostSpan(extended, spanId, -10000);
    expect(
      (shortened[0]?.spans[0]?.end ?? 0) - (shortened[0]?.spans[0]?.start ?? 0),
    ).toBe(MIN_SPAN_MS);

    const editable = flattenGhostEditableSpans(moved, level);
    const firstEditable = editable[0];
    expect(firstEditable).toBeDefined();
    if (!firstEditable) return;
    const reapplied = applyEditableSpansToGhosts(moved, [
      { ...firstEditable, start: 2000, end: 4400 },
    ]);
    expect(reapplied[0]?.spans[0]?.start).toBe(2000);
    expect(reapplied[0]?.spans[0]?.end).toBe(4400);

    const waterfall = buildTimelineWaterfall(
      level,
      2,
      2400,
      [],
      { "plate-b": { id: "p-b", start: 1800 } },
      reapplied,
    );
    expect(waterfall.items).toHaveLength(2);
    expect(waterfall.items[0]?.children).toHaveLength(1);
    expect(waterfall.items[1]?.children?.[0]?.start).toBe(2000);
    expect(waterfall.items[1]?.children?.[0]?.duration).toBe(2400);

    const afterDelete = removeGhostSpan(reapplied, spanId);
    expect(afterDelete).toHaveLength(0);
    expect(PUZZLE_LEVELS).toHaveLength(4);
  });

  test("preserves ongoing Present holds across loop wrap and detects clamped no-op edits", () => {
    let seq = 0;
    const wrapped = wrapPresentOpenSpans(
      { plateId: "plate-a", breakers: ["breaker-alpha"] },
      {
        "plate-a": { id: "open-a", start: 6000 },
        "breaker-alpha": { id: "open-zero", start: LOOP_DURATION_MS },
      },
      (controlId) => `reopen-${controlId}-${++seq}`,
    );

    expect(wrapped.closedSpans).toEqual([
      {
        id: "open-a",
        controlId: "plate-a",
        start: 6000,
        end: LOOP_DURATION_MS,
      },
    ]);
    expect(wrapped.reopenedSpans["plate-a"]).toEqual({
      id: "reopen-plate-a-1",
      start: 0,
    });
    expect(wrapped.reopenedSpans["breaker-alpha"]).toEqual({
      id: "reopen-breaker-alpha-2",
      start: 0,
    });

    const ghostAtZero: GhostTrack[] = [
      {
        id: "ghost-1",
        label: "Ghost 1",
        color: "#38bdf8",
        spans: [
          { id: "g1-a", controlId: "plate-a", start: 0, end: MIN_SPAN_MS },
        ],
      },
    ];
    expect(
      areGhostsEqual(ghostAtZero, shiftGhostSpan(ghostAtZero, "g1-a", -200)),
    ).toBe(true);
    expect(
      areGhostsEqual(ghostAtZero, resizeGhostSpan(ghostAtZero, "g1-a", -200)),
    ).toBe(true);
    expect(
      areGhostsEqual(ghostAtZero, shiftGhostSpan(ghostAtZero, "g1-a", 200)),
    ).toBe(false);
  });

  test("deduplicates spans across repeated 8s wraps and clamps late waterfall windows within the loop", () => {
    const level = getLevelById("twin-plates");
    let seq = 0;
    const present = { plateId: "plate-a" as const, breakers: [] };

    const wrap1 = wrapPresentOpenSpans(
      present,
      { "plate-a": { id: "open-0", start: 6000 } },
      (controlId) => `reopen-${controlId}-${++seq}`,
      [],
    );
    expect(wrap1.completedSpans).toEqual([
      { id: "open-0", controlId: "plate-a", start: 6000, end: 8000 },
    ]);

    const wrap2 = wrapPresentOpenSpans(
      present,
      wrap1.reopenedSpans,
      (controlId) => `reopen-${controlId}-${++seq}`,
      wrap1.completedSpans,
    );
    expect(wrap2.completedSpans).toHaveLength(1);
    expect(wrap2.completedSpans[0]).toMatchObject({
      controlId: "plate-a",
      start: 0,
      end: LOOP_DURATION_MS,
    });

    const wrap3 = wrapPresentOpenSpans(
      present,
      wrap2.reopenedSpans,
      (controlId) => `reopen-${controlId}-${++seq}`,
      wrap2.completedSpans,
    );
    expect(wrap3.completedSpans).toHaveLength(1);
    expect(wrap3.completedSpans[0]).toMatchObject({
      controlId: "plate-a",
      start: 0,
      end: LOOP_DURATION_MS,
    });

    const finalized = finalizeRecordingSpans(
      wrap3.completedSpans,
      wrap3.reopenedSpans,
      2000,
      "ghost-1",
      level,
    );
    expect(finalized).toHaveLength(1);
    expect(finalized[0]).toMatchObject({
      controlId: "plate-a",
      start: 0,
      end: LOOP_DURATION_MS,
    });

    const merged = mergeRecordedSpans([
      { id: "s1", controlId: "plate-a", start: 0, end: 8000 },
      { id: "s2", controlId: "plate-a", start: 0, end: 8000 },
      { id: "s3", controlId: "plate-b", start: 7800, end: 8400 },
    ]);
    expect(merged).toHaveLength(2);
    expect(merged[1]).toMatchObject({
      controlId: "plate-b",
      start: 7800,
      end: LOOP_DURATION_MS,
    });

    const lateGhost: GhostTrack = {
      id: "ghost-1",
      label: "Ghost 1",
      color: "#38bdf8",
      spans: [{ id: "g1-late", controlId: "plate-a", start: 7800, end: 8000 }],
    };
    const waterfall = buildTimelineWaterfall(
      level,
      2,
      7950,
      [{ id: "p-late", controlId: "plate-b", start: 7800, end: 8000 }],
      { "plate-a": { id: "p-open", start: 7900 } },
      [lateGhost],
    );
    expect(waterfall.meta["p-late"]?.windowLabel).toBe("7.8s–8.0s");
    expect(waterfall.meta["g1-late"]?.windowLabel).toBe("7.8s–8.0s");
    for (const root of waterfall.items) {
      expect(root.start + root.duration).toBeLessThanOrEqual(LOOP_DURATION_MS);
      for (const child of root.children ?? []) {
        expect(child.start + child.duration).toBeLessThanOrEqual(
          LOOP_DURATION_MS,
        );
      }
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
