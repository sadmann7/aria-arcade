import type { CanvasRect, MovePoint, ResizeBox, Viewport } from "@ui-sdk/core";

export type WindowId = "terminal" | "dmesg" | "inspector";

export const WINDOW_IDS: readonly WindowId[] = [
  "terminal",
  "dmesg",
  "inspector",
];

export const WINDOW_TITLES: Record<WindowId, string> = {
  terminal: "tty0 · Linux Kernel Grid",
  dmesg: "ttyS0 · Kernel Boot & dmesg",
  inspector: "x86 · Grid Inspector & Clipboard",
};

export const WINDOW_MIN_SIZE: Record<
  WindowId,
  { width: number; height: number }
> = {
  terminal: { width: 320, height: 260 },
  dmesg: { width: 280, height: 160 },
  inspector: { width: 280, height: 280 },
};

export const TILE_LAYOUT: Record<WindowId, ResizeBox> = {
  terminal: { x: 16, y: 16, width: 816, height: 472 },
  dmesg: { x: 16, y: 504, width: 816, height: 212 },
  inspector: { x: 848, y: 16, width: 496, height: 700 },
};

export const CASCADE_LAYOUT: Record<WindowId, ResizeBox> = {
  terminal: { x: 24, y: 20, width: 780, height: 460 },
  dmesg: { x: 140, y: 170, width: 720, height: 300 },
  inspector: { x: 640, y: 64, width: 460, height: 600 },
};

export const DEFAULT_VIEWPORT: Viewport = { x: 0, y: 0, zoom: 1 };

export function createMobileLayout(width: number): Record<WindowId, ResizeBox> {
  const safeWidth = Math.max(320, Math.floor(width) - 16);
  return {
    terminal: { x: 8, y: 8, width: safeWidth, height: 410 },
    inspector: { x: 8, y: 430, width: safeWidth, height: 420 },
    dmesg: { x: 8, y: 862, width: safeWidth, height: 250 },
  };
}

export function positionsFromBoxes(
  boxes: Record<WindowId, ResizeBox>,
): Record<WindowId, MovePoint> {
  return {
    terminal: { x: boxes.terminal.x, y: boxes.terminal.y },
    dmesg: { x: boxes.dmesg.x, y: boxes.dmesg.y },
    inspector: { x: boxes.inspector.x, y: boxes.inspector.y },
  };
}

export function applyPositionsToBoxes(
  boxes: Record<WindowId, ResizeBox>,
  positions: Record<string, MovePoint>,
): Record<WindowId, ResizeBox> {
  const next = { ...boxes };
  for (const id of WINDOW_IDS) {
    const point = positions[id];
    if (point) {
      next[id] = { ...boxes[id], x: point.x, y: point.y };
    }
  }
  return next;
}

export function boundingRectOfWindows(
  boxes: Record<WindowId, ResizeBox>,
): CanvasRect {
  let left = Number.POSITIVE_INFINITY;
  let top = Number.POSITIVE_INFINITY;
  let right = Number.NEGATIVE_INFINITY;
  let bottom = Number.NEGATIVE_INFINITY;
  for (const id of WINDOW_IDS) {
    const box = boxes[id];
    left = Math.min(left, box.x);
    top = Math.min(top, box.y);
    right = Math.max(right, box.x + box.width);
    bottom = Math.max(bottom, box.y + box.height);
  }
  return { left, top, right, bottom };
}

export function bringWindowToFront(
  order: readonly WindowId[],
  target: WindowId,
): WindowId[] {
  if (order.at(-1) === target) return [...order];
  return [...order.filter((id) => id !== target), target];
}
