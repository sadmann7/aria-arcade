"use client";

import { createAgent, registerTools } from "@ui-sdk/react/agent";
import { Button } from "@ui-sdk/react/button";
import {
  Drawer,
  DrawerBackdrop,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerHandle,
  DrawerTitle,
  DrawerTrigger,
} from "@ui-sdk/react/drawer";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import {
  type ImageCrop,
  ImageCropper,
  ImageCropperFlip,
  ImageCropperGrid,
  ImageCropperHandle,
  ImageCropperImage,
  ImageCropperRotate,
  ImageCropperSelection,
  ImageCropperViewport,
  ImageCropperZoom,
} from "@ui-sdk/react/image-cropper";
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
import {
  Slider,
  SliderControl,
  SliderIndicator,
  SliderThumb,
  SliderTrack,
  SliderValue,
} from "@ui-sdk/react/slider";
import { Switch, SwitchThumb } from "@ui-sdk/react/switch";
import {
  Timeline,
  TimelineConnector,
  TimelineDescription,
  TimelineItem,
  TimelineMarker,
  TimelineTime,
  TimelineTitle,
} from "@ui-sdk/react/timeline";
import { Toggle } from "@ui-sdk/react/toggle";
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
  ASSET_TEMPLATES,
  cameraViewBox,
  DEFAULT_CAMERA_CROP,
  EASING_PRESETS,
  type EasingId,
  evaluateLayerAt,
  getEasing,
  INITIAL_LAYERS,
  type LayerShape,
  layersToWaterfall,
  type MotionLayer,
  SCENE_MARKERS,
  STAGE_BACKDROP_SRC,
  TOTAL_DURATION_MS,
} from "./motion";

const MOTION_SCOPE = "motion-editor";
const CROP_HANDLES = ["nw", "ne", "se", "sw"] as const;

const KEY_HINTS = [
  { key: "Space", cap: "Space", hint: "Play / Pause" },
  { key: "Home", cap: "Home", hint: "Jump 0s" },
  { key: "E", cap: "E", hint: "Easing shelf" },
  { key: "Arrow keys", cap: "↑ ↓ ← →", hint: "Tracks & Markers" },
];

