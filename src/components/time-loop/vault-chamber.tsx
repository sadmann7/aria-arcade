"use client";

import { Button } from "@ui-sdk/react/button";
import * as React from "react";

import type { RoomEvaluation } from "@/lib/time-loop/engine";

import {
  type ControlId,
  formatSeconds,
  LOOP_DURATION_MS,
  type PuzzleLevel,
} from "@/lib/time-loop/levels";

import { BreakerStation } from "./breaker-station";
import { type ControlChangeHandler, PlateStation } from "./plate-station";
import { VaultConduits } from "./vault-conduits";

interface VaultChamberProps {
  level: PuzzleLevel;
  evaluation: RoomEvaluation;
  loopTimeMs: number;
  loopNumber: number;
  ghostCount: number;
  isSolved: boolean;
  hasNextLevel: boolean;
  paradoxControlId: ControlId | null;
  paradoxMessage: string | null;
  controlSources: Partial<Record<ControlId, string>>;
  solvedActionRef: React.Ref<HTMLButtonElement>;
  onControlChange: ControlChangeHandler;
  onExitVault: () => void;
  onNextLevel: () => void;
  onReplayLevel: () => void;
}

function toLoopPercent(ms: number) {
  return `${(ms / LOOP_DURATION_MS) * 100}%`;
}

