// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, test, vi } from "vitest";

import { getConsoleAgent } from "./agent";
import { AgentAdvance } from "./agent-advance";

declare global {
  var __UI_SDK_STRICT__: boolean | undefined;
}

const gba = vi.hoisted(() => ({
  press: vi.fn(async () => ({ frame: 42, text: "• Random Map" })),
  hold: vi.fn(),
  setRunning: vi.fn(),
  loadRom: vi.fn(),
}));

vi.mock("@/hooks/agent-advance/use-console", () => ({
  useConsole: () => ({
    canvasRef: { current: null },
    frame: 40,
    text: "• Load Saved Game\n  Random Map",
    isReady: true,
    error: null,
    ...gba,
  }),
}));

const agent = getConsoleAgent();

beforeAll(() => {
  globalThis.__UI_SDK_STRICT__ = true;
  Element.prototype.scrollIntoView = function () {};
  Element.prototype.getAnimations = () => [];
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function consoleEntry() {
  return agent.snapshot().find((entry) => entry.component === "game-console");
}

describe("AgentAdvance", () => {
  test("shows the agent the screen text and the console's actions", () => {
    render(<AgentAdvance />);

    expect(consoleEntry()).toMatchObject({
      label: "Game Boy Advance",
      value: "• Load Saved Game\n  Random Map",
      actions: ["pressButton", "wait"],
    });
    expect(screen.getByText(/• Load Saved Game/)).toBeTruthy();
  });

  test("runs an agent's press for its hold and settle frames and logs it", async () => {
    render(<AgentAdvance />);

    const result = await act(() =>
      agent.act({
        steps: [
          { ref: "Game Boy Advance", action: "pressButton", args: ["a"] },
        ],
      }),
    );
    expect(result.ok).toBe(true);

    expect(gba.press).toHaveBeenCalledWith(["A"], 6, 30);
    expect(
      screen.getByText('pressButton("a") on Game Boy Advance'),
    ).toBeTruthy();
  });

  test("tells an agent which buttons exist when it names a wrong one", async () => {
    render(<AgentAdvance />);

    const result = await act(() =>
      agent.act({
        steps: [
          { ref: "Game Boy Advance", action: "pressButton", args: ["Jump"] },
        ],
      }),
    );

    expect(result.ok).toBe(false);
    expect(result.error?.message).toBe(
      'No button "Jump". Buttons: Up, Down, Left, Right, A, B, L, R, Start, Select.',
    );
    expect(gba.press).not.toHaveBeenCalled();
  });

  test("lets an agent press a controller button by its name too", async () => {
    render(<AgentAdvance />);

    await act(() =>
      agent.act({
        steps: [{ ref: "Controller", action: "press", args: ["Start"] }],
      }),
    );

    expect(gba.press).toHaveBeenCalledWith(["Start"], 6, 0);
  });

  test("waits without pressing anything", async () => {
    render(<AgentAdvance />);

    await act(() =>
      agent.act({
        steps: [{ ref: "Game Boy Advance", action: "wait", args: [120] }],
      }),
    );

    expect(gba.press).toHaveBeenCalledWith([], 120, 0);
  });

  test("holds a button for as long as its key is down", async () => {
    const user = userEvent.setup();
    render(<AgentAdvance />);

    screen.getByRole("application", { name: "Game Boy Advance" }).focus();
    await user.keyboard("{ArrowUp>}");
    expect(gba.hold).toHaveBeenLastCalledWith("Up", true);
    await user.keyboard("{/ArrowUp}");
    expect(gba.hold).toHaveBeenLastCalledWith("Up", false);
  });

  test("freezes the game and steps one press per key", async () => {
    const user = userEvent.setup();
    render(<AgentAdvance />);

    await user.click(
      screen.getByRole("switch", { name: "Freeze between presses" }),
    );
    expect(gba.setRunning).toHaveBeenLastCalledWith(false);

    screen.getByRole("application", { name: "Game Boy Advance" }).focus();
    await user.keyboard("z");
    expect(gba.press).toHaveBeenCalledWith(["A"], 6, 30);
    expect(gba.hold).not.toHaveBeenCalled();
  });

  test("presses a controller button from the toolbar", async () => {
    const user = userEvent.setup();
    render(<AgentAdvance />);

    await user.click(screen.getByRole("button", { name: "Start" }));

    expect(gba.press).toHaveBeenCalledWith(["Start"], 6, 0);
  });
});
