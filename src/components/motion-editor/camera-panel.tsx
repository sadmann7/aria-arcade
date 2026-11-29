"use client";

import { Button } from "@ui-sdk/react/button";
import {
  type ImageCrop,
  ImageCropper,
  ImageCropperGrid,
  ImageCropperHandle,
  ImageCropperImage,
  ImageCropperSelection,
  ImageCropperViewport,
  ImageCropperZoom,
} from "@ui-sdk/react/image-cropper";
import {
  Timeline,
  TimelineConnector,
  TimelineDescription,
  TimelineItem,
  TimelineMarker,
  TimelineTime,
  TimelineTitle,
} from "@ui-sdk/react/timeline";
import * as React from "react";

import {
  type MotionLayer,
  SCENE_MARKERS,
  type SceneMarker,
  STAGE_BACKDROP_SRC,
  STAGE_HEIGHT,
  STAGE_WIDTH,
} from "@/lib/motion-editor/motion";

import { MotionScene } from "./motion-stage";

const CROP_HANDLES = ["nw", "ne", "se", "sw"] as const;
const FIXED_FRAME_REASONS = new Set([
  "rotate-key",
  "rotate-press",
  "flip-press",
]);

interface CameraPanelProps {
  crop: ImageCrop;
  onCropChange: (crop: ImageCrop) => void;
  layers: MotionLayer[];
  timeMs: number;
  onJumpToScene: (marker: SceneMarker) => void;
}

export function CameraPanel({
  crop,
  onCropChange,
  layers,
  timeMs,
  onJumpToScene,
}: CameraPanelProps) {
  const headingId = React.useId();
  const activeSceneIndex = SCENE_MARKERS.reduce(
    (found, marker, index) => (timeMs >= marker.timeMs ? index : found),
    0,
  );

  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <h2
          id={headingId}
          className="font-ui text-sm font-semibold text-foreground"
        >
          Camera stage viewport
        </h2>
        <span className="font-mono text-[10px] text-accent">
          Frame &amp; zoom
        </span>
      </div>

      <ImageCropper
        aria-labelledby={headingId}
        src={STAGE_BACKDROP_SRC}
        crop={crop}
        onCropChange={(next, details) => {
          if (FIXED_FRAME_REASONS.has(details.reason)) {
            details.cancel();
            return;
          }
          onCropChange(next);
        }}
        aspectRatio={16 / 9}
        minWidth={160}
        minHeight={90}
        maxZoom={4}
        className="flex flex-col gap-2"
      >
        <ImageCropperViewport className="relative h-32 w-full overflow-hidden rounded-control border border-border bg-background">
          <ImageCropperImage alt="Stage camera framing guide" />
          <svg
            aria-hidden="true"
            viewBox={`0 0 ${STAGE_WIDTH} ${STAGE_HEIGHT}`}
            className="pointer-events-none absolute inset-0 size-full"
          >
            <MotionScene layers={layers} timeMs={timeMs} hasOnionSkin={false} />
          </svg>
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
        <ImageCropperZoom className="h-1.5 w-full accent-accent" />
      </ImageCropper>

      <div className="border-t border-divider pt-2">
        <Timeline
          orientation="horizontal"
          loop={false}
          aria-label="Scene markers"
          className="grid grid-cols-5 gap-1.5"
        >
          {SCENE_MARKERS.map((marker, index) => (
            <TimelineItem
              key={marker.value}
              value={marker.value}
              status={
                index < activeSceneIndex
                  ? "complete"
                  : index === activeSceneIndex
                    ? "current"
                    : "upcoming"
              }
              className="group flex flex-col gap-1 rounded-control border border-divider bg-background/60 p-1.5 data-current:border-primary/70 data-current:bg-primary/15"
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
                onClick={() => onJumpToScene(marker)}
                className="mt-0.5 rounded-[5px] bg-white/7 px-1.5 py-0.5 font-mono text-[10px] text-foreground hover:bg-white/15"
              >
                Go {marker.title}
              </Button>
            </TimelineItem>
          ))}
        </Timeline>
      </div>
    </>
  );
}
