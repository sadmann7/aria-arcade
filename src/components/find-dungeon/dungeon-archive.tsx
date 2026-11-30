"use client";

import type { ChangeDetails } from "@ui-sdk/core";

import {
  Accordion,
  type AccordionController,
  AccordionHeader,
  AccordionItem,
  AccordionPanel,
  AccordionTrigger,
  type AccordionValueChangeReason,
} from "@ui-sdk/react/accordion";
import * as React from "react";

import {
  type DungeonRoom,
  type DungeonStratum,
  formatRoomNumber,
  REQUIRED_KEY_IDS,
} from "@/lib/find-dungeon/dungeon";

import styles from "./find-dungeon.module.css";

interface RoomRowProps {
  room: DungeonRoom;
  isDiscovered: boolean;
  isBlocked: boolean;
  blockedNonce: number;
  isRecentlyIlluminated: boolean;
  lootStatus: "none" | "floor" | "satchel" | "consumed";
  onRoomOpenChange: (
    room: DungeonRoom,
    open: boolean,
    details: ChangeDetails<AccordionValueChangeReason>,
  ) => void;
}

function roomAccent(kind: DungeonRoom["kind"]) {
  switch (kind) {
    case "entry":
      return {
        border: "border-primary/45",
        badge: "border-primary/40 bg-primary/15 text-primary",
        label: "Entry Hall",
      };
    case "key":
      return {
        border: "border-primary/65",
        badge: "border-primary/50 bg-primary/20 text-primary",
        label: "Key Vault",
      };
    case "stairs":
      return {
        border: "border-primary",
        badge: "border-primary/60 bg-primary/25 text-primary",
        label: "Exit Gate",
      };
    case "healing":
      return {
        border: "border-emerald-400/45",
        badge: "border-emerald-400/40 bg-emerald-400/15 text-emerald-300",
        label: "Apothecary",
      };
    case "mimic":
      return {
        border: "border-destructive/65",
        badge: "border-destructive/50 bg-destructive/20 text-destructive",
        label: "Mimic Ambush",
      };
    case "lore":
      return {
        border: "border-amber-300/35",
        badge: "border-amber-300/35 bg-amber-300/12 text-amber-200",
        label: "Archive Note",
      };
    default:
      return {
        border: "border-border",
        badge: "border-divider bg-white/5 text-muted-foreground",
        label: "Illuminated",
      };
  }
}

