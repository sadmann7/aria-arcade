// @vitest-environment jsdom
import {
  announce,
  prepareAnnouncements,
  type TreeReorderRow,
} from "@ui-sdk/core";
import { afterEach, describe, expect, test, vi } from "vitest";

import {
  appendRoomLootRow,
  BRANCH_ROOM_LOOT,
  BRANCH_SATCHEL,
  createInitialLootRows,
  STARTER_ITEM_ID,
} from "@/lib/find-dungeon/dungeon";

import { lootReorder } from "./loot-reorder";

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

describe("lootReorder agent actions", () => {
  const labels = {
    [BRANCH_ROOM_LOOT]: "Discovered Room Loot",
    [BRANCH_SATCHEL]: "Satchel",
    [STARTER_ITEM_ID]: "Brass Lantern",
    "item:obsidian-key": "Obsidian Key",
  };

  function organizer(rows: TreeReorderRow[]) {
    const changes: TreeReorderRow[][] = [];
    const instance = lootReorder({
      id: "test-loot-reorder-agent",
      rows,
      disabledKeys: [BRANCH_ROOM_LOOT, BRANCH_SATCHEL, STARTER_ITEM_ID],
      labels,
      onRowsChange: (next) => {
        changes.push(next);
      },
    });
    return { instance, changes };
  }

  test("names the items when an agent asks for one that isn't there", () => {
    const { instance, changes } = organizer(
      appendRoomLootRow(createInitialLootRows(), "item:obsidian-key"),
    );
    try {
      for (const run of [
        () => instance.api.lootToSatchel("item:zzz"),
        () => instance.api.returnToFloor("item:zzz"),
        () => instance.api.move("item:zzz", null, 1),
      ]) {
        expect(run).toThrow(
          'No item "item:zzz" in the satchel organizer. Items: item:obsidian-key, item:brass-lantern.',
        );
      }
      expect(() =>
        instance.api.move("item:obsidian-key", "item:zzz", 1),
      ).toThrow(/^move takes the row to put Obsidian Key before/);
      expect(() => instance.api.returnToFloor(STARTER_ITEM_ID)).toThrow(
        "Brass Lantern can't be moved.",
      );
      expect(changes).toEqual([]);
    } finally {
      instance.destroy();
    }
  });

  test("says the item stayed put when the game refuses a move", () => {
    const rows = appendRoomLootRow(
      createInitialLootRows(),
      "item:cursed-gold-fang",
    );
    const instance = lootReorder({
      id: "test-loot-reorder-refused",
      rows,
      disabledKeys: [BRANCH_ROOM_LOOT, BRANCH_SATCHEL, STARTER_ITEM_ID],
      labels: { ...labels, "item:cursed-gold-fang": "Cursed Gold Fang" },
      onRowsChange: (_next, details) => {
        details.cancel();
      },
    });
    try {
      expect(() => instance.api.move("item:cursed-gold-fang", null, 1)).toThrow(
        "Cursed Gold Fang didn't move: it is still in the room.",
      );
      expect(() => instance.api.lootToSatchel("item:cursed-gold-fang")).toThrow(
        "Cursed Gold Fang didn't move to the satchel: it is still in the room.",
      );
      expect(() =>
        instance.api.move("item:cursed-gold-fang", BRANCH_ROOM_LOOT, 1),
      ).toThrow(/^move takes the row to put Cursed Gold Fang before/);
    } finally {
      instance.destroy();
    }
  });

  test("says so when an item is already where an agent sends it", () => {
    const { instance, changes } = organizer([
      ...createInitialLootRows(),
      { key: "item:obsidian-key", depth: 1 },
    ]);
    try {
      expect(instance.api.lootToSatchel("item:obsidian-key")).toBe(
        "Obsidian Key is already in the satchel, so nothing changed.",
      );
      expect(instance.api.move("item:obsidian-key", null, 1)).toBe(
        "Obsidian Key is already there, so nothing changed.",
      );
      expect(changes).toEqual([]);
      expect(instance.api.returnToFloor("item:obsidian-key")).toBe(true);
      expect(changes).toHaveLength(1);
    } finally {
      instance.destroy();
    }
  });
});

