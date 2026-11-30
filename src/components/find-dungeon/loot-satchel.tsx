"use client";

import type { TreeReorderRow } from "@ui-sdk/core";

import { Button } from "@ui-sdk/react/button";
import {
  Tree,
  TreeItem,
  TreeItemIndicator,
  TreeItemLabel,
  visibleTreeRows,
} from "@ui-sdk/react/tree";
import * as React from "react";
import { flushSync } from "react-dom";

import type {
  LootReorderChangeDetails,
  LootReorderController,
} from "@/lib/find-dungeon/loot-reorder";

import {
  BRANCH_ROOM_LOOT,
  BRANCH_SATCHEL,
  getLootParent,
  getRoomLootItemIds,
  getSatchelItemIds,
  type LootItem,
  lootRowsToTreeData,
  REQUIRED_KEY_IDS,
  STARTER_ITEM_ID,
} from "@/lib/find-dungeon/dungeon";

import { LootReorderRoot } from "./loot-reorder-parts";

const DISABLED_KEYS = [BRANCH_ROOM_LOOT, BRANCH_SATCHEL, STARTER_ITEM_ID];
const ALL_BRANCHES = [BRANCH_ROOM_LOOT, BRANCH_SATCHEL];

interface LootSatchelProps {
  lootRows: TreeReorderRow[];
  lootById: Record<string, LootItem>;
  lootLabels: Record<string, string>;
  expandedBranches: string[];
  onExpandedBranchesChange: (expanded: string[]) => void;
  reorderController: LootReorderController;
  selectedLootId: string | null;
  onSelectedLootChange: (value: string | null) => void;
  onLootRowsChange: (
    rows: TreeReorderRow[],
    details: LootReorderChangeDetails,
  ) => void;
  onConsumeItem: (itemId: string) => void;
  hasFoundStairs: boolean;
  isEscaped: boolean;
  isFallen: boolean;
  onEscape: () => void;
}

