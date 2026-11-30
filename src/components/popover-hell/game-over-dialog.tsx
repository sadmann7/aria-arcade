"use client";

import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@ui-sdk/react/alert-dialog";
import Link from "next/link";

import type { UiSnapshot } from "@/hooks/popover-hell/use-popover-hell-game";

import { formatSurvivalTime } from "@/lib/popover-hell/engine";

interface GameOverDialogProps {
  ui: UiSnapshot;
  didBeatBest: boolean;
  getShipElement: () => HTMLElement | null;
  onPlayAgain: () => void;
  onReset: () => void;
}

export function GameOverDialog({
  ui,
  didBeatBest,
  getShipElement,
  onPlayAgain,
  onReset,
}: GameOverDialogProps) {
  return (
    <AlertDialog
      open={ui.status === "over"}
      onOpenChange={(next, details) => {
        if (next) return;
        if (details.returnValue === "play-again") {
          onPlayAgain();
        } else {
          onReset();
        }
      }}
    >
      <AlertDialogBackdrop className="fixed inset-0 bg-black/75 backdrop-blur-xs" />
      <AlertDialogContent
        keepMounted
        initialFocus="[data-autofocus]"
        finalFocus={getShipElement}
        className="silk-popup fixed top-1/2 left-1/2 m-0 w-[min(92vw,440px)] -translate-x-1/2 -translate-y-1/2 rounded-sheet border-destructive/60 p-6 text-foreground"
      >
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <p className="font-mono text-xs tracking-[0.14em] text-destructive uppercase">
              Modal AlertDialog · Focus trapped
            </p>
            <AlertDialogTitle className="font-display text-3xl tracking-[-0.03em]">
              Shields depleted
            </AlertDialogTitle>
            <AlertDialogDescription className="font-ui text-sm leading-5 text-secondary-foreground">
              Your focus ship took three hits from top-layer Popover hazards.
              Keyboard focus is trapped inside this AlertDialog until you play
              again, leave, or press Escape to reset the board.
            </AlertDialogDescription>
          </div>

          <dl className="grid grid-cols-2 gap-3 rounded-card border border-border bg-background/70 p-3.5 font-mono text-sm tabular-nums">
            <div className="flex flex-col gap-0.5">
              <dt className="text-[11px] text-muted-foreground uppercase">
                Final score
              </dt>
              <dd className="text-lg font-semibold text-ring">
                {ui.score}
                {didBeatBest ? (
                  <span className="ml-2 rounded-[2px] bg-primary/20 px-1.5 py-0.5 text-[10px] text-ring">
                    NEW BEST
                  </span>
                ) : null}
              </dd>
            </div>
            <div className="flex flex-col gap-0.5">
              <dt className="text-[11px] text-muted-foreground uppercase">
                Survival time
              </dt>
              <dd className="text-lg font-semibold text-foreground">
                {formatSurvivalTime(ui.elapsedMs)}
              </dd>
            </div>
            <div className="flex flex-col gap-0.5">
              <dt className="text-[11px] text-muted-foreground uppercase">
                Wave reached
              </dt>
              <dd className="text-base font-semibold text-foreground">
                Wave {ui.wave}
              </dd>
            </div>
            <div className="flex flex-col gap-0.5">
              <dt className="text-[11px] text-muted-foreground uppercase">
                Cores · Grazes
              </dt>
              <dd className="text-base font-semibold text-foreground">
                {ui.cores} · {ui.grazes}
              </dd>
            </div>
          </dl>

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
            <AlertDialogClose
              render={<Link href="/" />}
              className="silk-glass inline-flex h-10 items-center justify-center rounded-control px-4 font-ui text-sm font-medium text-secondary-foreground hover:border-primary/60 hover:text-foreground"
            >
              Back to gallery
            </AlertDialogClose>
            <AlertDialogClose
              data-autofocus=""
              value="play-again"
              className="inline-flex h-10 items-center justify-center rounded-control bg-primary px-5 font-ui text-sm font-semibold text-primary-foreground hover:bg-ring"
            >
              Play again
            </AlertDialogClose>
          </div>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}
