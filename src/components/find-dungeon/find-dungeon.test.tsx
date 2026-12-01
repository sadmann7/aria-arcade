// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, test, vi } from "vitest";

import { getDungeonAgent } from "@/lib/find-dungeon/agent";
import { createDungeon, TOTAL_ROOMS } from "@/lib/find-dungeon/dungeon";

import { FindDungeon } from "./find-dungeon";

declare global {
  var __UI_SDK_STRICT__: boolean | undefined;
}

const said: string[] = [];

vi.mock("@ui-sdk/core", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@ui-sdk/core")>()),
  announce: (text: string) => said.push(text),
}));

const agent = getDungeonAgent();

beforeAll(() => {
  globalThis.__UI_SDK_STRICT__ = true;
  HTMLElement.prototype.showPopover = function () {};
  HTMLElement.prototype.hidePopover = function () {};
  Element.prototype.getAnimations = () => [];
  Element.prototype.scrollIntoView = function () {};
  Element.prototype.checkVisibility = () => true;
  Element.prototype.getClientRects = () => [] as unknown as DOMRectList;
  document.elementFromPoint = () => null;
  document.elementsFromPoint = () => [];
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  document.head.append(
    Object.assign(document.createElement("style"), {
      textContent: "[popover] { display: block !important }",
    }),
  );
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  said.length = 0;
});

async function searchWithTorch(
  user: ReturnType<typeof userEvent.setup>,
  query: string,
  input = screen.getByLabelText("Torch search"),
  submitButton = screen.getByRole("button", { name: "Cast torch" }),
) {
  await user.clear(input);
  await user.type(input, query);
  await user.click(submitButton);
}

