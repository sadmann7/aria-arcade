"use client";

import type { ChangeDetails, SpansReason } from "@ui-sdk/core";
import type { ObservedChange } from "@ui-sdk/react/observe";

import { announce, matchesShortcut, prepareAnnouncements } from "@ui-sdk/core";
import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import {
  createSelectController,
  Select,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/react/select";
import { Toggle } from "@ui-sdk/react/toggle";
import { createWaterfallController } from "@ui-sdk/react/waterfall";
import Link from "next/link";
import * as React from "react";

import {
  getGhostAgent,
  getTimeLoopAgent,
  hasWebMcp,
  registerTimeLoopAgent,
} from "@/lib/time-loop/agent";
import { type ChronoAudio, createChronoAudio } from "@/lib/time-loop/audio";
import {
  type ActorId,
  applyEditableSpansToGhosts,
  applyPresentControlChange,
  areGhostsEqual,
  cloneTimelineSnapshot,
  type ControlId,
  createTimelineUndoStack,
  type EditableSpanItem,
  emptyPresentOccupancy,
  evaluateRoom,
  finalizeRecordingSpans,
  formatSeconds,
  getActiveGhostsForControl,
  getControlByLabel,
  getControlSpec,
  getLevelById,
  type GhostId,
  type GhostTrack,
  isPresentOnControl,
  type LevelId,
  LOOP_DURATION_MS,
  MAX_GHOSTS,
  mergeRecordedSpans,
  MIN_SPAN_MS,
  pickNextSelectedSpan,
  type PresentOccupancy,
  PUZZLE_LEVELS,
  type PuzzleLevel,
  type RecordedSpan,
  removeGhostSpan,
  removeGhostTrack,
  resizeGhostSpan,
  shiftGhostSpan,
  snapTime,
  SPAN_STEP_MS,
  spawnGhostTrack,
  type TelemetryEntry,
  type TimelineSnapshot,
  wrapPresentOpenSpans,
} from "@/lib/time-loop/engine";

import { ChronoWaterfall } from "./chrono-waterfall";
import { VaultChamber } from "./vault-chamber";

type OpenSpanMap = Partial<Record<ControlId, { id: string; start: number }>>;

const LEVEL_SELECT_ITEMS = PUZZLE_LEVELS.map((level) => ({
  value: level.id,
  label: level.selectLabel,
}));

const KEY_HINTS = [
  { key: "R", cap: "R", hint: "Rewind & spawn ghost" },
  { key: "Space", cap: "Space", hint: "Play / pause loop" },
  { key: "Control Z", cap: "Ctrl+Z", hint: "Undo / Redo timeline" },
  { key: "Brackets", cap: "[ ]", hint: "Nudge selected span" },
  { key: "Arrow keys", cap: "↑ ↓ ← →", hint: "Chrono timeline" },
];

function emptyGhostOccupancy(): Record<ControlId, GhostId[]> {
  return {
    "plate-a": [],
    "plate-b": [],
    "plate-c": [],
    "breaker-alpha": [],
    "safety-breaker": [],
  };
}

function cloneGhostOccupancy(
  source: Record<ControlId, GhostId[]>,
): Record<ControlId, GhostId[]> {
  return {
    "plate-a": [...source["plate-a"]],
    "plate-b": [...source["plate-b"]],
    "plate-c": [...source["plate-c"]],
    "breaker-alpha": [...source["breaker-alpha"]],
    "safety-breaker": [...source["safety-breaker"]],
  };
}

function sameGhostIds(left: GhostId[], right: GhostId[]): boolean {
  if (left.length !== right.length) return false;
  for (let index = 0; index < left.length; index++) {
    if (left[index] !== right[index]) return false;
  }
  return true;
}

function isInteractiveTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return Boolean(
    target.closest(
      'button, a, input, textarea, select, [role="button"], [role="switch"], [role="combobox"], [role="listbox"], [role="option"], [role="gridcell"], [role="row"], [data-slot="timeline-spans-bar"], [contenteditable="true"]',
    ),
  );
}

function isShortcutBlockedTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return Boolean(
    target.closest(
      'input, textarea, select, [contenteditable="true"], [role="combobox"], [role="listbox"], [role="option"]',
    ),
  );
}

function isTreegridTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return Boolean(target.closest('[role="treegrid"]'));
}

function subscribeToNothing() {
  return () => {};
}

interface PendingGhostAction {
  epoch: number;
  signal: AbortSignal;
  controlId: ControlId;
  ghosts: GhostId[];
  actor: GhostId;
  active: boolean;
}

type PendingFocusTarget =
  | { kind: "span-or-row"; rowId: string }
  | { kind: "rewind"; fallbackRowId: string };

