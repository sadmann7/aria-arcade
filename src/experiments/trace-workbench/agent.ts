import {
  type AgentAction,
  createAgent,
  registerTools,
} from "@ui-sdk/react/agent";

let agent: ReturnType<typeof createAgent> | null = null;
let browserAgent: ReturnType<typeof createAgent> | null = null;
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

function askPerson(step: Pick<AgentAction, "confirm">) {
  return step.confirm ? window.confirm(step.confirm) : true;
}

function allowKnownSpans(step: AgentAction) {
  return !isUnknownSpan(step, shownSpans);
}

export function hasWebMcp() {
  const context =
    (document as { modelContext?: { registerTool?: unknown } }).modelContext ??
    (navigator as { modelContext?: { registerTool?: unknown } }).modelContext;
  return typeof context?.registerTool === "function";
}

export function registerTraceAgent() {
  agent ??= createAgent({
    allow: (step) => allowKnownSpans(step) && askPerson(step),
  });
  Object.assign(window, { traceAgent: agent });
  // registerTools asks after the bridge's allow, so one bridge would ask twice.
  browserAgent ??= createAgent({ allow: allowKnownSpans });
  const unregister = registerTools(browserAgent, { allow: askPerson });
  return () => {
    unregister();
    Reflect.deleteProperty(window, "traceAgent");
  };
}
