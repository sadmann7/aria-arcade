"use client";

import { announce } from "@ui-sdk/core";
import { Button } from "@ui-sdk/react/button";
import { Toggle } from "@ui-sdk/react/toggle";
import Link from "next/link";

import {
  MAX_HP,
  REQUIRED_KEY_IDS,
  TOTAL_ROOMS,
} from "@/lib/find-dungeon/dungeon";

interface DungeonHudProps {
  hp: number;
  heldKeyCount: number;
  discoveredCount: number;
  mimicsTriggered: number;
  hasSound: boolean;
  onSoundChange: (pressed: boolean) => void;
  hasProgress: boolean;
  onReset: () => void;
}

export function DungeonHud({
  hp,
  heldKeyCount,
  discoveredCount,
  mimicsTriggered,
  hasSound,
  onSoundChange,
  hasProgress,
  onReset,
}: DungeonHudProps) {
  const hpPercent = Math.max(0, Math.min(100, (hp / MAX_HP) * 100));

  return (
    <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
      <div className="flex min-w-0 items-center gap-3">
        <Link
          href="/"
          aria-label="Back to gallery"
          className="silk-glass grid size-10 shrink-0 place-items-center rounded-control text-foreground hover:border-primary/60 hover:bg-foreground/10"
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" className="size-[18px]">
            <path
              d="M15 6l-6 6 6 6"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="square"
            />
          </svg>
        </Link>
        <div className="min-w-0">
          <h1 className="font-display text-[22px] leading-7 tracking-[-0.03em] text-foreground">
            Ctrl+F Dungeon
          </h1>
          <p className="font-ui text-xs leading-4 text-muted-foreground">
            {TOTAL_ROOMS} sealed accordion rooms · Browser Find is your torch ·
            Drag keys into your Satchel
          </p>
        </div>
      </div>

      <div className="flex max-w-full flex-wrap items-center gap-2">
        <dl className="silk-glass flex flex-wrap items-center rounded-control px-1.5 py-1.5">
          <div className="flex items-center gap-2 px-2.5">
            <dt className="font-ui text-xs text-muted-foreground">HP</dt>
            <dd className="flex items-center gap-2 font-mono text-sm font-semibold tabular-nums">
              <span
                className={
                  hp <= 40
                    ? "text-destructive"
                    : hp < MAX_HP
                      ? "text-amber-300"
                      : "text-emerald-300"
                }
              >
                {hp}/{MAX_HP}
              </span>
              <span
                aria-hidden="true"
                className="hidden h-1.5 w-12 overflow-hidden rounded-full bg-white/10 sm:inline-block"
              >
                <span
                  className={`block h-full transition-[width] duration-200 ${
                    hp <= 40
                      ? "bg-destructive"
                      : hp < MAX_HP
                        ? "bg-amber-300"
                        : "bg-emerald-400"
                  }`}
                  style={{ width: `${hpPercent}%` }}
                />
              </span>
            </dd>
          </div>
          <div className="flex items-baseline gap-1.5 border-l border-divider px-2.5">
            <dt className="font-ui text-xs text-muted-foreground">Keys</dt>
            <dd
              className={`font-mono text-sm font-semibold tabular-nums ${
                heldKeyCount === REQUIRED_KEY_IDS.length
                  ? "text-primary"
                  : "text-foreground"
              }`}
            >
              {heldKeyCount}/{REQUIRED_KEY_IDS.length}
            </dd>
          </div>
          <div className="flex items-baseline gap-1.5 border-l border-divider px-2.5">
            <dt className="font-ui text-xs text-muted-foreground">Rooms</dt>
            <dd className="font-mono text-sm font-semibold text-foreground tabular-nums">
              {discoveredCount}/{TOTAL_ROOMS}
            </dd>
          </div>
          <div className="flex items-baseline gap-1.5 border-l border-divider px-2.5">
            <dt className="font-ui text-xs text-muted-foreground">Mimics</dt>
            <dd
              className={`font-mono text-sm font-semibold tabular-nums ${
                mimicsTriggered > 0 ? "text-destructive" : "text-foreground"
              }`}
            >
              {mimicsTriggered}
            </dd>
          </div>
        </dl>

        <Toggle
          aria-label="Sound effects"
          pressed={hasSound}
          onPressedChange={(pressed) => {
            onSoundChange(pressed);
            announce(pressed ? "Sound effects on" : "Sound effects muted");
          }}
          className="silk-glass flex h-9 items-center gap-1.5 rounded-control px-3 font-ui text-xs font-medium text-secondary-foreground hover:bg-white/10 data-pressed:border-primary/45 data-pressed:text-foreground"
        >
          {(state) => (
            <>
              <span aria-hidden="true">{state.pressed ? "♪" : "✕"}</span>
              <span>Sound</span>
            </>
          )}
        </Toggle>

        <Button
          data-agent-confirm={
            hasProgress
              ? `Resets all ${TOTAL_ROOMS} rooms, satchel inventory, and HP to the start.`
              : undefined
          }
          onClick={onReset}
          className="silk-glass h-9 rounded-control px-3 font-ui text-xs font-medium text-secondary-foreground hover:border-destructive/50 hover:bg-destructive/12 hover:text-foreground"
        >
          Reset dungeon
        </Button>
      </div>
    </header>
  );
}
