"use client";

import { Field, FieldLabel } from "@ui-sdk/react/field";
import {
  Meter,
  MeterIndicator,
  MeterLabel,
  MeterTrack,
  MeterValue,
} from "@ui-sdk/react/meter";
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
  Slider,
  SliderControl,
  SliderIndicator,
  SliderThumb,
  SliderTrack,
  SliderValue,
} from "@ui-sdk/react/slider";

import {
  type MeterLevels,
  type PresetId,
  PRESETS,
  type WaveformKind,
  WAVEFORMS,
} from "@/lib/chiptune-daw/engine";

type Triple = [number, number, number];

interface MixerProps {
  presetId: PresetId | null;
  onPresetChange: (value: string | null) => void;
  waveform: WaveformKind;
  onWaveformChange: (value: WaveformKind) => void;
  bpm: number;
  onBpmChange: (value: number) => void;
  masterGain: number;
  onMasterGainChange: (value: number) => void;
  loopBounds: [number, number];
  onLoopBoundsChange: (value: [number, number]) => void;
  adsr: Triple;
  onAdsrChange: (value: Triple) => void;
  eqBands: Triple;
  onEqBandsChange: (value: Triple) => void;
  meters: MeterLevels;
  isPlaying: boolean;
}

function formatHertz(value: number) {
  return value >= 1000 ? `${(value / 1000).toFixed(1)} kHz` : `${value} Hz`;
}

function formatMilliseconds(value: number) {
  return `${value} ms`;
}

