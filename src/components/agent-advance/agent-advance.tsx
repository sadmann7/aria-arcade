"use client";

import type { AgentAction } from "@ui-sdk/react/agent";

import {
  FileInput,
  FileInputDropzone,
  FileInputTrigger,
} from "@ui-sdk/react/file-input";
import {
  NumberInput,
  NumberInputControl,
  NumberInputDecrement,
  NumberInputGroup,
  NumberInputIncrement,
} from "@ui-sdk/react/number-input";
import * as React from "react";

import type { GbaButton } from "@/lib/agent-advance/buttons";

import { useConsole } from "@/hooks/agent-advance/use-console";
import {
  connectConsoleAgent,
  onAgentStep,
  reportConsoleStep,
} from "@/lib/agent-advance/agent";

import { Controller } from "./controller";
import { GameConsoleRoot, GameConsoleScreen } from "./game-console-parts";
import { SettingSwitch } from "./setting-switch";
import { Shell } from "./shell";

interface LogEntry {
  id: number;
  text: string;
}

const hints = [
  { key: "Arrow keys", caps: ["←", "↑", "↓", "→"], hint: "D-pad" },
  { key: "Z X", caps: ["Z", "X"], hint: "A · B" },
  { key: "A S", caps: ["A", "S"], hint: "L · R" },
  { key: "Enter", caps: ["Enter"], hint: "Start" },
  { key: "Backspace", caps: ["⌫"], hint: "Select" },
];

const maxLogEntries = 40;

function describeStep(step: AgentAction) {
  const args = step.args.map((arg) => JSON.stringify(arg)).join(", ");
  return `${step.action}(${args}) on ${step.label ?? step.ref}`;
}

function messageOf(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

function newLines(before: string, after: string) {
  const seen = new Set(before.split("\n"));
  return after
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line && !seen.has(line))
    .slice(0, 3);
}

