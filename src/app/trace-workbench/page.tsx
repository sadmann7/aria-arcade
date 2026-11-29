import type { Metadata } from "next";

import { TraceWorkbench } from "@/experiments/trace-workbench/trace-workbench";

export const metadata: Metadata = {
  title: "Trace Workbench",
  description:
    "HAR and OpenTelemetry span inspector with a nested Waterfall, Token Input query chips, payload Tree explorer, and follow-to-end log tailing.",
};

export default function TraceWorkbenchPage() {
  return <TraceWorkbench />;
}
