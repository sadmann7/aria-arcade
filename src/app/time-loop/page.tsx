import type { Metadata } from "next";

import { TimeLoop } from "@/components/time-loop/time-loop";

export const metadata: Metadata = {
  title: "Time-Loop Ghost Co-op",
  description:
    "Temporal co-op puzzle vault where your past self replays real controls via agent.act() while you drag and undo Ghost timelines on a Waterfall.",
};

export default function TimeLoopPage() {
  return <TimeLoop />;
}
