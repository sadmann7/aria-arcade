"use client";

import {
  type AgentAction,
  createAgent,
  registerTools,
} from "@ui-sdk/react/agent";

function askPerson(step: AgentAction) {
  return step.confirm ? window.confirm(step.confirm) : true;
}

let sharedAgent: ReturnType<typeof createAgent> | null = null;

export function getTimeLoopAgent() {
  sharedAgent ??= createAgent({ allow: askPerson });
  return sharedAgent;
}

interface WebMcpDocument {
  modelContext?: { registerTool?: unknown };
}

export function hasWebMcp() {
  return (
    typeof (document as WebMcpDocument).modelContext?.registerTool ===
    "function"
  );
}

export function registerTimeLoopAgent() {
  const agent = getTimeLoopAgent();
  Object.assign(window, { timeLoopAgent: agent });
  // registerTools asks after the bridge's allow, which already asked the person about marked steps.
  const unregister = registerTools(agent, { allow: () => true });
  return () => {
    unregister();
    Reflect.deleteProperty(window, "timeLoopAgent");
  };
}
