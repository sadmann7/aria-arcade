// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createAgent } from "@ui-sdk/react/agent";
import { afterEach, beforeAll, describe, expect, test, vi } from "vitest";

import { ShaderStudio } from "./shader-studio";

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
      "Pass hierarchy",
      "UV texture sampler",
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
      ],
    });
    expect(result.ok, result.error?.message).toBe(true);
  });

  test("asks a person before an agent loads a preset", async () => {
    render(<ShaderStudio />);
    const shaderAgent = (window as { shaderAgent?: typeof agent }).shaderAgent;
    expect(shaderAgent).toBeDefined();
    if (!shaderAgent) return;

    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const refused = await shaderAgent.act({
      steps: [{ ref: "Cyber Circuit", action: "press" }],
    });
    expect(refused.ok).toBe(false);
    expect(confirm).toHaveBeenCalledWith(
      "Replaces your texture, uniforms, passes and shader code with the Cyber Circuit preset",
    );
    expect(screen.queryByText("Applied preset Cyber Circuit")).toBeNull();

    confirm.mockReturnValue(true);
    const allowed = await shaderAgent.act({
      steps: [
        { ref: "Primary uniform", action: "setValue", args: ["#38bdf8"] },
        { ref: "Cyber Circuit", action: "press" },
      ],
    });
    expect(allowed.ok, allowed.error?.message).toBe(true);
    expect(confirm).toHaveBeenCalledTimes(2);
    expect(screen.getByText("Applied preset Cyber Circuit")).toBeDefined();
    confirm.mockRestore();
  });

  test("names WebMCP in the footer only when the browser has it", () => {
    render(<ShaderStudio />);
    expect(screen.getByText("window.shaderAgent ready")).toBeDefined();
    cleanup();

    Object.assign(document, {
      modelContext: { registerTool: () => Promise.resolve() },
    });
    try {
      render(<ShaderStudio />);
      expect(
        screen.getByText("WebMCP & window.shaderAgent ready"),
      ).toBeDefined();
    } finally {
      Reflect.deleteProperty(document, "modelContext");
    }
  });

  test("shows the palette shortcut the same way in the header and footer", () => {
    render(<ShaderStudio />);

    const header = screen.getByRole("button", { name: /Effect palette/ });
    const hints = screen.getByRole("list", { name: "Keyboard hints" });
    const footerCap = hints.querySelector("kbd [aria-hidden]")?.textContent;
    expect(footerCap).toBeTruthy();
    expect(header.textContent).toContain(footerCap);
  });

  test("refuses an agent's pass list that isn't a list of passes", async () => {
    render(<ShaderStudio />);

    for (const [args, message] of [
      [[true], /takes a list, not true/],
      [
        [["pass-bloom", "pass-unknown"]],
        /^No item "pass-unknown" in Pass hierarchy \(c\d+\)\.$/,
      ],
    ] as const) {
      const result = await agent.act({
        steps: [
          { ref: "Pass hierarchy", action: "setChecked", args: [...args] },
        ],
      });
      expect(result.ok, JSON.stringify(args)).toBe(false);
      expect(result.error?.message).toMatch(message);
    }

    expect(screen.getByText("Passes").nextElementSibling?.textContent).toBe(
      "4",
    );
    expect(
      screen
        .getByRole("treeitem", { name: "Bloom Glow" })
        .getAttribute("aria-checked"),
    ).toBe("true");

    const result = await agent.act({
      steps: [
        {
          ref: "Pass hierarchy",
          action: "setChecked",
          args: [["pass-bloom"]],
        },
      ],
    });
    expect(result.ok, result.error?.message).toBe(true);
    expect(screen.getByText("Passes").nextElementSibling?.textContent).toBe(
      "1",
    );
  });

  test("refuses a pass name with a flag and tells the agent to send a list", async () => {
    render(<ShaderStudio />);
    const shaderAgent = (window as unknown as { shaderAgent: typeof agent })
      .shaderAgent;
    const passCount = () =>
      screen.getByText("Passes").nextElementSibling?.textContent;

    for (const args of [
      ["Bloom Glow", false],
      ["pass-bloom", true],
      [["pass-bloom"], true],
    ]) {
      const result = await shaderAgent.act({
        steps: [{ ref: "Pass hierarchy", action: "setChecked", args }],
      });
      expect(result.ok, JSON.stringify(args)).toBe(false);
      expect(result.error?.message).toMatch(
        /^setChecked on Pass hierarchy takes one argument, the list of passes that should be on, such as setChecked\(\["Bloom Glow", "CRT Scanlines"\]\), not 2 arguments\. Passes: Color Grade Uniforms, Bloom Glow, CRT Scanlines, Optical Vignette, Chromatic Shift\.$/,
      );
      expect(passCount()).toBe("4");
    }

    const result = await shaderAgent.act({
      steps: [
        {
          ref: "Pass hierarchy",
          action: "setChecked",
          args: [["Bloom Glow", "Optical Vignette"]],
        },
      ],
    });
    expect(result.ok, result.error?.message).toBe(true);
    expect(passCount()).toBe("2");
  });

  test("marks a partly checked branch's checkbox as indeterminate", () => {
    render(<ShaderStudio />);

    const branch = screen.getByRole("treeitem", { name: /^Post Processing/ });
    expect(branch.getAttribute("aria-checked")).toBe("mixed");
    const checkbox = branch.querySelector('[data-slot="tree-checkbox"]');
    expect(checkbox?.hasAttribute("data-indeterminate")).toBe(true);
    expect(checkbox?.className).toContain("data-indeterminate:before:");
  });

  test("opens multi-page Command palette and inserts an effect", async () => {
    const user = userEvent.setup();
    render(<ShaderStudio />);

    await user.click(screen.getByRole("button", { name: /Effect palette/ }));
    await user.click(screen.getByText("Insert filter effect…"));
    await user.click(screen.getByText("/invert"));

    expect(screen.getByText("Inserted /invert")).toBeDefined();
    expect(said).toEqual([
      "Filter effects, 6 commands. Backspace goes back.",
      "Inserted /invert",
    ]);
    const editor =
      screen.getByLabelText<HTMLTextAreaElement>("Shader code editor");
    expect(editor.value).toContain("/invert");
  });

  test("announces each palette page it opens and leaves", async () => {
    const user = userEvent.setup();
    render(<ShaderStudio />);

    await user.click(screen.getByRole("button", { name: /Effect palette/ }));
    await user.keyboard("{Enter}");
    expect(said).toEqual(["Shader presets, 3 commands. Backspace goes back."]);
    expect(screen.getByRole("option", { name: "Cyber Circuit" })).toBeDefined();

    await user.keyboard("{Backspace}");
    expect(said.at(-1)).toBe("All commands, 3 pages");
    expect(
      screen.getByRole("option", { name: /Load shader preset/ }),
    ).toBeDefined();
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
