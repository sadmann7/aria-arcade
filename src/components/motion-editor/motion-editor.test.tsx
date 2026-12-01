// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createAgent } from "@ui-sdk/react/agent";
import { afterEach, beforeAll, describe, expect, test, vi } from "vitest";

import { MotionEditor } from "./motion-editor";

const said: string[] = [];

vi.mock("@ui-sdk/core", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@ui-sdk/core")>()),
  announce: (text: string) => said.push(text),
}));

declare global {
  var __UI_SDK_STRICT__: boolean | undefined;
}

const agent = createAgent();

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
  said.length = 0;
});

describe("MotionEditor", () => {
  test("names every control and lets an agent scrub, switch scenes, and edit tracks", async () => {
    render(<MotionEditor />);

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
      "Play",
      "Playback speed",
      "Onion skin",
      "Loop playback",
      "Camera stage viewport",
      "Scene markers",
      "Playhead scrubber",
      "Selected span timing",
      "Keyframe tracks",
      "Go Orbit",
    ]) {
      expect(labels, `${expectedLabel} is missing from snapshot`).toContain(
        expectedLabel,
      );
    }

    const result = await agent.act({
      steps: [
        { ref: "Playhead scrubber", action: "setValue", args: [2400] },
        { ref: "Playback speed", action: "setValue", args: ["2"] },
        {
          ref: "Keyframe tracks",
          action: "setValue",
          args: ["span-ring-rotate"],
        },
        {
          ref: "Selected span timing",
          action: "setValue",
          args: [[200, 3000]],
        },
        { ref: "Onion skin", action: "setChecked", args: [false] },
      ],
    });
    expect(result.ok, result.error?.message).toBe(true);
    expect(screen.getAllByText("2.40s").length).toBeGreaterThan(0);
    expect(
      screen
        .getByRole("switch", { name: "Onion skin" })
        .getAttribute("aria-checked"),
    ).toBe("false");
  });

  test("asks a person before an agent adds a layer", async () => {
    render(<MotionEditor />);
    const motionAgent = (window as { motionAgent?: typeof agent }).motionAgent;
    expect(motionAgent).toBeDefined();
    if (!motionAgent) return;

    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const refused = await motionAgent.act({
      steps: [{ ref: "Add Starburst layer", action: "press" }],
    });
    expect(refused.ok).toBe(false);
    expect(confirm).toHaveBeenCalledWith(
      "Adds a Starburst layer to your animation",
    );
    expect(screen.queryByText("Starburst 1")).toBeNull();

    confirm.mockReturnValue(true);
    const allowed = await motionAgent.act({
      steps: [
        { ref: "Playhead scrubber", action: "setValue", args: [1200] },
        { ref: "Add Starburst layer", action: "press" },
      ],
    });
    expect(allowed.ok, allowed.error?.message).toBe(true);
    expect(confirm).toHaveBeenCalledTimes(2);
    expect(screen.getByText(/^Starburst \d+$/)).toBeDefined();
    confirm.mockRestore();
  });

  test("asks before an agent replaces every easing in a layer", async () => {
    render(<MotionEditor />);
    const motionAgent = (window as { motionAgent?: typeof agent }).motionAgent;
    if (!motionAgent) throw new Error("window.motionAgent is missing");

    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const spanResult = await motionAgent.act({
      steps: [
        { ref: "Apply Linear cubic-bezier(0, 0, 1, 1)", action: "press" },
      ],
    });
    expect(spanResult.ok, spanResult.error?.message).toBe(true);
    expect(confirm).not.toHaveBeenCalled();

    const layerResult = await motionAgent.act({
      steps: [
        { ref: "Keyframe tracks", action: "setValue", args: ["layer-prism"] },
        {
          ref: "Apply Smooth Step cubic-bezier(0.45, 0, 0.55, 1)",
          action: "press",
        },
      ],
    });
    expect(layerResult.ok).toBe(false);
    expect(confirm).toHaveBeenCalledWith(
      "Replaces the easing on every span in Hero Prism",
    );
    confirm.mockRestore();
  });

  test("asks once when a WebMCP agent adds a layer", async () => {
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
      render(<MotionEditor />);
      expect(
        screen.getByText("WebMCP & window.motionAgent ready"),
      ).toBeDefined();
      const act = tools.get("act");
      if (!act) throw new Error("act was not registered");
      const result = await act.execute({
        steps: [{ ref: "Add Beacon layer", action: "press" }],
      });
      expect(result.ok).toBe(true);
      expect(confirm).toHaveBeenCalledTimes(1);
      expect(confirm).toHaveBeenCalledWith(
        "Adds a Beacon layer to your animation",
      );
    } finally {
      confirm.mockRestore();
      Reflect.deleteProperty(document, "modelContext");
    }
  });

  test("names only window.motionAgent without WebMCP", () => {
    render(<MotionEditor />);
    expect(screen.getByText("window.motionAgent ready")).toBeDefined();
  });

  test("opens the Easing and Asset Shelf drawer to apply curves and add SVG layers", async () => {
    const user = userEvent.setup();
    render(<MotionEditor />);

    await user.click(
      screen.getByRole("button", { name: "Easing & asset shelf" }),
    );
    await user.click(screen.getByRole("button", { name: /Apply Linear/ }));
    expect(
      screen.getByText("Applied Linear easing to Prism Slide X"),
    ).toBeDefined();

    await user.click(
      screen.getByRole("button", { name: "Add Starburst layer" }),
    );
    expect(
      screen.getByText("Added Starburst 1 to scene and keyframe tracks"),
    ).toBeDefined();
    expect(screen.getByText("Starburst 1")).toBeDefined();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Easing & asset shelf" }),
    );
  });

  test("lets an agent read and set the selected span's easing", async () => {
    render(<MotionEditor />);
    const motionAgent = (window as { motionAgent?: typeof agent }).motionAgent;
    if (!motionAgent) throw new Error("window.motionAgent is missing");

    const easing = () =>
      motionAgent
        .snapshot()
        .find((entry) => entry.label === "Selected span easing");
    expect(easing()?.value).toBe("elastic-snap");

    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const result = await motionAgent.act({
      steps: [
        { ref: "Selected span easing", action: "setValue", args: ["Linear"] },
        {
          ref: "Keyframe tracks",
          action: "setValue",
          args: ["span-ring-scale"],
        },
      ],
    });
    expect(result.ok, result.error?.message).toBe(true);
    expect(confirm).not.toHaveBeenCalled();
    expect(easing()?.value).toBe("spring-bounce");
    expect(
      screen.getByText("Applied Linear easing to Prism Slide X"),
    ).toBeDefined();

    const layer = await motionAgent.act({
      steps: [
        { ref: "Keyframe tracks", action: "setValue", args: ["layer-wave"] },
        {
          ref: "Selected span easing",
          action: "setValue",
          args: ["elastic-snap"],
        },
      ],
    });
    expect(layer.ok).toBe(false);
    expect(confirm).toHaveBeenCalledWith(
      "Replaces the easing on every span in Sine Ribbon",
    );
    expect(easing()?.value).toBe("ease-in-out");
    confirm.mockRestore();
  });

  test("jumps playhead to a scene marker and responds to scoped shortcuts", async () => {
    const user = userEvent.setup();
    render(<MotionEditor />);

    await user.click(screen.getByRole("button", { name: "Go Peak" }));
    expect(screen.getAllByText("2.80s").length).toBeGreaterThan(0);

    await user.keyboard("{Home}");
    expect(screen.getAllByText("0.00s").length).toBeGreaterThan(0);
    expect(said).toEqual([
      "Jumped to scene Peak (2.8s)",
      "Playhead at 0 seconds",
    ]);
  });

  test("shows the live scene, new layers included, in the camera viewport", async () => {
    const user = userEvent.setup();
    const { container } = render(<MotionEditor />);
    const cameraLayers = () =>
      container.querySelectorAll("[data-slot=image-cropper-viewport] svg > g");
    expect(cameraLayers()).toHaveLength(3);
    const frameAtReveal = cameraLayers()[1]?.innerHTML;

    await user.click(screen.getByRole("button", { name: "Go Peak" }));
    expect(cameraLayers()[1]?.innerHTML).not.toBe(frameAtReveal);

    await user.click(
      screen.getByRole("button", { name: "Easing & asset shelf" }),
    );
    await user.click(
      screen.getByRole("button", { name: "Add Starburst layer" }),
    );
    expect(cameraLayers()).toHaveLength(4);
  });

  test("refuses an agent that selects a span the keyframe tracks don't have", async () => {
    render(<MotionEditor />);
    const selected = () =>
      agent.snapshot().find((entry) => entry.label === "Keyframe tracks")
        ?.value;
    const before = selected();

    const result = await agent.act({
      steps: [
        { ref: "Keyframe tracks", action: "setValue", args: ["zzz-unknown"] },
      ],
    });
    expect(result.ok).toBe(false);
    expect(result.error?.message).toMatch(
      /^No item "zzz-unknown" in Keyframe tracks \(c\d+\)\. Its items: /,
    );
    expect(selected()).toBe(before);
  });

  test("applies a layer's easing to every span in it", async () => {
    const user = userEvent.setup();
    render(<MotionEditor />);

    const result = await agent.act({
      steps: [
        { ref: "Keyframe tracks", action: "setValue", args: ["layer-prism"] },
      ],
    });
    expect(result.ok, result.error?.message).toBe(true);
    const linearCells = () =>
      screen
        .getAllByRole("gridcell")
        .filter((cell) => cell.textContent === "Linear").length;
    const before = linearCells();
    await user.click(
      screen.getByRole("button", { name: "Easing & asset shelf" }),
    );
    await user.click(screen.getByRole("button", { name: /Apply Linear/ }));
    expect(linearCells()).toBe(before + 3);
  });

  test("runs the playhead through every track row", async () => {
    const user = userEvent.setup();
    render(<MotionEditor />);

    await user.click(screen.getByRole("button", { name: "Go Peak" }));
    const bars = screen
      .getAllByRole("gridcell")
      .filter((cell) => cell.getAttribute("data-slot") === "waterfall-bar");
    expect(bars).toHaveLength(8);
    for (const bar of bars) {
      const line = bar.querySelector<HTMLElement>("span:last-child");
      expect(line?.style.insetInlineStart).toBe("70%");
    }
  });

  test("leaves Space to a focused button", async () => {
    const user = userEvent.setup();
    render(<MotionEditor />);

    const loop = screen.getByRole("switch", { name: "Loop playback" });
    loop.focus();
    await user.keyboard(" ");
    expect(loop.getAttribute("aria-checked")).toBe("false");
    expect(
      screen.getByRole("button", { name: "Play" }).getAttribute("aria-pressed"),
    ).toBe("false");
  });

  test("starts the shelf on its first curve with spaced button names", async () => {
    const user = userEvent.setup();
    render(<MotionEditor />);

    await user.click(
      screen.getByRole("button", { name: "Easing & asset shelf" }),
    );
    const first = screen.getByRole("button", {
      name: "Apply Linear cubic-bezier(0, 0, 1, 1)",
    });
    expect(document.activeElement).toBe(first);
    expect(
      screen.getByRole("button", {
        name: "Apply Spring Bounce spring(1, 140, 14)",
      }),
    ).toBeDefined();
  });
});
