import {
  type AgentAction,
  createAgent,
  registerTools,
} from "@ui-sdk/react/agent";

let agent: ReturnType<typeof createAgent> | null = null;
let browserAgent: ReturnType<typeof createAgent> | null = null;

function askPerson(step: Pick<AgentAction, "confirm">) {
  return step.confirm ? window.confirm(step.confirm) : true;
}

export function hasWebMcp() {
  const context = (document as { modelContext?: { registerTool?: unknown } })
    .modelContext;
  return typeof context?.registerTool === "function";
}

export function registerTraceAgent() {
  agent ??= createAgent({ allow: askPerson });
  Object.assign(window, { traceAgent: agent });
  // registerTools asks after the bridge's allow, so one bridge would ask twice.
  browserAgent ??= createAgent({ allow: () => true });
  const unregister = registerTools(browserAgent, { allow: askPerson });
  return () => {
    unregister();
    Reflect.deleteProperty(window, "traceAgent");
  };
}
