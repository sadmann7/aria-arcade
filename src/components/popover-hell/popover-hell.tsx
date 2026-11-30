"use client";

import Link from "next/link";
import * as React from "react";

import type { GameState } from "@/lib/popover-hell/engine";

import { usePopoverHellGame } from "@/hooks/popover-hell/use-popover-hell-game";
import { hasWebMcp } from "@/lib/popover-hell/agent";

import { ArenaBoard } from "./arena-board";
import { ArenaControls } from "./arena-controls";
import { FlightTelemetry } from "./flight-telemetry";
import { GameOverDialog } from "./game-over-dialog";

interface PopoverHellProps {
  seed?: number;
  initialState?: GameState;
}

function subscribeToNothing() {
  return () => {};
}

export function PopoverHell({ seed, initialState }: PopoverHellProps) {
  const game = usePopoverHellGame({ seed, initialState });
  const isWebMcpReady = React.useSyncExternalStore(
    subscribeToNothing,
    hasWebMcp,
    () => false,
  );
  const { ui } = game;
  const isEmpReady = ui.status === "playing" && ui.empCharge >= 100;

  return (
    <div className="min-h-dvh overflow-x-clip [--hell-core-deep:#0e261f] [--hell-core-pale:#a7f3d0] [--hell-core-soft:#6ee7b7] [--hell-core:#34d399] [--hell-graze:#ffc23d] [--hell-ring-offset:#120f0c] [--hell-ship-deep:#1e1a12] [--hell-sky-deep:#0f2330] [--hell-sky-soft:#7dd3fc] [--hell-sky:#38bdf8]">
      <a
        href="#arena-controls"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-control focus:bg-primary focus:px-3 focus:py-2 focus:font-ui focus:text-sm focus:font-semibold focus:text-primary-foreground"
      >
        Skip arena to controls
      </a>

      <main className="mx-auto flex w-full max-w-5xl flex-col gap-3.5 px-4 py-4 sm:gap-4 sm:px-6 sm:py-5">
        <header className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              href="/"
              className="w-fit font-ui text-sm leading-5 text-muted-foreground hover:text-foreground"
            >
              <span aria-hidden="true">←</span> Back to gallery
            </Link>
            <p className="font-mono text-xs leading-4 tracking-[0.12em] text-primary uppercase">
              spatialMove() · Top-Layer Popovers · Modal AlertDialog
            </p>
          </div>
          <h1 className="font-display text-3xl leading-tight tracking-[-0.04em] sm:text-4xl">
            Popover Bullet Hell
          </h1>
          <p className="max-w-[74ch] font-ui text-sm leading-5 text-pretty text-secondary-foreground">
            Your ship is real browser focus (
            <code className="font-mono text-xs text-ring">
              document.activeElement
            </code>
            ), teleporting across 30 constellation nodes via{" "}
            <code className="font-mono text-xs text-ring">spatialMove()</code>.
            Every projectile is a live top-layer{" "}
            <code className="font-mono text-xs text-ring">{"<Popover>"}</code>{" "}
            riding a moving anchor. Zero shields opens a modal{" "}
            <code className="font-mono text-xs text-ring">
              {"<AlertDialog>"}
            </code>{" "}
            that traps focus.
          </p>
        </header>

        <FlightTelemetry
          ui={ui}
          best={game.best}
          activeElementId={game.activeElementId}
          isEmpReady={isEmpReady}
        />

        <p
          data-hidden={ui.status === "ready" ? undefined : ""}
          className="font-ui text-xs text-secondary-foreground data-hidden:invisible sm:text-sm"
        >
          Ship locked on{" "}
          <strong className="font-mono text-ring">Node {ui.shipNodeId}</strong>.
          Dodge top-layer{" "}
          <strong className="text-foreground">{"<Popover>"}</strong> projectiles
          &amp; grab green Energy Cores.
        </p>

        <ArenaBoard
          ui={ui}
          arenaRef={game.arenaElRef}
          arenaController={game.arenaController}
          slotAnchors={game.slotAnchors}
          onNodeFocus={game.onNodeFocus}
          onLaunchKey={game.onLaunchKey}
          onFireEmp={game.fireEmp}
          onResume={game.resume}
          onBulletElement={game.onBulletElement}
        />

        <ArenaControls
          ui={ui}
          isEmpReady={isEmpReady}
          isSoundOn={game.isSoundOn}
          onLaunch={game.launch}
          onPause={game.pause}
          onFireEmp={game.fireEmp}
          onPadDirection={game.onPadDirection}
          onSoundChange={game.onSoundChange}
        />

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3 font-ui text-xs text-muted-foreground">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <span className="inline-flex items-center gap-1.5">
              <kbd className="silk-keycap">↑↓←→</kbd>
              <kbd className="silk-keycap">WASD</kbd>
              <span>spatialMove() jump</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <kbd className="silk-keycap">Space</kbd>
              <span>EMP blast</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <kbd className="silk-keycap">Esc</kbd>
              <span>Pause / Resume</span>
            </span>
          </div>
          <p className="font-mono text-[11px] text-faint-foreground">
            {isWebMcpReady
              ? "WebMCP & window.popoverHellAgent ready"
              : "window.popoverHellAgent ready"}
          </p>
        </footer>
      </main>

      <GameOverDialog
        ui={ui}
        didBeatBest={game.didBeatBest}
        getShipElement={game.getShipElement}
        onPlayAgain={game.launch}
        onReset={game.reset}
      />
    </div>
  );
}
