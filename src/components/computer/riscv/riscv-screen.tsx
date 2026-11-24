"use client";

import { Field, FieldLabel } from "@ui-sdk/react/field";
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control";
import * as React from "react";

import type { Cpu } from "@/lib/builds/riscv/computer";
import type { FromWorker, ToWorker } from "@/lib/builds/riscv/computer.worker";

import { Button } from "@/components/ui/button";
import { keyCode, screenHeight, screenWidth } from "@/lib/riscv/devices";

const cpus: { value: Cpu; label: string }[] = [
  { value: "emulator", label: "Emulator" },
  { value: "gates", label: "NAND gates" },
];

const rates = [10_000, 100_000, 1_000_000];

const segmented =
  "relative isolate inline-flex rounded-md border border-input p-0.5 text-[13px] data-disabled:opacity-50";
const indicator =
  "absolute top-(--segmented-control-indicator-top) left-(--segmented-control-indicator-left) -z-10 h-(--segmented-control-indicator-height) w-(--segmented-control-indicator-width) rounded-[3px] bg-muted transition-[left,width] duration-200 data-[activation-direction=none]:transition-none";
const item =
  "cursor-default rounded-[3px] px-2.5 py-1 text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring data-checked:text-foreground";

const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

interface Stats {
  count: number;
  frames: number;
  perSecond: number;
  halted: boolean;
  error?: string;
}

function decode(base64: string) {
  return Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
}

interface RiscvScreenProps {
  program: string;
}

export function RiscvScreen({ program }: RiscvScreenProps) {
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const workerRef = React.useRef<Worker | null>(null);
  const runRef = React.useRef(0);
  const [cpu, setCpu] = React.useState<Cpu>("emulator");
  const [rate, setRate] = React.useState(rates[0] ?? 10_000);
  const [running, setRunning] = React.useState(true);
  const [ready, setReady] = React.useState(false);
  const [stats, setStats] = React.useState<Stats | null>(null);

  const send = (message: ToWorker) => workerRef.current?.postMessage(message);

  const start = (next: Cpu) => {
    setReady(false);
    setStats(null);
    setRunning(true);
    send({ type: "running", running: true });
    runRef.current++;
    send({
      type: "start",
      run: runRef.current,
      program: decode(program),
      cpu: next,
      rate,
    });
  };

  React.useEffect(() => {
    const worker = new Worker(
      new URL("../../lib/builds/riscv/computer.worker.ts", import.meta.url),
      { type: "module" },
    );
    workerRef.current = worker;
    const context = canvasRef.current?.getContext("2d");
    worker.addEventListener("message", (event: MessageEvent<FromWorker>) => {
      const message = event.data;
      if (message.run !== runRef.current) return;
      if (message.type === "frame") {
        const pixels = new Uint8ClampedArray(message.pixels);
        context?.putImageData(
          new ImageData(pixels, screenWidth, screenHeight),
          0,
          0,
        );
        requestAnimationFrame(() => worker.postMessage({ type: "frame" }));
      } else if (message.type === "ready") {
        setReady(true);
      } else {
        setStats(message);
      }
    });
    worker.postMessage({
      type: "start",
      run: runRef.current,
      program: decode(program),
      cpu: "emulator",
      rate: rates[0] ?? 10_000,
    } satisfies ToWorker);
    return () => worker.terminate();
  }, [program]);

  const onKey = (event: React.KeyboardEvent, pressed: boolean) => {
    const key = keyCode(event.key);
    if (key === undefined) return;
    const shortcut =
      event.metaKey || (event.ctrlKey && event.key !== "Control");
    if (pressed && shortcut) return;
    event.preventDefault();
    if (event.repeat) return;
    send({ type: "key", key, pressed });
  };

  const label = cpu === "gates" ? "The NAND gates" : "The emulator";
  const verb = cpu === "gates" ? "are" : "is";
  const status = !ready
    ? cpu === "gates"
      ? "Building the gate core…"
      : "Starting…"
    : stats?.error
      ? `${label} stopped after ${number.format(stats.count)} instructions: ${stats.error}`
      : stats?.halted
        ? `${label} stopped after ${number.format(stats.count)} instructions.`
        : `${label} ${verb} ${running ? "drawing" : "paused"}: frame ${number.format(stats?.frames ?? 0)}, ${number.format(stats?.count ?? 0)} instructions, ${number.format(stats?.perSecond ?? 0)} a second.`;

  return (
    <div className="flex flex-1 flex-col items-center gap-4 p-4">
      <div className="flex flex-wrap items-end justify-center gap-4">
        <Field className="flex flex-col gap-1">
          <FieldLabel className="text-xs text-muted-foreground">CPU</FieldLabel>
          <SegmentedControl
            className={segmented}
            value={cpu}
            onValueChange={(value) => {
              if (!value) return;
              setCpu(value);
              start(value);
            }}
          >
            <SegmentedControlIndicator className={indicator} />
            {cpus.map((option) => (
              <SegmentedControlItem
                key={option.value}
                value={option.value}
                className={item}
              >
                {option.label}
              </SegmentedControlItem>
            ))}
          </SegmentedControl>
        </Field>
        <Field className="flex flex-col gap-1">
          <FieldLabel className="text-xs text-muted-foreground">
            Emulator speed, instructions a second
          </FieldLabel>
          <SegmentedControl
            className={segmented}
            value={String(rate)}
            disabled={cpu === "gates"}
            onValueChange={(value) => {
              if (!value) return;
              setRate(Number(value));
              send({ type: "rate", rate: Number(value) });
            }}
          >
            <SegmentedControlIndicator className={indicator} />
            {rates.map((option) => (
              <SegmentedControlItem
                key={option}
                value={String(option)}
                className={item}
              >
                {number.format(option)}
              </SegmentedControlItem>
            ))}
          </SegmentedControl>
        </Field>
        <div className="flex gap-1">
          <Button
            disabled={!ready || stats?.halted}
            onClick={() => {
              setRunning(!running);
              send({ type: "running", running: !running });
            }}
          >
            {running ? "Pause" : "Run"}
          </Button>
          <Button onClick={() => start(cpu)}>Restart</Button>
        </div>
      </div>
      <canvas
        ref={canvasRef}
        width={screenWidth}
        height={screenHeight}
        tabIndex={0}
        aria-label="Screen. Arrow keys turn the square, space changes its color and Escape stops the program."
        onKeyDown={(event) => onKey(event, true)}
        onKeyUp={(event) => onKey(event, false)}
        className="aspect-[8/5] w-full max-w-[960px] rounded-md border border-border bg-black [image-rendering:pixelated] focus-visible:outline-2 focus-visible:outline-ring"
      />
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {status}
      </p>
      <p className="max-w-[640px] text-center text-sm text-muted-foreground">
        Click the screen, then turn the square with the arrow keys. Space
        changes its color and Escape stops the program. The square moves a pixel
        every 400 instructions on either CPU.
      </p>
    </div>
  );
}
