import * as React from "react";

import type { Gate, GateKind } from "@/lib/circuit/circuit";

import { cn } from "@/lib/cn";

const kinds: Record<GateKind, string> = {
  switch: "cursor-pointer data-on:border-signal data-on:text-foreground",
  nand: "rounded-[10px_28px_28px_10px] data-on:border-signal-dim",
  lamp: "rounded-[28px] data-on:border-signal data-on:text-foreground data-on:shadow-[0_0_24px_var(--color-signal-glow)]",
  input: "rounded-[28px_10px_10px_28px] data-on:border-signal",
  output: "rounded-[10px_28px_28px_10px] data-on:border-signal",
  chip: "rounded-[12px] bg-muted",
};

export function gateVariants(kind: GateKind) {
  return cn(
    "group flex cursor-grab flex-col items-center justify-center gap-1 rounded-[10px] border border-border bg-card font-mono text-[11px] text-muted-foreground transition-[border-color,box-shadow] duration-80 ease-linear select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring data-dragging:z-1 data-dragging:cursor-grabbing data-dragging:shadow-[0_8px_24px_var(--color-shadow)]",
    kinds[kind],
  );
}

interface GateFaceProps {
  gate: Gate;
}

export function GateFace({ gate }: GateFaceProps) {
  if (gate.kind === "switch") {
    return (
      <>
        <span className="pointer-events-none">{gate.label}</span>
        <span className="pointer-events-none relative h-3.5 w-7 rounded-full bg-muted after:absolute after:top-0.5 after:left-0.5 after:size-2.5 after:rounded-full after:bg-muted-foreground after:transition-[translate] after:duration-120 after:ease-out group-data-on:after:translate-x-3.5 group-data-on:after:bg-signal" />
      </>
    );
  }
  if (gate.kind === "lamp") {
    return (
      <>
        <span className="pointer-events-none size-4 rounded-full bg-muted group-data-on:bg-signal group-data-on:shadow-[0_0_12px_var(--color-signal)]" />
        <span className="pointer-events-none">{gate.label}</span>
      </>
    );
  }
  return <span className="pointer-events-none">NAND</span>;
}
