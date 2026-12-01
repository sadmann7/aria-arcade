import { describe, expect, it } from "vitest";

import {
  applyPositionsToBoxes,
  boundingRectOfWindows,
  bringWindowToFront,
  CASCADE_LAYOUT,
  createCascadeLayout,
  createMobileLayout,
  createTileLayout,
  positionsFromBoxes,
  TILE_HEIGHT,
  TILE_LAYOUT,
  TILE_WIDTH,
  WINDOW_IDS,
} from "./window-layout";

describe("window-layout", () => {
  it("computes the bounding rectangle of tiled windows", () => {
    expect(boundingRectOfWindows(TILE_LAYOUT)).toEqual({
      left: 16,
      top: 16,
      right: 1344,
      bottom: 716,
    });
  });

  it("syncs move points back into resize boxes", () => {
    const points = positionsFromBoxes(CASCADE_LAYOUT);
    const updated = applyPositionsToBoxes(CASCADE_LAYOUT, {
      ...points,
      terminal: { x: 100, y: 80 },
    });
    expect(updated.terminal).toEqual({
      ...CASCADE_LAYOUT.terminal,
      x: 100,
      y: 80,
    });
    expect(updated.dmesg).toEqual(CASCADE_LAYOUT.dmesg);
  });

  it("builds non-overflowing mobile stacks and tracks z-order", () => {
    const mobile = createMobileLayout(374);
    expect(mobile.terminal.width).toBe(358);
    expect(mobile.inspector.y).toBeGreaterThan(mobile.terminal.height);
    expect(bringWindowToFront(WINDOW_IDS, "terminal")).toEqual([
      "dmesg",
      "inspector",
      "terminal",
    ]);
  });

  it.each([1376, 1232, 1180, 976, 800])(
    "tiles every window inside a %ipx canvas",
    (width) => {
      const layout = createTileLayout(width);
      expect(boundingRectOfWindows(layout).right).toBeLessThanOrEqual(
        width - 16,
      );
      expect(layout.inspector.width).toBeGreaterThanOrEqual(360);
      expect(layout.inspector.x).toBeGreaterThan(
        layout.terminal.x + layout.terminal.width,
      );
    },
  );

  it("keeps the full tile layout on a wide canvas and stacks on a narrow one", () => {
    expect(createTileLayout(TILE_WIDTH, TILE_HEIGHT)).toEqual(TILE_LAYOUT);
    expect(createTileLayout(374)).toEqual(createMobileLayout(374));
  });

  it.each([640, 597, 520])(
    "tiles every window inside a %ipx tall canvas",
    (height) => {
      const layout = createTileLayout(976, height);
      expect(boundingRectOfWindows(layout).bottom).toBeLessThanOrEqual(
        height - 16,
      );
      expect(layout.dmesg.y).toBeGreaterThan(
        layout.terminal.y + layout.terminal.height,
      );
    },
  );

  it.each([
    [1376, TILE_HEIGHT],
    [976, 597],
    [374, 1140],
  ])("cascades inside a %ix%i canvas", (width, height) => {
    const layout = createCascadeLayout(width, height);
    for (const id of WINDOW_IDS) {
      expect(layout[id].x).toBeGreaterThanOrEqual(0);
      expect(layout[id].x + layout[id].width).toBeLessThanOrEqual(width);
      expect(layout[id].y).toBeGreaterThanOrEqual(0);
      expect(layout[id].y + layout[id].height).toBeLessThanOrEqual(height);
    }
  });
});
