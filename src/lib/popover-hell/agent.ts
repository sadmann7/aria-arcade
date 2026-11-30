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

export function getPopoverHellAgent() {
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

let browserAgent: ReturnType<typeof createAgent> | null = null;

export function registerPopoverHellWebMcp() {
  const agent = getPopoverHellAgent();
  Object.assign(window, { popoverHellAgent: agent });
  // registerTools asks after the bridge's allow, so one bridge would ask twice.
  browserAgent ??= createAgent({ allow: () => true });
  const unregister = registerTools(browserAgent, { allow: askPerson });
  return () => {
    unregister();
    Reflect.deleteProperty(window, "popoverHellAgent");
  };
}
