"use client";

import { Button } from "@ui-sdk/react/button";
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field";
import { Switch, SwitchThumb } from "@ui-sdk/react/switch";
import { Toggle } from "@ui-sdk/react/toggle";
import * as React from "react";

import {
  type ControlId,
  type ControlPowerState,
  formatSeconds,
  GHOST_COLORS,
  LOOP_DURATION_MS,
  PARADOX_COLOR,
  PRESENT_COLOR,
  type PuzzleLevel,
  type RoomEvaluation,
  UNLOCKED_COLOR,
  type VaultControlSpec,
} from "@/lib/time-loop/engine";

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
  onControlChange: (
    controlId: ControlId,
    nextActive: boolean,
    source: string,
    cancel: () => void,
  ) => void;
  onExitVault: () => void;
  onNextLevel: () => void;
  onReplayLevel: () => void;
}

function getConduitStroke(
  state: ControlPowerState,
  isUnlocked: boolean,
  isTripped: boolean,
): string {
  if (isTripped) return PARADOX_COLOR;
  if (isUnlocked) return UNLOCKED_COLOR;
  if (state.ghosts.includes("ghost-1")) return GHOST_COLORS["ghost-1"];
  if (state.ghosts.includes("ghost-2")) return GHOST_COLORS["ghost-2"];
  if (state.isPresent) return PRESENT_COLOR;
  return "#ede4d324";
}

function OccupancyBadges({
  state,
  source,
  isParadox,
}: {
  state: ControlPowerState;
  source: string | undefined;
  isParadox: boolean;
}) {
  if (isParadox) {
    return (
      <span className="inline-flex items-center gap-1 rounded-[3px] border border-destructive/70 bg-destructive/20 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-red-200 uppercase">
        Paradox spark
      </span>
    );
  }

  if (!state.isPresent && state.ghosts.length === 0) {
    return (
      <span className="inline-flex items-center rounded-[3px] border border-white/10 bg-white/5 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground uppercase">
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
          className={
            ghostId === "ghost-1"
              ? "inline-flex items-center gap-1 rounded-[3px] border border-sky-400/55 bg-sky-400/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-sky-200"
              : "inline-flex items-center gap-1 rounded-[3px] border border-violet-400/55 bg-violet-400/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-violet-200"
          }
        >
          <span
            aria-hidden="true"
            className={
              ghostId === "ghost-1"
                ? "size-1.5 rounded-full bg-sky-300"
                : "size-1.5 rounded-full bg-violet-300"
            }
          />
          {ghostId === "ghost-1" ? "Ghost 1" : "Ghost 2"} · agent
        </span>
      ))}
    </span>
  );
}

function describePlateOccupants(
  state: ControlPowerState,
  source: string | undefined,
  isParadox: boolean,
): string {
  const parts: string[] = [];
  if (state.isPresent) {
    parts.push(`Present via ${source ?? "user"}`);
  }
  for (const ghostId of state.ghosts) {
    parts.push(`${ghostId === "ghost-1" ? "Ghost 1" : "Ghost 2"} via agent`);
  }
  if (isParadox) {
    parts.push("paradox conflict");
  }
  if (parts.length === 0) return "Unoccupied";
  return `Held by ${parts.join(" and ")}`;
}

