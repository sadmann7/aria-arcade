import { createUndoStack } from "@ui-sdk/core";

import type { GhostTrack, RecordedSpan } from "./spans";

import {
  type ActorId,
  CONTROL_IDS,
  type ControlId,
  emptyGhostOccupancy,
  formatSpanWindow,
  getControlSpec,
  GHOST_COLORS,
  GHOST_LABELS,
  type GhostId,
  type GhostOccupancy,
  type PresentOccupancy,
  type PuzzleLevel,
} from "./levels";

export interface TimelineSnapshot {
  ghosts: GhostTrack[];
  loopNumber: number;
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
}

export interface RoomEvaluation {
  controls: Record<ControlId, ControlPowerState>;
  isRelayPowered: boolean;
  isSecurityWindowOpen: boolean;
  isBarrierTripped: boolean;
  isUnlocked: boolean;
  energizedCount: number;
  statusHeadline: string;
  exitRequirement: string;
}

export function emptyPresentOccupancy(): PresentOccupancy {
  return { plateId: null, breakers: [] };
}

export function formatCollision(ghostId: GhostId, controlLabel: string) {
  return `Temporal paradox: ${GHOST_LABELS[ghostId]} collided with Present Self on ${controlLabel}.`;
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
): GhostOccupancy {
  const map = emptyGhostOccupancy();
  for (const control of level.controls) {
    map[control.id] = getActiveGhostsForControl(ghosts, control.id, timeMs);
  }
  return map;
}

export function nextGhostSlot(ghosts: GhostTrack[]): GhostId {
  return ghosts.some((ghost) => ghost.id === "ghost-1") ? "ghost-2" : "ghost-1";
}

export function spawnGhostTrack(
  ghosts: GhostTrack[],
  spans: RecordedSpan[],
): { nextGhosts: GhostTrack[]; spawned: GhostTrack; replaced: boolean } | null {
  if (spans.length === 0) return null;
  const nextId = nextGhostSlot(ghosts);

  const spawned: GhostTrack = {
    id: nextId,
    label: GHOST_LABELS[nextId],
    color: GHOST_COLORS[nextId],
    spans: spans.map((span, index) => ({
      ...span,
      id: `${nextId}-${span.controlId}-${index + 1}`,
    })),
  };

  const remaining = ghosts.filter((ghost) => ghost.id !== nextId);
  const nextGhosts = [...remaining, spawned].sort((a, b) =>
    a.id.localeCompare(b.id),
  );
  return { nextGhosts, spawned, replaced: remaining.length < ghosts.length };
}

export function evaluateRoom(
  level: PuzzleLevel,
  present: PresentOccupancy,
  ghostOccupancy: GhostOccupancy,
  timeMs: number,
  ghosts: GhostTrack[] = [],
): RoomEvaluation {
  const controls = {} as Record<ControlId, ControlPowerState>;
  for (const id of CONTROL_IDS) {
    const isPresent = isPresentOnControl(present, id);
    const activeGhosts = ghostOccupancy[id] ?? [];
    controls[id] = {
      controlId: id,
      isPresent,
      ghosts: activeGhosts,
      isEnergized: isPresent || activeGhosts.length > 0,
    };
  }

  const plateA = controls["plate-a"].isEnergized;
  const plateB = controls["plate-b"].isEnergized;
  const plateC = controls["plate-c"].isEnergized;
  const breakerAlpha = controls["breaker-alpha"].isEnergized;
  const safetyBreaker = controls["safety-breaker"].isEnergized;

  const isRelayPowered =
    level.id === "airlock-relay" ? plateA && breakerAlpha : true;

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

  const requiredCount = level.controls.length;
  let isUnlocked = false;
  let energizedCount = 0;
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
    const windowLabel = securityWindow
      ? formatSpanWindow(securityWindow.start, securityWindow.end)
      : "";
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
          ? `WAIT FOR ${windowLabel} WINDOW`
          : `${energizedCount}/${requiredCount} NODES IN WINDOW`;
    exitRequirement = isUnlocked
      ? "All nodes aligned cleanly inside the Security Window. Vault Exit is unlocked."
      : isBarrierTripped
        ? `Safety Breaker is armed outside ${windowLabel}. Trim or drag its span into the green window.`
        : `Hold Plate A, Plate B, and Safety Breaker simultaneously inside the ${windowLabel} window.`;
  }

  return {
    controls,
    isRelayPowered,
    isSecurityWindowOpen,
    isBarrierTripped,
    isUnlocked,
    energizedCount,
    statusHeadline,
    exitRequirement,
  };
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
