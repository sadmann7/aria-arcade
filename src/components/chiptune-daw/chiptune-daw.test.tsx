// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, test, vi } from "vitest";

import { getDawAgent } from "@/lib/chiptune-daw/agent";

import { ChiptuneDaw } from "./chiptune-daw";

declare global {
  var __UI_SDK_STRICT__: boolean | undefined;
}

const said: string[] = [];

vi.mock("@ui-sdk/core", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@ui-sdk/core")>()),
  announce: (text: string) => said.push(text),
}));

const agent = getDawAgent();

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

describe("ChiptuneDaw", () => {
  test("exposes every control with a name and lets an agent jam directly", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    render(<ChiptuneDaw />);

    const components = agent
      .snapshot()
      .filter((entry) => !entry.offPage && entry.component !== "more");
    for (const entry of components) {
      expect(
        entry.label,
        `${entry.component} ${entry.ref} has no name`,
      ).toBeTruthy();
    }

    const labels = components.map((entry) => entry.label);
    for (const expectedLabel of [
      "Arrangement timeline",
      "Pattern preset",
      "Oscillator waveform",
      "Tempo BPM",
      "Master gain",
      "Loop bounds",
      "Envelope timing",
      "EQ bands",
      "Kick steps",
      "Snare steps",
      "Hi-hat steps",
      "Lead steps",
      "Play",
      "Mute",
      "Master left VU",
      "Jam boss rush",
    ]) {
      expect(labels, `${expectedLabel} is missing from snapshot`).toContain(
        expectedLabel,
      );
    }

    const result = await agent.act({
      steps: [
        { ref: "Tempo BPM", action: "setValue", args: [152] },
        { ref: "Oscillator waveform", action: "setValue", args: ["sawtooth"] },
        { ref: "Loop bounds", action: "setValue", args: [[1, 8]] },
        { ref: "Kick steps", action: "setValue", args: [["step-1", "step-5"]] },
        { ref: "Mute", action: "setPressed", args: [true] },
      ],
    });
    expect(result.ok, result.error?.message).toBe(true);
    expect(confirm.mock.calls).toEqual([
      ["Replaces the kick steps you programmed."],
    ]);
    expect(screen.getByText("152 BPM")).toBeDefined();
    expect(screen.getByText("1–8")).toBeDefined();
    expect(
      screen.getByRole("button", { name: "Mute" }).getAttribute("aria-pressed"),
    ).toBe("true");
  });

  test("toggles drum grid steps and responds to scoped transport shortcuts", async () => {
    const user = userEvent.setup();
    render(<ChiptuneDaw />);

    const kick2 = screen.getByRole("button", { name: "Kick 2" });
    expect(kick2.getAttribute("aria-pressed")).toBe("false");
    await user.click(kick2);
    expect(kick2.getAttribute("aria-pressed")).toBe("true");

    const playToggle = screen.getByRole("button", { name: "Play" });
    expect(playToggle.getAttribute("aria-pressed")).toBe("false");
    await user.keyboard("m");
    expect(
      screen.getByRole("button", { name: "Mute" }).getAttribute("aria-pressed"),
    ).toBe("true");
    await user.keyboard("]");
    expect(screen.getByText("136 BPM")).toBeDefined();
  });

  test("leaves Space to the focused button and announces transport shortcuts", async () => {
    const user = userEvent.setup();
    render(<ChiptuneDaw />);

    const kick2 = screen.getByRole("button", { name: "Kick 2" });
    kick2.focus();
    await user.keyboard(" ");
    expect(kick2.getAttribute("aria-pressed")).toBe("true");
    expect(
      screen.getByRole("button", { name: "Play" }).getAttribute("aria-pressed"),
    ).toBe("false");

    kick2.blur();
    await user.keyboard("mm]]");
    expect(said).toEqual(["Muted", "Unmuted", "136 BPM", "140 BPM"]);
  });

  test("plays and stops with P from a focused step or jam button", async () => {
    const user = userEvent.setup();
    render(<ChiptuneDaw />);
    const playToggle = screen.getByRole("button", { name: "Play" });
    expect(playToggle.getAttribute("aria-keyshortcuts")).toBe("P");

    screen.getByRole("button", { name: "Kick 2" }).focus();
    await user.keyboard("p");
    expect(playToggle.getAttribute("aria-pressed")).toBe("true");

    screen.getByRole("button", { name: "Jam boss rush" }).focus();
    await user.keyboard("p");
    expect(playToggle.getAttribute("aria-pressed")).toBe("false");
    expect(said).toEqual(["Playing", "Stopped"]);
  });

  test("announces playback when Play is pressed with Enter", async () => {
    const user = userEvent.setup();
    render(<ChiptuneDaw />);
    screen.getByRole("button", { name: "Play" }).focus();
    await user.keyboard("{Enter}");
    await user.keyboard("{Enter}");
    expect(said).toEqual(["Playing", "Stopped"]);
  });

  test("runs the in-page AI agent jam routine via createAgent", async () => {
    const user = userEvent.setup();
    render(<ChiptuneDaw />);

    await user.click(screen.getByRole("button", { name: "Jam boss rush" }));
    expect(
      await screen.findByText(/Agent executed "Jam boss rush"/),
    ).toBeDefined();
    expect(said).toEqual([
      expect.stringContaining('Agent executed "Jam boss rush"'),
    ]);
    expect(screen.getByText("148 BPM")).toBeDefined();
  });

  test("refuses an agent that selects a span the arrangement timeline doesn't have", async () => {
    render(<ChiptuneDaw />);
    const selected = () =>
      agent.snapshot().find((entry) => entry.label === "Arrangement timeline")
        ?.value;
    const before = selected();

    const result = await agent.act({
      steps: [
        {
          ref: "Arrangement timeline",
          action: "setValue",
          args: ["zzz-unknown"],
        },
      ],
    });
    expect(result.ok).toBe(false);
    expect(result.error?.message).toMatch(
      /^No item "zzz-unknown" in Arrangement timeline \(c\d+\)\. Its items: /,
    );
    expect(selected()).toBe(before);
  });

  test("reports a jam's changes to agents and drops the stale preset name", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    render(<ChiptuneDaw />);
    const presetTrigger = screen.getByRole("combobox", {
      name: "Pattern preset",
    });
    expect(presetTrigger.textContent).toContain("Arcade Boss");

    const result = await agent.act({
      steps: [{ ref: "Jam acid funk", action: "press" }],
    });
    expect(result.ok, result.error?.message).toBe(true);
    expect(result.steps[0]?.result).not.toMatch(/still running/);
    expect(result.steps[0]?.changes?.map((change) => change.label)).toEqual(
      expect.arrayContaining(["Tempo BPM", "Snare steps"]),
    );
    expect(presetTrigger.textContent).toContain("Custom pattern");
  });

  test("asks a person before an agent starts sound or overwrites the pattern", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    render(<ChiptuneDaw />);
    const playToggle = screen.getByRole("button", { name: "Play" });

    for (const step of [
      { ref: "Play", action: "setPressed", args: [true] },
      { ref: "Pattern preset", action: "setValue", args: ["Empty Grid"] },
      { ref: "Jam boss rush", action: "press" },
      { ref: "Kick steps", action: "setValue", args: [[]] },
    ]) {
      const result = await agent.act({ steps: [step] });
      expect(result.ok, step.ref).toBe(false);
      expect(result.error?.message).toMatch(/The person said no/);
    }
    expect(confirm.mock.calls.map(([text]) => text)).toEqual([
      "Starts playing sound.",
      "Replaces the whole step pattern, tempo and waveform with the chosen preset.",
      "Replaces the tempo, synth settings, loop and steps with the boss rush jam.",
      "Replaces the kick steps you programmed.",
    ]);
    expect(playToggle.getAttribute("aria-pressed")).toBe("false");
    expect(
      screen
        .getByRole("button", { name: "Kick 1" })
        .getAttribute("aria-pressed"),
    ).toBe("true");

    confirm.mockReturnValue(true);
    const result = await agent.act({
      steps: [{ ref: "Tempo BPM", action: "setValue", args: [140] }],
    });
    expect(result.ok, result.error?.message).toBe(true);
    expect(confirm).toHaveBeenCalledTimes(4);
  });

  test("names WebMCP in the footer only when the browser has it", () => {
    render(<ChiptuneDaw />);
    expect(screen.getByText("window.chiptuneAgent ready")).toBeDefined();
  });

  test("asks once when the browser's agent overwrites steps through WebMCP", async () => {
    const tools = new Map<
      string,
      { execute: (input: unknown) => Promise<{ ok: boolean }> }
    >();
    Object.assign(document, {
      modelContext: {
        registerTool: (tool: {
          name: string;
          execute: (input: unknown) => Promise<{ ok: boolean }>;
        }) => {
          tools.set(tool.name, tool);
          return Promise.resolve();
        },
      },
    });
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    try {
      render(<ChiptuneDaw />);
      expect(
        screen.getByText("WebMCP & window.chiptuneAgent ready"),
      ).toBeDefined();

      const result = await tools.get("act")?.execute({
        steps: [{ ref: "Jam acid funk", action: "press" }],
      });
      expect(result?.ok).toBe(true);
      expect(confirm.mock.calls).toEqual([
        [
          "Replaces the tempo, synth settings, loop and steps with the acid funk jam.",
        ],
      ]);
      expect(screen.getByText("118 BPM")).toBeDefined();
    } finally {
      Reflect.deleteProperty(document, "modelContext");
    }
  });

  test("asks before an agent unmutes or raises the gain while playing", async () => {
    const user = userEvent.setup();
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    render(<ChiptuneDaw />);
    await user.click(screen.getByRole("button", { name: "Play" }));
    await user.keyboard("m");

    const unmute = await agent.act({
      steps: [{ ref: "Mute", action: "setPressed", args: [false] }],
    });
    expect(unmute.ok).toBe(false);
    expect(confirm.mock.calls).toEqual([["Turns the sound back on."]]);

    confirm.mockReturnValue(true);
    await agent.act({
      steps: [
        { ref: "Mute", action: "setPressed", args: [false] },
        { ref: "Master gain", action: "setValue", args: [0] },
        { ref: "Master gain", action: "setValue", args: [50] },
      ],
    });
    expect(confirm.mock.calls.map(([text]) => text)).toEqual([
      "Turns the sound back on.",
      "Turns the sound back on.",
      "Turns the sound back up.",
    ]);
  });
});
