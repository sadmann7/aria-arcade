"use client";

import * as React from "react";

import { minLineCellPixels } from "@/lib/doom-grid/resolution";

export interface DeviceSize {
  width: number;
  height: number;
}

export function useDeviceSize(ref: React.RefObject<HTMLElement | null>) {
  const [size, setSize] = React.useState<DeviceSize>({ width: 0, height: 0 });
  React.useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      const box = entry.devicePixelContentBoxSize?.[0];
      const width = devicePixels(
        box?.inlineSize,
        entry.contentRect.width * devicePixelRatio,
      );
      const height = devicePixels(
        box?.blockSize,
        entry.contentRect.height * devicePixelRatio,
      );
      setSize((last) =>
        last.width === width && last.height === height
          ? last
          : { width, height },
      );
    });
    try {
      observer.observe(element, { box: "device-pixel-content-box" });
    } catch {
      observer.observe(element);
    }
    return () => observer.disconnect();
  }, [ref]);
  return size;
}

// Chromium's device scale emulation reports the device pixel box in CSS
// pixels, so a box that disagrees with the estimate falls back to it.
function devicePixels(box: number | undefined, estimate: number) {
  return box !== undefined && Math.abs(box - estimate) <= 1
    ? box
    : Math.round(estimate);
}

// The first device pixel the pixelated screen canvas paints a cell on.
// Chromium rounds a cell edge on a half pixel up, and WebKit mostly does.
function cellStart(index: number, size: number, count: number) {
  return Math.round((index * size) / count);
}

interface GridLinesProps {
  columns: number;
  rows: number;
  size: DeviceSize;
}

export function GridLines({ columns, rows, size }: GridLinesProps) {
  const canvasRef = React.useRef<HTMLCanvasElement>(null);

  React.useLayoutEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    const { width, height } = size;
    canvas.width = width;
    canvas.height = height;
    context.fillStyle = getComputedStyle(canvas).color;
    context.globalAlpha =
      width / columns >= minLineCellPixels.playing ? 0.6 : 0.35;
    for (let column = 0; column < columns; column += 1) {
      context.fillRect(cellStart(column, width, columns), 0, 1, height);
    }
    for (let row = 0; row < rows; row += 1) {
      context.fillRect(0, cellStart(row, height, rows), width, 1);
    }
  }, [columns, rows, size]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-grid-lines=""
      className="pointer-events-none absolute inset-0 size-full text-background [image-rendering:pixelated]"
    />
  );
}
