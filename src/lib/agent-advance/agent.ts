import {
  type AgentAction,
  createAgent,
  registerTools,
} from "@ui-sdk/react/agent";

type StepListener = (step: AgentAction) => void;

const listeners = new Set<StepListener>();
let consoleStep: AgentAction | null = null;

function notify(step: AgentAction) {
  for (const listener of listeners) listener(step);
}

function report(step: AgentAction) {
  // The console checks a step's arguments after allow, so its steps wait for reportConsoleStep.
  if (step.component === "game-console") consoleStep = step;
  else notify(step);
  return true;
}

export function reportConsoleStep() {
  if (consoleStep) notify(consoleStep);
  consoleStep = null;
}

let pageAgent: ReturnType<typeof createAgent> | null = null;
let browserAgent: ReturnType<typeof createAgent> | null = null;

export function getConsoleAgent() {
  pageAgent ??= createAgent({ allow: report });
  return pageAgent;
}

export function onAgentStep(listener: StepListener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function connectConsoleAgent() {
  Object.assign(window, { agentAdvance: getConsoleAgent() });
  // registerTools also calls the bridge's own allow, so a reporting bridge would log each step twice.
  browserAgent ??= createAgent({ allow: () => true });
  const unregister = registerTools(browserAgent, { allow: report });
  return () => {
    unregister();
    Reflect.deleteProperty(window, "agentAdvance");
  };
}
