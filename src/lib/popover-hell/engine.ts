export type Direction = "up" | "down" | "left" | "right";

export type BulletKind = "plasma" | "ricochet" | "sweeper";

export type PopoverSide = "top" | "right" | "bottom" | "left";

export type GameStatus = "ready" | "playing" | "paused" | "over";

export interface WaypointNode {
  id: string;
  label: string;
  row: number;
  col: number;
  nx: number;
  ny: number;
}

export interface WaypointEdge {
  id: string;
  from: WaypointNode;
  to: WaypointNode;
}

export interface ArenaSize {
  width: number;
  height: number;
}

export interface LiveRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export interface Bullet {
  slot: number;
  id: number;
  isActive: boolean;
  kind: BulletKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  width: number;
  height: number;
  side: PopoverSide;
  observedSide: PopoverSide;
  isAwaitingDomSideSync: boolean;
  bounces: number;
  flipFlashMs: number;
  grazeCooldownMs: number;
  respawnDelayMs: number;
}

export interface SparkEffect {
  id: number;
  x: number;
  y: number;
  text: string;
  tone: "graze" | "core" | "emp" | "hit";
  ttlMs: number;
  maxTtlMs: number;
}

export interface EmpRing {
  x: number;
  y: number;
  radius: number;
  ttlMs: number;
  maxTtlMs: number;
}

export interface WakePoint {
  nodeId: string;
  nx: number;
  ny: number;
}

export type GameEvent =
  | { type: "teleport"; from: string; to: string; direction: Direction | null }
  | {
      type: "core";
      nodeId: string;
      nextCoreNodeId: string;
      score: number;
      wave: number;
      didWaveAdvance: boolean;
      empReady: boolean;
    }
  | { type: "wave"; wave: number }
  | { type: "graze"; x: number; y: number }
  | { type: "ricochet"; slot: number; side: PopoverSide }
  | { type: "hit"; shields: number }
  | { type: "emp"; cleared: number; bonus: number }
  | { type: "gameover"; score: number; wave: number; cores: number };

export interface GameState {
  status: GameStatus;
  seed: number;
  rngState: number;
  nextId: number;
  shipNodeId: string;
  shipHeading: Direction;
  wake: WakePoint[];
  coreNodeId: string;
  shields: number;
  maxShields: number;
  invulnMs: number;
  shakeMs: number;
  score: number;
  wave: number;
  cores: number;
  grazes: number;
  flips: number;
  empCharge: number;
  elapsedMs: number;
  bullets: Bullet[];
  sparks: SparkEffect[];
  empRing: EmpRing | null;
}

export const MAX_BULLETS = 12;
export const STARTING_SHIELDS = 3;
export const INVULN_DURATION_MS = 1100;
export const SHIP_HIT_RADIUS = 13;
export const GRAZE_MARGIN = 26;
export const CORE_SCORE = 150;
export const GRAZE_SCORE = 25;
export const EMP_CLEAR_SCORE = 40;
export const CORES_PER_WAVE = 3;
export const DEFAULT_ARENA_SIZE: ArenaSize = { width: 840, height: 480 };
export const START_NODE_ID = "C3";

const ROW_LETTERS = ["A", "B", "C", "D", "E"] as const;
const ROW_YS = [0.19, 0.352, 0.514, 0.676, 0.838] as const;
const EVEN_XS = [0.095, 0.25, 0.405, 0.56, 0.715, 0.87] as const;
const ODD_XS = [0.125, 0.28, 0.435, 0.59, 0.745, 0.9] as const;

export const WAYPOINTS: readonly WaypointNode[] = ROW_LETTERS.flatMap(
  (letter, row) => {
    const xs = row % 2 === 0 ? EVEN_XS : ODD_XS;
    const ny = ROW_YS[row] ?? 0.5;
    return xs.map((nx, col) => {
      const id = `${letter}${col + 1}`;
      return {
        id,
        label: `Node ${id}`,
        row,
        col,
        nx,
        ny,
      };
    });
  },
);

