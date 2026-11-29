"use client";

import {
  ColorPicker,
  ColorPickerArea,
  ColorPickerAreaThumb,
  ColorPickerInput,
  ColorPickerSlider,
  ColorPickerSliderThumb,
  ColorPickerSwatch,
  ColorPickerSwatches,
  ColorPickerSwatchItem,
} from "@ui-sdk/react/color-picker";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import {
  Slider,
  SliderControl,
  SliderIndicator,
  SliderThumb,
  SliderTrack,
  SliderValue,
} from "@ui-sdk/react/slider";

import type { ShaderUniforms } from "@/lib/shader-studio/pipeline";

const SWATCH_PALETTE = [
  "#ff5fa2",
  "#ffc23d",
  "#38bdf8",
  "#a855f7",
  "#22d3ee",
  "#f97316",
  "#34d399",
  "#f43f5e",
];

interface UniformsRackProps {
  uniforms: ShaderUniforms;
  onUniformsChange: (patch: Partial<ShaderUniforms>) => void;
}

export function UniformsRack({
  uniforms,
  onUniformsChange,
}: UniformsRackProps) {
  return (
    <>
      <h2 className="font-ui text-sm font-semibold text-foreground">
        Uniforms &amp; palette
      </h2>

      <ColorUniform
        label="Primary uniform"
        hexLabel="Primary color hex"
        value={uniforms.primaryColor}
        onValueChange={(primaryColor) => onUniformsChange({ primaryColor })}
        hasArea
      />
      <ColorUniform
        label="Accent uniform"
        hexLabel="Accent color hex"
        value={uniforms.accentColor}
        onValueChange={(accentColor) => onUniformsChange({ accentColor })}
        className="border-t border-divider pt-2.5"
      />

      <div className="flex flex-col gap-2.5 border-t border-divider pt-2.5">
        <UniformSlider
          label="Color intensity"
          value={uniforms.intensity}
          onValueChange={(intensity) => onUniformsChange({ intensity })}
          min={0}
          max={100}
          step={2}
          format={(value) => `${value}%`}
          fillClassName="bg-primary"
        />
        <UniformSlider
          label="Bloom radius"
          value={uniforms.blurPx}
          onValueChange={(blurPx) => onUniformsChange({ blurPx })}
          min={0}
          max={8}
          step={1}
          format={(value) => `${value}px`}
          fillClassName="bg-sky-400"
        />
        <UniformSlider
          label="Contrast curve"
          value={uniforms.contrastPct}
          onValueChange={(contrastPct) => onUniformsChange({ contrastPct })}
          min={60}
          max={200}
          step={5}
          format={(value) => `${value}%`}
          fillClassName="bg-accent"
        />
        <UniformSlider
          label="Hue rotation"
          value={uniforms.hueShiftDeg}
          onValueChange={(hueShiftDeg) => onUniformsChange({ hueShiftDeg })}
          min={-180}
          max={180}
          step={4}
          format={(value) => `${value}°`}
          fillClassName="bg-violet-400"
        />
      </div>
    </>
  );
}

interface ColorUniformProps {
  label: string;
  hexLabel: string;
  value: string;
  onValueChange: (value: string) => void;
  hasArea?: boolean;
  className?: string;
}

function ColorUniform({
  label,
  hexLabel,
  value,
  onValueChange,
  hasArea = false,
  className = "",
}: ColorUniformProps) {
  return (
    <Field className={`flex flex-col gap-2 ${className}`}>
      <ColorPicker
        value={value}
        onValueChange={onValueChange}
        className="flex flex-col gap-2"
      >
        <div className="flex items-center justify-between">
          <FieldLabel className="silk-label">{label}</FieldLabel>
          <div className="flex items-center gap-1.5">
            <ColorPickerSwatch className="size-4 rounded-[4px] border border-white/25 [background:var(--color-picker-color)]" />
            <ColorPickerInput
              aria-label={hexLabel}
              className="w-24 rounded-[6px] border border-border bg-background px-2 py-0.5 font-mono text-xs text-foreground"
            />
          </div>
        </div>
        {hasArea && (
          <ColorPickerArea className="relative h-28 w-full overflow-hidden rounded-control border border-border [background:var(--color-area-background)]">
            <ColorPickerAreaThumb className="size-4 -translate-1/2 rounded-full border-2 border-foreground shadow [background:var(--color-picker-color)]" />
          </ColorPickerArea>
        )}
        <ColorPickerSlider
          channel="hue"
          className="relative h-3.5 w-full rounded-full border border-border [background:var(--color-slider-background)]"
        >
          <ColorPickerSliderThumb className="top-1/2 size-4 -translate-1/2 rounded-full border-2 border-background bg-foreground shadow" />
        </ColorPickerSlider>
        {hasArea && (
          <ColorPickerSwatches
            aria-label={`${label} presets`}
            className="flex flex-wrap gap-1.5"
          >
            {SWATCH_PALETTE.map((swatch) => (
              <ColorPickerSwatchItem
                key={swatch}
                value={swatch}
                className="size-5 rounded-[5px] border border-white/20 [background:var(--color-picker-color)] data-selected:ring-2 data-selected:ring-foreground"
              />
            ))}
          </ColorPickerSwatches>
        )}
      </ColorPicker>
    </Field>
  );
}

interface UniformSliderProps {
  label: string;
  value: number;
  onValueChange: (value: number) => void;
  min: number;
  max: number;
  step: number;
  format: (value: number) => string;
  fillClassName: string;
}

function UniformSlider({ label, fillClassName, ...props }: UniformSliderProps) {
  return (
    <Field className="flex flex-col gap-1">
      <Slider<number> {...props}>
        <div className="flex items-center justify-between">
          <FieldLabel className="silk-label">{label}</FieldLabel>
          <SliderValue className="font-mono text-xs text-foreground tabular-nums" />
        </div>
        <SliderControl className="flex h-5 items-center">
          <SliderTrack className="relative h-1.5 w-full rounded-full bg-white/12">
            <SliderIndicator
              className={`absolute h-full rounded-full ${fillClassName}`}
            />
            <SliderThumb className="top-1/2 size-3.5 -translate-1/2 rounded-full border-2 border-background bg-foreground" />
          </SliderTrack>
        </SliderControl>
      </Slider>
    </Field>
  );
}
