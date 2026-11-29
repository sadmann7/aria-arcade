import { createAgent, registerTools } from "@ui-sdk/react/agent";

interface AgentStep {
  confirm?: string;
}

let agent: ReturnType<typeof createAgent> | null = null;
let browserAgent: ReturnType<typeof createAgent> | null = null;

function askPerson(step: AgentStep) {
  return step.confirm ? window.confirm(step.confirm) : true;
}

export function hasWebMcp() {
  const context =
    (document as { modelContext?: { registerTool?: unknown } }).modelContext ??
    (navigator as { modelContext?: { registerTool?: unknown } }).modelContext;
  return typeof context?.registerTool === "function";
}

export function registerShaderAgent() {
  agent ??= createAgent({ allow: askPerson });
  Object.assign(window, { shaderAgent: agent });
  // registerTools asks after the bridge's allow, so one bridge would ask twice.
  browserAgent ??= createAgent({ allow: () => true });
  const unregister = registerTools(browserAgent, { allow: askPerson });
  return () => {
    unregister();
    Reflect.deleteProperty(window, "shaderAgent");
  };
}