export const WAYPOINT_BY_ID: ReadonlyMap<string, WaypointNode> = new Map(
  WAYPOINTS.map((node) => [node.id, node]),
);

export const WAYPOINT_EDGES: readonly WaypointEdge[] = (() => {
  const edges: WaypointEdge[] = [];
  for (let i = 0; i < WAYPOINTS.length; i++) {
    const a = WAYPOINTS[i];
    if (!a) continue;
    for (let j = i + 1; j < WAYPOINTS.length; j++) {
      const b = WAYPOINTS[j];
      if (!b) continue;
      const dist = Math.hypot(a.nx - b.nx, a.ny - b.ny);
      if (dist <= 0.235) {
        edges.push({ id: `${a.id}-${b.id}`, from: a, to: b });
      }
    }
  }
  return edges;
})();

export function nextRandom(state: number): [number, number] {
  const next = (Math.imul(state, 1664525) + 1013904223) >>> 0;
  return [next / 0x100000000, next];
}

export function bulletCountForWave(wave: number): number {
  if (wave <= 1) return 6;
  if (wave === 2) return 8;
  if (wave === 3) return 10;
  return MAX_BULLETS;
}

export function speedScaleForWave(wave: number): number {
  return 1 + Math.min(wave - 1, 8) * 0.12;
}

export function nodePositionInArena(
  nodeId: string,
  arena: ArenaSize,
): { x: number; y: number } {
  const node = WAYPOINT_BY_ID.get(nodeId) ?? WAYPOINTS[14];
  if (!node) return { x: arena.width / 2, y: arena.height / 2 };
  return {
    x: node.nx * arena.width,
    y: node.ny * arena.height,
  };
}

export function fallbackNodeRect(nodeId: string, arena: ArenaSize): LiveRect {
  const { x, y } = nodePositionInArena(nodeId, arena);
  const size = 36;
  return {
    left: x - size / 2,
    top: y - size / 2,
    right: x + size / 2,
    bottom: y + size / 2,
    width: size,
    height: size,
  };
}

export function directionBetween(
  fromId: string,
  toId: string,
): Direction | null {
  const from = WAYPOINT_BY_ID.get(fromId);
  const to = WAYPOINT_BY_ID.get(toId);
  if (!from || !to || from.id === to.id) return null;
  const dx = to.nx - from.nx;
  const dy = to.ny - from.ny;
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx >= 0 ? "right" : "left";
  }
  return dy >= 0 ? "down" : "up";
}

function chooseCoreNode(
  shipNodeId: string,
  prevCoreId: string | null,
  rngState: number,
): { nodeId: string; rngState: number } {
  const ship = WAYPOINT_BY_ID.get(shipNodeId);
  const farCandidates = WAYPOINTS.filter((node) => {
    if (node.id === shipNodeId || node.id === prevCoreId) return false;
    if (!ship) return true;
    return Math.hypot(node.nx - ship.nx, node.ny - ship.ny) >= 0.3;
  });
  const pool =
    farCandidates.length > 0
      ? farCandidates
      : WAYPOINTS.filter((node) => node.id !== shipNodeId);
  const [roll, nextRng] = nextRandom(rngState);
  const chosen = pool[Math.floor(roll * pool.length)] ?? WAYPOINTS[0];
  return { nodeId: chosen?.id ?? "A6", rngState: nextRng };
}

function bulletDimensions(
  kind: BulletKind,
  horizontalSweeper: boolean,
): { width: number; height: number } {
  if (kind === "plasma") return { width: 32, height: 32 };
  if (kind === "ricochet") return { width: 38, height: 28 };
  return horizontalSweeper
    ? { width: 78, height: 22 }
    : { width: 22, height: 78 };
}

