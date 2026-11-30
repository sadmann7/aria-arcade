"use client";

import type { ControlPowerState } from "@/lib/time-loop/engine";

import { GHOST_LABELS, type GhostId } from "@/lib/time-loop/levels";

type StationTone = "alert" | "unlocked" | GhostId | "present" | "idle";

export const STATION_TONE_CLASSES: Record<StationTone, string> = {
  alert: "border-destructive bg-destructive/15 shadow-[0_0_24px_#e5484d33]",
  unlocked:
    "border-emerald-400/70 bg-emerald-500/12 shadow-[0_0_24px_#34d3992e]",
  "ghost-1": "border-sky-400/70 bg-sky-500/12 shadow-[0_0_24px_#38bdf82e]",
  "ghost-2":
    "border-violet-400/70 bg-violet-500/12 shadow-[0_0_24px_#a78bfa2e]",
  present: "border-amber-400/75 bg-amber-500/12 shadow-[0_0_24px_#ffc23d2b]",
  idle: "border-border bg-card",
};

const GHOST_BADGE_CLASSES: Record<GhostId, { badge: string; dot: string }> = {
  "ghost-1": {
    badge: "border-sky-400/55 bg-sky-400/15 text-sky-200",
    dot: "bg-sky-300",
  },
  "ghost-2": {
    badge: "border-violet-400/55 bg-violet-400/15 text-violet-200",
    dot: "bg-violet-300",
  },
};

export function getStationTone(
  state: ControlPowerState,
  { isAlert, isUnlocked }: { isAlert: boolean; isUnlocked: boolean },
): StationTone {
  if (isAlert) return "alert";
  if (isUnlocked && state.isEnergized) return "unlocked";
  if (state.ghosts.includes("ghost-1")) return "ghost-1";
  if (state.ghosts.includes("ghost-2")) return "ghost-2";
  if (state.isPresent) return "present";
  return "idle";
}

export function describeOccupants(
  state: ControlPowerState,
  source: string | undefined,
  isParadox: boolean,
): string {
  const parts: string[] = [];
  if (state.isPresent) {
    parts.push(`Present via ${source ?? "user"}`);
  }
  for (const ghostId of state.ghosts) {
    parts.push(`${GHOST_LABELS[ghostId]} via agent`);
  }
  if (isParadox) {
    parts.push("paradox conflict");
  }
  if (parts.length === 0) return "Unoccupied";
  return `Held by ${parts.join(" and ")}`;
}

interface OccupancyBadgesProps {
  state: ControlPowerState;
  source: string | undefined;
  isParadox: boolean;
}

export function OccupancyBadges({
  state,
  source,
  isParadox,
}: OccupancyBadgesProps) {
  if (isParadox) {
    return (
      <span className="inline-flex items-center gap-1 rounded-[3px] border border-destructive/70 bg-destructive/20 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-red-200 uppercase">
        Paradox spark
      </span>
    );
  }

  if (!state.isPresent && state.ghosts.length === 0) {
    return (
      <span className="inline-flex items-center rounded-[3px] border border-border bg-foreground/5 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground uppercase">
        Idle
      </span>
    );
  }

  return (
    <span className="flex flex-wrap items-center gap-1">
      {state.isPresent && (
        <span className="inline-flex items-center gap-1 rounded-[3px] border border-amber-400/50 bg-amber-400/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-200">
          <span
            aria-hidden="true"
            className="size-1.5 rounded-full bg-amber-300"
          />
          Present · {source ?? "user"}
        </span>
      )}
      {state.ghosts.map((ghostId) => (
        <span
          key={ghostId}
          className={`inline-flex items-center gap-1 rounded-[3px] border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${GHOST_BADGE_CLASSES[ghostId].badge}`}
        >
          <span
            aria-hidden="true"
            className={`size-1.5 rounded-full ${GHOST_BADGE_CLASSES[ghostId].dot}`}
          />
          {GHOST_LABELS[ghostId]} · agent
        </span>
      ))}
    </span>
  );
}
