"use client";

import {
  announce,
  type ChangeDetails,
  prepareAnnouncements,
  type TreeReorderRow,
} from "@ui-sdk/core";
import {
  type AccordionController,
  type AccordionValueChangeReason,
  createAccordionController,
} from "@ui-sdk/react/accordion";
import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import {
  createInputController,
  Input,
  InputClear,
  InputGroup,
} from "@ui-sdk/react/input";
import {
  shortcuts,
  useShortcut,
  useShortcutHint,
} from "@ui-sdk/react/shortcuts";
import { Toggle } from "@ui-sdk/react/toggle";
import { Toolbar, ToolbarButton } from "@ui-sdk/react/toolbar";
import Link from "next/link";
import * as React from "react";

import { hasWebMcp, registerDungeonWebMcp } from "@/lib/find-dungeon/agent";
import {
  createDungeonAudio,
  type DungeonAudio,
} from "@/lib/find-dungeon/audio";
import {
  appendRoomLootRow,
  BRANCH_ROOM_LOOT,
  BRANCH_SATCHEL,
  createDungeon,
  createInitialLootRows,
  CURSED_BITE_DAMAGE,
  type DungeonRoom,
  formatRoomNumber,
  getLootParent,
  getRoomLootItemIds,
  getSatchelItemIds,
  HEAL_AMOUNT,
  MAX_HP,
  MIMIC_DAMAGE,
  normalizeLootRows,
  removeLootRow,
  REQUIRED_KEY_IDS,
  TOTAL_ROOMS,
} from "@/lib/find-dungeon/dungeon";
import {
  createLootReorderController,
  type LootReorderChangeDetails,
} from "@/lib/find-dungeon/loot-reorder";

import { DungeonArchive } from "./dungeon-archive";
import styles from "./find-dungeon.module.css";
import { LootSatchel } from "./loot-satchel";

const DUNGEON = createDungeon();
const DUNGEON_SCOPE = "find-dungeon";

const LOOT_LABELS: Record<string, string> = {
  [BRANCH_ROOM_LOOT]: "Discovered Room Loot",
  [BRANCH_SATCHEL]: "Satchel",
  ...Object.fromEntries(
    Object.values(DUNGEON.lootById).map((item) => [item.id, item.name]),
  ),
};

const KEY_HINTS = [
  { key: "Control or Command F", cap: "Ctrl+F", hint: "Illuminate dark room" },
  { key: "Slash", cap: "/", hint: "Torch Search" },
  { key: "Space and Arrows", cap: "Space + ↑↓", hint: "Move loot to Satchel" },
  { key: "Enter", cap: "Enter", hint: "Quick loot or drink" },
];

type RunStatus = "exploring" | "escaped" | "fallen";

interface ChronicleEntry {
  id: number;
  tone: "neutral" | "gold" | "heal" | "danger";
  message: string;
}

interface DungeonState {
  runId: number;
  hp: number;
  status: RunStatus;
  discoveredIds: Set<string>;
  openStrata: string[];
  lootRows: TreeReorderRow[];
  expandedLootBranches: string[];
  consumedItemIds: Set<string>;
  mimicsTriggered: number;
  blockedRoom: { id: string; nonce: number } | null;
  lastIlluminatedRoomId: string | null;
  dangerNonce: number;
  torchStatus: string;
  chronicle: ChronicleEntry[];
  nextLogId: number;
}

function createInitialState(runId = 1): DungeonState {
  return {
    runId,
    hp: MAX_HP,
    status: "exploring",
    discoveredIds: new Set(["room-001"]),
    openStrata: ["stratum-01"],
    lootRows: createInitialLootRows(),
    expandedLootBranches: [BRANCH_ROOM_LOOT, BRANCH_SATCHEL],
    consumedItemIds: new Set(),
    mimicsTriggered: 0,
    blockedRoom: null,
    lastIlluminatedRoomId: null,
    dangerNonce: 0,
    torchStatus: "Ready · Press Ctrl+F or use Torch Search (/)",
    chronicle: [
      {
        id: 1,
        tone: "gold",
        message:
          "Entered Threshold Halls. 499 chambers lie sealed in darkness.",
      },
    ],
    nextLogId: 2,
  };
}

function pushChronicle(
  state: DungeonState,
  tone: ChronicleEntry["tone"],
  message: string,
) {
  return {
    chronicle: [
      { id: state.nextLogId, tone, message },
      ...state.chronicle,
    ].slice(0, 14),
    nextLogId: state.nextLogId + 1,
  };
}