function pickBulletKind(slot: number, wave: number): BulletKind {
  if (slot % 4 === 3 && wave >= 1) return "sweeper";
  if (slot % 2 === 1) return "ricochet";
  return "plasma";
}

function createInactiveBullet(slot: number): Bullet {
  return {
    slot,
    id: slot + 1,
    isActive: false,
    kind: pickBulletKind(slot, 1),
    x: 40,
    y: 40,
    vx: 0,
    vy: 0,
    width: 32,
    height: 32,
    side: "bottom",
    observedSide: "bottom",
    isAwaitingDomSideSync: false,
    bounces: 0,
    flipFlashMs: 0,
    grazeCooldownMs: 0,
    respawnDelayMs: 0,
  };
}

export function spawnBulletInSlot(
  slot: number,
  id: number,
  wave: number,
  arena: ArenaSize,
  shipPos: { x: number; y: number },
  rngState: number,
): { bullet: Bullet; rngState: number } {
  let rng = rngState;
  const kind = pickBulletKind(slot, wave);
  const [rEdge, r1] = nextRandom(rng);
  rng = r1;
  const [rPos, r2] = nextRandom(rng);
  rng = r2;
  const [rAngle, r3] = nextRandom(rng);
  rng = r3;
  const [rSpeed, r4] = nextRandom(rng);
  rng = r4;

  const edge = Math.floor(rEdge * 4);
  const isHorizontalSweeper = edge === 0 || edge === 2;
  const { width, height } = bulletDimensions(kind, isHorizontalSweeper);
  const padX = Math.max(24, width / 2 + 8);
  const padY = Math.max(24, height / 2 + 8);
  const spanX = Math.max(40, arena.width - padX * 2);
  const spanY = Math.max(40, arena.height - padY * 2);

  let x = padX;
  let y = padY;
  let baseAngle = 0;
  let side: PopoverSide = "bottom";

  if (edge === 0) {
    x = padX + rPos * spanX;
    y = padY;
    baseAngle = Math.PI / 2;
    side = "bottom";
  } else if (edge === 1) {
    x = arena.width - padX;
    y = padY + rPos * spanY;
    baseAngle = Math.PI;
    side = "left";
  } else if (edge === 2) {
    x = padX + rPos * spanX;
    y = arena.height - padY;
    baseAngle = -Math.PI / 2;
    side = "top";
  } else {
    x = padX;
    y = padY + rPos * spanY;
    baseAngle = 0;
    side = "right";
  }

  if (Math.hypot(x - shipPos.x, y - shipPos.y) < 140) {
    x = arena.width - x;
    y = arena.height - y;
    baseAngle += Math.PI;
    side = oppositeSide(side);
  }

  const spread = (rAngle - 0.5) * 1.15;
  const angle = baseAngle + spread;
  const baseSpeed =
    kind === "ricochet"
      ? 148 + rSpeed * 42
      : kind === "sweeper"
        ? 102 + rSpeed * 32
        : 112 + rSpeed * 38;
  const speed = baseSpeed * speedScaleForWave(wave);

  return {
    bullet: {
      slot,
      id,
      isActive: true,
      kind,
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      width,
      height,
      side,
      observedSide: side,
      isAwaitingDomSideSync: false,
      bounces: 0,
      flipFlashMs: 0,
      grazeCooldownMs: 0,
      respawnDelayMs: 0,
    },
    rngState: rng,
  };
}

export function oppositeSide(side: PopoverSide): PopoverSide {
  if (side === "top") return "bottom";
  if (side === "bottom") return "top";
  if (side === "left") return "right";
  return "left";
}

