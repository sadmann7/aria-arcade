"use client";

import {
  type AgentAction,
  createAgent,
  registerTools,
} from "@ui-sdk/react/agent";

type StepListener = (step: AgentAction) => void;

const listeners = new Set<StepListener>();

function report(step: AgentAction) {
  for (const listener of listeners) listener(step);
  return true;
}

let pageAgent: ReturnType<typeof createAgent> | null = null;
let browserAgent: ReturnType<typeof createAgent> | null = null;

export function getConsoleAgent() {
  pageAgent ??= createAgent({ allow: report });
  return pageAgent;
}

export function onAgentStep(listener: StepListener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function connectConsoleAgent() {
  Object.assign(window, { agentAdvance: getConsoleAgent() });
  // registerTools asks after the bridge's allow, so one bridge would report twice.
  browserAgent ??= createAgent({ allow: () => true });
  const unregister = registerTools(browserAgent, { allow: report });
  return () => {
    unregister();
    Reflect.deleteProperty(window, "agentAdvance");
  };
}
