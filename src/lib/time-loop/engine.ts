import type { WaterfallData, WaterfallDataItem } from "@ui-sdk/react/waterfall";

import { createUndoStack } from "@ui-sdk/core";

export const LOOP_DURATION_MS = 8000;
export const SPAN_STEP_MS = 200;
export const MIN_SPAN_MS = 400;
export const MAX_GHOSTS = 2;
export const DEFAULT_HOLD_EXTENSION_MS = 2800;

export type LevelId =
  | "twin-plates"
  | "airlock-relay"
  | "chrono-triad"
  | "paradox-vault";

export type ControlKind = "plate" | "breaker";

export type ControlId =
  | "plate-a"
  | "plate-b"
  | "plate-c"
  | "breaker-alpha"
  | "safety-breaker";

export type GhostId = "ghost-1" | "ghost-2";

export type ActorId = "present" | GhostId;

export interface VaultControlSpec {
  id: ControlId;
  label: string;
  shortLabel: string;
  kind: ControlKind;
  subtitle: string;
  x: number;
  y: number;
}

export interface SecurityWindow {
  start: number;
  end: number;
}

export interface PuzzleLevel {
  id: LevelId;
  code: string;
  name: string;
  selectLabel: string;
  objective: string;
  hint: string;
  maxGhosts: number;
  securityWindow?: SecurityWindow;
  controls: VaultControlSpec[];
}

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

export interface TimelineSnapshot {
  ghosts: GhostTrack[];
  loopNumber: number;
}

export interface PresentOccupancy {
  plateId: ControlId | null;
  breakers: ControlId[];
}

export interface TelemetryEntry {
  id: string;
  timeMs: number;
  actor: ActorId;
  actorLabel: string;
  controlId: ControlId;
  controlLabel: string;
  active: boolean;
  source: string;
  isParadox?: boolean;
}

export interface ControlPowerState {
  controlId: ControlId;
  isPresent: boolean;
  ghosts: GhostId[];
  isEnergized: boolean;
  isPowered: boolean;
}

export interface RoomEvaluation {
  controls: Record<ControlId, ControlPowerState>;
  isRelayPowered: boolean;
  isSecurityWindowOpen: boolean;
  isBarrierTripped: boolean;
  isUnlocked: boolean;
  energizedCount: number;
  requiredCount: number;
  statusHeadline: string;
  exitRequirement: string;
}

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

export interface WaterfallRowMeta {
  kind: "present-root" | "present-span" | "ghost-root" | "ghost-span";
  actor: ActorId;
  ghostId?: GhostId;
  controlId?: ControlId;
  color: string;
  windowLabel: string;
  isLive?: boolean;
}

export const GHOST_COLORS: Record<GhostId, string> = {
  "ghost-1": "#38bdf8",
  "ghost-2": "#a78bfa",
};

export const PRESENT_COLOR = "#ffc23d";
export const UNLOCKED_COLOR = "#34d399";
export const PARADOX_COLOR = "#e5484d";

const DEFAULT_LEVEL: PuzzleLevel = {
  id: "twin-plates",
  code: "01",
  name: "Twin Pressure Plates",
  selectLabel: "01 · Twin Pressure Plates",
  objective:
    "Hold Plate A and Plate B simultaneously to energize the Vault Exit.",
  hint: "Present Self can only stand on one plate at a time. Stand on Plate A, rewind to spawn Ghost 1, then step onto Plate B while Ghost 1 holds Plate A.",
  maxGhosts: 2,
  controls: [
    {
      id: "plate-a",
      label: "Plate A",
      shortLabel: "A",
      kind: "plate",
      subtitle: "West pressure pad",
      x: 180,
      y: 120,
    },
    {
      id: "plate-b",
      label: "Plate B",
      shortLabel: "B",
      kind: "plate",
      subtitle: "East pressure pad",
      x: 420,
      y: 120,
    },
  ],
};

