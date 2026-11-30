"use client";

import { Button } from "@ui-sdk/react/button";

import { REQUIRED_KEY_IDS, TOTAL_ROOMS } from "@/lib/find-dungeon/dungeon";

interface RunSummaryProps {
  status: "escaped" | "fallen";
  hp: number;
  discoveredCount: number;
  mimicsTriggered: number;
  onPlayAgain: () => void;
}

export function RunSummary({
  status,
  hp,
  discoveredCount,
  mimicsTriggered,
  onPlayAgain,
}: RunSummaryProps) {
  const isEscaped = status === "escaped";
  const rooms = (
    <strong className="font-mono">
      {discoveredCount}/{TOTAL_ROOMS}
    </strong>
  );

  return (
    <section
      aria-label={isEscaped ? "Escape summary" : "Defeat summary"}
      className={`flex flex-wrap items-center justify-between gap-3 rounded-card border p-4 ${
        isEscaped
          ? "border-primary bg-primary/16"
          : "border-destructive bg-destructive/16"
      }`}
    >
      <div className="flex flex-col gap-1">
        <h2
          className={`font-display text-lg leading-6 ${
            isEscaped ? "text-primary" : "text-destructive"
          }`}
        >
          {isEscaped
            ? "Sanctum Cleared — You Escaped!"
            : "Claimed by the Archive"}
        </h2>
        {isEscaped ? (
          <p className="font-ui text-xs leading-5 text-foreground">
            You carried all {REQUIRED_KEY_IDS.length} keys through the
            Descending Stairs with{" "}
            <strong className="font-mono">{hp} HP</strong>, {rooms} rooms
            illuminated, and{" "}
            <strong className="font-mono">{mimicsTriggered}</strong>{" "}
            {mimicsTriggered === 1 ? "mimic" : "mimics"} triggered.
          </p>
        ) : (
          <p className="font-ui text-xs leading-5 text-foreground">
            Mimic ambushes drained your vitality after illuminating {rooms}{" "}
            rooms. Avoid greedy words on your next descent.
          </p>
        )}
      </div>
      <Button
        autoFocus
        onClick={onPlayAgain}
        className={`rounded-control px-4 py-2 font-ui text-xs font-semibold text-primary-foreground ${
          isEscaped
            ? "bg-primary hover:bg-primary/90"
            : "bg-destructive hover:bg-destructive/90"
        }`}
      >
        Play again
      </Button>
    </section>
  );
}
