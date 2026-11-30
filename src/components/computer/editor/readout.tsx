import * as React from "react";

import type { Signals } from "@/lib/computer/circuit/circuit";

import {
  aSwitch,
  bits,
  bSwitch,
  carryIn,
  readNumber,
  readSum,
} from "@/lib/computer/builds/adder";
import {
  accumulatorLamp,
  clockLamp as cpuClockLamp,
  clockOn as cpuClockOn,
  dataBits,
  decode,
  instructionLamp,
  pcBits,
  pcLamp,
  ramLamp,
  ramWords,
  readProgram,
  wordBits,
  zeroLamp,
} from "@/lib/computer/builds/cpu";
import {
  clockLamp,
  clockOn,
  dSwitch,
  load,
  qLamp,
  registerBits,
} from "@/lib/computer/builds/register";
import {
  clockPin,
  phaseOf,
  readInstruction,
  readPc,
  readRegister,
} from "@/lib/computer/builds/riscv/board";
import { cn } from "@/lib/computer/cn";
import { disassemble } from "@/lib/computer/riscv/isa";

export interface ReadoutProps {
  className?: string;
  switches: Signals;
  signals: Signals;
  stable: boolean;
  tick: number;
  rate?: number;
}

const panel = "flex items-center gap-3 px-3.5 py-2.5 font-mono";

export function AdderReadout({
  className,
  switches,
  signals,
  stable,
  tick,
  rate,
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
      <Status state={status} tick={tick} rate={rate}>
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
  rate,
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
      <Status state={status} tick={tick} rate={rate}>
        {status === "running"
          ? "clock on"
          : status === "ok"
            ? "settled"
            : "settling"}
      </Status>
    </div>
  );
}

export function CpuReadout({
  className,
  switches,
  signals,
  stable,
  tick,
  rate,
}: ReadoutProps) {
  const pc = readNumber(signals, pcLamp, pcBits);
  const word = readNumber(signals, instructionLamp, wordBits);
  const fetched = decode(word);
  const a = readNumber(signals, accumulatorLamp, dataBits);
  const program = readProgram(switches);
  const ram = Array.from({ length: ramWords }, (_, address) =>
    readNumber(signals, (bit) => ramLamp(address, bit), dataBits),
  );
  const running = Boolean(switches[cpuClockOn]);
  const status = running ? "running" : stable ? "ok" : "settling";
  return (
    <div
      className={cn(panel, "flex-col items-stretch", className)}
      aria-live="off"
    >
      <div className="flex items-center gap-3">
        <Value label="PC" value={pc} digits={pcBits} />
        <span className="grid justify-items-center">
          <Label>Fetched</Label>
          <span className="text-xl/normal">
            {fetched.op} {fetched.operand}
          </span>
          <span className="text-[11px] text-muted-foreground">
            {word.toString(2).padStart(wordBits, "0")}
          </span>
        </span>
        <Value label="A" value={a} />
        <Flag label="Zero" on={Boolean(signals[zeroLamp])}>
          {signals[zeroLamp] ? "yes" : "no"}
        </Flag>
        <Flag label="Clock" on={Boolean(signals[cpuClockLamp])}>
          {signals[cpuClockLamp] ? "high" : "low"}
        </Flag>
        <Status state={status} tick={tick} rate={rate}>
          {status === "running"
            ? "clock on"
            : status === "ok"
              ? "settled"
              : "settling"}
        </Status>
      </div>
      <ol className="grid grid-cols-4 gap-1 border-t border-border pt-2 text-xs/normal max-[720px]:grid-cols-2">
        {program.map((instruction, word) => (
          <li
            key={word}
            className="rounded-md px-1.5 py-0.5 text-muted-foreground data-current:bg-muted data-current:text-foreground"
            data-current={word === pc ? "" : undefined}
          >
            <span className="mr-1.5 text-muted-foreground">{word}</span>
            {instruction.op} {instruction.operand}
          </li>
        ))}
      </ol>
      <dl className="grid grid-cols-4 gap-1 border-t border-border pt-2 text-xs/normal">
        {ram.map((value, address) => (
          <div key={address} className="flex gap-1.5 px-1.5">
            <dt className="text-muted-foreground">M{address}</dt>
            <dd className="tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function hexWord(value: number) {
  return `0x${value.toString(16).padStart(8, "0")}`;
}

export function CoreReadout({
  className,
  switches,
  signals,
  stable,
  tick,
  rate,
}: ReadoutProps) {
  const word = readInstruction(switches);
  const pc = readPc(signals);
  const x1 = readRegister(signals, 1);
  const clock = Boolean(switches[clockPin]);
  return (
    <div className={cn(panel, className)} aria-live="off">
      <span className="grid justify-items-center">
        <Label>PC</Label>
        <span className="text-xl/normal tabular-nums">{pc}</span>
        <span className="text-[11px] text-muted-foreground">{hexWord(pc)}</span>
      </span>
      <span className="grid justify-items-center">
        <Label>Read</Label>
        <span className="text-xl/normal">{disassemble(word) ?? "unknown"}</span>
        <span className="text-[11px] text-muted-foreground">
          {hexWord(word)}
        </span>
      </span>
      <span className="grid justify-items-center">
        <Label>x1</Label>
        <span className="text-xl/normal tabular-nums">{x1}</span>
        <span className="text-[11px] text-muted-foreground">{hexWord(x1)}</span>
      </span>
      <Flag label="Phase" on={phaseOf(signals) !== "fetch"}>
        {phaseOf(signals)}
      </Flag>
      <Flag label="Clock" on={clock}>
        {clock ? "high" : "low"}
      </Flag>
      <Status state={stable ? "ok" : "settling"} tick={tick} rate={rate}>
        {stable ? "settled" : "settling"}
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
  rate?: number;
  children: React.ReactNode;
}

function formatRate(rate: number) {
  if (rate >= 1_000_000) return `${(rate / 1_000_000).toFixed(1)}M`;
  if (rate >= 1000) return `${Math.round(rate / 1000)}k`;
  return `${rate}`;
}

function Status({ state, tick, rate, children }: StatusProps) {
  return (
    <span
      className="grid min-w-[72px] justify-items-start text-xs/normal data-[state=ok]:text-success data-[state=running]:text-signal data-[state=settling]:text-warning"
      data-state={state}
    >
      {children}
      <span className="text-muted-foreground">tick {tick}</span>
      {rate === undefined ? null : (
        <span className="text-muted-foreground">
          fast, {formatRate(rate)}/s
        </span>
      )}
    </span>
  );
}