export const PUZZLE_LEVELS: PuzzleLevel[] = [
  DEFAULT_LEVEL,
  {
    id: "airlock-relay",
    code: "02",
    name: "Airlock Relay",
    selectLabel: "02 · Airlock Relay",
    objective:
      "Power the relay with Plate A and Breaker Alpha so Plate B goes live, then hold Plate B.",
    hint: "In Loop 1, engage Plate A and flip Breaker Alpha on, then rewind. While Ghost 1 powers the relay in Loop 2, stand on Plate B to unlock the airlock.",
    maxGhosts: 2,
    controls: [
      {
        id: "plate-a",
        label: "Plate A",
        shortLabel: "A",
        kind: "plate",
        subtitle: "Relay bus pad",
        x: 150,
        y: 96,
      },
      {
        id: "breaker-alpha",
        label: "Breaker Alpha",
        shortLabel: "α",
        kind: "breaker",
        subtitle: "Relay power switch",
        x: 300,
        y: 96,
      },
      {
        id: "plate-b",
        label: "Plate B",
        shortLabel: "B",
        kind: "plate",
        subtitle: "Aux lock pad",
        x: 450,
        y: 96,
      },
    ],
  },
  {
    id: "chrono-triad",
    code: "03",
    name: "Chrono Triad",
    selectLabel: "03 · Chrono Triad",
    objective:
      "Synchronize all three pressure plates at once using two Ghosts and Present Self.",
    hint: "Record Plate A for Ghost 1, record Plate B for Ghost 2, then hold Plate C yourself. Drag Ghost spans on the Chrono timeline if their windows miss.",
    maxGhosts: 2,
    controls: [
      {
        id: "plate-a",
        label: "Plate A",
        shortLabel: "A",
        kind: "plate",
        subtitle: "Triad node 1",
        x: 150,
        y: 108,
      },
      {
        id: "plate-b",
        label: "Plate B",
        shortLabel: "B",
        kind: "plate",
        subtitle: "Triad node 2",
        x: 300,
        y: 108,
      },
      {
        id: "plate-c",
        label: "Plate C",
        shortLabel: "C",
        kind: "plate",
        subtitle: "Triad node 3",
        x: 450,
        y: 108,
      },
    ],
  },
  {
    id: "paradox-vault",
    code: "04",
    name: "Paradox Vault",
    selectLabel: "04 · Paradox Vault",
    objective:
      "Align Plate A, Plate B, and Safety Breaker inside the 2.4s–5.6s Security Window.",
    hint: "Safety Breaker trips the barrier if armed outside 2.4s–5.6s. Record Plate A and Safety Breaker, drag or trim spans into the green window, then hold Plate B inside it.",
    maxGhosts: 2,
    securityWindow: { start: 2400, end: 5600 },
    controls: [
      {
        id: "plate-a",
        label: "Plate A",
        shortLabel: "A",
        kind: "plate",
        subtitle: "West vault pad",
        x: 150,
        y: 108,
      },
      {
        id: "safety-breaker",
        label: "Safety Breaker",
        shortLabel: "S",
        kind: "breaker",
        subtitle: "Window-gated switch",
        x: 300,
        y: 108,
      },
      {
        id: "plate-b",
        label: "Plate B",
        shortLabel: "B",
        kind: "plate",
        subtitle: "East vault pad",
        x: 450,
        y: 108,
      },
    ],
  },
];

export function getLevelById(id: LevelId): PuzzleLevel {
  return PUZZLE_LEVELS.find((level) => level.id === id) ?? DEFAULT_LEVEL;
}

export function getControlSpec(
  level: PuzzleLevel,
  controlId: ControlId,
): VaultControlSpec | undefined {
  return level.controls.find((control) => control.id === controlId);
}

export function getControlByLabel(
  level: PuzzleLevel,
  label: string | undefined,
): VaultControlSpec | undefined {
  if (!label) return undefined;
  return level.controls.find(
    (control) => control.label.toLowerCase() === label.toLowerCase(),
  );
}

export function emptyPresentOccupancy(): PresentOccupancy {
  return { plateId: null, breakers: [] };
}

export function snapTime(ms: number): number {
  const clamped = Math.max(0, Math.min(LOOP_DURATION_MS, ms));
  return Math.round(clamped / SPAN_STEP_MS) * SPAN_STEP_MS;
}

