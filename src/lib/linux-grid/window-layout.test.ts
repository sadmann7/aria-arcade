import { describe, expect, it } from "vitest";

import {
  applyPositionsToBoxes,
  boundingRectOfWindows,
  bringWindowToFront,
  CASCADE_LAYOUT,
  createMobileLayout,
  positionsFromBoxes,
  TILE_LAYOUT,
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
});
