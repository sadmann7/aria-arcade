"use client";

import type { MouseEvent } from "react";

import { Button } from "@ui-sdk/react/button";
import { Toggle } from "@ui-sdk/react/toggle";
import { Toolbar, ToolbarButton } from "@ui-sdk/react/toolbar";

import type { UiSnapshot } from "@/hooks/popover-hell/use-popover-hell-game";
import type { Direction } from "@/lib/popover-hell/engine";

interface ArenaControlsProps {
  ui: UiSnapshot;
  isEmpReady: boolean;
  isSoundOn: boolean;
  onLaunch: () => void;
  onPause: () => void;
  onFireEmp: () => void;
  onPadDirection: (direction: Direction) => void;
  onSoundChange: (pressed: boolean) => void;
}

const PAD_DIRECTIONS: {
  direction: Direction;
  label: string;
  glyph: string;
  gridArea: string;
}[] = [
  {
    direction: "up",
    label: "Move up",
    glyph: "↑",
    gridArea: "col-start-2 row-start-1",
  },
  {
    direction: "left",
    label: "Move left",
    glyph: "←",
    gridArea: "col-start-1 row-start-2",
  },
  {
    direction: "down",
    label: "Move down",
    glyph: "↓",
    gridArea: "col-start-2 row-start-2",
  },
  {
    direction: "right",
    label: "Move right",
    glyph: "→",
    gridArea: "col-start-3 row-start-2",
  },
];

function keepFocus(event: MouseEvent) {
  event.preventDefault();
}

export function ArenaControls({
  ui,
  isEmpReady,
  isSoundOn,
  onLaunch,
  onPause,
  onFireEmp,
  onPadDirection,
  onSoundChange,
}: ArenaControlsProps) {
  const isRunActive = ui.status === "playing" || ui.status === "paused";
  const isArenaLocked = ui.status === "paused" || ui.status === "over";

  return (
    <section
      id="arena-controls"
      aria-label="Arena controls"
      className="flex items-start justify-between gap-3 sm:items-center sm:gap-4"
    >
      <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
        {ui.status === "ready" || ui.status === "over" ? (
          <Button
            onClick={onLaunch}
            className="inline-flex h-9 items-center justify-center rounded-control bg-primary px-3.5 font-ui text-xs font-semibold text-primary-foreground hover:bg-ring sm:h-10 sm:px-4 sm:text-sm"
          >
            Start run
          </Button>
        ) : ui.status === "playing" ? (
          <Button
            onClick={onPause}
            className="silk-glass inline-flex h-9 items-center justify-center rounded-control px-3.5 font-ui text-xs font-medium text-foreground hover:border-primary/60 sm:h-10 sm:px-4 sm:text-sm"
          >
            Pause
          </Button>
        ) : null}

        <Button
          disabled={!isEmpReady}
          onMouseDown={keepFocus}
          onClick={onFireEmp}
          className="inline-flex h-9 items-center justify-center gap-1.5 rounded-control border border-(--hell-sky)/45 bg-(--hell-sky-deep) px-3 font-ui text-xs font-semibold text-(--hell-sky-soft) hover:border-(--hell-sky) disabled:cursor-not-allowed disabled:border-border disabled:bg-muted disabled:text-muted-foreground sm:h-10 sm:gap-2 sm:px-4 sm:text-sm"
        >
          Fire EMP
          <span aria-hidden="true" className="font-mono text-xs tabular-nums">
            {Math.round(ui.empCharge)}%
          </span>
        </Button>

        <Button
          disabled={!isRunActive}
          data-agent-confirm={
            isRunActive ? "Resets the active run, score, and wave." : undefined
          }
          onClick={onLaunch}
          className="silk-glass inline-flex h-9 items-center justify-center rounded-control px-3 font-ui text-xs font-medium text-secondary-foreground hover:border-destructive/60 hover:text-foreground disabled:opacity-45 sm:h-10 sm:px-4 sm:text-sm"
        >
          Restart run
        </Button>

        <Toggle
          pressed={isSoundOn}
          onPressedChange={onSoundChange}
          aria-label="Sound effects"
          className="silk-glass inline-flex h-9 items-center justify-center gap-1.5 rounded-control px-3 font-ui text-xs font-medium text-muted-foreground hover:text-foreground data-pressed:border-primary/50 data-pressed:text-foreground sm:h-10 sm:px-3.5 sm:text-sm"
        >
          Sound: {isSoundOn ? "On" : "Off"}
        </Toggle>
      </div>

      <Toolbar
        aria-label="Directional pad"
        className="grid shrink-0 touch-manipulation grid-cols-3 grid-rows-2 gap-1.5"
      >
        {PAD_DIRECTIONS.map((pad) => (
          <ToolbarButton
            key={pad.direction}
            aria-label={pad.label}
            disabled={isArenaLocked}
            onMouseDown={keepFocus}
            onClick={() => onPadDirection(pad.direction)}
            className={`${pad.gridArea} grid size-10 place-items-center rounded-control border border-border bg-muted font-mono text-base text-foreground select-none hover:border-primary/60 active:bg-primary active:text-primary-foreground data-disabled:cursor-not-allowed data-disabled:opacity-40 sm:size-11`}
          >
            <span aria-hidden="true">{pad.glyph}</span>
          </ToolbarButton>
        ))}
      </Toolbar>
    </section>
  );
}
