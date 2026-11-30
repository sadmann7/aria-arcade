"use client";

import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field";
import { Switch, SwitchThumb } from "@ui-sdk/react/switch";

import type { ControlPowerState } from "@/lib/time-loop/engine";
import type { VaultControlSpec } from "@/lib/time-loop/levels";

import type { ControlChangeHandler } from "./plate-station";

import {
  describeOccupants,
  getStationTone,
  OccupancyBadges,
  STATION_TONE_CLASSES,
} from "./station-parts";

interface BreakerStationProps {
  control: VaultControlSpec;
  state: ControlPowerState;
  isUnlocked: boolean;
  isTripped: boolean;
  isParadox: boolean;
  source: string | undefined;
  onControlChange: ControlChangeHandler;
}

export function BreakerStation({
  control,
  state,
  isUnlocked,
  isTripped,
  isParadox,
  source,
  onControlChange,
}: BreakerStationProps) {
  const subtitleText = isTripped ? "Tripped outside window" : control.subtitle;
  const tone = getStationTone(state, {
    isAlert: isParadox || isTripped,
    isUnlocked,
  });

  return (
    <Field
      className={`flex min-h-[102px] flex-col justify-between rounded-card border p-3 transition-colors ${STATION_TONE_CLASSES[tone]}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-[3px] border border-input bg-background/60 font-mono text-xs font-bold text-foreground">
              {control.shortLabel}
            </span>
            <FieldLabel className="cursor-pointer font-ui text-sm font-semibold text-foreground">
              {control.label}
            </FieldLabel>
          </div>
          <FieldDescription className="mt-1 font-ui text-[11px] leading-4 text-muted-foreground">
            {subtitleText}
            <span className="sr-only">
              . {describeOccupants(state, source, isParadox)}.
            </span>
          </FieldDescription>
        </div>

        <Switch
          checked={state.isEnergized}
          onCheckedChange={(checked, details) =>
            onControlChange(control.id, checked, details.source, details.cancel)
          }
          className="relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border border-input bg-background/70 p-0.5 transition-colors data-checked:border-emerald-400/70 data-checked:bg-emerald-500/30"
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
