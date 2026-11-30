"use client";

import type * as React from "react";

import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import {
  Input,
  InputClear,
  type InputController,
  InputGroup,
} from "@ui-sdk/react/input";
import { Toolbar, ToolbarButton } from "@ui-sdk/react/toolbar";

import type { DungeonStratum } from "@/lib/find-dungeon/dungeon";

import { useTorchShortcut } from "@/hooks/find-dungeon/use-torch-shortcut";

interface TorchSearchProps {
  inputController: InputController;
  query: string;
  onQueryChange: (query: string) => void;
  onSubmit: (event: React.FormEvent<HTMLFormElement>) => void;
  isRunOver: boolean;
  status: string;
  strata: DungeonStratum[];
  discoveredIds: ReadonlySet<string>;
  openStrata: string[];
  onJumpToStratum: (stratum: DungeonStratum) => void;
}

export function TorchSearch({
  inputController,
  query,
  onQueryChange,
  onSubmit,
  isRunOver,
  status,
  strata,
  discoveredIds,
  openStrata,
  onJumpToStratum,
}: TorchSearchProps) {
  const torchShortcutHint = useTorchShortcut(inputController);

  return (
    <div className="flex flex-col gap-2.5 border-b border-divider pb-3">
      <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
        <form
          onSubmit={onSubmit}
          className="flex min-w-0 flex-wrap items-center gap-2 sm:flex-nowrap lg:flex-[1.1]"
        >
          <Field className="flex min-w-0 flex-1 items-center gap-2">
            <FieldLabel className="shrink-0 font-ui text-xs font-semibold text-primary">
              Torch search
            </FieldLabel>
            <InputGroup className="flex h-9 min-w-0 flex-1 items-center gap-1.5 rounded-control border border-input bg-background/85 px-2.5 focus-within:border-primary">
              <span
                aria-hidden="true"
                className="text-xs text-primary/80 select-none"
              >
                ⌕
              </span>
              <Input
                controller={inputController}
                type="search"
                value={query}
                onValueChange={onQueryChange}
                aria-keyshortcuts={torchShortcutHint.ariaKeyshortcuts}
                placeholder="Type a clue (obsidian key, ember flask, descending stairs)…"
                className="h-full min-w-0 flex-1 bg-transparent font-ui text-xs text-foreground outline-none placeholder:text-faint-foreground [&::-webkit-search-cancel-button]:appearance-none"
              />
              <InputClear
                aria-label="Clear torch query"
                className="grid size-5 shrink-0 place-items-center rounded-control text-xs text-muted-foreground hover:bg-white/10 hover:text-foreground"
              >
                <span aria-hidden="true">×</span>
              </InputClear>
            </InputGroup>
          </Field>
          <Button
            type="submit"
            disabled={isRunOver}
            focusableWhenDisabled
            className="h-9 shrink-0 rounded-control bg-primary px-3.5 font-ui text-xs font-semibold text-primary-foreground hover:bg-primary/90 data-disabled:cursor-not-allowed data-disabled:bg-white/10 data-disabled:text-muted-foreground"
          >
            Cast torch
          </Button>
        </form>

        <p className="min-w-0 rounded-control border border-divider bg-background/60 px-2.5 py-2 font-mono text-[11px] leading-4 text-secondary-foreground lg:flex-1">
          {status}
        </p>
      </div>

      <Toolbar
        aria-label="Dungeon strata jump"
        className="flex flex-wrap items-center gap-1.5"
      >
        <span className="mr-1 font-ui text-[11px] font-medium text-muted-foreground">
          Strata:
        </span>
        {strata.map((stratum) => {
          const foundInStratum = stratum.rooms.filter((room) =>
            discoveredIds.has(room.id),
          ).length;
          const isOpen = openStrata.includes(stratum.id);
          return (
            <ToolbarButton
              key={stratum.id}
              aria-label={`Jump ${stratum.code}`}
              onClick={() => onJumpToStratum(stratum)}
              className={`rounded-control border px-2 py-1 font-mono text-[11px] leading-3.5 tabular-nums transition-colors ${
                isOpen
                  ? "border-primary/50 bg-primary/18 text-foreground"
                  : foundInStratum > 0
                    ? "border-primary/25 bg-card text-secondary-foreground hover:border-primary/45"
                    : "border-divider bg-background/60 text-muted-foreground hover:border-border hover:text-foreground"
              }`}
            >
              {stratum.code}
              {foundInStratum > 0 ? (
                <span className="ml-1 text-primary">·{foundInStratum}</span>
              ) : null}
            </ToolbarButton>
          );
        })}
      </Toolbar>
    </div>
  );
}
