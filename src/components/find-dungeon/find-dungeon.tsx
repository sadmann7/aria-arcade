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
import { createInputController } from "@ui-sdk/react/input";
import * as React from "react";

import { useDungeonAudio } from "@/hooks/find-dungeon/use-dungeon-audio";
import { useDungeonWebMcp } from "@/hooks/find-dungeon/use-dungeon-web-mcp";
import { useScrollFrame } from "@/hooks/find-dungeon/use-scroll-frame";
import {
  appendRoomLootRow,
  BRANCH_ROOM_LOOT,
  BRANCH_SATCHEL,
  countHeldKeys,
  createDungeon,
  createInitialLootRows,
  CURSED_BITE_DAMAGE,
  type DungeonRoom,
  type DungeonStratum,
  formatRoomNumber,
  getLootParent,
  HEAL_AMOUNT,
  MAX_HP,
  MIMIC_DAMAGE,
  normalizeLootRows,
  removeLootRow,
  REQUIRED_KEY_IDS,
  splitLootRows,
  TOTAL_ROOMS,
  withExpandedBranch,
} from "@/lib/find-dungeon/dungeon";

import { DungeonArchive } from "./dungeon-archive";
import { type ChronicleEntry, DungeonChronicle } from "./dungeon-chronicle";
import { DungeonHud } from "./dungeon-hud";
import styles from "./find-dungeon.module.css";
import {
  createLootReorderController,
  type LootReorderChangeDetails,
} from "./loot-reorder";
import { LootSatchel } from "./loot-satchel";
import { RunSummary } from "./run-summary";
import { TorchSearch } from "./torch-search";

const DUNGEON = createDungeon();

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

const RUN_ENDED_MESSAGE =
  "Run ended. Press Play again or Reset dungeon to explore sealed rooms.";

type RunStatus = "exploring" | "escaped" | "fallen";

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
        message: `Entered Threshold Halls. ${TOTAL_ROOMS - 1} chambers lie sealed in darkness.`,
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