function PressurePlateStation({
  control,
  state,
  levelId,
  isRelayPowered,
  isUnlocked,
  isParadox,
  source,
  onControlChange,
}: {
  control: VaultControlSpec;
  state: ControlPowerState;
  levelId: PuzzleLevel["id"];
  isRelayPowered: boolean;
  isUnlocked: boolean;
  isParadox: boolean;
  source: string | undefined;
  onControlChange: VaultChamberProps["onControlChange"];
}) {
  const statusId = React.useId();
  const hasGhost1 = state.ghosts.includes("ghost-1");
  const hasGhost2 = state.ghosts.includes("ghost-2");
  const isAuxUnpowered =
    levelId === "airlock-relay" && control.id === "plate-b" && !isRelayPowered;
  const subtitleText = isAuxUnpowered
    ? "Waiting for Relay bus"
    : control.subtitle;
  const occupantDescription = describePlateOccupants(state, source, isParadox);

  let toneClasses =
    "border-border bg-[#14110e] hover:border-primary/50 hover:bg-[#1c1713]";
  if (isParadox) {
    toneClasses =
      "border-destructive bg-destructive/15 shadow-[0_0_24px_#e5484d33]";
  } else if (isUnlocked && state.isEnergized) {
    toneClasses =
      "border-emerald-400/70 bg-emerald-500/12 shadow-[0_0_26px_#34d3992e]";
  } else if (hasGhost1) {
    toneClasses = "border-sky-400/70 bg-sky-500/12 shadow-[0_0_24px_#38bdf82e]";
  } else if (hasGhost2) {
    toneClasses =
      "border-violet-400/70 bg-violet-500/12 shadow-[0_0_24px_#a78bfa2e]";
  } else if (state.isPresent) {
    toneClasses =
      "border-amber-400/75 bg-amber-500/12 shadow-[0_0_24px_#ffc23d2b]";
  }

  return (
    <div className="min-w-0">
      <Toggle
        aria-label={control.label}
        aria-describedby={statusId}
        pressed={state.isEnergized}
        onPressedChange={(pressed, details) =>
          onControlChange(control.id, pressed, details.source, details.cancel)
        }
        className={`group relative flex min-h-[102px] w-full flex-col justify-between rounded-card border p-3 text-left transition-colors ${toneClasses}`}
      >
        <div className="flex w-full items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-[3px] border border-white/15 bg-black/40 font-mono text-xs font-bold text-foreground">
                {control.shortLabel}
              </span>
              <span className="font-ui text-sm font-semibold text-foreground">
                {control.label}
              </span>
            </div>
            <p className="mt-1 font-ui text-[11px] leading-4 text-muted-foreground">
              {subtitleText}
            </p>
          </div>
          <span
            aria-hidden="true"
            className={
              state.isEnergized
                ? isUnlocked
                  ? "mt-0.5 size-2.5 shrink-0 rounded-full bg-emerald-400 shadow-[0_0_10px_#34d399]"
                  : hasGhost1
                    ? "mt-0.5 size-2.5 shrink-0 rounded-full bg-sky-400 shadow-[0_0_10px_#38bdf8]"
                    : hasGhost2
                      ? "mt-0.5 size-2.5 shrink-0 rounded-full bg-violet-400 shadow-[0_0_10px_#a78bfa]"
                      : "mt-0.5 size-2.5 shrink-0 rounded-full bg-amber-300 shadow-[0_0_10px_#ffc23d]"
                : "mt-0.5 size-2.5 shrink-0 rounded-full bg-white/15"
            }
          />
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-1.5">
          <OccupancyBadges
            state={state}
            source={source}
            isParadox={isParadox}
          />
          <span className="font-mono text-[10px] font-semibold tracking-wider text-secondary-foreground uppercase">
            {state.isEnergized ? "HELD" : "STEP ON"}
          </span>
        </div>
      </Toggle>
      <span id={statusId} className="sr-only">
        {subtitleText}. {occupantDescription}.
      </span>
    </div>
  );
}

