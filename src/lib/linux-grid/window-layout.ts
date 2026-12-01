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

export const MOBILE_BREAKPOINT = 768;
export const TILE_WIDTH = 1360;
export const TILE_HEIGHT = 732;
const GAP = 16;
const INSPECTOR_MIN_WIDTH = 360;

export function createTileLayout(
  width: number,
  height = TILE_HEIGHT,
): Record<WindowId, ResizeBox> {
  if (width < MOBILE_BREAKPOINT) return createMobileLayout(width);
  const inner = Math.floor(width) - GAP * 3;
  const inspectorWidth = Math.min(
    TILE_LAYOUT.inspector.width,
    Math.max(INSPECTOR_MIN_WIDTH, inner - TILE_LAYOUT.terminal.width),
  );
  const terminalWidth = Math.min(
    TILE_LAYOUT.terminal.width,
    inner - inspectorWidth,
  );
  const columnHeight = Math.min(
    TILE_LAYOUT.inspector.height,
    Math.floor(height) - GAP * 2,
  );
  const dmesgHeight = Math.max(
    WINDOW_MIN_SIZE.dmesg.height,
    Math.round(
      (columnHeight * TILE_LAYOUT.dmesg.height) / TILE_LAYOUT.inspector.height,
    ),
  );
  const terminalHeight = Math.max(
    WINDOW_MIN_SIZE.terminal.height,
    columnHeight - GAP - dmesgHeight,
  );
  return {
    terminal: { x: GAP, y: GAP, width: terminalWidth, height: terminalHeight },
    dmesg: {
      x: GAP,
      y: GAP + terminalHeight + GAP,
      width: terminalWidth,
      height: dmesgHeight,
    },
    inspector: {
      x: GAP + terminalWidth + GAP,
      y: GAP,
      width: inspectorWidth,
      height: Math.max(WINDOW_MIN_SIZE.inspector.height, columnHeight),
    },
  };
}

export function createCascadeLayout(
  width: number,
  height = TILE_HEIGHT,
): Record<WindowId, ResizeBox> {
  const next = { ...CASCADE_LAYOUT };
  for (const id of WINDOW_IDS) {
    const box = CASCADE_LAYOUT[id];
    const boxWidth = Math.max(
      WINDOW_MIN_SIZE[id].width,
      Math.min(box.width, Math.floor(width) - GAP * 2),
    );
    const x = Math.max(
      GAP / 2,
      Math.min(box.x, Math.floor(width) - GAP - boxWidth),
    );
    const boxHeight = Math.max(
      WINDOW_MIN_SIZE[id].height,
      Math.min(box.height, Math.floor(height) - GAP * 2),
    );
    const y = Math.max(
      GAP / 2,
      Math.min(box.y, Math.floor(height) - GAP - boxHeight),
    );
    next[id] = { x, y, width: boxWidth, height: boxHeight };
  }
  return next;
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