export function FindDungeon() {
  const [game, setGame] = React.useState<DungeonState>(() =>
    createInitialState(1),
  );
  const [torchQuery, setTorchQuery] = React.useState("");
  const [selectedLootId, setSelectedLootId] = React.useState<string | null>(
    null,
  );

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
  const gameRef = React.useRef<DungeonState>(game);
  const searchCursorRef = React.useRef<{ query: string; index: number }>({
    query: "",
    index: -1,
  });

  const { hasSound, setHasSound, playSound } = useDungeonAudio();
  const scheduleScroll = useScrollFrame();
  const isWebMcpReady = useDungeonWebMcp();

  React.useEffect(() => {
    prepareAnnouncements(document);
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

  const { roomLootIds, satchelIds } = React.useMemo(
    () => splitLootRows(game.lootRows),
    [game.lootRows],
  );
  const satchelIdSet = React.useMemo(() => new Set(satchelIds), [satchelIds]);
  const roomLootIdSet = React.useMemo(
    () => new Set(roomLootIds),
    [roomLootIds],
  );
  const heldKeyCount = countHeldKeys(satchelIds);
  const hasProgress =
    game.discoveredIds.size > 1 ||
    game.hp < MAX_HP ||
    game.mimicsTriggered > 0 ||
    game.status !== "exploring" ||
    satchelIds.length > 1;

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
        announce(RUN_ENDED_MESSAGE);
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
        nextExpandedBranches = withExpandedBranch(
          nextExpandedBranches,
          BRANCH_ROOM_LOOT,
        );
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
              expandedLootBranches: withExpandedBranch(
                current.expandedLootBranches,
                BRANCH_SATCHEL,
              ),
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
          expandedLootBranches: withExpandedBranch(
            current.expandedLootBranches,
            BRANCH_SATCHEL,
          ),
          torchStatus: message,
          ...pushChronicle(current, "heal", message),
        }));
        playSound((audio) => audio.playLoot());
        announce(message);
        return;
      }

      if (movedItem.kind === "key") {
        details.silent();
        const keyCount = countHeldKeys(splitLootRows(normalized).satchelIds);
        const keyProgress = `${keyCount}/${REQUIRED_KEY_IDS.length} keys`;
        const message =
          keyCount === REQUIRED_KEY_IDS.length
            ? `Looted ${movedItem.name} into Satchel (${keyProgress}). All keys held — find the descending stairs!`
            : `Looted ${movedItem.name} into Satchel (${keyProgress}).`;
        commitGame((current) => ({
          ...current,
          lootRows: normalized,
          expandedLootBranches: withExpandedBranch(
            current.expandedLootBranches,
            BRANCH_SATCHEL,
          ),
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
    if (snapshot.status !== "exploring") {
      announce(RUN_ENDED_MESSAGE);
      return;
    }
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

    if (gameRef.current.status !== "exploring") return;
    scheduleScroll(() => {
      targetPanel.scrollIntoView({ block: "center", behavior: "smooth" });
    });
  }

  function onJumpToStratum(stratum: DungeonStratum) {
    strataController.open(stratum.id);
    announce(`Jumped to Stratum ${stratum.code}: ${stratum.name}`);
    scheduleScroll(() => {
      const section = archiveRef.current?.querySelector<HTMLElement>(
        `[data-stratum-section="${stratum.id}"]`,
      );
      section?.scrollIntoView({ block: "start", behavior: "smooth" });
    });
  }

  function onEscape() {
    const snapshot = gameRef.current;
    if (snapshot.status !== "exploring") return;
    const heldKeys = countHeldKeys(splitLootRows(snapshot.lootRows).satchelIds);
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
    announce(
      `Dungeon reset. ${TOTAL_ROOMS - 1} chambers sealed in darkness again.`,
    );
  }

  function onPlayAgain() {
    onResetDungeon();
    torchInputController.focus();
  }

  return (
    <main className="relative isolate flex min-h-dvh flex-col gap-3.5 overflow-x-clip px-4 pt-4 pb-5 sm:px-6 lg:h-dvh lg:min-h-[46rem]">
      <DungeonHud
        hp={game.hp}
        heldKeyCount={heldKeyCount}
        discoveredCount={game.discoveredIds.size}
        mimicsTriggered={game.mimicsTriggered}
        hasSound={hasSound}
        onSoundChange={setHasSound}
        hasProgress={hasProgress}
        onReset={onResetDungeon}
      />

      <div className="silk-stage relative flex min-h-0 flex-1 flex-col gap-3 overflow-hidden rounded-stage p-3 sm:p-4">
        {game.dangerNonce > 0 ? (
          <div
            key={game.dangerNonce}
            aria-hidden="true"
            className={`pointer-events-none absolute inset-0 z-10 rounded-stage ${styles.mimicFlash}`}
          />
        ) : null}
        {game.status !== "exploring" ? (
          <RunSummary
            status={game.status}
            hp={game.hp}
            discoveredCount={game.discoveredIds.size}
            mimicsTriggered={game.mimicsTriggered}
            onPlayAgain={onPlayAgain}
          />
        ) : null}
        <TorchSearch
          inputController={torchInputController}
          query={torchQuery}
          onQueryChange={setTorchQuery}
          onSubmit={onTorchSearchSubmit}
          isRunOver={game.status !== "exploring"}
          status={game.torchStatus}
          strata={DUNGEON.strata}
          discoveredIds={game.discoveredIds}
          openStrata={game.openStrata}
          onJumpToStratum={onJumpToStratum}
        />

        <div className="grid min-h-0 flex-1 grid-cols-1 gap-3.5 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <div
            ref={archiveRef}
            className="flex min-h-0 flex-col gap-3 overflow-y-auto pr-0.5"
          >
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
              roomLootIds={roomLootIds}
              satchelIds={satchelIds}
              heldKeyCount={heldKeyCount}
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
              hasFoundStairs={game.discoveredIds.has(DUNGEON.stairsRoomId)}
              isEscaped={game.status === "escaped"}
              isFallen={game.status === "fallen"}
              onEscape={onEscape}
            />

            <DungeonChronicle entries={game.chronicle} />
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