export function VaultChamber({
  level,
  evaluation,
  loopTimeMs,
  loopNumber,
  ghostCount,
  isSolved,
  hasNextLevel,
  paradoxControlId,
  paradoxMessage,
  controlSources,
  solvedActionRef,
  onControlChange,
  onExitVault,
  onNextLevel,
  onReplayLevel,
}: VaultChamberProps) {
  const exitHintId = React.useId();
  const securityWindow = level.securityWindow;

  return (
    <section
      aria-label="Vault chamber"
      className="silk-glass flex flex-col gap-2.5 rounded-card p-3"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-[3px] border border-primary/40 bg-primary/15 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-primary">
              CHAMBER {level.code}
            </span>
            <h2 className="font-display text-base leading-5 font-semibold text-foreground">
              {level.name}
            </h2>
          </div>
          <p className="mt-1 font-ui text-xs leading-4 text-secondary-foreground">
            {level.objective}
          </p>
        </div>

        <span
          className={
            isSolved || evaluation.isUnlocked
              ? "shrink-0 rounded-control border border-emerald-400/60 bg-emerald-500/15 px-2.5 py-1 font-mono text-[11px] font-semibold text-emerald-300"
              : paradoxMessage || evaluation.isBarrierTripped
                ? "shrink-0 rounded-control border border-destructive/70 bg-destructive/20 px-2.5 py-1 font-mono text-[11px] font-semibold text-red-200"
                : "shrink-0 rounded-control border border-border bg-foreground/5 px-2.5 py-1 font-mono text-[11px] font-semibold text-secondary-foreground"
          }
        >
          {isSolved
            ? "CHAMBER CLEARED"
            : paradoxMessage
              ? "PARADOX GUARD"
              : evaluation.statusHeadline}
        </span>
      </div>

      {isSolved && (
        <div
          data-solved-banner=""
          className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-emerald-400/60 bg-emerald-500/12 px-3.5 py-2.5"
        >
          <div className="min-w-0">
            <p className="font-display text-sm font-semibold text-emerald-200">
              Vault Airlock Breached — Chamber {level.code} Cleared
            </p>
            <p className="font-mono text-[11px] text-emerald-200/80">
              Cleared on Loop #{loopNumber} with {ghostCount}{" "}
              {ghostCount === 1 ? "Ghost" : "Ghosts"} at{" "}
              {formatSeconds(loopTimeMs)}.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              ref={hasNextLevel ? undefined : solvedActionRef}
              onClick={onReplayLevel}
              className="rounded-control border border-emerald-300/40 bg-background/40 px-3 py-1.5 font-ui text-xs font-medium text-emerald-100 hover:bg-emerald-500/20"
            >
              Replay chamber
            </Button>
            {hasNextLevel && (
              <Button
                ref={solvedActionRef}
                onClick={onNextLevel}
                className="rounded-control bg-emerald-400 px-3 py-1.5 font-ui text-xs font-semibold text-background hover:bg-emerald-300"
              >
                Next chamber
              </Button>
            )}
          </div>
        </div>
      )}

      {paradoxMessage && !isSolved && (
        <div className="flex items-center justify-between gap-2 rounded-control border border-destructive/60 bg-destructive/15 px-3 py-1.5 font-mono text-[11px] text-red-200">
          <span>{paradoxMessage}</span>
        </div>
      )}

      {securityWindow && (
        <div className="rounded-control border border-border bg-background/50 px-3 py-2">
          <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
            <span className="text-muted-foreground uppercase">
              Security window ({formatSeconds(securityWindow.start)}–
              {formatSeconds(securityWindow.end)})
            </span>
            <span
              className={
                evaluation.isBarrierTripped
                  ? "font-semibold text-red-300"
                  : evaluation.isSecurityWindowOpen
                    ? "font-semibold text-emerald-300"
                    : "text-amber-200"
              }
            >
              {evaluation.isBarrierTripped
                ? "BARRIER TRIPPED"
                : evaluation.isSecurityWindowOpen
                  ? "WINDOW OPEN"
                  : "SHIELD CLOSED"}
            </span>
          </div>
          <div className="relative mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-foreground/10">
            <div
              aria-hidden="true"
              className={
                evaluation.isBarrierTripped
                  ? "absolute inset-y-0 bg-destructive/45"
                  : "absolute inset-y-0 bg-emerald-400/35"
              }
              style={{
                left: toLoopPercent(securityWindow.start),
                width: toLoopPercent(securityWindow.end - securityWindow.start),
              }}
            />
            <div
              aria-hidden="true"
              className="absolute top-0 bottom-0 w-0.5 bg-amber-300 shadow-[0_0_8px_#ffc23d]"
              style={{ left: toLoopPercent(loopTimeMs) }}
            />
          </div>
        </div>
      )}

      <div className="relative rounded-card border border-border bg-background bg-[radial-gradient(var(--color-divider)_1px,transparent_1px)] bg-[length:18px_18px] p-3.5">
        <div
          className={
            level.controls.length === 2
              ? "grid grid-cols-1 gap-3 sm:grid-cols-2"
              : "grid grid-cols-1 gap-3 sm:grid-cols-3"
          }
        >
          {level.controls.map((control) => {
            const state = evaluation.controls[control.id];
            const isParadox = paradoxControlId === control.id;
            const source = controlSources[control.id];
            if (control.kind === "breaker") {
              return (
                <BreakerStation
                  key={control.id}
                  control={control}
                  state={state}
                  isUnlocked={evaluation.isUnlocked}
                  isTripped={
                    control.id === "safety-breaker" &&
                    evaluation.isBarrierTripped
                  }
                  isParadox={isParadox}
                  source={source}
                  onControlChange={onControlChange}
                />
              );
            }
            return (
              <PlateStation
                key={control.id}
                control={control}
                state={state}
                isRelayPowered={evaluation.isRelayPowered}
                isUnlocked={evaluation.isUnlocked}
                isParadox={isParadox}
                source={source}
                onControlChange={onControlChange}
              />
            );
          })}
        </div>

        <VaultConduits level={level} evaluation={evaluation} />

        <div className="mt-3 flex flex-col items-center gap-1.5 sm:mt-0">
          <Button
            disabled={!evaluation.isUnlocked || isSolved}
            focusableWhenDisabled
            aria-describedby={exitHintId}
            onClick={onExitVault}
            className={
              evaluation.isUnlocked && !isSolved
                ? "flex w-full max-w-sm items-center justify-center gap-2.5 rounded-control border border-emerald-300 bg-emerald-400 px-5 py-2.5 font-display text-sm font-bold text-background shadow-[0_0_28px_#34d39955] transition-colors hover:bg-emerald-300"
                : isSolved
                  ? "flex w-full max-w-sm items-center justify-center gap-2.5 rounded-control border border-emerald-400/50 bg-emerald-500/20 px-5 py-2.5 font-display text-sm font-semibold text-emerald-200"
                  : "flex w-full max-w-sm items-center justify-center gap-2.5 rounded-control border border-border bg-card px-5 py-2.5 font-display text-sm font-semibold text-muted-foreground data-disabled:cursor-not-allowed"
            }
          >
            <span
              aria-hidden="true"
              className={
                evaluation.isUnlocked
                  ? "inline-block size-2.5 rounded-full bg-background"
                  : "inline-block size-2.5 rounded-full bg-destructive/70"
              }
            />
            Vault Exit
          </Button>
          <p
            id={exitHintId}
            className="text-center font-ui text-[11px] leading-4 text-muted-foreground"
          >
            {evaluation.exitRequirement}
          </p>
        </div>
      </div>

      <p className="font-ui text-[11px] leading-4 text-muted-foreground">
        {level.hint}
      </p>
    </section>
  );
}
