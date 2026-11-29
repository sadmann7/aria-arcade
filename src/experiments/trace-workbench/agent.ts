import { createAgent, registerTools } from "@ui-sdk/react/agent";

let agent: ReturnType<typeof createAgent> | null = null;

export function registerTraceAgent() {
  agent ??= createAgent();
  Object.assign(window, { traceAgent: agent });
  const unregister = registerTools(agent, { allow: (step) => !step.confirm });
  return () => {
    unregister();
    Reflect.deleteProperty(window, "traceAgent");
  };
}
