import * as React from "react";

import type { Chip, Gate } from "@/lib/circuit/circuit";

import { CircuitControl } from "@/components/editor/circuit-editor";

const kindNames: Record<Gate["kind"], string> = {
  switch: "Switch",
  nand: "NAND gate",
  lamp: "Lamp",
  input: "Input pin",
  output: "Output pin",
  chip: "Chip",
};

interface InspectorProps {
  selected: string[];
  gates: Gate[];
  chips: Record<string, Chip>;
  onRename: (id: string, label: string) => void;
  onRenameChip: (name: string, label: string) => void;
}

export function Inspector({
  selected,
  gates,
  chips,
  onRename,
  onRenameChip,
}: InspectorProps) {
  const gate =
    selected.length === 1
      ? gates.find((item) => item.id === selected[0])
      : undefined;
  if (!gate) {
    return selected.length > 1 ? (
      <section
        aria-label="Selection"
        className="pointer-events-auto rounded-xl border border-border bg-popover px-3.5 py-2.5 text-xs/normal text-muted-foreground backdrop-blur-sm"
      >
        {selected.length} gates selected. Press G to make them a chip.
      </section>
    ) : null;
  }
  const chip = gate.kind === "chip" ? chips[gate.chip ?? ""] : undefined;
  const copies = chip
    ? gates.filter((item) => item.chip === chip.name).length
    : 0;
  return (
    <section
      aria-label="Selected gate"
      className="pointer-events-auto grid gap-2 rounded-xl border border-border bg-popover px-3.5 py-2.5 text-xs/normal backdrop-blur-sm"
    >
      <h2 className="text-[10px] tracking-[0.08em] text-muted-foreground uppercase">
        {kindNames[gate.kind]}
      </h2>
      <NameField
        key={`${gate.id}:${gate.label}`}
        label="Name"
        value={gate.label}
        isRename
        onCommit={(label) => onRename(gate.id, label)}
      />
      {chip ? (
        <>
          <NameField
            key={`${chip.name}:${chip.label}`}
            label="Chip"
            value={chip.label}
            onCommit={(label) => onRenameChip(chip.name, label)}
          />
          <p className="text-muted-foreground">
            Renaming the chip renames every copy
            {copies > 1 ? `, ${copies} on this level` : ""}. Editing inside it
            changes them all too.
          </p>
          <CircuitControl
            value="break-chip"
            className="w-fit cursor-pointer rounded-md border border-border px-2 py-0.5 hover:bg-muted"
          >
            Break apart
          </CircuitControl>
        </>
      ) : null}
    </section>
  );
}

interface NameFieldProps {
  label: string;
  value: string;
  isRename?: boolean;
  onCommit: (value: string) => void;
}

function NameField({ label, value, isRename, onCommit }: NameFieldProps) {
  const id = React.useId();
  const [draft, setDraft] = React.useState(value);
  const cancelled = React.useRef(false);
  return (
    <div className="grid gap-1">
      <label htmlFor={id} className="text-muted-foreground">
        {label}
      </label>
      <input
        id={id}
        value={draft}
        data-rename={isRename ? "" : undefined}
        className="rounded-md border border-border bg-background px-2 py-1 font-mono text-xs text-foreground outline-none focus-visible:border-ring"
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => {
          if (!cancelled.current) onCommit(draft);
          cancelled.current = false;
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") onCommit(draft);
          if (event.key === "Escape") {
            cancelled.current = true;
            setDraft(value);
            event.currentTarget.blur();
          }
        }}
      />
    </div>
  );
}
