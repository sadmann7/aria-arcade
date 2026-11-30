"use client";

import { Field, FieldLabel } from "@ui-sdk/react/field";
import {
  Select,
  SelectContent,
  type SelectController,
  SelectItem,
  SelectItemIndicator,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/react/select";
import Link from "next/link";

import {
  formatSeconds,
  type LevelId,
  MAX_GHOSTS,
  PUZZLE_LEVELS,
} from "@/lib/time-loop/levels";

const LEVEL_SELECT_ITEMS = PUZZLE_LEVELS.map((level) => ({
  value: level.id,
  label: level.selectLabel,
}));

interface TimeLoopHeaderProps {
  selectController: SelectController<LevelId>;
  levelId: LevelId;
  solvedLevels: LevelId[];
  loopNumber: number;
  loopTimeMs: number;
  ghostCount: number;
  onSelectLevel: (value: string | null) => void;
}

export function TimeLoopHeader({
  selectController,
  levelId,
  solvedLevels,
  loopNumber,
  loopTimeMs,
  ghostCount,
  onSelectLevel,
}: TimeLoopHeaderProps) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
        <Link
          href="/"
          aria-label="Back to gallery"
          className="silk-glass grid size-10 shrink-0 place-items-center text-foreground hover:border-primary/60 hover:bg-foreground/10"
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
          <h1 className="font-display text-[22px] leading-7 tracking-[-0.03em]">
            Time-Loop Ghost Co-op
          </h1>
          <p className="font-ui text-xs leading-4 text-muted-foreground">
            Cooperate with past selves replayed by agent.act() and edit Ghost
            timelines on the Waterfall
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <Field className="flex items-center gap-2">
          <FieldLabel className="sr-only">Puzzle chamber</FieldLabel>
          <Select
            controller={selectController}
            items={LEVEL_SELECT_ITEMS}
            value={levelId}
            onValueChange={onSelectLevel}
          >
            <SelectTrigger className="flex min-w-[220px] items-center justify-between gap-2 rounded-control border border-border bg-card px-3 py-1.5 font-ui text-xs font-medium text-foreground hover:border-primary/50">
              <SelectValue />
              <span aria-hidden="true" className="text-muted-foreground">
                ▾
              </span>
            </SelectTrigger>
            <SelectContent className="silk-popup z-50 min-w-[232px] p-1">
              {PUZZLE_LEVELS.map((item) => (
                <SelectItem
                  key={item.id}
                  value={item.id}
                  label={item.selectLabel}
                  className="flex cursor-pointer items-center justify-between gap-2 rounded-control px-2.5 py-1.5 font-ui text-xs text-foreground data-highlighted:bg-primary/20 data-selected:text-primary"
                >
                  <span>{item.selectLabel}</span>
                  <span className="flex items-center gap-1.5">
                    {solvedLevels.includes(item.id) && (
                      <span className="rounded-[3px] bg-emerald-500/20 px-1 py-0.5 font-mono text-[9px] text-emerald-300">
                        CLEARED
                      </span>
                    )}
                    <SelectItemIndicator>
                      <span aria-hidden="true">✓</span>
                    </SelectItemIndicator>
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <dl className="silk-glass flex items-center rounded-control px-1.5 py-1.5">
          <div className="flex items-baseline gap-1.5 px-2.5">
            <dt className="font-ui text-xs text-muted-foreground">Loop</dt>
            <dd className="font-mono text-sm font-semibold text-amber-300 tabular-nums">
              #{loopNumber}
            </dd>
          </div>
          <div className="flex items-baseline gap-1.5 border-l border-border px-2.5">
            <dt className="font-ui text-xs text-muted-foreground">Clock</dt>
            <dd className="font-mono text-sm font-semibold text-foreground tabular-nums">
              {formatSeconds(loopTimeMs)}
            </dd>
          </div>
          <div className="flex items-baseline gap-1.5 border-l border-border px-2.5">
            <dt className="font-ui text-xs text-muted-foreground">Ghosts</dt>
            <dd className="font-mono text-sm font-semibold text-sky-300 tabular-nums">
              {ghostCount}/{MAX_GHOSTS}
            </dd>
          </div>
          <div className="flex items-baseline gap-1.5 border-l border-border px-2.5">
            <dt className="font-ui text-xs text-muted-foreground">Solved</dt>
            <dd className="font-mono text-sm font-semibold text-emerald-300 tabular-nums">
              {solvedLevels.length}/{PUZZLE_LEVELS.length}
            </dd>
          </div>
        </dl>
      </div>
    </header>
  );
}
