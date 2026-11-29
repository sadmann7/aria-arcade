"use client";

import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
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
import * as React from "react";

import {
  EASING_PRESETS,
  type EasingId,
  getEasing,
  layersToWaterfall,
  type MotionLayer,
  TOTAL_DURATION_MS,
} from "@/lib/motion-editor/motion";

const EASING_ITEMS = EASING_PRESETS.map((preset) => ({
  value: preset.id,
  label: preset.label,
}));

interface KeyframeTracksProps {
  layers: MotionLayer[];
  timeMs: number;
  onTimeChange: (timeMs: number) => void;
  selectedTiming: [number, number];
  onTimingChange: (bounds: number[]) => void;
  selectedEasing: EasingId;
  onEasingChange: (easingId: EasingId) => void;
  easingConfirm?: string;
  expanded: string[];
  onExpandedChange: (expanded: string[]) => void;
  selected: string | null;
  onSelectedChange: (value: string | null) => void;
  revealed: string | null;
}

function scrollIntoNearest(element: HTMLElement | null) {
  element?.scrollIntoView({ block: "nearest" });
}

export function KeyframeTracks({
  layers,
  timeMs,
  onTimeChange,
  selectedTiming,
  onTimingChange,
  selectedEasing,
  onEasingChange,
  easingConfirm,
  expanded,
  onExpandedChange,
  selected,
  onSelectedChange,
  revealed,
}: KeyframeTracksProps) {
  const [controller] = React.useState(createWaterfallController);
  const model = layersToWaterfall(layers);
  const visibleRows = visibleWaterfallRows(model.items, expanded);
  const playheadPercent = (timeMs / TOTAL_DURATION_MS) * 100;

  return (
    <>
      <div className="grid grid-cols-1 items-end gap-3 md:grid-cols-[1fr_1fr_auto_auto]">
        <Field className="flex flex-col gap-1">
          <Slider
            value={timeMs}
            onValueChange={onTimeChange}
            min={0}
            max={TOTAL_DURATION_MS}
            step={40}
            format={(value) => `${(value / 1000).toFixed(2)}s`}
          >
            <div className="flex items-center justify-between">
              <FieldLabel className="silk-label">Playhead scrubber</FieldLabel>
              <SliderValue className="font-mono text-xs text-primary tabular-nums" />
            </div>
            <SliderControl className="flex h-5 items-center">
              <SliderTrack className="relative h-1.5 w-full rounded-full bg-white/12">
                <SliderIndicator className="absolute h-full rounded-full bg-primary" />
                <SliderThumb className="top-1/2 size-4 -translate-1/2 rounded-full border-2 border-background bg-foreground" />
              </SliderTrack>
            </SliderControl>
          </Slider>
        </Field>

        <Field className="flex flex-col gap-1">
          <Slider
            value={selectedTiming}
            onValueChange={onTimingChange}
            min={0}
            max={TOTAL_DURATION_MS}
            step={100}
            minStepsBetweenThumbs={2}
            format={(value) => `${value}ms`}
          >
            <div className="flex items-center justify-between">
              <FieldLabel className="silk-label">
                Selected span timing
              </FieldLabel>
              <SliderValue className="font-mono text-xs text-accent tabular-nums" />
            </div>
            <SliderControl className="flex h-5 items-center">
              <SliderTrack className="relative h-1.5 w-full rounded-full bg-white/12">
                <SliderIndicator className="absolute h-full rounded-full bg-accent" />
                <SliderThumb
                  index={0}
                  aria-label="Span start ms"
                  className="top-1/2 size-3.5 -translate-1/2 rounded-full border-2 border-background bg-accent"
                />
                <SliderThumb
                  index={1}
                  aria-label="Span end ms"
                  className="top-1/2 size-3.5 -translate-1/2 rounded-full border-2 border-background bg-accent"
                />
              </SliderTrack>
            </SliderControl>
          </Slider>
        </Field>

        <Select
          items={EASING_ITEMS}
          value={selectedEasing}
          onValueChange={(next) => {
            const preset = EASING_PRESETS.find((item) => item.id === next);
            if (preset) onEasingChange(preset.id);
          }}
        >
          <div className="flex flex-col gap-1">
            <SelectLabel className="silk-label">
              Selected span easing
            </SelectLabel>
            <SelectTrigger
              data-agent-confirm={easingConfirm}
              className="flex min-w-36 items-center justify-between gap-2 rounded-control border border-border bg-card px-2.5 py-1 font-ui text-xs font-medium text-foreground hover:bg-white/10"
            >
              <SelectValue />
              <span aria-hidden="true" className="text-muted-foreground">
                ▾
              </span>
            </SelectTrigger>
          </div>
          <SelectContent className="silk-popup z-50 min-w-(--anchor-width) p-1">
            {EASING_ITEMS.map((item) => (
              <SelectItem
                key={item.value}
                value={item.value}
                className="flex items-center justify-between gap-3 rounded-control px-2.5 py-1.5 font-ui text-xs text-foreground data-highlighted:bg-primary/20"
              >
                {item.label}
                <SelectItemIndicator className="text-primary">
                  ✓
                </SelectItemIndicator>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <div className="flex items-center gap-1.5">
          <Button
            onClick={() => controller.expandAll()}
            className="rounded-control border border-border bg-white/5 px-2.5 py-1 font-ui text-xs text-foreground hover:bg-white/10"
          >
            Expand layers
          </Button>
          <Button
            onClick={() => controller.collapseAll()}
            className="rounded-control border border-border bg-white/5 px-2.5 py-1 font-ui text-xs text-foreground hover:bg-white/10"
          >
            Collapse layers
          </Button>
        </div>
      </div>

      <div className="min-h-0 flex-1 [scrollbar-width:thin] [scrollbar-color:#ede4d340_transparent] overflow-y-auto pr-1">
        <Waterfall
          aria-label="Keyframe tracks"
          items={model.items}
          range={[0, TOTAL_DURATION_MS]}
          controller={controller}
          expanded={expanded}
          onExpandedChange={onExpandedChange}
          value={selected}
          onValueChange={onSelectedChange}
          format={{
            style: "unit",
            unit: "millisecond",
            unitDisplay: "narrow",
          }}
          className="grid w-full grid-cols-[minmax(150px,1.2fr)_110px_minmax(200px,2.4fr)] text-xs"
        >
          <WaterfallHeaderRow className="contents">
            <WaterfallColumnHeader className="sticky top-0 z-20 border-b border-border bg-card px-2 py-1.5 text-left font-mono text-[11px] text-muted-foreground uppercase">
              Layer / Property
            </WaterfallColumnHeader>
            <WaterfallColumnHeader className="sticky top-0 z-20 border-b border-border bg-card px-2 py-1.5 text-left font-mono text-[11px] text-muted-foreground uppercase">
              Easing
            </WaterfallColumnHeader>
            <WaterfallColumnHeader
              aria-label="Keyframe timeline"
              className="sticky top-0 z-20 border-b border-border bg-card px-2 py-1.5"
            >
              <WaterfallAxis
                maxTicks={5}
                className="relative block h-4 w-full font-mono text-[10px] text-muted-foreground [&>[data-slot=waterfall-tick]]:absolute [&>[data-slot=waterfall-tick]]:[inset-inline-start:var(--waterfall-tick)] [&>[data-slot=waterfall-tick]]:top-0 [&>[data-slot=waterfall-tick]]:-translate-x-1/2"
              />
              <WaterfallMark
                time={timeMs}
                className="pointer-events-none absolute [inset-inline-start:var(--waterfall-mark)] bottom-0 z-10 h-1.5 w-0.5 bg-primary"
              >
                <span className="sr-only">Playhead position</span>
              </WaterfallMark>
            </WaterfallColumnHeader>
          </WaterfallHeaderRow>

          {visibleRows.map(({ item }) => {
            const easingId = model.easingById[item.value] ?? "linear";
            const color = model.colorById[item.value] ?? "#ff5fa2";
            return (
              <WaterfallRow
                key={item.value}
                ref={item.value === revealed ? scrollIntoNearest : undefined}
                value={item.value}
                className="group col-span-3 grid grid-cols-subgrid"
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
                      style={{ backgroundColor: color }}
                    />
                  )}
                  <span className="truncate">{item.label}</span>
                </WaterfallRowHeader>
                <WaterfallCell className="flex items-center border-b border-divider px-2 py-1.5 font-mono text-[11px] text-secondary-foreground group-data-selected:bg-primary/15">
                  {getEasing(easingId).label}
                </WaterfallCell>
                <WaterfallBar className="relative border-b border-divider py-1.5 group-data-selected:bg-primary/15">
                  <span
                    aria-hidden="true"
                    className="absolute inset-y-1.5 rounded-[4px] opacity-90"
                    style={{
                      insetInlineStart: "var(--waterfall-start)",
                      width: "max(8px, var(--waterfall-size))",
                      backgroundColor: color,
                    }}
                  />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 z-10 w-0.5 bg-primary"
                    style={{ insetInlineStart: `${playheadPercent}%` }}
                  />
                </WaterfallBar>
              </WaterfallRow>
            );
          })}
        </Waterfall>
      </div>
    </>
  );
}