function ItemGlyph({ kind }: { kind: LootItem["kind"] }) {
  if (kind === "key") {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 16 16"
        className="size-3.5 shrink-0 text-primary"
      >
        <circle
          cx="5.5"
          cy="6.5"
          r="3"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
        />
        <path
          d="M8 8.5L13.5 14M11 11.5L13 9.5M12.5 13L14.5 11"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  if (kind === "healing") {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 16 16"
        className="size-3.5 shrink-0 text-emerald-400"
      >
        <path
          d="M6 2h4M7 2v3l-3.5 6A2 2 0 0 0 5.2 14h5.6a2 2 0 0 0 1.7-3L9 5V2"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (kind === "cursed") {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 16 16"
        className="size-3.5 shrink-0 text-destructive"
      >
        <path
          d="M3 5l2.5 3L8 4l2.5 4L13 5v6H3V5Z"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 16 16"
      className="size-3.5 shrink-0 text-amber-300"
    >
      <path
        d="M5 4h6l1 7H4l1-7ZM6 4V2.5h4V4M4.5 11h7v2h-7v-2Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function itemBadge(item: LootItem) {
  if (item.kind === "key") {
    return {
      text: "Key",
      className: "border-primary/40 bg-primary/15 text-primary",
    };
  }
  if (item.kind === "healing") {
    return {
      text: `+${item.healAmount ?? 25} HP`,
      className: "border-emerald-400/35 bg-emerald-400/12 text-emerald-300",
    };
  }
  if (item.kind === "cursed") {
    return {
      text: "Cursed",
      className: "border-destructive/45 bg-destructive/15 text-destructive",
    };
  }
  return {
    text: "Pinned",
    className: "border-border bg-white/5 text-muted-foreground",
  };
}

export function LootSatchel({
  lootRows,
  lootById,
  lootLabels,
  expandedBranches,
  onExpandedBranchesChange,
  reorderController,
  selectedLootId,
  onSelectedLootChange,
  onLootRowsChange,
  onConsumeItem,
  hasFoundStairs,
  isEscaped,
  isFallen,
  onEscape,
}: LootSatchelProps) {
  const satchelIds = getSatchelItemIds(lootRows);
  const roomLootIds = getRoomLootItemIds(lootRows);
  const carriedKeySet = new Set(
    satchelIds.filter((id) =>
      (REQUIRED_KEY_IDS as readonly string[]).includes(id),
    ),
  );
  const hasAllKeys = carriedKeySet.size === REQUIRED_KEY_IDS.length;
  const canEscape = hasFoundStairs && hasAllKeys && !isEscaped && !isFallen;

  const selectedItem = selectedLootId ? lootById[selectedLootId] : undefined;
  const selectedParent = selectedLootId
    ? getLootParent(lootRows, selectedLootId)
    : null;
  const canPackSelected =
    Boolean(selectedItem) &&
    selectedParent === BRANCH_ROOM_LOOT &&
    !isFallen &&
    !isEscaped;
  const canConsumeSelected =
    selectedItem?.kind === "healing" &&
    selectedParent === BRANCH_SATCHEL &&
    !isFallen &&
    !isEscaped;

  function onTreeAction(value: string, details: { event?: Event }) {
    if (isFallen || isEscaped) return;
    if (!(details.event instanceof KeyboardEvent)) return;
    if (DISABLED_KEYS.includes(value)) return;
    const item = lootById[value];
    if (!item) return;
    const parent = getLootParent(lootRows, value);
    if (parent === BRANCH_ROOM_LOOT) {
      reorderController.lootToSatchel(value);
      return;
    }
    if (parent === BRANCH_SATCHEL && item.kind === "healing") {
      onConsumeItem(value);
    }
  }

  return (
    <section
      id="find-dungeon-satchel"
      tabIndex={-1}
      aria-label="Loot and satchel panel"
      className="silk-glass flex shrink-0 flex-col gap-2.5 rounded-card p-3 outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <div className="flex items-center justify-between gap-2 border-b border-divider pb-2">
        <div>
          <h2 className="font-display text-sm leading-5 tracking-[-0.01em] text-foreground">
            Loot &amp; Satchel
          </h2>
          <p className="font-ui text-xs leading-4 text-muted-foreground">
            Drag items into Satchel or use Space + ↑/↓
          </p>
        </div>
        <span className="rounded-control border border-primary/35 bg-primary/12 px-2 py-0.5 font-mono text-xs font-semibold text-primary tabular-nums">
          {carriedKeySet.size}/3 keys
        </span>
      </div>

      <div
        aria-label="Required dungeon keys"
        className="grid grid-cols-3 gap-1.5"
      >
        {REQUIRED_KEY_IDS.map((keyId) => {
          const item = lootById[keyId];
          const isHeld = carriedKeySet.has(keyId);
          return (
            <div
              key={keyId}
              data-held={isHeld ? "" : undefined}
              className="flex flex-col items-center gap-0.5 rounded-control border border-divider bg-background/60 px-1.5 py-1.5 text-center data-held:border-primary/60 data-held:bg-primary/14"
            >
              <span
                aria-hidden="true"
                className={
                  isHeld
                    ? "text-xs text-primary"
                    : "text-xs text-faint-foreground"
                }
              >
                {isHeld ? "◆" : "◇"}
              </span>
              <span
                className={
                  isHeld
                    ? "truncate font-ui text-[11px] leading-3.5 font-semibold text-foreground"
                    : "truncate font-ui text-[11px] leading-3.5 text-muted-foreground"
                }
              >
                {item?.name.replace(" Key", "").replace(" Sigil", "") ?? keyId}
              </span>
            </div>
          );
        })}
      </div>

      <LootReorderRoot
        aria-label="Satchel organizer"
        rows={lootRows}
        onRowsChange={onLootRowsChange}
        disabledKeys={DISABLED_KEYS}
        labels={lootLabels}
        controller={reorderController}
        className="flex flex-col gap-2"
      >
        {(reorderState) => {
          const isMoving = reorderState.movingKey !== null;
          const activeExpanded = isMoving ? ALL_BRANCHES : expandedBranches;
          const treeData = lootRowsToTreeData(reorderState.rows, lootById);
          const visibleRows = visibleTreeRows(treeData, activeExpanded);

          function ensureBranchesExpanded() {
            if (expandedBranches.length < ALL_BRANCHES.length) {
              // Commits both branches before createTreeReorder snapshots mounted rows.
              flushSync(() => onExpandedBranchesChange(ALL_BRANCHES));
            }
          }

          return (
            <Tree
              aria-label="Loot and satchel"
              items={treeData}
              expanded={activeExpanded}
              onExpandedChange={(next) => {
                if (isMoving) return;
                onExpandedBranchesChange(next);
              }}
              value={selectedLootId}
              onValueChange={onSelectedLootChange}
              onAction={onTreeAction}
              className="flex flex-col gap-1 rounded-control border border-divider bg-background/70 p-2"
            >
              {visibleRows.map(({ item, level }) => {
                const isBranch =
                  item.value === BRANCH_ROOM_LOOT ||
                  item.value === BRANCH_SATCHEL;
                const loot = lootById[item.value];
                const isDisabled = DISABLED_KEYS.includes(item.value);
                const isGrabbed = reorderState.movingKey === item.value;
                const isDragging = reorderState.isDragging && isGrabbed;
                const badge = loot ? itemBadge(loot) : null;
                const branchCount =
                  item.value === BRANCH_ROOM_LOOT
                    ? roomLootIds.length
                    : item.value === BRANCH_SATCHEL
                      ? satchelIds.length
                      : 0;

                return (
                  <TreeItem
                    key={item.value}
                    value={item.value}
                    ref={(el) =>
                      el
                        ? reorderState.api.reorder.bind(el, item.value)
                        : undefined
                    }
                    data-grabbed={isGrabbed ? "" : undefined}
                    data-dragging={isDragging ? "" : undefined}
                    onPointerDown={(event) => {
                      if (isDisabled || isFallen || isEscaped) return;
                      ensureBranchesExpanded();
                      reorderState.api.reorder.pointerdown(
                        event.nativeEvent,
                        item.value,
                      );
                    }}
                    onKeyDown={(event) => {
                      if (
                        (isFallen || isEscaped) &&
                        !(
                          isMoving &&
                          (event.key === "Escape" || event.key === "Tab")
                        )
                      ) {
                        return;
                      }
                      if (event.ctrlKey || event.metaKey || event.altKey) {
                        return;
                      }
                      if (!isMoving && (event.key !== " " || isDisabled)) {
                        return;
                      }
                      if (!isMoving && event.key === " ") {
                        ensureBranchesExpanded();
                      }
                      const wasHandled = reorderState.api.keydown(
                        event.nativeEvent,
                        item.value,
                      );
                      if (
                        event.key !== "Tab" &&
                        (wasHandled ||
                          event.nativeEvent.defaultPrevented ||
                          isMoving)
                      ) {
                        event.preventDefault();
                      }
                    }}
                    className="group rounded-control outline-none select-none focus-visible:ring-2 focus-visible:ring-ring data-grabbed:bg-primary/18 data-grabbed:ring-2 data-grabbed:ring-primary"
                  >
                    <TreeItemLabel
                      className={`flex min-h-7 items-center justify-between gap-2 rounded-control px-2 py-1 font-ui text-xs transition-colors hover:bg-white/6 data-selected:bg-white/10 ${
                        level === 2 ? "pl-6" : "pl-1.5 font-semibold"
                      } ${!isDisabled ? "cursor-grab touch-none active:cursor-grabbing" : "cursor-pointer"}`}
                    >
                      <span className="flex min-w-0 items-center gap-1.5">
                        {isBranch ? (
                          <TreeItemIndicator className="inline-flex size-4 shrink-0 items-center justify-center text-muted-foreground transition-transform data-expanded:rotate-90">
                            <span aria-hidden="true">▸</span>
                          </TreeItemIndicator>
                        ) : (
                          <>
                            <span
                              aria-hidden="true"
                              className={`font-mono text-[10px] ${
                                isDisabled
                                  ? "text-faint-foreground/40"
                                  : "text-muted-foreground"
                              }`}
                            >
                              ⋮⋮
                            </span>
                            {loot ? <ItemGlyph kind={loot.kind} /> : null}
                          </>
                        )}
                        <span
                          className={`truncate ${
                            isBranch
                              ? "text-foreground"
                              : loot?.kind === "cursed"
                                ? "text-destructive"
                                : "text-secondary-foreground"
                          }`}
                        >
                          {item.label}
                        </span>
                      </span>{" "}
                      {isBranch ? (
                        <span
                          aria-hidden="true"
                          className="shrink-0 rounded-control bg-white/6 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground tabular-nums"
                        >
                          {branchCount}
                        </span>
                      ) : badge ? (
                        <span
                          className={`shrink-0 rounded-control border px-1.5 py-0.5 font-mono text-[10px] leading-3 ${badge.className}`}
                        >
                          {badge.text}
                        </span>
                      ) : null}
                    </TreeItemLabel>
                  </TreeItem>
                );
              })}
            </Tree>
          );
        }}
      </LootReorderRoot>

      <p className="min-h-8 rounded-control border border-divider bg-background/50 px-2.5 py-1.5 font-ui text-xs leading-4 text-secondary-foreground">
        {selectedItem
          ? selectedItem.description
          : roomLootIds.length > 0
            ? "Select an item to pack into Satchel, or drag it below Satchel."
            : "Illuminate key or apothecary chambers with Ctrl+F to uncover loot."}
      </p>

      <div className="flex gap-2">
        <Button
          disabled={!canPackSelected}
          focusableWhenDisabled
          onClick={() => {
            if (selectedLootId && canPackSelected) {
              reorderController.lootToSatchel(selectedLootId);
            }
          }}
          className="flex-1 rounded-control border border-primary/45 bg-primary/18 px-2 py-1.5 font-ui text-[11px] leading-4 font-semibold whitespace-nowrap text-foreground transition-colors hover:bg-primary/28 data-disabled:cursor-not-allowed data-disabled:border-divider data-disabled:bg-white/4 data-disabled:text-muted-foreground"
        >
          Pack selected item
        </Button>
        <Button
          disabled={!canConsumeSelected}
          focusableWhenDisabled
          onClick={() => {
            if (selectedLootId && canConsumeSelected) {
              onConsumeItem(selectedLootId);
            }
          }}
          className="flex-1 rounded-control border border-emerald-400/40 bg-emerald-400/14 px-2 py-1.5 font-ui text-[11px] leading-4 font-semibold whitespace-nowrap text-foreground transition-colors hover:bg-emerald-400/24 data-disabled:cursor-not-allowed data-disabled:border-divider data-disabled:bg-white/4 data-disabled:text-muted-foreground"
        >
          Consume selected tonic
        </Button>
      </div>

      <div className="flex flex-col gap-2 rounded-control border border-primary/25 bg-card/90 p-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="font-ui text-xs font-semibold text-foreground">
            Sanctum Gate
          </span>
          <span className="font-mono text-[11px] text-muted-foreground">
            {hasFoundStairs ? "Room 489 revealed" : "Hidden in Stratum 10"}
          </span>
        </div>
        <Button
          disabled={!canEscape}
          focusableWhenDisabled
          onClick={onEscape}
          className="w-full rounded-control bg-primary px-3 py-2 font-ui text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90 data-disabled:cursor-not-allowed data-disabled:border data-disabled:border-divider data-disabled:bg-white/5 data-disabled:text-muted-foreground"
        >
          Descend stairs
        </Button>
      </div>
    </section>
  );
}
