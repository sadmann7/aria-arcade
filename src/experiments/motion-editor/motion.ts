import type { ImageCrop } from "@ui-sdk/react/image-cropper";
import type { WaterfallData, WaterfallDataItem } from "@ui-sdk/react/waterfall";

export type EasingId =
  | "linear"
  | "ease-out-expo"
  | "spring-bounce"
  | "ease-in-out"
  | "elastic-snap";

export type LayerShape =
  | "ring"
  | "prism"
  | "wave"
  | "starburst"
  | "beacon"
  | "halo";

export interface EasingPreset {
  id: EasingId;
  label: string;
  formula: string;
  previewPath: string;
  evaluate: (t: number) => number;
}

export interface KeyframeSpan {
  value: string;
  label: string;
  property: "rotate" | "scale" | "translateX" | "opacity";
  start: number;
  duration: number;
  easing: EasingId;
}

export interface MotionLayer {
  value: string;
  label: string;
  shape: LayerShape;
  color: string;
  start: number;
  duration: number;
  easing: EasingId;
  spans: KeyframeSpan[];
}

export interface SceneMarker {
  value: string;
  title: string;
  timeMs: number;
  timeLabel: string;
  description: string;
}

export const TOTAL_DURATION_MS = 4000;
export const STAGE_WIDTH = 640;
export const STAGE_HEIGHT = 360;

export const DEFAULT_CAMERA_CROP: Required<ImageCrop> = {
  x: 32,
  y: 18,
  width: 576,
  height: 324,
  rotation: 0,
  flipX: false,
  flipY: false,
};

export const EASING_PRESETS: EasingPreset[] = [
  {
    id: "linear",
    label: "Linear",
    formula: "cubic-bezier(0, 0, 1, 1)",
    previewPath: "M 4 36 L 56 4",
    evaluate: (t) => t,
  },
  {
    id: "ease-out-expo",
    label: "Ease Out Expo",
    formula: "cubic-bezier(0.16, 1, 0.3, 1)",
    previewPath: "M 4 36 C 12 4, 24 4, 56 4",
    evaluate: (t) => (t === 1 ? 1 : 1 - Math.pow(2, -10 * t)),
  },
  {
    id: "spring-bounce",
    label: "Spring Bounce",
    formula: "spring(1, 140, 14)",
    previewPath: "M 4 36 C 16 2, 26 2, 34 12 C 42 2, 48 6, 56 4",
    evaluate: (t) => {
      if (t <= 0) return 0;
      if (t >= 1) return 1;
      return 1 - Math.exp(-6 * t) * Math.cos(t * Math.PI * 3.5);
    },
  },
  {
    id: "ease-in-out",
    label: "Smooth Step",
    formula: "cubic-bezier(0.45, 0, 0.55, 1)",
    previewPath: "M 4 36 C 28 36, 32 4, 56 4",
    evaluate: (t) => t * t * (3 - 2 * t),
  },
  {
    id: "elastic-snap",
    label: "Elastic Snap",
    formula: "cubic-bezier(0.34, 1.56, 0.64, 1)",
    previewPath: "M 4 36 C 20 36, 26 -6, 56 4",
    evaluate: (t) => {
      if (t <= 0) return 0;
      if (t >= 1) return 1;
      const c1 = 1.70158;
      const c3 = c1 + 1;
      return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
    },
  },
];

export const SCENE_MARKERS: SceneMarker[] = [
  {
    value: "intro",
    title: "Intro",
    timeMs: 0,
    timeLabel: "0.0s",
    description: "Stage fade-in and orbital ignition",
  },
  {
    value: "reveal",
    title: "Reveal",
    timeMs: 800,
    timeLabel: "0.8s",
    description: "Hero prism enters with spring overshoot",
  },
  {
    value: "orbit",
    title: "Orbit",
    timeMs: 1800,
    timeLabel: "1.8s",
    description: "Full kinetic rotation and wave sweep",
  },
  {
    value: "peak",
    title: "Peak",
    timeMs: 2800,
    timeLabel: "2.8s",
    description: "Peak scale bloom and pulse crest",
  },
  {
    value: "settle",
    title: "Settle",
    timeMs: 3600,
    timeLabel: "3.6s",
    description: "Smooth decel to resting loop frame",
  },
];

