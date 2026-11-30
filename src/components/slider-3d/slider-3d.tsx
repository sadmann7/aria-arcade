"use client";

import { announce } from "@ui-sdk/core";
import { Button } from "@ui-sdk/react/button";
import { createSelectController } from "@ui-sdk/react/select";
import * as React from "react";

import { useLabyrinth } from "@/hooks/slider-3d/use-labyrinth";
import { useMovementKeys } from "@/hooks/slider-3d/use-movement-keys";
import { RELICS } from "@/lib/slider-3d/world";

import { LabyrinthHeader } from "./labyrinth-header";
import { LabyrinthPanel } from "./labyrinth-panel";
import { RelicOverlay } from "./relic-overlay";
import { SliderViewport } from "./slider-viewport";

export function Slider3D() {
  const [resolutionController] = React.useState(createSelectController);
  const [showRails, setShowRails] = React.useState(false);
  const stageRef = React.useRef<HTMLElement>(null);
  const labyrinth = useLabyrinth();
  const { columns, world, telemetry } = labyrinth;

  function onRailsChange(next: boolean) {
    setShowRails(next);
    announce(next ? "Slider rails shown" : "3D wall view");
  }

  useMovementKeys({
    stageRef,
    isSuspended: () => resolutionController.isOpen(),
    onMove: (forward, strafe, turn, frameMs) =>
      labyrinth.move(forward, strafe, turn, { frameMs }),
    onStop: labyrinth.onSettle,
    onShortcut: (key) => {
      if (key === "t") onRailsChange(!showRails);
      else if (key === "r") labyrinth.onResetWalls();
      else if (key === "v") labyrinth.onAnnounceView();
      else labyrinth.onMutedChange(!labyrinth.isMuted);
    },
  });

  return (
    <main className="relative isolate flex min-h-dvh flex-col gap-4 overflow-x-clip px-4 pt-4 pb-6 sm:px-6 lg:h-dvh lg:min-h-[45rem]">
      <LabyrinthHeader
        world={world}
        frameMs={labyrinth.frameMs}
        columns={columns}
        resolutionController={resolutionController}
        showRails={showRails}
        isMuted={labyrinth.isMuted}
        onColumnsChange={labyrinth.onColumnsChange}
        onRailsChange={onRailsChange}
        onMutedChange={labyrinth.onMutedChange}
        onResetWalls={labyrinth.onResetWalls}
      />

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_18.5rem]">
        <section
          ref={stageRef}
          tabIndex={-1}
          aria-label="3D slider viewport stage"
          className="silk-stage flex min-h-[22rem] flex-col overflow-hidden rounded-stage p-2.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:min-h-[28rem] sm:p-3"
        >
          <a
            href="#slider-3d-controls"
            className="sr-only focus:not-sr-only focus:mb-2 focus:inline-flex focus:h-8 focus:w-fit focus:items-center focus:rounded-control focus:bg-primary focus:px-3 focus:font-ui focus:text-xs focus:font-semibold focus:text-primary-foreground"
          >
            Skip wall sliders
          </a>
          {world.hasEscaped ? (
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 rounded-control border border-emerald-400/50 bg-emerald-400/12 px-3.5 py-2.5">
              <p className="font-display text-base leading-5 text-emerald-200">
                Labyrinth escaped — all {RELICS.length} relics recovered using{" "}
                {columns} vertical Sliders.
              </p>
              <Button
                onClick={() => {
                  labyrinth.onPlayAgain();
                  stageRef.current?.focus();
                }}
                className="inline-flex h-8 cursor-pointer items-center justify-center rounded-control bg-primary px-3 font-ui text-xs font-semibold text-primary-foreground transition-transform duration-150 hover:bg-primary/90 active:scale-[0.97]"
              >
                Play again
              </Button>
            </div>
          ) : null}

          <div className="relative min-h-0 flex-1">
            <SliderViewport
              key={columns}
              columns={columns}
              showRails={showRails}
              paintRef={labyrinth.paintRef}
              frameColumnsRef={labyrinth.frameColumnsRef}
              onColumnWarp={labyrinth.onColumnWarp}
              onColumnCommit={labyrinth.onColumnCommit}
            />
            <RelicOverlay relics={labyrinth.relics} />
          </div>

          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-control border border-divider bg-background/75 px-3 py-2 font-mono text-xs leading-4">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <span className="rounded-[2px] border border-primary/40 bg-primary/15 px-1.5 py-0.5 text-[10px] leading-4 font-semibold whitespace-nowrap text-primary uppercase">
                {columns} sliders · {columns * 2} thumbs
              </span>
              <span className="font-semibold text-foreground">
                {telemetry.centerLabel} · {telemetry.centerDistance} ·{" "}
                {telemetry.centerHeight}%
              </span>
            </div>
            <span className="truncate text-[11px] text-muted-foreground">
              {labyrinth.statusBanner}
            </span>
          </div>
        </section>

        <LabyrinthPanel
          world={world}
          centerHint={telemetry.centerHint}
          onStep={(forward, strafe, turn) =>
            labyrinth.move(forward, strafe, turn, { isStep: true })
          }
          onAnnounceView={labyrinth.onAnnounceView}
        />
      </div>
    </main>
  );
}
