"use client";

import {
  createSliderController,
  Slider,
  SliderControl,
  SliderIndicator,
  SliderThumb,
  SliderTrack,
  type SliderValueChangeReason,
} from "@ui-sdk/react/slider";
import { cn } from "cn";
import * as React from "react";

import type { PaintColumns, RangeValue } from "@/hooks/slider-3d/use-labyrinth";
import type { RayColumn } from "@/lib/slider-3d/raycaster";

type ColumnController = ReturnType<typeof createSliderController<RangeValue>>;

const THUMBS = [
  {
    index: 0,
    name: "floor",
    railClassName: "bg-foreground hover:bg-primary",
    barClassName: "bg-foreground/45 hover:bg-primary",
  },
  {
    index: 1,
    name: "ceiling",
    railClassName: "bg-primary hover:bg-amber-200",
    barClassName: "bg-primary/70 hover:bg-amber-200",
  },
] as const;

interface SliderViewportProps {
  columns: number;
  showRails: boolean;
  paintRef: React.RefObject<PaintColumns | null>;
  frameColumnsRef: React.RefObject<RayColumn[]>;
  onColumnWarp: (
    columnIndex: number,
    nextRange: RangeValue,
    reason: SliderValueChangeReason,
  ) => boolean;
  onColumnCommit: () => void;
}

export const SliderViewport = React.memo(function SliderViewport({
  columns,
  showRails,
  paintRef,
  frameColumnsRef,
  onColumnWarp,
  onColumnCommit,
}: SliderViewportProps) {
  const [controllers] = React.useState<ColumnController[]>(() =>
    Array.from({ length: columns }, () => createSliderController<RangeValue>()),
  );
  const lastRangesRef = React.useRef<RangeValue[]>([]);
  const lastShadesRef = React.useRef<string[]>([]);
  const isPaintingRef = React.useRef(false);
  const indicatorRefs = React.useRef<(HTMLDivElement | null)[]>([]);

  React.useLayoutEffect(() => {
    const paint: PaintColumns = (columnsData, skipIndex) => {
      isPaintingRef.current = true;
      try {
        for (let i = 0; i < columnsData.length; i++) {
          const col = columnsData[i];
          if (!col) continue;

          const shade = `${col.isWarped}${col.colorCss}${col.stripeCss}`;
          const indicator = indicatorRefs.current[i];
          if (indicator && lastShadesRef.current[i] !== shade) {
            lastShadesRef.current[i] = shade;
            indicator.style.backgroundImage = col.colorCss;
            indicator.style.borderTopColor = col.isWarped
              ? "#7dd3fc"
              : col.stripeCss;
            indicator.style.borderBottomColor = col.isWarped
              ? "#38bdf8"
              : "rgba(13, 11, 10, 0.7)";
          }

          if (i === skipIndex) continue;

          const prev = lastRangesRef.current[i];
          if (!prev || prev[0] !== col.bottom || prev[1] !== col.top) {
            lastRangesRef.current[i] = [col.bottom, col.top];
            controllers[i]?.setValue([col.bottom, col.top]);
          }
        }
      } finally {
        isPaintingRef.current = false;
      }
    };

    paintRef.current = paint;
    if (frameColumnsRef.current.length === columns) {
      paint(frameColumnsRef.current);
    }
    return () => {
      if (paintRef.current === paint) paintRef.current = null;
    };
  }, [columns, controllers, frameColumnsRef, paintRef]);

  return (
    <div className="relative h-full w-full overflow-hidden rounded-control bg-background select-none">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-1/2"
        style={{
          background:
            "linear-gradient(180deg, #090807 0%, #15110e 68%, #211a14 100%)",
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2"
        style={{
          background:
            "linear-gradient(180deg, #211a14 0%, #17120e 42%, #0c0907 100%)",
        }}
      />

      <div
        role="group"
        aria-label={`3D raycaster viewport of ${columns} vertical sliders`}
        className="relative z-10 flex h-full w-full items-stretch"
      >
        {controllers.map((controller, index) => {
          const colNumber = index + 1;
          return (
            <div
              key={colNumber}
              className="relative h-full min-w-0 flex-1 contain-strict"
            >
              <Slider<RangeValue>
                orientation="vertical"
                controller={controller}
                aria-label={`Column ${colNumber}`}
                defaultValue={[25, 75]}
                min={0}
                max={100}
                step={1}
                minStepsBetweenThumbs={4}
                onValueChange={(nextValue, details) => {
                  if (isPaintingRef.current) return;
                  if (!onColumnWarp(index, nextValue, details.reason)) {
                    details.cancel();
                    return;
                  }
                  lastRangesRef.current[index] = nextValue;
                }}
                onValueCommit={() => {
                  if (isPaintingRef.current) return;
                  onColumnCommit();
                }}
                className="h-full w-full"
              >
                <SliderControl className="relative flex h-full w-full cursor-ns-resize touch-none items-stretch justify-center">
                  <SliderTrack
                    className={cn(
                      "relative h-full w-full before:pointer-events-none before:absolute before:inset-y-0 before:left-1/2 before:w-px before:-translate-x-1/2",
                      showRails
                        ? "before:bg-foreground/22"
                        : "before:bg-foreground/[0.04]",
                    )}
                  >
                    <SliderIndicator
                      ref={(el) => {
                        indicatorRefs.current[index] = el;
                      }}
                      className={cn(
                        "pointer-events-none border-y transition-none",
                        showRails ? "inset-x-[1px] rounded-[1px]" : "inset-x-0",
                      )}
                    />
                    {THUMBS.map((thumb) => (
                      <SliderThumb
                        key={thumb.name}
                        index={thumb.index}
                        aria-label={`Column ${colNumber} ${thumb.name}`}
                        className={cn(
                          "left-1/2 z-10 -translate-x-1/2 translate-y-1/2 cursor-ns-resize transition-[transform,background-color,height] duration-100 ease-out contain-strict has-focus-visible:z-30 has-focus-visible:bg-primary has-focus-visible:outline-2 has-focus-visible:outline-offset-1 has-focus-visible:outline-ring data-dragging:z-30 data-dragging:bg-sky-300",
                          showRails
                            ? cn(
                                "size-3 rounded-full border border-background shadow-sm hover:scale-125 data-dragging:scale-135",
                                thumb.railClassName,
                              )
                            : cn(
                                "h-1.5 w-full rounded-[1px] hover:h-3 data-dragging:h-3.5",
                                thumb.barClassName,
                              ),
                        )}
                      />
                    ))}
                  </SliderTrack>
                </SliderControl>
              </Slider>
            </div>
          );
        })}
      </div>
    </div>
  );
});
