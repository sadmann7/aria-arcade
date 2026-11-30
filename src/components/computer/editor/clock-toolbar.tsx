import * as React from "react";

import { buttonVariants } from "@/components/computer/ui/button";
import { cn } from "@/lib/computer/cn";

import { CircuitControl } from "./circuit-editor";

const clock = [
  { value: "run", label: "Run" },
  {
    value: "fast",
    label: "Fast",
    hint: "Run the compiled simulator as fast as it goes",
  },
  { value: "back", label: "Back", hint: "One tick back" },
  { value: "step", label: "Step", hint: "One tick forward" },
  { value: "settle", label: "Settle" },
  { value: "reset", label: "Reset" },
  { value: "fit", label: "Fit" },
  {
    value: "buses",
    label: "Buses",
    hint: "Show numbered pins, like A0 to A3, as one pin",
  },
];

const edits = [
  { value: "undo", label: "Undo", hint: "Undo the last edit" },
  { value: "redo", label: "Redo", hint: "Redo the edit" },
];

interface Tool {
  value: string;
  label: string;
  hint?: string;
}

const outside: Tool[] = [
  { value: "add-switch", label: "Switch" },
  { value: "add-nand", label: "NAND" },
  { value: "add-lamp", label: "Lamp" },
];

const inside: Tool[] = [
  { value: "add-input", label: "In pin", hint: "Add an input pin" },
  { value: "add-nand", label: "NAND" },
  { value: "add-lamp", label: "Lamp" },
  { value: "add-output", label: "Out pin", hint: "Add an output pin" },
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
  isInsideChip: boolean;
}

export function ClockToolbar({
  className,
  running,
  isInsideChip,
}: ClockToolbarProps) {
  const additions = isInsideChip ? inside : outside;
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
            title={item.hint}
            className={control}
          >
            {item.label}
          </CircuitControl>
        ))}
        <span className="mx-1 h-5 w-px bg-border max-[720px]:hidden" />
        <CircuitControl
          value="make-chip"
          title="Make a chip of the selected gates (G)"
          aria-keyshortcuts="G"
          className={control}
        >
          Make chip
        </CircuitControl>
        <CircuitControl
          value="break-chip"
          title="Break the selected chips back into their gates"
          className={control}
        >
          Break apart
        </CircuitControl>
      </div>
    </div>
  );
}
