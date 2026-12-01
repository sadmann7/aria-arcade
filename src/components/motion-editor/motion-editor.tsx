"use client";

import type { ImageCrop } from "@ui-sdk/react/image-cropper";

import { announce } from "@ui-sdk/core";
import { Field, FieldLabel } from "@ui-sdk/react/field";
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
import { shortcuts, useShortcut } from "@ui-sdk/react/shortcuts";
import { Switch, SwitchThumb } from "@ui-sdk/react/switch";
import { Toggle } from "@ui-sdk/react/toggle";
import Link from "next/link";
import * as React from "react";

import { hasWebMcp, registerMotionAgent } from "@/lib/motion-editor/agent";
import {
  cameraViewBox,
  DEFAULT_CAMERA_CROP,
  type EasingId,
  getEasing,
  INITIAL_LAYERS,
  type MotionLayer,
  type SceneMarker,
  TOTAL_DURATION_MS,
} from "@/lib/motion-editor/motion";

import { CameraPanel } from "./camera-panel";
import { type AssetTemplate, EasingShelf } from "./easing-shelf";
import { KeyframeTracks } from "./keyframe-tracks";
import { MotionStage } from "./motion-stage";

const MOTION_SCOPE = "motion-editor";

const KEY_HINTS = [
  { key: "Space", cap: "Space", hint: "Play / Pause" },
  { key: "Home", cap: "Home", hint: "Jump 0s" },
  { key: "E", cap: "E", hint: "Easing shelf" },
  { key: "Arrow keys", cap: "↑ ↓ ← →", hint: "Tracks & Markers" },
];

const HOME_OWNERS =
  "[role=row], [role=gridcell], [role=listitem], [role=option], [role=radio], [role=slider]";
const SPACE_OWNERS = `button, [role=checkbox], [role=switch], ${HOME_OWNERS}`;

function isOwnedBy(selector: string) {
  return document.activeElement?.matches(selector) ?? false;
}

function findSelectedTiming(
  layers: MotionLayer[],
  selectedTrackId: string | null,
): [number, number] {
  for (const layer of layers) {
    if (layer.value === selectedTrackId) {
      return [
        layer.start,
        Math.min(TOTAL_DURATION_MS, layer.start + layer.duration),
      ];
    }
    for (const span of layer.spans) {
      if (span.value === selectedTrackId) {
        return [
          span.start,
          Math.min(TOTAL_DURATION_MS, span.start + span.duration),
        ];
      }
    }
  }
  return [400, 2200];
}

function findTrackLabel(layers: MotionLayer[], trackId: string | null) {
  for (const layer of layers) {
    if (layer.value === trackId) return layer.label;
    const span = layer.spans.find((item) => item.value === trackId);
    if (span) return span.label;
  }
  return "the selected track";
}

function findTrackEasing(
  layers: MotionLayer[],
  trackId: string | null,
): EasingId {
  for (const layer of layers) {
    if (layer.value === trackId) return layer.easing;
    const span = layer.spans.find((item) => item.value === trackId);
    if (span) return span.easing;
  }
  return "linear";
}

function layerEasingConfirm(layers: MotionLayer[], trackId: string | null) {
  const layer = layers.find((item) => item.value === trackId);
  return layer
    ? `Replaces the easing on every span in ${layer.label}`
    : undefined;
}

function subscribeToNothing() {
  return () => {};
}

