import * as React from "react";

import {
  type Chip,
  facePorts,
  type Gate,
  type GateKind,
  pinLabel,
  portOffset,
} from "@/lib/computer/circuit/circuit";
import { cn } from "@/lib/computer/cn";

const kinds: Record<GateKind, string> = {
  switch: "cursor-pointer data-on:border-signal data-on:text-foreground",
  nand: "rounded-[10px_28px_28px_10px] data-on:border-signal-dim",
  lamp: "rounded-[28px] data-on:border-signal data-on:text-foreground data-on:shadow-[0_0_24px_var(--color-signal-glow)]",
  input:
    "rounded-[28px_10px_10px_28px] border-dashed data-on:border-signal data-on:text-foreground",
  output:
    "rounded-[10px_28px_28px_10px] border-dashed data-on:border-signal data-on:text-foreground",
  chip: "cursor-pointer justify-start rounded-[12px] border-foreground/25 bg-muted pt-2 text-foreground hover:border-foreground/50",
};

export function gateVariants(kind: GateKind) {
  return cn(
    "group flex cursor-grab flex-col items-center justify-center gap-1 rounded-[10px] border border-border bg-card font-mono text-[11px] text-muted-foreground transition-[border-color,box-shadow] duration-80 ease-linear select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring data-dragging:z-1 data-dragging:cursor-grabbing data-dragging:shadow-[0_8px_24px_var(--color-shadow)] data-lassoed:outline-2 data-lassoed:outline-offset-2 data-lassoed:outline-ring/60 data-selected:outline-2 data-selected:outline-offset-2 data-selected:outline-ring",
    kinds[kind],
  );
}

interface GateFaceProps {
  gate: Gate;
  chips: Record<string, Chip>;
  hasBuses: boolean;
}

export function GateFace({ gate, chips, hasBuses }: GateFaceProps) {
  if (gate.kind === "chip") {
    const { inputs, outputs } = facePorts(gate, chips, hasBuses);
    const pin = (port: string, side: "left" | "right") => (
      <span
        key={port}
        className="pointer-events-none absolute max-w-[64px] truncate text-[10px] leading-4 text-muted-foreground data-[side=left]:left-2 data-[side=right]:right-2"
        data-side={side}
        style={{ top: portOffset(gate, port, chips, hasBuses).y - 8 }}
      >
        {pinLabel(gate, port, chips) ?? port}
      </span>
    );
    return (
      <>
        <span className="pointer-events-none truncate px-2 font-sans text-xs font-medium">
          {gate.label}
        </span>
        {inputs.map((port) => pin(port, "left"))}
        {outputs.map((port) => pin(port, "right"))}
      </>
    );
  }
  if (gate.kind === "input" || gate.kind === "output") {
    return (
      <>
        <span className="pointer-events-none text-[10px] text-muted-foreground uppercase">
          {gate.kind === "input" ? "In" : "Out"}
        </span>
        <span className="pointer-events-none">{gate.label}</span>
      </>
    );
  }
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
