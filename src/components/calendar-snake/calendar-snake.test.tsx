// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, test, vi } from "vitest";

import { createGame, type Game } from "@/lib/calendar-snake/game";

import { CalendarSnake } from "./calendar-snake";

const said = vi.hoisted(() => [] as string[]);

vi.mock("@ui-sdk/core", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@ui-sdk/core")>()),
  announce: (text: string) => said.push(text),
}));

beforeAll(() => {
  Element.prototype.scrollIntoView = function () {};
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  said.length = 0;
  localStorage.clear();
});

function day(date: string) {
  const cell = document.querySelector<HTMLElement>(`[data-value="${date}"]`);
  if (!cell) throw new Error(`No day ${date}`);
  return cell;
}

function selected() {
  return [...document.querySelectorAll("[data-selected]")].map((cell) =>
    cell.getAttribute("data-value"),
  );
}

async function play(game?: Game, pace?: string) {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  render(<CalendarSnake today="2026-11-28" seed={7} initialGame={game} />);
  if (pace) await user.click(screen.getByRole("radio", { name: pace }));
  if (!game) {
    await user.click(screen.getByRole("button", { name: "Start" }));
  } else {
    await act(async () => {
      day(game.snake[0] ?? "").focus();
    });
  }
  return user;
}

async function step(count = 1) {
  for (let index = 0; index < count; index++) {
    await act(async () => {
      vi.advanceTimersByTime(320);
    });
  }
}

describe("calendar snake", () => {
  test("starts with the snake selected and its head focused", async () => {
    await play();
    expect(selected()).toEqual(["2026-11-08", "2026-11-09", "2026-11-10"]);
    expect(document.activeElement).toBe(day("2026-11-10"));
    expect(said[0]).toMatch(/^Cake on /);
  });

  test("moves the focus a day each tick", async () => {
    await play();
    await step();
    expect(document.activeElement).toBe(day("2026-11-11"));
    expect(selected()).toEqual(["2026-11-09", "2026-11-10", "2026-11-11"]);
  });

  test("turns with arrow keys instead of moving the focus", async () => {
    const user = await play();
    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(day("2026-11-10"));
    await step();
    expect(document.activeElement).toBe(day("2026-11-17"));
  });

  test("points the head at a turn as soon as it is pressed", async () => {
    const user = await play();
    const heading = () =>
      day("2026-11-10")
        .querySelector("[data-heading]")
        ?.getAttribute("data-heading");
    expect(heading()).toBe("right");
    await user.keyboard("{ArrowDown}");
    expect(heading()).toBe("down");
    expect(selected()).toEqual(["2026-11-08", "2026-11-09", "2026-11-10"]);
    expect(
      screen.getByRole("gridcell", { name: /Nov(ember)? 10(, 2026)?$/ }),
    ).toBe(day("2026-11-10"));
  });

  test("ignores the calendar's other keys", async () => {
    const user = await play();
    await user.keyboard("{PageDown}{End}{Enter}");
    expect(document.activeElement).toBe(day("2026-11-10"));
    expect(selected()).toHaveLength(3);
  });

  test("eats cake and books a meeting", async () => {
    await play({ ...createGame("2026-11", 7), cake: "2026-11-11" });
    await step();
    expect(selected()).toHaveLength(4);
    expect(document.querySelectorAll("[data-unavailable]")).toHaveLength(1);
    expect(said.at(-1)).toMatch(
      /^Ate the cake\. 4 days long\. Meeting booked on/,
    );
  });

  test("ends on a meeting", async () => {
    await play({ ...createGame("2026-11", 7), meetings: ["2026-11-11"] });
    await step();
    expect(screen.getByText("Game over", { selector: "p" })).toBeDefined();
    expect(screen.getByText("Ran into a meeting.")).toBeDefined();
    expect(said.at(-1)).toBe("Ran into a meeting. Game over. 0 eaten.");
    expect(screen.getByRole("button", { name: "Play again" })).toBeDefined();
  });

  test("says why the game ended when it runs off the calendar", async () => {
    await play({
      ...createGame("2026-11", 7),
      snake: ["2027-01-31", "2027-01-30", "2027-01-29"],
    });
    await step();
    expect(screen.getByText("Ran off the calendar.")).toBeDefined();
  });

  test("pauses with P and resumes", async () => {
    const user = await play();
    await user.keyboard("p");
    await step(3);
    expect(selected()).toEqual(["2026-11-08", "2026-11-09", "2026-11-10"]);
    const [resume] = screen.getAllByRole("button", { name: "Resume" });
    if (resume) await user.click(resume);
    await step();
    expect(document.activeElement).toBe(day("2026-11-11"));
  });

  test("pauses when Tab leaves the board for the pad", async () => {
    const user = await play();
    await user.tab();
    const pad = screen.getByRole("button", { name: "A day earlier" });
    expect(document.activeElement).toBe(pad);
    await step(2);
    expect(document.activeElement).toBe(pad);
    expect(selected()).toEqual(["2026-11-08", "2026-11-09", "2026-11-10"]);
  });

  test("steers with capital WASD", async () => {
    const user = await play();
    await user.keyboard("S");
    await step();
    expect(document.activeElement).toBe(day("2026-11-17"));
  });

  test("waits for an arrow in step mode", async () => {
    const user = await play(undefined, "Step");
    await step(5);
    expect(document.activeElement).toBe(day("2026-11-10"));
    await user.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(day("2026-11-11"));
    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(day("2026-11-18"));
    expect(selected()).toEqual(["2026-11-10", "2026-11-11", "2026-11-18"]);
  });

  test("moves a third as often in slow mode", async () => {
    await play(undefined, "Slow");
    await step();
    expect(document.activeElement).toBe(day("2026-11-10"));
    await step(2);
    expect(document.activeElement).toBe(day("2026-11-11"));
  });

  test("names the speeds and days briefly while playing", async () => {
    await play();
    expect(screen.getByRole("radiogroup", { name: "Speed" })).toBeDefined();
    expect(screen.getByRole("radio", { name: "Fast" })).toHaveProperty(
      "ariaChecked",
      "true",
    );
    expect(screen.getByRole("gridcell", { name: "Tue, Nov 10" })).toBeDefined();
  });

  test("remembers the best score after a reload", async () => {
    await play({
      ...createGame("2026-11", 7),
      score: 4,
      meetings: ["2026-11-11"],
    });
    await step();
    expect(localStorage.getItem("calendar-snake:best")).toBe("4");
    cleanup();
    render(<CalendarSnake today="2026-11-28" seed={7} />);
    expect(screen.getByText("Best").nextElementSibling?.textContent).toBe("4");
  });

  test("keeps a higher best score", async () => {
    localStorage.setItem("calendar-snake:best", "9");
    await play({
      ...createGame("2026-11", 7),
      score: 2,
      meetings: ["2026-11-11"],
    });
    await step();
    expect(localStorage.getItem("calendar-snake:best")).toBe("9");
    expect(screen.getByText("Best").nextElementSibling?.textContent).toBe("9");
  });
});
