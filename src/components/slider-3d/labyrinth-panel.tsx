"use client";

import { Button } from "@ui-sdk/react/button";
import { cn } from "cn";
import * as React from "react";

import { hasWebMcp } from "@/lib/slider-3d/agent";
import { nearestObjective, type WorldState } from "@/lib/slider-3d/world";

import { Minimap } from "./minimap";

const STEP_FORWARD = 0.55;
const STEP_STRAFE = STEP_FORWARD * 0.85;
const STEP_TURN = 0.28;

const NAV_BUTTONS = [
  { label: "Turn left", glyph: "↺ Q", forward: 0, strafe: 0, turn: -STEP_TURN },
  {
    label: "Move forward",
    glyph: "↑ W",
    forward: STEP_FORWARD,
    strafe: 0,
    turn: 0,
  },
  { label: "Turn right", glyph: "E ↻", forward: 0, strafe: 0, turn: STEP_TURN },
  {
    label: "Strafe left",
    glyph: "← A",
    forward: 0,
    strafe: -STEP_STRAFE,
    turn: 0,
  },
  {
    label: "Move backward",
    glyph: "↓ S",
    forward: -STEP_FORWARD,
    strafe: 0,
    turn: 0,
  },
  {
    label: "Strafe right",
    glyph: "D →",
    forward: 0,
    strafe: STEP_STRAFE,
    turn: 0,
  },
];

const SHORTCUTS = [
  { keys: "W S ↑ ↓", label: "Walk" },
  { keys: "A D", label: "Strafe" },
  { keys: "Q E ← →", label: "Turn" },
  { keys: "T", label: "Rails" },
  { keys: "R", label: "Reset" },
  { keys: "V", label: "Read" },
  { keys: "M", label: "Mute" },
  { keys: "Esc", label: "Leave thumb" },
] as const;

function subscribeToNothing() {
  return () => {};
}

interface LabyrinthPanelProps {
  world: WorldState;
  centerHint: string;
  onStep: (forward: number, strafe: number, turn: number) => void;
  onAnnounceView: () => void;
}

export function LabyrinthPanel({
  world,
  centerHint,
  onStep,
  onAnnounceView,
}: LabyrinthPanelProps) {
  const isWebMcpReady = React.useSyncExternalStore(
    subscribeToNothing,
    hasWebMcp,
    () => false,
  );
  const objective = nearestObjective(world);

  return (
    <aside
      id="slider-3d-controls"
      tabIndex={-1}
      aria-label="Labyrinth HUD and controls"
      className="silk-stage flex min-h-0 flex-col justify-between gap-3.5 overflow-y-auto rounded-stage p-4"
    >
      <div className="flex flex-col gap-3.5">
        <div className="flex flex-col items-center gap-2">
          <div className="flex w-full items-center justify-between">
            <h2 className="font-ui text-xs leading-4 font-semibold tracking-[0.08em] text-primary uppercase">
              Tactical Radar
            </h2>
            <span className="font-mono text-[10px] leading-4 text-muted-foreground tabular-nums">
              ({world.player.x.toFixed(1)}, {world.player.y.toFixed(1)})
            </span>
          </div>
          <Minimap world={world} />
          <div className="flex w-full flex-wrap items-center justify-center gap-x-3 gap-y-1 font-mono text-[10px] leading-4 text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <span className="size-2 rounded-[1px] bg-[#d9564a]" />
              Vault
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="size-2 rounded-[1px] bg-sky-400" />
              Bent
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="size-2 rounded-full bg-amber-300" />
              Relic
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="size-2 rounded-[1px] bg-emerald-400" />
              Bay
            </span>
          </div>
        </div>

        <div className="rounded-control border border-divider bg-background/60 p-3">
          <p className="font-ui text-[11px] leading-4 font-semibold text-primary uppercase">
            Compass
          </p>
          <p className="mt-1 font-ui text-xs leading-4 font-semibold text-foreground">
            {objective.label}
          </p>
          <p className="mt-0.5 font-mono text-[11px] leading-4 text-muted-foreground">
            {objective.distance.toFixed(1)}m {objective.relativeDirection}
          </p>
          <p className="mt-1.5 font-mono text-[10px] leading-4 text-faint-foreground">
            {centerHint}
          </p>
        </div>

        <div className="rounded-control border border-divider bg-background/60 p-3">
          <div className="flex items-center justify-between gap-2">
            <p className="font-ui text-[11px] leading-4 font-semibold text-primary uppercase">
              Navigate
            </p>
            <Button
              onClick={onAnnounceView}
              aria-keyshortcuts="V"
              className="inline-flex h-7 cursor-pointer items-center justify-center rounded-[2px] border border-border bg-card px-2 font-mono text-[10px] font-semibold text-foreground transition-transform duration-150 hover:border-primary/50 active:scale-[0.97]"
            >
              Announce view
            </Button>
          </div>
          <div className="mt-2.5 grid grid-cols-3 gap-1.5">
            {NAV_BUTTONS.map((button) => (
              <Button
                key={button.label}
                aria-label={button.label}
                onClick={() =>
                  onStep(button.forward, button.strafe, button.turn)
                }
                className="silk-glass inline-flex h-9 cursor-pointer items-center justify-center rounded-control font-mono text-xs font-semibold text-foreground transition-transform duration-150 hover:bg-foreground/10 active:scale-[0.96]"
              >
                {button.glyph}
              </Button>
            ))}
          </div>
        </div>
      </div>

      <div className="border-t border-border pt-3">
        <div className="flex items-center justify-between gap-2 font-mono text-[11px] leading-4">
          <span className="truncate text-muted-foreground">
            window.slider3dAgent
          </span>
          <span
            className={cn(
              "shrink-0 rounded-[2px] border px-1.5 py-0.5 text-[10px] leading-3 font-semibold",
              isWebMcpReady
                ? "border-emerald-400/45 bg-emerald-400/15 text-emerald-300"
                : "border-border bg-muted/60 text-muted-foreground",
            )}
          >
            {isWebMcpReady ? "WebMCP live" : "Local bridge"}
          </span>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
          {SHORTCUTS.map((shortcut) => (
            <span
              key={shortcut.label}
              className="inline-flex items-center gap-1 font-ui text-[11px] leading-4 text-muted-foreground"
            >
              <kbd className="silk-keycap min-w-6 text-[11px]">
                {shortcut.keys}
              </kbd>
              {shortcut.label}
            </span>
          ))}
        </div>
      </div>
    </aside>
  );
}
