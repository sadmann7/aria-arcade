"use client";

import type { AgentComponent, createAgent } from "@ui-sdk/react/agent";
import type { createAlertDialogController } from "@ui-sdk/react/alert-dialog";

import * as React from "react";

import { planNextAttack } from "@/lib/containment-breach/adversary";
import {
  type ReactorState,
  THREAT_LEVELS,
} from "@/lib/containment-breach/engine";

type PlannedAttack = NonNullable<ReturnType<typeof planNextAttack>>;

interface UseAdversaryLoopOptions {
  agent: ReturnType<typeof createAgent>;
  firewallController: ReturnType<typeof createAlertDialogController>;
  firewallAnswerRef: React.RefObject<boolean | null>;
  stateRef: React.RefObject<ReactorState>;
  roundId: number;
  isActive: boolean;
  onSnapshot: (snapshot: AgentComponent[]) => void;
  onPlan: (plan: PlannedAttack) => void;
  onFirewallDenied: () => void;
  onAirlockBreached: () => void;
}

export function useAdversaryLoop({
  agent,
  firewallController,
  firewallAnswerRef,
  stateRef,
  roundId,
  isActive,
  onSnapshot,
  onPlan,
  onFirewallDenied,
  onAirlockBreached,
}: UseAdversaryLoopOptions) {
  const attackTickRef = React.useRef(0);
  const lastFirewallAtRef = React.useRef(0);
  const isAttackingRef = React.useRef(false);
  const roundAbortRef = React.useRef<AbortController | null>(null);

  const readSnapshot = React.useEffectEvent(onSnapshot);
  const readPlan = React.useEffectEvent(onPlan);
  const denyFirewall = React.useEffectEvent(onFirewallDenied);
  const breachAirlock = React.useEffectEvent(onAirlockBreached);

  React.useEffect(() => {
    if (!isActive || roundId === 0) return;

    let cancelled = false;
    let timerId = 0;
    const abortController = new AbortController();
    roundAbortRef.current = abortController;

    const scheduleNext = (delayMs: number) => {
      if (cancelled) return;
      timerId = window.setTimeout(() => {
        void runTurn();
      }, delayMs);
    };

    const runTurn = async () => {
      if (cancelled) return;
      const current = stateRef.current;
      if (current.phase !== "active") return;

      if (
        current.aiStunRemainingMs > 0 ||
        firewallController.isOpen() ||
        isAttackingRef.current
      ) {
        scheduleNext(350);
        return;
      }

      isAttackingRef.current = true;
      try {
        const snapshot = agent.snapshot();
        readSnapshot(snapshot);
        const nowMs = Date.now();
        const plan = planNextAttack(snapshot, {
          threatLevel: current.threatLevel,
          tickCount: attackTickRef.current++,
          lastFirewallAtMs: lastFirewallAtRef.current,
          nowMs,
        });

        if (!plan) return;

        readPlan(plan);
        if (plan.primitive === "confirm") {
          lastFirewallAtRef.current = nowMs;
        }

        firewallAnswerRef.current = null;
        const result = await agent.act(
          { steps: [plan.step] },
          { signal: abortController.signal },
        );

        if (cancelled || abortController.signal.aborted) return;
        if (plan.primitive !== "confirm") return;

        if (firewallAnswerRef.current === false) {
          denyFirewall();
        } else if (
          result.ok &&
          result.steps[0]?.changes?.some(
            (change) => change.key === "checked" && change.value === true,
          )
        ) {
          breachAirlock();
        }
      } finally {
        isAttackingRef.current = false;
        if (!cancelled && stateRef.current.phase === "active") {
          scheduleNext(
            THREAT_LEVELS[stateRef.current.threatLevel].attackIntervalMs,
          );
        }
      }
    };

    scheduleNext(900);

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
      abortController.abort();
      if (roundAbortRef.current === abortController) {
        roundAbortRef.current = null;
      }
    };
  }, [
    agent,
    firewallAnswerRef,
    firewallController,
    isActive,
    roundId,
    stateRef,
  ]);

  function resetAdversary(lastFirewallAtMs: number) {
    roundAbortRef.current?.abort();
    attackTickRef.current = 0;
    lastFirewallAtRef.current = lastFirewallAtMs;
    isAttackingRef.current = false;
  }

  return { resetAdversary };
}
