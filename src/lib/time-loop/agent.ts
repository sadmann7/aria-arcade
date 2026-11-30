"use client";

import {
  type AgentAction,
  createAgent,
  registerTools,
} from "@ui-sdk/react/agent";

function askPerson(step: Pick<AgentAction, "confirm">) {
  return step.confirm ? window.confirm(step.confirm) : true;
}

let sharedAgent: ReturnType<typeof createAgent> | null = null;
let ghostReplayAgent: ReturnType<typeof createAgent> | null = null;
let browserAgent: ReturnType<typeof createAgent> | null = null;

export function getTimeLoopAgent() {
  sharedAgent ??= createAgent({ allow: askPerson });
  return sharedAgent;
}

export function getGhostAgent() {
  ghostReplayAgent ??= createAgent({ allow: () => true });
  return ghostReplayAgent;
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
  // registerTools asks after the bridge's allow, so one bridge would ask twice.
  browserAgent ??= createAgent({ allow: () => true });
  const unregister = registerTools(browserAgent, { allow: askPerson });
  return () => {
    unregister();
    Reflect.deleteProperty(window, "timeLoopAgent");
  };
}