export function createInitialGame(
  seed = 1337,
  startNodeId = START_NODE_ID,
): GameState {
  const initialRng = seed >>> 0 || 1;
  const resolvedStart = WAYPOINT_BY_ID.has(startNodeId)
    ? startNodeId
    : START_NODE_ID;
  const core = chooseCoreNode(resolvedStart, null, initialRng);
  const bullets = Array.from({ length: MAX_BULLETS }, (_, slot) =>
    createInactiveBullet(slot),
  );
  const startNode = WAYPOINT_BY_ID.get(resolvedStart);
  return {
    status: "ready",
    seed,
    rngState: core.rngState,
    nextId: MAX_BULLETS + 1,
    shipNodeId: resolvedStart,
    shipHeading: "right",
    wake: startNode
      ? [{ nodeId: startNode.id, nx: startNode.nx, ny: startNode.ny }]
      : [],
    coreNodeId: core.nodeId,
    shields: STARTING_SHIELDS,
    maxShields: STARTING_SHIELDS,
    invulnMs: 0,
    shakeMs: 0,
    score: 0,
    wave: 1,
    cores: 0,
    grazes: 0,
    flips: 0,
    empCharge: 0,
    elapsedMs: 0,
    bullets,
    sparks: [],
    empRing: null,
  };
}

export function startRun(
  seed = 1337,
  arena: ArenaSize = DEFAULT_ARENA_SIZE,
  startNodeId = START_NODE_ID,
): GameState {
  const base = createInitialGame(seed, startNodeId);
  const shipPos = nodePositionInArena(base.shipNodeId, arena);
  const activeCount = bulletCountForWave(1);
  let rng = base.rngState;
  let nextId = base.nextId;

  const bullets = base.bullets.map((existing, slot) => {
    if (slot >= activeCount) return existing;
    const spawned = spawnBulletInSlot(slot, nextId++, 1, arena, shipPos, rng);
    rng = spawned.rngState;
    return spawned.bullet;
  });

  return {
    ...base,
    status: "playing",
    rngState: rng,
    nextId,
    bullets,
  };
}

export function rectPointDistance(rect: LiveRect, px: number, py: number) {
  const clampedX = Math.max(rect.left, Math.min(px, rect.right));
  const clampedY = Math.max(rect.top, Math.min(py, rect.bottom));
  return Math.hypot(px - clampedX, py - clampedY);
}

export function moveShipToNode(
  state: GameState,
  targetNodeId: string,
  arena: ArenaSize,
): { state: GameState; events: GameEvent[] } {
  if (state.status === "paused" || state.status === "over") {
    return { state, events: [] };
  }
  const target = WAYPOINT_BY_ID.get(targetNodeId);
  if (!target) return { state, events: [] };
  if (state.shipNodeId === targetNodeId) return { state, events: [] };

  const direction = directionBetween(state.shipNodeId, targetNodeId);
  const wakePoint: WakePoint = {
    nodeId: target.id,
    nx: target.nx,
    ny: target.ny,
  };
  const nextWake = [...state.wake.slice(-3), wakePoint];
  const events: GameEvent[] = [
    {
      type: "teleport",
      from: state.shipNodeId,
      to: targetNodeId,
      direction,
    },
  ];

  let next: GameState = {
    ...state,
    shipNodeId: targetNodeId,
    shipHeading: direction ?? state.shipHeading,
    wake: nextWake,
  };

  if (next.status === "playing" && targetNodeId === next.coreNodeId) {
    const collected = collectEnergyCore(next, arena);
    next = collected.state;
    events.push(...collected.events);
  }

  return { state: next, events };
}

