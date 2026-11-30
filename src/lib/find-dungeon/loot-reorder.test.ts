// @vitest-environment jsdom
import {
  announce,
  prepareAnnouncements,
  type TreeReorderRow,
} from "@ui-sdk/core";
import { afterEach, describe, expect, test, vi } from "vitest";

import { createDungeonAudio } from "./audio";
import {
  appendRoomLootRow,
  BRANCH_ROOM_LOOT,
  BRANCH_SATCHEL,
  createInitialLootRows,
  STARTER_ITEM_ID,
} from "./dungeon";
import { lootReorder } from "./loot-reorder";

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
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

    const moved = instance.api.lootToSatchel("item:cursed-gold-fang");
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

  test("handles rejected Web Audio resume and close promises without unhandled rejection", async () => {
    const resume = vi.fn(() => Promise.reject(new Error("autoplay blocked")));
    const close = vi.fn(() => Promise.reject(new Error("already closed")));
    const originalAudioContext = window.AudioContext;

    class StubAudioContext {
      state: AudioContextState = "suspended";
      currentTime = 0;
      destination = {};
      resume = resume;
      close = close;
      createOscillator() {
        return {
          type: "sine",
          frequency: {
            setValueAtTime: vi.fn(),
            exponentialRampToValueAtTime: vi.fn(),
          },
          connect: vi.fn(),
          start: vi.fn(),
          stop: vi.fn(),
        };
      }
      createGain() {
        return {
          gain: {
            setValueAtTime: vi.fn(),
            linearRampToValueAtTime: vi.fn(),
            exponentialRampToValueAtTime: vi.fn(),
          },
          connect: vi.fn(),
        };
      }
    }

    Object.defineProperty(window, "AudioContext", {
      configurable: true,
      writable: true,
      value: StubAudioContext,
    });

    try {
      const audio = createDungeonAudio();
      audio.playLocked();
      audio.dispose();
      await Promise.resolve();
      expect(resume).toHaveBeenCalled();
      expect(close).toHaveBeenCalledTimes(1);
    } finally {
      Object.defineProperty(window, "AudioContext", {
        configurable: true,
        writable: true,
        value: originalAudioContext,
      });
    }
  });
});
