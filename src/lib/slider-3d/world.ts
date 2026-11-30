export type WallMaterialId = 1 | 2 | 3 | 4 | 5;

export interface WallMaterialMeta {
  id: WallMaterialId;
  name: string;
  hue: number;
  saturation: number;
  baseLightness: number;
  accentHue: number;
}

export interface WallWarp {
  bottomShift: number;
  topShift: number;
}

export interface RelicItem {
  id: string;
  name: string;
  x: number;
  y: number;
  hint: string;
}

export interface PlayerPose {
  x: number;
  y: number;
  angle: number;
}

export interface WorldState {
  player: PlayerPose;
  warps: Record<string, WallWarp>;
  collectedRelics: string[];
  hasEscaped: boolean;
  bentCount: number;
  collapsedCount: number;
}

export const MAP_SIZE = 16;

// 0 = open floor, 1 = obsidian stone, 2 = brass pillar, 3 = crimson vault, 4 = emerald bay, 5 = exit portal.
export const WORLD_MAP: readonly (readonly number[])[] = [
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [1, 0, 0, 0, 0, 3, 0, 0, 0, 0, 4, 0, 0, 0, 5, 1],
  [1, 0, 2, 0, 0, 3, 0, 2, 0, 0, 4, 0, 4, 0, 0, 1],
  [1, 0, 0, 0, 0, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1],
  [1, 1, 3, 3, 1, 1, 0, 0, 0, 2, 0, 0, 4, 0, 0, 1],
  [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1],
  [1, 0, 0, 0, 0, 0, 0, 2, 0, 0, 1, 1, 3, 1, 1, 1],
  [1, 0, 2, 0, 0, 0, 0, 0, 0, 0, 3, 0, 0, 0, 0, 1],
  [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 3, 0, 0, 0, 0, 1],
  [1, 0, 0, 0, 1, 0, 0, 2, 0, 0, 1, 0, 0, 2, 0, 1],
  [1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1],
  [1, 0, 4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1],
  [1, 0, 4, 0, 0, 2, 0, 0, 0, 4, 0, 0, 2, 0, 0, 1],
  [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1],
  [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1],
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
];

export const WALL_MATERIALS: Record<WallMaterialId, WallMaterialMeta> = {
  1: {
    id: 1,
    name: "Obsidian stone",
    hue: 33,
    saturation: 18,
    baseLightness: 34,
    accentHue: 38,
  },
  2: {
    id: 2,
    name: "Brass pillar",
    hue: 40,
    saturation: 48,
    baseLightness: 52,
    accentHue: 45,
  },
  3: {
    id: 3,
    name: "Crimson vault",
    hue: 8,
    saturation: 62,
    baseLightness: 47,
    accentHue: 18,
  },
  4: {
    id: 4,
    name: "Emerald bay",
    hue: 158,
    saturation: 52,
    baseLightness: 42,
    accentHue: 168,
  },
  5: {
    id: 5,
    name: "Exit portal",
    hue: 46,
    saturation: 78,
    baseLightness: 62,
    accentHue: 52,
  },
};

export const RELICS: RelicItem[] = [
  {
    id: "vault-north",
    name: "North Vault Core",
    x: 3.5,
    y: 2.5,
    hint: "Sealed behind the crimson north vault — crush its wall sliders to enter.",
  },
  {
    id: "vault-east",
    name: "East Vault Prism",
    x: 13.5,
    y: 7.5,
    hint: "Sealed inside the crimson east chamber — squish any crimson column open.",
  },
  {
    id: "emerald-hall",
    name: "Emerald Relay",
    x: 13.5,
    y: 2.5,
    hint: "Guarded in the northeast emerald server bay.",
  },
  {
    id: "south-gallery",
    name: "Brass Astrolabe",
    x: 2.5,
    y: 13.5,
    hint: "Resting in the southwest gallery.",
  },
];

export const START_POSE: PlayerPose = {
  x: 3.5,
  y: 7.5,
  angle: 0,
};

export const COLLAPSE_REMAINING_THRESHOLD = 0.35;
export const CRAWL_LIFT_THRESHOLD = 0.45;
export const MAX_TOTAL_SHIFT = 0.9;
export const PLAYER_RADIUS = 0.24;
export const RELIC_PICKUP_RADIUS = 0.72;
export const PORTAL_EXIT_RADIUS = 1.15;

export function cellKey(mapX: number, mapY: number) {
  return `${mapX},${mapY}`;
}