describe("FindDungeon", { timeout: 15_000 }, () => {
  test("renders 500 rooms and cancels clicks on sealed chambers with an announcement", async () => {
    const user = userEvent.setup();
    render(<FindDungeon />);

    expect(document.querySelectorAll("[data-room-id]").length).toBe(
      TOTAL_ROOMS,
    );
    expect(screen.getByText("1/500")).toBeDefined();

    const sealedTrigger = screen.getByRole("button", {
      name: /002\s+Sealed Chamber 002/i,
    });
    expect(sealedTrigger.getAttribute("aria-expanded")).toBe("false");

    await user.click(sealedTrigger);

    expect(sealedTrigger.getAttribute("aria-expanded")).toBe("false");
    expect(screen.getByText("1/500")).toBeDefined();
    expect(said).toContain(
      "Room sealed in darkness. Use Ctrl+F or Torch Search to illuminate its contents.",
    );
  });

  test("opens a sealed room via beforematch (find-in-page), unlocks toggling, and wakes mimics on greedy words", async () => {
    const user = userEvent.setup();
    render(<FindDungeon />);

    const keyPanel = document.querySelector<HTMLElement>(
      '[data-room-id="room-073"]',
    );
    expect(keyPanel).not.toBeNull();
    if (!keyPanel) throw new Error("Expected room-073 panel to exist.");

    act(() => {
      keyPanel.dispatchEvent(new Event("beforematch", { bubbles: true }));
    });

    const stratum2Panel = document.querySelector<HTMLElement>(
      '[data-stratum-panel="stratum-02"]',
    );
    expect({
      stratum2Open: stratum2Panel?.hasAttribute("data-open"),
      stratum2Hidden: stratum2Panel?.getAttribute("hidden"),
      keyPanelOpen: keyPanel.hasAttribute("data-open"),
      keyPanelHidden: keyPanel.getAttribute("hidden"),
    }).toEqual({
      stratum2Open: true,
      stratum2Hidden: null,
      keyPanelOpen: true,
      keyPanelHidden: null,
    });

    expect(screen.getByText("2/500")).toBeDefined();
    const keyTrigger = screen.getByRole("button", {
      name: /073\s+Volcanic Folio Vault/i,
    });
    expect(keyTrigger.getAttribute("aria-expanded")).toBe("true");
    expect(
      within(screen.getByRole("tree", { name: "Loot and satchel" })).getByRole(
        "treeitem",
        { name: /Obsidian Key/i },
      ),
    ).toBeDefined();

    await user.click(keyTrigger);
    expect(keyTrigger.getAttribute("aria-expanded")).toBe("false");
    await user.click(keyTrigger);
    expect(keyTrigger.getAttribute("aria-expanded")).toBe("true");

    await searchWithTorch(user, "gold");
    expect(screen.getByText("80/100")).toBeDefined();
    expect(screen.getByText("3/500")).toBeDefined();
    expect(said.some((msg) => /Mimic ambush/i.test(msg))).toBe(true);
  });

  test("supports keyboard tree reordering into Satchel, rejects cursed bait, heals wounds, and unlocks escape", async () => {
    const user = userEvent.setup();
    render(<FindDungeon />);

    const searchInput = screen.getByLabelText("Torch search");
    const castButton = screen.getByRole("button", { name: "Cast torch" });
    const packButton = screen.getByRole("button", {
      name: "Pack selected item",
    });
    const escapeButton = screen.getByRole("button", {
      name: "Descend stairs",
    });
    const tree = screen.getByRole("tree", { name: "Loot and satchel" });

    await searchWithTorch(user, "obsidian key", searchInput, castButton);

    const obsidianItem = within(tree).getByRole("treeitem", {
      name: /Obsidian Key/i,
    });

    act(() => obsidianItem.focus());
    fireEvent.keyDown(obsidianItem, { key: " " });
    fireEvent.keyDown(obsidianItem, { key: "ArrowDown" });
    fireEvent.keyDown(obsidianItem, { key: " " });

    expect(screen.getByText("1/3")).toBeDefined();

    await searchWithTorch(user, "gold", searchInput, castButton);
    expect(screen.getByText("80/100")).toBeDefined();

    const cursedItem = within(tree).getByRole("treeitem", {
      name: /Cursed Gold Fang/i,
    });
    await user.click(cursedItem);
    await user.click(packButton);
    expect(screen.getByText("65/100")).toBeDefined();
    expect(said.some((msg) => /snaps its jaws/i.test(msg))).toBe(true);

    await searchWithTorch(user, "ember flask", searchInput, castButton);
    const flaskItem = within(tree).getByRole("treeitem", {
      name: /Ember Flask/i,
    });
    await user.click(flaskItem);
    await user.click(packButton);
    expect(screen.getByText("90/100")).toBeDefined();

    await searchWithTorch(user, "brass sigil", searchInput, castButton);
    await user.click(packButton);
    expect(screen.getByText("2/3")).toBeDefined();

    await searchWithTorch(user, "starlight key", searchInput, castButton);
    await user.click(packButton);
    expect(screen.getByText("3/3")).toBeDefined();

    expect(escapeButton.getAttribute("aria-disabled")).toBe("true");

    await searchWithTorch(user, "descending stairs", searchInput, castButton);
    expect(escapeButton.getAttribute("aria-disabled")).toBeNull();

    const cursedBeforeEscape = within(tree).getByRole("treeitem", {
      name: /Cursed Gold Fang/i,
    });
    act(() => cursedBeforeEscape.focus());
    fireEvent.keyDown(cursedBeforeEscape, { key: " " });
    expect(cursedBeforeEscape.hasAttribute("data-grabbed")).toBe(true);

    await user.click(escapeButton);
    expect(
      screen.getByRole("heading", { name: /Sanctum Cleared — You Escaped!/i }),
    ).toBeDefined();
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Play again" }),
    );
    expect(cursedBeforeEscape.hasAttribute("data-grabbed")).toBe(false);
    expect(castButton.getAttribute("aria-disabled")).toBe("true");

    const sealedPostEscape = document.querySelector<HTMLElement>(
      '[data-room-id="room-002"]',
    );
    expect(sealedPostEscape).not.toBeNull();
    if (!sealedPostEscape) throw new Error("Expected room-002 panel to exist.");
    act(() => {
      sealedPostEscape.dispatchEvent(
        new Event("beforematch", { bubbles: true }),
      );
    });
    expect(sealedPostEscape.hasAttribute("data-open")).toBe(false);

    await agent.act({
      steps: [
        {
          ref: "Satchel organizer",
          action: "returnToFloor",
          args: ["item:obsidian-key"],
        },
      ],
    });
    expect(screen.getByText("3/3")).toBeDefined();

    await user.click(screen.getByRole("button", { name: "Play again" }));
    expect(document.activeElement).toBe(searchInput);
  }, 15_000);

  test("shows the defeat summary outside the room scroller and focuses Play again", async () => {
    const user = userEvent.setup();
    render(<FindDungeon />);

    for (const trapWord of ["gold", "diamond", "sword", "treasure"]) {
      await searchWithTorch(user, trapWord);
    }
    const scrollIntoView = vi.spyOn(Element.prototype, "scrollIntoView");
    await searchWithTorch(user, "crown");
    await act(
      () =>
        new Promise((resolve) => requestAnimationFrame(() => resolve(null))),
    );
    expect(scrollIntoView).not.toHaveBeenCalled();

    const summary = screen.getByRole("region", { name: "Defeat summary" });
    const roomScroller = screen.getByLabelText("Dungeon strata").parentElement;
    expect(roomScroller?.contains(summary)).toBe(false);
    expect(document.activeElement).toBe(
      within(summary).getByRole("button", { name: "Play again" }),
    );
  }, 30_000);

  test("keeps sealed room panels findable only by their own text and loot", () => {
    render(<FindDungeon />);
    const dungeon = createDungeon();

    for (const panel of document.querySelectorAll<HTMLElement>(
      "[data-room-id]",
    )) {
      const room = dungeon.roomById[panel.dataset.roomId ?? ""];
      if (!room || room.kind === "entry") continue;
      expect(panel.textContent, room.id).toBe(
        room.text + (room.loot?.name ?? ""),
      );
    }
  });

  test("focuses Torch Search with / and never prevents default on Ctrl+F", async () => {
    const user = userEvent.setup();
    render(<FindDungeon />);

    const searchInput = screen.getByLabelText("Torch search");
    expect(document.activeElement).not.toBe(searchInput);

    await user.keyboard("/");
    expect(document.activeElement).toBe(searchInput);

    const ctrlF = new KeyboardEvent("keydown", {
      key: "f",
      ctrlKey: true,
      bubbles: true,
      cancelable: true,
    });
    window.dispatchEvent(ctrlF);
    expect(ctrlF.defaultPrevented).toBe(false);
  });

  test("exposes named controls to createAgent, drives gameplay, and gates Reset with data-agent-confirm", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    render(<FindDungeon />);

    const components = agent
      .snapshot()
      .filter(
        (entry) =>
          !entry.offPage &&
          entry.component !== "more" &&
          entry.component !== "closed",
      );
    for (const entry of components) {
      expect(
        entry.label,
        `${entry.component} ${entry.ref} has no name`,
      ).toBeTruthy();
    }

    const labels = components.map((entry) => entry.label);
    for (const expectedLabel of [
      "Torch search",
      "Cast torch",
      "Sound effects",
      "Reset dungeon",
      "Dungeon strata",
      "Loot and satchel",
      "Satchel organizer",
      "Pack selected item",
      "Consume selected tonic",
      "Descend stairs",
    ]) {
      expect(labels, `${expectedLabel} is missing from snapshot`).toContain(
        expectedLabel,
      );
    }

    const findKey = await agent.act({
      steps: [
        { ref: "Torch search", action: "setValue", args: ["obsidian key"] },
        { ref: "Cast torch", action: "press" },
        {
          ref: "Satchel organizer",
          action: "lootToSatchel",
          args: ["item:obsidian-key"],
        },
      ],
    });
    expect(findKey.ok, findKey.error?.message).toBe(true);
    expect(screen.getByText("2/500")).toBeDefined();
    expect(screen.getByText("1/3")).toBeDefined();

    const refusedReset = await agent.act({
      steps: [{ ref: "Reset dungeon", action: "press" }],
    });
    expect(refusedReset.ok).toBe(false);
    expect(refusedReset.error?.message).toMatch(/The person said no/);
    expect(confirm.mock.calls).toEqual([
      ["Resets all 500 rooms, satchel inventory, and HP to the start."],
    ]);
    expect(screen.getByText("2/500")).toBeDefined();

    confirm.mockReturnValue(true);
    const approvedReset = await agent.act({
      steps: [{ ref: "Reset dungeon", action: "press" }],
    });
    expect(approvedReset.ok, approvedReset.error?.message).toBe(true);
    expect(screen.getByText("1/500")).toBeDefined();
    expect(screen.getByText("0/3")).toBeDefined();
  });

  test("registers WebMCP tools and asks confirmation once through WebMCP", async () => {
    const tools = new Map<
      string,
      { execute: (input: unknown) => Promise<unknown> }
    >();
    Object.assign(document, {
      modelContext: {
        registerTool: (tool: {
          name: string;
          execute: (input: unknown) => Promise<unknown>;
        }) => {
          tools.set(tool.name, tool);
          return Promise.resolve();
        },
      },
    });
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    try {
      render(<FindDungeon />);
      expect(
        screen.getByText("WebMCP & window.findDungeonAgent ready"),
      ).toBeDefined();
      expect(
        (window as Window & { findDungeonAgent?: unknown }).findDungeonAgent,
      ).toBeDefined();

      const snapshotResult = await tools.get("snapshot")?.execute({});
      expect(Array.isArray(snapshotResult)).toBe(true);

      await tools.get("act")?.execute({
        steps: [
          { ref: "Torch search", action: "setValue", args: ["obsidian key"] },
          { ref: "Cast torch", action: "press" },
          { ref: "Reset dungeon", action: "press" },
        ],
      });
      expect(confirm).toHaveBeenCalledTimes(1);
      expect(screen.getByText("1/500")).toBeDefined();
    } finally {
      Reflect.deleteProperty(document, "modelContext");
    }
  });

  test("preserves Ctrl+F, Cmd+F, and Tab while blocking typeahead and out-of-branch moves during grab", async () => {
    const user = userEvent.setup();
    render(<FindDungeon />);

    await searchWithTorch(user, "obsidian key");

    const tree = screen.getByRole("tree", { name: "Loot and satchel" });
    const obsidianItem = within(tree).getByRole("treeitem", {
      name: /Obsidian Key/i,
    });

    act(() => obsidianItem.focus());
    fireEvent.keyDown(obsidianItem, { key: " " });
    expect(obsidianItem.hasAttribute("data-grabbed")).toBe(true);

    const ctrlF = new KeyboardEvent("keydown", {
      key: "f",
      ctrlKey: true,
      bubbles: true,
      cancelable: true,
    });
    act(() => {
      obsidianItem.dispatchEvent(ctrlF);
    });
    expect(ctrlF.defaultPrevented).toBe(false);

    const metaF = new KeyboardEvent("keydown", {
      key: "f",
      metaKey: true,
      bubbles: true,
      cancelable: true,
    });
    act(() => {
      obsidianItem.dispatchEvent(metaF);
    });
    expect(metaF.defaultPrevented).toBe(false);

    const typeaheadKey = new KeyboardEvent("keydown", {
      key: "s",
      bubbles: true,
      cancelable: true,
    });
    act(() => {
      obsidianItem.dispatchEvent(typeaheadKey);
    });
    expect(typeaheadKey.defaultPrevented).toBe(true);
    expect(obsidianItem.hasAttribute("data-grabbed")).toBe(true);

    fireEvent.keyDown(obsidianItem, { key: "ArrowUp" });
    fireEvent.keyDown(obsidianItem, { key: "ArrowLeft" });
    fireEvent.keyDown(obsidianItem, { key: "Home" });
    const orderedItems = within(tree).getAllByRole("treeitem");
    expect(orderedItems[0]?.textContent).toMatch(/Discovered Room Loot/i);
    expect(orderedItems[1]?.textContent).toMatch(/Obsidian Key/i);

    fireEvent.keyDown(obsidianItem, { key: "ArrowDown" });
    fireEvent.keyDown(obsidianItem, { key: "Home" });
    const afterHomeItems = within(tree).getAllByRole("treeitem");
    expect(afterHomeItems[0]?.textContent).toMatch(/Discovered Room Loot/i);
    expect(afterHomeItems[1]?.textContent).toMatch(/Obsidian Key/i);

    const tabEvent = new KeyboardEvent("keydown", {
      key: "Tab",
      bubbles: true,
      cancelable: true,
    });
    act(() => {
      obsidianItem.dispatchEvent(tabEvent);
    });
    expect(tabEvent.defaultPrevented).toBe(false);
    expect(obsidianItem.hasAttribute("data-grabbed")).toBe(false);

    act(() => obsidianItem.focus());
    fireEvent.keyDown(obsidianItem, { key: " " });
    expect(obsidianItem.hasAttribute("data-grabbed")).toBe(true);

    await user.click(
      screen.getByRole("button", { name: "Pack selected item" }),
    );
    expect(screen.getByText("1/3")).toBeDefined();
    expect(obsidianItem.hasAttribute("data-grabbed")).toBe(false);
  });

  test("preserves cursed bite and healing announcements on keyboard drop without reorder overwrite", async () => {
    const user = userEvent.setup();
    render(<FindDungeon />);

    const searchInput = screen.getByLabelText("Torch search");
    const castButton = screen.getByRole("button", { name: "Cast torch" });
    const tree = screen.getByRole("tree", { name: "Loot and satchel" });

    await searchWithTorch(user, "gold", searchInput, castButton);
    const cursedItem = within(tree).getByRole("treeitem", {
      name: /Cursed Gold Fang/i,
    });

    said.length = 0;
    act(() => cursedItem.focus());
    fireEvent.keyDown(cursedItem, { key: " " });
    fireEvent.keyDown(cursedItem, { key: "ArrowDown" });
    fireEvent.keyDown(cursedItem, { key: " " });

    expect(screen.getByText("65/100")).toBeDefined();
    expect(said.at(-1)).toBe(
      "Cursed Gold Fang snaps its jaws! Dropped back to floor (-15 HP).",
    );

    fireEvent.keyDown(cursedItem, { key: " " });
    expect(cursedItem.hasAttribute("data-grabbed")).toBe(true);
    fireEvent.keyDown(cursedItem, { key: "Escape" });
    expect(cursedItem.hasAttribute("data-grabbed")).toBe(false);

    await searchWithTorch(user, "ember flask", searchInput, castButton);
    const flaskItem = within(tree).getByRole("treeitem", {
      name: /Ember Flask/i,
    });

    said.length = 0;
    act(() => flaskItem.focus());
    fireEvent.keyDown(flaskItem, { key: " " });
    fireEvent.keyDown(flaskItem, { key: "ArrowDown" });
    fireEvent.keyDown(flaskItem, { key: " " });

    expect(screen.getByText("90/100")).toBeDefined();
    expect(said.at(-1)).toBe(
      "Drank Ember Flask while packing it! Restored +25 HP (90/100).",
    );
  }, 15_000);

  test("auto-expands a collapsed Satchel on keyboard grab and restores branches on reset", async () => {
    const user = userEvent.setup();
    render(<FindDungeon />);

    await searchWithTorch(user, "obsidian key");

    const tree = screen.getByRole("tree", { name: "Loot and satchel" });
    const satchelBranch = within(tree).getByRole("treeitem", {
      name: /Satchel/i,
    });
    act(() => satchelBranch.focus());
    fireEvent.keyDown(satchelBranch, { key: "ArrowLeft" });
    expect(satchelBranch.getAttribute("aria-expanded")).toBe("false");
    expect(
      within(tree).queryByRole("treeitem", { name: /Brass Lantern/i }),
    ).toBeNull();

    const obsidianItem = within(tree).getByRole("treeitem", {
      name: /Obsidian Key/i,
    });
    act(() => obsidianItem.focus());
    fireEvent.keyDown(obsidianItem, { key: " " });

    expect(satchelBranch.getAttribute("aria-expanded")).toBe("true");
    expect(
      within(tree).getByRole("treeitem", { name: /Brass Lantern/i }),
    ).toBeDefined();
    expect(obsidianItem.hasAttribute("data-grabbed")).toBe(true);

    fireEvent.keyDown(obsidianItem, { key: "ArrowDown" });
    fireEvent.keyDown(obsidianItem, { key: " " });
    expect(screen.getByText("1/3")).toBeDefined();

    const lootBranch = within(tree).getByRole("treeitem", {
      name: /Discovered Room Loot/i,
    });
    act(() => lootBranch.focus());
    fireEvent.keyDown(lootBranch, { key: "ArrowLeft" });
    expect(lootBranch.getAttribute("aria-expanded")).toBe("false");

    await user.click(screen.getByRole("button", { name: "Reset dungeon" }));
    const resetTree = screen.getByRole("tree", { name: "Loot and satchel" });
    expect(
      within(resetTree)
        .getByRole("treeitem", { name: /Discovered Room Loot/i })
        .getAttribute("aria-expanded"),
    ).toBe("true");
    expect(
      within(resetTree)
        .getByRole("treeitem", { name: /Satchel/i })
        .getAttribute("aria-expanded"),
    ).toBe("true");
  });

  test("locks room reveals, Torch Search, and loot moves after defeat", async () => {
    const user = userEvent.setup();
    render(<FindDungeon />);

    const searchInput = screen.getByLabelText("Torch search");
    const castButton = screen.getByRole("button", { name: "Cast torch" });

    for (const trapWord of ["gold", "diamond", "sword", "treasure"]) {
      await searchWithTorch(user, trapWord, searchInput, castButton);
    }

    const tree = screen.getByRole("tree", { name: "Loot and satchel" });
    const cursedItem = within(tree).getByRole("treeitem", {
      name: /Cursed Gold Fang/i,
    });
    act(() => cursedItem.focus());
    fireEvent.keyDown(cursedItem, { key: " " });
    expect(cursedItem.hasAttribute("data-grabbed")).toBe(true);

    const fatalMimicPanel = document.querySelector<HTMLElement>(
      '[data-room-id="room-079"]',
    );
    expect(fatalMimicPanel).not.toBeNull();
    if (!fatalMimicPanel) throw new Error("Expected room-079 panel to exist.");
    act(() => {
      fatalMimicPanel.dispatchEvent(
        new Event("beforematch", { bubbles: true }),
      );
    });

    const stats = document.querySelector("dl");
    expect(stats).not.toBeNull();
    if (!stats) throw new Error("Expected HUD stats list to exist.");

    expect(within(stats).getByText("0/100")).toBeDefined();
    expect(
      screen.getByRole("heading", { name: /Claimed by the Archive/i }),
    ).toBeDefined();
    expect(cursedItem.hasAttribute("data-grabbed")).toBe(false);
    expect(castButton.getAttribute("aria-disabled")).toBe("true");
    expect(within(stats).getByText("6/500")).toBeDefined();

    await user.clear(searchInput);
    await user.type(searchInput, "obsidian key{Enter}");
    expect(within(stats).getByText("6/500")).toBeDefined();

    const sealedKeyPanel = document.querySelector<HTMLElement>(
      '[data-room-id="room-073"]',
    );
    expect(sealedKeyPanel).not.toBeNull();
    if (!sealedKeyPanel) throw new Error("Expected room-073 panel to exist.");

    act(() => {
      sealedKeyPanel.dispatchEvent(new Event("beforematch", { bubbles: true }));
    });
    expect(sealedKeyPanel.hasAttribute("data-open")).toBe(false);
    expect(within(stats).getByText("6/500")).toBeDefined();

    await agent.act({
      steps: [
        {
          ref: "Satchel organizer",
          action: "lootToSatchel",
          args: ["item:cursed-gold-fang"],
        },
      ],
    });
    expect(within(stats).getByText("0/100")).toBeDefined();
    expect(within(stats).getByText("0/3")).toBeDefined();

    const playAgainButton = screen.getByRole("button", { name: "Play again" });
    expect(playAgainButton.className).toContain("text-primary-foreground");
    await user.click(playAgainButton);
    expect(within(stats).getByText("1/500")).toBeDefined();
    expect(document.activeElement).toBe(searchInput);
  }, 15_000);

  test("uses one announcement channel, announces revisits, exposes skip link, and cancels rAF on unmount", async () => {
    const user = userEvent.setup();
    const rafSpy = vi
      .spyOn(window, "requestAnimationFrame")
      .mockReturnValue(42);
    const cancelSpy = vi
      .spyOn(window, "cancelAnimationFrame")
      .mockImplementation(() => {});

    const { unmount } = render(<FindDungeon />);

    expect(within(screen.getByRole("main")).queryByRole("status")).toBeNull();

    const skipLink = screen.getByRole("link", {
      name: "Skip to Loot and Satchel",
    });
    expect(skipLink.getAttribute("href")).toBe("#find-dungeon-satchel");
    const satchelPanel = document.getElementById("find-dungeon-satchel");
    expect(satchelPanel?.tabIndex).toBe(-1);

    await searchWithTorch(user, "obsidian key");
    said.length = 0;
    await searchWithTorch(user, "obsidian key");
    expect(said.at(-1)).toMatch(/Revisited illuminated Room 073/i);

    await user.click(screen.getByRole("button", { name: "Jump 02" }));
    expect(rafSpy).toHaveBeenCalled();

    unmount();
    expect(cancelSpy).toHaveBeenCalledWith(42);
  });
});
