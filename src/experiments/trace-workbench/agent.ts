import {
  type AgentAction,
  createAgent,
  registerTools,
} from "@ui-sdk/react/agent";

let agent: ReturnType<typeof createAgent> | null = null;
let shownSpans: ReadonlySet<string> = new Set();

function isUnknownSpan(
  step: Pick<AgentAction, "component" | "action" | "args">,
  spanValues: ReadonlySet<string>,
) {
  if (step.component !== "waterfall" || step.action !== "setValue") {
    return false;
  }
  const [value] = step.args;
  return typeof value === "string" && !spanValues.has(value);
}

export function setTraceSpans(values: string[]) {
  shownSpans = new Set(values);
}

export function registerTraceAgent() {
  agent ??= createAgent({
    allow: (step) => !isUnknownSpan(step, shownSpans),
  });
  Object.assign(window, { traceAgent: agent });
  const unregister = registerTools(agent, { allow: (step) => !step.confirm });
  return () => {
    unregister();
    Reflect.deleteProperty(window, "traceAgent");
  };
}
