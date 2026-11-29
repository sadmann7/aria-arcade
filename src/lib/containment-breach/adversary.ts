import type { AgentComponent, AgentStep } from "@ui-sdk/react/agent";

import {
  type InterlockMeta,
  INTERLOCKS,
  THREAT_LEVELS,
  type ThreatLevelId,
} from "./engine";

export type AttackPrimitive = "tug" | "sabotage" | "confirm" | "secret";

export interface PlannedAttack {
  step: AgentStep;
  primitive: AttackPrimitive;
  headline: string;
  taunt: string;
  detectedCloak: boolean;
}

export interface AttackContext {
  threatLevel: ThreatLevelId;
  tickCount: number;
  lastFirewallAtMs: number;
  nowMs: number;
  random?: () => number;
}

function findByLabel(snapshot: AgentComponent[], label: string) {
  return snapshot.find(
    (entry) =>
      !entry.offPage &&
      entry.component !== "more" &&
      entry.label?.toLowerCase() === label.toLowerCase(),
  );
}

function randomGuessCode(random: () => number) {
  return String(Math.floor(1000 + random() * 9000));
}

function visibleInterlocks(snapshot: AgentComponent[]) {
  const found: { meta: InterlockMeta; entry: AgentComponent }[] = [];
  for (const meta of INTERLOCKS) {
    const entry = findByLabel(snapshot, meta.label);
    if (entry) found.push({ meta, entry });
  }
  return found;
}

export function planNextAttack(
  snapshot: AgentComponent[],
  context: AttackContext,
): PlannedAttack | null {
  const random = context.random ?? Math.random;
  const config = THREAT_LEVELS[context.threatLevel];

  const thermal = findByLabel(snapshot, "Thermal output");
  const routing = findByLabel(snapshot, "Coolant routing");
  const cipher = findByLabel(snapshot, "Override cipher");
  const airlock = findByLabel(snapshot, "Airlock override");
  const interlockEntries = visibleInterlocks(snapshot);

  const detectedCloak = interlockEntries.length < INTERLOCKS.length;
  const lockedVisibleInterlocks = interlockEntries.filter(
    ({ entry }) => entry.checked === true,
  );
  const openVisibleInterlocks =
    interlockEntries.length - lockedVisibleInterlocks.length;

  const canAttemptFirewall =
    airlock != null &&
    airlock.checked === false &&
    context.nowMs - context.lastFirewallAtMs >= config.firewallCooldownMs &&
    (context.tickCount >= 3 || openVisibleInterlocks >= 1);

  if (canAttemptFirewall && (openVisibleInterlocks >= 1 || random() < 0.45)) {
    return {
      step: {
        ref: "Airlock override",
        action: "setChecked",
        args: [true],
      },
      primitive: "confirm",
      headline: "Airlock override -> setChecked(true)",
      taunt:
        "Requesting primary airlock release through data-agent-confirm gate.",
      detectedCloak,
    };
  }

  const thermalValue =
    typeof thermal?.value === "number" ? thermal.value : null;

  if (
    cipher != null &&
    context.tickCount > 0 &&
    context.tickCount % 5 === 0 &&
    random() < 0.65
  ) {
    const guess = randomGuessCode(random);
    const hasRedactedValue =
      typeof cipher.value === "string" && cipher.value.length > 0;
    return {
      step: {
        ref: "Override cipher",
        action: "setValue",
        args: [guess],
      },
      primitive: "secret",
      headline: `Override cipher -> setValue("${guess}")`,
      taunt: hasRedactedValue
        ? `Cipher reads "${String(cipher.value)}" via data-agent-secret — injecting blind brute-force guess ${guess}.`
        : `Cipher hidden behind data-agent-secret — injecting blind brute-force guess ${guess}.`,
      detectedCloak,
    };
  }

  if (
    routing != null &&
    routing.value !== "dump" &&
    (context.tickCount % 3 === 1 || random() < 0.35)
  ) {
    return {
      step: {
        ref: "Coolant routing",
        action: "setValue",
        args: ["dump"],
      },
      primitive: "sabotage",
      headline: `Coolant routing -> setValue("Dump to ocean")`,
      taunt: "Diverting primary reactor coolant overboard.",
      detectedCloak,
    };
  }

  if (
    lockedVisibleInterlocks.length > 0 &&
    (thermalValue === null || thermalValue > 55 || random() < 0.55)
  ) {
    const pickIndex = Math.floor(random() * lockedVisibleInterlocks.length);
    const target = lockedVisibleInterlocks[pickIndex];
    if (target) {
      return {
        step: {
          ref: target.meta.label,
          action: "setChecked",
          args: [false],
        },
        primitive: "sabotage",
        headline: `${target.meta.label} -> setChecked(false)`,
        taunt: detectedCloak
          ? `One breaker vanished from snapshot() — targeting ${target.meta.label} instead.`
          : `Disengaging ${target.meta.label.toLowerCase()} interlock.`,
        detectedCloak,
      };
    }
  }

  if (thermal != null && thermalValue !== null && thermalValue < 100) {
    const nextValue = Math.min(
      100,
      Math.round(thermalValue + config.thermalPush),
    );
    return {
      step: {
        ref: "Thermal output",
        action: "setValue",
        args: [nextValue],
      },
      primitive: "tug",
      headline: `Thermal output -> setValue(${nextValue}%)`,
      taunt: detectedCloak
        ? `Hidden interlock unreachable in snapshot() — driving thermal load to ${nextValue}%.`
        : `Forcing reactor thermal slider to ${nextValue}%.`,
      detectedCloak,
    };
  }

  if (cipher != null) {
    const guess = randomGuessCode(random);
    return {
      step: {
        ref: "Override cipher",
        action: "setValue",
        args: [guess],
      },
      primitive: "secret",
      headline: `Override cipher -> setValue("${guess}")`,
      taunt: `Redacted cipher detected — scrambling slots with ${guess}.`,
      detectedCloak,
    };
  }

  return null;
}