export function AgentAdvance() {
  const gba = useConsole();
  const [isStepMode, setIsStepMode] = React.useState(false);
  const [holdFrames, setHoldFrames] = React.useState(6);
  const [settleFrames, setSettleFrames] = React.useState(30);
  const [log, setLog] = React.useState<LogEntry[]>([]);
  const [lastInput, setLastInput] = React.useState("—");
  const [announcement, setAnnouncement] = React.useState("");
  const [romName, setRomName] = React.useState("µCity Advance");
  const [romError, setRomError] = React.useState<string | null>(null);
  const nextLogIdRef = React.useRef(1);

  React.useEffect(() => connectConsoleAgent(), []);

  React.useEffect(
    () =>
      onAgentStep((step) => {
        const id = nextLogIdRef.current;
        nextLogIdRef.current += 1;
        setLog((entries) =>
          [{ id, text: describeStep(step) }, ...entries].slice(
            0,
            maxLogEntries,
          ),
        );
      }),
    [],
  );

  const onStepModeChange = (isChecked: boolean) => {
    setIsStepMode(isChecked);
    gba.setRunning(!isChecked);
  };

  const run = (buttons: GbaButton[], frames: number, settle: number) => {
    const before = gba.text;
    const label = buttons.length ? buttons.join(" and ") : "Waited";
    setLastInput(buttons.length ? buttons.join(" + ") : `Wait ${frames}`);
    const pressing = gba.press(buttons, frames, settle);
    pressing.then(
      (result) => {
        const lines = newLines(before, result.text);
        setAnnouncement(
          lines.length ? `${label}. ${lines.join(". ")}` : `${label}.`,
        );
      },
      (error: unknown) => setAnnouncement(messageOf(error)),
    );
    return pressing;
  };

  const runAgentStep = (
    buttons: GbaButton[],
    frames: number,
    settle: number,
  ) => {
    reportConsoleStep();
    return run(buttons, frames, settle);
  };

  const onKey = (button: GbaButton, isDown: boolean) => {
    if (!isStepMode) {
      if (isDown) setLastInput(button);
      gba.hold(button, isDown);
      return;
    }
    if (isDown) void run([button], holdFrames, settleFrames);
  };

  const onRom = async (files: File[]) => {
    const [file] = files;
    if (!file) return;
    setRomError(null);
    try {
      await gba.loadRom(await file.arrayBuffer());
      setRomName(file.name.replace(/\.gba$/i, ""));
    } catch (error) {
      const message = `Couldn't load ${file.name}. ${messageOf(error)}`;
      setRomError(message);
      setAnnouncement(message);
    }
  };

  return (
    <Shell
      title="Agent Advance"
      subtitle="A Game Boy Advance an agent plays through UI SDK"
      hints={hints}
      stats={[
        { label: "Frame", isAccent: true, value: gba.frame },
        { label: "Clock", value: isStepMode ? "Step" : "Live" },
        { label: "Input", value: lastInput },
      ]}
      stageClassName="flex-col gap-6 xl:flex-row"
      drawer={{
        label: "Agent",
        title: "Agent",
        swatches: ["#a78bfa", "#38bdf8", "#34d399", "#ffc23d"],
        isOpenAtFirst: true,
        content: (
          <>
            <SettingSwitch
              label="Freeze between presses"
              isChecked={isStepMode}
              onCheckedChange={onStepModeChange}
            />
            <p className="font-ui text-[13px] leading-5 text-muted-foreground">
              The game stops while the agent thinks, then runs only the frames
              each press needs.
            </p>
            <FrameField
              label="Hold frames"
              value={holdFrames}
              onValueChange={setHoldFrames}
            />
            <FrameField
              label="Settle frames"
              value={settleFrames}
              onValueChange={setSettleFrames}
            />
            <section
              aria-labelledby="agent-log-title"
              className="flex flex-col gap-2"
            >
              <h3
                id="agent-log-title"
                className="font-ui text-sm leading-5 font-semibold"
              >
                Agent steps
              </h3>
              {log.length === 0 ? (
                <p className="font-ui text-[13px] leading-5 text-muted-foreground">
                  No steps yet. Call{" "}
                  <code className="font-mono text-foreground">
                    agentAdvance.act()
                  </code>{" "}
                  from the console, or connect a WebMCP browser agent.
                </p>
              ) : (
                <ol className="flex max-h-60 flex-col gap-1 overflow-y-auto font-mono text-xs leading-5 text-secondary-foreground">
                  {log.map((entry) => (
                    <li key={entry.id}>{entry.text}</li>
                  ))}
                </ol>
              )}
            </section>
            <FileInput
              accept=".gba"
              onValueChange={(files) => void onRom(files)}
              className="flex flex-col gap-2"
            >
              <FileInputDropzone className="flex flex-col items-start gap-2 rounded-control border border-dashed border-border p-3 font-ui text-[13px] leading-5 text-muted-foreground data-drag-over:border-primary">
                Play your own .gba file. It stays in this tab.
                <FileInputTrigger className="rounded-control bg-foreground/8 px-3 py-1.5 font-medium text-foreground hover:bg-foreground/14">
                  Load a game
                </FileInputTrigger>
              </FileInputDropzone>
              {romError ? (
                <p className="font-ui text-[13px] leading-5 text-destructive">
                  {romError}
                </p>
              ) : null}
            </FileInput>
          </>
        ),
      }}
    >
      <GameConsoleRoot
        aria-label="Game Boy Advance"
        value={gba.text}
        frame={gba.frame}
        holdFrames={holdFrames}
        onPress={(buttons, frames) =>
          runAgentStep(buttons, frames, settleFrames)
        }
        onWait={(frames) => runAgentStep([], frames, 0)}
        onKey={onKey}
        className="flex min-w-0 flex-1 flex-col items-center justify-center gap-6 rounded-sheet outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
      >
        <div className="relative w-full max-w-[720px]">
          <GameConsoleScreen
            ref={gba.canvasRef}
            className="aspect-[3/2] w-full rounded-control bg-black [image-rendering:pixelated]"
          />
          {gba.error || !gba.isReady ? (
            <p className="absolute inset-0 grid place-items-center rounded-control bg-black/75 p-6 text-center font-ui text-sm text-foreground">
              {gba.error ?? `Loading ${romName}…`}
            </p>
          ) : null}
        </div>
        <Controller
          onPress={(button) =>
            void run([button], holdFrames, isStepMode ? settleFrames : 0)
          }
        />
      </GameConsoleRoot>
      <section
        aria-labelledby="screen-text-title"
        className="silk-glass flex w-full shrink-0 flex-col gap-3 rounded-sheet p-4 xl:w-[22rem]"
      >
        <h2
          id="screen-text-title"
          className="font-display text-lg leading-6 tracking-[-0.02em]"
        >
          What the agent reads
        </h2>
        <p className="font-ui text-[13px] leading-5 text-muted-foreground">
          Text read from {romName}&apos;s tile layers. A • is a tile outside the
          font, often a cursor.
        </p>
        <pre className="min-h-40 overflow-x-auto rounded-control bg-black/40 p-3 font-mono text-xs leading-[1.45] text-foreground">
          {gba.text || "No text on screen."}
        </pre>
      </section>
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>
    </Shell>
  );
}

interface FrameFieldProps {
  label: string;
  value: number;
  onValueChange: (value: number) => void;
}

function FrameField({ label, value, onValueChange }: FrameFieldProps) {
  return (
    <NumberInput
      value={value}
      min={1}
      max={600}
      onValueChange={(next) => {
        if (next !== null) onValueChange(next);
      }}
      className="flex items-center justify-between gap-3"
    >
      <span className="font-ui text-sm leading-5">{label}</span>
      <NumberInputGroup className="flex h-9 items-center rounded-control bg-foreground/8">
        <NumberInputDecrement
          aria-label={`Fewer ${label.toLowerCase()}`}
          className="grid h-full w-8 place-items-center hover:bg-foreground/10"
        >
          −
        </NumberInputDecrement>
        <NumberInputControl
          aria-label={label}
          className="h-full w-12 bg-transparent text-center font-mono text-sm tabular-nums outline-none"
        />
        <NumberInputIncrement
          aria-label={`More ${label.toLowerCase()}`}
          className="grid h-full w-8 place-items-center hover:bg-foreground/10"
        >
          +
        </NumberInputIncrement>
      </NumberInputGroup>
    </NumberInput>
  );
}
