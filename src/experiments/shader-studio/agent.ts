import { createAgent, registerTools } from "@ui-sdk/react/agent";

let agent: ReturnType<typeof createAgent> | null = null;

export function registerShaderAgent() {
  agent ??= createAgent();
  Object.assign(window, { shaderAgent: agent });
  const unregister = registerTools(agent, { allow: () => true });
  return () => {
    unregister();
    Reflect.deleteProperty(window, "shaderAgent");
  };
}
