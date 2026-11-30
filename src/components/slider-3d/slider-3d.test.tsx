// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, test, vi } from "vitest";

import { getSlider3DAgent } from "@/lib/slider-3d/agent";

import { Slider3D } from "./slider-3d";

declare global {
  var __UI_SDK_STRICT__: boolean | undefined;
}

const said: string[] = [];

vi.mock("@ui-sdk/core", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@ui-sdk/core")>()),
  announce: (text: string) => said.push(text),
}));

const agent = getSlider3DAgent();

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

describe("Slider3D", () => {
  test("names every control and lets an agent crush a 3D wall slider and reset walls with confirm", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(true);
    render(<Slider3D />);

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
    for (const expected of [
      "Column 1",
      "Column 24",
      "Column 48",
      "Slider columns",
      "Slider rails",
      "Mute sound",
      "Reset walls",
      "Move forward",
      "Turn left",
      "Turn right",
      "Announce view",
    ]) {
      expect(labels, `${expected} missing from snapshot`).toContain(expected);
    }

    const bend = await agent.act({
      steps: [{ ref: "Column 24", action: "setValue", args: [[45, 55]] }],
    });
    expect(bend.ok, bend.error?.message).toBe(true);

    const crush = await agent.act({
      steps: [{ ref: "Column 24", action: "setValue", args: [[48, 52]] }],
    });
    expect(crush.ok).toBe(false);
    expect(crush.error?.message).toMatch(/took \[46,54\]/);
    expect(said.some((msg) => msg.includes("Collapsed crimson vault"))).toBe(
      true,
    );

    const reset = await agent.act({
      steps: [{ ref: "Reset walls", action: "press" }],
    });
    expect(reset.ok, reset.error?.message).toBe(true);
    expect(confirm).toHaveBeenCalledWith(
      "Restores all bent and collapsed walls back to solid.",
    );
    expect(said).toContain("All walls reset to solid");
  });

  test("switches slider column resolution and navigates with D-pad buttons", async () => {
    const user = userEvent.setup();
    render(<Slider3D />);

    expect(screen.getAllByRole("slider")).toHaveLength(96);

    const selectRes = await agent.act({
      steps: [{ ref: "Slider columns", action: "setValue", args: ["24"] }],
    });
    expect(selectRes.ok, selectRes.error?.message).toBe(true);
    expect(screen.getAllByRole("slider")).toHaveLength(48);

    const beforeCoords = screen.getByText(/\(3\.5, 7\.5\)/);
    expect(beforeCoords).toBeDefined();
    await user.click(screen.getByRole("button", { name: "Move forward" }));
    expect(screen.queryByText(/\(3\.5, 7\.5\)/)).toBeNull();
  });

  test("supports keyboard shortcuts, Escape out of a slider thumb, and gallery link", async () => {
    const user = userEvent.setup();
    render(<Slider3D />);

    expect(
      screen
        .getByRole("link", { name: "All experiments" })
        .getAttribute("href"),
    ).toBe("/");

    await user.keyboard("tmv");
    expect(
      screen
        .getByRole("button", { name: "Slider rails" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
    expect(
      screen
        .getByRole("button", { name: "Mute sound" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
    expect(said.some((msg) => msg.startsWith("Facing "))).toBe(true);

    const floorThumb = screen.getByRole("slider", { name: "Column 24 floor" });
    floorThumb.focus();
    expect(document.activeElement).toBe(floorThumb);
    await user.keyboard("{Escape}");
    expect(document.activeElement).not.toBe(floorThumb);
    expect(said).toContain("Returned focus to viewport");

    expect(
      screen
        .getByRole("link", { name: "Skip wall sliders" })
        .getAttribute("href"),
    ).toBe("#slider-3d-controls");
  });

  test("ignores global shortcuts while Slider columns Select is open", async () => {
    const user = userEvent.setup();
    render(<Slider3D />);

    const trigger = screen.getByRole("combobox", { name: "Slider columns" });
    await user.click(trigger);
    await user.keyboard("mt");

    expect(
      screen
        .getByRole("button", { name: "Mute sound" })
        .getAttribute("aria-pressed"),
    ).toBe("false");
    expect(
      screen
        .getByRole("button", { name: "Slider rails" })
        .getAttribute("aria-pressed"),
    ).toBe("false");
  });
});
