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

export function getSlider3DAgent() {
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

export function registerSlider3DWebMcp() {
  const agent = getSlider3DAgent();
  Object.assign(window, { slider3dAgent: agent });
  // registerTools checks allow after the bridge's own allow, so a separate bridge prevents double prompts.
  browserAgent ??= createAgent({ allow: () => true });
  const unregister = registerTools(browserAgent, { allow: askPerson });
  return () => {
    unregister();
    Reflect.deleteProperty(window, "slider3dAgent");
  };
}
