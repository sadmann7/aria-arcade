import { Button } from "@ui-sdk/react/button";
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control";
import { Toggle } from "@ui-sdk/react/toggle";
import { cn } from "cn";
import Link from "next/link";

import {
  formatCountdown,
  isThreatLevelId,
  type ReactorState,
  THREAT_LEVELS,
  type ThreatLevelId,
} from "@/lib/containment-breach/engine";

interface ReactorHeaderProps {
  phase: ReactorState["phase"];
  threatLevel: ThreatLevelId;
  timeRemainingMs: number;
  integrity: number;
  totalDefenses: number;
  isMuted: boolean;
  onMutedChange: (muted: boolean) => void;
  onThreatLevelChange: (level: ThreatLevelId) => void;
  onStart: () => void;
  onReset: () => void;
}

export function ReactorHeader({
  phase,
  threatLevel,
  timeRemainingMs,
  integrity,
  totalDefenses,
  isMuted,
  onMutedChange,
  onThreatLevelChange,
  onStart,
  onReset,
}: ReactorHeaderProps) {
  const isRoundOver = phase === "contained" || phase === "breached";

  return (
    <header className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3">
      <div className="flex min-w-0 items-center gap-3.5">
        <Link
          href="/"
          aria-label="All experiments"
          className="silk-glass grid size-10 shrink-0 place-items-center rounded-control text-foreground transition-colors duration-150 hover:border-primary/60 hover:bg-foreground/10"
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
        <div className="flex min-w-0 flex-col gap-0.5">
          <h1 className="font-display text-[21px] leading-6 tracking-[-0.03em]">
            Containment Breach
          </h1>
          <p className="font-ui text-xs leading-4 text-muted-foreground">
            Fight a live createAgent() adversary over the exact same reactor
            controls.
          </p>
        </div>
      </div>

      <div
        data-agent-hidden=""
        className="flex max-w-full flex-wrap items-center gap-2"
      >
        <dl className="silk-glass flex min-h-10 flex-wrap items-center rounded-control px-1.5 py-1 sm:flex-nowrap sm:py-0">
          <div className="flex items-baseline gap-2 px-3 whitespace-nowrap">
            <dt className="font-ui text-[11px] font-medium text-muted-foreground">
              Lockdown
            </dt>
            <dd className="font-mono text-base font-semibold text-foreground tabular-nums">
              {formatCountdown(timeRemainingMs)}
            </dd>
          </div>
          <div className="flex items-baseline gap-2 border-l border-border px-3 whitespace-nowrap">
            <dt className="font-ui text-[11px] font-medium text-muted-foreground">
              Integrity
            </dt>
            <dd
              className={cn(
                "font-mono text-base font-semibold tabular-nums",
                integrity <= 35
                  ? "text-destructive"
                  : integrity <= 65
                    ? "text-amber-300"
                    : "text-emerald-300",
              )}
            >
              {Math.round(integrity)}%
            </dd>
          </div>
          <div className="flex items-baseline gap-2 border-l border-border px-3 whitespace-nowrap">
            <dt className="font-ui text-[11px] font-medium text-muted-foreground">
              Defenses
            </dt>
            <dd className="font-mono text-base font-semibold text-primary tabular-nums">
              {totalDefenses}
            </dd>
          </div>
        </dl>

        <SegmentedControl
          aria-label="Threat level"
          value={threatLevel}
          onValueChange={(value) => {
            if (value !== null && isThreatLevelId(value))
              onThreatLevelChange(value);
          }}
          className="silk-glass relative isolate inline-flex h-10 items-center rounded-control p-0.5"
        >
          <SegmentedControlIndicator className="absolute top-(--segmented-control-indicator-top) left-(--segmented-control-indicator-left) -z-10 h-(--segmented-control-indicator-height) w-(--segmented-control-indicator-width) rounded-[2px] bg-primary/20 transition-[left,width,top,height] duration-150 ease-out data-[activation-direction=none]:transition-none" />
          {(["calibrated", "hostile", "apex"] as const).map((levelId) => (
            <SegmentedControlItem
              key={levelId}
              value={levelId}
              className="cursor-pointer rounded-[2px] px-2.5 py-1.5 font-ui text-xs leading-4 font-medium text-muted-foreground transition-colors duration-150 data-checked:text-primary"
            >
              {THREAT_LEVELS[levelId].label}
            </SegmentedControlItem>
          ))}
        </SegmentedControl>

        <Toggle
          aria-label="Mute sound"
          aria-keyshortcuts="M"
          pressed={isMuted}
          onPressedChange={onMutedChange}
          className="silk-glass inline-flex h-10 cursor-pointer items-center justify-center rounded-control px-3 font-ui text-xs font-semibold text-foreground transition-[background-color,transform] duration-150 hover:bg-foreground/10 active:scale-[0.97] data-pressed:border-primary/50 data-pressed:text-primary"
        >
          Mute
        </Toggle>

        {phase === "briefing" ? null : (
          <Button
            aria-keyshortcuts={isRoundOver ? "R" : undefined}
            onClick={onReset}
            className="silk-glass inline-flex h-10 cursor-pointer items-center justify-center rounded-control px-3.5 font-ui text-xs font-semibold text-foreground transition-[background-color,transform] duration-150 hover:bg-foreground/10 active:scale-[0.97]"
          >
            Reset reactor
          </Button>
        )}
        {phase === "active" ? null : (
          <Button
            onClick={onStart}
            className="inline-flex h-10 cursor-pointer items-center justify-center rounded-control bg-primary px-4 font-ui text-xs font-semibold text-primary-foreground transition-[background-color,transform] duration-150 hover:bg-primary/90 active:scale-[0.97]"
          >
            {phase === "briefing" ? "Start containment" : "Play again"}
          </Button>
        )}
      </div>
    </header>
  );
}
