import { describe, expect, test } from "vitest";

import {
  appendRoomLootRow,
  BRANCH_ROOM_LOOT,
  BRANCH_SATCHEL,
  createDungeon,
  createInitialLootRows,
  getLootParent,
  GREEDY_WORDS,
  lootRowsToTreeData,
  normalizeLootRows,
  removeLootRow,
  REQUIRED_KEY_IDS,
  ROOMS_PER_STRATUM,
  splitLootRows,
  STARTER_ITEM_ID,
  TOTAL_ROOMS,
} from "./dungeon";

describe("createDungeon", () => {
  test("generates 500 rooms deterministically across 10 strata of 50 rooms", () => {
    const first = createDungeon();
    const second = createDungeon();

    expect(first.rooms).toHaveLength(TOTAL_ROOMS);
    expect(first.strata).toHaveLength(10);
    for (const stratum of first.strata) {
      expect(stratum.rooms).toHaveLength(ROOMS_PER_STRATUM);
    }
    expect(first.rooms.map((room) => `${room.id}:${room.name}`)).toEqual(
      second.rooms.map((room) => `${room.id}:${room.name}`),
    );
  });

  test("places entry hall, 3 required keys, descending stairs, healing rooms, and 30 greedy mimic rooms", () => {
    const dungeon = createDungeon();

    expect(dungeon.roomById["room-001"]?.kind).toBe("entry");
    expect(dungeon.roomById[dungeon.stairsRoomId]?.kind).toBe("stairs");
    expect(
      dungeon.roomById[dungeon.stairsRoomId]?.text.toLowerCase(),
    ).toContain("descending stairs");

    const keyRooms = dungeon.rooms.filter((room) => room.kind === "key");
    expect(keyRooms).toHaveLength(REQUIRED_KEY_IDS.length);
    expect(keyRooms.map((room) => room.loot?.id)).toEqual([
      ...REQUIRED_KEY_IDS,
    ]);
    for (const room of keyRooms) {
      expect(room.text.toLowerCase()).toContain(room.keyword ?? "");
    }

    const healingRooms = dungeon.rooms.filter(
      (room) => room.kind === "healing",
    );
    expect(healingRooms).toHaveLength(12);

    const mimicRooms = dungeon.rooms.filter((room) => room.kind === "mimic");
    expect(mimicRooms).toHaveLength(30);
    for (const word of GREEDY_WORDS) {
      const matching = mimicRooms.filter((room) => room.keyword === word);
      expect(matching).toHaveLength(6);
      for (const room of matching) {
        expect(room.text.toLowerCase()).toContain(word);
        expect(room.loot?.kind).toBe("cursed");
      }
    }
  });

  test("keeps sealed non-target rooms free of progression, healing, and greedy keywords", () => {
    const dungeon = createDungeon();
    const sealed = dungeon.rooms.filter((room) => room.kind !== "entry");

    for (const [phrase, expectedId] of [
      ["obsidian key", "room-073"],
      ["brass sigil", "room-268"],
      ["starlight key", "room-384"],
      ["descending stairs", dungeon.stairsRoomId],
      ["sanctum gate", dungeon.stairsRoomId],
    ] as const) {
      const matches = sealed
        .filter((room) => room.text.toLowerCase().includes(phrase))
        .map((room) => room.id);
      expect(matches, `phrase "${phrase}"`).toEqual([expectedId]);
    }

    for (const word of GREEDY_WORDS) {
      const nonMimics = sealed.filter(
        (room) =>
          room.kind !== "mimic" && room.text.toLowerCase().includes(word),
      );
      expect(nonMimics, `greedy word "${word}" leaked outside mimics`).toEqual(
        [],
      );
    }

    for (const remedy of ["ember flask", "moonpetal herb", "amber tonic"]) {
      const nonHealing = sealed.filter(
        (room) =>
          room.kind !== "healing" && room.text.toLowerCase().includes(remedy),
      );
      expect(
        nonHealing,
        `healing phrase "${remedy}" leaked outside healing rooms`,
      ).toEqual([]);
    }
  });
});

describe("loot tree row helpers", () => {
  test("starts with Brass Lantern in Satchel and inserts discovered items under Room Loot", () => {
    const dungeon = createDungeon();
    const initial = createInitialLootRows();

    expect(splitLootRows(initial).roomLootIds).toEqual([]);
    expect(splitLootRows(initial).satchelIds).toEqual([STARTER_ITEM_ID]);
    expect(getLootParent(initial, STARTER_ITEM_ID)).toBe(BRANCH_SATCHEL);

    const withKey = appendRoomLootRow(initial, "item:obsidian-key");
    expect(splitLootRows(withKey).roomLootIds).toEqual(["item:obsidian-key"]);
    expect(getLootParent(withKey, "item:obsidian-key")).toBe(BRANCH_ROOM_LOOT);

    const deduplicated = appendRoomLootRow(withKey, "item:obsidian-key");
    expect(splitLootRows(deduplicated).roomLootIds).toEqual([
      "item:obsidian-key",
    ]);

    const movedToSatchel = normalizeLootRows([
      { key: BRANCH_ROOM_LOOT, depth: 0 },
      { key: BRANCH_SATCHEL, depth: 0 },
      { key: "item:obsidian-key", depth: 0 },
      { key: STARTER_ITEM_ID, depth: 1 },
    ]);
    expect(splitLootRows(movedToSatchel).satchelIds).toEqual([
      "item:obsidian-key",
      STARTER_ITEM_ID,
    ]);
    expect(getLootParent(movedToSatchel, "item:obsidian-key")).toBe(
      BRANCH_SATCHEL,
    );

    const treeData = lootRowsToTreeData(movedToSatchel, dungeon.lootById);
    expect(treeData.map((branch) => branch.label)).toEqual([
      "Discovered Room Loot",
      "Satchel",
    ]);
    expect(treeData[1]?.children?.map((child) => child.label)).toEqual([
      "Obsidian Key",
      "Brass Lantern",
    ]);

    const afterConsume = removeLootRow(movedToSatchel, "item:obsidian-key");
    expect(splitLootRows(afterConsume).satchelIds).toEqual([STARTER_ITEM_ID]);
  });
});
