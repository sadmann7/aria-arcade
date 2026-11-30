import type { ChangeDetails } from "@ui-sdk/core";

import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field";
import {
  Meter,
  MeterIndicator,
  MeterLabel,
  MeterTrack,
  MeterValue,
} from "@ui-sdk/react/meter";
import { Switch, SwitchThumb } from "@ui-sdk/react/switch";
import { Toggle } from "@ui-sdk/react/toggle";
import { cn } from "cn";

import {
  type InterlockId,
  INTERLOCKS,
  type ReactorState,
} from "@/lib/containment-breach/engine";

import { ActorPill } from "./actor-pill";

interface InterlockPanelProps {
  interlocks: ReactorState["interlocks"];
  cloakedInterlock: InterlockId | null;
  cloakEnergy: number;
  lastInterlockActor: ReactorState["lastInterlockActor"];
  onCheckedChange: (
    id: InterlockId,
    checked: boolean,
    details: ChangeDetails,
  ) => void;
  onCloakToggle: (id: InterlockId) => void;
}

export function InterlockPanel({
  interlocks,
  cloakedInterlock,
  cloakEnergy,
  lastInterlockActor,
  onCheckedChange,
  onCloakToggle,
}: InterlockPanelProps) {
  return (
    <div className="rounded-card border border-border bg-background/60 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-ui text-sm leading-5 font-semibold text-foreground">
            Containment interlocks
          </h2>
          <span className="rounded-[2px] border border-sky-400/35 bg-sky-400/10 px-1.5 py-0.5 font-mono text-[10px] leading-4 whitespace-nowrap text-sky-300">
            data-agent-hidden stealth
          </span>
        </div>
        <div data-agent-hidden="" className="w-44">
          <Meter value={Math.round(cloakEnergy)} min={0} max={100}>
            <div className="flex items-center justify-between font-mono text-[10px] leading-4 text-muted-foreground">
              <MeterLabel>Cloak capacitor</MeterLabel>
              <MeterValue className="tabular-nums" />
            </div>
            <MeterTrack className="mt-1 h-1.5 w-full overflow-hidden rounded-[2px] bg-muted">
              <MeterIndicator className="h-full bg-sky-400 transition-[width] duration-150 ease-out" />
            </MeterTrack>
          </Meter>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
        {INTERLOCKS.map((meta) => {
          const isEngaged = interlocks[meta.id];
          const isCloaked = cloakedInterlock === meta.id;
          const actor = lastInterlockActor[meta.id];
          return (
            <div
              key={meta.id}
              className={cn(
                "flex flex-col justify-between gap-2.5 rounded-control border p-3 transition-colors duration-150",
                isCloaked
                  ? "border-dashed border-sky-400/65 bg-sky-400/8"
                  : isEngaged
                    ? "border-border bg-card/80"
                    : "border-destructive/55 bg-destructive/10",
              )}
            >
              <div
                data-agent-hidden={isCloaked ? "" : undefined}
                className="flex items-start justify-between gap-2"
              >
                <Field className="flex w-full items-start justify-between gap-2">
                  <div className="min-w-0">
                    <FieldLabel className="block font-ui text-xs font-semibold text-foreground">
                      {meta.label}
                    </FieldLabel>
                    <FieldDescription className="mt-0.5 font-mono text-[10px] text-muted-foreground">
                      {isCloaked
                        ? "HIDDEN FROM SNAPSHOT"
                        : isEngaged
                          ? "SEALED"
                          : `OPEN · -${meta.drainPerSecond}%/s`}
                    </FieldDescription>
                  </div>
                  <Switch
                    checked={isEngaged}
                    onCheckedChange={(checked, details) =>
                      onCheckedChange(meta.id, checked, details)
                    }
                    className="relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border border-border bg-muted p-0.5 transition-colors duration-150 data-checked:border-emerald-400/60 data-checked:bg-emerald-500/30"
                  >
                    <SwitchThumb className="block size-4.5 rounded-full bg-foreground transition-transform duration-150 ease-out data-checked:translate-x-5 data-checked:bg-emerald-300" />
                  </Switch>
                </Field>
              </div>

              <div
                data-agent-hidden=""
                className="flex items-center justify-between gap-2 border-t border-divider pt-2"
              >
                <Toggle
                  aria-label={`Cloak ${meta.label}`}
                  aria-keyshortcuts={meta.shortcut}
                  pressed={isCloaked}
                  onPressedChange={() => onCloakToggle(meta.id)}
                  className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-[2px] border border-border bg-background/70 px-2 font-mono text-[10px] font-semibold text-muted-foreground transition-[background-color,color,border-color,transform] duration-150 hover:text-foreground active:scale-[0.97] data-pressed:border-sky-400/60 data-pressed:bg-sky-400/20 data-pressed:text-sky-200"
                >
                  {(toggleState) =>
                    toggleState.pressed
                      ? `Cloaked [${meta.shortcut}]`
                      : `Cloak [${meta.shortcut}]`
                  }
                </Toggle>
                <ActorPill actor={actor} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
