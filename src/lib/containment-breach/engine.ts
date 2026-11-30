export type ThreatLevelId = "calibrated" | "hostile" | "apex";

export type CoolantRoutingId = "core" | "aux" | "bypass" | "dump";

export type InterlockId = "coolant" | "blastDoors" | "magSeal";

type GamePhase = "briefing" | "active" | "contained" | "breached";

export type ActorMark = "operator" | "agent" | "cancelled";

interface ThreatLevelConfig {
  id: ThreatLevelId;
  label: string;
  durationMs: number;
  attackIntervalMs: number;
  thermalPush: number;
  firewallFuseMs: number;
  firewallCooldownMs: number;
}

interface InterlockState {
  coolant: boolean;
  blastDoors: boolean;
  magSeal: boolean;
}

interface BreachStats {
  blockedByFirewall: number;
  cancelledByJammer: number;
  evadedByCloak: number;
  agentMoves: number;
  operatorMoves: number;
  scramPurges: number;
}

export interface ReactorState {
  phase: GamePhase;
  threatLevel: ThreatLevelId;
  integrity: number;
  timeRemainingMs: number;
  elapsedMs: number;
  thermalOutput: number;
  coolantRouting: CoolantRoutingId;
  interlocks: InterlockState;
  airlockOpen: boolean;
  cloakedInterlock: InterlockId | null;
  cloakEnergy: number;
  isJammerActive: boolean;
  jammerCharge: number;
  targetScramCode: string;
  cipherInput: string;
  aiStunRemainingMs: number;
  stats: BreachStats;
  lastThermalActor: ActorMark | null;
  lastRoutingActor: ActorMark | null;
  lastCipherActor: ActorMark | null;
  lastAirlockActor: ActorMark | null;
  lastInterlockActor: Partial<Record<InterlockId, ActorMark>>;
}

export interface InterlockMeta {
  id: InterlockId;
  label: string;
  shortcut: string;
  drainPerSecond: number;
}

interface CoolantRoutingMeta {
  value: CoolantRoutingId;
  label: string;
  thermalDeltaPerSecond: number;
  summary: string;
}

interface ReactorRates {
  thermalPerSecond: number;
  integrityPerSecond: number;
}

export const THREAT_LEVELS: Record<ThreatLevelId, ThreatLevelConfig> = {
  calibrated: {
    id: "calibrated",
    label: "Calibrated",
    durationMs: 60_000,
    attackIntervalMs: 2400,
    thermalPush: 14,
    firewallFuseMs: 5500,
    firewallCooldownMs: 13_000,
  },
  hostile: {
    id: "hostile",
    label: "Hostile",
    durationMs: 75_000,
    attackIntervalMs: 1750,
    thermalPush: 18,
    firewallFuseMs: 4500,
    firewallCooldownMs: 10_000,
  },
  apex: {
    id: "apex",
    label: "Apex",
    durationMs: 90_000,
    attackIntervalMs: 1300,
    thermalPush: 22,
    firewallFuseMs: 3600,
    firewallCooldownMs: 8000,
  },
};

export const INTERLOCKS: InterlockMeta[] = [
  {
    id: "coolant",
    label: "Coolant loop",
    shortcut: "1",
    drainPerSecond: 1.4,
  },
  {
    id: "blastDoors",
    label: "Blast doors",
    shortcut: "2",
    drainPerSecond: 1.8,
  },
  {
    id: "magSeal",
    label: "Magnetic seal",
    shortcut: "3",
    drainPerSecond: 2.1,
  },
];

export const COOLANT_ROUTINGS: CoolantRoutingMeta[] = [
  {
    value: "core",
    label: "Core loop",
    thermalDeltaPerSecond: -3.2,
    summary: "Nominal cooling",
  },
  {
    value: "aux",
    label: "Auxiliary loop",
    thermalDeltaPerSecond: -1.1,
    summary: "Reduced flow",
  },
  {
    value: "bypass",
    label: "Bypass vent",
    thermalDeltaPerSecond: 2.4,
    summary: "No cooling",
  },
  {
    value: "dump",
    label: "Dump to ocean",
    thermalDeltaPerSecond: 5.5,
    summary: "Core runaway",
  },
];

