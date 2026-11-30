import * as React from "react";

import type { Chip } from "@/lib/circuit/circuit";

import { CircuitControl } from "@/components/editor/circuit-editor";

interface ChipPaletteProps {
  chips: Record<string, Chip>;
}

export function ChipPalette({ chips }: ChipPaletteProps) {
  const sorted = Object.values(chips).sort((a, b) =>
    a.label.localeCompare(b.label),
  );
  return (
    <section
      aria-label="Chips"
      className="pointer-events-auto grid min-h-0 gap-2 overflow-y-auto rounded-xl border border-border bg-popover px-3.5 py-2.5 text-xs/normal backdrop-blur-sm max-[720px]:hidden"
    >
      <h2 className="text-[10px] tracking-[0.08em] text-muted-foreground uppercase">
        Chips
      </h2>
      {sorted.length === 0 ? (
        <p className="text-muted-foreground">
          None yet. Select some gates and press Make chip.
        </p>
      ) : (
        <div
          className="flex flex-wrap gap-1"
          role="toolbar"
          aria-label="Add a chip"
        >
          {sorted.map((chip) => (
            <CircuitControl
              key={chip.name}
              value={`chip:${chip.name}`}
              title={`Add ${chip.label}`}
              className="cursor-pointer rounded-md border border-border px-2 py-0.5 hover:bg-muted"
            >
              {chip.label}
            </CircuitControl>
          ))}
        </div>
      )}
    </section>
  );
}