function renderSvgShape(shape: LayerShape, color: string) {
  switch (shape) {
    case "ring":
      return (
        <g>
          <circle
            cx={0}
            cy={0}
            r={84}
            fill="none"
            stroke={color}
            strokeWidth={5}
            strokeDasharray="18 10"
          />
          <circle cx={84} cy={0} r={9} fill={color} />
        </g>
      );
    case "prism":
      return (
        <polygon
          points="0,-52 48,36 -48,36"
          fill={color}
          fillOpacity={0.82}
          stroke="#f2f0f5"
          strokeWidth={2}
        />
      );
    case "wave":
      return (
        <path
          d="M -180 65 Q -90 15 0 65 T 180 65"
          fill="none"
          stroke={color}
          strokeWidth={6}
          strokeLinecap="round"
        />
      );
    case "starburst":
      return (
        <polygon
          points="0,-46 12,-14 46,-14 18,6 28,40 0,20 -28,40 -18,6 -46,-14 -12,-14"
          fill={color}
          fillOpacity={0.85}
        />
      );
    case "beacon":
      return (
        <g>
          <circle cx={0} cy={0} r={22} fill={color} />
          <circle
            cx={0}
            cy={0}
            r={48}
            fill="none"
            stroke={color}
            strokeWidth={3}
            opacity={0.5}
          />
        </g>
      );
    case "halo":
      return (
        <ellipse
          cx={0}
          cy={0}
          rx={116}
          ry={34}
          fill="none"
          stroke={color}
          strokeWidth={4}
        />
      );
  }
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

export function MotionEditor() {
  const [layers, setLayers] = React.useState<MotionLayer[]>(INITIAL_LAYERS);
  const [timeMs, setTimeMs] = React.useState(800);
  const [isPlaying, setIsPlaying] = React.useState(false);
  const [speed, setSpeed] = React.useState<"0.5" | "1" | "2">("1");
  const [looping, setLooping] = React.useState(true);
  const [onionSkin, setOnionSkin] = React.useState(true);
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
  const [waterfallController] = React.useState(createWaterfallController);
  const [shelfOpen, setShelfOpen] = React.useState(false);
  const [statusMessage, setStatusMessage] = React.useState(
    "Select a track bar or open the Easing and Asset Shelf.",
  );

  const layerCounterRef = React.useRef(1);

  React.useEffect(() => {
    const agent = createAgent();
    if (typeof window !== "undefined") {
      Object.assign(window, { motionAgent: agent });
    }
    const unregister = registerTools(agent, { allow: () => true });
    shortcuts.setScope(MOTION_SCOPE, true);
    return () => {
      shortcuts.setScope(MOTION_SCOPE, false);
      unregister();
    };
  }, []);

  React.useEffect(() => {
    if (!isPlaying) return;
    const rate = Number(speed);
    const stepMs = 40;
    const timer = setInterval(() => {
      setTimeMs((current) => {
        const next = current + Math.round(stepMs * rate);
        if (next > TOTAL_DURATION_MS) {
          if (looping) return 0;
          setIsPlaying(false);
          return TOTAL_DURATION_MS;
        }
        return next;
      });
    }, stepMs);
    return () => clearInterval(timer);
  }, [isPlaying, speed, looping]);

  useShortcut("space", () => setIsPlaying((playing) => !playing), {
    scope: MOTION_SCOPE,
    description: "Toggle motion playback",
  });
  useShortcut("home", () => setTimeMs(0), {
    scope: MOTION_SCOPE,
    description: "Jump playhead to start",
  });
  useShortcut("e", () => setShelfOpen((open) => !open), {
    scope: MOTION_SCOPE,
    description: "Toggle easing and asset shelf",
  });

  const waterfallModel = React.useMemo(
    () => layersToWaterfall(layers),
    [layers],
  );
  const visibleRows = React.useMemo(
    () => visibleWaterfallRows(waterfallModel.items, expandedLayers),
    [waterfallModel.items, expandedLayers],
  );

  const selectedTiming = findSelectedTiming(layers, selectedTrackId);

  const activeSceneIndex = React.useMemo(() => {
    let found = 0;
    for (let index = 0; index < SCENE_MARKERS.length; index++) {
      const marker = SCENE_MARKERS[index];
      if (marker && timeMs >= marker.timeMs) {
        found = index;
      }
    }
    return found;
  }, [timeMs]);

  function updateSelectedTiming(nextBounds: number[]) {
    const start = nextBounds[0] ?? 0;
    const end = nextBounds[1] ?? TOTAL_DURATION_MS;
    const duration = Math.max(200, end - start);
    if (!selectedTrackId) return;

    setLayers((current) =>
      current.map((layer) => {
        if (layer.value === selectedTrackId) {
          return { ...layer, start, duration };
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
      current.map((layer) => ({
        ...layer,
        easing: layer.value === targetId ? easingId : layer.easing,
        spans: layer.spans.map((span) =>
          span.value === targetId ? { ...span, easing: easingId } : span,
        ),
      })),
    );
    setStatusMessage(
      `Applied ${getEasing(easingId).label} easing to ${targetId}`,
    );
  }

  function addSvgLayer(template: (typeof ASSET_TEMPLATES)[number]) {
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
    setStatusMessage(`Added ${newLayer.label} to scene and keyframe tracks`);
  }

  const viewBox = cameraViewBox(cameraCrop);

  return (
    <main className="relative isolate flex min-h-dvh flex-col gap-3.5 overflow-x-clip px-4 pt-4 pb-5 sm:px-6 lg:h-dvh lg:min-h-[46rem]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-48 left-1/4 -z-10 h-[440px] w-[620px] max-w-full rounded-full bg-accent/12 blur-[150px]"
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
            aria-label="Motion playback"
            pressed={isPlaying}
            onPressedChange={setIsPlaying}
            className="silk-glass rounded-full px-4 py-2 font-ui text-xs font-semibold text-foreground hover:bg-white/10 data-pressed:bg-primary data-pressed:text-primary-foreground"
          >
            {(state) => (state.pressed ? "Pause" : "Play")}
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
              className="relative isolate inline-flex rounded-full border border-border bg-card p-1"
            >
              <SegmentedControlIndicator className="pointer-events-none absolute top-(--segmented-control-indicator-top) left-(--segmented-control-indicator-left) -z-10 h-(--segmented-control-indicator-height) w-(--segmented-control-indicator-width) rounded-full bg-accent transition-[left,width] duration-150 data-[activation-direction=none]:transition-none" />
              <SegmentedControlItem
                value="0.5"
                className="rounded-full px-2.5 py-1 font-mono text-xs text-secondary-foreground data-checked:font-semibold data-checked:text-accent-foreground"
              >
                0.5×
              </SegmentedControlItem>
              <SegmentedControlItem
                value="1"
                className="rounded-full px-2.5 py-1 font-mono text-xs text-secondary-foreground data-checked:font-semibold data-checked:text-accent-foreground"
              >
                1×
              </SegmentedControlItem>
              <SegmentedControlItem
                value="2"
                className="rounded-full px-2.5 py-1 font-mono text-xs text-secondary-foreground data-checked:font-semibold data-checked:text-accent-foreground"
              >
                2×
              </SegmentedControlItem>
            </SegmentedControl>
          </Field>

          <Drawer
            side="bottom"
            snapPoints={[0.48, 0.82]}
            defaultSnapPoint={0.48}
            open={shelfOpen}
            onOpenChange={setShelfOpen}
          >
            <DrawerTrigger className="silk-glass rounded-full px-3.5 py-2 font-ui text-xs font-semibold text-foreground hover:bg-white/10">
              Easing &amp; asset shelf
            </DrawerTrigger>
            <DrawerBackdrop className="fixed inset-0 z-40 bg-black/55 backdrop-blur-xs" />
            <DrawerContent
              keepMounted
              className="silk-popup fixed inset-x-0 bottom-0 z-50 mx-auto flex max-h-[82dvh] w-full max-w-4xl flex-col gap-4 rounded-t-stage p-5 text-foreground"
            >
              <DrawerHandle
                aria-label="Resize shelf"
                className="mx-auto h-1.5 w-14 rounded-full bg-white/30 hover:bg-primary"
              />
              <div className="flex items-start justify-between gap-4">
                <div>
                  <DrawerTitle className="font-ui text-base font-semibold text-foreground">
                    Easing and Asset Shelf
                  </DrawerTitle>
                  <DrawerDescription className="font-ui text-xs text-muted-foreground">
                    Apply a curve to {selectedTrackId ?? "the selected track"}{" "}
                    or insert a new animated SVG layer.
                  </DrawerDescription>
                </div>
                <DrawerClose className="rounded-full border border-border bg-white/5 px-3 py-1.5 font-ui text-xs font-medium text-foreground hover:bg-white/10">
                  Close shelf
                </DrawerClose>
              </div>

              <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-y-auto md:grid-cols-2">
                <div className="flex flex-col gap-2">
                  <h3 className="silk-label">Easing curves</h3>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {EASING_PRESETS.map((preset) => (
                      <Button
                        key={preset.id}
                        onClick={() => applyEasingPreset(preset.id)}
                        className="flex items-center gap-3 rounded-control border border-border bg-background/70 p-2.5 text-left hover:border-primary/60 hover:bg-white/6"
                      >
                        <svg
                          aria-hidden="true"
                          viewBox="0 0 60 40"
                          className="h-9 w-14 shrink-0 rounded-[6px] bg-card p-1"
                        >
                          <path
                            d={preset.previewPath}
                            fill="none"
                            stroke="#ff5fa2"
                            strokeWidth="2.5"
                            strokeLinecap="round"
                          />
                        </svg>
                        <div className="min-w-0">
                          <span className="block font-ui text-xs font-semibold text-foreground">
                            Apply {preset.label}
                          </span>
                          <span className="block truncate font-mono text-[10px] text-muted-foreground">
                            {preset.formula}
                          </span>
                        </div>
                      </Button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col gap-2">
                  <h3 className="silk-label">SVG shape assets</h3>
                  <div className="grid grid-cols-2 gap-2">
                    {ASSET_TEMPLATES.map((asset) => (
                      <Button
                        key={asset.id}
                        onClick={() => addSvgLayer(asset)}
                        className="flex items-center gap-2.5 rounded-control border border-border bg-background/70 p-2.5 text-left hover:border-accent/60 hover:bg-white/6"
                      >
                        <span
                          aria-hidden="true"
                          className="size-3.5 shrink-0 rounded-full"
                          style={{ backgroundColor: asset.color }}
                        />
                        <span className="font-ui text-xs font-semibold text-foreground">
                          Add {asset.label} layer
                        </span>
                      </Button>
                    ))}
                  </div>
                </div>
              </div>
            </DrawerContent>
          </Drawer>

          <dl className="silk-glass flex items-center rounded-full px-1.5 py-1.5">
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
          defaultLayout={[54, 46]}
          className="flex min-h-0 flex-1 flex-col gap-2"
        >
          <ResizablePanel
            id="motion-top"
            minSize={32}
            className="flex min-h-0 flex-col gap-2 overflow-hidden"
          >
            <Resizable
              aria-label="Stage split"
              defaultLayout={[58, 42]}
              className="flex min-h-0 flex-1 gap-2"
            >
              <ResizablePanel
                id="motion-stage"
                minSize={35}
                className="silk-glass flex min-h-0 flex-col gap-2 overflow-hidden rounded-card p-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-ui text-sm font-semibold text-foreground">
                      SVG Motion Stage
                    </h2>
                    <p
                      role="status"
                      aria-live="polite"
                      className="font-mono text-[11px] text-muted-foreground"
                    >
                      {statusMessage}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <label className="flex items-center gap-1.5 font-ui text-xs text-secondary-foreground">
                      Onion skin
                      <Switch
                        checked={onionSkin}
                        onCheckedChange={setOnionSkin}
                        className="relative inline-flex h-5 w-9 items-center rounded-full bg-white/15 p-0.5 transition-colors data-checked:bg-primary"
                      >
                        <SwitchThumb className="block size-4 rounded-full bg-foreground transition-transform data-checked:translate-x-4" />
                      </Switch>
                    </label>
                    <label className="flex items-center gap-1.5 font-ui text-xs text-secondary-foreground">
                      Loop playback
                      <Switch
                        checked={looping}
                        onCheckedChange={setLooping}
                        className="relative inline-flex h-5 w-9 items-center rounded-full bg-white/15 p-0.5 transition-colors data-checked:bg-accent"
                      >
                        <SwitchThumb className="block size-4 rounded-full bg-foreground transition-transform data-checked:translate-x-4" />
                      </Switch>
                    </label>
                  </div>
                </div>

                <div className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-[12px] border border-border bg-background">
                  <svg
                    role="img"
                    aria-label="Animated SVG composition"
                    viewBox={viewBox}
                    className="size-full max-h-full"
                  >
                    <rect width="640" height="360" fill="#120f1a" />
                    {layers.map((layer) => {
                      const current = evaluateLayerAt(layer, timeMs);
                      const ghost = onionSkin
                        ? evaluateLayerAt(layer, Math.max(0, timeMs - 240))
                        : null;
                      return (
                        <g key={layer.value}>
                          {ghost && (
                            <g
                              transform={`translate(${320 + ghost.translateX}, 180) rotate(${ghost.rotateDeg}) scale(${ghost.scale})`}
                              opacity={ghost.opacity * 0.24}
                            >
                              {renderSvgShape(layer.shape, layer.color)}
                            </g>
                          )}
                          <g
                            transform={`translate(${320 + current.translateX}, 180) rotate(${current.rotateDeg}) scale(${current.scale})`}
                            opacity={current.opacity}
                          >
                            {renderSvgShape(layer.shape, layer.color)}
                          </g>
                        </g>
                      );
                    })}
                  </svg>
                  <span className="pointer-events-none absolute right-2.5 bottom-2 rounded-full bg-background/85 px-2.5 py-0.5 font-mono text-[10px] text-secondary-foreground">
                    viewBox=&quot;{viewBox}&quot;
                  </span>
                </div>
              </ResizablePanel>

              <ResizableHandle
                aria-label="Resize camera viewport"
                className="flex w-2 shrink-0 cursor-col-resize items-center justify-center rounded-full bg-white/5 hover:bg-primary/40 data-dragging:bg-primary"
              >
                <span
                  aria-hidden="true"
                  className="h-8 w-0.5 rounded-full bg-white/30"
                />
              </ResizableHandle>

              <ResizablePanel
                id="motion-camera"
                minSize={26}
                className="silk-glass flex min-h-0 flex-col gap-2 overflow-y-auto rounded-card p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-ui text-sm font-semibold text-foreground">
                    Camera Stage Viewport
                  </h2>
                  <span className="font-mono text-[10px] text-accent">
                    Frame &amp; Zoom
                  </span>
                </div>

                <ImageCropper
                  aria-label="Camera stage viewport"
                  src={STAGE_BACKDROP_SRC}
                  crop={cameraCrop}
                  onCropChange={setCameraCrop}
                  aspectRatio={16 / 9}
                  minWidth={160}
                  minHeight={90}
                  maxZoom={4}
                  className="flex flex-col gap-2"
                >
                  <ImageCropperViewport className="relative h-36 w-full overflow-hidden rounded-[10px] border border-border bg-background">
                    <ImageCropperImage alt="Stage camera framing guide" />
                    <ImageCropperSelection className="border-2 border-accent shadow-[0_0_0_9999px_#0b0a0d99]">
                      <ImageCropperGrid className="size-full border border-white/20 opacity-0 data-dragging:opacity-100" />
                    </ImageCropperSelection>
                    {CROP_HANDLES.map((position) => (
                      <ImageCropperHandle
                        key={position}
                        position={position}
                        className="size-3 -translate-1/2 rounded-full border border-background bg-primary"
                      />
                    ))}
                  </ImageCropperViewport>
                  <div className="flex items-center gap-2">
                    <ImageCropperZoom
                      aria-label="Camera zoom"
                      className="h-1.5 flex-1 accent-accent"
                    />
                    <ImageCropperRotate className="rounded-control border border-border bg-white/5 px-2 py-1 font-ui text-[11px] text-foreground hover:bg-white/10">
                      Rotate cam
                    </ImageCropperRotate>
                    <ImageCropperFlip className="rounded-control border border-border bg-white/5 px-2 py-1 font-ui text-[11px] text-foreground hover:bg-white/10">
                      Flip cam
                    </ImageCropperFlip>
                  </div>
                </ImageCropper>

                <div className="border-t border-divider pt-2">
                  <Timeline
                    orientation="horizontal"
                    loop={false}
                    aria-label="Scene markers"
                    className="grid grid-cols-5 gap-1.5"
                  >
                    {SCENE_MARKERS.map((marker, index) => {
                      const status =
                        index < activeSceneIndex
                          ? "complete"
                          : index === activeSceneIndex
                            ? "current"
                            : "upcoming";
                      return (
                        <TimelineItem
                          key={marker.value}
                          value={marker.value}
                          status={status}
                          className="group flex flex-col gap-1 rounded-[8px] border border-divider bg-background/60 p-1.5 data-current:border-primary/70 data-current:bg-primary/15"
                        >
                          <div className="flex items-center gap-1">
                            <TimelineMarker className="size-2 shrink-0 rounded-full bg-white/30 group-data-complete:bg-emerald-400 group-data-current:bg-primary" />
                            <TimelineConnector className="h-px flex-1 bg-white/15 group-data-last:hidden" />
                          </div>
                          <TimelineTitle className="font-ui text-[11px] font-semibold text-foreground">
                            {marker.title}
                          </TimelineTitle>
                          <TimelineTime
                            dateTime={`PT${(marker.timeMs / 1000).toFixed(1)}S`}
                            className="font-mono text-[10px] text-muted-foreground tabular-nums"
                          >
                            {marker.timeLabel}
                          </TimelineTime>
                          <TimelineDescription className="sr-only">
                            {marker.description}
                          </TimelineDescription>
                          <Button
                            onClick={() => {
                              setTimeMs(marker.timeMs);
                              setStatusMessage(
                                `Jumped to scene ${marker.title} (${marker.timeLabel})`,
                              );
                            }}
                            className="mt-0.5 rounded-[5px] bg-white/7 px-1.5 py-0.5 font-mono text-[10px] text-foreground hover:bg-white/15"
                          >
                            Go {marker.title}
                          </Button>
                        </TimelineItem>
                      );
                    })}
                  </Timeline>
                </div>
              </ResizablePanel>
            </Resizable>
          </ResizablePanel>

          <ResizableHandle
            aria-label="Resize keyframe tracks"
            className="flex h-2 shrink-0 cursor-row-resize items-center justify-center rounded-full bg-white/5 hover:bg-primary/40 data-dragging:bg-primary"
          >
            <span
              aria-hidden="true"
              className="h-0.5 w-10 rounded-full bg-white/30"
            />
          </ResizableHandle>

          <ResizablePanel
            id="motion-bottom"
            minSize={28}
            className="silk-glass flex min-h-0 flex-col gap-2.5 overflow-hidden rounded-card p-3"
          >
            <div className="grid grid-cols-1 items-end gap-3 md:grid-cols-[1fr_1fr_auto]">
              <Field className="flex flex-col gap-1">
                <Slider
                  value={timeMs}
                  onValueChange={setTimeMs}
                  min={0}
                  max={TOTAL_DURATION_MS}
                  step={40}
                  format={(val) => `${(val / 1000).toFixed(2)}s`}
                >
                  <div className="flex items-center justify-between">
                    <FieldLabel className="silk-label">
                      Playhead scrubber
                    </FieldLabel>
                    <SliderValue className="font-mono text-xs text-primary tabular-nums" />
                  </div>
                  <SliderControl className="flex h-5 items-center">
                    <SliderTrack className="relative h-1.5 w-full rounded-full bg-white/12">
                      <SliderIndicator className="absolute h-full rounded-full bg-primary" />
                      <SliderThumb
                        aria-label="Playhead scrubber"
                        className="top-1/2 size-4 -translate-1/2 rounded-full border-2 border-background bg-foreground"
                      />
                    </SliderTrack>
                  </SliderControl>
                </Slider>
              </Field>

              <Field className="flex flex-col gap-1">
                <Slider
                  value={selectedTiming}
                  onValueChange={updateSelectedTiming}
                  min={0}
                  max={TOTAL_DURATION_MS}
                  step={100}
                  minStepsBetweenThumbs={2}
                  format={(val) => `${val}ms`}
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

              <div className="flex items-center gap-1.5">
                <Button
                  onClick={() => waterfallController.expandAll()}
                  className="rounded-control border border-border bg-white/5 px-2.5 py-1 font-ui text-xs text-foreground hover:bg-white/10"
                >
                  Expand layers
                </Button>
                <Button
                  onClick={() => waterfallController.collapseAll()}
                  className="rounded-control border border-border bg-white/5 px-2.5 py-1 font-ui text-xs text-foreground hover:bg-white/10"
                >
                  Collapse layers
                </Button>
              </div>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto pr-1">
              <Waterfall
                aria-label="Keyframe tracks"
                items={waterfallModel.items}
                range={[0, TOTAL_DURATION_MS]}
                controller={waterfallController}
                expanded={expandedLayers}
                onExpandedChange={setExpandedLayers}
                value={selectedTrackId}
                onValueChange={setSelectedTrackId}
                format={{
                  style: "unit",
                  unit: "millisecond",
                  unitDisplay: "narrow",
                }}
                className="grid w-full grid-cols-[minmax(150px,1.2fr)_110px_minmax(200px,2.4fr)] text-xs"
              >
                <WaterfallHeaderRow className="contents">
                  <WaterfallColumnHeader className="border-b border-border px-2 py-1.5 text-left font-mono text-[11px] text-muted-foreground uppercase">
                    Layer / Property
                  </WaterfallColumnHeader>
                  <WaterfallColumnHeader className="border-b border-border px-2 py-1.5 text-left font-mono text-[11px] text-muted-foreground uppercase">
                    Easing
                  </WaterfallColumnHeader>
                  <WaterfallColumnHeader
                    aria-label="Keyframe timeline"
                    className="relative border-b border-border px-2 py-1.5"
                  >
                    <WaterfallAxis
                      maxTicks={5}
                      className="relative block h-4 w-full font-mono text-[10px] text-muted-foreground [&>[data-slot=waterfall-tick]]:absolute [&>[data-slot=waterfall-tick]]:[inset-inline-start:var(--waterfall-tick)] [&>[data-slot=waterfall-tick]]:top-0 [&>[data-slot=waterfall-tick]]:-translate-x-1/2"
                    />
                    <WaterfallMark
                      time={timeMs}
                      className="pointer-events-none absolute [inset-inline-start:var(--waterfall-mark)] top-0 bottom-0 z-10 w-0.5 bg-primary"
                    >
                      <span className="sr-only">Playhead position</span>
                    </WaterfallMark>
                  </WaterfallColumnHeader>
                </WaterfallHeaderRow>

                {visibleRows.map(({ item }) => {
                  const easingId =
                    waterfallModel.easingById[item.value] ?? "linear";
                  const color =
                    waterfallModel.colorById[item.value] ?? "#ff5fa2";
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
                      </WaterfallBar>
                    </WaterfallRow>
                  );
                })}
              </Waterfall>
            </div>
          </ResizablePanel>
        </Resizable>
      </div>

      <footer className="flex flex-wrap items-center justify-between gap-2">
        <ul
          aria-label="Keyboard hints"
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
          WebMCP &amp; window.motionAgent active
        </span>
      </footer>
    </main>
  );
}