const RoomRow = React.memo(function RoomRow({
  room,
  isDiscovered,
  isBlocked,
  blockedNonce,
  isRecentlyIlluminated,
  lootStatus,
  onRoomOpenChange,
}: RoomRowProps) {
  const accent = roomAccent(room.kind);
  const padded = formatRoomNumber(room.number);
  const itemRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (blockedNonce === 0) return;
    for (const animation of itemRef.current?.getAnimations() ?? []) {
      animation.cancel();
      animation.play();
    }
  }, [blockedNonce]);

  return (
    <AccordionItem
      ref={itemRef}
      value={room.id}
      data-discovered={isDiscovered ? "" : undefined}
      data-blocked={isBlocked ? String(blockedNonce) : undefined}
      onOpenChange={(open, details) => onRoomOpenChange(room, open, details)}
      className={`rounded-control border transition-colors ${
        isDiscovered
          ? `${accent.border} bg-card/85`
          : isBlocked
            ? `border-destructive/75 bg-destructive/10 ${styles.blockedLatch}`
            : "border-divider bg-background/55 hover:border-border"
      } ${isRecentlyIlluminated ? styles.torchIgnite : ""}`}
    >
      <AccordionHeader render={<h3 className="m-0" />}>
        <AccordionTrigger className="group flex w-full items-center justify-between gap-3 px-3 py-2 text-left font-ui text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset">
          <span className="flex min-w-0 items-center gap-2.5">
            <span
              className={`shrink-0 font-mono text-[11px] tabular-nums ${
                isDiscovered ? "text-primary" : "text-faint-foreground"
              }`}
            >
              {padded}
            </span>{" "}
            {isDiscovered ? (
              <span className="truncate font-semibold text-foreground">
                {room.name}
              </span>
            ) : (
              <span className="flex min-w-0 items-center gap-1.5 truncate text-muted-foreground">
                <svg
                  aria-hidden="true"
                  viewBox="0 0 16 16"
                  className={`size-3 shrink-0 ${
                    isBlocked ? "text-destructive" : "text-faint-foreground"
                  }`}
                >
                  <path
                    d="M5 7V5a3 3 0 0 1 6 0v2M4 7h8v6H4V7Z"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinejoin="round"
                  />
                </svg>
                <span className="truncate">{room.sealedLabel}</span>
              </span>
            )}
          </span>{" "}
          <span className="flex shrink-0 items-center gap-2">
            {isDiscovered ? (
              <span
                className={`rounded-control border px-1.5 py-0.5 font-mono text-[10px] leading-3 ${accent.badge}`}
              >
                {accent.label}
              </span>
            ) : isBlocked ? (
              <span className="rounded-control border border-destructive/50 bg-destructive/15 px-1.5 py-0.5 font-mono text-[10px] leading-3 text-destructive">
                Sealed · Use Ctrl+F
              </span>
            ) : (
              <span
                aria-hidden="true"
                className="font-mono text-[10px] text-faint-foreground"
              >
                Sealed
              </span>
            )}
            <span
              aria-hidden="true"
              className="text-muted-foreground transition-transform group-data-open:rotate-90"
            >
              ▸
            </span>
          </span>
        </AccordionTrigger>
      </AccordionHeader>
      <AccordionPanel
        data-room-id={room.id}
        data-stratum-id={room.stratumId}
        className="m-0 border-0 p-0"
      >
        <div className="flex flex-col gap-2 border-t border-divider bg-background/70 px-3.5 py-2.5 font-ui text-xs leading-5 text-secondary-foreground">
          <p>{room.text}</p>
          {room.kind === "entry" ? (
            <div className="grid gap-1.5 rounded-control border border-primary/25 bg-primary/8 p-2.5 text-[11px] leading-4 text-foreground sm:grid-cols-2">
              <div>
                <span className="font-mono text-[10px] tracking-wider text-primary uppercase">
                  Progression Targets
                </span>
                <p className="mt-0.5 text-secondary-foreground">
                  Search{" "}
                  <strong className="font-mono text-primary">
                    obsidian key
                  </strong>
                  ,{" "}
                  <strong className="font-mono text-primary">
                    brass sigil
                  </strong>
                  ,{" "}
                  <strong className="font-mono text-primary">
                    starlight key
                  </strong>
                  , then{" "}
                  <strong className="font-mono text-primary">
                    descending stairs
                  </strong>
                  .
                </p>
              </div>
              <div>
                <span className="font-mono text-[10px] tracking-wider text-emerald-300 uppercase">
                  Recovery &amp; Traps
                </span>
                <p className="mt-0.5 text-secondary-foreground">
                  Heal via{" "}
                  <strong className="font-mono text-emerald-300">
                    ember flask
                  </strong>
                  ,{" "}
                  <strong className="font-mono text-emerald-300">
                    moonpetal herb
                  </strong>
                  , or{" "}
                  <strong className="font-mono text-emerald-300">
                    amber tonic
                  </strong>
                  . Avoid greedy words like{" "}
                  <strong className="font-mono text-destructive">gold</strong>,{" "}
                  <strong className="font-mono text-destructive">
                    diamond
                  </strong>
                  ,{" "}
                  <strong className="font-mono text-destructive">sword</strong>,{" "}
                  <strong className="font-mono text-destructive">
                    treasure
                  </strong>
                  ,{" "}
                  <strong className="font-mono text-destructive">crown</strong>.
                </p>
              </div>
            </div>
          ) : null}
          {room.loot ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-divider bg-card/90 px-2.5 py-1.5 font-mono text-[11px]">
              <span
                className={
                  room.loot.kind === "cursed"
                    ? "text-destructive"
                    : room.loot.kind === "healing"
                      ? "text-emerald-300"
                      : "text-primary"
                }
              >
                {room.loot.name}
              </span>
              {isDiscovered ? (
                <span className="text-muted-foreground">
                  {lootStatus === "satchel"
                    ? "Carried in Satchel"
                    : lootStatus === "consumed"
                      ? "Consumed"
                      : room.loot.kind === "cursed"
                        ? "Mimic bait in Room Loot — do not pack"
                        : "Dropped into Discovered Room Loot"}
                </span>
              ) : null}
            </div>
          ) : null}
          {room.kind === "stairs" && isDiscovered ? (
            <p className="rounded-control border border-primary/35 bg-primary/10 px-2.5 py-1.5 font-mono text-[11px] text-primary">
              Pack all {REQUIRED_KEY_IDS.length} keys inside your Satchel, then
              press Descend stairs in the Sanctum Gate panel to escape.
            </p>
          ) : null}
        </div>
      </AccordionPanel>
    </AccordionItem>
  );
});

interface StratumSectionProps {
  stratum: DungeonStratum;
  controller: AccordionController;
  defaultOpenRooms: string[];
  discoveredIds: ReadonlySet<string>;
  blockedRoom: { id: string; nonce: number } | null;
  lastIlluminatedRoomId: string | null;
  satchelIdSet: ReadonlySet<string>;
  roomLootIdSet: ReadonlySet<string>;
  consumedItemIds: ReadonlySet<string>;
  onRoomOpenChange: (
    room: DungeonRoom,
    open: boolean,
    details: ChangeDetails<AccordionValueChangeReason>,
  ) => void;
}