export function clampSpanBounds(
  start: number,
  end: number,
): { start: number; end: number } {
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

export function formatSeconds(ms: number): string {
  return `${(ms / 1000).toFixed(1)}s`;
}

export function formatSpanWindow(start: number, end: number): string {
  return `${formatSeconds(start)}–${formatSeconds(end)}`;
}

export function applyPresentControlChange(
  occupancy: PresentOccupancy,
  level: PuzzleLevel,
  controlId: ControlId,
  active: boolean,
): { next: PresentOccupancy; autoReleasedPlate: ControlId | null } {
  const control = getControlSpec(level, controlId);
  if (!control) {
    return { next: occupancy, autoReleasedPlate: null };
  }

  if (control.kind === "plate") {
    if (active) {
      const autoReleasedPlate =
        occupancy.plateId && occupancy.plateId !== controlId
          ? occupancy.plateId
          : null;
      return {
        next: { ...occupancy, plateId: controlId },
        autoReleasedPlate,
      };
    }
    return {
      next: {
        ...occupancy,
        plateId: occupancy.plateId === controlId ? null : occupancy.plateId,
      },
      autoReleasedPlate: null,
    };
  }

  const hasBreaker = occupancy.breakers.includes(controlId);
  if (active && !hasBreaker) {
    return {
      next: { ...occupancy, breakers: [...occupancy.breakers, controlId] },
      autoReleasedPlate: null,
    };
  }
  if (!active && hasBreaker) {
    return {
      next: {
        ...occupancy,
        breakers: occupancy.breakers.filter((id) => id !== controlId),
      },
      autoReleasedPlate: null,
    };
  }
  return { next: occupancy, autoReleasedPlate: null };
}

export function isPresentOnControl(
  occupancy: PresentOccupancy,
  controlId: ControlId,
): boolean {
  return (
    occupancy.plateId === controlId || occupancy.breakers.includes(controlId)
  );
}

export function getActiveGhostsForControl(
  ghosts: GhostTrack[],
  controlId: ControlId,
  timeMs: number,
): GhostId[] {
  const active: GhostId[] = [];
  for (const ghost of ghosts) {
    const isHolding = ghost.spans.some(
      (span) =>
        span.controlId === controlId &&
        timeMs >= span.start &&
        timeMs < span.end,
    );
    if (isHolding) {
      active.push(ghost.id);
    }
  }
  return active;
}

export function computeGhostOccupancyMap(
  level: PuzzleLevel,
  ghosts: GhostTrack[],
  timeMs: number,
): Record<ControlId, GhostId[]> {
  const map: Record<ControlId, GhostId[]> = {
    "plate-a": [],
    "plate-b": [],
    "plate-c": [],
    "breaker-alpha": [],
    "safety-breaker": [],
  };
  for (const control of level.controls) {
    map[control.id] = getActiveGhostsForControl(ghosts, control.id, timeMs);
  }
  return map;
}

export function finalizeRecordingSpans(
  completedSpans: RecordedSpan[],
  openSpans: Partial<Record<ControlId, { id: string; start: number }>>,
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
    { id: string; start: number } | undefined,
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

export function spawnGhostTrack(
  ghosts: GhostTrack[],
  spans: RecordedSpan[],
): { nextGhosts: GhostTrack[]; spawned: GhostTrack } | null {
  if (spans.length === 0) return null;
  const hasGhost1 = ghosts.some((ghost) => ghost.id === "ghost-1");
  const hasGhost2 = ghosts.some((ghost) => ghost.id === "ghost-2");

  let nextId: GhostId;
  if (!hasGhost1) {
    nextId = "ghost-1";
  } else if (!hasGhost2) {
    nextId = "ghost-2";
  } else {
    nextId = "ghost-2";
  }

  const normalizedSpans = spans.map((span, index) => ({
    ...span,
    id: `${nextId}-${span.controlId}-${index + 1}`,
  }));

  const spawned: GhostTrack = {
    id: nextId,
    label: nextId === "ghost-1" ? "Ghost 1" : "Ghost 2",
    color: GHOST_COLORS[nextId],
    spans: normalizedSpans,
  };

  const remaining = ghosts.filter((ghost) => ghost.id !== nextId);
  const nextGhosts = [...remaining, spawned].sort((a, b) =>
    a.id.localeCompare(b.id),
  );
  return { nextGhosts, spawned };
}

export function evaluateRoom(
  level: PuzzleLevel,
  present: PresentOccupancy,
  ghostOccupancy: Record<ControlId, GhostId[]>,
  timeMs: number,
  ghosts: GhostTrack[] = [],
): RoomEvaluation {
  const controls = {} as Record<ControlId, ControlPowerState>;
  const allControlIds: ControlId[] = [
    "plate-a",
    "plate-b",
    "plate-c",
    "breaker-alpha",
    "safety-breaker",
  ];

  for (const id of allControlIds) {
    const isPresent = isPresentOnControl(present, id);
    const activeGhosts = ghostOccupancy[id] ?? [];
    const isEnergized = isPresent || activeGhosts.length > 0;
    controls[id] = {
      controlId: id,
      isPresent,
      ghosts: activeGhosts,
      isEnergized,
      isPowered: isEnergized,
    };
  }

  const plateA = controls["plate-a"].isEnergized;
  const plateB = controls["plate-b"].isEnergized;
  const plateC = controls["plate-c"].isEnergized;
  const breakerAlpha = controls["breaker-alpha"].isEnergized;
  const safetyBreaker = controls["safety-breaker"].isEnergized;

  const isRelayPowered =
    level.id === "airlock-relay" ? plateA && breakerAlpha : true;
  if (level.id === "airlock-relay") {
    controls["plate-b"] = {
      ...controls["plate-b"],
      isPowered: isRelayPowered && plateB,
    };
  }

  const securityWindow = level.securityWindow;
  const isSecurityWindowOpen = securityWindow
    ? timeMs >= securityWindow.start && timeMs <= securityWindow.end
    : true;

  const hasSafetySpanOutsideWindow =
    securityWindow !== undefined &&
    ghosts.some((ghost) =>
      ghost.spans.some(
        (span) =>
          span.controlId === "safety-breaker" &&
          (span.start < securityWindow.start || span.end > securityWindow.end),
      ),
    );

  const isBarrierTripped =
    level.id === "paradox-vault" &&
    ((safetyBreaker && !isSecurityWindowOpen) || hasSafetySpanOutsideWindow);

  let isUnlocked = false;
  let energizedCount = 0;
  const requiredCount = level.controls.length;
  let statusHeadline = "";
  let exitRequirement = "";

  if (level.id === "twin-plates") {
    energizedCount = Number(plateA) + Number(plateB);
    isUnlocked = plateA && plateB;
    statusHeadline = isUnlocked
      ? "AIRLOCK UNLOCKED"
      : `${energizedCount}/${requiredCount} PLATES HELD`;
    exitRequirement = isUnlocked
      ? "Vault Exit is unlocked and ready to open."
      : "Hold both Plate A and Plate B at the same time to unlock Vault Exit.";
  } else if (level.id === "airlock-relay") {
    energizedCount =
      Number(plateA) + Number(breakerAlpha) + Number(isRelayPowered && plateB);
    isUnlocked = isRelayPowered && plateB;
    statusHeadline = isUnlocked
      ? "AIRLOCK UNLOCKED"
      : isRelayPowered
        ? "RELAY LIVE · STEP ON PLATE B"
        : `${Number(plateA) + Number(breakerAlpha)}/2 RELAY NODES`;
    exitRequirement = isUnlocked
      ? "Relay live and Plate B held. Vault Exit is unlocked."
      : isRelayPowered
        ? "Relay is live. Engage Plate B to unlock Vault Exit."
        : "Engage Plate A and Breaker Alpha together to power Plate B, then hold Plate B.";
  } else if (level.id === "chrono-triad") {
    energizedCount = Number(plateA) + Number(plateB) + Number(plateC);
    isUnlocked = plateA && plateB && plateC;
    statusHeadline = isUnlocked
      ? "TRIAD SYNCHRONIZED"
      : `${energizedCount}/${requiredCount} TRIAD NODES`;
    exitRequirement = isUnlocked
      ? "All three triad plates are synchronized. Vault Exit is unlocked."
      : "Hold Plate A, Plate B, and Plate C simultaneously using two Ghosts and Present Self.";
  } else {
    energizedCount = Number(plateA) + Number(plateB) + Number(safetyBreaker);
    isUnlocked =
      isSecurityWindowOpen &&
      !isBarrierTripped &&
      plateA &&
      plateB &&
      safetyBreaker;
    statusHeadline = isUnlocked
      ? "VAULT UNLOCKED"
      : isBarrierTripped
        ? "BARRIER TRIPPED · ALIGN BREAKER"
        : !isSecurityWindowOpen
          ? "WAIT FOR 2.4s–5.6s WINDOW"
          : `${energizedCount}/${requiredCount} NODES IN WINDOW`;
    exitRequirement = isUnlocked
      ? "All nodes aligned cleanly inside the Security Window. Vault Exit is unlocked."
      : isBarrierTripped
        ? "Safety Breaker is armed outside 2.4s–5.6s. Trim or drag its span into the green window."
        : "Hold Plate A, Plate B, and Safety Breaker simultaneously inside the 2.4s–5.6s window.";
  }

  return {
    controls,
    isRelayPowered,
    isSecurityWindowOpen,
    isBarrierTripped,
    isUnlocked,
    energizedCount,
    requiredCount,
    statusHeadline,
    exitRequirement,
  };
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

export function shiftGhostSpan(
  ghosts: GhostTrack[],
  spanId: string,
  deltaMs: number,
): GhostTrack[] {
  return ghosts.map((ghost) => ({
    ...ghost,
    spans: ghost.spans
      .map((span) => {
        if (span.id !== spanId) return span;
        const duration = Math.max(MIN_SPAN_MS, span.end - span.start);
        const nextStart = Math.max(
          0,
          Math.min(LOOP_DURATION_MS - duration, snapTime(span.start + deltaMs)),
        );
        return { ...span, start: nextStart, end: nextStart + duration };
      })
      .sort((a, b) => a.start - b.start),
  }));
}

export function resizeGhostSpan(
  ghosts: GhostTrack[],
  spanId: string,
  deltaEndMs: number,
): GhostTrack[] {
  return ghosts.map((ghost) => ({
    ...ghost,
    spans: ghost.spans
      .map((span) => {
        if (span.id !== spanId) return span;
        const minEnd = Math.min(LOOP_DURATION_MS, span.start + MIN_SPAN_MS);
        const nextEnd = Math.max(
          minEnd,
          Math.min(LOOP_DURATION_MS, snapTime(span.end + deltaEndMs)),
        );
        return { ...span, end: nextEnd };
      })
      .sort((a, b) => a.start - b.start),
  }));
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
  openSpans: Partial<Record<ControlId, { id: string; start: number }>>,
  createSpanId: (controlId: ControlId) => string,
  existingCompleted: RecordedSpan[] = [],
): {
  closedSpans: RecordedSpan[];
  completedSpans: RecordedSpan[];
  reopenedSpans: Partial<Record<ControlId, { id: string; start: number }>>;
} {
  const closedSpans: RecordedSpan[] = [];
  const openEntries = Object.entries(openSpans) as [
    ControlId,
    { id: string; start: number } | undefined,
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

  const reopenedSpans: Partial<
    Record<ControlId, { id: string; start: number }>
  > = {};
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

export function buildTimelineWaterfall(
  level: PuzzleLevel,
  loopNumber: number,
  loopTimeMs: number,
  presentCompleted: RecordedSpan[],
  presentOpen: Partial<Record<ControlId, { id: string; start: number }>>,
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
      actor: "present",
      controlId: span.controlId,
      color: PRESENT_COLOR,
      windowLabel: formatSpanWindow(start, end),
    };
  }

  const openEntries = Object.entries(presentOpen) as [
    ControlId,
    { id: string; start: number } | undefined,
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
      actor: "present",
      controlId,
      color: PRESENT_COLOR,
      windowLabel: `${formatSeconds(start)}–live`,
      isLive: true,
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
    actor: "present",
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
        actor: ghost.id,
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
      actor: ghost.id,
      ghostId: ghost.id,
      color: ghost.color,
      windowLabel: `${ghostChildren.length} ${ghostChildren.length === 1 ? "act" : "acts"}`,
    };
  }

  return { items, meta };
}

export function createTimelineUndoStack(initial: TimelineSnapshot) {
  return createUndoStack<TimelineSnapshot>(initial, { limit: 60 });
}

export function cloneTimelineSnapshot(
  snapshot: TimelineSnapshot,
): TimelineSnapshot {
  return {
    loopNumber: snapshot.loopNumber,
    ghosts: snapshot.ghosts.map((ghost) => ({
      ...ghost,
      spans: ghost.spans.map((span) => ({ ...span })),
    })),
  };
}
