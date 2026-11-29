"use client";

import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import {
  Meter,
  MeterIndicator,
  MeterLabel,
  MeterTrack,
  MeterValue,
} from "@ui-sdk/react/meter";
import {
  Resizable,
  ResizableHandle,
  ResizablePanel,
} from "@ui-sdk/react/resizable";
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/react/select";
import {
  shortcuts,
  useShortcut,
  useShortcutHint,
} from "@ui-sdk/react/shortcuts";
import {
  Slider,
  SliderControl,
  SliderIndicator,
  SliderThumb,
  SliderTrack,
  SliderValue,
} from "@ui-sdk/react/slider";
import { Toggle, ToggleGroup } from "@ui-sdk/react/toggle";
import {
  Toolbar,
  ToolbarButton,
  ToolbarSeparator,
} from "@ui-sdk/react/toolbar";
import {
  createWaterfallController,
  visibleWaterfallRows,
  Waterfall,
  WaterfallAxis,
  WaterfallBar,
  WaterfallCell,
  WaterfallColumnHeader,
  WaterfallHeaderRow,
  WaterfallIndicator,
  WaterfallMark,
  WaterfallRow,
  WaterfallRowHeader,
} from "@ui-sdk/react/waterfall";
import Link from "next/link";
import * as React from "react";

import {
  getDawAgent,
  JAM_ROUTINES,
  type JamRoutine,
  registerDawWebMcp,
} from "./agent";
import { createSynthEngine, type SynthEngine } from "./audio";
import {
  buildArrangement,
  computeStepMeters,
  getPreset,
  type MeterLevels,
  type PresetId,
  PRESETS,
  STEP_IDS,
  stepDurationMs,
  type SynthConfig,
  type TrackId,
  type TrackPattern,
  TRACKS,
  type WaveformKind,
  WAVEFORMS,
} from "./engine";

const DAW_SCOPE = "chiptune-daw";

const DEFAULT_PRESET = getPreset("arcade-boss");

