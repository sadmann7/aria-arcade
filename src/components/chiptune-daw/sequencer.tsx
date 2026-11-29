"use client";

import { Button } from "@ui-sdk/react/button";
import { Toggle, ToggleGroup } from "@ui-sdk/react/toggle";

import { JAM_ROUTINES, type JamRoutine } from "@/lib/chiptune-daw/agent";
import {
  STEP_IDS,
  type TrackId,
  type TrackPattern,
  TRACKS,
} from "@/lib/chiptune-daw/engine";

interface SequencerProps {
  pattern: TrackPattern;
  onTrackChange: (trackId: TrackId, steps: string[]) => void;
  loopBounds: [number, number];
  activeStep: number | null;
  agentStatus: string;
  onJam: (routine: JamRoutine) => void;
}

export function Sequencer({
  pattern,
  onTrackChange,
  loopBounds,
  activeStep,
  agentStatus,
  onJam,
}: SequencerProps) {
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-ui text-sm font-semibold text-foreground">
            16-step sequencer &amp; agent jam deck
          </h2>
          <p className="font-mono text-[11px] text-secondary-foreground">
            {agentStatus}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {JAM_ROUTINES.map((routine) => (
            <Button
              key={routine.id}
              data-agent-confirm={`Replaces the tempo, synth settings, loop and steps with the ${routine.label.replace(/^Jam /, "")} jam.`}
              onClick={() => onJam(routine)}
              className="rounded-control border border-primary/40 bg-primary/15 px-2.5 py-1 font-ui text-xs font-medium text-foreground hover:bg-primary/25"
            >
              {routine.label}
            </Button>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        {TRACKS.map((track) => (
          <div
            key={track.id}
            className="grid grid-cols-[72px_1fr] items-center gap-2.5"
          >
            <span className="flex items-center gap-2 font-mono text-xs font-medium text-foreground">
              <span
                aria-hidden="true"
                className="size-2 rounded-full"
                style={{ backgroundColor: track.accent }}
              />
              {track.label}
            </span>
            <ToggleGroup
              multiple
              data-agent-confirm={`Replaces the ${track.label.toLowerCase()} steps you programmed.`}
              aria-label={track.groupLabel}
              value={pattern[track.id]}
              onValueChange={(next) => onTrackChange(track.id, next)}
              className="grid grid-cols-16 gap-1"
            >
              {STEP_IDS.map((stepId, index) => {
                const stepNumber = index + 1;
                const isInLoop =
                  stepNumber >= loopBounds[0] && stepNumber <= loopBounds[1];
                return (
                  <Toggle
                    key={stepId}
                    value={stepId}
                    aria-label={`${track.label} ${stepNumber}`}
                    data-current-step={activeStep === index ? "" : undefined}
                    data-in-loop={isInLoop ? "" : undefined}
                    className="h-9 rounded-[6px] border border-white/12 bg-background/60 font-mono text-[11px] font-medium text-muted-foreground transition-colors hover:border-white/30 data-current-step:ring-2 data-current-step:ring-accent data-pressed:border-transparent data-pressed:bg-primary data-pressed:font-semibold data-pressed:text-primary-foreground [&:not([data-in-loop])]:opacity-40"
                  >
                    {stepNumber}
                  </Toggle>
                );
              })}
            </ToggleGroup>
          </div>
        ))}
      </div>
    </>
  );
}