export function TimeLoop() {
  const [levelId, setLevelId] = React.useState<LevelId>("twin-plates");
  const [solvedLevels, setSolvedLevels] = React.useState<LevelId[]>([]);
  const [isSolved, setIsSolved] = React.useState(false);
  const [isPlaying, setIsPlaying] = React.useState(true);
  const [isSoundEnabled, setIsSoundEnabled] = React.useState(true);
  const [loopTimeMs, setLoopTimeMs] = React.useState(0);
  const [loopNumber, setLoopNumber] = React.useState(1);
  const [ghosts, setGhosts] = React.useState<GhostTrack[]>([]);
  const [present, setPresent] = React.useState<PresentOccupancy>(
    emptyPresentOccupancy,
  );
  const [presentCompleted, setPresentCompleted] = React.useState<
    RecordedSpan[]
  >([]);
  const [presentOpen, setPresentOpen] = React.useState<OpenSpanMap>({});
  const [ghostOccupancy, setGhostOccupancy] =
    React.useState<Record<ControlId, GhostId[]>>(emptyGhostOccupancy);
  const [controlSources, setControlSources] = React.useState<
    Partial<Record<ControlId, string>>
  >({});
  const [telemetry, setTelemetry] = React.useState<TelemetryEntry[]>([]);
  const [paradox, setParadox] = React.useState<{
    controlId: ControlId;
    message: string;
  } | null>(null);
  const [selectedRowId, setSelectedRowId] = React.useState<string | null>(
    "present-loop",
  );
  const [expanded, setExpanded] = React.useState<string[]>([
    "present-loop",
    "ghost-1",
    "ghost-2",
  ]);
  const [undoFlags, setUndoFlags] = React.useState({
    canUndo: false,
    canRedo: false,
  });
  const [focusRequest, setFocusRequest] = React.useState<{
    id: string;
    target: PendingFocusTarget;
  } | null>(null);

  const [undoStack] = React.useState(() =>
    createTimelineUndoStack({ ghosts: [], loopNumber: 1 }),
  );
  const [chamberSelectController] = React.useState(() =>
    createSelectController<LevelId>(),
  );
  const [waterfallController] = React.useState(createWaterfallController);

  const rewindButtonRef = React.useRef<HTMLButtonElement | null>(null);
  const audioRef = React.useRef<ChronoAudio | null>(null);
  const appliedGhostsRef = React.useRef<Record<ControlId, GhostId[]>>(
    emptyGhostOccupancy(),
  );
  const pendingGhostActionRef = React.useRef<PendingGhostAction | null>(null);
  const ghostQueueRef = React.useRef<Promise<void>>(Promise.resolve());
  const replayEpochRef = React.useRef(0);
  const replayAbortRef = React.useRef<AbortController | null>(null);
  const seqRef = React.useRef(0);
  const recordedBySubscribeRef = React.useRef(false);
  const paradoxTimerRef = React.useRef<number | null>(null);
  const prevUnlockedRef = React.useRef(false);
  const loopTimeRef = React.useRef(0);
  const presentCompletedRef = React.useRef<RecordedSpan[]>([]);
  const presentOpenRef = React.useRef<OpenSpanMap>({});

  const level = getLevelById(levelId);
  const levelIndex = PUZZLE_LEVELS.findIndex((item) => item.id === level.id);
  const hasNextLevel = levelIndex >= 0 && levelIndex < PUZZLE_LEVELS.length - 1;
  const evaluation = evaluateRoom(
    level,
    present,
    ghostOccupancy,
    loopTimeMs,
    ghosts,
  );

  const hasOpenSpans = Object.values(presentOpen).some(Boolean);
  const hasRecordedPresentActions = presentCompleted.length > 0 || hasOpenSpans;
  const hasProgress =
    ghosts.length > 0 ||
    hasRecordedPresentActions ||
    present.plateId !== null ||
    present.breakers.length > 0 ||
    isSolved;

  const isWebMcp = React.useSyncExternalStore(
    subscribeToNothing,
    hasWebMcp,
    () => false,
  );

  const liveRef = React.useRef({
    level,
    isPlaying,
    isSolved,
    isSoundEnabled,
    loopTimeMs,
    loopNumber,
    ghosts,
    present,
    ghostOccupancy,
    selectedRowId,
  });

  function updateLevel(nextLevel: PuzzleLevel) {
    liveRef.current.level = nextLevel;
    setLevelId(nextLevel.id);
  }

  function updateIsPlaying(nextPlaying: boolean) {
    liveRef.current.isPlaying = nextPlaying;
    setIsPlaying(nextPlaying);
  }

  function updateIsSolved(nextSolved: boolean) {
    liveRef.current.isSolved = nextSolved;
    setIsSolved(nextSolved);
  }

  function updateIsSoundEnabled(nextEnabled: boolean) {
    liveRef.current.isSoundEnabled = nextEnabled;
    setIsSoundEnabled(nextEnabled);
  }

  function updateLoopTimeMs(nextTimeMs: number) {
    loopTimeRef.current = nextTimeMs;
    liveRef.current.loopTimeMs = nextTimeMs;
    setLoopTimeMs(nextTimeMs);
  }

  function updateLoopNumber(nextLoopNumber: number) {
    liveRef.current.loopNumber = nextLoopNumber;
    setLoopNumber(nextLoopNumber);
  }

  function updateGhosts(nextGhosts: GhostTrack[]) {
    liveRef.current.ghosts = nextGhosts;
    setGhosts(nextGhosts);
  }

  function updatePresent(nextPresent: PresentOccupancy) {
    liveRef.current.present = nextPresent;
    setPresent(nextPresent);
  }

  function updateGhostOccupancy(
    nextOrUpdater:
      | Record<ControlId, GhostId[]>
      | ((
          previous: Record<ControlId, GhostId[]>,
        ) => Record<ControlId, GhostId[]>),
  ) {
    const next =
      typeof nextOrUpdater === "function"
        ? nextOrUpdater(liveRef.current.ghostOccupancy)
        : nextOrUpdater;
    liveRef.current.ghostOccupancy = next;
    setGhostOccupancy(next);
  }

  function updateSelectedRowId(nextRowId: string | null) {
    liveRef.current.selectedRowId = nextRowId;
    setSelectedRowId(nextRowId);
  }

  function getAudio(): ChronoAudio {
    audioRef.current ??= createChronoAudio();
    return audioRef.current;
  }

  function nextId(prefix: string): string {
    seqRef.current += 1;
    return `${prefix}-${seqRef.current}`;
  }

  function syncUndoFlags() {
    setUndoFlags({
      canUndo: undoStack.canUndo(),
      canRedo: undoStack.canRedo(),
    });
  }

  function pushTelemetry(entry: Omit<TelemetryEntry, "id">) {
    setTelemetry((previous) =>
      [{ ...entry, id: nextId("tel") }, ...previous].slice(0, 14),
    );
  }

  function triggerParadox(controlId: ControlId, message: string) {
    setParadox({ controlId, message });
    if (liveRef.current.isSoundEnabled) {
      getAudio().playParadoxSpark();
    }
    announce(message, { priority: "assertive" });
    if (paradoxTimerRef.current !== null) {
      window.clearTimeout(paradoxTimerRef.current);
    }
    paradoxTimerRef.current = window.setTimeout(() => {
      setParadox(null);
      paradoxTimerRef.current = null;
    }, 2400);
  }

  function bumpReplayEpoch() {
    replayEpochRef.current += 1;
    replayAbortRef.current?.abort();
    replayAbortRef.current = new AbortController();
  }

  function focusAfterSpanRemoval(
    nextRowId: string,
    nextGhosts: GhostTrack[] = liveRef.current.ghosts,
  ) {
    const parentGhost = nextGhosts.find((ghost) =>
      ghost.spans.some((span) => span.id === nextRowId),
    );
    if (parentGhost) {
      setExpanded((previous) =>
        previous.includes(parentGhost.id)
          ? previous
          : [...previous, parentGhost.id],
      );
    }
    setFocusRequest({
      id: nextId("focus"),
      target: { kind: "span-or-row", rowId: nextRowId },
    });
  }

  function recordPresentTransition(
    controlId: ControlId,
    active: boolean,
    timeMs: number,
  ) {
    const clampedTime = Math.max(0, Math.min(LOOP_DURATION_MS, timeMs));
    if (active) {
      if (presentOpenRef.current[controlId]) return;
      const nextOpen: OpenSpanMap = {
        ...presentOpenRef.current,
        [controlId]: {
          id: nextId(`present-${controlId}`),
          start: snapTime(clampedTime),
        },
      };
      presentOpenRef.current = nextOpen;
      setPresentOpen(nextOpen);
      return;
    }

    const open = presentOpenRef.current[controlId];
    if (!open) return;
    const nextOpen: OpenSpanMap = { ...presentOpenRef.current };
    delete nextOpen[controlId];
    presentOpenRef.current = nextOpen;
    setPresentOpen(nextOpen);

    const closedEnd = Math.min(
      LOOP_DURATION_MS,
      Math.max(open.start + MIN_SPAN_MS, snapTime(clampedTime)),
    );
    const nextCompleted = mergeRecordedSpans([
      ...presentCompletedRef.current,
      {
        id: open.id,
        controlId,
        start: open.start,
        end: closedEnd,
      },
    ]);
    presentCompletedRef.current = nextCompleted;
    setPresentCompleted(nextCompleted);
  }

  function syncGhostsAtTime(
    timeMs: number,
    targetGhosts?: GhostTrack[],
    targetLevel = liveRef.current.level,
  ) {
    const activeGhostTracks = targetGhosts ?? liveRef.current.ghosts;
    const currentPresent = liveRef.current.present;
    const ghostAgent = getGhostAgent();
    const epoch = replayEpochRef.current;
    replayAbortRef.current ??= new AbortController();
    const epochSignal = replayAbortRef.current.signal;

    for (const control of targetLevel.controls) {
      const desired = getActiveGhostsForControl(
        activeGhostTracks,
        control.id,
        timeMs,
      );
      const applied = appliedGhostsRef.current[control.id] ?? [];
      if (sameGhostIds(desired, applied)) continue;

      appliedGhostsRef.current[control.id] = desired;
      const wasGhostActive = applied.length > 0;
      const willBeGhostActive = desired.length > 0;
      const actor: GhostId = willBeGhostActive
        ? (desired[0] ?? "ghost-1")
        : (applied[0] ?? "ghost-1");
      const actorLabel = actor === "ghost-2" ? "Ghost 2" : "Ghost 1";
      const isPresentHere = isPresentOnControl(currentPresent, control.id);

      if (willBeGhostActive && !wasGhostActive && isPresentHere) {
        const message = `Temporal paradox: ${actorLabel} collided with Present Self on ${control.label}.`;
        updateGhostOccupancy((previous) => ({
          ...previous,
          [control.id]: desired,
        }));
        pushTelemetry({
          timeMs,
          actor,
          actorLabel,
          controlId: control.id,
          controlLabel: control.label,
          active: true,
          source: "agent",
          isParadox: true,
        });
        triggerParadox(control.id, message);
        continue;
      }

      if (willBeGhostActive !== wasGhostActive && !isPresentHere) {
        ghostQueueRef.current = ghostQueueRef.current
          .then(async () => {
            if (replayEpochRef.current !== epoch || epochSignal.aborted) return;

            if (isPresentOnControl(liveRef.current.present, control.id)) {
              updateGhostOccupancy((previous) => ({
                ...previous,
                [control.id]: desired,
              }));
              if (willBeGhostActive) {
                const message = `Temporal paradox: ${actorLabel} collided with Present Self on ${control.label}.`;
                pushTelemetry({
                  timeMs: loopTimeRef.current,
                  actor,
                  actorLabel,
                  controlId: control.id,
                  controlLabel: control.label,
                  active: true,
                  source: "agent",
                  isParadox: true,
                });
                triggerParadox(control.id, message);
              }
              return;
            }

            pendingGhostActionRef.current = {
              epoch,
              signal: epochSignal,
              controlId: control.id,
              ghosts: desired,
              actor,
              active: willBeGhostActive,
            };
            try {
              await ghostAgent.act(
                {
                  steps: [
                    {
                      ref: control.label,
                      action:
                        control.kind === "plate" ? "setPressed" : "setChecked",
                      args: [willBeGhostActive],
                    },
                  ],
                },
                { signal: epochSignal },
              );
            } finally {
              if (
                pendingGhostActionRef.current?.epoch === epoch &&
                pendingGhostActionRef.current?.controlId === control.id
              ) {
                pendingGhostActionRef.current = null;
              }
              if (replayEpochRef.current === epoch && !epochSignal.aborted) {
                const presentNow = isPresentOnControl(
                  liveRef.current.present,
                  control.id,
                );
                const prevGhosts = liveRef.current.ghostOccupancy[control.id];
                if (!sameGhostIds(prevGhosts, desired)) {
                  updateGhostOccupancy((previous) => ({
                    ...previous,
                    [control.id]: desired,
                  }));
                  if (presentNow && willBeGhostActive) {
                    const message = `Temporal paradox: ${actorLabel} collided with Present Self on ${control.label}.`;
                    pushTelemetry({
                      timeMs: loopTimeRef.current,
                      actor,
                      actorLabel,
                      controlId: control.id,
                      controlLabel: control.label,
                      active: true,
                      source: "agent",
                      isParadox: true,
                    });
                    triggerParadox(control.id, message);
                  }
                }
              }
            }
          })
          .catch(() => {});
        continue;
      }

      updateGhostOccupancy((previous) => ({
        ...previous,
        [control.id]: desired,
      }));
    }
  }

  function commitTimeline(nextSnapshot: TimelineSnapshot) {
    const cloned = cloneTimelineSnapshot(nextSnapshot);
    undoStack.record(cloned);
    syncUndoFlags();
    updateGhosts(cloned.ghosts);
    updateLoopNumber(cloned.loopNumber);
  }

  function applyRestoredTimeline(restored: TimelineSnapshot, label: string) {
    const cloned = cloneTimelineSnapshot(restored);
    const currentSelected = liveRef.current.selectedRowId;
    const stillHasSelected =
      currentSelected === "present-loop" ||
      cloned.ghosts.some(
        (ghost) =>
          ghost.id === currentSelected ||
          ghost.spans.some((span) => span.id === currentSelected),
      );
    const nextRowId =
      stillHasSelected && currentSelected
        ? currentSelected
        : pickNextSelectedSpan(cloned.ghosts);

    const activeElement = document.activeElement;
    let focusRecovery: PendingFocusTarget | null = null;
    if (activeElement instanceof HTMLElement) {
      const clearButton =
        activeElement.closest<HTMLElement>("[data-clear-ghost]");
      const clearGhostId = clearButton?.getAttribute("data-clear-ghost");
      if (
        clearGhostId &&
        !cloned.ghosts.some((ghost) => ghost.id === clearGhostId)
      ) {
        focusRecovery = { kind: "rewind", fallbackRowId: nextRowId };
      } else {
        const bar = activeElement.closest<HTMLElement>(
          '[data-slot="timeline-spans-bar"]',
        );
        const barSpanId = bar?.getAttribute("data-span-id");
        if (
          barSpanId &&
          !cloned.ghosts.some((ghost) =>
            ghost.spans.some((span) => span.id === barSpanId),
          )
        ) {
          focusRecovery = { kind: "span-or-row", rowId: nextRowId };
        } else {
          const row = activeElement.closest<HTMLElement>(
            '[data-slot="waterfall-row"][data-row-value]',
          );
          const rowValue = row?.getAttribute("data-row-value");
          const rowStillExists =
            rowValue === "present-loop" ||
            Boolean(rowValue?.startsWith("present-")) ||
            cloned.ghosts.some(
              (ghost) =>
                ghost.id === rowValue ||
                ghost.spans.some((span) => span.id === rowValue),
            );
          if (rowValue && !rowStillExists) {
            focusRecovery = { kind: "span-or-row", rowId: nextRowId };
          }
        }
      }
    }

    bumpReplayEpoch();
    appliedGhostsRef.current = cloneGhostOccupancy(
      liveRef.current.ghostOccupancy,
    );
    updateGhosts(cloned.ghosts);
    updateLoopNumber(cloned.loopNumber);
    if (!stillHasSelected) {
      updateSelectedRowId(nextRowId);
    }
    syncUndoFlags();
    if (focusRecovery) {
      if (focusRecovery.kind === "rewind") {
        setFocusRequest({ id: nextId("focus"), target: focusRecovery });
      } else {
        focusAfterSpanRemoval(focusRecovery.rowId, cloned.ghosts);
      }
    }
    if (liveRef.current.isSoundEnabled) {
      getAudio().playSpanTick();
    }
    announce(label);
    syncGhostsAtTime(loopTimeRef.current, cloned.ghosts, liveRef.current.level);
  }

  function onUndo() {
    const previous = undoStack.undo();
    if (!previous) return;
    applyRestoredTimeline(previous, "Undid timeline change.");
  }

  function onRedo() {
    const next = undoStack.redo();
    if (!next) return;
    applyRestoredTimeline(next, "Redid timeline change.");
  }

  function onControlChange(
    controlId: ControlId,
    nextActive: boolean,
    source: string,
    cancel: () => void,
  ) {
    const current = liveRef.current;
    const control = getControlSpec(current.level, controlId);
    if (!control) return;

    const pendingGhost = pendingGhostActionRef.current;
    if (
      source === "agent" &&
      pendingGhost &&
      pendingGhost.controlId === controlId
    ) {
      if (
        pendingGhost.epoch !== replayEpochRef.current ||
        pendingGhost.signal.aborted
      ) {
        cancel();
        return;
      }
      updateGhostOccupancy((previous) => ({
        ...previous,
        [controlId]: pendingGhost.ghosts,
      }));
      setControlSources((previous) => ({
        ...previous,
        [controlId]: "agent",
      }));
      if (current.isSoundEnabled) {
        if (control.kind === "plate") {
          getAudio().playPlateToggle(nextActive, true);
        } else {
          getAudio().playBreakerFlip(nextActive, true);
        }
      }
      return;
    }

    const activeGhostsHere = current.ghostOccupancy[controlId] ?? [];
    const isPresentHere = isPresentOnControl(current.present, controlId);
    if (activeGhostsHere.length > 0 && !isPresentHere) {
      cancel();
      const ghostLabel =
        activeGhostsHere[0] === "ghost-2" ? "Ghost 2" : "Ghost 1";
      const message = `Temporal paradox: ${ghostLabel} occupies ${control.label}.`;
      pushTelemetry({
        timeMs: loopTimeRef.current,
        actor: "present",
        actorLabel: "Present",
        controlId,
        controlLabel: control.label,
        active: nextActive,
        source,
        isParadox: true,
      });
      triggerParadox(controlId, message);
      return;
    }

    const staysHeldByGhost = !nextActive && activeGhostsHere.length > 0;
    if (staysHeldByGhost) {
      cancel();
    }

    const { next, autoReleasedPlate } = applyPresentControlChange(
      current.present,
      current.level,
      controlId,
      nextActive,
    );
    updatePresent(next);
    setControlSources((previous) => ({
      ...previous,
      [controlId]: source,
    }));

    const nowMs = loopTimeRef.current;
    if (autoReleasedPlate) {
      recordPresentTransition(autoReleasedPlate, false, nowMs);
      const releasedControl = getControlSpec(current.level, autoReleasedPlate);
      if (releasedControl) {
        pushTelemetry({
          timeMs: nowMs,
          actor: "present",
          actorLabel: "Present",
          controlId: autoReleasedPlate,
          controlLabel: releasedControl.label,
          active: false,
          source,
        });
      }
    }

    recordPresentTransition(controlId, nextActive, nowMs);
    recordedBySubscribeRef.current = false;
    queueMicrotask(() => {
      if (!recordedBySubscribeRef.current) {
        pushTelemetry({
          timeMs: nowMs,
          actor: "present",
          actorLabel: "Present",
          controlId,
          controlLabel: control.label,
          active: nextActive,
          source,
        });
      }
    });

    if (current.isSoundEnabled) {
      if (control.kind === "plate") {
        getAudio().playPlateToggle(nextActive, false);
      } else {
        getAudio().playBreakerFlip(nextActive, false);
      }
    }

    if (staysHeldByGhost) {
      const ghostLabel =
        activeGhostsHere[0] === "ghost-2" ? "Ghost 2" : "Ghost 1";
      announce(`Stepped off ${control.label}; still held by ${ghostLabel}.`);
    } else {
      announce(`${control.label} ${nextActive ? "engaged" : "released"}.`);
    }
  }

  function recoverFocusFromSolvedBanner() {
    if (
      document.activeElement instanceof HTMLElement &&
      document.activeElement.closest("[data-solved-banner]")
    ) {
      rewindButtonRef.current?.focus();
    }
  }

  function onRewindAndSpawnGhost() {
    recoverFocusFromSolvedBanner();
    const current = liveRef.current;
    const targetGhostId: GhostId = current.ghosts.some(
      (ghost) => ghost.id === "ghost-1",
    )
      ? "ghost-2"
      : "ghost-1";

    const recordedSpans = finalizeRecordingSpans(
      presentCompletedRef.current,
      presentOpenRef.current,
      loopTimeRef.current,
      targetGhostId,
      current.level,
    );

    bumpReplayEpoch();
    appliedGhostsRef.current = emptyGhostOccupancy();
    presentCompletedRef.current = [];
    presentOpenRef.current = {};

    updateLoopTimeMs(0);
    updatePresent(emptyPresentOccupancy());
    setPresentCompleted([]);
    setPresentOpen({});
    updateGhostOccupancy(emptyGhostOccupancy());
    setControlSources({});
    setParadox(null);
    updateIsSolved(false);
    updateIsPlaying(true);

    if (current.isSoundEnabled) {
      getAudio().playRewindSweep();
    }

    if (recordedSpans.length === 0) {
      announce(
        "Rewound to 0.0s. Engage a plate or breaker before rewinding to spawn a Ghost.",
      );
      return;
    }

    const result = spawnGhostTrack(current.ghosts, recordedSpans);
    if (!result) return;

    const nextLoopNumber = current.loopNumber + 1;
    commitTimeline({
      ghosts: result.nextGhosts,
      loopNumber: nextLoopNumber,
    });
    setExpanded((previous) =>
      Array.from(new Set([...previous, "present-loop", result.spawned.id])),
    );
    const firstSpan = result.spawned.spans[0];
    if (firstSpan) {
      updateSelectedRowId(firstSpan.id);
    }

    announce(
      `Rewound to 0.0s. ${result.spawned.label} spawned with ${result.spawned.spans.length} ${result.spawned.spans.length === 1 ? "action" : "actions"}.`,
    );
  }

  function resetChamber(nextLevelId: LevelId) {
    recoverFocusFromSolvedBanner();
    const nextLevel = getLevelById(nextLevelId);
    bumpReplayEpoch();
    appliedGhostsRef.current = emptyGhostOccupancy();
    presentCompletedRef.current = [];
    presentOpenRef.current = {};
    prevUnlockedRef.current = false;

    undoStack.reset({ ghosts: [], loopNumber: 1 });
    syncUndoFlags();

    updateLevel(nextLevel);
    updateIsSolved(false);
    updateIsPlaying(true);
    updateLoopTimeMs(0);
    updateLoopNumber(1);
    updateGhosts([]);
    updatePresent(emptyPresentOccupancy());
    setPresentCompleted([]);
    setPresentOpen({});
    updateGhostOccupancy(emptyGhostOccupancy());
    setControlSources({});
    setTelemetry([]);
    setParadox(null);
    updateSelectedRowId("present-loop");
    setExpanded(["present-loop", "ghost-1", "ghost-2"]);
  }

  function onResetRoom() {
    resetChamber(liveRef.current.level.id);
    if (liveRef.current.isSoundEnabled) {
      getAudio().playRewindSweep();
    }
    announce(`Reset ${liveRef.current.level.name}.`);
  }

  function onSelectLevel(nextValue: string | null) {
    if (
      nextValue !== "twin-plates" &&
      nextValue !== "airlock-relay" &&
      nextValue !== "chrono-triad" &&
      nextValue !== "paradox-vault"
    ) {
      return;
    }
    const target = getLevelById(nextValue);
    resetChamber(target.id);
    announce(`Loaded ${target.selectLabel}.`);
  }

  function onEditableSpansChange(
    nextEditable: EditableSpanItem[],
    details: ChangeDetails<SpansReason>,
  ) {
    const current = liveRef.current;
    const nextGhosts = applyEditableSpansToGhosts(current.ghosts, nextEditable);
    if (areGhostsEqual(current.ghosts, nextGhosts)) {
      details.cancel();
      return;
    }

    const wasSelectedRemoved =
      current.selectedRowId !== null &&
      current.ghosts.some((ghost) =>
        ghost.spans.some((span) => span.id === current.selectedRowId),
      ) &&
      !nextGhosts.some((ghost) =>
        ghost.spans.some((span) => span.id === current.selectedRowId),
      );

    commitTimeline({ ghosts: nextGhosts, loopNumber: current.loopNumber });

    if (wasSelectedRemoved || details.reason === "remove-press") {
      const nextRowId = pickNextSelectedSpan(
        nextGhosts,
        current.selectedRowId ?? undefined,
      );
      updateSelectedRowId(nextRowId);
      if (details.reason === "remove-press") {
        focusAfterSpanRemoval(nextRowId, nextGhosts);
      }
    }

    if (current.isSoundEnabled) {
      getAudio().playSpanTick();
    }
    syncGhostsAtTime(loopTimeRef.current, nextGhosts, current.level);
  }

  function onShiftSelected(deltaMs: number) {
    const current = liveRef.current;
    if (!current.selectedRowId) return;
    const nextGhosts = shiftGhostSpan(
      current.ghosts,
      current.selectedRowId,
      deltaMs,
    );
    if (areGhostsEqual(current.ghosts, nextGhosts)) return;
    commitTimeline({ ghosts: nextGhosts, loopNumber: current.loopNumber });
    if (current.isSoundEnabled) {
      getAudio().playSpanTick();
    }
    announce(
      `Shifted span ${deltaMs < 0 ? "earlier" : "later"} by ${formatSeconds(Math.abs(deltaMs))}.`,
    );
    syncGhostsAtTime(loopTimeRef.current, nextGhosts, current.level);
  }

  function onResizeSelected(deltaEndMs: number) {
    const current = liveRef.current;
    if (!current.selectedRowId) return;
    const nextGhosts = resizeGhostSpan(
      current.ghosts,
      current.selectedRowId,
      deltaEndMs,
    );
    if (areGhostsEqual(current.ghosts, nextGhosts)) return;
    commitTimeline({ ghosts: nextGhosts, loopNumber: current.loopNumber });
    if (current.isSoundEnabled) {
      getAudio().playSpanTick();
    }
    announce(
      `${deltaEndMs < 0 ? "Shortened" : "Extended"} span by ${formatSeconds(Math.abs(deltaEndMs))}.`,
    );
    syncGhostsAtTime(loopTimeRef.current, nextGhosts, current.level);
  }

  function onRemoveSelected() {
    const current = liveRef.current;
    if (!current.selectedRowId) return;
    const nextGhosts = removeGhostSpan(current.ghosts, current.selectedRowId);
    if (areGhostsEqual(current.ghosts, nextGhosts)) return;
    commitTimeline({ ghosts: nextGhosts, loopNumber: current.loopNumber });
    const nextRowId = pickNextSelectedSpan(nextGhosts, current.selectedRowId);
    updateSelectedRowId(nextRowId);
    if (current.isSoundEnabled) {
      getAudio().playSpanTick();
    }
    announce("Removed Ghost span.");
    syncGhostsAtTime(loopTimeRef.current, nextGhosts, current.level);
  }

  function onClearGhost(ghostId: GhostId) {
    const current = liveRef.current;
    const nextGhosts = removeGhostTrack(current.ghosts, ghostId);
    if (areGhostsEqual(current.ghosts, nextGhosts)) return;
    const activeEl = document.activeElement;
    const shouldRecoverFocus =
      activeEl instanceof HTMLElement &&
      Boolean(activeEl.closest(`[data-clear-ghost="${ghostId}"]`));
    commitTimeline({ ghosts: nextGhosts, loopNumber: current.loopNumber });
    const clearedGhost = current.ghosts.find((ghost) => ghost.id === ghostId);
    const ownedSelected =
      current.selectedRowId === ghostId ||
      Boolean(
        clearedGhost?.spans.some((span) => span.id === current.selectedRowId),
      );
    const nextRowId = pickNextSelectedSpan(nextGhosts);
    if (ownedSelected) {
      updateSelectedRowId(nextRowId);
    }
    if (shouldRecoverFocus) {
      setFocusRequest({
        id: nextId("focus"),
        target: { kind: "rewind", fallbackRowId: nextRowId },
      });
    }
    if (current.isSoundEnabled) {
      getAudio().playSpanTick();
    }
    announce(
      `Cleared ${ghostId === "ghost-1" ? "Ghost 1" : "Ghost 2"} from the timeline.`,
    );
    syncGhostsAtTime(loopTimeRef.current, nextGhosts, current.level);
  }

  function onExitVault() {
    if (!evaluation.isUnlocked || isSolved) return;
    updateIsSolved(true);
    updateIsPlaying(false);
    setSolvedLevels((previous) =>
      previous.includes(level.id) ? previous : [...previous, level.id],
    );
    if (isSoundEnabled) {
      getAudio().playVaultClear();
    }
    announce(
      `Chamber ${level.code} ${level.name} cleared on Loop ${loopNumber}!`,
      { priority: "assertive" },
    );
  }

  function onNextLevel() {
    const nextLevel = PUZZLE_LEVELS[levelIndex + 1];
    if (!nextLevel) return;
    resetChamber(nextLevel.id);
    announce(`Loaded ${nextLevel.selectLabel}.`);
  }

  const actionsRef = React.useRef({
    onUndo,
    onRedo,
    onRewindAndSpawnGhost,
    onShiftSelected,
    onResizeSelected,
    syncGhostsAtTime,
    recordPresentTransition,
    pushTelemetry,
    nextId,
    updateLoopTimeMs,
    updateIsPlaying,
  });

  React.useEffect(() => {
    actionsRef.current = {
      onUndo,
      onRedo,
      onRewindAndSpawnGhost,
      onShiftSelected,
      onResizeSelected,
      syncGhostsAtTime,
      recordPresentTransition,
      pushTelemetry,
      nextId,
      updateLoopTimeMs,
      updateIsPlaying,
    };
  });

  React.useEffect(() => {
    if (!focusRequest) return;
    const { target } = focusRequest;
    if (target.kind === "rewind") {
      if (rewindButtonRef.current) {
        rewindButtonRef.current.focus();
        return;
      }
      waterfallController.reveal(target.fallbackRowId);
      return;
    }

    const bar = document.querySelector<HTMLElement>(
      `[data-slot="timeline-spans-bar"][data-span-id="${target.rowId}"]`,
    );
    if (bar) {
      bar.focus();
      return;
    }
    waterfallController.reveal(target.rowId);
    queueMicrotask(() => {
      const active = document.activeElement;
      if (!active || active === document.body) {
        waterfallController.focus("present-loop");
      }
    });
  }, [focusRequest, waterfallController]);

  React.useEffect(() => {
    prepareAnnouncements(document);
    const unregister = registerTimeLoopAgent();
    return () => {
      replayEpochRef.current += 1;
      replayAbortRef.current?.abort();
      replayAbortRef.current = null;
      unregister();
      audioRef.current?.dispose();
      audioRef.current = null;
      if (paradoxTimerRef.current !== null) {
        window.clearTimeout(paradoxTimerRef.current);
      }
    };
  }, []);

  React.useEffect(() => {
    const agent = getTimeLoopAgent();
    const stop = agent.subscribe((change: ObservedChange) => {
      if (change.key !== "pressed" && change.key !== "checked") return;
      if (typeof change.value !== "boolean") return;

      const current = liveRef.current;
      const control = getControlByLabel(current.level, change.label);
      if (!control) return;

      const pendingGhost = pendingGhostActionRef.current;
      if (
        change.source === "agent" &&
        pendingGhost &&
        pendingGhost.controlId === control.id
      ) {
        if (
          pendingGhost.epoch !== replayEpochRef.current ||
          pendingGhost.signal.aborted
        ) {
          return;
        }
        const ghostId: GhostId = pendingGhost.actor;
        actionsRef.current.pushTelemetry({
          timeMs: loopTimeRef.current,
          actor: ghostId,
          actorLabel: ghostId === "ghost-1" ? "Ghost 1" : "Ghost 2",
          controlId: control.id,
          controlLabel: control.label,
          active: change.value,
          source: change.source,
        });
        return;
      }

      if (change.source !== "programmatic") {
        recordedBySubscribeRef.current = true;
        actionsRef.current.recordPresentTransition(
          control.id,
          change.value,
          loopTimeRef.current,
        );
        const actor: ActorId = "present";
        actionsRef.current.pushTelemetry({
          timeMs: loopTimeRef.current,
          actor,
          actorLabel: change.source === "agent" ? "External Agent" : "Present",
          controlId: control.id,
          controlLabel: control.label,
          active: change.value,
          source: change.source,
        });
      }
    });
    return stop;
  }, []);

  React.useEffect(() => {
    if (!isPlaying || isSolved) return;

    let frameId = 0;
    let lastStamp = performance.now();

    function step(now: number) {
      const delta = Math.min(80, Math.max(0, now - lastStamp));
      lastStamp = now;

      let nextTime = loopTimeRef.current + delta;
      if (nextTime >= LOOP_DURATION_MS) {
        const { closedSpans, completedSpans, reopenedSpans } =
          wrapPresentOpenSpans(
            liveRef.current.present,
            presentOpenRef.current,
            (controlId) => actionsRef.current.nextId(`present-${controlId}`),
            presentCompletedRef.current,
          );
        if (closedSpans.length > 0) {
          presentCompletedRef.current = completedSpans;
          setPresentCompleted(completedSpans);
        }
        presentOpenRef.current = reopenedSpans;
        setPresentOpen(reopenedSpans);
        nextTime %= LOOP_DURATION_MS;
      }

      actionsRef.current.updateLoopTimeMs(nextTime);
      actionsRef.current.syncGhostsAtTime(nextTime);

      frameId = window.requestAnimationFrame(step);
    }

    frameId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(frameId);
  }, [isPlaying, isSolved]);

  React.useEffect(() => {
    if (evaluation.isUnlocked && !prevUnlockedRef.current && !isSolved) {
      if (liveRef.current.isSoundEnabled) {
        audioRef.current ??= createChronoAudio();
        audioRef.current.playVaultUnlock();
      }
      announce(
        "Vault Exit unlocked. Activate Vault Exit to clear the chamber.",
      );
    }
    prevUnlockedRef.current = evaluation.isUnlocked;
  }, [evaluation.isUnlocked, isSolved]);

  React.useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented) return;
      if (isShortcutBlockedTarget(event.target)) return;
      if (
        chamberSelectController.isOpen() ||
        document.querySelector('[data-slot="select-content"][data-open]')
      ) {
        return;
      }

      if (matchesShortcut(event, "mod+shift+z")) {
        event.preventDefault();
        actionsRef.current.onRedo();
        return;
      }
      if (matchesShortcut(event, "mod+z")) {
        event.preventDefault();
        actionsRef.current.onUndo();
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey) return;

      if (event.key === "Escape") {
        setParadox(null);
        return;
      }

      if (
        (event.key === "r" || event.key === "R") &&
        !isTreegridTarget(event.target)
      ) {
        event.preventDefault();
        actionsRef.current.onRewindAndSpawnGhost();
        return;
      }

      if (
        event.key === " " &&
        !isInteractiveTarget(event.target) &&
        !liveRef.current.isSolved
      ) {
        event.preventDefault();
        const next = !liveRef.current.isPlaying;
        actionsRef.current.updateIsPlaying(next);
        announce(next ? "Loop playing." : "Loop paused.");
        return;
      }

      const current = liveRef.current;
      const isGhostSpanSelected = current.ghosts.some((ghost) =>
        ghost.spans.some((span) => span.id === current.selectedRowId),
      );
      if (!isGhostSpanSelected) return;

      if (event.key === "[") {
        event.preventDefault();
        actionsRef.current.onShiftSelected(-SPAN_STEP_MS);
      } else if (event.key === "]") {
        event.preventDefault();
        actionsRef.current.onShiftSelected(SPAN_STEP_MS);
      } else if (event.key === "{") {
        event.preventDefault();
        actionsRef.current.onResizeSelected(-SPAN_STEP_MS);
      } else if (event.key === "}") {
        event.preventDefault();
        actionsRef.current.onResizeSelected(SPAN_STEP_MS);
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [chamberSelectController]);

  const loopProgressPct = Math.min(
    100,
    Math.max(0, (loopTimeMs / LOOP_DURATION_MS) * 100),
  );
  const ghost1 = ghosts.find((ghost) => ghost.id === "ghost-1");
  const ghost2 = ghosts.find((ghost) => ghost.id === "ghost-2");

  return (
    <main className="relative isolate flex min-h-dvh flex-col gap-3.5 overflow-x-clip px-4 pt-4 pb-5 sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href="/"
            aria-label="Back to gallery"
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
              Time-Loop Ghost Co-op
            </h1>
            <p className="font-ui text-xs leading-4 text-muted-foreground">
              Cooperate with past selves replayed by agent.act() and edit Ghost
              timelines on the Waterfall
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Field className="flex items-center gap-2">
            <FieldLabel className="sr-only">Puzzle chamber</FieldLabel>
            <Select
              controller={chamberSelectController}
              items={LEVEL_SELECT_ITEMS}
              value={levelId}
              onValueChange={onSelectLevel}
            >
              <SelectTrigger className="flex min-w-[220px] items-center justify-between gap-2 rounded-control border border-border bg-card px-3 py-1.5 font-ui text-xs font-medium text-foreground hover:border-primary/50">
                <SelectValue />
                <span aria-hidden="true" className="text-muted-foreground">
                  ▾
                </span>
              </SelectTrigger>
              <SelectContent className="silk-popup z-50 min-w-[232px] p-1">
                {PUZZLE_LEVELS.map((item) => {
                  const isCleared = solvedLevels.includes(item.id);
                  return (
                    <SelectItem
                      key={item.id}
                      value={item.id}
                      label={item.selectLabel}
                      className="flex cursor-pointer items-center justify-between gap-2 rounded-control px-2.5 py-1.5 font-ui text-xs text-foreground data-highlighted:bg-primary/20 data-selected:text-primary"
                    >
                      <span>{item.selectLabel}</span>
                      <span className="flex items-center gap-1.5">
                        {isCleared && (
                          <span className="rounded-[3px] bg-emerald-500/20 px-1 py-0.5 font-mono text-[9px] text-emerald-300">
                            CLEARED
                          </span>
                        )}
                        <SelectItemIndicator>
                          <span aria-hidden="true">✓</span>
                        </SelectItemIndicator>
                      </span>
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
          </Field>

          <dl className="silk-glass flex items-center rounded-control px-1.5 py-1.5">
            <div className="flex items-baseline gap-1.5 px-2.5">
              <dt className="font-ui text-xs text-muted-foreground">Loop</dt>
              <dd className="font-mono text-sm font-semibold text-amber-300 tabular-nums">
                #{loopNumber}
              </dd>
            </div>
            <div className="flex items-baseline gap-1.5 border-l border-white/10 px-2.5">
              <dt className="font-ui text-xs text-muted-foreground">Clock</dt>
              <dd className="font-mono text-sm font-semibold text-foreground tabular-nums">
                {formatSeconds(loopTimeMs)}
              </dd>
            </div>
            <div className="flex items-baseline gap-1.5 border-l border-white/10 px-2.5">
              <dt className="font-ui text-xs text-muted-foreground">Ghosts</dt>
              <dd className="font-mono text-sm font-semibold text-sky-300 tabular-nums">
                {ghosts.length}/{MAX_GHOSTS}
              </dd>
            </div>
            <div className="flex items-baseline gap-1.5 border-l border-white/10 px-2.5">
              <dt className="font-ui text-xs text-muted-foreground">Solved</dt>
              <dd className="font-mono text-sm font-semibold text-emerald-300 tabular-nums">
                {solvedLevels.length}/{PUZZLE_LEVELS.length}
              </dd>
            </div>
          </dl>
        </div>
      </header>

      <div className="silk-stage flex flex-1 flex-col gap-3 rounded-stage p-3">
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1.65fr)_minmax(290px,1fr)]">
          <div className="flex min-w-0 flex-col gap-3">
            <VaultChamber
              level={level}
              evaluation={evaluation}
              loopTimeMs={loopTimeMs}
              loopNumber={loopNumber}
              ghostCount={ghosts.length}
              isSolved={isSolved}
              hasNextLevel={hasNextLevel}
              paradoxControlId={paradox?.controlId ?? null}
              paradoxMessage={paradox?.message ?? null}
              controlSources={controlSources}
              onControlChange={onControlChange}
              onExitVault={onExitVault}
              onNextLevel={onNextLevel}
              onReplayLevel={() => resetChamber(level.id)}
            />

            <section
              aria-label="Loop transport"
              className="silk-glass flex flex-col gap-2.5 rounded-card p-3"
            >
              <div className="flex flex-wrap items-center gap-2">
                <Toggle
                  pressed={isPlaying}
                  disabled={isSolved}
                  focusableWhenDisabled
                  onPressedChange={(pressed) => {
                    if (liveRef.current.isSolved) return;
                    updateIsPlaying(pressed);
                    announce(pressed ? "Loop playing." : "Loop paused.");
                  }}
                  className="inline-flex items-center gap-1.5 rounded-control border border-border bg-white/5 px-3 py-1.5 font-ui text-xs font-medium text-foreground hover:bg-white/10 data-disabled:cursor-not-allowed data-disabled:opacity-40 data-pressed:border-amber-400/60 data-pressed:bg-amber-400/15 data-pressed:text-amber-200"
                >
                  <span aria-hidden="true">{isPlaying ? "❚❚" : "▶"}</span>
                  Run loop
                </Toggle>

                <Button
                  ref={rewindButtonRef}
                  aria-keyshortcuts="R"
                  onClick={onRewindAndSpawnGhost}
                  className="inline-flex items-center gap-2 rounded-control border border-sky-400/60 bg-sky-400/15 px-3.5 py-1.5 font-ui text-xs font-semibold text-sky-200 hover:bg-sky-400/25"
                >
                  <span aria-hidden="true">↺</span>
                  Rewind &amp; spawn ghost
                </Button>

                <Button
                  disabled={!undoFlags.canUndo}
                  focusableWhenDisabled
                  onClick={onUndo}
                  className="rounded-control border border-border bg-white/5 px-2.5 py-1.5 font-ui text-xs font-medium text-foreground hover:bg-white/10 data-disabled:cursor-not-allowed data-disabled:opacity-40"
                >
                  Undo
                </Button>

                <Button
                  disabled={!undoFlags.canRedo}
                  focusableWhenDisabled
                  onClick={onRedo}
                  className="rounded-control border border-border bg-white/5 px-2.5 py-1.5 font-ui text-xs font-medium text-foreground hover:bg-white/10 data-disabled:cursor-not-allowed data-disabled:opacity-40"
                >
                  Redo
                </Button>

                <Toggle
                  pressed={isSoundEnabled}
                  onPressedChange={(pressed) => {
                    updateIsSoundEnabled(pressed);
                    announce(pressed ? "Sound enabled." : "Sound muted.");
                  }}
                  className="rounded-control border border-border bg-white/5 px-2.5 py-1.5 font-ui text-xs font-medium text-secondary-foreground hover:bg-white/10 data-pressed:border-primary/50 data-pressed:text-foreground"
                >
                  Sound
                </Toggle>

                <Button
                  data-agent-confirm={
                    hasProgress
                      ? "Clears all recorded ghosts, timeline edits, and room progress."
                      : undefined
                  }
                  onClick={onResetRoom}
                  className="ml-auto rounded-control border border-destructive/40 bg-destructive/15 px-2.5 py-1.5 font-ui text-xs font-medium text-red-200 hover:bg-destructive/25"
                >
                  Reset room
                </Button>
              </div>

              <div className="flex items-center gap-2.5">
                <span className="font-mono text-[11px] text-amber-300 tabular-nums">
                  {formatSeconds(loopTimeMs)}
                </span>
                <div className="relative h-2 flex-1 overflow-hidden rounded-full bg-white/10">
                  {level.securityWindow && (
                    <div
                      aria-hidden="true"
                      className="absolute inset-y-0 bg-emerald-400/25"
                      style={{
                        left: `${(level.securityWindow.start / LOOP_DURATION_MS) * 100}%`,
                        width: `${((level.securityWindow.end - level.securityWindow.start) / LOOP_DURATION_MS) * 100}%`,
                      }}
                    />
                  )}
                  <div
                    aria-hidden="true"
                    className="h-full bg-gradient-to-r from-amber-400/80 via-sky-400/80 to-emerald-400/80"
                    style={{ width: `${loopProgressPct}%` }}
                  />
                </div>
                <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                  {formatSeconds(LOOP_DURATION_MS)}
                </span>
              </div>
            </section>
          </div>

          <aside
            aria-label="Temporal telemetry"
            className="silk-glass flex min-w-0 flex-col gap-3 rounded-card p-3.5"
          >
            <div>
              <h2 className="font-ui text-sm font-semibold text-foreground">
                Temporal actors
              </h2>
              <p className="mt-0.5 font-ui text-[11px] leading-4 text-muted-foreground">
                Ghosts replay through real agent.act() calls (source:
                &quot;agent&quot;), tracked separately from Present Self.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-2">
              <div className="flex items-center justify-between gap-2 rounded-control border border-amber-400/35 bg-amber-400/8 px-2.5 py-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      className="size-2 rounded-full bg-amber-300"
                    />
                    <span className="font-ui text-xs font-semibold text-amber-200">
                      Present Self · Loop #{loopNumber}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate font-mono text-[10px] text-muted-foreground">
                    {present.plateId
                      ? `Holding ${getControlSpec(level, present.plateId)?.label ?? present.plateId}`
                      : present.breakers.length > 0
                        ? `Breakers: ${present.breakers.length} on`
                        : "Recording live inputs via agent.subscribe()"}
                  </p>
                </div>
                <span className="shrink-0 rounded-[3px] border border-amber-400/40 bg-amber-400/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-200">
                  REC
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 rounded-control border border-sky-400/35 bg-sky-400/8 px-2.5 py-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      className="size-2 rounded-full bg-sky-400"
                    />
                    <span className="font-ui text-xs font-semibold text-sky-200">
                      Ghost 1
                    </span>
                  </div>
                  <p className="mt-0.5 truncate font-mono text-[10px] text-muted-foreground">
                    {ghost1
                      ? `${ghost1.spans.length} recorded ${ghost1.spans.length === 1 ? "span" : "spans"} · source: "agent"`
                      : "Rewind after Loop 1 to materialize"}
                  </p>
                </div>
                {ghost1 ? (
                  <Button
                    data-clear-ghost="ghost-1"
                    onClick={() => onClearGhost("ghost-1")}
                    className="shrink-0 rounded-control border border-sky-400/40 bg-black/30 px-2 py-1 font-mono text-[10px] text-sky-200 hover:bg-sky-400/20"
                  >
                    Clear Ghost 1
                  </Button>
                ) : (
                  <span className="font-mono text-[10px] text-muted-foreground">
                    EMPTY
                  </span>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 rounded-control border border-violet-400/35 bg-violet-400/8 px-2.5 py-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      className="size-2 rounded-full bg-violet-400"
                    />
                    <span className="font-ui text-xs font-semibold text-violet-200">
                      Ghost 2
                    </span>
                  </div>
                  <p className="mt-0.5 truncate font-mono text-[10px] text-muted-foreground">
                    {ghost2
                      ? `${ghost2.spans.length} recorded ${ghost2.spans.length === 1 ? "span" : "spans"} · source: "agent"`
                      : "Rewind a second time for 2-ghost sync"}
                  </p>
                </div>
                {ghost2 ? (
                  <Button
                    data-clear-ghost="ghost-2"
                    onClick={() => onClearGhost("ghost-2")}
                    className="shrink-0 rounded-control border border-violet-400/40 bg-black/30 px-2 py-1 font-mono text-[10px] text-violet-200 hover:bg-violet-400/20"
                  >
                    Clear Ghost 2
                  </Button>
                ) : (
                  <span className="font-mono text-[10px] text-muted-foreground">
                    EMPTY
                  </span>
                )}
              </div>
            </div>

            <div className="flex min-h-[156px] flex-1 flex-col gap-1.5 border-t border-divider pt-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-mono text-[11px] font-semibold text-secondary-foreground uppercase">
                  Live source telemetry
                </h3>
                <span className="font-mono text-[10px] text-muted-foreground">
                  agent.subscribe()
                </span>
              </div>

              <ul
                aria-label="Control source telemetry"
                className="flex max-h-[190px] flex-1 flex-col gap-1 overflow-y-auto pr-0.5 font-mono text-[11px]"
              >
                {telemetry.length === 0 ? (
                  <li className="rounded-control border border-dashed border-border px-2.5 py-3 text-center text-muted-foreground">
                    Engage Plate A or a Breaker to stream source events.
                  </li>
                ) : (
                  telemetry.map((entry) => (
                    <li
                      key={entry.id}
                      className={
                        entry.isParadox
                          ? "flex items-center justify-between gap-2 rounded-control border border-destructive/50 bg-destructive/15 px-2 py-1 text-red-200"
                          : entry.source === "agent"
                            ? entry.actor === "ghost-2"
                              ? "flex items-center justify-between gap-2 rounded-control border border-violet-400/30 bg-violet-400/10 px-2 py-1 text-violet-100"
                              : "flex items-center justify-between gap-2 rounded-control border border-sky-400/30 bg-sky-400/10 px-2 py-1 text-sky-100"
                            : "flex items-center justify-between gap-2 rounded-control border border-amber-400/25 bg-amber-400/8 px-2 py-1 text-amber-100"
                      }
                    >
                      <span className="min-w-0 truncate">
                        <span className="text-muted-foreground tabular-nums">
                          {formatSeconds(entry.timeMs)}
                        </span>{" "}
                        <span className="font-semibold">
                          {entry.actorLabel}
                        </span>{" "}
                        {entry.controlLabel}{" "}
                        {entry.isParadox
                          ? "PARADOX"
                          : entry.active
                            ? "ON"
                            : "OFF"}
                      </span>
                      <span
                        className={
                          entry.source === "agent"
                            ? entry.actor === "ghost-2"
                              ? "shrink-0 rounded-[3px] bg-violet-400/20 px-1.5 py-0.5 text-[10px] font-semibold text-violet-200"
                              : "shrink-0 rounded-[3px] bg-sky-400/20 px-1.5 py-0.5 text-[10px] font-semibold text-sky-200"
                            : "shrink-0 rounded-[3px] bg-amber-400/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-200"
                        }
                      >
                        source: &quot;{entry.source}&quot;
                      </span>
                    </li>
                  ))
                )}
              </ul>
            </div>
          </aside>
        </div>

        <ChronoWaterfall
          level={level}
          controller={waterfallController}
          loopNumber={loopNumber}
          loopTimeMs={loopTimeMs}
          presentCompleted={presentCompleted}
          presentOpen={presentOpen}
          ghosts={ghosts}
          selectedRowId={selectedRowId}
          onSelectRow={updateSelectedRowId}
          expanded={expanded}
          onExpandedChange={setExpanded}
          onEditableSpansChange={onEditableSpansChange}
          onShiftSelected={onShiftSelected}
          onResizeSelected={onResizeSelected}
          onRemoveSelected={onRemoveSelected}
        />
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
            ? "WebMCP & window.timeLoopAgent ready"
            : "window.timeLoopAgent ready"}
        </span>
      </footer>
    </main>
  );
}