export const INITIAL_LAYERS: MotionLayer[] = [
  {
    value: "layer-ring",
    label: "Orbital Ring",
    shape: "ring",
    color: "#ff5fa2",
    start: 0,
    duration: 3600,
    easing: "ease-out-expo",
    spans: [
      {
        value: "span-ring-rotate",
        label: "Ring Rotation",
        property: "rotate",
        start: 0,
        duration: 3600,
        easing: "ease-in-out",
      },
      {
        value: "span-ring-scale",
        label: "Ring Pulse Scale",
        property: "scale",
        start: 600,
        duration: 2400,
        easing: "spring-bounce",
      },
    ],
  },
  {
    value: "layer-prism",
    label: "Hero Prism",
    shape: "prism",
    color: "#ffc23d",
    start: 400,
    duration: 2800,
    easing: "spring-bounce",
    spans: [
      {
        value: "span-prism-slide",
        label: "Prism Slide X",
        property: "translateX",
        start: 400,
        duration: 1800,
        easing: "elastic-snap",
      },
      {
        value: "span-prism-opacity",
        label: "Prism Opacity",
        property: "opacity",
        start: 400,
        duration: 1000,
        easing: "ease-out-expo",
      },
    ],
  },
  {
    value: "layer-wave",
    label: "Sine Ribbon",
    shape: "wave",
    color: "#38bdf8",
    start: 1000,
    duration: 2600,
    easing: "ease-in-out",
    spans: [
      {
        value: "span-wave-shift",
        label: "Wave Drift",
        property: "translateX",
        start: 1000,
        duration: 2600,
        easing: "linear",
      },
    ],
  },
];

export const ASSET_TEMPLATES: {
  id: string;
  label: string;
  shape: LayerShape;
  color: string;
}[] = [
  { id: "starburst", label: "Starburst", shape: "starburst", color: "#a855f7" },
  { id: "beacon", label: "Beacon", shape: "beacon", color: "#34d399" },
  { id: "halo", label: "Halo", shape: "halo", color: "#f97316" },
  { id: "wave", label: "Wave", shape: "wave", color: "#22d3ee" },
];

export function getEasing(id: EasingId): EasingPreset {
  return (
    EASING_PRESETS.find((preset) => preset.id === id) ?? {
      id: "linear",
      label: "Linear",
      formula: "cubic-bezier(0, 0, 1, 1)",
      previewPath: "M 4 36 L 56 4",
      evaluate: (t) => t,
    }
  );
}

export function evaluateSpan(
  start: number,
  duration: number,
  easing: EasingId,
  timeMs: number,
): number {
  if (duration <= 0) return timeMs >= start ? 1 : 0;
  const raw = Math.max(0, Math.min(1, (timeMs - start) / duration));
  return getEasing(easing).evaluate(raw);
}

export interface EvaluatedLayerTransform {
  rotateDeg: number;
  scale: number;
  translateX: number;
  opacity: number;
}

export function evaluateLayerAt(
  layer: MotionLayer,
  timeMs: number,
): EvaluatedLayerTransform {
  let rotateDeg = 0;
  let scale = 1;
  let translateX = 0;
  let opacity = 0.95;

  for (const span of layer.spans) {
    const progress = evaluateSpan(
      span.start,
      span.duration,
      span.easing,
      timeMs,
    );
    if (span.property === "rotate") {
      rotateDeg = progress * 360;
    } else if (span.property === "scale") {
      scale = 0.72 + progress * 0.48;
    } else if (span.property === "translateX") {
      translateX = -90 + progress * 180;
    } else if (span.property === "opacity") {
      opacity = 0.15 + progress * 0.85;
    }
  }

  return { rotateDeg, scale, translateX, opacity };
}

export function layersToWaterfall(layers: MotionLayer[]): {
  items: WaterfallData;
  easingById: Record<string, EasingId>;
  colorById: Record<string, string>;
} {
  const easingById: Record<string, EasingId> = {};
  const colorById: Record<string, string> = {};

  const items: WaterfallData = layers.map((layer): WaterfallDataItem => {
    easingById[layer.value] = layer.easing;
    colorById[layer.value] = layer.color;
    return {
      value: layer.value,
      label: layer.label,
      start: layer.start,
      duration: layer.duration,
      children: layer.spans.map((span) => {
        easingById[span.value] = span.easing;
        colorById[span.value] = layer.color;
        return {
          value: span.value,
          label: span.label,
          start: span.start,
          duration: span.duration,
        };
      }),
    };
  });

  return { items, easingById, colorById };
}

export function cameraViewBox(crop: ImageCrop | null): string {
  const active = crop ?? DEFAULT_CAMERA_CROP;
  const x = Math.round(active.x);
  const y = Math.round(active.y);
  const w = Math.max(80, Math.round(active.width));
  const h = Math.max(45, Math.round(active.height));
  return `${x} ${y} ${w} ${h}`;
}

export const STAGE_BACKDROP_SRC = `data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360"><defs><pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M 40 0 L 0 0 0 40" fill="none" stroke="#ffffff" stroke-opacity="0.12" stroke-width="1"/></pattern></defs><rect width="640" height="360" fill="#120f1a"/><rect width="640" height="360" fill="url(#grid)"/><circle cx="320" cy="180" r="96" fill="none" stroke="#ff5fa2" stroke-width="3" stroke-dasharray="10 6"/><polygon points="320,118 374,212 266,212" fill="#ffc23d" fill-opacity="0.7"/><path d="M80 260 Q 200 200 320 260 T 560 260" fill="none" stroke="#38bdf8" stroke-width="4"/></svg>`,
)}`;