function BreakerStation({
  control,
  state,
  isUnlocked,
  isTripped,
  isParadox,
  source,
  onControlChange,
}: {
  control: VaultControlSpec;
  state: ControlPowerState;
  isUnlocked: boolean;
  isTripped: boolean;
  isParadox: boolean;
  source: string | undefined;
  onControlChange: VaultChamberProps["onControlChange"];
}) {
  const hasGhost1 = state.ghosts.includes("ghost-1");
  const hasGhost2 = state.ghosts.includes("ghost-2");
  const subtitleText = isTripped ? "Tripped outside window" : control.subtitle;
  const occupantDescription = describePlateOccupants(state, source, isParadox);

  let toneClasses = "border-border bg-[#14110e]";
  if (isParadox || isTripped) {
    toneClasses =
      "border-destructive bg-destructive/15 shadow-[0_0_24px_#e5484d33]";
  } else if (isUnlocked && state.isEnergized) {
    toneClasses =
      "border-emerald-400/70 bg-emerald-500/12 shadow-[0_0_24px_#34d3992e]";
  } else if (hasGhost1) {
    toneClasses = "border-sky-400/70 bg-sky-500/12 shadow-[0_0_24px_#38bdf82e]";
  } else if (hasGhost2) {
    toneClasses =
      "border-violet-400/70 bg-violet-500/12 shadow-[0_0_24px_#a78bfa2e]";
  } else if (state.isPresent) {
    toneClasses =
      "border-amber-400/75 bg-amber-500/12 shadow-[0_0_24px_#ffc23d2b]";
  }

  return (
    <Field
      className={`flex min-h-[102px] flex-col justify-between rounded-card border p-3 transition-colors ${toneClasses}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-[3px] border border-white/15 bg-black/40 font-mono text-xs font-bold text-foreground">
              {control.shortLabel}
            </span>
            <FieldLabel className="cursor-pointer font-ui text-sm font-semibold text-foreground">
              {control.label}
            </FieldLabel>
          </div>
          <FieldDescription className="mt-1 font-ui text-[11px] leading-4 text-muted-foreground">
            {subtitleText}
            <span className="sr-only">. {occupantDescription}.</span>
          </FieldDescription>
        </div>

        <Switch
          checked={state.isEnergized}
          onCheckedChange={(checked, details) =>
            onControlChange(control.id, checked, details.source, details.cancel)
          }
          className="relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border border-white/20 bg-black/50 p-0.5 transition-colors data-checked:border-emerald-400/70 data-checked:bg-emerald-500/30"
        >
          <SwitchThumb className="block size-5 rounded-full bg-foreground shadow transition-transform data-checked:translate-x-5 data-checked:bg-emerald-300" />
        </Switch>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-1.5">
        <OccupancyBadges state={state} source={source} isParadox={isParadox} />
        <span className="font-mono text-[10px] font-semibold tracking-wider text-secondary-foreground uppercase">
          {state.isEnergized ? "ON" : "OFF"}
        </span>
      </div>
    </Field>
  );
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
  onControlChange,
  onExitVault,
  onNextLevel,
  onReplayLevel,
}: VaultChamberProps) {
  const exitHintId = React.useId();
  const playheadPct = Math.min(
    100,
    Math.max(0, (loopTimeMs / LOOP_DURATION_MS) * 100),
  );

  const junctionLabel =
    level.id === "airlock-relay"
      ? "RELAY"
      : level.id === "chrono-triad"
        ? "TRIAD"
        : level.id === "paradox-vault"
          ? "GATE"
          : "AND";

  const nodeXs = level.controls.length === 2 ? [150, 450] : [100, 300, 500];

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
                : "shrink-0 rounded-control border border-border bg-white/5 px-2.5 py-1 font-mono text-[11px] font-semibold text-secondary-foreground"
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
          role="status"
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
              onClick={onReplayLevel}
              className="rounded-control border border-emerald-300/40 bg-black/30 px-3 py-1.5 font-ui text-xs font-medium text-emerald-100 hover:bg-emerald-500/20"
            >
              Replay chamber
            </Button>
            {hasNextLevel && (
              <Button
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
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-control border border-destructive/60 bg-destructive/15 px-3 py-1.5 font-mono text-[11px] text-red-200"
        >
          <span>{paradoxMessage}</span>
        </div>
      )}

      {level.securityWindow && (
        <div className="rounded-control border border-border bg-black/35 px-3 py-2">
          <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
            <span className="text-muted-foreground uppercase">
              Security window ({formatSeconds(level.securityWindow.start)}–
              {formatSeconds(level.securityWindow.end)})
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
          <div className="relative mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-white/10">
            <div
              aria-hidden="true"
              className={
                evaluation.isBarrierTripped
                  ? "absolute inset-y-0 bg-destructive/45"
                  : "absolute inset-y-0 bg-emerald-400/35"
              }
              style={{
                left: `${(level.securityWindow.start / LOOP_DURATION_MS) * 100}%`,
                width: `${((level.securityWindow.end - level.securityWindow.start) / LOOP_DURATION_MS) * 100}%`,
              }}
            />
            <div
              aria-hidden="true"
              className="absolute top-0 bottom-0 w-0.5 bg-amber-300 shadow-[0_0_8px_#ffc23d]"
              style={{ left: `${playheadPct}%` }}
            />
          </div>
        </div>
      )}

      <div className="relative rounded-card border border-white/10 bg-[#0f0c0a] bg-[radial-gradient(#ede4d314_1px,transparent_1px)] bg-[length:18px_18px] p-3.5">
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
              <PressurePlateStation
                key={control.id}
                control={control}
                state={state}
                levelId={level.id}
                isRelayPowered={evaluation.isRelayPowered}
                isUnlocked={evaluation.isUnlocked}
                isParadox={isParadox}
                source={source}
                onControlChange={onControlChange}
              />
            );
          })}
        </div>

        <svg
          aria-hidden="true"
          viewBox="0 0 600 68"
          className="my-0.5 block h-11 w-full"
          preserveAspectRatio="none"
        >
          {level.controls.map((control, index) => {
            const x = nodeXs[index] ?? 300;
            const state = evaluation.controls[control.id];
            const isTripped =
              control.id === "safety-breaker" && evaluation.isBarrierTripped;
            const stroke = getConduitStroke(
              state,
              evaluation.isUnlocked,
              isTripped,
            );
            const isLit = state.isEnergized || evaluation.isUnlocked;
            return (
              <path
                key={control.id}
                d={`M ${x} 0 L ${x} 24 L 300 24 L 300 36`}
                fill="none"
                stroke={stroke}
                strokeWidth={isLit ? 3 : 2}
                strokeDasharray={isLit ? undefined : "5 5"}
              />
            );
          })}

          {level.id === "airlock-relay" && (
            <path
              d="M 100 12 L 500 12"
              fill="none"
              stroke={
                evaluation.isRelayPowered
                  ? evaluation.isUnlocked
                    ? UNLOCKED_COLOR
                    : GHOST_COLORS["ghost-1"]
                  : "#ede4d318"
              }
              strokeWidth={evaluation.isRelayPowered ? 2.5 : 1.5}
              strokeDasharray={evaluation.isRelayPowered ? undefined : "4 4"}
            />
          )}

          <path
            d="M 300 44 L 300 68"
            fill="none"
            stroke={
              evaluation.isBarrierTripped
                ? PARADOX_COLOR
                : evaluation.isUnlocked
                  ? UNLOCKED_COLOR
                  : "#ede4d324"
            }
            strokeWidth={evaluation.isUnlocked ? 3.5 : 2}
          />

          <rect
            x="256"
            y="24"
            width="88"
            height="22"
            rx="3"
            fill="#17130f"
            stroke={
              evaluation.isBarrierTripped
                ? PARADOX_COLOR
                : evaluation.isUnlocked
                  ? UNLOCKED_COLOR
                  : "#ede4d336"
            }
            strokeWidth="1.5"
          />
          <text
            x="300"
            y="39"
            textAnchor="middle"
            fill={
              evaluation.isBarrierTripped
                ? "#fca5a5"
                : evaluation.isUnlocked
                  ? "#6ee7b7"
                  : "#a99e8b"
            }
            fontSize="10"
            fontFamily="ui-monospace, monospace"
            fontWeight="700"
          >
            {junctionLabel}
          </text>
        </svg>

        <div className="flex flex-col items-center gap-1.5">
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
                  : "flex w-full max-w-sm items-center justify-center gap-2.5 rounded-control border border-border bg-[#1a1511] px-5 py-2.5 font-display text-sm font-semibold text-muted-foreground data-disabled:cursor-not-allowed"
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
