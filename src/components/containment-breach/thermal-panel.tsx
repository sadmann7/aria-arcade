import type { ChangeDetails } from "@ui-sdk/core";

import { Field, FieldLabel } from "@ui-sdk/react/field";
import {
  Slider,
  SliderControl,
  SliderIndicator,
  SliderThumb,
  SliderTrack,
  SliderValue,
} from "@ui-sdk/react/slider";
import { cn } from "cn";

import {
  type ActorMark,
  THERMAL_CRITICAL_MIN,
  THERMAL_SAFE_MAX,
} from "@/lib/containment-breach/engine";

import { ActorPill } from "./actor-pill";

interface ThermalPanelProps {
  thermalOutput: number;
  thermalPerSecond: number;
  actor: ActorMark | null;
  onValueChange: (value: number, details: ChangeDetails) => void;
}

export function ThermalPanel({
  thermalOutput,
  thermalPerSecond,
  actor,
  onValueChange,
}: ThermalPanelProps) {
  return (
    <div className="rounded-card border border-border bg-background/60 p-4">
      <Field>
        <Slider
          value={Math.round(thermalOutput)}
          min={0}
          max={100}
          step={1}
          onValueChange={onValueChange}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <FieldLabel className="font-ui text-sm leading-5 font-semibold text-foreground">
                Thermal output
              </FieldLabel>
              <span className="rounded-[2px] border border-border bg-muted/60 px-1.5 py-0.5 font-mono text-[10px] leading-4 whitespace-nowrap text-muted-foreground">
                Slider · tug-of-war
              </span>
              <ActorPill actor={actor} />
            </div>
            <div className="flex items-baseline gap-2.5 font-mono leading-6">
              <span
                className={cn(
                  "text-xs leading-4 tabular-nums",
                  thermalPerSecond > 0
                    ? "text-destructive"
                    : "text-emerald-300",
                )}
              >
                {thermalPerSecond >= 0 ? "+" : ""}
                {thermalPerSecond.toFixed(1)}°/s
              </span>
              <SliderValue className="text-lg leading-6 font-semibold text-foreground tabular-nums">
                {(sliderState) => {
                  const raw = Array.isArray(sliderState.value)
                    ? (sliderState.value[0] ?? 0)
                    : sliderState.value;
                  return `${Math.round(raw)}%`;
                }}
              </SliderValue>
            </div>
          </div>

          <SliderControl className="mt-3 flex h-7 cursor-pointer items-center">
            <SliderTrack className="relative h-2.5 w-full rounded-[2px] bg-muted">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 right-0 rounded-r-[2px] bg-destructive/20"
                style={{ width: `${100 - THERMAL_CRITICAL_MIN}%` }}
              />
              <SliderIndicator
                className={cn(
                  "absolute h-full rounded-[2px] transition-colors duration-150",
                  thermalOutput >= THERMAL_CRITICAL_MIN
                    ? "bg-destructive"
                    : thermalOutput > THERMAL_SAFE_MAX
                      ? "bg-amber-400"
                      : "bg-primary",
                )}
              />
              <SliderThumb className="top-1/2 size-5 -translate-x-1/2 -translate-y-1/2 cursor-grab rounded-[3px] border-2 border-background bg-foreground shadow-[0_2px_10px_rgba(0,0,0,0.65)] transition-transform duration-150 active:scale-110 active:cursor-grabbing has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring" />
            </SliderTrack>
          </SliderControl>

          <div className="mt-1.5 flex items-center justify-between font-mono text-[10px] text-faint-foreground">
            <span>0% SAFE</span>
            <span>65% WARN</span>
            <span className="text-destructive/90">78% MELTDOWN</span>
            <span>100%</span>
          </div>
        </Slider>
      </Field>
    </div>
  );
}
