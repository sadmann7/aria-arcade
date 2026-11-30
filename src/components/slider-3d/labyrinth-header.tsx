"use client";

import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import {
  type createSelectController,
  Select,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/react/select";
import { Toggle } from "@ui-sdk/react/toggle";
import Link from "next/link";

import {
  RESOLUTION_CHOICES,
  type ResolutionColumns,
} from "@/lib/slider-3d/raycaster";
import { RELICS, type WorldState } from "@/lib/slider-3d/world";

const RESOLUTION_ITEMS = RESOLUTION_CHOICES.map((count) => ({
  value: String(count),
  label: `${count} sliders`,
  thumbs: `${count * 2} thumbs`,
}));

function isResolution(value: number): value is ResolutionColumns {
  return (RESOLUTION_CHOICES as readonly number[]).includes(value);
}

interface LabyrinthHeaderProps {
  world: WorldState;
  frameMs: number | null;
  columns: ResolutionColumns;
  resolutionController: ReturnType<typeof createSelectController>;
  showRails: boolean;
  isMuted: boolean;
  onColumnsChange: (columns: ResolutionColumns) => void;
  onRailsChange: (showRails: boolean) => void;
  onMutedChange: (isMuted: boolean) => void;
  onResetWalls: () => void;
}

export function LabyrinthHeader({
  world,
  frameMs,
  columns,
  resolutionController,
  showRails,
  isMuted,
  onColumnsChange,
  onRailsChange,
  onMutedChange,
  onResetWalls,
}: LabyrinthHeaderProps) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-x-5 gap-y-3">
      <div className="flex min-w-0 items-center gap-3.5">
        <Link
          href="/"
          aria-label="All experiments"
          className="silk-glass grid size-10 shrink-0 place-items-center rounded-control text-foreground transition-colors duration-150 hover:border-primary/60 hover:bg-foreground/10"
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
        <div className="flex min-w-0 flex-col gap-0.5">
          <h1 className="font-display text-[21px] leading-6 tracking-[-0.03em]">
            Slider 3D
          </h1>
          <p className="font-ui text-xs leading-4 text-muted-foreground">
            3D raycaster rendered purely in vertical range Sliders — grab any
            thumb to bend walls.
          </p>
        </div>
      </div>

      <div className="flex max-w-full flex-wrap items-center gap-2">
        <dl className="silk-glass flex min-h-10 flex-wrap items-center rounded-control px-1.5 py-1 sm:flex-nowrap sm:py-0">
          <div className="flex items-baseline gap-2 px-3 whitespace-nowrap">
            <dt className="font-ui text-[11px] leading-4 font-medium text-muted-foreground">
              Relics
            </dt>
            <dd className="font-mono text-base leading-5 font-semibold text-primary tabular-nums">
              {world.collectedRelics.length}/{RELICS.length}
            </dd>
          </div>
          <div className="flex items-baseline gap-2 border-l border-border px-3 whitespace-nowrap">
            <dt className="font-ui text-[11px] leading-4 font-medium text-muted-foreground">
              Crushed
            </dt>
            <dd className="font-mono text-base leading-5 font-semibold text-sky-300 tabular-nums">
              {world.collapsedCount}
            </dd>
          </div>
          <div className="flex items-baseline gap-2 border-l border-border px-3 whitespace-nowrap">
            <dt className="font-ui text-[11px] leading-4 font-medium text-muted-foreground">
              Frame
            </dt>
            <dd className="font-mono text-base leading-5 font-semibold text-foreground tabular-nums">
              {frameMs === null ? "—" : `${frameMs.toFixed(1)}ms`}
            </dd>
          </div>
        </dl>

        <Field className="flex items-center gap-1.5">
          <FieldLabel className="sr-only">Slider columns</FieldLabel>
          <Select
            controller={resolutionController}
            items={RESOLUTION_ITEMS}
            value={String(columns)}
            onValueChange={(nextValue) => {
              const parsed = Number(nextValue);
              if (isResolution(parsed)) onColumnsChange(parsed);
            }}
          >
            <SelectTrigger className="silk-glass flex h-10 cursor-pointer items-center justify-between gap-2 rounded-control px-3 font-mono text-xs font-semibold text-foreground transition-colors duration-150 hover:border-primary/50">
              <SelectValue />
              <svg
                aria-hidden="true"
                viewBox="0 0 16 16"
                className="size-3.5 shrink-0 text-muted-foreground"
              >
                <path
                  d="M4 6l4 4 4-4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinecap="square"
                />
              </svg>
            </SelectTrigger>
            <SelectContent className="silk-popup min-w-44 p-1">
              {RESOLUTION_ITEMS.map((item) => (
                <SelectItem
                  key={item.value}
                  value={item.value}
                  className="flex cursor-pointer items-center justify-between gap-3 rounded-[2px] px-2.5 py-2 font-mono text-xs text-foreground data-highlighted:bg-primary/20 data-highlighted:text-primary"
                >
                  <span>{item.label}</span>
                  <span className="flex items-center gap-2">
                    <span className="text-[10px] text-muted-foreground">
                      {item.thumbs}
                    </span>
                    <SelectItemIndicator className="text-primary">
                      ✓
                    </SelectItemIndicator>
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <Toggle
          aria-label="Slider rails"
          aria-keyshortcuts="T"
          pressed={showRails}
          onPressedChange={onRailsChange}
          className="silk-glass inline-flex h-10 cursor-pointer items-center justify-center rounded-control px-3 font-ui text-xs font-semibold text-foreground transition-[background-color,border-color,color,transform] duration-150 hover:bg-foreground/10 active:scale-[0.97] data-pressed:border-primary/60 data-pressed:bg-primary/15 data-pressed:text-primary"
        >
          {(toggleState) => (toggleState.pressed ? "Rails on" : "Rails")}
        </Toggle>

        <Toggle
          aria-label="Mute sound"
          aria-keyshortcuts="M"
          pressed={isMuted}
          onPressedChange={onMutedChange}
          className="silk-glass inline-flex h-10 cursor-pointer items-center justify-center rounded-control px-3 font-ui text-xs font-semibold text-foreground transition-[background-color,transform] duration-150 hover:bg-foreground/10 active:scale-[0.97] data-pressed:border-primary/50 data-pressed:text-primary"
        >
          {(toggleState) => (toggleState.pressed ? "Muted" : "Sound")}
        </Toggle>

        <Button
          onClick={onResetWalls}
          aria-keyshortcuts="R"
          data-agent-confirm={
            world.bentCount > 0
              ? "Restores all bent and collapsed walls back to solid."
              : undefined
          }
          className="silk-glass inline-flex h-10 cursor-pointer items-center justify-center rounded-control px-3.5 font-ui text-xs font-semibold text-foreground transition-[background-color,transform] duration-150 hover:border-primary/50 hover:bg-foreground/10 active:scale-[0.97]"
        >
          Reset walls
        </Button>
      </div>
    </header>
  );
}
