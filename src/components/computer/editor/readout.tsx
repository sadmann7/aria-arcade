import * as React from "react";

import type { Signals } from "@/lib/circuit/circuit";

import {
  aSwitch,
  bits,
  bSwitch,
  carryIn,
  readNumber,
  readSum,
} from "@/lib/builds/adder";
import { cn } from "@/lib/cn";

interface AdderReadoutProps {
  className?: string;
  switches: Signals;
  signals: Signals;
  stable: boolean;
  tick: number;
}

export function AdderReadout({
  className,
  switches,
  signals,
  stable,
  tick,
}: AdderReadoutProps) {
  const a = readNumber(switches, aSwitch);
  const b = readNumber(switches, bSwitch);
  const cin = switches[carryIn] ? 1 : 0;
  const sum = readSum(signals);
  const status = !stable ? "settling" : sum === a + b + cin ? "ok" : "off";
  return (
    <div
      className={cn(
        "flex items-center gap-3 px-3.5 py-2.5 font-mono",
        className,
      )}
      aria-live="off"
    >
      <Readout label="A" value={a} />
      <span className="text-muted-foreground">+</span>
      <Readout label="B" value={b} />
      <span className="text-muted-foreground">+</span>
      <Readout label="Carry" value={cin} digits={1} />
      <span className="text-muted-foreground">=</span>
      <Readout label="Sum" value={sum} digits={bits + 1} />
      <span
        className="grid min-w-[72px] justify-items-start text-xs/normal data-[state=ok]:text-success data-[state=settling]:text-warning"
        data-state={status}
      >
        {status === "settling"
          ? "settling"
          : status === "ok"
            ? "settled"
            : "edited"}
        <span className="text-muted-foreground">tick {tick}</span>
      </span>
    </div>
  );
}

interface ReadoutProps {
  label: string;
  value: number;
  digits?: number;
}

function Readout({ label, value, digits = bits }: ReadoutProps) {
  return (
    <span className="grid justify-items-center">
      <span className="text-[10px] tracking-[0.08em] text-muted-foreground uppercase">
        {label}
      </span>
      <span className="text-xl/normal tabular-nums">{value}</span>
      <span className="text-[11px] text-muted-foreground">
        {value.toString(2).padStart(digits, "0")}
      </span>
    </span>
  );
}
