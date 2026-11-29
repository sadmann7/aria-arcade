// @vitest-environment jsdom
import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { settle } from "@ui-sdk/core/testing";
import { afterEach, beforeAll, describe, expect, test, vi } from "vitest";

import {
  type Cell,
  createGame,
  type Game,
  HEIGHT,
  type Kind,
} from "@/lib/menu-tetris/game";

import { MenuTetris } from "./menu-tetris";

const said: string[] = [];
const tones: number[] = [];

class FakeAudioContext {
  state = "running";
  currentTime = 0;
  destination = {};
  async close() {}
  createOscillator() {
    const param = {
      setValueAtTime: (value: number) => tones.push(value),
      exponentialRampToValueAtTime() {},
    };
    return {
      frequency: param,
      connect: (node: unknown) => node,
      start() {},
      stop() {},
    };
  }
  createGain() {
    const gain = {
      gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} },
      connect: (node: unknown) => node,
    };
    return gain;
  }
}

declare global {
  var __UI_SDK_STRICT__: boolean | undefined;
}

beforeAll(() => {
  globalThis.__UI_SDK_STRICT__ = true;
  vi.stubGlobal("AudioContext", FakeAudioContext);
  HTMLElement.prototype.showPopover = function () {};
  HTMLElement.prototype.hidePopover = function () {};
  Element.prototype.getAnimations = () => [];
  Element.prototype.scrollIntoView = function () {};
  Element.prototype.checkVisibility = () => true;
  Element.prototype.getClientRects = () => [] as unknown as DOMRectList;
  document.elementFromPoint = () => null;
  document.elementsFromPoint = () => [];
  globalThis.ResizeObserver ??= class {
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

let stopListening = () => {};

afterEach(() => {
  stopListening();
  cleanup();
  said.length = 0;
  tones.length = 0;
  localStorage.clear();
});

const BOTTOM = HEIGHT - 1;

function withPieces(pieces: [number, Kind, [number, number][]][]): Game {
  const game = createGame(1);
  const cells: Cell[] = pieces.flatMap(([pieceId, , points]) =>
    points.map(([row, col], index) => ({
      id: `${pieceId}-${index}`,
      pieceId,
      row,
      col,
    })),
  );
  const kinds = Object.fromEntries(pieces.map(([id, kind]) => [id, kind]));
  return {
    ...game,
    cells,
    kinds,
    nextId: 100,
    next: "T",
    falling: { id: 99, kind: "T", rotation: 0, row: 0, col: 3 },
  };
}

function armedBottom() {
  return withPieces([
    [
      1,
      "I",
      [
        [BOTTOM, 0],
        [BOTTOM, 1],
        [BOTTOM, 2],
        [BOTTOM, 3],
      ],
    ],
    [
      2,
      "I",
      [
        [BOTTOM, 4],
        [BOTTOM, 5],
        [BOTTOM, 6],
        [BOTTOM, 7],
      ],
    ],
    [
      3,
      "O",
      [
        [BOTTOM - 1, 8],
        [BOTTOM - 1, 9],
        [BOTTOM, 8],
        [BOTTOM, 9],
      ],
    ],
  ]);
}

function board() {
  return screen.getByRole("application", { name: "Menu Tetris board" });
}

async function flush() {
  await act(() => settle());
}

function listen() {
  const region = screen.getByRole("status");
  const observer = new MutationObserver(() => {
    const text = region.textContent?.trim();
    if (text) said.push(text);
  });
  observer.observe(region, { childList: true, characterData: true });
  return () => observer.disconnect();
}

async function setup(game: Game) {
  const user = userEvent.setup();
  render(<MenuTetris initialGame={game} seed={1} />);
  stopListening = listen();
  await flush();
  act(() => board().focus());
  await flush();
  return user;
}

function focusedCell() {
  return document.activeElement?.getAttribute("aria-label") ?? "";
}

describe("MenuTetris", () => {
  test("landed pieces are named widgets whose items are their cells", async () => {
    await setup(armedBottom());
    const toolbars = screen.getAllByRole("toolbar", { name: "I toolbar" });
    expect(toolbars).toHaveLength(2);
    const first = within(toolbars[0] as HTMLElement).getAllByRole("button");
    expect(first.map((button) => button.getAttribute("aria-label"))).toEqual([
      "Bold, row 1, column 1, armed",
      "Italic, row 1, column 2, armed",
      "Underline, row 1, column 3, armed",
      "Strike, row 1, column 4, armed",
    ]);
    const group = screen.getByRole("group", { name: "O button group" });
    expect(within(group).getAllByRole("button")).toHaveLength(4);
  });

  test("Tab switches to clearing and Escape switches back to steering", async () => {
    const user = await setup(armedBottom());
    expect(board().dataset.mode).toBe("steer");
    expect(screen.getByText("Row full!")).not.toBeNull();
    expect(
      screen.getByText(/^Full rows don't vanish on their own here\. Press Tab/),
    ).not.toBeNull();

    await user.tab();
    await flush();
    expect(board().dataset.mode).toBe("clear");
    expect(focusedCell()).toBe("Bold, row 1, column 1, visited");
    expect(screen.getByText(/1 of 10 done\./)).not.toBeNull();

    await user.keyboard("{Escape}");
    await flush();
    expect(document.activeElement).toBe(board());
    expect(board().dataset.mode).toBe("steer");
  });

  test("the button under a full row's explanation starts clearing it", async () => {
    const user = await setup(armedBottom());
    await user.click(screen.getByRole("button", { name: "Clear the row" }));
    await flush();
    expect(board().dataset.mode).toBe("clear");
    expect(focusedCell()).toMatch(/row 1, column 1/);
    expect(screen.queryByRole("button", { name: "Clear the row" })).toBeNull();
  });

  test("the clear rows button moves focus into the armed row", async () => {
    const user = await setup(armedBottom());
    await user.click(screen.getByRole("button", { name: "Clear rows" }));
    await flush();
    expect(board().dataset.mode).toBe("clear");
    expect(focusedCell()).toMatch(/row 1, column 1/);
    await user.click(screen.getByRole("button", { name: "Back to steering" }));
    await flush();
    expect(document.activeElement).toBe(board());
  });

  test("arrowing through every cell of an armed row clears it", async () => {
    const user = await setup(armedBottom());

    await user.tab();
    await user.keyboard("{ArrowRight}{ArrowRight}");
    await flush();
    expect(focusedCell()).toBe("Underline, row 1, column 3, visited");
    const marked = document.querySelectorAll("[data-visited]");
    expect(marked).toHaveLength(3);

    await user.keyboard("{ArrowRight}");
    await user.tab();
    await user.keyboard("{ArrowRight}{ArrowRight}{ArrowRight}");
    await user.tab();
    await flush();
    expect(focusedCell()).toBe("Star, row 2, column 9");
    expect(screen.getAllByRole("toolbar", { name: "I toolbar" })).toHaveLength(
      2,
    );

    await user.keyboard("{ArrowRight}{ArrowRight}");
    await flush();
    expect(focusedCell()).toBe("Flag, row 1, column 9, visited");
    expect(screen.getByText(/9 of 10 done\./)).not.toBeNull();

    await user.keyboard("{ArrowRight}");
    await flush();
    expect(screen.queryAllByRole("toolbar", { name: "I toolbar" })).toEqual([]);
    const group = screen.getByRole("group", { name: "O button group" });
    expect(
      within(group)
        .getAllByRole("button")
        .map((button) => button.getAttribute("aria-label")),
    ).toEqual(["Star, row 1, column 9", "Heart, row 1, column 10"]);
    expect(
      screen.getByText("Lines", { selector: "dt" }).nextElementSibling
        ?.textContent,
    ).toBe("1");
    expect(document.activeElement).toBe(board());
    expect(board().dataset.mode).toBe("steer");
    expect(said).toContain("Row 1 cleared. Back to steering.");
  });

  test("a visit in a row that isn't full marks nothing", async () => {
    const game = armedBottom();
    const user = await setup({
      ...game,
      cells: game.cells.filter((cell) => cell.id !== "1-0"),
    });
    await user.tab();
    await user.keyboard("{ArrowRight}{ArrowRight}");
    await flush();
    expect(document.querySelectorAll("[data-visited]")).toHaveLength(0);
    expect(focusedCell()).toBe("Strike, row 1, column 4");
  });

  test("clearing one armed row moves focus to the next one", async () => {
    const user = await setup(
      withPieces([
        [
          1,
          "I",
          [
            [BOTTOM, 0],
            [BOTTOM, 1],
            [BOTTOM, 2],
            [BOTTOM, 3],
          ],
        ],
        [
          2,
          "I",
          [
            [BOTTOM, 4],
            [BOTTOM, 5],
            [BOTTOM, 6],
            [BOTTOM, 7],
          ],
        ],
        [
          3,
          "I",
          [
            [BOTTOM - 3, 8],
            [BOTTOM - 2, 8],
            [BOTTOM - 1, 8],
            [BOTTOM, 8],
          ],
        ],
        [
          4,
          "I",
          [
            [BOTTOM - 3, 9],
            [BOTTOM - 2, 9],
            [BOTTOM - 1, 9],
            [BOTTOM, 9],
          ],
        ],
        [
          5,
          "I",
          [
            [BOTTOM - 1, 0],
            [BOTTOM - 1, 1],
            [BOTTOM - 1, 2],
            [BOTTOM - 1, 3],
          ],
        ],
        [
          6,
          "I",
          [
            [BOTTOM - 1, 4],
            [BOTTOM - 1, 5],
            [BOTTOM - 1, 6],
            [BOTTOM - 1, 7],
          ],
        ],
      ]),
    );
    expect(screen.getByText("2 full rows")).not.toBeNull();

    await user.tab();
    await user.keyboard("{ArrowRight}{ArrowRight}{ArrowRight}");
    await user.tab();
    await user.keyboard("{ArrowRight}{ArrowRight}{ArrowRight}");
    await user.tab();
    await user.keyboard("{End}");
    await user.tab();
    await user.keyboard("{End}");
    await flush();

    expect(board().dataset.mode).toBe("clear");
    expect(focusedCell()).toBe("Bold, row 1, column 1, visited");
    expect(said).toContain("Row 1 cleared. 1 armed row left.");
  });

  test("a radio piece keeps its tab stop after its checked cell clears", async () => {
    const user = await setup(
      withPieces([
        [
          1,
          "J",
          [
            [BOTTOM - 1, 0],
            [BOTTOM, 0],
            [BOTTOM, 1],
            [BOTTOM, 2],
          ],
        ],
        [
          2,
          "I",
          [
            [BOTTOM, 3],
            [BOTTOM, 4],
            [BOTTOM, 5],
            [BOTTOM, 6],
          ],
        ],
        [
          3,
          "I",
          [
            [BOTTOM, 7],
            [BOTTOM, 8],
            [BOTTOM, 9],
          ],
        ],
      ]),
    );
    await user.tab();
    await user.keyboard("{ArrowRight}{ArrowRight}{ArrowRight}");
    await user.tab();
    await user.keyboard("{ArrowRight}{ArrowRight}{ArrowRight}");
    await user.tab();
    await user.keyboard("{ArrowRight}{ArrowRight}");
    await flush();
    expect(document.activeElement).toBe(board());

    await user.tab();
    await flush();
    expect(focusedCell()).toBe("Yes, row 1, column 1");
  });

  test("a tab list piece adds no hidden tab stops", async () => {
    await setup(
      withPieces([
        [
          1,
          "S",
          [
            [BOTTOM - 1, 1],
            [BOTTOM - 1, 2],
            [BOTTOM, 0],
            [BOTTOM, 1],
          ],
        ],
      ]),
    );
    const panels = document.querySelectorAll("[role=tabpanel]");
    expect(panels.length).toBeGreaterThan(0);
    for (const panel of panels) {
      expect(panel.getAttribute("tabindex")).toBe("-1");
    }
  });

  test("Space drops the falling piece onto the stack as a new widget", async () => {
    const user = await setup(withPieces([]));
    function landed() {
      return [...board().querySelectorAll("[data-cell]")].filter(
        (cell) => !cell.closest("[inert]"),
      );
    }
    expect(landed()).toHaveLength(0);
    await user.keyboard(" ");
    await flush();
    expect(landed()).toHaveLength(4);
    expect(screen.getAllByRole("menubar", { name: "T menubar" })).not.toEqual(
      [],
    );
    expect(document.activeElement).toBe(board());
  });

  test("leaving the game from the pad pauses it, and Resume returns to the board", async () => {
    const user = await setup(withPieces([]));
    const pad = screen.getByRole("button", { name: "Move left" });
    act(() => pad.focus());
    await flush();
    expect(screen.queryByText("Paused")).toBeNull();

    act(() => pad.blur());
    await flush();
    expect(screen.getByText("Paused")).not.toBeNull();

    await user.click(
      screen.getAllByRole("button", { name: "Resume" })[1] as HTMLElement,
    );
    await flush();
    expect(screen.queryByText("Paused")).toBeNull();
    expect(document.activeElement).toBe(board());
  });

  test("the Pause button in the side panel pauses instead of resuming", async () => {
    const user = await setup(withPieces([]));
    await user.click(screen.getByRole("button", { name: "Pause" }));
    await flush();
    expect(screen.getByText("Paused")).not.toBeNull();
    expect(screen.getAllByRole("button", { name: "Resume" })).toHaveLength(2);
  });

  test("leaving the game from the side panel pauses it", async () => {
    await setup(withPieces([]));
    const pause = screen.getByRole("button", { name: "Pause" });
    act(() => pause.focus());
    await flush();
    expect(screen.queryByText("Paused")).toBeNull();

    act(() => pause.blur());
    await flush();
    expect(screen.getByText("Paused")).not.toBeNull();
  });

  test("the game ends and offers another go", async () => {
    const user = await setup(
      withPieces(
        Array.from({ length: 4 }, (_, index) => [
          index + 1,
          "I",
          [
            [0, 3 + index],
            [1, 3 + index],
          ],
        ]),
      ),
    );
    await user.keyboard(" ");
    await flush();
    expect(screen.getByText("Game over")).not.toBeNull();
    expect(said.some((text) => text.startsWith("Game over."))).toBe(true);
    await user.click(screen.getByRole("button", { name: "Play again" }));
    await flush();
    expect(screen.queryByText("Game over")).toBeNull();
  });

  test("P says when the game pauses and plays again", async () => {
    const user = await setup(withPieces([]));
    await user.keyboard("p");
    await flush();
    expect(screen.getByRole("status").textContent).toBe(
      "Paused. Press P to play again.",
    );
    await user.keyboard("p");
    await flush();
    expect(screen.getByRole("status").textContent).toBe("Resumed.");
  });

  test("a move is described at once, with no empty update first", async () => {
    const user = await setup(withPieces([]));
    await user.keyboard("{ArrowLeft}");
    await flush();
    expect(said.at(-1)).toBe("Lands on columns 3 to 5, row 1.");
    expect(said).not.toContain("");
  });

  test("R reads how full the lowest rows are", async () => {
    const game = armedBottom();
    const user = await setup({
      ...game,
      cells: game.cells.filter((cell) => cell.id !== "1-0"),
    });
    await user.keyboard("r");
    await flush();
    expect(screen.getByRole("status").textContent).toBe(
      "The stack is 2 rows tall. Row 1: 9 of 10, open at column 1. Row 2: 2 of 10.",
    );
  });

  test("clearing says how many cells of the row are done", async () => {
    const user = await setup(armedBottom());
    await user.tab();
    await user.keyboard("{ArrowRight}");
    await flush();
    expect(screen.getByRole("status").textContent).toBe(
      "2 of 10 cells in row 1.",
    );
  });

  test("moves make sounds until the sound toggle or M mutes them", async () => {
    const user = await setup(withPieces([]));
    const toggle = screen.getByRole("button", { name: "Sound" });
    expect(toggle.getAttribute("aria-pressed")).toBe("true");

    await user.keyboard("{ArrowLeft}");
    expect(tones).not.toEqual([]);

    await user.click(toggle);
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    act(() => board().focus());
    tones.length = 0;
    await user.keyboard("{ArrowLeft} ");
    expect(tones).toEqual([]);

    await user.keyboard("m");
    expect(toggle.getAttribute("aria-pressed")).toBe("true");
    expect(localStorage.getItem("menu-tetris:muted")).toBe("false");
  });

  test("opening the pieces drawer moves focus into it", async () => {
    const user = await setup(withPieces([]));
    const trigger = screen.getByRole("button", {
      name: "Pieces & how to play",
    });
    expect(trigger.getAttribute("aria-expanded")).toBe("false");

    await user.click(trigger);
    await act(() => new Promise(requestAnimationFrame));
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Close pieces & how to play" }),
    );
    expect(screen.getByText("O button group")).not.toBeNull();

    await user.keyboard("{Enter}");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(trigger);
  });
});
