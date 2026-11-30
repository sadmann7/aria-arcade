"use client";

import type { ChangeDetails, SpansReason } from "@ui-sdk/core";
import type { ObservedChange } from "@ui-sdk/react/observe";

import { announce, prepareAnnouncements } from "@ui-sdk/core";
import { createSelectController } from "@ui-sdk/react/select";
import { createWaterfallController } from "@ui-sdk/react/waterfall";
import * as React from "react";

import { useGhostReplay } from "@/hooks/time-loop/use-ghost-replay";
import { useLoopClock } from "@/hooks/time-loop/use-loop-clock";
import { usePresentRecording } from "@/hooks/time-loop/use-present-recording";
import { useTimeLoopShortcuts } from "@/hooks/time-loop/use-time-loop-shortcuts";
import {
  getTimeLoopAgent,
  hasWebMcp,
  registerTimeLoopAgent,
} from "@/lib/time-loop/agent";
import { type ChronoAudio, createChronoAudio } from "@/lib/time-loop/audio";
import {
  applyPresentControlChange,
  cloneTimelineSnapshot,
  createTimelineUndoStack,
  emptyPresentOccupancy,
  evaluateRoom,
  formatCollision,
  isPresentOnControl,
  nextGhostSlot,
  spawnGhostTrack,
  type TelemetryEntry,
  type TimelineSnapshot,
} from "@/lib/time-loop/engine";
import {
  type ControlId,
  emptyGhostOccupancy,
  formatSeconds,
  getControlByLabel,
  getControlSpec,
  getLevelById,
  GHOST_LABELS,
  type GhostId,
  type GhostOccupancy,
  isLevelId,
  type LevelId,
  LOOP_DURATION_MS,
  type PresentOccupancy,
  PUZZLE_LEVELS,
  type PuzzleLevel,
  type VaultControlSpec,
} from "@/lib/time-loop/levels";
import {
  applyEditableSpansToGhosts,
  areGhostsEqual,
  type EditableSpanItem,
  finalizeRecordingSpans,
  type GhostTrack,
  pickNextSelectedSpan,
  removeGhostSpan,
  removeGhostTrack,
  resizeGhostSpan,
  shiftGhostSpan,
} from "@/lib/time-loop/spans";

import { ChronoWaterfall } from "./chrono-waterfall";
import { KeyHints } from "./key-hints";
import { LoopTransport } from "./loop-transport";
import { TemporalTelemetry } from "./temporal-telemetry";
import { TimeLoopHeader } from "./time-loop-header";
import { VaultChamber } from "./vault-chamber";

function subscribeToNothing() {
  return () => {};
}

type PendingFocusTarget =
  | { kind: "span-or-row"; rowId: string }
  | { kind: "rewind"; fallbackRowId: string }
  | { kind: "solved" };

function announceGhostTransition(
  ghostId: GhostId,
  control: VaultControlSpec,
  isActive: boolean,
) {
  announce(
    `${GHOST_LABELS[ghostId]} ${isActive ? "on" : "left"} ${control.label}.`,
  );
}

