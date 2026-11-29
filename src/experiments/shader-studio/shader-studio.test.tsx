// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createAgent } from "@ui-sdk/react/agent";
import { afterEach, beforeAll, describe, expect, test } from "vitest";

import { ShaderStudio } from "./shader-studio";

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
});

describe("ShaderStudio", () => {
  test("names every control and lets an agent drive colors, passes, and uniforms", async () => {
    render(<ShaderStudio />);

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
      "Render pass hierarchy",
      "Texture UV sampler",
      "Shader code editor",
      "Primary uniform",
      "Accent uniform",
      "Color intensity",
      "Contrast curve",
      "Hue rotation",
      "Cyber Circuit",
    ]) {
      expect(labels, `${expectedLabel} is missing from snapshot`).toContain(
        expectedLabel,
      );
    }

    const result = await agent.act({
      steps: [
        { ref: "Primary uniform", action: "setValue", args: ["#38bdf8"] },
        { ref: "Color intensity", action: "setValue", args: [90] },
        { ref: "Hue rotation", action: "setValue", args: [40] },
        { ref: "Cyber Circuit", action: "press" },
      ],
    });
    expect(result.ok, result.error?.message).toBe(true);
    expect(screen.getByText("Applied preset Cyber Circuit")).toBeDefined();
  });

  test("opens multi-page Command palette and inserts an effect", async () => {
    const user = userEvent.setup();
    render(<ShaderStudio />);

    await user.click(screen.getByRole("button", { name: /Effect palette/ }));
    await user.click(screen.getByText("Insert filter effect…"));
    await user.click(screen.getByText("/invert"));

    expect(screen.getByText("Inserted /invert")).toBeDefined();
    const editor =
      screen.getByLabelText<HTMLTextAreaElement>("Shader code editor");
    expect(editor.value).toContain("/invert");
  });

  test("opens Trigger Menu when typing / in the shader code editor", async () => {
    const user = userEvent.setup();
    render(<ShaderStudio />);

    const editor =
      screen.getByLabelText<HTMLTextAreaElement>("Shader code editor");
    await user.click(editor);
    await user.clear(editor);
    await user.type(editor, "/noi");
    await user.keyboard("{Control>} {/Control}");
    expect(await screen.findByText("noise")).toBeDefined();
    await user.keyboard("{Enter}");
    expect(editor.value).toContain("/noise");
    expect(screen.getByText("Inserted /noise")).toBeDefined();
  });
});
