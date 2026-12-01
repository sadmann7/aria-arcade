"use client";

import { announce } from "@ui-sdk/core";
import {
  Resizable,
  ResizableHandle,
  ResizablePanel,
} from "@ui-sdk/react/resizable";
import {
  shortcuts,
  useShortcut,
  useShortcutHint,
} from "@ui-sdk/react/shortcuts";
import { Toggle } from "@ui-sdk/react/toggle";
import {
  Toolbar,
  ToolbarButton,
  ToolbarSeparator,
} from "@ui-sdk/react/toolbar";
import Link from "next/link";
import * as React from "react";

import {
  getJamAgent,
  hasWebMcp,
  type JamRoutine,
  registerDawWebMcp,
} from "@/lib/chiptune-daw/agent";
import { createSynthEngine, type SynthEngine } from "@/lib/chiptune-daw/audio";
import {
  computeStepMeters,
  findPresetByPattern,
  getPreset,
  type MeterLevels,
  type PresetId,
  stepDurationMs,
  type TrackId,
  type TrackPattern,
  type WaveformKind,
} from "@/lib/chiptune-daw/engine";

import { Arrangement } from "./arrangement";
import { Mixer } from "./mixer";
import { Sequencer } from "./sequencer";

const DAW_SCOPE = "chiptune-daw";

const DEFAULT_PRESET = getPreset("arcade-boss");

const KEY_HINTS = [
  { key: "P", cap: "P", hint: "Play / Stop" },
  { key: "R", cap: "R", hint: "Rewind" },
  { key: "M", cap: "M", hint: "Mute" },
  { key: "Brackets", cap: "[ ]", hint: "Tempo" },
  { key: "Arrow keys", cap: "← →", hint: "Step grid" },
];

const INITIAL_METERS: MeterLevels = {
  masterLeft: 0,
  masterRight: 0,
  drumBus: 0,
  synthBus: 0,
};

function subscribeToNothing() {
  return () => {};
}

function isSpaceTarget(element: Element | null) {
  return (
    element?.closest(
      "button, [role=row], [role=gridcell], [role=option], [role=radio], [role=checkbox], [role=switch]",
    ) != null
  );
}

