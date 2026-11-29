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

// A WebMCP step passes through both allows, so a person answers it once.
const approvedSteps = new WeakSet<AgentAction>();

function askPerson(step: AgentAction) {
  if (!step.confirm || approvedSteps.has(step)) return true;
  const isApproved = window.confirm(step.confirm);
  if (isApproved) approvedSteps.add(step);
  return isApproved;
}

export function hasWebMcp() {
  const registry = (document as { modelContext?: { registerTool?: unknown } })
    .modelContext;
  return typeof registry?.registerTool === "function";
}

export function registerTraceAgent() {
  agent ??= createAgent({
    allow: (step) => !isUnknownSpan(step, shownSpans) && askPerson(step),
  });
  Object.assign(window, { traceAgent: agent });
  const unregister = registerTools(agent, { allow: askPerson });
  return () => {
    unregister();
    Reflect.deleteProperty(window, "traceAgent");
  };
}