export function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export function isPerimeterCell(mapX: number, mapY: number) {
  return mapX <= 0 || mapY <= 0 || mapX >= MAP_SIZE - 1 || mapY >= MAP_SIZE - 1;
}

export function getCellMaterial(mapX: number, mapY: number): number {
  const row = WORLD_MAP[mapY];
  if (!row) return 1;
  return row[mapX] ?? 1;
}

export function isWallCollapsed(warp: WallWarp | undefined) {
  if (!warp) return false;
  const remaining = 1 - warp.bottomShift - warp.topShift;
  return (
    remaining <= COLLAPSE_REMAINING_THRESHOLD ||
    warp.bottomShift >= CRAWL_LIFT_THRESHOLD
  );
}

export function isCellSolid(
  mapX: number,
  mapY: number,
  warps: Record<string, WallWarp>,
) {
  const material = getCellMaterial(mapX, mapY);
  if (material === 0) return false;
  if (isPerimeterCell(mapX, mapY) || material === 5) return true;
  return !isWallCollapsed(warps[cellKey(mapX, mapY)]);
}

export function createInitialWorld(): WorldState {
  return {
    player: { ...START_POSE },
    warps: {},
    collectedRelics: [],
    hasEscaped: false,
    bentCount: 0,
    collapsedCount: 0,
  };
}

export function baseWallRange(perpDist: number): [number, number] {
  const half = clamp(46 / Math.max(perpDist, 0.35), 4, 50);
  return [50 - half, 50 + half];
}

export function projectWallRange(
  perpDist: number,
  warp?: WallWarp,
): [number, number] {
  const [baseBottom, baseTop] = baseWallRange(perpDist);
  if (!warp) {
    return [Math.round(baseBottom), Math.round(baseTop)];
  }
  const span = baseTop - baseBottom;
  const bottom = clamp(Math.round(baseBottom + warp.bottomShift * span), 0, 96);
  const top = clamp(
    Math.round(baseTop - warp.topShift * span),
    bottom + 4,
    100,
  );
  return [bottom, top];
}

export function computeWarpFromRange(
  perpDist: number,
  nextRange: [number, number],
): WallWarp {
  const [baseBottom, baseTop] = baseWallRange(perpDist);
  const span = Math.max(baseTop - baseBottom, 1);
  let bottomShift = clamp(
    (nextRange[0] - baseBottom) / span,
    0,
    MAX_TOTAL_SHIFT,
  );
  let topShift = clamp((baseTop - nextRange[1]) / span, 0, MAX_TOTAL_SHIFT);

  if (bottomShift + topShift > MAX_TOTAL_SHIFT) {
    const scale = MAX_TOTAL_SHIFT / (bottomShift + topShift);
    bottomShift *= scale;
    topShift *= scale;
  }

  return { bottomShift, topShift };
}

export function applyWallWarp(
  world: WorldState,
  mapX: number,
  mapY: number,
  perpDist: number,
  nextRange: [number, number],
): {
  world: WorldState;
  outcome: "bedrock" | "portal" | "bent" | "collapsed" | "restored";
} {
  const material = getCellMaterial(mapX, mapY);
  if (isPerimeterCell(mapX, mapY)) {
    return { world, outcome: "bedrock" };
  }
  if (material === 5) {
    return { world, outcome: "portal" };
  }
  if (material === 0) {
    return { world, outcome: "bent" };
  }

  const key = cellKey(mapX, mapY);
  const prevWarp = world.warps[key];
  const wasCollapsed = isWallCollapsed(prevWarp);
  const nextWarp = computeWarpFromRange(perpDist, nextRange);
  const isNowFlat = nextWarp.bottomShift < 0.03 && nextWarp.topShift < 0.03;

  const nextWarps = { ...world.warps };
  if (isNowFlat) {
    delete nextWarps[key];
  } else {
    nextWarps[key] = nextWarp;
  }

  let bentCount = 0;
  let collapsedCount = 0;
  for (const warp of Object.values(nextWarps)) {
    bentCount++;
    if (isWallCollapsed(warp)) collapsedCount++;
  }

  const nowCollapsed = isWallCollapsed(nextWarps[key]);
  const outcome = isNowFlat
    ? "restored"
    : !wasCollapsed && nowCollapsed
      ? "collapsed"
      : "bent";

  return {
    outcome,
    world: {
      ...world,
      warps: nextWarps,
      bentCount,
      collapsedCount,
    },
  };
}

