import * as React from "react";

import { CircuitControl } from "@/components/editor/circuit-editor";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/cn";

const clock = [
  { value: "run", label: "Run" },
  { value: "back", label: "Back", hint: "One tick back" },
  { value: "step", label: "Step", hint: "One tick forward" },
  { value: "settle", label: "Settle" },
  { value: "reset", label: "Reset" },
  { value: "fit", label: "Fit" },
];

const edits = [
  { value: "undo", label: "Undo", hint: "Undo the last edit" },
  { value: "redo", label: "Redo", hint: "Redo the edit" },
];

const additions = [
  { value: "add-switch", label: "Switch" },
  { value: "add-nand", label: "NAND" },
  { value: "add-lamp", label: "Lamp" },
];

const control = buttonVariants({
  variant: "ghost",
  className:
    "min-h-0 cursor-pointer rounded-lg border-0 px-3 py-1.5 text-[13px] text-foreground hover:not-disabled:bg-muted focus-visible:outline-2 focus-visible:outline-ring aria-pressed:bg-muted aria-disabled:cursor-default aria-disabled:text-muted-foreground aria-disabled:opacity-60 aria-disabled:hover:not-disabled:bg-transparent",
});

const group =
  "flex items-center gap-1 max-[720px]:flex-wrap max-[720px]:justify-center";

interface ClockToolbarProps {
  className?: string;
  running: boolean;
}

export function ClockToolbar({ className, running }: ClockToolbarProps) {
  return (
    <div className={cn("flex items-center gap-1 p-1.5", className)}>
      <div className={group} role="toolbar" aria-label="Simulation">
        {clock.map((item) => (
          <CircuitControl
            key={item.value}
            value={item.value}
            title={item.hint}
            className={control}
          >
            {item.value === "run" ? (running ? "Pause" : "Run") : item.label}
          </CircuitControl>
        ))}
      </div>
      <span className="mx-1 h-5 w-px bg-border max-[720px]:hidden" />
      <div className={group} role="toolbar" aria-label="Edit">
        {edits.map((item) => (
          <CircuitControl
            key={item.value}
            value={item.value}
            title={item.hint}
            className={control}
          >
            {item.label}
          </CircuitControl>
        ))}
        <span className="ml-2 px-1 text-xs text-muted-foreground">Add</span>
        {additions.map((item) => (
          <CircuitControl
            key={item.value}
            value={item.value}
            className={control}
          >
            {item.label}
          </CircuitControl>
        ))}
      </div>
    </div>
  );
}
