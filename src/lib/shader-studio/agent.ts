import type { TreeItemData } from "@ui-sdk/react/tree";

import {
  type AgentAction,
  createAgent,
  registerTools,
} from "@ui-sdk/react/agent";

import { PASS_TREE } from "./pipeline";

let agent: ReturnType<typeof createAgent> | null = null;
let browserAgent: ReturnType<typeof createAgent> | null = null;

function leafLabels(items: TreeItemData[]): string[] {
  return items.flatMap((item) =>
    item.children ? leafLabels(item.children) : [item.label ?? item.value],
  );
}

const PASS_LABELS = leafLabels(PASS_TREE);

// TODO: https://github.com/vercel-labs/ui/issues/1688
// Remove this check once UI SDK refuses the extra argument itself.
function checkPassList(step: AgentAction) {
  if (step.component !== "tree" || step.action !== "setChecked") return true;
  if (step.args.length === 1 && Array.isArray(step.args[0])) return true;
  throw new Error(
    `setChecked on ${step.label ?? step.ref} takes one argument, the list of passes that should be on, such as setChecked(["Bloom Glow", "CRT Scanlines"]), not ${step.args.length} arguments. Passes: ${PASS_LABELS.join(", ")}.`,
  );
}

function askPerson(step: Pick<AgentAction, "confirm">) {
  return step.confirm ? window.confirm(step.confirm) : true;
}

export function hasWebMcp() {
  const context = (document as { modelContext?: { registerTool?: unknown } })
    .modelContext;
  return typeof context?.registerTool === "function";
}

export function registerShaderAgent() {
  agent ??= createAgent({
    allow: (step) => checkPassList(step) && askPerson(step),
  });
  Object.assign(window, { shaderAgent: agent });
  // registerTools asks after the bridge's allow, so one bridge would ask twice.
  browserAgent ??= createAgent({ allow: checkPassList });
  const unregister = registerTools(browserAgent, { allow: askPerson });
  return () => {
    unregister();
    Reflect.deleteProperty(window, "shaderAgent");
  };
}
