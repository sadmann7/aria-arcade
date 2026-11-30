import { describe, expect, test } from "vitest";

import { castFrame } from "./raycaster";
import { applyWallWarp, createInitialWorld } from "./world";

describe("slider-3d raycaster", () => {
  test("casts one valid vertical range per requested slider column", () => {
    const frame = castFrame(createInitialWorld(), 48);
    expect(frame.columns).toHaveLength(48);
    for (const col of frame.columns) {
      expect(col.bottom).toBeGreaterThanOrEqual(0);
      expect(col.top).toBeLessThanOrEqual(100);
      expect(col.top).toBeGreaterThan(col.bottom);
    }
    expect(frame.centerHit?.materialName).toBe("Crimson vault");
  });

  test("bends projected wall height and reveals sealed relics when a vault wall collapses", () => {
    const facingEastVault = {
      ...createInitialWorld(),
      player: { x: 8.5, y: 7.5, angle: 0 },
    };

    const before = castFrame(facingEastVault, 48);
    expect(before.centerHit?.mapX).toBe(10);
    expect(before.centerHit?.mapY).toBe(7);
    const eastRelicBefore = before.relics.find((r) => r.id === "vault-east");
    expect(eastRelicBefore?.isVisible).toBe(false);

    const bent = applyWallWarp(
      facingEastVault,
      10,
      7,
      before.centerHit?.perpDist ?? 1.5,
      [32, 68],
    );
    const whileBent = castFrame(bent.world, 48);
    expect(whileBent.centerHit?.isWarped).toBe(true);
    expect(
      (whileBent.centerHit?.top ?? 100) - (whileBent.centerHit?.bottom ?? 0),
    ).toBeLessThan(
      (before.centerHit?.top ?? 100) - (before.centerHit?.bottom ?? 0),
    );

    const collapsed = applyWallWarp(
      bent.world,
      10,
      7,
      before.centerHit?.perpDist ?? 1.5,
      [48, 52],
    );
    const afterCollapse = castFrame(collapsed.world, 48);
    expect(afterCollapse.centerHit?.mapX).toBeGreaterThan(10);
    const eastRelicAfter = afterCollapse.relics.find(
      (r) => r.id === "vault-east",
    );
    expect(eastRelicAfter?.isVisible).toBe(true);
  });
});
