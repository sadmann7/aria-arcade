import { describe, expect, test } from "vitest";

import {
  applyWallWarp,
  createInitialWorld,
  describeMove,
  isCellSolid,
  movePlayer,
  nearestObjective,
  RELICS,
  resetAllWarps,
  START_POSE,
  turnPlayer,
} from "./world";

describe("slider-3d world", () => {
  test("blocks movement through solid crimson vault walls until squished below collapse threshold", () => {
    const world = {
      ...createInitialWorld(),
      player: { x: 9.6, y: 7.5, angle: 0 },
    };

    const blocked = movePlayer(world, 0.5, 0);
    expect(blocked.bumped).toBe(true);
    expect(isCellSolid(10, 7, blocked.world.warps)).toBe(true);

    const bent = applyWallWarp(world, 10, 7, 1.0, [20, 80]);
    expect(bent.outcome).toBe("bent");
    expect(bent.world.bentCount).toBe(1);
    expect(bent.world.collapsedCount).toBe(0);
    expect(isCellSolid(10, 7, bent.world.warps)).toBe(true);

    const collapsed = applyWallWarp(bent.world, 10, 7, 1.0, [46, 54]);
    expect(collapsed.outcome).toBe("collapsed");
    expect(collapsed.world.collapsedCount).toBe(1);
    expect(isCellSolid(10, 7, collapsed.world.warps)).toBe(false);

    const passed = movePlayer(collapsed.world, 0.6, 0);
    expect(passed.moved).toBe(true);
    expect(passed.world.player.x).toBeGreaterThan(10.0);
  });

  test("refuses warping on perimeter bedrock walls and exit portal", () => {
    const world = createInitialWorld();
    const bedrock = applyWallWarp(world, 0, 7, 1.5, [48, 52]);
    expect(bedrock.outcome).toBe("bedrock");
    expect(bedrock.world.bentCount).toBe(0);

    const portal = applyWallWarp(world, 14, 1, 1.5, [48, 52]);
    expect(portal.outcome).toBe("portal");
    expect(portal.world.bentCount).toBe(0);
  });

  test("resetAllWarps restores walls and rescues player standing inside a collapsed wall", () => {
    const collapsed = applyWallWarp(createInitialWorld(), 10, 7, 1.0, [47, 53]);
    const insideWall = {
      ...collapsed.world,
      player: { x: 10.5, y: 7.5, angle: 0 },
    };

    const restored = resetAllWarps(insideWall);
    expect(restored.bentCount).toBe(0);
    expect(restored.collapsedCount).toBe(0);
    expect(restored.player).toEqual(START_POSE);

    const overlappingEdge = {
      ...collapsed.world,
      player: { x: 9.9, y: 7.5, angle: 0 },
    };
    const rescuedEdge = resetAllWarps(overlappingEdge);
    expect(rescuedEdge.player).toEqual(START_POSE);
  });

  test("collects relics on proximity and unlocks exit portal once all four are recovered", () => {
    const nearRelic = {
      ...createInitialWorld(),
      player: { x: 12.9, y: 2.5, angle: 0 },
    };
    const picked = movePlayer(nearRelic, 0.4, 0);
    expect(picked.pickedRelic?.id).toBe("emerald-hall");
    expect(picked.world.collectedRelics).toContain("emerald-hall");
    expect(picked.escapedNow).toBe(false);

    const readyForExit = {
      ...createInitialWorld(),
      collectedRelics: RELICS.map((r) => r.id),
      player: { x: 13.4, y: 1.5, angle: 0 },
    };
    const escaped = movePlayer(readyForExit, 0.3, 0);
    expect(escaped.escapedNow).toBe(true);
    expect(escaped.world.hasEscaped).toBe(true);

    const rotated = turnPlayer(readyForExit, Math.PI);
    expect(nearestObjective(rotated).relativeDirection).toBe("behind you");
  });

  test("leaves an unbent wall alone when a thumb moves outward and restores only a bent one", () => {
    const world = createInitialWorld();
    const outward = applyWallWarp(world, 10, 7, 1.0, [2, 98]);
    expect(outward.outcome).toBe("unchanged");
    expect(outward.world).toBe(world);

    const bent = applyWallWarp(world, 10, 7, 1.0, [20, 80]);
    const restored = applyWallWarp(bent.world, 10, 7, 1.0, [2, 98]);
    expect(restored.outcome).toBe("restored");
    expect(restored.world.bentCount).toBe(0);
  });

  test("describes relic pickups and the escape", () => {
    const picked = movePlayer(
      { ...createInitialWorld(), player: { x: 12.9, y: 2.5, angle: 0 } },
      0.4,
      0,
    );
    expect(describeMove(picked)).toBe("Collected Emerald Relay (1/4).");

    const lastRelic = movePlayer(
      {
        ...createInitialWorld(),
        collectedRelics: RELICS.slice(1).map((relic) => relic.id),
        player: { x: 3.0, y: 2.5, angle: 0 },
      },
      0.4,
      0,
    );
    expect(describeMove(lastRelic)).toBe(
      "Collected North Vault Core (4/4) — Exit portal unlocked!",
    );

    const escaped = movePlayer(
      {
        ...createInitialWorld(),
        collectedRelics: RELICS.map((relic) => relic.id),
        player: { x: 13.4, y: 1.5, angle: 0 },
      },
      0.3,
      0,
    );
    expect(describeMove(escaped)).toBe(
      "Labyrinth escaped! All 4 relics recovered.",
    );
    expect(describeMove(movePlayer(createInitialWorld(), 0.1, 0))).toBeNull();
  });
});
