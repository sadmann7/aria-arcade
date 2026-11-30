"use client";

import {
  type AgentAction,
  createAgent,
  registerTools,
} from "@ui-sdk/react/agent";

export type FirewallAllowHandler = (
  step: AgentAction,
  context: { signal: AbortSignal },
) => boolean | Promise<boolean>;

let firewallHandler: FirewallAllowHandler = (step) => !step.confirm;

export function setFirewallHandler(handler: FirewallAllowHandler | null) {
  firewallHandler = handler ?? ((step) => !step.confirm);
}

let sharedAgent: ReturnType<typeof createAgent> | null = null;

export function getContainmentAgent() {
  sharedAgent ??= createAgent({
    allow: (step, context) => firewallHandler(step, context),
  });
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

export function registerContainmentWebMcp() {
  const agent = getContainmentAgent();
  Object.assign(window, { containmentAgent: agent });
  // registerTools checks allow after the bridge's own allow, so a separate bridge prevents double prompts.
  browserAgent ??= createAgent({ allow: () => true });
  const unregister = registerTools(browserAgent, {
    allow: (step, context) => firewallHandler(step, context),
  });
  return () => {
    unregister();
    Reflect.deleteProperty(window, "containmentAgent");
  };
}
