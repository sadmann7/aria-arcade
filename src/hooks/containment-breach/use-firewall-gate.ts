"use client";

import type { AgentAction } from "@ui-sdk/react/agent";
import type { createAlertDialogController } from "@ui-sdk/react/alert-dialog";

import * as React from "react";

import { setFirewallHandler } from "@/lib/containment-breach/agent";

const FIREWALL_TICK_MS = 80;

export interface FirewallPrompt {
  step: AgentAction;
  fuseTotalMs: number;
  fuseRemainingMs: number;
}

interface UseFirewallGateOptions {
  controller: ReturnType<typeof createAlertDialogController>;
  getFuseMs: () => number;
  onIntercept: (step: AgentAction) => void;
}

export function useFirewallGate({
  controller,
  getFuseMs,
  onIntercept,
}: UseFirewallGateOptions) {
  const [prompt, setPrompt] = React.useState<FirewallPrompt | null>(null);
  const answerRef = React.useRef<boolean | null>(null);
  const readFuseMs = React.useEffectEvent(getFuseMs);
  const onOpen = React.useEffectEvent(onIntercept);

  React.useEffect(() => {
    setFirewallHandler(async (step, { signal }) => {
      if (!step.confirm) return true;
      if (signal.aborted) return false;
      const fuseTotalMs = readFuseMs();
      const startedAt = Date.now();
      onOpen(step);
      setPrompt({ step, fuseTotalMs, fuseRemainingMs: fuseTotalMs });

      const intervalId = window.setInterval(() => {
        const remaining = Math.max(0, fuseTotalMs - (Date.now() - startedAt));
        setPrompt((prev) =>
          prev ? { ...prev, fuseRemainingMs: remaining } : null,
        );
      }, FIREWALL_TICK_MS);

      const timerId = window.setTimeout(() => {
        controller.close({ returnValue: "confirm" });
      }, fuseTotalMs);

      try {
        const result = await controller.open({ signal });
        const isAllowed = result.returnValue === "confirm";
        answerRef.current = isAllowed;
        return isAllowed;
      } finally {
        window.clearTimeout(timerId);
        window.clearInterval(intervalId);
        setPrompt(null);
      }
    });

    return () => {
      controller.close();
      setFirewallHandler(null);
    };
  }, [controller]);

  return { prompt, answerRef };
}