export function MotionEditor() {
  const [layers, setLayers] = React.useState<MotionLayer[]>(INITIAL_LAYERS);
  const [timeMs, setTimeMs] = React.useState(800);
  const [isPlaying, setIsPlaying] = React.useState(false);
  const [speed, setSpeed] = React.useState<"0.5" | "1" | "2">("1");
  const [isLooping, setIsLooping] = React.useState(true);
  const [hasOnionSkin, setHasOnionSkin] = React.useState(true);
  const [cameraCrop, setCameraCrop] =
    React.useState<ImageCrop>(DEFAULT_CAMERA_CROP);
  const [expandedLayers, setExpandedLayers] = React.useState<string[]>([
    "layer-ring",
    "layer-prism",
    "layer-wave",
  ]);
  const [selectedTrackId, setSelectedTrackId] = React.useState<string | null>(
    "span-prism-slide",
  );
  const [isShelfOpen, setIsShelfOpen] = React.useState(false);
  const [addedTrackId, setAddedTrackId] = React.useState<string | null>(null);
  const [statusMessage, setStatusMessage] = React.useState(
    "Select a track bar or open the easing and asset shelf.",
  );
  const layerCounterRef = React.useRef(1);

  React.useEffect(() => {
    const unregister = registerMotionAgent();
    shortcuts.setScope(MOTION_SCOPE, true);
    return () => {
      shortcuts.setScope(MOTION_SCOPE, false);
      unregister();
    };
  }, []);
  const isWebMcpReady = React.useSyncExternalStore(
    subscribeToNothing,
    hasWebMcp,
    () => false,
  );

  const advance = React.useEffectEvent((stepMs: number) => {
    const next = timeMs + Math.round(stepMs * Number(speed));
    if (next <= TOTAL_DURATION_MS) {
      setTimeMs(next);
    } else if (isLooping) {
      setTimeMs(0);
    } else {
      setTimeMs(TOTAL_DURATION_MS);
      setIsPlaying(false);
    }
  });

  React.useEffect(() => {
    if (!isPlaying) return;
    const timer = setInterval(() => advance(40), 40);
    return () => clearInterval(timer);
  }, [isPlaying]);

  function setPlayback(next: boolean) {
    if (next && timeMs >= TOTAL_DURATION_MS) setTimeMs(0);
    setIsPlaying(next);
  }

  function report(message: string) {
    setStatusMessage(message);
    announce(message);
  }

  useShortcut(
    "space",
    () => {
      setPlayback(!isPlaying);
      announce(isPlaying ? "Paused" : "Playing");
    },
    {
      scope: MOTION_SCOPE,
      description: "Toggle motion playback",
      when: () => !isOwnedBy(SPACE_OWNERS),
    },
  );
  useShortcut(
    "home",
    () => {
      setTimeMs(0);
      announce("Playhead at 0 seconds");
    },
    {
      scope: MOTION_SCOPE,
      description: "Jump playhead to start",
      when: () => !isOwnedBy(HOME_OWNERS),
    },
  );
  useShortcut("e", () => setIsShelfOpen((open) => !open), {
    scope: MOTION_SCOPE,
    description: "Toggle easing and asset shelf",
  });

  const selectedTiming = findSelectedTiming(layers, selectedTrackId);

  function updateSelectedTiming(nextBounds: number[]) {
    const start = nextBounds[0] ?? 0;
    const end = nextBounds[1] ?? TOTAL_DURATION_MS;
    const duration = Math.max(200, end - start);
    if (!selectedTrackId) return;

    setLayers((current) =>
      current.map((layer) => {
        if (layer.value === selectedTrackId) {
          const ratio = duration / layer.duration;
          return {
            ...layer,
            start,
            duration,
            spans: layer.spans.map((span) => {
              const spanStart = Math.min(
                TOTAL_DURATION_MS - 200,
                Math.max(
                  0,
                  Math.round(start + (span.start - layer.start) * ratio),
                ),
              );
              const spanEnd = Math.min(
                TOTAL_DURATION_MS,
                spanStart + Math.round(span.duration * ratio),
              );
              return {
                ...span,
                start: spanStart,
                duration: Math.max(200, spanEnd - spanStart),
              };
            }),
          };
        }
        return {
          ...layer,
          spans: layer.spans.map((span) =>
            span.value === selectedTrackId
              ? { ...span, start, duration }
              : span,
          ),
        };
      }),
    );
  }

  function applyEasingPreset(easingId: EasingId) {
    const targetId = selectedTrackId ?? "span-prism-slide";
    setLayers((current) =>
      current.map((layer) => {
        const isLayer = layer.value === targetId;
        return {
          ...layer,
          easing: isLayer ? easingId : layer.easing,
          spans: layer.spans.map((span) =>
            isLayer || span.value === targetId
              ? { ...span, easing: easingId }
              : span,
          ),
        };
      }),
    );
    report(
      `Applied ${getEasing(easingId).label} easing to ${findTrackLabel(layers, targetId)}`,
    );
  }

  function addSvgLayer(template: AssetTemplate) {
    const index = layerCounterRef.current++;
    const layerId = `layer-${template.id}-${index}`;
    const spanId = `span-${template.id}-${index}-scale`;
    const newLayer: MotionLayer = {
      value: layerId,
      label: `${template.label} ${index}`,
      shape: template.shape,
      color: template.color,
      start: 200,
      duration: 2600,
      easing: "spring-bounce",
      spans: [
        {
          value: spanId,
          label: `${template.label} Scale`,
          property: "scale",
          start: 200,
          duration: 2400,
          easing: "spring-bounce",
        },
      ],
    };
    setLayers((current) => [...current, newLayer]);
    setExpandedLayers((current) => [...current, layerId]);
    setSelectedTrackId(spanId);
    setAddedTrackId(spanId);
    setIsShelfOpen(false);
    report(`Added ${newLayer.label} to scene and keyframe tracks`);
  }

  function jumpToScene(marker: SceneMarker) {
    setTimeMs(marker.timeMs);
    report(`Jumped to scene ${marker.title} (${marker.timeLabel})`);
  }

  return (
    <main className="relative isolate flex min-h-dvh flex-col gap-3.5 overflow-x-clip px-4 pt-4 pb-5 sm:px-6 lg:h-dvh lg:min-h-[46rem]">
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
              Motion Editor
            </h1>
            <p className="font-ui text-xs leading-4 text-muted-foreground">
              SVG keyframe Waterfall, Timeline scene markers, Image Cropper
              camera viewport &amp; Drawer easing shelf
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Toggle
            pressed={isPlaying}
            onPressedChange={setPlayback}
            className="silk-glass rounded-control px-4 py-2 font-ui text-xs font-semibold text-foreground hover:bg-white/10 data-pressed:bg-primary data-pressed:text-primary-foreground"
          >
            Play
          </Toggle>

          <Field className="flex items-center">
            <FieldLabel className="sr-only">Playback speed</FieldLabel>
            <SegmentedControl
              value={speed}
              onValueChange={(next) => {
                if (next === "0.5" || next === "1" || next === "2") {
                  setSpeed(next);
                }
              }}
              className="relative isolate inline-flex rounded-control border border-border bg-card p-1"
            >
              <SegmentedControlIndicator className="pointer-events-none absolute top-(--segmented-control-indicator-top) left-(--segmented-control-indicator-left) -z-10 h-(--segmented-control-indicator-height) w-(--segmented-control-indicator-width) rounded-control bg-accent transition-[left,width] duration-150 data-[activation-direction=none]:transition-none" />
              <SegmentedControlItem
                value="0.5"
                className="rounded-control px-2.5 py-1 font-mono text-xs text-secondary-foreground data-checked:font-semibold data-checked:text-accent-foreground"
              >
                0.5×
              </SegmentedControlItem>
              <SegmentedControlItem
                value="1"
                className="rounded-control px-2.5 py-1 font-mono text-xs text-secondary-foreground data-checked:font-semibold data-checked:text-accent-foreground"
              >
                1×
              </SegmentedControlItem>
              <SegmentedControlItem
                value="2"
                className="rounded-control px-2.5 py-1 font-mono text-xs text-secondary-foreground data-checked:font-semibold data-checked:text-accent-foreground"
              >
                2×
              </SegmentedControlItem>
            </SegmentedControl>
          </Field>

          <EasingShelf
            isOpen={isShelfOpen}
            onOpenChange={setIsShelfOpen}
            selectedTrackLabel={findTrackLabel(layers, selectedTrackId)}
            easingConfirm={layerEasingConfirm(layers, selectedTrackId)}
            onApplyEasing={applyEasingPreset}
            onAddLayer={addSvgLayer}
          />

          <dl className="silk-glass flex items-center rounded-control px-1.5 py-1.5">
            <div className="flex items-baseline gap-1.5 px-3">
              <dt className="font-ui text-xs text-muted-foreground">Time</dt>
              <dd className="font-mono text-sm font-semibold text-accent tabular-nums">
                {(timeMs / 1000).toFixed(2)}s
              </dd>
            </div>
            <div className="flex items-baseline gap-1.5 border-l border-white/10 px-3">
              <dt className="font-ui text-xs text-muted-foreground">Layers</dt>
              <dd className="font-mono text-sm font-semibold text-foreground tabular-nums">
                {layers.length}
              </dd>
            </div>
          </dl>
        </div>
      </header>

      <div className="silk-stage flex min-h-0 flex-1 flex-col gap-2.5 overflow-hidden rounded-stage p-3">
        <Resizable
          aria-label="Motion editor layout"
          orientation="vertical"
          defaultLayout={[52, 48]}
          className="flex min-h-0 flex-1 flex-col gap-2"
        >
          <ResizablePanel
            id="motion-top"
            minSize={32}
            className="flex min-h-0 flex-col gap-2 overflow-hidden max-md:flex-none!"
          >
            <Resizable
              aria-label="Stage split"
              defaultLayout={[58, 42]}
              className="flex min-h-0 flex-1 gap-2 max-md:flex-col!"
            >
              <ResizablePanel
                id="motion-stage"
                minSize={35}
                className="silk-glass flex min-h-0 flex-col gap-2 overflow-hidden rounded-card p-3 max-md:flex-none!"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-ui text-sm font-semibold text-foreground">
                      SVG motion stage
                    </h2>
                    <p className="font-mono text-[11px] text-muted-foreground">
                      {statusMessage}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <Field className="flex items-center gap-1.5">
                      <FieldLabel className="font-ui text-xs text-secondary-foreground">
                        Onion skin
                      </FieldLabel>
                      <Switch
                        checked={hasOnionSkin}
                        onCheckedChange={setHasOnionSkin}
                        className="relative inline-flex h-5 w-9 items-center rounded-full bg-white/15 p-0.5 transition-colors data-checked:bg-primary"
                      >
                        <SwitchThumb className="block size-4 rounded-full bg-foreground transition-transform data-checked:translate-x-4" />
                      </Switch>
                    </Field>
                    <Field className="flex items-center gap-1.5">
                      <FieldLabel className="font-ui text-xs text-secondary-foreground">
                        Loop playback
                      </FieldLabel>
                      <Switch
                        checked={isLooping}
                        onCheckedChange={setIsLooping}
                        className="relative inline-flex h-5 w-9 items-center rounded-full bg-white/15 p-0.5 transition-colors data-checked:bg-accent"
                      >
                        <SwitchThumb className="block size-4 rounded-full bg-foreground transition-transform data-checked:translate-x-4" />
                      </Switch>
                    </Field>
                  </div>
                </div>

                <MotionStage
                  layers={layers}
                  timeMs={timeMs}
                  hasOnionSkin={hasOnionSkin}
                  viewBox={cameraViewBox(cameraCrop)}
                />
              </ResizablePanel>

              <ResizableHandle
                aria-label="Resize camera viewport"
                className="flex w-2 shrink-0 cursor-col-resize items-center justify-center rounded-full bg-white/5 hover:bg-primary/40 data-dragging:bg-primary max-md:hidden"
              >
                <span
                  aria-hidden="true"
                  className="h-8 w-0.5 rounded-full bg-white/30"
                />
              </ResizableHandle>

              <ResizablePanel
                id="motion-camera"
                minSize={26}
                className="silk-glass flex min-h-0 flex-col gap-2 overflow-y-auto rounded-card p-3 max-md:flex-none!"
              >
                <CameraPanel
                  crop={cameraCrop}
                  onCropChange={setCameraCrop}
                  layers={layers}
                  timeMs={timeMs}
                  onJumpToScene={jumpToScene}
                />
              </ResizablePanel>
            </Resizable>
          </ResizablePanel>

          <ResizableHandle
            aria-label="Resize keyframe tracks"
            className="flex h-2 shrink-0 cursor-row-resize items-center justify-center rounded-full bg-white/5 hover:bg-primary/40 data-dragging:bg-primary max-md:hidden"
          >
            <span
              aria-hidden="true"
              className="h-0.5 w-10 rounded-full bg-white/30"
            />
          </ResizableHandle>

          <ResizablePanel
            id="motion-bottom"
            minSize={28}
            className="silk-glass flex min-h-0 flex-col gap-2.5 overflow-hidden rounded-card p-3 max-md:flex-none!"
          >
            <KeyframeTracks
              layers={layers}
              timeMs={timeMs}
              onTimeChange={setTimeMs}
              selectedTiming={selectedTiming}
              onTimingChange={updateSelectedTiming}
              selectedEasing={findTrackEasing(
                layers,
                selectedTrackId ?? "span-prism-slide",
              )}
              onEasingChange={applyEasingPreset}
              easingConfirm={layerEasingConfirm(layers, selectedTrackId)}
              expanded={expandedLayers}
              onExpandedChange={setExpandedLayers}
              selected={selectedTrackId}
              revealed={addedTrackId}
              onSelectedChange={setSelectedTrackId}
            />
          </ResizablePanel>
        </Resizable>
      </div>

      <footer className="flex flex-wrap items-center justify-between gap-2">
        <ul
          aria-label="Keyboard hints"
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
            ? "WebMCP & window.motionAgent ready"
            : "window.motionAgent ready"}
        </span>
      </footer>
    </main>
  );
}
