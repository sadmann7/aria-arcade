// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, test, vi } from "vitest";

import { getConsoleAgent } from "@/lib/agent-advance/agent";

import { AgentAdvance } from "./agent-advance";

declare global {
  var __UI_SDK_STRICT__: boolean | undefined;
}

const gba = vi.hoisted(() => ({
  press: vi.fn(async () => ({ frame: 42, text: "• Random Map" })),
  hold: vi.fn(),
  setRunning: vi.fn(),
  loadRom: vi.fn(async () => ({ frame: 0, text: "" })),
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

  test("leaves failed agent steps out of the log", async () => {
    render(<AgentAdvance />);

    await act(() =>
      agent.act({
        steps: [
          { ref: "Game Boy Advance", action: "pressButton", args: ["Jump"] },
        ],
      }),
    );
    await act(() =>
      agent.act({
        steps: [
          { ref: "Game Boy Advance", action: "pressButton", args: ["A", 0] },
        ],
      }),
    );

    expect(screen.queryByText(/pressButton/)).toBeNull();
    expect(screen.getByText(/No steps yet/)).toBeTruthy();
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

  test("lets go of a held button when its key comes up on the toolbar", async () => {
    const user = userEvent.setup();
    render(<AgentAdvance />);

    screen.getByRole("application", { name: "Game Boy Advance" }).focus();
    await user.keyboard("{z>}");
    screen.getByRole("button", { name: "B" }).focus();
    await user.keyboard("{/z}");

    expect(gba.hold).toHaveBeenLastCalledWith("A", false);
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

  test("presses the focused toolbar button on Enter, not Start", async () => {
    const user = userEvent.setup();
    render(<AgentAdvance />);

    screen.getByRole("button", { name: "A" }).focus();
    await user.keyboard("{Enter}");

    expect(gba.press).toHaveBeenCalledWith(["A"], 6, 0);
    expect(gba.press).not.toHaveBeenCalledWith(
      ["Start"],
      expect.anything(),
      expect.anything(),
    );
    expect(gba.hold).not.toHaveBeenCalledWith("Start", true);
  });

  test("keeps the game's name and shows why a ROM didn't load", async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    gba.loadRom.mockRejectedValueOnce(new Error("That file isn't a GBA game."));
    const { container } = render(<AgentAdvance />);

    const input =
      container.querySelector<HTMLInputElement>('input[type="file"]');
    if (!input) throw new Error("No file input.");
    await user.upload(input, new File([new Uint8Array(1024)], "bogus.gba"));

    const message = "Couldn't load bogus.gba. That file isn't a GBA game.";
    expect(await screen.findAllByText(message)).toHaveLength(2);
    expect(screen.getByText(/Text read from µCity Advance/)).toBeTruthy();
  });
});
