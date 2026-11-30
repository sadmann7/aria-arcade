import { describe, expect, test } from "vitest";

import {
  bulletCountForWave,
  CORE_SCORE,
  createInitialGame,
  DEFAULT_ARENA_SIZE,
  EMP_CLEAR_SCORE,
  fallbackNodeRect,
  GRAZE_SCORE,
  INVULN_DURATION_MS,
  MAX_BULLETS,
  moveShipToNode,
  nodePositionInArena,
  SHIP_HIT_RADIUS,
  speedScaleForWave,
  START_NODE_ID,
  startRun,
  stepGame,
  triggerEmpPulse,
  WAYPOINT_EDGES,
  WAYPOINTS,
} from "./engine";

describe("popover-hell engine", () => {
  test("defines 30 staggered constellation waypoints with neighbor edges", () => {
    expect(WAYPOINTS).toHaveLength(30);
    expect(new Set(WAYPOINTS.map((node) => node.id)).size).toBe(30);
    expect(WAYPOINTS[0]?.id).toBe("A1");
    expect(WAYPOINTS.at(-1)?.id).toBe("E6");
    expect(WAYPOINT_EDGES.length).toBeGreaterThan(30);
  });

  test("spawns wave 1 bullets safely away from the center ship", () => {
    const state = startRun(42, DEFAULT_ARENA_SIZE);
    const active = state.bullets.filter((bullet) => bullet.isActive);
    const shipPos = nodePositionInArena(START_NODE_ID, DEFAULT_ARENA_SIZE);

    expect(state.status).toBe("playing");
    expect(active).toHaveLength(bulletCountForWave(1));
    expect(state.bullets).toHaveLength(MAX_BULLETS);
    for (const bullet of active) {
      expect(
        Math.hypot(bullet.x - shipPos.x, bullet.y - shipPos.y),
      ).toBeGreaterThanOrEqual(130);
    }
  });

  test("bounces bullets off arena edges and flips popover side", () => {
    const base = startRun(7, DEFAULT_ARENA_SIZE);
    const firstBullet = base.bullets[0];
    if (!firstBullet) throw new Error("Missing slot 0 bullet.");
    const leftEdgeBullet = {
      ...firstBullet,
      isActive: true,
      x: 24,
      y: 200,
      vx: -300,
      vy: 0,
      width: 32,
      height: 32,
      side: "left" as const,
      observedSide: "left" as const,
      bounces: 0,
    };
    const state = {
      ...base,
      bullets: base.bullets.map((bullet, idx) =>
        idx === 0 ? leftEdgeBullet : { ...bullet, isActive: false },
      ),
    };

    const result = stepGame(state, 32, DEFAULT_ARENA_SIZE);
    const after = result.state.bullets[0];
    expect(after?.vx).toBeGreaterThan(0);
    expect(after?.side).toBe("right");
    expect(after?.bounces).toBe(1);
    expect(after?.flipFlashMs).toBeGreaterThan(0);
    expect(result.state.flips).toBe(1);
    expect(result.events).toContainEqual({
      type: "ricochet",
      slot: 0,
      side: "right",
    });
  });

  test("records ricochet flip when top-layer popover data-side flips in DOM", () => {
    const base = startRun(11, DEFAULT_ARENA_SIZE);
    const firstBullet = base.bullets[0];
    if (!firstBullet) throw new Error("Missing slot 0 bullet.");
    const midBullet = {
      ...firstBullet,
      isActive: true,
      x: 420,
      y: 240,
      vx: 40,
      vy: 0,
      side: "bottom" as const,
      observedSide: "bottom" as const,
    };
    const state = {
      ...base,
      bullets: base.bullets.map((bullet, idx) =>
        idx === 0 ? midBullet : { ...bullet, isActive: false },
      ),
    };

    const observedSides = new Map<number, "top" | "right" | "bottom" | "left">([
      [0, "top"],
    ]);
    const result = stepGame(
      state,
      16,
      DEFAULT_ARENA_SIZE,
      null,
      undefined,
      observedSides,
    );
    expect(result.state.flips).toBe(1);
    expect(result.state.bullets[0]?.flipFlashMs).toBeGreaterThan(0);
    expect(result.events).toContainEqual({
      type: "ricochet",
      slot: 0,
      side: "top",
    });
  });

  test("detects graze near-misses without double scoring on consecutive frames", () => {
    const base = startRun(9, DEFAULT_ARENA_SIZE);
    const firstBullet = base.bullets[0];
    if (!firstBullet) throw new Error("Missing slot 0 bullet.");
    const shipRect = fallbackNodeRect(base.shipNodeId, DEFAULT_ARENA_SIZE);
    const shipCx = shipRect.left + shipRect.width / 2;
    const shipCy = shipRect.top + shipRect.height / 2;
    const nearBullet = {
      ...firstBullet,
      isActive: true,
      x: shipCx + SHIP_HIT_RADIUS + 26,
      y: shipCy,
      vx: 0,
      vy: 0,
      width: 24,
      height: 24,
      grazeCooldownMs: 0,
    };
    const state = {
      ...base,
      bullets: base.bullets.map((bullet, idx) =>
        idx === 0 ? nearBullet : { ...bullet, isActive: false },
      ),
    };

    const first = stepGame(state, 16, DEFAULT_ARENA_SIZE, shipRect);
    expect(first.state.grazes).toBe(1);
    expect(first.state.score).toBe(GRAZE_SCORE);
    expect(first.state.empCharge).toBeGreaterThan(0);
    expect(first.events.some((event) => event.type === "graze")).toBe(true);

    const second = stepGame(first.state, 16, DEFAULT_ARENA_SIZE, shipRect);
    expect(second.state.grazes).toBe(1);
    expect(second.state.score).toBe(GRAZE_SCORE);
  });

  test("applies shield damage, invulnerability window, and triggers game over at zero shields", () => {
    const base = startRun(15, DEFAULT_ARENA_SIZE);
    const firstBullet = base.bullets[0];
    if (!firstBullet) throw new Error("Missing slot 0 bullet.");
    const shipRect = fallbackNodeRect(base.shipNodeId, DEFAULT_ARENA_SIZE);
    const shipCx = shipRect.left + shipRect.width / 2;
    const shipCy = shipRect.top + shipRect.height / 2;
    const collidingBullet = {
      ...firstBullet,
      isActive: true,
      x: shipCx,
      y: shipCy,
      vx: 0,
      vy: 0,
      width: 30,
      height: 30,
    };
    const state = {
      ...base,
      bullets: base.bullets.map((bullet, idx) =>
        idx === 0 ? collidingBullet : { ...bullet, isActive: false },
      ),
    };

    const hit1 = stepGame(state, 16, DEFAULT_ARENA_SIZE, shipRect);
    expect(hit1.state.shields).toBe(2);
    expect(hit1.state.invulnMs).toBe(INVULN_DURATION_MS);
    expect(hit1.events).toContainEqual({ type: "hit", shields: 2 });

    const duringInvuln = stepGame(
      {
        ...hit1.state,
        bullets: hit1.state.bullets.map((bullet, idx) =>
          idx === 1 ? { ...collidingBullet, slot: 1 } : bullet,
        ),
      },
      16,
      DEFAULT_ARENA_SIZE,
      shipRect,
    );
    expect(duringInvuln.state.shields).toBe(2);

    const lethal = stepGame(
      {
        ...hit1.state,
        shields: 1,
        invulnMs: 0,
        bullets: hit1.state.bullets.map((bullet, idx) =>
          idx === 1 ? { ...collidingBullet, slot: 1 } : bullet,
        ),
      },
      16,
      DEFAULT_ARENA_SIZE,
      shipRect,
    );
    expect(lethal.state.shields).toBe(0);
    expect(lethal.state.status).toBe("over");
    expect(lethal.state.bullets.every((bullet) => !bullet.isActive)).toBe(true);
    expect(lethal.events.some((event) => event.type === "gameover")).toBe(true);
  });

  test("collects energy cores, escalates waves every three cores, and scales difficulty", () => {
    let state = startRun(21, DEFAULT_ARENA_SIZE);
    expect(bulletCountForWave(1)).toBe(6);
    expect(bulletCountForWave(2)).toBe(8);
    expect(bulletCountForWave(3)).toBe(10);
    expect(bulletCountForWave(4)).toBe(12);
    expect(speedScaleForWave(4)).toBeGreaterThan(speedScaleForWave(1));

    for (let i = 1; i <= 3; i++) {
      const targetCore = state.coreNodeId;
      const moved = moveShipToNode(state, targetCore, DEFAULT_ARENA_SIZE);
      state = moved.state;
      expect(state.cores).toBe(i);
      expect(state.score).toBe(i * CORE_SCORE);
      expect(state.coreNodeId).not.toBe(targetCore);
    }

    expect(state.wave).toBe(2);
    expect(state.empCharge).toBe(100);
    expect(state.bullets.filter((bullet) => bullet.isActive)).toHaveLength(
      bulletCountForWave(2),
    );
  });

  test("fires EMP pulse when charged to clear nearby bullets and award bonus", () => {
    const base = startRun(33, DEFAULT_ARENA_SIZE);
    const shipPos = nodePositionInArena(base.shipNodeId, DEFAULT_ARENA_SIZE);
    const primed = {
      ...base,
      empCharge: 100,
      bullets: base.bullets.map((bullet, idx) =>
        idx < 3
          ? {
              ...bullet,
              isActive: true,
              x: shipPos.x + 40 * (idx + 1),
              y: shipPos.y,
            }
          : { ...bullet, isActive: false },
      ),
    };

    const result = triggerEmpPulse(primed, DEFAULT_ARENA_SIZE);
    expect(result.state.empCharge).toBe(0);
    expect(result.state.score).toBe(3 * EMP_CLEAR_SCORE);
    expect(result.state.empRing).not.toBeNull();
    expect(
      result.state.bullets.filter((bullet) => bullet.isActive),
    ).toHaveLength(0);
    expect(result.events).toContainEqual({
      type: "emp",
      cleared: 3,
      bonus: 3 * EMP_CLEAR_SCORE,
    });

    const uncharged = triggerEmpPulse(
      createInitialGame(33),
      DEFAULT_ARENA_SIZE,
    );
    expect(uncharged.events).toHaveLength(0);
  });

  test("spawns wave 1 bullets and core around a custom startNodeId", () => {
    const state = startRun(44, DEFAULT_ARENA_SIZE, "E6");
    const shipPos = nodePositionInArena("E6", DEFAULT_ARENA_SIZE);
    const active = state.bullets.filter((bullet) => bullet.isActive);

    expect(state.shipNodeId).toBe("E6");
    expect(state.coreNodeId).not.toBe("E6");
    expect(state.wake.map((point) => point.nodeId)).toEqual(["E6"]);
    for (const bullet of active) {
      expect(
        Math.hypot(bullet.x - shipPos.x, bullet.y - shipPos.y),
      ).toBeGreaterThanOrEqual(130);
    }
  });

  test("blocks moveShipToNode while paused or game over", () => {
    const running = startRun(51, DEFAULT_ARENA_SIZE);
    const paused = { ...running, status: "paused" as const };
    const pausedMove = moveShipToNode(paused, "A1", DEFAULT_ARENA_SIZE);
    expect(pausedMove.state.shipNodeId).toBe(running.shipNodeId);
    expect(pausedMove.events).toHaveLength(0);

    const over = { ...running, status: "over" as const };
    const overMove = moveShipToNode(over, "E6", DEFAULT_ARENA_SIZE);
    expect(overMove.state.shipNodeId).toBe(running.shipNodeId);
    expect(overMove.events).toHaveLength(0);
  });

  test("does not double-count flips when DOM data-side lags a wall bounce", () => {
    const base = startRun(61, DEFAULT_ARENA_SIZE);
    const firstBullet = base.bullets[0];
    if (!firstBullet) throw new Error("Missing slot 0 bullet.");
    const state = {
      ...base,
      bullets: base.bullets.map((bullet, idx) =>
        idx === 0
          ? {
              ...firstBullet,
              isActive: true,
              x: 24,
              y: 200,
              vx: -280,
              vy: 0,
              width: 32,
              height: 32,
              side: "left" as const,
              observedSide: "left" as const,
              isAwaitingDomSideSync: false,
            }
          : { ...bullet, isActive: false, respawnDelayMs: 5000 },
      ),
    };

    const staleDom = new Map<number, "top" | "right" | "bottom" | "left">([
      [0, "left"],
    ]);
    const afterBounce = stepGame(
      state,
      20,
      DEFAULT_ARENA_SIZE,
      null,
      undefined,
      staleDom,
    );
    expect(afterBounce.state.flips).toBe(1);
    expect(afterBounce.state.bullets[0]?.side).toBe("right");
    expect(afterBounce.state.bullets[0]?.isAwaitingDomSideSync).toBe(true);

    const nextTickStaleDom = stepGame(
      afterBounce.state,
      16,
      DEFAULT_ARENA_SIZE,
      null,
      undefined,
      staleDom,
    );
    expect(nextTickStaleDom.state.flips).toBe(1);

    const syncedDom = new Map<number, "top" | "right" | "bottom" | "left">([
      [0, "right"],
    ]);
    const syncedTick = stepGame(
      nextTickStaleDom.state,
      16,
      DEFAULT_ARENA_SIZE,
      null,
      undefined,
      syncedDom,
    );
    expect(syncedTick.state.bullets[0]?.isAwaitingDomSideSync).toBe(false);
    expect(syncedTick.state.flips).toBe(1);

    const viewportFlipDom = new Map<
      number,
      "top" | "right" | "bottom" | "left"
    >([[0, "left"]]);
    const viewportFlipped = stepGame(
      syncedTick.state,
      16,
      DEFAULT_ARENA_SIZE,
      null,
      undefined,
      viewportFlipDom,
    );
    expect(viewportFlipped.state.flips).toBe(2);
  });

  test("includes nextCoreNodeId and didWaveAdvance in core pickup events", () => {
    const base = {
      ...startRun(71, DEFAULT_ARENA_SIZE),
      coreNodeId: "C4",
      cores: 2,
      score: 300,
    };
    const moved = moveShipToNode(base, "C4", DEFAULT_ARENA_SIZE);
    const coreEvent = moved.events.find((event) => event.type === "core");
    expect(coreEvent).toMatchObject({
      type: "core",
      nodeId: "C4",
      nextCoreNodeId: moved.state.coreNodeId,
      score: 450,
      wave: 2,
      didWaveAdvance: true,
    });
  });
});
