import { createAgent, registerTools } from "@ui-sdk/react/agent";

let agent: ReturnType<typeof createAgent> | null = null;

export function registerMotionAgent() {
  agent ??= createAgent();
  Object.assign(window, { motionAgent: agent });
  const unregister = registerTools(agent, { allow: (step) => !step.confirm });
  return () => {
    unregister();
    Reflect.deleteProperty(window, "motionAgent");
  };
}