const StratumSection = React.memo(function StratumSection({
  stratum,
  controller,
  defaultOpenRooms,
  discoveredIds,
  blockedRoom,
  lastIlluminatedRoomId,
  satchelIdSet,
  roomLootIdSet,
  consumedItemIds,
  onRoomOpenChange,
}: StratumSectionProps) {
  let illuminatedCount = 0;
  for (const room of stratum.rooms) {
    if (discoveredIds.has(room.id)) illuminatedCount++;
  }

  return (
    <AccordionItem
      value={stratum.id}
      data-stratum-section={stratum.id}
      className="rounded-card border border-border bg-card/75"
    >
      <AccordionHeader render={<h2 className="m-0" />}>
        <AccordionTrigger className="group flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left outline-none hover:bg-white/4 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset">
          <span className="flex min-w-0 items-center gap-2.5">
            <span className="rounded-control border border-primary/35 bg-primary/12 px-2 py-0.5 font-mono text-xs font-semibold text-primary">
              {stratum.code}
            </span>{" "}
            <span className="min-w-0">
              <span className="block truncate font-display text-sm leading-5 text-foreground">
                {stratum.name}
              </span>{" "}
              <span className="block truncate font-ui text-[11px] leading-4 text-muted-foreground">
                {stratum.subtitle}
              </span>
            </span>
          </span>{" "}
          <span className="flex shrink-0 items-center gap-2.5 font-mono text-[11px] text-muted-foreground tabular-nums">
            <span className="hidden sm:inline">
              {formatRoomNumber(stratum.startRoom)}–
              {formatRoomNumber(stratum.endRoom)}
            </span>{" "}
            <span
              className={
                illuminatedCount > 0 ? "font-semibold text-primary" : ""
              }
            >
              {illuminatedCount}/{stratum.rooms.length}
            </span>
            <span
              aria-hidden="true"
              className="text-muted-foreground transition-transform group-data-open:rotate-90"
            >
              ▸
            </span>
          </span>
        </AccordionTrigger>
      </AccordionHeader>
      <AccordionPanel
        data-stratum-panel={stratum.id}
        className="m-0 border-0 p-0"
      >
        <div className="border-t border-divider p-2.5">
          <Accordion
            multiple
            hiddenUntilFound
            aria-label={`Stratum ${stratum.code}`}
            defaultValue={defaultOpenRooms}
            controller={controller}
            className="flex flex-col gap-1.5"
          >
            {stratum.rooms.map((room) => {
              const lootId = room.loot?.id;
              const lootStatus = !lootId
                ? "none"
                : consumedItemIds.has(lootId)
                  ? "consumed"
                  : satchelIdSet.has(lootId)
                    ? "satchel"
                    : roomLootIdSet.has(lootId)
                      ? "floor"
                      : "none";

              return (
                <RoomRow
                  key={room.id}
                  room={room}
                  isDiscovered={discoveredIds.has(room.id)}
                  isBlocked={blockedRoom?.id === room.id}
                  blockedNonce={
                    blockedRoom?.id === room.id ? blockedRoom.nonce : 0
                  }
                  isRecentlyIlluminated={lastIlluminatedRoomId === room.id}
                  lootStatus={lootStatus}
                  onRoomOpenChange={onRoomOpenChange}
                />
              );
            })}
          </Accordion>
        </div>
      </AccordionPanel>
    </AccordionItem>
  );
});

interface DungeonArchiveProps {
  strata: DungeonStratum[];
  strataController: AccordionController;
  roomControllers: Record<string, AccordionController>;
  discoveredIds: ReadonlySet<string>;
  blockedRoom: { id: string; nonce: number } | null;
  lastIlluminatedRoomId: string | null;
  satchelIdSet: ReadonlySet<string>;
  roomLootIdSet: ReadonlySet<string>;
  consumedItemIds: ReadonlySet<string>;
  onOpenStrataChange: (
    next: string[],
    details: ChangeDetails<AccordionValueChangeReason>,
  ) => void;
  onRoomOpenChange: (
    room: DungeonRoom,
    open: boolean,
    details: ChangeDetails<AccordionValueChangeReason>,
  ) => void;
}

const INITIAL_STRATA = ["stratum-01"];
const INITIAL_STRATUM_01_ROOMS = ["room-001"];
const EMPTY_ROOMS: string[] = [];

export const DungeonArchive = React.memo(function DungeonArchive({
  strata,
  strataController,
  roomControllers,
  discoveredIds,
  blockedRoom,
  lastIlluminatedRoomId,
  satchelIdSet,
  roomLootIdSet,
  consumedItemIds,
  onOpenStrataChange,
  onRoomOpenChange,
}: DungeonArchiveProps) {
  return (
    <Accordion
      multiple
      hiddenUntilFound
      aria-label="Dungeon strata"
      defaultValue={INITIAL_STRATA}
      controller={strataController}
      onValueChange={onOpenStrataChange}
      className="flex flex-col gap-2.5"
    >
      {strata.map((stratum) => {
        const controller = roomControllers[stratum.id];
        if (!controller) return null;
        return (
          <StratumSection
            key={stratum.id}
            stratum={stratum}
            controller={controller}
            defaultOpenRooms={
              stratum.id === "stratum-01"
                ? INITIAL_STRATUM_01_ROOMS
                : EMPTY_ROOMS
            }
            discoveredIds={discoveredIds}
            blockedRoom={blockedRoom}
            lastIlluminatedRoomId={lastIlluminatedRoomId}
            satchelIdSet={satchelIdSet}
            roomLootIdSet={roomLootIdSet}
            consumedItemIds={consumedItemIds}
            onRoomOpenChange={onRoomOpenChange}
          />
        );
      })}
    </Accordion>
  );
});