export function collectEnergyCore(
  state: GameState,
  arena: ArenaSize,
): { state: GameState; events: GameEvent[] } {
  const nextCores = state.cores + 1;
  const nextScore = state.score + CORE_SCORE;
  const nextWave = Math.floor(nextCores / CORES_PER_WAVE) + 1;
  const didWaveAdvance = nextWave > state.wave;
  const nextEmp = Math.min(100, state.empCharge + 34);
  const corePos = nodePositionInArena(state.coreNodeId, arena);
  const picked = chooseCoreNode(
    state.shipNodeId,
    state.coreNodeId,
    state.rngState,
  );
  let rng = picked.rngState;
  let nextId = state.nextId;

  const spark: SparkEffect = {
    id: nextId++,
    x: corePos.x,
    y: corePos.y,
    text: `+${CORE_SCORE} CORE`,
    tone: "core",
    ttlMs: 780,
    maxTtlMs: 780,
  };

  const targetCount = bulletCountForWave(nextWave);
  const shipPos = nodePositionInArena(state.shipNodeId, arena);
  const bullets = state.bullets.map((bullet, slot) => {
    if (bullet.isActive || slot >= targetCount || bullet.respawnDelayMs > 0) {
      return bullet;
    }
    const spawned = spawnBulletInSlot(
      slot,
      nextId++,
      nextWave,
      arena,
      shipPos,
      rng,
    );
    rng = spawned.rngState;
    return spawned.bullet;
  });

  const events: GameEvent[] = [
    {
      type: "core",
      nodeId: state.coreNodeId,
      nextCoreNodeId: picked.nodeId,
      score: nextScore,
      wave: nextWave,
      didWaveAdvance,
      empReady: state.empCharge < 100 && nextEmp >= 100,
    },
  ];
  if (didWaveAdvance) {
    events.push({ type: "wave", wave: nextWave });
  }

  return {
    state: {
      ...state,
      rngState: rng,
      nextId,
      score: nextScore,
      cores: nextCores,
      wave: nextWave,
      empCharge: nextEmp,
      coreNodeId: picked.nodeId,
      bullets,
      sparks: [...state.sparks.slice(-8), spark],
    },
    events,
  };
}

export function triggerEmpPulse(
  state: GameState,
  arena: ArenaSize,
): { state: GameState; events: GameEvent[] } {
  if (state.status !== "playing" || state.empCharge < 100) {
    return { state, events: [] };
  }
  const shipPos = nodePositionInArena(state.shipNodeId, arena);
  const radius = Math.max(240, Math.min(arena.width, arena.height) * 0.68);
  let cleared = 0;
  let nextId = state.nextId;
  const newSparks: SparkEffect[] = [];

  const bullets = state.bullets.map((bullet) => {
    if (!bullet.isActive) return bullet;
    const dist = Math.hypot(bullet.x - shipPos.x, bullet.y - shipPos.y);
    if (dist > radius) return bullet;
    cleared += 1;
    newSparks.push({
      id: nextId++,
      x: bullet.x,
      y: bullet.y,
      text: `+${EMP_CLEAR_SCORE}`,
      tone: "emp",
      ttlMs: 650,
      maxTtlMs: 650,
    });
    return {
      ...bullet,
      isActive: false,
      respawnDelayMs: 950 + bullet.slot * 90,
    };
  });

  const bonus = cleared * EMP_CLEAR_SCORE;
  return {
    state: {
      ...state,
      nextId,
      empCharge: 0,
      score: state.score + bonus,
      bullets,
      sparks: [...state.sparks.slice(-4), ...newSparks].slice(-10),
      empRing: {
        x: shipPos.x,
        y: shipPos.y,
        radius,
        ttlMs: 520,
        maxTtlMs: 520,
      },
    },
    events: [{ type: "emp", cleared, bonus }],
  };
}