export function ChiptuneDaw() {
  const [pattern, setPattern] = React.useState<TrackPattern>(
    () =>
      DEFAULT_PRESET?.pattern ?? {
        kick: [],
        snare: [],
        hihat: [],
        lead: [],
      },
  );
  const [waveform, setWaveform] = React.useState<WaveformKind>(
    DEFAULT_PRESET?.waveform ?? "square",
  );
  const [bpm, setBpm] = React.useState(DEFAULT_PRESET?.bpm ?? 132);
  const [masterGain, setMasterGain] = React.useState(78);
  const [loopBounds, setLoopBounds] = React.useState<[number, number]>([1, 16]);
  const [adsr, setAdsr] = React.useState<[number, number, number]>([
    40, 220, 640,
  ]);
  const [eqBands, setEqBands] = React.useState<[number, number, number]>([
    240, 1800, 5600,
  ]);

  const [isPlaying, setIsPlaying] = React.useState(false);
  const [isMuted, setIsMuted] = React.useState(false);
  const [hasMetronome, setHasMetronome] = React.useState(false);
  const [currentStep, setCurrentStep] = React.useState(0);
  const [meters, setMeters] = React.useState<MeterLevels>(INITIAL_METERS);
  const [agentStatus, setAgentStatus] = React.useState(
    "Agent bridge ready. Run a jam routine or drive controls through window.chiptuneAgent.",
  );

  const isWebMcpReady = React.useSyncExternalStore(
    subscribeToNothing,
    hasWebMcp,
    () => false,
  );

  const engineRef = React.useRef<SynthEngine | null>(null);
  const stepCursorRef = React.useRef(0);

  React.useEffect(() => {
    engineRef.current = createSynthEngine();
    const unregister = registerDawWebMcp();
    shortcuts.setScope(DAW_SCOPE, true);
    return () => {
      shortcuts.setScope(DAW_SCOPE, false);
      unregister();
      engineRef.current?.dispose();
      engineRef.current = null;
    };
  }, []);

  const runStep = React.useEffectEvent(() => {
    const minStep = loopBounds[0] - 1;
    const maxStep = loopBounds[1] - 1;
    let cursor = stepCursorRef.current;
    if (cursor < minStep || cursor > maxStep) {
      cursor = minStep;
    }

    const fallbackMeters = computeStepMeters(
      cursor,
      pattern,
      masterGain,
      isMuted,
    );
    const triggered =
      engineRef.current?.triggerStep(
        cursor,
        pattern,
        { waveform, bpm, masterGain, loopBounds, adsr, eqBands },
        isMuted,
        hasMetronome,
      ) ?? fallbackMeters;
    setCurrentStep(cursor);
    setMeters(engineRef.current?.readMeters(triggered) ?? triggered);
    stepCursorRef.current = cursor >= maxStep ? minStep : cursor + 1;
  });

  React.useEffect(() => {
    if (!isPlaying) return;
    const timer = setInterval(runStep, stepDurationMs(bpm));
    return () => clearInterval(timer);
  }, [isPlaying, bpm]);

  function setPlayback(next: boolean) {
    if (next) engineRef.current?.start();
    setIsPlaying(next);
    announce(next ? "Playing" : "Stopped");
  }

  function rewindPlayhead() {
    stepCursorRef.current = loopBounds[0] - 1;
    setCurrentStep(loopBounds[0] - 1);
    announce(`Rewound to step ${loopBounds[0]}`);
  }

  function changeTempo(delta: number) {
    const next = Math.min(180, Math.max(60, bpm + delta));
    setBpm(next);
    announce(`${next} BPM`);
  }

  useShortcut("p", () => setPlayback(!isPlaying), {
    scope: DAW_SCOPE,
    description: "Toggle DAW playback",
  });
  useShortcut("space", () => setPlayback(!isPlaying), {
    scope: DAW_SCOPE,
    description: "Toggle DAW playback when no control has focus",
    when: () => !isSpaceTarget(document.activeElement),
  });
  useShortcut("r", rewindPlayhead, {
    scope: DAW_SCOPE,
    description: "Rewind playhead to loop start",
  });
  useShortcut(
    "m",
    () => {
      setIsMuted(!isMuted);
      announce(isMuted ? "Unmuted" : "Muted");
    },
    { scope: DAW_SCOPE, description: "Toggle master mute" },
  );
  useShortcut("[", () => changeTempo(-4), {
    scope: DAW_SCOPE,
    description: "Decrease tempo",
  });
  useShortcut("]", () => changeTempo(4), {
    scope: DAW_SCOPE,
    description: "Increase tempo",
  });

  const playHint = useShortcutHint("p");
  const rewindHint = useShortcutHint("r");
  const muteHint = useShortcutHint("m");

  function applyPreset(nextId: string | null) {
    if (!nextId) return;
    const preset = getPreset(nextId as PresetId);
    if (!preset) return;
    setPattern({
      kick: [...preset.pattern.kick],
      snare: [...preset.pattern.snare],
      hihat: [...preset.pattern.hihat],
      lead: [...preset.pattern.lead],
    });
    setBpm(preset.bpm);
    setWaveform(preset.waveform);
  }

  function updateTrackSteps(trackId: TrackId, nextSteps: string[]) {
    setPattern((current) => ({ ...current, [trackId]: nextSteps }));
  }

  async function runJamRoutine(routine: JamRoutine) {
    const result = await getJamAgent().act({ steps: routine.steps });
    const status = result.ok
      ? `Agent executed "${routine.label}": ${routine.summary}`
      : `Agent jam error: ${result.error?.message ?? "Unknown failure"}`;
    setAgentStatus(status);
    announce(status, { priority: result.ok ? "polite" : "assertive" });
  }

  return (
    <main className="relative isolate flex min-h-dvh flex-col gap-4 overflow-x-clip px-4 pt-4 pb-5 sm:px-6 lg:h-dvh lg:min-h-[46rem]">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href="/"
            aria-label="All experiments"
            className="silk-glass grid size-10 shrink-0 place-items-center text-foreground hover:border-primary/60 hover:bg-foreground/10"
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" className="size-[18px]">
              <path
                d="M15 6l-6 6 6 6"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="square"
              />
            </svg>
          </Link>
          <div className="min-w-0">
            <h1 className="font-display text-[22px] leading-7 tracking-[-0.03em]">
              Chiptune DAW
            </h1>
            <p className="font-ui text-xs leading-4 text-muted-foreground">
              Waterfall arrangement, 16-step drum toggles, Web Audio synth &amp;
              live agent jam
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Toolbar
            aria-label="Transport"
            className="silk-glass flex items-center gap-1.5 rounded-control px-2 py-1.5"
          >
            <Toggle
              data-agent-confirm={
                isPlaying ? undefined : "Starts playing sound."
              }
              aria-keyshortcuts={playHint.ariaKeyshortcuts}
              pressed={isPlaying}
              onPressedChange={setPlayback}
              className="rounded-control px-3.5 py-1.5 font-ui text-xs font-semibold text-foreground transition-colors hover:bg-white/10 data-pressed:bg-primary data-pressed:text-primary-foreground"
            >
              Play
            </Toggle>
            <ToolbarButton
              aria-keyshortcuts={rewindHint.ariaKeyshortcuts}
              onClick={rewindPlayhead}
              className="rounded-control px-3 py-1.5 font-ui text-xs font-medium text-secondary-foreground hover:bg-white/10 hover:text-foreground"
            >
              Rewind
            </ToolbarButton>
            <ToolbarSeparator className="mx-0.5 h-4 w-px bg-white/15" />
            <Toggle
              data-agent-confirm={
                isPlaying && isMuted ? "Turns the sound back on." : undefined
              }
              aria-keyshortcuts={muteHint.ariaKeyshortcuts}
              pressed={isMuted}
              onPressedChange={setIsMuted}
              className="rounded-control px-3 py-1.5 font-ui text-xs font-medium text-secondary-foreground hover:bg-white/10 data-pressed:bg-destructive data-pressed:text-foreground"
            >
              Mute
            </Toggle>
            <Toggle
              pressed={hasMetronome}
              onPressedChange={setHasMetronome}
              className="rounded-control px-3 py-1.5 font-ui text-xs font-medium text-secondary-foreground hover:bg-white/10 data-pressed:bg-accent data-pressed:text-accent-foreground"
            >
              Metronome
            </Toggle>
          </Toolbar>

          <dl className="silk-glass flex items-center rounded-control px-1.5 py-1.5">
            <div className="flex items-baseline gap-1.5 px-3">
              <dt className="font-ui text-xs text-muted-foreground">BPM</dt>
              <dd className="font-mono text-sm font-semibold text-accent tabular-nums">
                {bpm}
              </dd>
            </div>
            <div className="flex items-baseline gap-1.5 border-l border-white/10 px-3">
              <dt className="font-ui text-xs text-muted-foreground">Step</dt>
              <dd className="font-mono text-sm font-semibold text-foreground tabular-nums">
                {String(currentStep + 1).padStart(2, "0")}/16
              </dd>
            </div>
            <div className="flex items-baseline gap-1.5 border-l border-white/10 px-3">
              <dt className="font-ui text-xs text-muted-foreground">Loop</dt>
              <dd className="font-mono text-sm font-semibold text-foreground tabular-nums">
                {loopBounds[0]}–{loopBounds[1]}
              </dd>
            </div>
          </dl>
        </div>
      </header>

      <div className="silk-stage flex min-h-0 flex-1 flex-col overflow-hidden rounded-stage p-3 sm:p-4">
        <Resizable
          aria-label="Studio layout"
          orientation="vertical"
          defaultLayout={[54, 46]}
          className="flex min-h-0 flex-1 flex-col gap-2"
        >
          <ResizablePanel
            id="daw-top"
            minSize={30}
            className="flex min-h-0 flex-col overflow-hidden max-md:flex-none!"
          >
            <Resizable
              aria-label="Arrangement and mixer"
              defaultLayout={[58, 42]}
              className="flex min-h-0 flex-1 gap-2 max-md:flex-col!"
            >
              <ResizablePanel
                id="daw-arrangement"
                minSize={32}
                className="silk-glass flex min-h-0 flex-col gap-2.5 overflow-hidden rounded-card p-3 max-md:flex-none!"
              >
                <Arrangement
                  pattern={pattern}
                  bpm={bpm}
                  loopBounds={loopBounds}
                  playheadMs={currentStep * stepDurationMs(bpm)}
                />
              </ResizablePanel>

              <ResizableHandle
                aria-label="Resize mixer"
                className="flex w-2 shrink-0 cursor-col-resize items-center justify-center rounded-full bg-white/5 hover:bg-primary/40 data-dragging:bg-primary max-md:hidden"
              >
                <span
                  aria-hidden="true"
                  className="h-8 w-0.5 rounded-full bg-white/30"
                />
              </ResizableHandle>

              <ResizablePanel
                id="daw-mixer"
                minSize={28}
                className="silk-glass flex min-h-0 flex-col gap-3 overflow-y-auto rounded-card p-3 max-md:flex-none!"
              >
                <Mixer
                  presetId={findPresetByPattern(pattern)?.value ?? null}
                  onPresetChange={applyPreset}
                  waveform={waveform}
                  onWaveformChange={setWaveform}
                  bpm={bpm}
                  onBpmChange={setBpm}
                  masterGain={masterGain}
                  onMasterGainChange={setMasterGain}
                  loopBounds={loopBounds}
                  onLoopBoundsChange={setLoopBounds}
                  adsr={adsr}
                  onAdsrChange={setAdsr}
                  eqBands={eqBands}
                  onEqBandsChange={setEqBands}
                  meters={isPlaying ? meters : INITIAL_METERS}
                  isPlaying={isPlaying}
                />
              </ResizablePanel>
            </Resizable>
          </ResizablePanel>

          <ResizableHandle
            aria-label="Resize sequencer"
            className="flex h-2 shrink-0 cursor-row-resize items-center justify-center rounded-full bg-white/5 hover:bg-primary/40 data-dragging:bg-primary max-md:hidden"
          >
            <span
              aria-hidden="true"
              className="h-0.5 w-10 rounded-full bg-white/30"
            />
          </ResizableHandle>

          <ResizablePanel
            id="daw-sequencer"
            minSize={28}
            className="silk-glass flex min-h-0 flex-col gap-3 overflow-y-auto rounded-card p-3 max-md:flex-none!"
          >
            <Sequencer
              pattern={pattern}
              onTrackChange={updateTrackSteps}
              loopBounds={loopBounds}
              activeStep={isPlaying ? currentStep : null}
              agentStatus={agentStatus}
              onJam={runJamRoutine}
            />
          </ResizablePanel>
        </Resizable>
      </div>

      <footer className="flex flex-wrap items-center justify-between gap-2">
        <ul
          aria-label="Keyboard shortcuts"
          className="silk-glass flex flex-wrap items-center gap-x-5 gap-y-1.5 rounded-control px-4 py-2"
        >
          {KEY_HINTS.map(({ key, cap, hint }) => (
            <li key={key} className="flex items-center gap-2">
              <kbd className="silk-keycap">
                <span aria-hidden="true">{cap}</span>
                <span className="sr-only">{key}</span>
              </kbd>
              <span className="font-ui text-xs text-secondary-foreground">
                {hint}
              </span>
            </li>
          ))}
        </ul>
        <span className="font-mono text-xs text-muted-foreground">
          {isWebMcpReady
            ? "WebMCP & window.chiptuneAgent ready"
            : "window.chiptuneAgent ready"}
        </span>
      </footer>
    </main>
  );
}
