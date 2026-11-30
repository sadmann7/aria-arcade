"use client";

import { Button } from "@ui-sdk/react/button";

import type { TelemetryEntry } from "@/lib/time-loop/engine";
import type { GhostTrack } from "@/lib/time-loop/spans";

import {
  formatSeconds,
  getControlSpec,
  GHOST_LABELS,
  type GhostId,
  type PresentOccupancy,
  type PuzzleLevel,
} from "@/lib/time-loop/levels";

const GHOST_CARD_CLASSES: Record<
  GhostId,
  {
    card: string;
    dot: string;
    title: string;
    button: string;
    entry: string;
    badge: string;
  }
> = {
  "ghost-1": {
    card: "border-sky-400/35 bg-sky-400/8",
    dot: "bg-sky-400",
    title: "text-sky-200",
    button: "border-sky-400/40 text-sky-200 hover:bg-sky-400/20",
    entry: "border-sky-400/30 bg-sky-400/10 text-sky-100",
    badge: "bg-sky-400/20 text-sky-200",
  },
  "ghost-2": {
    card: "border-violet-400/35 bg-violet-400/8",
    dot: "bg-violet-400",
    title: "text-violet-200",
    button: "border-violet-400/40 text-violet-200 hover:bg-violet-400/20",
    entry: "border-violet-400/30 bg-violet-400/10 text-violet-100",
    badge: "bg-violet-400/20 text-violet-200",
  },
};

const GHOST_EMPTY_HINTS: Record<GhostId, string> = {
  "ghost-1": "Rewind after Loop 1 to materialize",
  "ghost-2": "Rewind a second time for 2-ghost sync",
};

interface TemporalTelemetryProps {
  level: PuzzleLevel;
  loopNumber: number;
  present: PresentOccupancy;
  ghosts: GhostTrack[];
  telemetry: TelemetryEntry[];
  onClearGhost: (ghostId: GhostId) => void;
}

export function TemporalTelemetry({
  level,
  loopNumber,
  present,
  ghosts,
  telemetry,
  onClearGhost,
}: TemporalTelemetryProps) {
  return (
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

        {(["ghost-1", "ghost-2"] as const).map((ghostId) => (
          <GhostActorCard
            key={ghostId}
            ghostId={ghostId}
            ghost={ghosts.find((ghost) => ghost.id === ghostId)}
            onClear={onClearGhost}
          />
        ))}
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
              <TelemetryRow key={entry.id} entry={entry} />
            ))
          )}
        </ul>
      </div>
    </aside>
  );
}

interface GhostActorCardProps {
  ghostId: GhostId;
  ghost: GhostTrack | undefined;
  onClear: (ghostId: GhostId) => void;
}

function GhostActorCard({ ghostId, ghost, onClear }: GhostActorCardProps) {
  const classes = GHOST_CARD_CLASSES[ghostId];
  const label = GHOST_LABELS[ghostId];

  return (
    <div
      className={`flex items-center justify-between gap-2 rounded-control border px-2.5 py-2 ${classes.card}`}
    >
      <div className="min-w-0">
        <div className="flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className={`size-2 rounded-full ${classes.dot}`}
          />
          <span className={`font-ui text-xs font-semibold ${classes.title}`}>
            {label}
          </span>
        </div>
        <p className="mt-0.5 truncate font-mono text-[10px] text-muted-foreground">
          {ghost
            ? `${ghost.spans.length} recorded ${ghost.spans.length === 1 ? "span" : "spans"} · source: "agent"`
            : GHOST_EMPTY_HINTS[ghostId]}
        </p>
      </div>
      {ghost ? (
        <Button
          data-clear-ghost={ghostId}
          onClick={() => onClear(ghostId)}
          className={`shrink-0 rounded-control border bg-background/40 px-2 py-1 font-mono text-[10px] ${classes.button}`}
        >
          Clear {label}
        </Button>
      ) : (
        <span className="font-mono text-[10px] text-muted-foreground">
          EMPTY
        </span>
      )}
    </div>
  );
}

interface TelemetryRowProps {
  entry: TelemetryEntry;
}

function TelemetryRow({ entry }: TelemetryRowProps) {
  const agentClasses =
    entry.source === "agent"
      ? GHOST_CARD_CLASSES[entry.actor === "ghost-2" ? "ghost-2" : "ghost-1"]
      : null;
  const rowTone = entry.isParadox
    ? "border-destructive/50 bg-destructive/15 text-red-200"
    : (agentClasses?.entry ??
      "border-amber-400/25 bg-amber-400/8 text-amber-100");
  const badgeTone = agentClasses?.badge ?? "bg-amber-400/20 text-amber-200";

  return (
    <li
      className={`flex items-center justify-between gap-2 rounded-control border px-2 py-1 ${rowTone}`}
    >
      <span className="min-w-0 truncate">
        <span className="text-muted-foreground tabular-nums">
          {formatSeconds(entry.timeMs)}
        </span>{" "}
        <span className="font-semibold">{entry.actorLabel}</span>{" "}
        {entry.controlLabel}{" "}
        {entry.isParadox ? "PARADOX" : entry.active ? "ON" : "OFF"}
      </span>
      <span
        className={`shrink-0 rounded-[3px] px-1.5 py-0.5 text-[10px] font-semibold ${badgeTone}`}
      >
        source: &quot;{entry.source}&quot;
      </span>
    </li>
  );
}