describe("lootReorder announcements and clamping", () => {
  test("preserves custom assertive alert when onRowsChange silences and cancels a drop", () => {
    vi.useFakeTimers();
    prepareAnnouncements(document);

    const initialRows: TreeReorderRow[] = appendRoomLootRow(
      createInitialLootRows(),
      "item:cursed-gold-fang",
    );

    const instance = lootReorder({
      id: "test-loot-reorder-cancel",
      rows: initialRows,
      disabledKeys: [BRANCH_ROOM_LOOT, BRANCH_SATCHEL, STARTER_ITEM_ID],
      labels: {
        [BRANCH_ROOM_LOOT]: "Discovered Room Loot",
        [BRANCH_SATCHEL]: "Satchel",
        [STARTER_ITEM_ID]: "Brass Lantern",
        "item:cursed-gold-fang": "Cursed Gold Fang",
      },
      onRowsChange: (_nextRows, details) => {
        details.silent();
        details.cancel();
        announce("Cursed Gold Fang snaps its jaws! (-15 HP).", {
          priority: "assertive",
        });
      },
    });

    const rowEls = initialRows.map((row) => {
      const el = document.createElement("div");
      document.body.append(el);
      instance.api.reorder.bind(el, row.key);
      return { key: row.key, el };
    });

    const fangEl = rowEls.find(
      (entry) => entry.key === "item:cursed-gold-fang",
    )?.el;
    expect(fangEl).toBeDefined();

    instance.api.keydown(
      new KeyboardEvent("keydown", {
        key: " ",
        bubbles: true,
        cancelable: true,
      }),
      "item:cursed-gold-fang",
    );
    instance.api.keydown(
      new KeyboardEvent("keydown", {
        key: "ArrowDown",
        bubbles: true,
        cancelable: true,
      }),
      "item:cursed-gold-fang",
    );
    instance.api.keydown(
      new KeyboardEvent("keydown", {
        key: " ",
        bubbles: true,
        cancelable: true,
      }),
      "item:cursed-gold-fang",
    );

    vi.runAllTimers();

    const assertiveRegion = document.querySelector(
      '[data-ui-sdk-announcer="assertive"]',
    );
    expect(assertiveRegion?.textContent).toBe(
      "Cursed Gold Fang snaps its jaws! (-15 HP).",
    );

    instance.api.keydown(
      new KeyboardEvent("keydown", {
        key: " ",
        bubbles: true,
        cancelable: true,
      }),
      "item:cursed-gold-fang",
    );
    instance.api.keydown(
      new KeyboardEvent("keydown", {
        key: "Escape",
        bubbles: true,
        cancelable: true,
      }),
      "item:cursed-gold-fang",
    );

    vi.runAllTimers();
    expect(assertiveRegion?.textContent).toMatch(
      /Moved Cursed Gold Fang back/i,
    );

    instance.destroy();
  });

  test("preserves custom announcement when onRowsChange silences an accepted drop", () => {
    vi.useFakeTimers();
    prepareAnnouncements(document);

    const initialRows: TreeReorderRow[] = appendRoomLootRow(
      createInitialLootRows(),
      "item:ember-flask",
    );

    const options = {
      id: "test-loot-reorder-accept",
      rows: initialRows,
      disabledKeys: [BRANCH_ROOM_LOOT, BRANCH_SATCHEL, STARTER_ITEM_ID],
      labels: {
        [BRANCH_ROOM_LOOT]: "Discovered Room Loot",
        [BRANCH_SATCHEL]: "Satchel",
        [STARTER_ITEM_ID]: "Brass Lantern",
        "item:ember-flask": "Ember Flask",
      },
      onRowsChange: (
        nextRows: TreeReorderRow[],
        details: { silent: () => void },
      ) => {
        details.silent();
        instance.setOptions({ ...options, rows: nextRows });
        announce("Drank Ember Flask while packing it! Restored +25 HP.", {
          priority: "assertive",
        });
      },
    };
    const instance = lootReorder(options);

    for (const row of initialRows) {
      const el = document.createElement("div");
      document.body.append(el);
      instance.api.reorder.bind(el, row.key);
    }

    instance.api.keydown(
      new KeyboardEvent("keydown", {
        key: " ",
        bubbles: true,
        cancelable: true,
      }),
      "item:ember-flask",
    );
    instance.api.keydown(
      new KeyboardEvent("keydown", {
        key: "ArrowDown",
        bubbles: true,
        cancelable: true,
      }),
      "item:ember-flask",
    );
    instance.api.keydown(
      new KeyboardEvent("keydown", {
        key: " ",
        bubbles: true,
        cancelable: true,
      }),
      "item:ember-flask",
    );

    vi.runAllTimers();

    const assertiveRegion = document.querySelector(
      '[data-ui-sdk-announcer="assertive"]',
    );
    expect(assertiveRegion?.textContent).toBe(
      "Drank Ember Flask while packing it! Restored +25 HP.",
    );

    instance.destroy();
  });

  test("clamps Home during keyboard grab inside Discovered Room Loot and silences root-level moves", () => {
    vi.useFakeTimers();
    prepareAnnouncements(document);

    const initialRows: TreeReorderRow[] = appendRoomLootRow(
      createInitialLootRows(),
      "item:obsidian-key",
    );

    const instance = lootReorder({
      id: "test-loot-reorder-home",
      rows: initialRows,
      disabledKeys: [BRANCH_ROOM_LOOT, BRANCH_SATCHEL, STARTER_ITEM_ID],
      labels: {
        [BRANCH_ROOM_LOOT]: "Discovered Room Loot",
        [BRANCH_SATCHEL]: "Satchel",
        [STARTER_ITEM_ID]: "Brass Lantern",
        "item:obsidian-key": "Obsidian Key",
      },
    });

    for (const row of initialRows) {
      const el = document.createElement("div");
      document.body.append(el);
      instance.api.reorder.bind(el, row.key);
    }

    const assertiveRegion = document.querySelector(
      '[data-ui-sdk-announcer="assertive"]',
    );

    instance.api.keydown(
      new KeyboardEvent("keydown", {
        key: " ",
        bubbles: true,
        cancelable: true,
      }),
      "item:obsidian-key",
    );
    instance.api.keydown(
      new KeyboardEvent("keydown", {
        key: "Home",
        bubbles: true,
        cancelable: true,
      }),
      "item:obsidian-key",
    );
    vi.runAllTimers();

    expect(instance.get().moving?.rows[0]).toEqual({
      key: BRANCH_ROOM_LOOT,
      depth: 0,
    });
    expect(instance.get().moving?.rows[1]).toEqual({
      key: "item:obsidian-key",
      depth: 1,
    });
    expect(assertiveRegion?.textContent).not.toMatch(/top level/i);

    instance.api.keydown(
      new KeyboardEvent("keydown", {
        key: "ArrowDown",
        bubbles: true,
        cancelable: true,
      }),
      "item:obsidian-key",
    );
    instance.api.keydown(
      new KeyboardEvent("keydown", {
        key: "Home",
        bubbles: true,
        cancelable: true,
      }),
      "item:obsidian-key",
    );
    vi.runAllTimers();

    expect(instance.get().moving?.rows[0]).toEqual({
      key: BRANCH_ROOM_LOOT,
      depth: 0,
    });
    expect(instance.get().moving?.rows[1]).toEqual({
      key: "item:obsidian-key",
      depth: 1,
    });
    expect(assertiveRegion?.textContent).toMatch(
      /level 2 in Discovered Room Loot, position 1 of 1/i,
    );

    instance.api.reorder.place(0, 0);
    vi.runAllTimers();

    expect(instance.get().moving?.rows[0]).toEqual({
      key: BRANCH_ROOM_LOOT,
      depth: 0,
    });
    expect(instance.get().moving?.rows[1]).toEqual({
      key: "item:obsidian-key",
      depth: 1,
    });
    expect(assertiveRegion?.textContent).not.toMatch(/top level/i);

    instance.destroy();
  });

  test("clears an active grab silently on imperative move and does not leak silence after a canceled move", () => {
    vi.useFakeTimers();
    prepareAnnouncements(document);

    const initialRows: TreeReorderRow[] = appendRoomLootRow(
      createInitialLootRows(),
      "item:cursed-gold-fang",
    );

    const instance = lootReorder({
      id: "test-loot-reorder-imperative-silence",
      rows: initialRows,
      disabledKeys: [BRANCH_ROOM_LOOT, BRANCH_SATCHEL, STARTER_ITEM_ID],
      labels: {
        [BRANCH_ROOM_LOOT]: "Discovered Room Loot",
        [BRANCH_SATCHEL]: "Satchel",
        [STARTER_ITEM_ID]: "Brass Lantern",
        "item:cursed-gold-fang": "Cursed Gold Fang",
      },
      onRowsChange: (_nextRows, details) => {
        details.silent();
        details.cancel();
        announce("Cursed Gold Fang snaps its jaws! (-15 HP).", {
          priority: "assertive",
        });
      },
    });

    for (const row of initialRows) {
      const el = document.createElement("div");
      document.body.append(el);
      instance.api.reorder.bind(el, row.key);
    }

    const assertiveRegion = document.querySelector(
      '[data-ui-sdk-announcer="assertive"]',
    );

    instance.api.keydown(
      new KeyboardEvent("keydown", {
        key: " ",
        bubbles: true,
        cancelable: true,
      }),
      "item:cursed-gold-fang",
    );
    expect(instance.get().moving?.key).toBe("item:cursed-gold-fang");

    const moved = instance.api.pack("item:cursed-gold-fang");
    expect(moved).toBe(false);
    expect(instance.get().moving).toBeNull();

    vi.runAllTimers();
    expect(assertiveRegion?.textContent).toBe(
      "Cursed Gold Fang snaps its jaws! (-15 HP).",
    );

    instance.api.keydown(
      new KeyboardEvent("keydown", {
        key: " ",
        bubbles: true,
        cancelable: true,
      }),
      "item:cursed-gold-fang",
    );
    instance.api.keydown(
      new KeyboardEvent("keydown", {
        key: "Escape",
        bubbles: true,
        cancelable: true,
      }),
      "item:cursed-gold-fang",
    );
    vi.runAllTimers();

    expect(assertiveRegion?.textContent).toMatch(
      /Moved Cursed Gold Fang back/i,
    );

    instance.destroy();
  });
});