export function Mixer({
  presetId,
  onPresetChange,
  waveform,
  onWaveformChange,
  bpm,
  onBpmChange,
  masterGain,
  onMasterGainChange,
  loopBounds,
  onLoopBoundsChange,
  adsr,
  onAdsrChange,
  eqBands,
  onEqBandsChange,
  meters,
  isPlaying,
}: MixerProps) {
  const vuMeters = [
    { label: "Master left VU", value: meters.masterLeft, bar: "bg-primary" },
    { label: "Master right VU", value: meters.masterRight, bar: "bg-primary" },
    { label: "Drum bus VU", value: meters.drumBus, bar: "bg-accent" },
    { label: "Synth bus VU", value: meters.synthBus, bar: "bg-violet-400" },
  ];

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <Select
          items={PRESETS}
          value={presetId}
          onValueChange={onPresetChange}
          placeholder="Custom pattern"
        >
          <div className="flex flex-col gap-1">
            <SelectLabel className="silk-label">Pattern preset</SelectLabel>
            <SelectTrigger
              data-agent-confirm="Replaces the whole step pattern, tempo and waveform with the chosen preset."
              className="flex min-w-40 items-center justify-between gap-2 rounded-control border border-border bg-card px-3 py-1.5 font-ui text-xs font-medium text-foreground hover:bg-white/10"
            >
              <SelectValue />
              <span aria-hidden="true" className="text-muted-foreground">
                ▾
              </span>
            </SelectTrigger>
          </div>
          <SelectContent className="silk-popup z-50 min-w-(--anchor-width) p-1">
            {PRESETS.map((preset) => (
              <SelectItem
                key={preset.value}
                value={preset.value}
                className="flex items-center justify-between rounded-control px-2.5 py-1.5 font-ui text-xs text-foreground data-highlighted:bg-primary/20"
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
          <FieldLabel className="silk-label">Oscillator waveform</FieldLabel>
          <SegmentedControl
            value={waveform}
            onValueChange={(next) => {
              if (next) onWaveformChange(next);
            }}
            className="relative isolate inline-flex rounded-control border border-border bg-background/70 p-0.5"
          >
            <SegmentedControlIndicator className="pointer-events-none absolute top-(--segmented-control-indicator-top) left-(--segmented-control-indicator-left) -z-10 h-(--segmented-control-indicator-height) w-(--segmented-control-indicator-width) rounded-control bg-primary transition-[left,width] duration-150 data-[activation-direction=none]:transition-none" />
            {WAVEFORMS.map((wave) => (
              <SegmentedControlItem
                key={wave.value}
                value={wave.value}
                className="rounded-control px-2.5 py-1 font-ui text-xs font-medium text-secondary-foreground data-checked:font-semibold data-checked:text-primary-foreground"
              >
                {wave.label}
              </SegmentedControlItem>
            ))}
          </SegmentedControl>
        </Field>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <MixerSlider
          label="Tempo BPM"
          value={bpm}
          onValueChange={onBpmChange}
          min={60}
          max={180}
          step={2}
          format={(value) => `${value} BPM`}
          valueClassName="text-xs text-accent"
          fillClassName="bg-accent"
        />
        <MixerSlider
          label="Master gain"
          data-agent-confirm={
            isPlaying && masterGain === 0
              ? "Turns the sound back up."
              : undefined
          }
          value={masterGain}
          onValueChange={onMasterGainChange}
          min={0}
          max={100}
          step={2}
          format={(value) => `${value}%`}
          valueClassName="text-xs text-foreground"
          fillClassName="bg-primary"
        />
        <MixerSlider
          label="Loop bounds"
          thumbs={["Loop start bar", "Loop end bar"]}
          value={loopBounds}
          onValueChange={(next) =>
            onLoopBoundsChange([next[0] ?? 1, next[1] ?? 16])
          }
          min={1}
          max={16}
          step={1}
          minStepsBetweenThumbs={2}
          format={(value) => `Step ${value}`}
          className="sm:col-span-2"
          valueClassName="text-xs text-emerald-400"
          fillClassName="bg-emerald-400"
          thumbClassName="size-4 bg-emerald-300"
        />
        <MixerSlider
          label="Envelope timing"
          thumbs={["Attack point", "Decay point", "Release point"]}
          value={adsr}
          onValueChange={(next) =>
            onAdsrChange([next[0] ?? 40, next[1] ?? 220, next[2] ?? 640])
          }
          min={20}
          max={900}
          step={20}
          minStepsBetweenThumbs={2}
          format={formatMilliseconds}
          valueClassName="text-[11px] text-violet-300"
          fillClassName="bg-violet-400"
          thumbClassName="size-3.5 bg-violet-300"
        />
        <MixerSlider
          label="EQ bands"
          thumbs={["Low frequency", "Mid frequency", "High frequency"]}
          value={eqBands}
          onValueChange={(next) =>
            onEqBandsChange([next[0] ?? 240, next[1] ?? 1800, next[2] ?? 5600])
          }
          min={80}
          max={8000}
          step={40}
          minStepsBetweenThumbs={4}
          format={formatHertz}
          valueClassName="text-[11px] text-sky-300"
          fillClassName="bg-sky-400"
          thumbClassName="size-3.5 bg-sky-300"
        />
      </div>

      <div className="grid grid-cols-2 gap-2.5 border-t border-divider pt-2.5">
        {vuMeters.map((vu) => (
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
                className={`h-full rounded-full transition-[width] duration-75 ${vu.bar}`}
              />
            </MeterTrack>
          </Meter>
        ))}
      </div>
    </>
  );
}

type MixerSliderProps<Value extends number | number[]> = {
  label: string;
  value: Value;
  onValueChange: (value: Value) => void;
  min: number;
  max: number;
  step: number;
  minStepsBetweenThumbs?: number;
  format: (value: number) => string;
  className?: string;
  valueClassName: string;
  fillClassName: string;
  thumbClassName?: string;
} & (Value extends number[] ? { thumbs: string[] } : { thumbs?: never });

function MixerSlider<Value extends number | number[]>({
  label,
  thumbs,
  className,
  valueClassName,
  fillClassName,
  thumbClassName = "size-4 bg-foreground",
  ...sliderProps
}: MixerSliderProps<Value>) {
  const thumbClass = `top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-background shadow ${thumbClassName}`;
  return (
    <Field className={`flex flex-col gap-1.5 ${className ?? ""}`}>
      <Slider<Value> {...sliderProps}>
        <div className="flex items-center justify-between">
          <FieldLabel className="silk-label">{label}</FieldLabel>
          <SliderValue className={`font-mono tabular-nums ${valueClassName}`} />
        </div>
        <SliderControl className="flex h-6 items-center">
          <SliderTrack className="relative h-1.5 w-full rounded-full bg-white/12">
            <SliderIndicator
              className={`absolute h-full rounded-full ${fillClassName}`}
            />
            {thumbs ? (
              thumbs.map((name, index) => (
                <SliderThumb
                  key={name}
                  index={index}
                  aria-label={name}
                  className={thumbClass}
                />
              ))
            ) : (
              <SliderThumb className={thumbClass} />
            )}
          </SliderTrack>
        </SliderControl>
      </Slider>
    </Field>
  );
}
