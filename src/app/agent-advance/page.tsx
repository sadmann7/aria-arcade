import type { Metadata } from "next";

import { AgentAdvance } from "@/components/agent-advance/agent-advance";

export const metadata: Metadata = {
  title: "Agent Advance",
  description:
    "A Game Boy Advance an agent plays through UI SDK. It reads the screen as text and presses buttons, one frame-stepped move at a time.",
};

export default function AgentAdvancePage() {
  return <AgentAdvance />;
}