function subscribeToNothing() {
  return () => {};
}

function isEditableElement(element: Element | null) {
  if (!element) return false;
  return (
    element.closest("input, textarea, select, [contenteditable='true']") !==
    null
  );
}

export function FindDungeon() {
  const [game, setGame] = React.useState<DungeonState>(() =>
    createInitialState(1),
  );
  const [torchQuery, setTorchQuery] = React.useState("");
  const [selectedLootId, setSelectedLootId] = React.useState<string | null>(
    null,
  );
  const [hasSound, setHasSound] = React.useState(true);

  const [torchInputController] = React.useState(createInputController);
  const [reorderController] = React.useState(createLootReorderController);
  const [strataController] = React.useState(createAccordionController);
  const [roomControllers] = React.useState<Record<string, AccordionController>>(
    () =>
      Object.fromEntries(
        DUNGEON.strata.map((stratum) => [
          stratum.id,
          createAccordionController(),
        ]),
      ),
  );

  const archiveRef = React.useRef<HTMLDivElement>(null);
  const audioRef = React.useRef<DungeonAudio | null>(null);
  const scrollRafRef = React.useRef<number | null>(null);
  const hasSoundRef = React.useRef(hasSound);
  const gameRef = React.useRef<DungeonState>(game);
  const searchCursorRef = React.useRef<{ query: string; index: number }>({
    query: "",
    index: -1,
  });

  React.useEffect(() => {
    hasSoundRef.current = hasSound;
  }, [hasSound]);

  const scheduleScroll = React.useCallback((callback: () => void) => {
    if (scrollRafRef.current !== null) {
      cancelAnimationFrame(scrollRafRef.current);
    }
    scrollRafRef.current = requestAnimationFrame(() => {
      scrollRafRef.current = null;
      callback();
    });
  }, []);

  const commitGame = React.useCallback(
    (updater: (current: DungeonState) => DungeonState) => {
      const next = updater(gameRef.current);
      gameRef.current = next;
      setGame(next);
      return next;
    },
    [],
  );

  const isWebMcpReady = React.useSyncExternalStore(
    subscribeToNothing,
    hasWebMcp,
    () => false,
  );

  React.useEffect(() => {
    prepareAnnouncements(document);
    audioRef.current = createDungeonAudio();
    const unregister = registerDungeonWebMcp();
    shortcuts.setScope(DUNGEON_SCOPE, true);
    return () => {
      if (scrollRafRef.current !== null) {
        cancelAnimationFrame(scrollRafRef.current);
        scrollRafRef.current = null;
      }
      shortcuts.setScope(DUNGEON_SCOPE, false);
      unregister();
      audioRef.current?.dispose();
      audioRef.current = null;
    };
  }, []);

  useShortcut(
    "/",
    () => {
      torchInputController.focus();
    },
    {
      scope: DUNGEON_SCOPE,
      description: "Focus Torch Search",
      when: () => !isEditableElement(document.activeElement),
    },
  );

  const torchShortcutHint = useShortcutHint("/");

  const satchelIds = React.useMemo(
    () => getSatchelItemIds(game.lootRows),
    [game.lootRows],
  );
  const roomLootIds = React.useMemo(
    () => getRoomLootItemIds(game.lootRows),
    [game.lootRows],
  );
  const satchelIdSet = React.useMemo(() => new Set(satchelIds), [satchelIds]);
  const roomLootIdSet = React.useMemo(
    () => new Set(roomLootIds),
    [roomLootIds],
  );
  const keysInSatchel = REQUIRED_KEY_IDS.filter((id) =>
    satchelIdSet.has(id),
  ).length;
  const hasFoundStairs = game.discoveredIds.has(DUNGEON.stairsRoomId);
  const hasProgress =
    game.discoveredIds.size > 1 ||
    game.hp < MAX_HP ||
    game.mimicsTriggered > 0 ||
    game.status !== "exploring" ||
    satchelIds.length > 1;

  const playSound = React.useCallback(
    (action: (audio: DungeonAudio) => void) => {
      if (!hasSoundRef.current || !audioRef.current) return;
      action(audioRef.current);
    },
    [],
  );

  const onOpenStrataChange = React.useCallback(
    (next: string[]) => {
      commitGame((current) => ({ ...current, openStrata: next }));
    },
    [commitGame],
  );

  const onRoomOpenChange = React.useCallback(
    (
      room: DungeonRoom,
      open: boolean,
      details: ChangeDetails<AccordionValueChangeReason>,
    ) => {
      if (!open) return;

      const snapshot = gameRef.current;
      if (snapshot.discoveredIds.has(room.id)) {
        return;
      }

      if (snapshot.status !== "exploring") {
        details.cancel();
        announce(
          "Run ended. Press Play again or Reset dungeon to explore sealed rooms.",
        );
        return;
      }

      if (details.reason !== "find-in-page") {
        details.cancel();
        const message =
          "Room sealed in darkness. Use Ctrl+F or Torch Search to illuminate its contents.";
        commitGame((current) => {
          const nonce =
            current.blockedRoom?.id === room.id
              ? current.blockedRoom.nonce + 1
              : 1;
          return {
            ...current,
            blockedRoom: { id: room.id, nonce },
            torchStatus: `Room ${formatRoomNumber(room.number)} is sealed — press Ctrl+F or use Torch Search`,
            ...pushChronicle(
              current,
              "neutral",
              `Latch resisted on Room ${formatRoomNumber(room.number)}. Use Ctrl+F or Torch Search.`,
            ),
          };
        });
        playSound((audio) => audio.playLocked());
        announce(message, { priority: "assertive" });
        return;
      }

      const nextDiscovered = new Set(snapshot.discoveredIds);
      nextDiscovered.add(room.id);
      const nextOpenStrata = snapshot.openStrata.includes(room.stratumId)
        ? snapshot.openStrata
        : [...snapshot.openStrata, room.stratumId];

      let nextHp = snapshot.hp;
      let nextStatus: RunStatus = snapshot.status;
      let nextMimics = snapshot.mimicsTriggered;
      let nextDangerNonce = snapshot.dangerNonce;
      let nextLootRows = snapshot.lootRows;
      let nextExpandedBranches = snapshot.expandedLootBranches;
      let tone: ChronicleEntry["tone"] = "neutral";
      let logLine = `Illuminated Room ${formatRoomNumber(room.number)}: ${room.name}.`;
      let announcement = logLine;
      let announcementPriority: "polite" | "assertive" = "polite";

      if (room.loot) {
        nextLootRows = appendRoomLootRow(snapshot.lootRows, room.loot.id);
        if (!nextExpandedBranches.includes(BRANCH_ROOM_LOOT)) {
          nextExpandedBranches = [...nextExpandedBranches, BRANCH_ROOM_LOOT];
        }
      }

      if (room.kind === "mimic") {
        const damage = room.damage ?? MIMIC_DAMAGE;
        nextHp = Math.max(0, snapshot.hp - damage);
        nextMimics = snapshot.mimicsTriggered + 1;
        nextDangerNonce = snapshot.dangerNonce + 1;
        tone = "danger";
        announcementPriority = "assertive";
        if (nextHp === 0) {
          nextStatus = "fallen";
          reorderController.clearGrabSilently();
          logLine = `Mimic ambush in Room ${formatRoomNumber(room.number)} dealt ${damage} damage. You fell in the archive.`;
          announcement = `${room.name}! Mimic ambush dealt ${damage} damage. Health reached 0.`;
          playSound((audio) => audio.playDefeat());
        } else {
          logLine = `Mimic ambush in Room ${formatRoomNumber(room.number)} (${room.keyword})! -${damage} HP.`;
          announcement = `Mimic ambush in Room ${formatRoomNumber(room.number)}! Lost ${damage} HP. Health is now ${nextHp}.`;
          playSound((audio) => audio.playMimic());
        }
      } else if (room.kind === "key" && room.loot) {
        tone = "gold";
        logLine = `Room ${formatRoomNumber(room.number)} illuminated: found ${room.loot.name}!`;
        announcement = `Illuminated Room ${formatRoomNumber(room.number)}: ${room.name}. Discovered ${room.loot.name}. Move it into your Satchel.`;
        playSound((audio) => audio.playDiscovery("key"));
      } else if (room.kind === "healing" && room.loot) {
        tone = "heal";
        logLine = `Room ${formatRoomNumber(room.number)} illuminated: found ${room.loot.name}.`;
        announcement = `Illuminated Room ${formatRoomNumber(room.number)}: ${room.name}. Discovered ${room.loot.name}.`;
        playSound((audio) => audio.playDiscovery("healing"));
      } else if (room.kind === "stairs") {
        tone = "gold";
        logLine = `Room ${formatRoomNumber(room.number)} illuminated: Descending Stairs revealed!`;
        announcement = `Illuminated Room ${formatRoomNumber(room.number)}: Descending Stairs discovered! Hold all 3 keys in your Satchel to escape.`;
        playSound((audio) => audio.playDiscovery("stairs"));
      } else {
        playSound((audio) => audio.playDiscovery(room.kind));
      }

      const nextState: DungeonState = {
        ...snapshot,
        hp: nextHp,
        status: nextStatus,
        discoveredIds: nextDiscovered,
        openStrata: nextOpenStrata,
        lootRows: nextLootRows,
        expandedLootBranches: nextExpandedBranches,
        mimicsTriggered: nextMimics,
        blockedRoom:
          snapshot.blockedRoom?.id === room.id ? null : snapshot.blockedRoom,
        lastIlluminatedRoomId: room.id,
        dangerNonce: nextDangerNonce,
        torchStatus: logLine,
        ...pushChronicle(snapshot, tone, logLine),
      };

      commitGame(() => nextState);
      if (room.loot) {
        setSelectedLootId(room.loot.id);
      }
      announce(announcement, { priority: announcementPriority });
    },
    [commitGame, playSound, reorderController],
  );

  function onLootRowsChange(
    nextRows: TreeReorderRow[],
    details: LootReorderChangeDetails,
  ) {
    const normalized = normalizeLootRows(nextRows);
    const movedKey = details.key;
    const movedItem = DUNGEON.lootById[movedKey];
    const snapshot = gameRef.current;

    if (snapshot.status !== "exploring") {
      details.silent();
      details.cancel();
      announce("Run ended. Press Play again or Reset dungeon to manage loot.");
      return;
    }

    if (!movedItem) {
      commitGame((current) => ({ ...current, lootRows: normalized }));
      return;
    }

    const previousParent = getLootParent(snapshot.lootRows, movedKey);
    const targetParent = getLootParent(normalized, movedKey);

    if (targetParent === BRANCH_SATCHEL && previousParent !== BRANCH_SATCHEL) {
      if (movedItem.kind === "cursed") {
        details.silent();
        details.cancel();
        const bite = movedItem.biteDamage ?? CURSED_BITE_DAMAGE;
        const nextHp = Math.max(0, snapshot.hp - bite);
        const isDefeated = nextHp === 0;
        const message = isDefeated
          ? `${movedItem.name} bit your hand for ${bite} HP! You fell in the archive.`
          : `${movedItem.name} snaps its jaws! Dropped back to floor (-${bite} HP).`;

        commitGame((current) => ({
          ...current,
          hp: Math.max(0, current.hp - bite),
          status: current.hp - bite <= 0 ? "fallen" : current.status,
          dangerNonce: current.dangerNonce + 1,
          torchStatus: message,
          ...pushChronicle(current, "danger", message),
        }));
        playSound((audio) =>
          isDefeated ? audio.playDefeat() : audio.playMimic(),
        );
        announce(message, { priority: "assertive" });
        return;
      }

      if (movedItem.kind === "healing") {
        details.silent();
        if (snapshot.hp < MAX_HP) {
          const heal = movedItem.healAmount ?? HEAL_AMOUNT;
          const nextHp = Math.min(MAX_HP, snapshot.hp + heal);
          const restored = nextHp - snapshot.hp;
          const withoutItem = removeLootRow(normalized, movedKey);
          const message = `Drank ${movedItem.name} while packing it! Restored +${restored} HP (${nextHp}/${MAX_HP}).`;

          commitGame((current) => {
            const nextConsumed = new Set(current.consumedItemIds);
            nextConsumed.add(movedKey);
            return {
              ...current,
              hp: Math.min(MAX_HP, current.hp + heal),
              lootRows: withoutItem,
              expandedLootBranches: current.expandedLootBranches.includes(
                BRANCH_SATCHEL,
              )
                ? current.expandedLootBranches
                : [...current.expandedLootBranches, BRANCH_SATCHEL],
              consumedItemIds: nextConsumed,
              torchStatus: message,
              ...pushChronicle(current, "heal", message),
            };
          });
          setSelectedLootId(null);
          playSound((audio) => audio.playHeal());
          announce(message);
          return;
        }

        const message = `Packed ${movedItem.name} into Satchel. Health is full; press Enter on it to drink when wounded.`;
        commitGame((current) => ({
          ...current,
          lootRows: normalized,
          expandedLootBranches: current.expandedLootBranches.includes(
            BRANCH_SATCHEL,
          )
            ? current.expandedLootBranches
            : [...current.expandedLootBranches, BRANCH_SATCHEL],
          torchStatus: message,
          ...pushChronicle(current, "heal", message),
        }));
        playSound((audio) => audio.playLoot());
        announce(message);
        return;
      }

      if (movedItem.kind === "key") {
        details.silent();
        const nextSatchelIds = getSatchelItemIds(normalized);
        const keyCount = REQUIRED_KEY_IDS.filter((id) =>
          nextSatchelIds.includes(id),
        ).length;
        const message =
          keyCount === REQUIRED_KEY_IDS.length
            ? `Looted ${movedItem.name} into Satchel (3/3 keys). All keys held — find the descending stairs!`
            : `Looted ${movedItem.name} into Satchel (${keyCount}/3 keys).`;
        commitGame((current) => ({
          ...current,
          lootRows: normalized,
          expandedLootBranches: current.expandedLootBranches.includes(
            BRANCH_SATCHEL,
          )
            ? current.expandedLootBranches
            : [...current.expandedLootBranches, BRANCH_SATCHEL],
          torchStatus: message,
          ...pushChronicle(current, "gold", message),
        }));
        playSound((audio) => audio.playLoot());
        announce(message);
        return;
      }
    }

    commitGame((current) => ({
      ...current,
      lootRows: normalized,
    }));
  }

  function onConsumeItem(itemId: string) {
    const item = DUNGEON.lootById[itemId];
    if (!item || item.kind !== "healing") return;
    const snapshot = gameRef.current;
    if (snapshot.status !== "exploring") return;
    const heal = item.healAmount ?? HEAL_AMOUNT;
    const nextHp = Math.min(MAX_HP, snapshot.hp + heal);
    const restored = nextHp - snapshot.hp;
    const message =
      restored > 0
        ? `Consumed ${item.name}. Restored +${restored} HP (${nextHp}/${MAX_HP}).`
        : `Consumed ${item.name} at full vitality (${MAX_HP}/${MAX_HP} HP).`;

    commitGame((current) => {
      const nextConsumed = new Set(current.consumedItemIds);
      nextConsumed.add(itemId);
      return {
        ...current,
        hp: Math.min(MAX_HP, current.hp + heal),
        lootRows: removeLootRow(current.lootRows, itemId),
        consumedItemIds: nextConsumed,
        torchStatus: message,
        ...pushChronicle(current, "heal", message),
      };
    });
    setSelectedLootId(null);
    playSound((audio) => audio.playHeal());
    announce(message);
  }

  function onTorchSearchSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const snapshot = gameRef.current;
    if (snapshot.status !== "exploring") return;
    const normalized = torchQuery.trim().toLowerCase();
    if (!normalized) {
      const message = "Enter a keyword to cast torchlight into sealed rooms.";
      commitGame((current) => ({ ...current, torchStatus: message }));
      announce(message);
      return;
    }

    const root = archiveRef.current;
    if (!root) return;

    const panels = Array.from(
      root.querySelectorAll<HTMLElement>("[data-room-id]"),
    );
    const matches = panels.filter((panel) =>
      (panel.textContent ?? "").toLowerCase().includes(normalized),
    );

    if (matches.length === 0) {
      const message = `Torchlight found no chamber containing "${torchQuery.trim()}".`;
      commitGame((current) => ({
        ...current,
        torchStatus: message,
        ...pushChronicle(current, "neutral", message),
      }));
      playSound((audio) => audio.playLocked());
      announce(message);
      return;
    }

    const sealedMatches = matches.filter((panel) => {
      const roomId = panel.dataset.roomId;
      return roomId ? !snapshot.discoveredIds.has(roomId) : false;
    });

    const targetList = sealedMatches.length > 0 ? sealedMatches : matches;
    const isSameQuery =
      searchCursorRef.current.query === normalized &&
      sealedMatches.length === 0;
    const nextIndex = isSameQuery
      ? (searchCursorRef.current.index + 1) % targetList.length
      : 0;
    searchCursorRef.current = { query: normalized, index: nextIndex };

    const targetPanel = targetList[nextIndex];
    if (!targetPanel) return;

    const roomId = targetPanel.dataset.roomId;
    const stratumId = targetPanel.dataset.stratumId;

    if (roomId && !snapshot.discoveredIds.has(roomId)) {
      // Dispatches real beforematch so Torch Search runs UI SDK's bindFindable pipeline.
      targetPanel.dispatchEvent(new Event("beforematch", { bubbles: true }));
    } else if (roomId && stratumId) {
      strataController.open(stratumId);
      roomControllers[stratumId]?.open(roomId);
      const room = DUNGEON.roomById[roomId];
      const message = room
        ? `Revisited illuminated Room ${formatRoomNumber(room.number)}: ${room.name}.`
        : `Revisited illuminated chamber ${roomId}.`;
      commitGame((current) => ({
        ...current,
        lastIlluminatedRoomId: roomId,
        torchStatus: message,
      }));
      announce(message);
    }

    scheduleScroll(() => {
      targetPanel.scrollIntoView({ block: "center", behavior: "smooth" });
    });
  }

  function onJumpToStratum(stratumId: string, label: string) {
    strataController.open(stratumId);
    announce(`Jumped to ${label}`);
    scheduleScroll(() => {
      const section = archiveRef.current?.querySelector<HTMLElement>(
        `[data-stratum-section="${stratumId}"]`,
      );
      section?.scrollIntoView({ block: "start", behavior: "smooth" });
    });
  }

  function onEscape() {
    const snapshot = gameRef.current;
    if (snapshot.status !== "exploring") return;
    const currentSatchel = getSatchelItemIds(snapshot.lootRows);
    const heldKeys = REQUIRED_KEY_IDS.filter((id) =>
      currentSatchel.includes(id),
    ).length;
    if (
      !snapshot.discoveredIds.has(DUNGEON.stairsRoomId) ||
      heldKeys < REQUIRED_KEY_IDS.length
    ) {
      return;
    }
    const message = `Escaped the Ctrl+F Dungeon! ${snapshot.discoveredIds.size} of ${TOTAL_ROOMS} rooms illuminated with ${snapshot.hp} HP remaining.`;
    reorderController.clearGrabSilently();
    commitGame((current) => ({
      ...current,
      status: "escaped",
      torchStatus: message,
      ...pushChronicle(current, "gold", message),
    }));
    playSound((audio) => audio.playVictory());
    announce(message, { priority: "assertive" });
  }

  function onResetDungeon() {
    reorderController.clearGrabSilently();
    commitGame((current) => createInitialState(current.runId + 1));
    setTorchQuery("");
    setSelectedLootId(null);
    searchCursorRef.current = { query: "", index: -1 };
    announce("Dungeon reset. 499 chambers sealed in darkness again.");
  }

  function onPlayAgain() {
    onResetDungeon();
    torchInputController.focus();
  }

  const hpPercent = Math.max(0, Math.min(100, (game.hp / MAX_HP) * 100));

  return (
    <main className="relative isolate flex min-h-dvh flex-col gap-3.5 overflow-x-clip px-4 pt-4 pb-5 sm:px-6 lg:h-dvh lg:min-h-[46rem]">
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
              500 sealed accordion rooms · Browser Find is your torch · Drag
              keys into your Satchel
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
                    game.hp <= 40
                      ? "text-destructive"
                      : game.hp < MAX_HP
                        ? "text-amber-300"
                        : "text-emerald-300"
                  }
                >
                  {game.hp}/{MAX_HP}
                </span>
                <span
                  aria-hidden="true"
                  className="hidden h-1.5 w-12 overflow-hidden rounded-full bg-white/10 sm:inline-block"
                >
                  <span
                    className={`block h-full transition-[width] duration-200 ${
                      game.hp <= 40
                        ? "bg-destructive"
                        : game.hp < MAX_HP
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
                  keysInSatchel === REQUIRED_KEY_IDS.length
                    ? "text-primary"
                    : "text-foreground"
                }`}
              >
                {keysInSatchel}/{REQUIRED_KEY_IDS.length}
              </dd>
            </div>
            <div className="flex items-baseline gap-1.5 border-l border-divider px-2.5">
              <dt className="font-ui text-xs text-muted-foreground">Rooms</dt>
              <dd className="font-mono text-sm font-semibold text-foreground tabular-nums">
                {game.discoveredIds.size}/{TOTAL_ROOMS}
              </dd>
            </div>
            <div className="flex items-baseline gap-1.5 border-l border-divider px-2.5">
              <dt className="font-ui text-xs text-muted-foreground">Mimics</dt>
              <dd
                className={`font-mono text-sm font-semibold tabular-nums ${
                  game.mimicsTriggered > 0
                    ? "text-destructive"
                    : "text-foreground"
                }`}
              >
                {game.mimicsTriggered}
              </dd>
            </div>
          </dl>

          <Toggle
            aria-label="Sound effects"
            pressed={hasSound}
            onPressedChange={(pressed) => {
              setHasSound(pressed);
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
                ? "Resets all 500 rooms, satchel inventory, and HP to the start."
                : undefined
            }
            onClick={onResetDungeon}
            className="silk-glass h-9 rounded-control px-3 font-ui text-xs font-medium text-secondary-foreground hover:border-destructive/50 hover:bg-destructive/12 hover:text-foreground"
          >
            Reset dungeon
          </Button>
        </div>
      </header>

      <div className="silk-stage relative flex min-h-0 flex-1 flex-col gap-3 overflow-hidden rounded-stage p-3 sm:p-4">
        {game.dangerNonce > 0 ? (
          <div
            key={game.dangerNonce}
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 z-10 rounded-stage ${styles.mimicFlash}`}
          />
        ) : null}
        <div className="flex flex-col gap-2.5 border-b border-divider pb-3">
          <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
            <form
              onSubmit={onTorchSearchSubmit}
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
                    controller={torchInputController}
                    type="search"
                    value={torchQuery}
                    onValueChange={setTorchQuery}
                    aria-keyshortcuts={torchShortcutHint.ariaKeyshortcuts}
                    placeholder="Type a clue (obsidian key, ember flask, descending stairs)…"
                    className="h-full min-w-0 flex-1 bg-transparent font-ui text-xs text-foreground outline-none placeholder:text-faint-foreground"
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
                disabled={game.status !== "exploring"}
                focusableWhenDisabled
                className="h-9 shrink-0 rounded-control bg-primary px-3.5 font-ui text-xs font-semibold text-primary-foreground hover:bg-primary/90 data-disabled:cursor-not-allowed data-disabled:bg-white/10 data-disabled:text-muted-foreground"
              >
                Cast torch
              </Button>
            </form>

            <p className="min-w-0 rounded-control border border-divider bg-background/60 px-2.5 py-2 font-mono text-[11px] leading-4 text-secondary-foreground lg:flex-1">
              {game.torchStatus}
            </p>
          </div>

          <Toolbar
            aria-label="Dungeon strata jump"
            className="flex flex-wrap items-center gap-1.5"
          >
            <span className="mr-1 font-ui text-[11px] font-medium text-muted-foreground">
              Strata:
            </span>
            {DUNGEON.strata.map((stratum) => {
              const foundInStratum = stratum.rooms.filter((room) =>
                game.discoveredIds.has(room.id),
              ).length;
              const isOpen = game.openStrata.includes(stratum.id);
              return (
                <ToolbarButton
                  key={stratum.id}
                  aria-label={`Jump ${stratum.code}`}
                  onClick={() =>
                    onJumpToStratum(
                      stratum.id,
                      `Stratum ${stratum.code}: ${stratum.name}`,
                    )
                  }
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

        <div className="grid min-h-0 flex-1 grid-cols-1 gap-3.5 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <div
            ref={archiveRef}
            className="flex min-h-0 flex-col gap-3 overflow-y-auto pr-0.5"
          >
            {game.status === "escaped" ? (
              <section
                aria-label="Escape summary"
                className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-primary bg-primary/16 p-4"
              >
                <div className="flex flex-col gap-1">
                  <h2 className="font-display text-lg leading-6 text-primary">
                    Sanctum Cleared — You Escaped!
                  </h2>
                  <p className="font-ui text-xs leading-5 text-foreground">
                    You carried all 3 keys through the Descending Stairs with{" "}
                    <strong className="font-mono">{game.hp} HP</strong>,{" "}
                    <strong className="font-mono">
                      {game.discoveredIds.size}/{TOTAL_ROOMS}
                    </strong>{" "}
                    rooms illuminated, and{" "}
                    <strong className="font-mono">
                      {game.mimicsTriggered}
                    </strong>{" "}
                    {game.mimicsTriggered === 1 ? "mimic" : "mimics"} triggered.
                  </p>
                </div>
                <Button
                  onClick={onPlayAgain}
                  className="rounded-control bg-primary px-4 py-2 font-ui text-xs font-semibold text-primary-foreground hover:bg-primary/90"
                >
                  Play again
                </Button>
              </section>
            ) : null}

            {game.status === "fallen" ? (
              <section
                aria-label="Defeat summary"
                className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-destructive bg-destructive/16 p-4"
              >
                <div className="flex flex-col gap-1">
                  <h2 className="font-display text-lg leading-6 text-destructive">
                    Claimed by the Archive
                  </h2>
                  <p className="font-ui text-xs leading-5 text-foreground">
                    Mimic ambushes drained your vitality after illuminating{" "}
                    <strong className="font-mono">
                      {game.discoveredIds.size}/{TOTAL_ROOMS}
                    </strong>{" "}
                    rooms. Avoid greedy words on your next descent.
                  </p>
                </div>
                <Button
                  onClick={onPlayAgain}
                  className="rounded-control bg-destructive px-4 py-2 font-ui text-xs font-semibold text-primary-foreground hover:bg-destructive/90"
                >
                  Play again
                </Button>
              </section>
            ) : null}

            <a
              href="#find-dungeon-satchel"
              className="sr-only focus:not-sr-only focus:inline-flex focus:w-fit focus:items-center focus:rounded-control focus:border focus:border-primary focus:bg-card focus:px-3 focus:py-1.5 focus:font-ui focus:text-xs focus:font-semibold focus:text-primary"
            >
              Skip to Loot and Satchel
            </a>

            <DungeonArchive
              key={game.runId}
              strata={DUNGEON.strata}
              strataController={strataController}
              roomControllers={roomControllers}
              discoveredIds={game.discoveredIds}
              blockedRoom={game.blockedRoom}
              lastIlluminatedRoomId={game.lastIlluminatedRoomId}
              satchelIdSet={satchelIdSet}
              roomLootIdSet={roomLootIdSet}
              consumedItemIds={game.consumedItemIds}
              onOpenStrataChange={onOpenStrataChange}
              onRoomOpenChange={onRoomOpenChange}
            />
          </div>

          <aside className="flex min-h-0 flex-col gap-3 lg:overflow-y-auto">
            <LootSatchel
              key={game.runId}
              lootRows={game.lootRows}
              lootById={DUNGEON.lootById}
              lootLabels={LOOT_LABELS}
              expandedBranches={game.expandedLootBranches}
              onExpandedBranchesChange={(expandedLootBranches) =>
                commitGame((current) => ({ ...current, expandedLootBranches }))
              }
              reorderController={reorderController}
              selectedLootId={selectedLootId}
              onSelectedLootChange={setSelectedLootId}
              onLootRowsChange={onLootRowsChange}
              onConsumeItem={onConsumeItem}
              hasFoundStairs={hasFoundStairs}
              isEscaped={game.status === "escaped"}
              isFallen={game.status === "fallen"}
              onEscape={onEscape}
            />

            <section
              aria-label="Dungeon chronicle"
              className="silk-glass flex min-h-36 flex-1 flex-col gap-2 rounded-card p-3"
            >
              <div className="flex items-center justify-between border-b border-divider pb-2">
                <h2 className="font-display text-sm leading-5 text-foreground">
                  Chronicle
                </h2>
                <span className="font-mono text-[11px] text-muted-foreground">
                  {game.chronicle.length} events
                </span>
              </div>
              <ol className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto font-mono text-[11px] leading-4">
                {game.chronicle.map((entry) => (
                  <li
                    key={entry.id}
                    className={`rounded-control border px-2 py-1.5 ${
                      entry.tone === "danger"
                        ? "border-destructive/35 bg-destructive/10 text-destructive"
                        : entry.tone === "gold"
                          ? "border-primary/35 bg-primary/10 text-primary"
                          : entry.tone === "heal"
                            ? "border-emerald-400/35 bg-emerald-400/10 text-emerald-300"
                            : "border-divider bg-background/50 text-secondary-foreground"
                    }`}
                  >
                    {entry.message}
                  </li>
                ))}
              </ol>
            </section>
          </aside>
        </div>
      </div>

      <footer className="flex flex-wrap items-center justify-between gap-2">
        <ul
          aria-label="Keyboard shortcuts"
          className="silk-glass flex flex-wrap items-center gap-x-5 gap-y-1.5 rounded-control px-4 py-2"
        >
          {KEY_HINTS.map(({ key, cap, hint }) => (
            <li key={key} className="flex items-center gap-2">
              <kbd className="silk-keycap">
                <span aria-hidden="true">{cap}</span>
                <span className="sr-only">{key}</span>
              </kbd>
              <span className="font-ui text-xs text-secondary-foreground">
                {hint}
              </span>
            </li>
          ))}
        </ul>
        <span className="font-mono text-xs text-muted-foreground">
          {isWebMcpReady
            ? "WebMCP & window.findDungeonAgent ready"
            : "window.findDungeonAgent ready"}
        </span>
      </footer>
    </main>
  );
}
