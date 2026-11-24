"use client";

import { Field, FieldLabel } from "@ui-sdk/react/field";
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control";
import * as React from "react";

import type { Cpu } from "@/lib/builds/riscv/computer";
import type {
  FromWorker,
  Program,
  ToWorker,
} from "@/lib/builds/riscv/computer.worker";

import { Button } from "@/components/ui/button";
import { keyCode, screenHeight, screenWidth } from "@/lib/riscv/devices";

const programs: { value: Program; label: string }[] = [
  { value: "square", label: "Square" },
  { value: "doom", label: "Doom" },
];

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
  "cursor-default rounded-[3px] px-2.5 py-1 text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring data-checked:text-foreground data-disabled:opacity-50";

const help: Record<Program, { screen: string; text: string }> = {
  square: {
    screen:
      "Screen. Arrow keys turn the square, space changes its color and Escape stops the program.",
    text: "Click the screen, then turn the square with the arrow keys. Space changes its color and Escape stops the program. The square moves a pixel every 400 instructions on either CPU, and switching CPU hands it over mid-run, where it is.",
  },
  doom: {
    screen:
      "Screen. Arrow keys move and turn, Control fires, space opens doors and Escape opens the menu.",
    text: "Click the screen to play. Arrow keys move and turn, Control fires, space opens doors, Alt strafes and Shift runs. Escape opens the menu and Enter picks. Doom's clock is 122.5 million instructions a second, 3.5 million a tic. The gates can multiply too, but booting Doom would take them hours, so they wait for a hand-off from the emulator.",
  },
};

const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

interface Stats {
  count: number;
  frames: number;
  perSecond: number;
  halted: boolean;
  error?: string;
}

interface RiscvScreenProps {
  initialProgram: Program;
}

export function RiscvScreen({ initialProgram }: RiscvScreenProps) {
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const workerRef = React.useRef<Worker | null>(null);
  const runRef = React.useRef(0);
  const [program, setProgram] = React.useState<Program>(initialProgram);
  const [cpu, setCpu] = React.useState<Cpu>("emulator");
  const [failure, setFailure] = React.useState<string | null>(null);
  const [handing, setHanding] = React.useState(false);
  const [rate, setRate] = React.useState(rates[0] ?? 10_000);
  const [running, setRunning] = React.useState(true);
  const [ready, setReady] = React.useState(false);
  const [stats, setStats] = React.useState<Stats | null>(null);

  const send = (message: ToWorker) => workerRef.current?.postMessage(message);

  const start = (nextProgram: Program, nextCpu: Cpu) => {
    setReady(false);
    setHanding(false);
    setStats(null);
    setFailure(null);
    setRunning(true);
    send({ type: "running", running: true });
    runRef.current++;
    send({
      type: "start",
      run: runRef.current,
      program: nextProgram,
      cpu: nextCpu,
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
        setHanding(false);
      } else if (message.type === "failed") {
        setFailure(message.error);
      } else {
        setStats(message);
      }
    });
    worker.postMessage({
      type: "start",
      run: runRef.current,
      program: initialProgram,
      cpu: "emulator",
      rate: rates[0] ?? 10_000,
    } satisfies ToWorker);
    return () => worker.terminate();
  }, [initialProgram]);

  const onKey = (event: React.KeyboardEvent, pressed: boolean) => {
    const key = keyCode(event.key);
    if (key === undefined) return;
    // Control is Doom's fire key, so only Control with a letter or digit is
    // left to the browser, and arrows and space still reach the program.
    const shortcut =
      event.metaKey ||
      (event.ctrlKey && event.key.length === 1 && event.key !== " ");
    if (pressed && shortcut) return;
    event.preventDefault();
    if (event.repeat) return;
    send({ type: "key", key, pressed });
  };

  const label = cpu === "gates" ? "The NAND gates" : "The emulator";
  const verb = cpu === "gates" ? "are" : "is";
  const status = failure
    ? failure
    : !ready
      ? handing
        ? `Handing the program to the ${cpu === "gates" ? "NAND gates" : "emulator"}…`
        : cpu === "gates"
          ? "Building the gate core…"
          : program === "doom"
            ? "Loading Doom and Freedoom…"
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
          <FieldLabel className="text-xs text-muted-foreground">
            Program
          </FieldLabel>
          <SegmentedControl
            className={segmented}
            value={program}
            onValueChange={(value) => {
              if (!value) return;
              setProgram(value);
              const nextCpu = value === "doom" ? "emulator" : cpu;
              setCpu(nextCpu);
              start(value, nextCpu);
            }}
          >
            <SegmentedControlIndicator className={indicator} />
            {programs.map((option) => (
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
          <FieldLabel className="text-xs text-muted-foreground">CPU</FieldLabel>
          <SegmentedControl
            className={segmented}
            value={cpu}
            onValueChange={(value) => {
              if (!value) return;
              setCpu(value);
              if (!handing && (!ready || stats?.halted || failure)) {
                start(program, value);
                return;
              }
              setReady(false);
              setHanding(true);
              send({ type: "cpu", cpu: value });
            }}
          >
            <SegmentedControlIndicator className={indicator} />
            {cpus.map((option) => (
              <SegmentedControlItem
                key={option.value}
                value={option.value}
                disabled={program === "doom" && option.value === "gates"}
                className={item}
              >
                {option.label}
              </SegmentedControlItem>
            ))}
          </SegmentedControl>
        </Field>
        {program === "square" && (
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
        )}
        <div className="flex gap-1">
          <Button
            disabled={!ready || stats?.halted || failure !== null}
            onClick={() => {
              setRunning(!running);
              send({ type: "running", running: !running });
            }}
          >
            {running ? "Pause" : "Run"}
          </Button>
          <Button onClick={() => start(program, cpu)}>Restart</Button>
        </div>
      </div>
      <canvas
        ref={canvasRef}
        width={screenWidth}
        height={screenHeight}
        tabIndex={0}
        aria-label={help[program].screen}
        onKeyDown={(event) => onKey(event, true)}
        onKeyUp={(event) => onKey(event, false)}
        className="aspect-[8/5] w-full max-w-[960px] rounded-md border border-border bg-black [image-rendering:pixelated] focus-visible:outline-2 focus-visible:outline-ring"
      />
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {status}
      </p>
      <p className="max-w-[640px] text-center text-sm text-muted-foreground">
        {help[program].text}
      </p>
    </div>
  );
}