const KEY_HINTS = [
  { key: "Space", cap: "Space", hint: "Play / Stop" },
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

function formatHertz(value: number) {
  return value >= 1000 ? `${(value / 1000).toFixed(1)} kHz` : `${value} Hz`;
}

function formatMilliseconds(value: number) {
  return `${value} ms`;
}

export function ChiptuneDaw() {
  const [presetId, setPresetId] = React.useState<PresetId>("arcade-boss");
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
  const [metronome, setMetronome] = React.useState(false);
  const [currentStep, setCurrentStep] = React.useState(0);
  const [meters, setMeters] = React.useState<MeterLevels>(INITIAL_METERS);

  const [expandedTracks, setExpandedTracks] = React.useState<string[]>([
    "bus-drums",
    "bus-synth",
  ]);
  const [selectedSpan, setSelectedSpan] = React.useState<string | null>(
    "bus-drums",
  );
  const [waterfallController] = React.useState(createWaterfallController);
  const [agentStatus, setAgentStatus] = React.useState(
    "Agent bridge ready. Run a jam routine or drive controls via WebMCP.",
  );

  const engineRef = React.useRef<SynthEngine | null>(null);
  const stepCursorRef = React.useRef(0);
  const stateRef = React.useRef({
    pattern,
    waveform,
    bpm,
    masterGain,
    loopBounds,
    adsr,
    eqBands,
    isMuted,
    metronome,
  });

  React.useEffect(() => {
    stateRef.current = {
      pattern,
      waveform,
      bpm,
      masterGain,
      loopBounds,
      adsr,
      eqBands,
      isMuted,
      metronome,
    };
  }, [
    pattern,
    waveform,
    bpm,
    masterGain,
    loopBounds,
    adsr,
    eqBands,
    isMuted,
    metronome,
  ]);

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

  React.useEffect(() => {
    if (!isPlaying) return;

    const runStep = () => {
      const snap = stateRef.current;
      const minStep = snap.loopBounds[0] - 1;
      const maxStep = snap.loopBounds[1] - 1;
      let cursor = stepCursorRef.current;
      if (cursor < minStep || cursor > maxStep) {
        cursor = minStep;
      }

      const config: SynthConfig = {
        waveform: snap.waveform,
        bpm: snap.bpm,
        masterGain: snap.masterGain,
        loopBounds: snap.loopBounds,
        adsr: snap.adsr,
        eqBands: snap.eqBands,
      };
      const fallbackMeters = computeStepMeters(
        cursor,
        snap.pattern,
        snap.masterGain,
        snap.isMuted,
      );
      const triggered =
        engineRef.current?.triggerStep(
          cursor,
          snap.pattern,
          config,
          snap.isMuted,
          snap.metronome,
        ) ?? fallbackMeters;
      setCurrentStep(cursor);
      setMeters(engineRef.current?.readMeters(triggered) ?? triggered);
      stepCursorRef.current = cursor >= maxStep ? minStep : cursor + 1;
    };

    const timer = setInterval(runStep, stepDurationMs(bpm));
    return () => clearInterval(timer);
  }, [isPlaying, bpm]);

  const activeMeters = isPlaying ? meters : INITIAL_METERS;

  const rewindPlayhead = () => {
    stepCursorRef.current = loopBounds[0] - 1;
    setCurrentStep(loopBounds[0] - 1);
  };

  useShortcut("space", () => setIsPlaying((playing) => !playing), {
    scope: DAW_SCOPE,
    description: "Toggle DAW playback",
  });
  useShortcut("r", rewindPlayhead, {
    scope: DAW_SCOPE,
    description: "Rewind playhead to loop start",
  });
  useShortcut("m", () => setIsMuted((muted) => !muted), {
    scope: DAW_SCOPE,
    description: "Toggle master mute",
  });
  useShortcut("[", () => setBpm((current) => Math.max(60, current - 4)), {
    scope: DAW_SCOPE,
    description: "Decrease tempo",
  });
  useShortcut("]", () => setBpm((current) => Math.min(180, current + 4)), {
    scope: DAW_SCOPE,
    description: "Increase tempo",
  });

  const playHint = useShortcutHint("space");
  const rewindHint = useShortcutHint("r");
  const muteHint = useShortcutHint("m");

  const arrangement = React.useMemo(
    () => buildArrangement(pattern, bpm, loopBounds),
    [pattern, bpm, loopBounds],
  );
  const visibleRows = React.useMemo(
    () => visibleWaterfallRows(arrangement.items, expandedTracks),
    [arrangement.items, expandedTracks],
  );

  const playheadMs = currentStep * stepDurationMs(bpm);

  function applyPreset(nextId: string | null) {
    if (!nextId) return;
    const preset = getPreset(nextId as PresetId);
    if (!preset) return;
    setPresetId(preset.value);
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
    const agent = getDawAgent();
    const result = await agent.act({ steps: routine.steps });
    if (result.ok) {
      setAgentStatus(`Agent executed "${routine.label}": ${routine.summary}`);
    } else {
      setAgentStatus(
        `Agent jam error: ${result.error?.message ?? "Unknown failure"}`,
      );
    }
  }

  return (
    <main className="relative isolate flex min-h-dvh flex-col gap-4 overflow-x-clip px-4 pt-4 pb-5 sm:px-6 lg:h-dvh lg:min-h-[46rem]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-48 -left-32 -z-10 h-[480px] w-[680px] max-w-full rounded-full bg-primary/14 blur-[150px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute right-0 bottom-0 -z-10 h-[420px] w-[580px] max-w-full rounded-full bg-accent/10 blur-[150px]"
      />

      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href="/"
            aria-label="All experiments"
            className="silk-glass grid size-10 shrink-0 place-items-center rounded-full text-foreground hover:bg-white/10"
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" className="size-[18px]">
              <path
                d="M15 6l-6 6 6 6"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </Link>
          <div className="min-w-0">
            <h1 className="font-ui text-lg leading-6 font-semibold tracking-[-0.01em]">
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
            aria-label="Transport bar"
            className="silk-glass flex items-center gap-1.5 rounded-full px-2 py-1.5"
          >
            <Toggle
              aria-label="Playback active"
              aria-keyshortcuts={playHint.ariaKeyshortcuts}
              pressed={isPlaying}
              onPressedChange={setIsPlaying}
              className="rounded-full px-3.5 py-1.5 font-ui text-xs font-semibold text-foreground transition-colors hover:bg-white/10 data-pressed:bg-primary data-pressed:text-primary-foreground"
            >
              {(state) => (state.pressed ? "Stop" : "Play")}
            </Toggle>
            <ToolbarButton
              aria-keyshortcuts={rewindHint.ariaKeyshortcuts}
              onClick={rewindPlayhead}
              className="rounded-full px-3 py-1.5 font-ui text-xs font-medium text-secondary-foreground hover:bg-white/10 hover:text-foreground"
            >
              Rewind head
            </ToolbarButton>
            <ToolbarSeparator className="mx-0.5 h-4 w-px bg-white/15" />
            <Toggle
              aria-label="Master mute"
              aria-keyshortcuts={muteHint.ariaKeyshortcuts}
              pressed={isMuted}
              onPressedChange={setIsMuted}
              className="rounded-full px-3 py-1.5 font-ui text-xs font-medium text-secondary-foreground hover:bg-white/10 data-pressed:bg-destructive data-pressed:text-foreground"
            >
              Mute
            </Toggle>
            <Toggle
              aria-label="Metronome click"
              pressed={metronome}
              onPressedChange={setMetronome}
              className="rounded-full px-3 py-1.5 font-ui text-xs font-medium text-secondary-foreground hover:bg-white/10 data-pressed:bg-accent data-pressed:text-accent-foreground"
            >
              Click
            </Toggle>
          </Toolbar>

          <dl className="silk-glass flex items-center rounded-full px-1.5 py-1.5">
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
          aria-label="Workspace layout"
          orientation="vertical"
          defaultLayout={[54, 46]}
          className="flex min-h-0 flex-1 flex-col gap-2"
        >
          <ResizablePanel
            id="daw-top"
            minSize={30}
            className="flex min-h-0 flex-col overflow-hidden"
          >
            <Resizable
              aria-label="Studio split"
              defaultLayout={[58, 42]}
              className="flex min-h-0 flex-1 gap-2"
            >
              <ResizablePanel
                id="daw-arrangement"
                minSize={32}
                className="silk-glass flex min-h-0 flex-col gap-2.5 overflow-hidden rounded-card p-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-ui text-sm font-semibold text-foreground">
                      Arrangement Timeline
                    </h2>
                    <p className="font-mono text-[11px] text-muted-foreground">
                      {selectedSpan
                        ? `Selected clip: ${selectedSpan}`
                        : "Arrow through tracks & press Right to expand"}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button
                      onClick={() => waterfallController.expandAll()}
                      className="rounded-control border border-border bg-white/5 px-2.5 py-1 font-ui text-xs font-medium text-foreground hover:bg-white/10"
                    >
                      Expand tracks
                    </Button>
                    <Button
                      onClick={() => waterfallController.collapseAll()}
                      className="rounded-control border border-border bg-white/5 px-2.5 py-1 font-ui text-xs font-medium text-foreground hover:bg-white/10"
                    >
                      Collapse tracks
                    </Button>
                  </div>
                </div>

                <div className="min-h-0 flex-1 overflow-y-auto pr-1">
                  <Waterfall
                    aria-label="Arrangement timeline"
                    items={arrangement.items}
                    range={[0, arrangement.totalDuration]}
                    controller={waterfallController}
                    expanded={expandedTracks}
                    onExpandedChange={setExpandedTracks}
                    value={selectedSpan}
                    onValueChange={setSelectedSpan}
                    format={{
                      style: "unit",
                      unit: "millisecond",
                      unitDisplay: "narrow",
                    }}
                    className="grid w-full grid-cols-[minmax(140px,1.2fr)_64px_minmax(180px,2fr)] text-xs"
                  >
                    <WaterfallHeaderRow className="contents">
                      <WaterfallColumnHeader className="border-b border-border px-2 py-1.5 text-left font-mono text-[11px] text-muted-foreground uppercase">
                        Track / Clip
                      </WaterfallColumnHeader>
                      <WaterfallColumnHeader className="border-b border-border px-2 py-1.5 text-right font-mono text-[11px] text-muted-foreground uppercase">
                        Hits
                      </WaterfallColumnHeader>
                      <WaterfallColumnHeader
                        aria-label="Bar timeline"
                        className="relative border-b border-border px-2 py-1.5"
                      >
                        <WaterfallAxis
                          maxTicks={4}
                          className="relative block h-4 w-full font-mono text-[10px] text-muted-foreground [&>[data-slot=waterfall-tick]]:absolute [&>[data-slot=waterfall-tick]]:[inset-inline-start:var(--waterfall-tick)] [&>[data-slot=waterfall-tick]]:top-0 [&>[data-slot=waterfall-tick]]:-translate-x-1/2"
                        />
                        <WaterfallMark
                          time={playheadMs}
                          className="pointer-events-none absolute [inset-inline-start:var(--waterfall-mark)] top-0 bottom-0 z-10 w-0.5 bg-primary"
                        >
                          <span className="sr-only">Playhead</span>
                        </WaterfallMark>
                      </WaterfallColumnHeader>
                    </WaterfallHeaderRow>

                    {visibleRows.map(({ item }) => {
                      const info = arrangement.meta[item.value];
                      return (
                        <WaterfallRow
                          key={item.value}
                          value={item.value}
                          className="group contents"
                        >
                          <WaterfallRowHeader className="flex items-center gap-1.5 border-b border-divider py-1.5 [padding-inline-start:calc((var(--waterfall-level)-1)*14px+8px)] pr-2 font-ui text-xs text-foreground group-data-selected:bg-primary/15">
                            {item.children ? (
                              <WaterfallIndicator className="inline-flex size-4 shrink-0 items-center justify-center text-muted-foreground transition-transform data-expanded:rotate-90">
                                <span aria-hidden="true">▸</span>
                              </WaterfallIndicator>
                            ) : (
                              <span
                                aria-hidden="true"
                                className="inline-block size-2 shrink-0 rounded-full"
                                style={{
                                  backgroundColor: info?.color ?? "#ff5fa2",
                                }}
                              />
                            )}
                            <span className="truncate">{item.label}</span>
                          </WaterfallRowHeader>
                          <WaterfallCell className="flex items-center justify-end border-b border-divider px-2 py-1.5 font-mono text-[11px] text-muted-foreground tabular-nums group-data-selected:bg-primary/15">
                            {info?.hits ?? 1}
                          </WaterfallCell>
                          <WaterfallBar className="relative border-b border-divider py-1.5 group-data-selected:bg-primary/15">
                            <span
                              aria-hidden="true"
                              className="absolute inset-y-1.5 rounded-[4px] opacity-90"
                              style={{
                                insetInlineStart: "var(--waterfall-start)",
                                width: "max(6px, var(--waterfall-size))",
                                backgroundColor: info?.color ?? "#ff5fa2",
                              }}
                            />
                          </WaterfallBar>
                        </WaterfallRow>
                      );
                    })}
                  </Waterfall>
                </div>
              </ResizablePanel>

              <ResizableHandle
                aria-label="Resize mixer"
                className="flex w-2 shrink-0 cursor-col-resize items-center justify-center rounded-full bg-white/5 hover:bg-primary/40 data-dragging:bg-primary"
              >
                <span
                  aria-hidden="true"
                  className="h-8 w-0.5 rounded-full bg-white/30"
                />
              </ResizableHandle>

              <ResizablePanel
                id="daw-mixer"
                minSize={28}
                className="silk-glass flex min-h-0 flex-col gap-3 overflow-y-auto rounded-card p-3"
              >
                <div className="flex flex-wrap items-end justify-between gap-2">
                  <Select
                    items={PRESETS}
                    value={presetId}
                    onValueChange={applyPreset}
                  >
                    <div className="flex flex-col gap-1">
                      <SelectLabel className="silk-label">
                        Pattern preset
                      </SelectLabel>
                      <SelectTrigger className="flex min-w-40 items-center justify-between gap-2 rounded-control border border-border bg-card px-3 py-1.5 font-ui text-xs font-medium text-foreground hover:bg-white/10">
                        <SelectValue />
                        <span
                          aria-hidden="true"
                          className="text-muted-foreground"
                        >
                          ▾
                        </span>
                      </SelectTrigger>
                    </div>
                    <SelectContent className="silk-popup z-50 min-w-(--anchor-width) p-1">
                      {PRESETS.map((preset) => (
                        <SelectItem
                          key={preset.value}
                          value={preset.value}
                          className="flex items-center justify-between rounded-[8px] px-2.5 py-1.5 font-ui text-xs text-foreground data-highlighted:bg-primary/20"
                        >
                          {preset.label}
                          <SelectItemIndicator className="text-primary">
                            ✓
                          </SelectItemIndicator>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Field className="flex flex-col gap-1">
                    <FieldLabel className="silk-label">
                      Oscillator waveform
                    </FieldLabel>
                    <SegmentedControl
                      value={waveform}
                      onValueChange={(next) => {
                        if (next) setWaveform(next);
                      }}
                      className="relative isolate inline-flex rounded-control border border-border bg-background/70 p-0.5"
                    >
                      <SegmentedControlIndicator className="pointer-events-none absolute top-(--segmented-control-indicator-top) left-(--segmented-control-indicator-left) -z-10 h-(--segmented-control-indicator-height) w-(--segmented-control-indicator-width) rounded-[10px] bg-primary transition-[left,width] duration-150 data-[activation-direction=none]:transition-none" />
                      {WAVEFORMS.map((wave) => (
                        <SegmentedControlItem
                          key={wave.value}
                          value={wave.value}
                          className="rounded-[10px] px-2.5 py-1 font-ui text-xs font-medium text-secondary-foreground data-checked:font-semibold data-checked:text-primary-foreground"
                        >
                          {wave.label}
                        </SegmentedControlItem>
                      ))}
                    </SegmentedControl>
                  </Field>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Field className="flex flex-col gap-1.5">
                    <Slider
                      value={bpm}
                      onValueChange={setBpm}
                      min={60}
                      max={180}
                      step={2}
                      format={(val) => `${val} BPM`}
                    >
                      <div className="flex items-center justify-between">
                        <FieldLabel className="silk-label">
                          Tempo BPM
                        </FieldLabel>
                        <SliderValue className="font-mono text-xs text-accent tabular-nums" />
                      </div>
                      <SliderControl className="flex h-6 items-center">
                        <SliderTrack className="relative h-1.5 w-full rounded-full bg-white/12">
                          <SliderIndicator className="absolute h-full rounded-full bg-accent" />
                          <SliderThumb
                            aria-label="Tempo BPM"
                            className="top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-background bg-foreground shadow"
                          />
                        </SliderTrack>
                      </SliderControl>
                    </Slider>
                  </Field>

                  <Field className="flex flex-col gap-1.5">
                    <Slider
                      value={masterGain}
                      onValueChange={setMasterGain}
                      min={0}
                      max={100}
                      step={2}
                      format={(val) => `${val}%`}
                    >
                      <div className="flex items-center justify-between">
                        <FieldLabel className="silk-label">
                          Master gain
                        </FieldLabel>
                        <SliderValue className="font-mono text-xs text-foreground tabular-nums" />
                      </div>
                      <SliderControl className="flex h-6 items-center">
                        <SliderTrack className="relative h-1.5 w-full rounded-full bg-white/12">
                          <SliderIndicator className="absolute h-full rounded-full bg-primary" />
                          <SliderThumb
                            aria-label="Master gain"
                            className="top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-background bg-foreground shadow"
                          />
                        </SliderTrack>
                      </SliderControl>
                    </Slider>
                  </Field>

                  <Field className="flex flex-col gap-1.5 sm:col-span-2">
                    <Slider
                      value={loopBounds}
                      onValueChange={(next) =>
                        setLoopBounds([next[0] ?? 1, next[1] ?? 16])
                      }
                      min={1}
                      max={16}
                      step={1}
                      minStepsBetweenThumbs={2}
                      format={(val) => `Step ${val}`}
                    >
                      <div className="flex items-center justify-between">
                        <FieldLabel className="silk-label">
                          Loop bounds
                        </FieldLabel>
                        <SliderValue className="font-mono text-xs text-emerald-400 tabular-nums" />
                      </div>
                      <SliderControl className="flex h-6 items-center">
                        <SliderTrack className="relative h-1.5 w-full rounded-full bg-white/12">
                          <SliderIndicator className="absolute h-full rounded-full bg-emerald-400" />
                          <SliderThumb
                            index={0}
                            aria-label="Loop start bar"
                            className="top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-background bg-emerald-300 shadow"
                          />
                          <SliderThumb
                            index={1}
                            aria-label="Loop end bar"
                            className="top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-background bg-emerald-300 shadow"
                          />
                        </SliderTrack>
                      </SliderControl>
                    </Slider>
                  </Field>

                  <Field className="flex flex-col gap-1.5">
                    <Slider
                      value={adsr}
                      onValueChange={(next) =>
                        setAdsr([next[0] ?? 40, next[1] ?? 220, next[2] ?? 640])
                      }
                      min={20}
                      max={900}
                      step={20}
                      minStepsBetweenThumbs={2}
                      format={formatMilliseconds}
                    >
                      <div className="flex items-center justify-between">
                        <FieldLabel className="silk-label">
                          Envelope timing
                        </FieldLabel>
                        <SliderValue className="font-mono text-[11px] text-violet-300 tabular-nums" />
                      </div>
                      <SliderControl className="flex h-6 items-center">
                        <SliderTrack className="relative h-1.5 w-full rounded-full bg-white/12">
                          <SliderIndicator className="absolute h-full rounded-full bg-violet-400" />
                          <SliderThumb
                            index={0}
                            aria-label="Attack point"
                            className="top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-background bg-violet-300"
                          />
                          <SliderThumb
                            index={1}
                            aria-label="Decay point"
                            className="top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-background bg-violet-300"
                          />
                          <SliderThumb
                            index={2}
                            aria-label="Release point"
                            className="top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-background bg-violet-300"
                          />
                        </SliderTrack>
                      </SliderControl>
                    </Slider>
                  </Field>

                  <Field className="flex flex-col gap-1.5">
                    <Slider
                      value={eqBands}
                      onValueChange={(next) =>
                        setEqBands([
                          next[0] ?? 240,
                          next[1] ?? 1800,
                          next[2] ?? 5600,
                        ])
                      }
                      min={80}
                      max={8000}
                      step={40}
                      minStepsBetweenThumbs={4}
                      format={formatHertz}
                    >
                      <div className="flex items-center justify-between">
                        <FieldLabel className="silk-label">EQ bands</FieldLabel>
                        <SliderValue className="font-mono text-[11px] text-sky-300 tabular-nums" />
                      </div>
                      <SliderControl className="flex h-6 items-center">
                        <SliderTrack className="relative h-1.5 w-full rounded-full bg-white/12">
                          <SliderIndicator className="absolute h-full rounded-full bg-sky-400" />
                          <SliderThumb
                            index={0}
                            aria-label="Low frequency"
                            className="top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-background bg-sky-300"
                          />
                          <SliderThumb
                            index={1}
                            aria-label="Mid frequency"
                            className="top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-background bg-sky-300"
                          />
                          <SliderThumb
                            index={2}
                            aria-label="High frequency"
                            className="top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-background bg-sky-300"
                          />
                        </SliderTrack>
                      </SliderControl>
                    </Slider>
                  </Field>
                </div>

                <div className="grid grid-cols-2 gap-2.5 border-t border-divider pt-2.5">
                  {(
                    [
                      {
                        label: "Master left VU",
                        value: activeMeters.masterLeft,
                        barClass: "bg-primary",
                      },
                      {
                        label: "Master right VU",
                        value: activeMeters.masterRight,
                        barClass: "bg-primary",
                      },
                      {
                        label: "Drum bus VU",
                        value: activeMeters.drumBus,
                        barClass: "bg-accent",
                      },
                      {
                        label: "Synth bus VU",
                        value: activeMeters.synthBus,
                        barClass: "bg-violet-400",
                      },
                    ] as const
                  ).map((vu) => (
                    <Meter
                      key={vu.label}
                      value={vu.value}
                      min={0}
                      max={100}
                      className="flex flex-col gap-1"
                    >
                      <div className="flex items-center justify-between text-[11px]">
                        <MeterLabel className="font-mono text-muted-foreground">
                          {vu.label}
                        </MeterLabel>
                        <MeterValue className="font-mono text-foreground tabular-nums" />
                      </div>
                      <MeterTrack className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                        <MeterIndicator
                          className={`h-full rounded-full transition-[width] duration-75 ${vu.barClass}`}
                        />
                      </MeterTrack>
                    </Meter>
                  ))}
                </div>
              </ResizablePanel>
            </Resizable>
          </ResizablePanel>

          <ResizableHandle
            aria-label="Resize sequencer"
            className="flex h-2 shrink-0 cursor-row-resize items-center justify-center rounded-full bg-white/5 hover:bg-primary/40 data-dragging:bg-primary"
          >
            <span
              aria-hidden="true"
              className="h-0.5 w-10 rounded-full bg-white/30"
            />
          </ResizableHandle>

          <ResizablePanel
            id="daw-sequencer"
            minSize={28}
            className="silk-glass flex min-h-0 flex-col gap-3 overflow-y-auto rounded-card p-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-ui text-sm font-semibold text-foreground">
                  16-Step Sequencer &amp; Agent Jam Deck
                </h2>
                <p
                  role="status"
                  aria-live="polite"
                  className="font-mono text-[11px] text-secondary-foreground"
                >
                  {agentStatus}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {JAM_ROUTINES.map((routine) => (
                  <Button
                    key={routine.id}
                    onClick={() => runJamRoutine(routine)}
                    className="rounded-control border border-primary/40 bg-primary/15 px-2.5 py-1 font-ui text-xs font-medium text-foreground hover:bg-primary/25"
                  >
                    {routine.label}
                  </Button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-2">
              {TRACKS.map((track) => (
                <div
                  key={track.id}
                  className="grid grid-cols-[72px_1fr] items-center gap-2.5"
                >
                  <span className="flex items-center gap-2 font-mono text-xs font-medium text-foreground">
                    <span
                      aria-hidden="true"
                      className="size-2 rounded-full"
                      style={{ backgroundColor: track.accent }}
                    />
                    {track.label}
                  </span>
                  <ToggleGroup
                    multiple
                    aria-label={track.groupLabel}
                    value={pattern[track.id]}
                    onValueChange={(next) => updateTrackSteps(track.id, next)}
                    className="grid grid-cols-16 gap-1"
                  >
                    {STEP_IDS.map((stepId, index) => {
                      const stepNum = index + 1;
                      const inLoop =
                        stepNum >= loopBounds[0] && stepNum <= loopBounds[1];
                      const isCurrent = isPlaying && currentStep === index;
                      return (
                        <Toggle
                          key={stepId}
                          value={stepId}
                          aria-label={`${track.label} ${stepNum}`}
                          data-current-step={isCurrent ? "" : undefined}
                          data-in-loop={inLoop ? "" : undefined}
                          className="h-9 rounded-[6px] border border-white/12 bg-background/60 font-mono text-[11px] font-medium text-muted-foreground transition-colors hover:border-white/30 data-current-step:ring-2 data-current-step:ring-accent data-pressed:border-transparent data-pressed:bg-primary data-pressed:font-semibold data-pressed:text-primary-foreground [&:not([data-in-loop])]:opacity-40"
                        >
                          {stepNum}
                        </Toggle>
                      );
                    })}
                  </ToggleGroup>
                </div>
              ))}
            </div>
          </ResizablePanel>
        </Resizable>
      </div>

      <footer className="flex flex-wrap items-center justify-between gap-2">
        <ul
          aria-label="Keyboard shortcuts"
          className="silk-glass flex flex-wrap items-center gap-x-5 gap-y-1.5 rounded-full px-4 py-2"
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
          WebMCP &amp; window.chiptuneAgent active
        </span>
      </footer>
    </main>
  );
}