function getFocusRecovery(
  restoredGhosts: GhostTrack[],
  nextRowId: string,
): PendingFocusTarget | null {
  const activeElement = document.activeElement;
  if (!(activeElement instanceof HTMLElement)) return null;

  const clearGhostId = activeElement
    .closest<HTMLElement>("[data-clear-ghost]")
    ?.getAttribute("data-clear-ghost");
  if (clearGhostId) {
    return restoredGhosts.some((ghost) => ghost.id === clearGhostId)
      ? null
      : { kind: "rewind", fallbackRowId: nextRowId };
  }

  const barSpanId = activeElement
    .closest<HTMLElement>('[data-slot="timeline-spans-bar"]')
    ?.getAttribute("data-span-id");
  if (barSpanId) {
    return restoredGhosts.some((ghost) =>
      ghost.spans.some((span) => span.id === barSpanId),
    )
      ? null
      : { kind: "span-or-row", rowId: nextRowId };
  }

  const rowValue = activeElement
    .closest<HTMLElement>('[data-slot="waterfall-row"][data-row-value]')
    ?.getAttribute("data-row-value");
  if (!rowValue || rowValue.startsWith("present-")) return null;
  const rowStillExists = restoredGhosts.some(
    (ghost) =>
      ghost.id === rowValue || ghost.spans.some((span) => span.id === rowValue),
  );
  return rowStillExists ? null : { kind: "span-or-row", rowId: nextRowId };
}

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
  const [ghostOccupancy, setGhostOccupancy] =
    React.useState<GhostOccupancy>(emptyGhostOccupancy);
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
  const solvedActionRef = React.useRef<HTMLButtonElement | null>(null);
  const audioRef = React.useRef<ChronoAudio | null>(null);
  const seqRef = React.useRef(0);
  const recordedBySubscribeRef = React.useRef(false);
  const paradoxTimerRef = React.useRef<number | null>(null);
  const prevUnlockedRef = React.useRef(false);
  const loopTimeRef = React.useRef(0);

  const recording = usePresentRecording();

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

  const hasRecordedPresentActions =
    recording.completed.length > 0 ||
    Object.values(recording.open).some(Boolean);
  const hasProgress =
    ghosts.length > 0 ||
    hasRecordedPresentActions ||
    present.plateId !== null ||
    present.breakers.length > 0 ||
    isSolved;
  const hasSelectedGhostSpan = ghosts.some((ghost) =>
    ghost.spans.some((span) => span.id === selectedRowId),
  );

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

  function updateGhostOccupancy(next: GhostOccupancy) {
    liveRef.current.ghostOccupancy = next;
    setGhostOccupancy(next);
  }

  function updateGhostsOnControl(controlId: ControlId, ghostIds: GhostId[]) {
    updateGhostOccupancy({
      ...liveRef.current.ghostOccupancy,
      [controlId]: ghostIds,
    });
  }

  function updateSelectedRowId(nextRowId: string | null) {
    liveRef.current.selectedRowId = nextRowId;
    setSelectedRowId(nextRowId);
  }

  function getAudio(): ChronoAudio {
    audioRef.current ??= createChronoAudio();
    return audioRef.current;
  }

  function playSound(play: (audio: ChronoAudio) => void) {
    if (liveRef.current.isSoundEnabled) play(getAudio());
  }

  function nextId(prefix: string): string {
    seqRef.current += 1;
    return `${prefix}-${seqRef.current}`;
  }

  function pushTelemetry(entry: Omit<TelemetryEntry, "id">) {
    setTelemetry((previous) =>
      [{ ...entry, id: nextId("tel") }, ...previous].slice(0, 14),
    );
  }

  function triggerParadox(controlId: ControlId, message: string) {
    setParadox({ controlId, message });
    playSound((audio) => audio.playParadoxSpark());
    announce(message, { priority: "assertive" });
    if (paradoxTimerRef.current !== null) {
      window.clearTimeout(paradoxTimerRef.current);
    }
    paradoxTimerRef.current = window.setTimeout(() => {
      setParadox(null);
      paradoxTimerRef.current = null;
    }, 2400);
  }

  function onGhostCollision(
    ghostId: GhostId,
    control: VaultControlSpec,
    timeMs: number,
  ) {
    pushTelemetry({
      timeMs,
      actor: ghostId,
      actorLabel: GHOST_LABELS[ghostId],
      controlId: control.id,
      controlLabel: control.label,
      active: true,
      source: "agent",
      isParadox: true,
    });
    triggerParadox(control.id, formatCollision(ghostId, control.label));
  }

  const replay = useGhostReplay({
    readPresent: () => liveRef.current.present,
    readGhostOccupancy: () => liveRef.current.ghostOccupancy,
    readLoopTime: () => loopTimeRef.current,
    onOccupancyChange: updateGhostsOnControl,
    onCollision: onGhostCollision,
    onGhostRelease: (ghostId, control) =>
      announceGhostTransition(ghostId, control, false),
  });

  function syncGhosts(nextGhosts: GhostTrack[] = liveRef.current.ghosts) {
    replay.syncGhostsAtTime(
      loopTimeRef.current,
      nextGhosts,
      liveRef.current.level,
      { isEdit: true },
    );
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

  function commitTimeline(nextSnapshot: TimelineSnapshot) {
    const cloned = cloneTimelineSnapshot(nextSnapshot);
    undoStack.record(cloned);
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
    const focusRecovery = getFocusRecovery(cloned.ghosts, nextRowId);

    replay.restart(liveRef.current.ghostOccupancy);
    updateGhosts(cloned.ghosts);
    updateLoopNumber(cloned.loopNumber);
    if (!stillHasSelected) {
      updateSelectedRowId(nextRowId);
    }
    if (focusRecovery?.kind === "span-or-row") {
      focusAfterSpanRemoval(focusRecovery.rowId, cloned.ghosts);
    } else if (focusRecovery) {
      setFocusRequest({ id: nextId("focus"), target: focusRecovery });
    }
    playSound((audio) => audio.playSpanTick());
    announce(label);
    syncGhosts(cloned.ghosts);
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

    const pendingGhost =
      source === "agent" ? replay.getPendingGhost(controlId) : null;
    if (pendingGhost) {
      if (pendingGhost.isStale) {
        cancel();
        return;
      }
      updateGhostsOnControl(controlId, pendingGhost.ghosts);
      setControlSources((previous) => ({ ...previous, [controlId]: "agent" }));
      playSound((audio) =>
        control.kind === "plate"
          ? audio.playPlateToggle(nextActive, true)
          : audio.playBreakerFlip(nextActive, true),
      );
      if (!pendingGhost.isQuiet) {
        announceGhostTransition(pendingGhost.actor, control, nextActive);
      }
      return;
    }

    const activeGhostsHere = current.ghostOccupancy[controlId] ?? [];
    const holdingGhost = activeGhostsHere[0];
    const isPresentHere = isPresentOnControl(current.present, controlId);
    if (holdingGhost && !isPresentHere) {
      cancel();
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
      triggerParadox(
        controlId,
        `Temporal paradox: ${GHOST_LABELS[holdingGhost]} occupies ${control.label}.`,
      );
      return;
    }

    const staysHeldByGhost = !nextActive && holdingGhost !== undefined;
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
    setControlSources((previous) => ({ ...previous, [controlId]: source }));

    const nowMs = loopTimeRef.current;
    if (autoReleasedPlate) {
      recording.record(autoReleasedPlate, false, nowMs);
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

    recording.record(controlId, nextActive, nowMs);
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

    playSound((audio) =>
      control.kind === "plate"
        ? audio.playPlateToggle(nextActive, false)
        : audio.playBreakerFlip(nextActive, false),
    );

    if (holdingGhost && staysHeldByGhost) {
      announce(
        `Stepped off ${control.label}; still held by ${GHOST_LABELS[holdingGhost]}.`,
      );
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
    const { completed, open } = recording.read();
    const recordedSpans = finalizeRecordingSpans(
      completed,
      open,
      loopTimeRef.current,
      nextGhostSlot(current.ghosts),
      current.level,
    );

    replay.restart();
    recording.clear();
    updateLoopTimeMs(0);
    updatePresent(emptyPresentOccupancy());
    updateGhostOccupancy(emptyGhostOccupancy());
    setControlSources({});
    setParadox(null);
    updateIsSolved(false);
    updateIsPlaying(true);
    playSound((audio) => audio.playRewindSweep());

    const result = spawnGhostTrack(current.ghosts, recordedSpans);
    if (!result) {
      announce(
        "Rewound to 0.0s. Engage a plate or breaker before rewinding to spawn a Ghost.",
      );
      return;
    }

    commitTimeline({
      ghosts: result.nextGhosts,
      loopNumber: current.loopNumber + 1,
    });
    setExpanded((previous) =>
      Array.from(new Set([...previous, "present-loop", result.spawned.id])),
    );
    const firstSpan = result.spawned.spans[0];
    if (firstSpan) {
      updateSelectedRowId(firstSpan.id);
    }

    const actionCount = result.spawned.spans.length;
    announce(
      `Rewound to 0.0s. ${result.spawned.label} ${result.replaced ? "replaced" : "spawned"} with ${actionCount} ${actionCount === 1 ? "action" : "actions"}.`,
    );
  }

  function resetChamber(nextLevelId: LevelId) {
    recoverFocusFromSolvedBanner();
    replay.restart();
    recording.clear();
    prevUnlockedRef.current = false;
    undoStack.reset({ ghosts: [], loopNumber: 1 });

    updateLevel(getLevelById(nextLevelId));
    updateIsSolved(false);
    updateIsPlaying(true);
    updateLoopTimeMs(0);
    updateLoopNumber(1);
    updateGhosts([]);
    updatePresent(emptyPresentOccupancy());
    updateGhostOccupancy(emptyGhostOccupancy());
    setControlSources({});
    setTelemetry([]);
    setParadox(null);
    updateSelectedRowId("present-loop");
    setExpanded(["present-loop", "ghost-1", "ghost-2"]);
  }

  function onResetRoom() {
    resetChamber(liveRef.current.level.id);
    playSound((audio) => audio.playRewindSweep());
    announce(`Reset ${liveRef.current.level.name}.`);
  }

  function onSelectLevel(nextValue: string | null) {
    if (!isLevelId(nextValue)) return;
    const target = getLevelById(nextValue);
    resetChamber(target.id);
    announce(`Loaded ${target.selectLabel}.`);
  }

  function commitGhostEdit(nextGhosts: GhostTrack[]) {
    commitTimeline({
      ghosts: nextGhosts,
      loopNumber: liveRef.current.loopNumber,
    });
    playSound((audio) => audio.playSpanTick());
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

    const previousSelected = current.selectedRowId;
    commitGhostEdit(nextGhosts);

    if (wasSelectedRemoved || details.reason === "remove-press") {
      const nextRowId = pickNextSelectedSpan(
        nextGhosts,
        previousSelected ?? undefined,
      );
      updateSelectedRowId(nextRowId);
      if (details.reason === "remove-press") {
        focusAfterSpanRemoval(nextRowId, nextGhosts);
      }
    }
    syncGhosts(nextGhosts);
  }

  function editSelectedSpan(
    edit: (ghosts: GhostTrack[], spanId: string) => GhostTrack[],
    message: string,
  ) {
    const current = liveRef.current;
    if (!current.selectedRowId) return null;
    const nextGhosts = edit(current.ghosts, current.selectedRowId);
    if (areGhostsEqual(current.ghosts, nextGhosts)) return null;
    commitGhostEdit(nextGhosts);
    announce(message);
    syncGhosts(nextGhosts);
    return nextGhosts;
  }

  function onShiftSelected(deltaMs: number) {
    editSelectedSpan(
      (current, spanId) => shiftGhostSpan(current, spanId, deltaMs),
      `Shifted span ${deltaMs < 0 ? "earlier" : "later"} by ${formatSeconds(Math.abs(deltaMs))}.`,
    );
  }

  function onResizeSelected(deltaEndMs: number) {
    editSelectedSpan(
      (current, spanId) => resizeGhostSpan(current, spanId, deltaEndMs),
      `${deltaEndMs < 0 ? "Shortened" : "Extended"} span by ${formatSeconds(Math.abs(deltaEndMs))}.`,
    );
  }

  function onRemoveSelected() {
    const removedId = liveRef.current.selectedRowId ?? undefined;
    const nextGhosts = editSelectedSpan(removeGhostSpan, "Removed Ghost span.");
    if (nextGhosts) {
      updateSelectedRowId(pickNextSelectedSpan(nextGhosts, removedId));
    }
  }

  function onClearGhost(ghostId: GhostId) {
    const current = liveRef.current;
    const nextGhosts = removeGhostTrack(current.ghosts, ghostId);
    if (areGhostsEqual(current.ghosts, nextGhosts)) return;
    const activeEl = document.activeElement;
    const shouldRecoverFocus =
      activeEl instanceof HTMLElement &&
      Boolean(activeEl.closest(`[data-clear-ghost="${ghostId}"]`));
    commitGhostEdit(nextGhosts);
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
    announce(`Cleared ${GHOST_LABELS[ghostId]} from the timeline.`);
    syncGhosts(nextGhosts);
  }

  function onExitVault() {
    if (!evaluation.isUnlocked || isSolved) return;
    updateIsSolved(true);
    updateIsPlaying(false);
    setSolvedLevels((previous) =>
      previous.includes(level.id) ? previous : [...previous, level.id],
    );
    setFocusRequest({ id: nextId("focus"), target: { kind: "solved" } });
    playSound((audio) => audio.playVaultClear());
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

  function onPlayingChange(nextPlaying: boolean) {
    if (liveRef.current.isSolved) return;
    updateIsPlaying(nextPlaying);
    announce(nextPlaying ? "Loop playing." : "Loop paused.");
  }

  function onSoundChange(nextEnabled: boolean) {
    updateIsSoundEnabled(nextEnabled);
    announce(nextEnabled ? "Sound enabled." : "Sound muted.");
  }

  React.useEffect(() => {
    if (!focusRequest) return;
    const { target } = focusRequest;
    if (target.kind === "solved") {
      solvedActionRef.current?.focus();
      return;
    }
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
      unregister();
      audioRef.current?.dispose();
      audioRef.current = null;
      if (paradoxTimerRef.current !== null) {
        window.clearTimeout(paradoxTimerRef.current);
      }
    };
  }, []);

  const onObservedChange = React.useEffectEvent((change: ObservedChange) => {
    if (change.key !== "pressed" && change.key !== "checked") return;
    if (typeof change.value !== "boolean") return;

    const control = getControlByLabel(liveRef.current.level, change.label);
    if (!control) return;

    const pendingGhost =
      change.source === "agent" ? replay.getPendingGhost(control.id) : null;
    if (pendingGhost) {
      if (pendingGhost.isStale) return;
      pushTelemetry({
        timeMs: loopTimeRef.current,
        actor: pendingGhost.actor,
        actorLabel: GHOST_LABELS[pendingGhost.actor],
        controlId: control.id,
        controlLabel: control.label,
        active: change.value,
        source: change.source,
      });
      return;
    }

    if (change.source === "programmatic") return;
    recordedBySubscribeRef.current = true;
    recording.record(control.id, change.value, loopTimeRef.current);
    pushTelemetry({
      timeMs: loopTimeRef.current,
      actor: "present",
      actorLabel: change.source === "agent" ? "External Agent" : "Present",
      controlId: control.id,
      controlLabel: control.label,
      active: change.value,
      source: change.source,
    });
  });

  React.useEffect(
    () => getTimeLoopAgent().subscribe((change) => onObservedChange(change)),
    [],
  );

  useLoopClock({
    isRunning: isPlaying && !isSolved,
    onFrame: (deltaMs) => {
      let nextTime = loopTimeRef.current + deltaMs;
      if (nextTime >= LOOP_DURATION_MS) {
        recording.wrap(liveRef.current.present);
        nextTime %= LOOP_DURATION_MS;
      }
      updateLoopTimeMs(nextTime);
      replay.syncGhostsAtTime(
        nextTime,
        liveRef.current.ghosts,
        liveRef.current.level,
      );
    },
  });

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

  useTimeLoopShortcuts({
    isPopupOpen: () =>
      chamberSelectController.isOpen() ||
      document.querySelector('[data-slot="select-content"][data-open]') !==
        null,
    isSolved,
    hasSelectedGhostSpan,
    onUndo,
    onRedo,
    onRewind: onRewindAndSpawnGhost,
    onTogglePlay: () => onPlayingChange(!liveRef.current.isPlaying),
    onEscape: () => setParadox(null),
    onShiftSelected,
    onResizeSelected,
  });

  return (
    <main className="relative isolate flex min-h-dvh flex-col gap-3.5 overflow-x-clip px-4 pt-4 pb-5 sm:px-6">
      <TimeLoopHeader
        selectController={chamberSelectController}
        levelId={levelId}
        solvedLevels={solvedLevels}
        loopNumber={loopNumber}
        loopTimeMs={loopTimeMs}
        ghostCount={ghosts.length}
        onSelectLevel={onSelectLevel}
      />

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
              solvedActionRef={solvedActionRef}
              onControlChange={onControlChange}
              onExitVault={onExitVault}
              onNextLevel={onNextLevel}
              onReplayLevel={() => resetChamber(level.id)}
            />

            <LoopTransport
              level={level}
              loopTimeMs={loopTimeMs}
              isPlaying={isPlaying}
              isSolved={isSolved}
              isSoundEnabled={isSoundEnabled}
              canUndo={undoStack.canUndo()}
              canRedo={undoStack.canRedo()}
              hasProgress={hasProgress}
              rewindButtonRef={rewindButtonRef}
              onPlayingChange={onPlayingChange}
              onSoundChange={onSoundChange}
              onRewind={onRewindAndSpawnGhost}
              onUndo={onUndo}
              onRedo={onRedo}
              onResetRoom={onResetRoom}
            />
          </div>

          <TemporalTelemetry
            level={level}
            loopNumber={loopNumber}
            present={present}
            ghosts={ghosts}
            telemetry={telemetry}
            onClearGhost={onClearGhost}
          />
        </div>

        <ChronoWaterfall
          level={level}
          controller={waterfallController}
          loopNumber={loopNumber}
          loopTimeMs={loopTimeMs}
          presentCompleted={recording.completed}
          presentOpen={recording.open}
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

      <KeyHints isWebMcp={isWebMcp} />
    </main>
  );
}