export const THERMAL_SAFE_MAX = 65;
export const THERMAL_CRITICAL_MIN = 78;
const CLOAK_DRAIN_PER_SECOND = 16;
const CLOAK_RECHARGE_PER_SECOND = 14;
const JAMMER_DRAIN_PER_SECOND = 24;
const JAMMER_RECHARGE_PER_SECOND = 11;
const AIRLOCK_DRAIN_PER_SECOND = 8.5;
const SCRAM_COOLING_DROP = 32;
const SCRAM_INTEGRITY_RESTORE = 14;
const SCRAM_STUN_MS = 3500;
export const FIREWALL_DENY_STUN_MS = 2400;
export const FIREWALL_BREACH_PENALTY = 18;

const ROUTING_BY_ID = Object.fromEntries(
  COOLANT_ROUTINGS.map((routing) => [routing.value, routing]),
) as Record<CoolantRoutingId, CoolantRoutingMeta>;

export function isCoolantRoutingId(value: string): value is CoolantRoutingId {
  return Object.hasOwn(ROUTING_BY_ID, value);
}

export function getCoolantRoutingLabel(id: CoolantRoutingId) {
  return ROUTING_BY_ID[id].label;
}

export function isThreatLevelId(value: string): value is ThreatLevelId {
  return Object.hasOwn(THREAT_LEVELS, value);
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export function generateScramCode(previous?: string) {
  for (let attempt = 0; attempt < 8; attempt++) {
    const code = String(Math.floor(1000 + Math.random() * 9000));
    if (code !== previous) return code;
  }
  return previous === "4829" ? "7315" : "4829";
}

export function createInitialState(
  threatLevel: ThreatLevelId = "hostile",
  scramCode = "4829",
): ReactorState {
  const config = THREAT_LEVELS[threatLevel];
  return {
    phase: "briefing",
    threatLevel,
    integrity: 100,
    timeRemainingMs: config.durationMs,
    elapsedMs: 0,
    thermalOutput: 36,
    coolantRouting: "core",
    interlocks: {
      coolant: true,
      blastDoors: true,
      magSeal: true,
    },
    airlockOpen: false,
    cloakedInterlock: null,
    cloakEnergy: 100,
    isJammerActive: false,
    jammerCharge: 100,
    targetScramCode: scramCode,
    cipherInput: "",
    aiStunRemainingMs: 0,
    stats: {
      blockedByFirewall: 0,
      cancelledByJammer: 0,
      evadedByCloak: 0,
      agentMoves: 0,
      operatorMoves: 0,
      scramPurges: 0,
    },
    lastThermalActor: null,
    lastRoutingActor: null,
    lastCipherActor: null,
    lastAirlockActor: null,
    lastInterlockActor: {},
  };
}

export function computeReactorRates(state: ReactorState): ReactorRates {
  const routing = ROUTING_BY_ID[state.coolantRouting];
  let openInterlocks = 0;
  let interlockDrain = 0;

  for (const interlock of INTERLOCKS) {
    if (!state.interlocks[interlock.id]) {
      openInterlocks++;
      interlockDrain += interlock.drainPerSecond;
    }
  }

  const thermalPerSecond =
    routing.thermalDeltaPerSecond + (state.interlocks.coolant ? 0 : 2.8);

  const thermalOverload =
    state.thermalOutput > THERMAL_CRITICAL_MIN
      ? ((state.thermalOutput - THERMAL_CRITICAL_MIN) / 22) * 5.2 + 1.4
      : state.thermalOutput > THERMAL_SAFE_MAX
        ? ((state.thermalOutput - THERMAL_SAFE_MAX) / 13) * 1.1
        : 0;

  const airlockDrain = state.airlockOpen ? AIRLOCK_DRAIN_PER_SECOND : 0;

  const recovery =
    openInterlocks === 0 &&
    !state.airlockOpen &&
    state.thermalOutput <= THERMAL_SAFE_MAX &&
    state.coolantRouting === "core"
      ? 0.9
      : 0;

  const integrityPerSecond =
    recovery - (interlockDrain + thermalOverload + airlockDrain);

  return { thermalPerSecond, integrityPerSecond };
}

export function tickSimulation(
  state: ReactorState,
  deltaMs: number,
): ReactorState {
  if (state.phase !== "active" || deltaMs <= 0) return state;

  const dt = deltaMs / 1000;
  const rates = computeReactorRates(state);

  let cloakEnergy = state.cloakEnergy;
  let cloakedInterlock = state.cloakedInterlock;
  if (cloakedInterlock !== null) {
    cloakEnergy = clamp(cloakEnergy - CLOAK_DRAIN_PER_SECOND * dt, 0, 100);
    if (cloakEnergy <= 0) {
      cloakedInterlock = null;
    }
  } else {
    cloakEnergy = clamp(cloakEnergy + CLOAK_RECHARGE_PER_SECOND * dt, 0, 100);
  }

  let jammerCharge = state.jammerCharge;
  let isJammerActive = state.isJammerActive;
  if (isJammerActive) {
    jammerCharge = clamp(jammerCharge - JAMMER_DRAIN_PER_SECOND * dt, 0, 100);
    if (jammerCharge <= 0) {
      isJammerActive = false;
    }
  } else {
    jammerCharge = clamp(
      jammerCharge + JAMMER_RECHARGE_PER_SECOND * dt,
      0,
      100,
    );
  }

  const thermalOutput = clamp(
    state.thermalOutput + rates.thermalPerSecond * dt,
    0,
    100,
  );
  const integrity = clamp(
    state.integrity + rates.integrityPerSecond * dt,
    0,
    100,
  );
  const timeRemainingMs = Math.max(0, state.timeRemainingMs - deltaMs);
  const elapsedMs = state.elapsedMs + deltaMs;
  const aiStunRemainingMs = Math.max(0, state.aiStunRemainingMs - deltaMs);

  let phase: GamePhase = state.phase;
  if (integrity <= 0) {
    phase = "breached";
  } else if (timeRemainingMs <= 0) {
    phase = "contained";
  }

  return {
    ...state,
    phase,
    integrity,
    timeRemainingMs,
    elapsedMs,
    thermalOutput,
    cloakedInterlock,
    cloakEnergy,
    isJammerActive,
    jammerCharge,
    aiStunRemainingMs,
  };
}

export function executeScram(
  state: ReactorState,
  nextCode: string,
): { state: ReactorState; isValid: boolean } {
  if (
    state.phase === "contained" ||
    state.phase === "breached" ||
    state.cipherInput !== state.targetScramCode
  ) {
    return { state, isValid: false };
  }

  return {
    isValid: true,
    state: {
      ...state,
      thermalOutput: clamp(state.thermalOutput - SCRAM_COOLING_DROP, 0, 100),
      integrity: clamp(state.integrity + SCRAM_INTEGRITY_RESTORE, 0, 100),
      airlockOpen: false,
      coolantRouting: "core",
      aiStunRemainingMs: Math.max(state.aiStunRemainingMs, SCRAM_STUN_MS),
      cipherInput: "",
      targetScramCode: nextCode,
      lastThermalActor: "operator",
      lastRoutingActor: "operator",
      lastCipherActor: "operator",
      lastAirlockActor: "operator",
      stats: {
        ...state.stats,
        scramPurges: state.stats.scramPurges + 1,
        operatorMoves: state.stats.operatorMoves + 1,
      },
    },
  };
}

export type ReactorControl =
  | "thermal"
  | "routing"
  | "cipher"
  | "airlock"
  | InterlockId;

export function recordMove(
  state: ReactorState,
  control: ReactorControl,
  actor: ActorMark,
): ReactorState {
  const next = { ...state };
  if (control === "thermal") next.lastThermalActor = actor;
  else if (control === "routing") next.lastRoutingActor = actor;
  else if (control === "cipher") next.lastCipherActor = actor;
  else if (control === "airlock") next.lastAirlockActor = actor;
  else {
    next.lastInterlockActor = { ...state.lastInterlockActor, [control]: actor };
  }
  next.stats = {
    ...state.stats,
    agentMoves: state.stats.agentMoves + (actor === "agent" ? 1 : 0),
    operatorMoves: state.stats.operatorMoves + (actor === "operator" ? 1 : 0),
    cancelledByJammer:
      state.stats.cancelledByJammer + (actor === "cancelled" ? 1 : 0),
  };
  return next;
}

export function computeContainmentScore(state: ReactorState) {
  const integrityBonus = Math.round(state.integrity * 10);
  const defenseBonus =
    state.stats.blockedByFirewall * 220 +
    state.stats.cancelledByJammer * 140 +
    state.stats.evadedByCloak * 110 +
    state.stats.scramPurges * 300;
  const survivalBonus = Math.round(state.elapsedMs / 100);
  const total = integrityBonus + defenseBonus + survivalBonus;

  let grade: "S" | "A" | "B" | "C" = "C";
  if (state.phase === "contained") {
    if (state.integrity >= 85 && total >= 1600) grade = "S";
    else if (state.integrity >= 65) grade = "A";
    else if (state.integrity >= 40) grade = "B";
  }

  return { total, grade };
}

export function formatCountdown(ms: number) {
  const totalSeconds = Math.ceil(Math.max(0, ms) / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}
