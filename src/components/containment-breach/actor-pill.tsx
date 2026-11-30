import { cn } from "cn";

import type { ActorMark } from "@/lib/containment-breach/engine";

const ACTOR_META: Record<ActorMark, { label: string; className: string }> = {
  agent: {
    label: "AGENT",
    className: "border-destructive/50 bg-destructive/15 text-destructive",
  },
  cancelled: {
    label: "CANCELLED",
    className: "border-amber-400/50 bg-amber-400/15 text-amber-300",
  },
  operator: {
    label: "OPERATOR",
    className: "border-primary/45 bg-primary/15 text-primary",
  },
};

export function ActorPill({ actor }: { actor: ActorMark | null | undefined }) {
  if (!actor) return null;
  const meta = ACTOR_META[actor];
  return (
    <span
      className={cn(
        "rounded-[2px] border px-1.5 py-0.5 font-mono text-[10px] leading-3 font-semibold tracking-[0.06em]",
        meta.className,
      )}
    >
      {meta.label}
    </span>
  );
}
