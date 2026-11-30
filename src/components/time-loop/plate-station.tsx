"use client";

import { Toggle } from "@ui-sdk/react/toggle";
import * as React from "react";

import type { ControlPowerState } from "@/lib/time-loop/engine";
import type { ControlId, VaultControlSpec } from "@/lib/time-loop/levels";

import {
  describeOccupants,
  getStationTone,
  OccupancyBadges,
  STATION_TONE_CLASSES,
} from "./station-parts";

const INDICATOR_CLASSES = {
  alert: "bg-amber-300 shadow-[0_0_10px_#ffc23d]",
  unlocked: "bg-emerald-400 shadow-[0_0_10px_#34d399]",
  "ghost-1": "bg-sky-400 shadow-[0_0_10px_#38bdf8]",
  "ghost-2": "bg-violet-400 shadow-[0_0_10px_#a78bfa]",
  present: "bg-amber-300 shadow-[0_0_10px_#ffc23d]",
  idle: "bg-foreground/15",
};

export type ControlChangeHandler = (
  controlId: ControlId,
  nextActive: boolean,
  source: string,
  cancel: () => void,
) => void;

interface PlateStationProps {
  control: VaultControlSpec;
  state: ControlPowerState;
  isRelayPowered: boolean;
  isUnlocked: boolean;
  isParadox: boolean;
  source: string | undefined;
  onControlChange: ControlChangeHandler;
}

export function PlateStation({
  control,
  state,
  isRelayPowered,
  isUnlocked,
  isParadox,
  source,
  onControlChange,
}: PlateStationProps) {
  const statusId = React.useId();
  const subtitleText =
    !isRelayPowered && control.unpoweredSubtitle
      ? control.unpoweredSubtitle
      : control.subtitle;
  const tone = getStationTone(state, { isAlert: isParadox, isUnlocked });
  const indicatorTone = getStationTone(state, { isAlert: false, isUnlocked });

  return (
    <div className="min-w-0">
      <Toggle
        aria-label={control.label}
        aria-describedby={statusId}
        pressed={state.isEnergized}
        onPressedChange={(pressed, details) =>
          onControlChange(control.id, pressed, details.source, details.cancel)
        }
        className={`group relative flex min-h-[102px] w-full flex-col justify-between rounded-card border p-3 text-left transition-colors ${STATION_TONE_CLASSES[tone]} ${tone === "idle" ? "hover:border-primary/50 hover:bg-muted" : ""}`}
      >
        <span className="flex w-full items-start justify-between gap-2">
          <span className="min-w-0">
            <span className="flex items-center gap-2">
              <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-[3px] border border-input bg-background/60 font-mono text-xs font-bold text-foreground">
                {control.shortLabel}
              </span>
              <span className="font-ui text-sm font-semibold text-foreground">
                {control.label}
              </span>
            </span>
            <span className="mt-1 block font-ui text-[11px] leading-4 text-muted-foreground">
              {subtitleText}
            </span>
          </span>
          <span
            aria-hidden="true"
            className={`mt-0.5 size-2.5 shrink-0 rounded-full ${INDICATOR_CLASSES[indicatorTone]}`}
          />
        </span>

        <span className="mt-3 flex flex-wrap items-center justify-between gap-1.5">
          <OccupancyBadges
            state={state}
            source={source}
            isParadox={isParadox}
          />
          <span className="font-mono text-[10px] font-semibold tracking-wider text-secondary-foreground uppercase">
            {state.isEnergized ? "HELD" : "STEP ON"}
          </span>
        </span>
      </Toggle>
      <span id={statusId} className="sr-only">
        {subtitleText}. {describeOccupants(state, source, isParadox)}.
      </span>
    </div>
  );
}
