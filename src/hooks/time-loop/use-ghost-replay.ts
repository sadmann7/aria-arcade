"use client";

import * as React from "react";

import type { GhostTrack } from "@/lib/time-loop/spans";

import { getTimeLoopAgent } from "@/lib/time-loop/agent";
import {
  getActiveGhostsForControl,
  isPresentOnControl,
} from "@/lib/time-loop/engine";
import {
  type ControlId,
  emptyGhostOccupancy,
  type GhostId,
  type GhostOccupancy,
  type PresentOccupancy,
  type PuzzleLevel,
  type VaultControlSpec,
} from "@/lib/time-loop/levels";

interface PendingGhostAction {
  epoch: number;
  signal: AbortSignal;
  controlId: ControlId;
  ghosts: GhostId[];
  actor: GhostId;
}

interface UseGhostReplayOptions {
  readPresent: () => PresentOccupancy;
  readGhostOccupancy: () => GhostOccupancy;
  readLoopTime: () => number;
  onOccupancyChange: (controlId: ControlId, ghosts: GhostId[]) => void;
  onCollision: (
    ghostId: GhostId,
    control: VaultControlSpec,
    timeMs: number,
  ) => void;
  onReleaseUnderPresent: (ghostId: GhostId, control: VaultControlSpec) => void;
}

function sameGhostIds(left: GhostId[], right: GhostId[]): boolean {
  return (
    left.length === right.length &&
    left.every((ghostId, index) => ghostId === right[index])
  );
}

function cloneOccupancy(source: GhostOccupancy): GhostOccupancy {
  const clone = emptyGhostOccupancy();
  for (const controlId of Object.keys(clone) as ControlId[]) {
    clone[controlId] = [...source[controlId]];
  }
  return clone;
}

export function useGhostReplay(options: UseGhostReplayOptions) {
  const optionsRef = React.useRef(options);
  React.useLayoutEffect(() => {
    optionsRef.current = options;
  });

  const appliedRef = React.useRef<GhostOccupancy>(emptyGhostOccupancy());
  const pendingRef = React.useRef<PendingGhostAction | null>(null);
  const queueRef = React.useRef<Promise<void>>(Promise.resolve());
  const epochRef = React.useRef(0);
  const abortRef = React.useRef<AbortController | null>(null);

  React.useEffect(
    () => () => {
      epochRef.current += 1;
      abortRef.current?.abort();
      abortRef.current = null;
    },
    [],
  );

  function restart(applied: GhostOccupancy = emptyGhostOccupancy()) {
    epochRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = new AbortController();
    appliedRef.current = cloneOccupancy(applied);
  }

  function getPendingGhost(controlId: ControlId) {
    const pending = pendingRef.current;
    if (!pending || pending.controlId !== controlId) return null;
    return {
      actor: pending.actor,
      ghosts: pending.ghosts,
      isStale: pending.epoch !== epochRef.current || pending.signal.aborted,
    };
  }

  function syncGhostsAtTime(
    timeMs: number,
    ghosts: GhostTrack[],
    level: PuzzleLevel,
  ) {
    const live = optionsRef.current;
    const epoch = epochRef.current;
    abortRef.current ??= new AbortController();
    const signal = abortRef.current.signal;

    for (const control of level.controls) {
      const desired = getActiveGhostsForControl(ghosts, control.id, timeMs);
      const applied = appliedRef.current[control.id];
      if (sameGhostIds(desired, applied)) continue;

      appliedRef.current[control.id] = desired;
      const wasGhostActive = applied.length > 0;
      const willBeGhostActive = desired.length > 0;
      const actor: GhostId =
        (willBeGhostActive ? desired[0] : applied[0]) ?? "ghost-1";
      const isPresentHere = isPresentOnControl(live.readPresent(), control.id);

      if (willBeGhostActive && !wasGhostActive && isPresentHere) {
        live.onOccupancyChange(control.id, desired);
        live.onCollision(actor, control, timeMs);
        continue;
      }

      if (willBeGhostActive !== wasGhostActive && !isPresentHere) {
        queueRef.current = queueRef.current
          .then(() =>
            replay(control, desired, actor, willBeGhostActive, epoch, signal),
          )
          .catch(() => {});
        continue;
      }

      live.onOccupancyChange(control.id, desired);
      if (wasGhostActive && !willBeGhostActive) {
        live.onReleaseUnderPresent(actor, control);
      }
    }
  }

  async function replay(
    control: VaultControlSpec,
    desired: GhostId[],
    actor: GhostId,
    isActive: boolean,
    epoch: number,
    signal: AbortSignal,
  ) {
    if (epochRef.current !== epoch || signal.aborted) return;
    const live = optionsRef.current;

    if (isPresentOnControl(live.readPresent(), control.id)) {
      live.onOccupancyChange(control.id, desired);
      if (isActive) {
        live.onCollision(actor, control, live.readLoopTime());
      } else {
        live.onReleaseUnderPresent(actor, control);
      }
      return;
    }

    pendingRef.current = {
      epoch,
      signal,
      controlId: control.id,
      ghosts: desired,
      actor,
    };
    try {
      await getTimeLoopAgent().act(
        {
          steps: [
            {
              ref: control.label,
              action: control.kind === "plate" ? "setPressed" : "setChecked",
              args: [isActive],
            },
          ],
        },
        { signal },
      );
    } finally {
      if (
        pendingRef.current?.epoch === epoch &&
        pendingRef.current.controlId === control.id
      ) {
        pendingRef.current = null;
      }
      if (epochRef.current === epoch && !signal.aborted) {
        const latest = optionsRef.current;
        if (!sameGhostIds(latest.readGhostOccupancy()[control.id], desired)) {
          latest.onOccupancyChange(control.id, desired);
          if (
            isActive &&
            isPresentOnControl(latest.readPresent(), control.id)
          ) {
            latest.onCollision(actor, control, latest.readLoopTime());
          }
        }
      }
    }
  }

  return { syncGhostsAtTime, restart, getPendingGhost };
}
