"use client";

import type * as React from "react";

import { Button } from "@ui-sdk/react/button";
import { Toggle } from "@ui-sdk/react/toggle";

import {
  formatSeconds,
  LOOP_DURATION_MS,
  type PuzzleLevel,
} from "@/lib/time-loop/levels";

const QUIET_BUTTON_CLASS =
  "rounded-control border border-border bg-foreground/5 px-2.5 py-1.5 font-ui text-xs font-medium text-foreground hover:bg-foreground/10 data-disabled:cursor-not-allowed data-disabled:opacity-40";

interface LoopTransportProps {
  level: PuzzleLevel;
  loopTimeMs: number;
  isPlaying: boolean;
  isSolved: boolean;
  isSoundEnabled: boolean;
  canUndo: boolean;
  canRedo: boolean;
  hasProgress: boolean;
  rewindButtonRef: React.Ref<HTMLButtonElement>;
  onPlayingChange: (isPlaying: boolean) => void;
  onSoundChange: (isEnabled: boolean) => void;
  onRewind: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onResetRoom: () => void;
}

function toLoopPercent(ms: number) {
  return `${Math.min(100, Math.max(0, (ms / LOOP_DURATION_MS) * 100))}%`;
}

export function LoopTransport({
  level,
  loopTimeMs,
  isPlaying,
  isSolved,
  isSoundEnabled,
  canUndo,
  canRedo,
  hasProgress,
  rewindButtonRef,
  onPlayingChange,
  onSoundChange,
  onRewind,
  onUndo,
  onRedo,
  onResetRoom,
}: LoopTransportProps) {
  return (
    <section
      aria-label="Loop transport"
      className="silk-glass flex flex-col gap-2.5 rounded-card p-3"
    >
      <div className="flex flex-wrap items-center gap-2">
        <Toggle
          pressed={isPlaying}
          disabled={isSolved}
          focusableWhenDisabled
          onPressedChange={onPlayingChange}
          className="inline-flex items-center gap-1.5 rounded-control border border-border bg-foreground/5 px-3 py-1.5 font-ui text-xs font-medium text-foreground hover:bg-foreground/10 data-disabled:cursor-not-allowed data-disabled:opacity-40 data-pressed:border-amber-400/60 data-pressed:bg-amber-400/15 data-pressed:text-amber-200"
        >
          <span aria-hidden="true">{isPlaying ? "❚❚" : "▶"}</span>
          Run loop
        </Toggle>

        <Button
          ref={rewindButtonRef}
          aria-keyshortcuts="R"
          onClick={onRewind}
          className="inline-flex items-center gap-2 rounded-control border border-sky-400/60 bg-sky-400/15 px-3.5 py-1.5 font-ui text-xs font-semibold text-sky-200 hover:bg-sky-400/25"
        >
          <span aria-hidden="true">↺</span>
          Rewind &amp; spawn ghost
        </Button>

        <Button
          disabled={!canUndo}
          focusableWhenDisabled
          onClick={onUndo}
          className={QUIET_BUTTON_CLASS}
        >
          Undo
        </Button>

        <Button
          disabled={!canRedo}
          focusableWhenDisabled
          onClick={onRedo}
          className={QUIET_BUTTON_CLASS}
        >
          Redo
        </Button>

        <Toggle
          pressed={isSoundEnabled}
          onPressedChange={onSoundChange}
          className="rounded-control border border-border bg-foreground/5 px-2.5 py-1.5 font-ui text-xs font-medium text-secondary-foreground hover:bg-foreground/10 data-pressed:border-primary/50 data-pressed:text-foreground"
        >
          Sound
        </Toggle>

        <Button
          data-agent-confirm={
            hasProgress
              ? "Clears all recorded ghosts, timeline edits, and room progress."
              : undefined
          }
          onClick={onResetRoom}
          className="ml-auto rounded-control border border-destructive/40 bg-destructive/15 px-2.5 py-1.5 font-ui text-xs font-medium text-red-200 hover:bg-destructive/25"
        >
          Reset room
        </Button>
      </div>

      <div className="flex items-center gap-2.5">
        <span className="font-mono text-[11px] text-amber-300 tabular-nums">
          {formatSeconds(loopTimeMs)}
        </span>
        <div className="relative h-2 flex-1 overflow-hidden rounded-full bg-foreground/10">
          {level.securityWindow && (
            <div
              aria-hidden="true"
              className="absolute inset-y-0 bg-emerald-400/25"
              style={{
                left: toLoopPercent(level.securityWindow.start),
                width: toLoopPercent(
                  level.securityWindow.end - level.securityWindow.start,
                ),
              }}
            />
          )}
          <div
            aria-hidden="true"
            className="h-full bg-gradient-to-r from-amber-400/80 via-sky-400/80 to-emerald-400/80"
            style={{ width: toLoopPercent(loopTimeMs) }}
          />
        </div>
        <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
          {formatSeconds(LOOP_DURATION_MS)}
        </span>
      </div>
    </section>
  );
}
