"use client";

import {
  type AgentAction,
  createAgent,
  registerTools,
} from "@ui-sdk/react/agent";

type FirewallAllowHandler = (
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

export function registerContainmentWebMcp() {
  const agent = getContainmentAgent();
  Object.assign(window, { containmentAgent: agent });
  // The bridge's own allow already put confirm steps to the firewall.
  const unregister = registerTools(agent, { allow: () => true });
  return () => {
    unregister();
    Reflect.deleteProperty(window, "containmentAgent");
  };
}
