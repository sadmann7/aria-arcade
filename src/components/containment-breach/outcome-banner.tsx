import { Button } from "@ui-sdk/react/button";
import { cn } from "cn";

import type { ReactorState } from "@/lib/containment-breach/engine";

interface OutcomeBannerProps {
  phase: "contained" | "breached";
  stats: ReactorState["stats"];
  score: { total: number; grade: string };
  onRunAgain: () => void;
}

export function OutcomeBanner({
  phase,
  stats,
  score,
  onRunAgain,
}: OutcomeBannerProps) {
  return (
    <div
      data-agent-hidden=""
      role="status"
      className={cn(
        "flex flex-wrap items-center justify-between gap-3 rounded-card border px-4 py-3",
        phase === "contained"
          ? "border-emerald-400/50 bg-emerald-400/10"
          : "border-destructive/55 bg-destructive/12",
      )}
    >
      <div className="min-w-0">
        <p
          className={cn(
            "font-display text-lg leading-6 tracking-[-0.02em]",
            phase === "contained" ? "text-emerald-200" : "text-red-200",
          )}
        >
          {phase === "contained"
            ? `Containment secured · Grade ${score.grade}`
            : "Containment breached · HELIO-9 escaped"}
        </p>
        <p className="mt-0.5 font-mono text-xs text-secondary-foreground">
          Score {score.total} · Firewall blocks {stats.blockedByFirewall} ·
          Jammer cancels {stats.cancelledByJammer} · Cloak evasions{" "}
          {stats.evadedByCloak} · SCRAMs {stats.scramPurges}
        </p>
      </div>
      <Button
        onClick={onRunAgain}
        className="inline-flex h-9 cursor-pointer items-center justify-center rounded-control bg-primary px-3.5 font-ui text-xs font-semibold text-primary-foreground transition-transform duration-150 hover:bg-primary/90 active:scale-[0.97]"
      >
        Run another wave
      </Button>
    </div>
  );
}
