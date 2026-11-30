import type { Metadata } from "next";

import { ContainmentBreach } from "@/components/containment-breach/containment-breach";

export const metadata: Metadata = {
  title: "Containment Breach",
  description:
    "Fight an adversarial createAgent AI over live reactor controls using data-agent-hidden, data-agent-secret, data-agent-confirm and details.cancel().",
};

export default function ContainmentBreachPage() {
  return <ContainmentBreach />;
}
