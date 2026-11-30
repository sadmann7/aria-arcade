"use client";

import {
  Meter,
  MeterIndicator,
  MeterLabel,
  MeterTrack,
  MeterValue,
} from "@ui-sdk/react/meter";

import type { UiSnapshot } from "@/hooks/popover-hell/use-popover-hell-game";

import { CORES_PER_WAVE } from "@/lib/popover-hell/engine";

interface FlightTelemetryProps {
  ui: UiSnapshot;
  best: number;
  activeElementId: string;
  isEmpReady: boolean;
}

const LABEL_CLASS =
  "font-mono text-[10px] tracking-[0.08em] whitespace-nowrap text-muted-foreground uppercase sm:text-[11px] sm:tracking-[0.1em]";

export function FlightTelemetry({
  ui,
  best,
  activeElementId,
  isEmpReady,
}: FlightTelemetryProps) {
  return (
    <section
      aria-label="Flight telemetry"
      className="silk-glass grid grid-cols-3 gap-2.5 rounded-card p-2.5 sm:grid-cols-6 sm:gap-4 sm:px-4 sm:py-3"
    >
      <div className="flex flex-col gap-0.5">
        <span className={LABEL_CLASS}>activeElement</span>
        <span
          data-testid="telemetry-active-node"
          className="font-mono text-sm font-semibold text-ring tabular-nums sm:text-base"
        >
          Node {activeElementId}
        </span>
      </div>

      <div className="flex flex-col gap-1">
        <span className={LABEL_CLASS}>Shields</span>
        <Meter
          value={ui.shields}
          max={ui.maxShields}
          aria-label="Shields"
          getValueLabel={(value, details) =>
            `${value} of ${details.max} shields remaining`
          }
          data-testid="telemetry-shields"
          className="flex items-center gap-1.5 pt-0.5"
        >
          {Array.from({ length: ui.maxShields }, (_, index) => (
            <span
              key={index}
              aria-hidden="true"
              data-intact={index < ui.shields ? "" : undefined}
              className="h-3.5 w-6 rounded-[2px] border border-primary/40 bg-muted transition-colors data-intact:border-ring data-intact:bg-primary data-intact:shadow-[0_0_10px_color-mix(in_srgb,var(--color-primary)_65%,transparent)]"
            />
          ))}
        </Meter>
      </div>

      <div className="flex flex-col gap-0.5">
        <span className={LABEL_CLASS}>Score · Best</span>
        <span
          data-testid="telemetry-score"
          className="font-mono text-sm font-semibold text-foreground tabular-nums sm:text-base"
        >
          {ui.score}{" "}
          <span className="text-xs font-normal text-muted-foreground">
            / {Math.max(best, ui.score)}
          </span>
        </span>
      </div>

      <div className="flex flex-col gap-0.5">
        <span className={LABEL_CLASS}>Wave · Cores</span>
        <span
          data-testid="telemetry-wave"
          className="font-mono text-sm font-semibold text-foreground tabular-nums sm:text-base"
        >
          W{ui.wave}{" "}
          <span className="text-xs font-normal text-muted-foreground">
            ({ui.cores % CORES_PER_WAVE}/{CORES_PER_WAVE})
          </span>
        </span>
      </div>

      <div className="flex flex-col gap-0.5">
        <span className={LABEL_CLASS}>Grazes · Flips</span>
        <span
          data-testid="telemetry-grazes"
          className="font-mono text-sm font-semibold text-foreground tabular-nums sm:text-base"
        >
          {ui.grazes}{" "}
          <span className="text-xs font-normal text-muted-foreground">
            · {ui.flips}
          </span>
        </span>
      </div>

      <Meter
        value={ui.empCharge}
        data-ready={isEmpReady ? "" : undefined}
        className="group/emp flex flex-col gap-1"
      >
        <div className="flex items-center justify-between font-mono text-[10px] tracking-[0.08em] whitespace-nowrap uppercase sm:text-[11px] sm:tracking-[0.1em]">
          <MeterLabel className="text-muted-foreground group-data-ready/emp:font-semibold group-data-ready/emp:text-(--hell-sky)">
            {isEmpReady ? "EMP READY" : "EMP"}
          </MeterLabel>
          <MeterValue className="text-foreground tabular-nums" />
        </div>
        <MeterTrack className="h-2.5 w-full overflow-hidden rounded-[2px] border border-border bg-muted">
          <MeterIndicator className="h-full bg-primary transition-[width] duration-150 group-data-ready/emp:bg-(--hell-sky) group-data-ready/emp:shadow-[0_0_12px_color-mix(in_srgb,var(--hell-sky)_85%,transparent)]" />
        </MeterTrack>
      </Meter>
    </section>
  );
}