export function stepGame(
  state: GameState,
  dtMs: number,
  arena: ArenaSize,
  shipRectOverride?: LiveRect | null,
  bulletRectsOverride?: ReadonlyMap<number, LiveRect>,
  observedSides?: ReadonlyMap<number, PopoverSide>,
): { state: GameState; events: GameEvent[] } {
  if (state.status !== "playing") return { state, events: [] };
  const dt = Math.min(Math.max(dtMs, 0), 50);
  const dtSec = dt / 1000;
  const events: GameEvent[] = [];

  let rng = state.rngState;
  let nextId = state.nextId;
  let score = state.score;
  let grazes = state.grazes;
  let flips = state.flips;
  let empCharge = state.empCharge;
  let shields = state.shields;
  let invulnMs = Math.max(0, state.invulnMs - dt);
  let shakeMs = Math.max(0, state.shakeMs - dt);
  const elapsedMs = state.elapsedMs + dt;

  const sparks = state.sparks
    .map((spark) => ({ ...spark, ttlMs: spark.ttlMs - dt }))
    .filter((spark) => spark.ttlMs > 0);

  const empRing =
    state.empRing && state.empRing.ttlMs - dt > 0
      ? { ...state.empRing, ttlMs: state.empRing.ttlMs - dt }
      : null;

  const shipRect =
    shipRectOverride ?? fallbackNodeRect(state.shipNodeId, arena);
  const shipCenterX = shipRect.left + shipRect.width / 2;
  const shipCenterY = shipRect.top + shipRect.height / 2;
  const shipArenaPos = nodePositionInArena(state.shipNodeId, arena);
  const activeCap = bulletCountForWave(state.wave);

  let hitThisFrame = false;

  const bullets = state.bullets.map((bullet, slot) => {
    if (!bullet.isActive) {
      if (slot >= activeCap) return bullet;
      const remaining = bullet.respawnDelayMs - dt;
      if (remaining > 0) {
        return { ...bullet, respawnDelayMs: remaining };
      }
      const spawned = spawnBulletInSlot(
        slot,
        nextId++,
        state.wave,
        arena,
        shipArenaPos,
        rng,
      );
      rng = spawned.rngState;
      return spawned.bullet;
    }

    let x = bullet.x + bullet.vx * dtSec;
    let y = bullet.y + bullet.vy * dtSec;
    let vx = bullet.vx;
    let vy = bullet.vy;
    let side = bullet.side;
    let observedSide = bullet.observedSide;
    let isAwaitingDomSideSync = bullet.isAwaitingDomSideSync;
    let bounces = bullet.bounces;
    let flipFlashMs = Math.max(0, bullet.flipFlashMs - dt);
    let grazeCooldownMs = Math.max(0, bullet.grazeCooldownMs - dt);

    const minX = Math.max(20, bullet.width / 2 + 6);
    const maxX = Math.max(minX + 10, arena.width - minX);
    const minY = Math.max(20, bullet.height / 2 + 6);
    const maxY = Math.max(minY + 10, arena.height - minY);

    let bouncedSide: PopoverSide | null = null;
    if (x <= minX) {
      x = minX;
      vx = Math.abs(vx);
      bouncedSide = "right";
    } else if (x >= maxX) {
      x = maxX;
      vx = -Math.abs(vx);
      bouncedSide = "left";
    }
    if (y <= minY) {
      y = minY;
      vy = Math.abs(vy);
      bouncedSide = "bottom";
    } else if (y >= maxY) {
      y = maxY;
      vy = -Math.abs(vy);
      bouncedSide = "top";
    }

    const domSide = observedSides?.get(slot);
    if (bouncedSide) {
      side = bouncedSide;
      observedSide = bouncedSide;
      isAwaitingDomSideSync = domSide !== bouncedSide;
      bounces += 1;
      flips += 1;
      flipFlashMs = 360;
      events.push({ type: "ricochet", slot, side: bouncedSide });
    } else if (isAwaitingDomSideSync) {
      if (domSide === side) {
        isAwaitingDomSideSync = false;
        observedSide = domSide;
      }
    } else if (domSide && domSide !== observedSide && domSide !== side) {
      observedSide = domSide;
      flips += 1;
      flipFlashMs = 360;
      events.push({ type: "ricochet", slot, side: domSide });
    } else if (domSide) {
      observedSide = domSide;
    }

    const bulletRect: LiveRect = bulletRectsOverride?.get(slot) ?? {
      left: x - bullet.width / 2,
      top: y - bullet.height / 2,
      right: x + bullet.width / 2,
      bottom: y + bullet.height / 2,
      width: bullet.width,
      height: bullet.height,
    };

    const dist = rectPointDistance(bulletRect, shipCenterX, shipCenterY);

    if (!hitThisFrame && invulnMs <= 0 && dist <= SHIP_HIT_RADIUS) {
      hitThisFrame = true;
      shields = Math.max(0, shields - 1);
      invulnMs = INVULN_DURATION_MS;
      shakeMs = 340;
      sparks.push({
        id: nextId++,
        x: shipArenaPos.x,
        y: shipArenaPos.y,
        text: shields > 0 ? "SHIELD HIT" : "SHIELDS DOWN",
        tone: "hit",
        ttlMs: 750,
        maxTtlMs: 750,
      });
      events.push({ type: "hit", shields });
      return {
        ...bullet,
        isActive: false,
        respawnDelayMs: 900,
      };
    }

    if (
      !hitThisFrame &&
      invulnMs <= 0 &&
      grazeCooldownMs <= 0 &&
      dist > SHIP_HIT_RADIUS &&
      dist <= SHIP_HIT_RADIUS + GRAZE_MARGIN
    ) {
      grazeCooldownMs = 650;
      grazes += 1;
      score += GRAZE_SCORE;
      empCharge = Math.min(100, empCharge + 8);
      sparks.push({
        id: nextId++,
        x: (shipArenaPos.x + x) / 2,
        y: (shipArenaPos.y + y) / 2,
        text: `+${GRAZE_SCORE} GRAZE`,
        tone: "graze",
        ttlMs: 560,
        maxTtlMs: 560,
      });
      events.push({ type: "graze", x, y });
    }

    return {
      ...bullet,
      x,
      y,
      vx,
      vy,
      side,
      observedSide,
      isAwaitingDomSideSync,
      bounces,
      flipFlashMs,
      grazeCooldownMs,
    };
  });

  if (shields <= 0) {
    events.push({
      type: "gameover",
      score,
      wave: state.wave,
      cores: state.cores,
    });
    return {
      state: {
        ...state,
        status: "over",
        rngState: rng,
        nextId,
        shields: 0,
        invulnMs: 0,
        shakeMs,
        score,
        grazes,
        flips,
        empCharge,
        elapsedMs,
        bullets: bullets.map((bullet) => ({ ...bullet, isActive: false })),
        sparks: sparks.slice(-10),
        empRing: null,
      },
      events,
    };
  }

  return {
    state: {
      ...state,
      rngState: rng,
      nextId,
      shields,
      invulnMs,
      shakeMs,
      score,
      grazes,
      flips,
      empCharge,
      elapsedMs,
      bullets,
      sparks: sparks.slice(-10),
      empRing,
    },
    events,
  };
}

export function formatSurvivalTime(elapsedMs: number): string {
  const totalSeconds = Math.max(0, Math.floor(elapsedMs / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  const tenths = Math.floor((elapsedMs % 1000) / 100);
  return minutes > 0
    ? `${minutes}:${String(seconds).padStart(2, "0")}.${tenths}`
    : `${seconds}.${tenths}s`;
}

const BEST_KEY = "popover-hell:best";

export function createBestScore() {
  let cached: number | null = null;
  const listeners = new Set<() => void>();

  function read(): number {
    if (cached !== null) return cached;
    if (typeof window === "undefined") return 0;
    try {
      const raw = Number(window.localStorage.getItem(BEST_KEY));
      cached = Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 0;
    } catch {
      cached = 0;
    }
    return cached;
  }

  function record(score: number) {
    const clean = Math.max(0, Math.floor(score));
    if (clean <= read()) return;
    cached = clean;
    try {
      window.localStorage.setItem(BEST_KEY, String(clean));
    } catch {
      // Storage may be unavailable in restricted contexts.
    }
    for (const listener of listeners) listener();
  }

  function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }

  return {
    get: read,
    getServer: () => 0,
    record,
    subscribe,
  };
}