export function resetAllWarps(world: WorldState): WorldState {
  const trappedInsideWall = !canOccupy(world.player.x, world.player.y, {});

  return {
    ...world,
    warps: {},
    bentCount: 0,
    collapsedCount: 0,
    player: trappedInsideWall ? { ...START_POSE } : world.player,
  };
}

function canOccupy(x: number, y: number, warps: Record<string, WallWarp>) {
  const offsets = [
    [-PLAYER_RADIUS, -PLAYER_RADIUS],
    [PLAYER_RADIUS, -PLAYER_RADIUS],
    [-PLAYER_RADIUS, PLAYER_RADIUS],
    [PLAYER_RADIUS, PLAYER_RADIUS],
  ] as const;

  for (const [ox, oy] of offsets) {
    const cx = Math.floor(x + ox);
    const cy = Math.floor(y + oy);
    if (isCellSolid(cx, cy, warps)) return false;
  }
  return true;
}

export function movePlayer(
  world: WorldState,
  forward: number,
  strafe: number,
): {
  world: WorldState;
  moved: boolean;
  bumped: boolean;
  pickedRelic: RelicItem | null;
  escapedNow: boolean;
} {
  const cos = Math.cos(world.player.angle);
  const sin = Math.sin(world.player.angle);
  const dx = cos * forward - sin * strafe;
  const dy = sin * forward + cos * strafe;

  let nextX = world.player.x;
  let nextY = world.player.y;
  let bumped = false;

  if (dx !== 0) {
    if (canOccupy(nextX + dx, nextY, world.warps)) {
      nextX += dx;
    } else {
      bumped = true;
    }
  }
  if (dy !== 0) {
    if (canOccupy(nextX, nextY + dy, world.warps)) {
      nextY += dy;
    } else {
      bumped = true;
    }
  }

  const moved = nextX !== world.player.x || nextY !== world.player.y;
  let collectedRelics = world.collectedRelics;
  let pickedRelic: RelicItem | null = null;

  for (const relic of RELICS) {
    if (collectedRelics.includes(relic.id)) continue;
    const dist = Math.hypot(nextX - relic.x, nextY - relic.y);
    if (dist <= RELIC_PICKUP_RADIUS) {
      collectedRelics = [...collectedRelics, relic.id];
      pickedRelic = relic;
    }
  }

  let hasEscaped = world.hasEscaped;
  let escapedNow = false;
  if (!hasEscaped && collectedRelics.length === RELICS.length) {
    const portalDist = Math.hypot(nextX - 14.5, nextY - 1.5);
    if (portalDist <= PORTAL_EXIT_RADIUS) {
      hasEscaped = true;
      escapedNow = true;
    }
  }

  return {
    moved,
    bumped,
    pickedRelic,
    escapedNow,
    world: {
      ...world,
      player: { ...world.player, x: nextX, y: nextY },
      collectedRelics,
      hasEscaped,
    },
  };
}

export function turnPlayer(world: WorldState, deltaAngle: number): WorldState {
  return {
    ...world,
    player: {
      ...world.player,
      angle: world.player.angle + deltaAngle,
    },
  };
}

export function nearestObjective(world: WorldState): {
  label: string;
  distance: number;
  relativeDirection: string;
} {
  const remaining = RELICS.filter(
    (relic) => !world.collectedRelics.includes(relic.id),
  );
  const targets =
    remaining.length > 0
      ? remaining.map((relic) => ({
          label: relic.name,
          x: relic.x,
          y: relic.y,
        }))
      : [{ label: "Exit portal", x: 14.5, y: 1.5 }];

  let best = targets[0] ?? { label: "Exit portal", x: 14.5, y: 1.5 };
  let bestDist = Infinity;
  for (const target of targets) {
    const dist = Math.hypot(
      target.x - world.player.x,
      target.y - world.player.y,
    );
    if (dist < bestDist) {
      bestDist = dist;
      best = target;
    }
  }

  const targetAngle = Math.atan2(
    best.y - world.player.y,
    best.x - world.player.x,
  );
  let diff = targetAngle - world.player.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;

  let relativeDirection = "straight ahead";
  if (diff > 0.35 && diff <= 2.3) relativeDirection = "to your right";
  else if (diff < -0.35 && diff >= -2.3) relativeDirection = "to your left";
  else if (Math.abs(diff) > 2.3) relativeDirection = "behind you";

  return {
    label: best.label,
    distance: bestDist,
    relativeDirection,
  };
}
