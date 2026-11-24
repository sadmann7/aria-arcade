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
import {
  clockLamp,
  clockOn,
  dSwitch,
  load,
  qLamp,
  registerBits,
} from "@/lib/builds/register";
import { cn } from "@/lib/cn";

export interface ReadoutProps {
  className?: string;
  switches: Signals;
  signals: Signals;
  stable: boolean;
  tick: number;
}

const panel = "flex items-center gap-3 px-3.5 py-2.5 font-mono";

export function AdderReadout({
  className,
  switches,
  signals,
  stable,
  tick,
}: ReadoutProps) {
  const a = readNumber(switches, aSwitch);
  const b = readNumber(switches, bSwitch);
  const cin = switches[carryIn] ? 1 : 0;
  const sum = readSum(signals);
  const status = !stable ? "settling" : sum === a + b + cin ? "ok" : "off";
  return (
    <div className={cn(panel, className)} aria-live="off">
      <Value label="A" value={a} />
      <span className="text-muted-foreground">+</span>
      <Value label="B" value={b} />
      <span className="text-muted-foreground">+</span>
      <Value label="Carry" value={cin} digits={1} />
      <span className="text-muted-foreground">=</span>
      <Value label="Sum" value={sum} digits={bits + 1} />
      <Status state={status} tick={tick}>
        {status === "settling"
          ? "settling"
          : status === "ok"
            ? "settled"
            : "edited"}
      </Status>
    </div>
  );
}

export function RegisterReadout({
  className,
  switches,
  signals,
  stable,
  tick,
}: ReadoutProps) {
  const d = readNumber(switches, dSwitch, registerBits);
  const q = readNumber(signals, qLamp, registerBits);
  const running = Boolean(switches[clockOn]);
  const status = running ? "running" : stable ? "ok" : "settling";
  return (
    <div className={cn(panel, className)} aria-live="off">
      <Value label="D" value={d} />
      <span className="text-muted-foreground">→</span>
      <Value label="Q" value={q} />
      <Flag label="Clock" on={Boolean(signals[clockLamp])}>
        {signals[clockLamp] ? "high" : "low"}
      </Flag>
      <Flag label="Load" on={Boolean(switches[load])}>
        {switches[load] ? "on" : "off"}
      </Flag>
      <Status state={status} tick={tick}>
        {status === "running"
          ? "clock on"
          : status === "ok"
            ? "settled"
            : "settling"}
      </Status>
    </div>
  );
}

interface ValueProps {
  label: string;
  value: number;
  digits?: number;
}

function Value({ label, value, digits = bits }: ValueProps) {
  return (
    <span className="grid justify-items-center">
      <Label>{label}</Label>
      <span className="text-xl/normal tabular-nums">{value}</span>
      <span className="text-[11px] text-muted-foreground">
        {value.toString(2).padStart(digits, "0")}
      </span>
    </span>
  );
}

interface FlagProps {
  label: string;
  on: boolean;
  children: React.ReactNode;
}

function Flag({ label, on, children }: FlagProps) {
  return (
    <span className="grid justify-items-center">
      <Label>{label}</Label>
      <span
        className="text-sm/[30px] text-muted-foreground data-on:text-signal"
        data-on={on ? "" : undefined}
      >
        {children}
      </span>
    </span>
  );
}

interface LabelProps {
  children: React.ReactNode;
}

function Label({ children }: LabelProps) {
  return (
    <span className="text-[10px] tracking-[0.08em] text-muted-foreground uppercase">
      {children}
    </span>
  );
}

interface StatusProps {
  state: "ok" | "off" | "settling" | "running";
  tick: number;
  children: React.ReactNode;
}

function Status({ state, tick, children }: StatusProps) {
  return (
    <span
      className="grid min-w-[72px] justify-items-start text-xs/normal data-[state=ok]:text-success data-[state=running]:text-signal data-[state=settling]:text-warning"
      data-state={state}
    >
      {children}
      <span className="text-muted-foreground">tick {tick}</span>
    </span>
  );
}
