import type { Metadata } from "next";

import { ChiptuneDaw } from "@/experiments/chiptune-daw/chiptune-daw";

export const metadata: Metadata = {
  title: "Chiptune DAW",
  description:
    "Browser beatmaker and 8-bit synth with a Waterfall arrangement timeline, 16-step drum toggles, Web Audio VU meters, and live AI agent jamming.",
};

export default function ChiptuneDawPage() {
  return <ChiptuneDaw />;
}
