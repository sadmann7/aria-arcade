// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createAgent } from "@ui-sdk/react/agent";
import { afterEach, beforeAll, describe, expect, test } from "vitest";

import { TraceWorkbench } from "./trace-workbench";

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

describe("TraceWorkbench", () => {
  test("names every control and lets an agent inspect traces and filter logs", async () => {
    render(<TraceWorkbench />);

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
      "Dataset mode",
      "Trace query",
      "Time window",
      "Span waterfall",
      "Payload inspector",
      "Stream logs",
      "Errors only",
      "Emit error burst",
      "Chip status:5xx",
    ]) {
      expect(labels, `${expectedLabel} is missing from snapshot`).toContain(
        expectedLabel,
      );
    }

    const result = await agent.act({
      steps: [
        { ref: "Dataset mode", action: "setValue", args: ["har"] },
        { ref: "Span waterfall", action: "setValue", args: ["har-recs"] },
        { ref: "Errors only", action: "setChecked", args: [true] },
        { ref: "Emit error burst", action: "press" },
      ],
    });
    expect(result.ok, result.error?.message).toBe(true);
    expect(
      screen.getByRole("heading", { name: "GET /api/recommendations" }),
    ).toBeDefined();
    expect(screen.getByText("3 lines")).toBeDefined();
  });

  test("filters waterfall spans using quick token chips and clears query", async () => {
    const user = userEvent.setup();
    render(<TraceWorkbench />);

    expect(screen.getByText("auth.verifySession")).toBeDefined();
    await user.click(screen.getByRole("button", { name: "Chip status:5xx" }));

    expect(screen.queryByText("auth.verifySession")).toBeNull();
    expect(screen.getByText("stripe.charges.create (attempt 1)")).toBeDefined();

    await user.click(screen.getByRole("button", { name: "Clear query" }));
    expect(screen.getByText("auth.verifySession")).toBeDefined();
  });

  test("updates payload detail readout when selecting a tree node", async () => {
    const user = userEvent.setup();
    render(<TraceWorkbench />);

    await user.click(screen.getByText("payment.provider: stripe"));
    expect(screen.getByText("payment.provider = stripe")).toBeDefined();
  });

  test("resets the payload selection when another span is selected", async () => {
    const user = userEvent.setup();
    render(<TraceWorkbench />);

    await user.click(screen.getByText("payment.provider: stripe"));
    const result = await agent.act({
      steps: [
        { ref: "Span waterfall", action: "setValue", args: ["db-redis-cart"] },
      ],
    });
    expect(result.ok, result.error?.message).toBe(true);
    expect(screen.queryByText("attr:payment.provider")).toBeNull();
  });

  test("refuses an agent that asks for a span the waterfall doesn't show", async () => {
    render(<TraceWorkbench />);
    const traceAgent = (window as unknown as { traceAgent: typeof agent })
      .traceAgent;

    for (const value of ["zzz-unknown", "har-recs"]) {
      const result = await traceAgent.act({
        steps: [{ ref: "Span waterfall", action: "setValue", args: [value] }],
      });
      expect(result.ok).toBe(false);
    }
    expect(
      screen.getByRole("heading", { name: "payments.captureIntent" }),
    ).toBeDefined();

    const known = await traceAgent.act({
      steps: [
        { ref: "Span waterfall", action: "setValue", args: ["auth-verify"] },
      ],
    });
    expect(known.ok, known.error?.message).toBe(true);
    expect(
      screen.getByRole("heading", { name: "auth.verifySession" }),
    ).toBeDefined();
  });

  test("keeps the selected span when a change names an unknown one", async () => {
    render(<TraceWorkbench />);
    const result = await agent.act({
      steps: [
        { ref: "Span waterfall", action: "setValue", args: ["zzz-unknown"] },
      ],
    });
    expect(result.steps[0]?.result).toBe(false);
    expect(
      screen.getByRole("heading", { name: "payments.captureIntent" }),
    ).toBeDefined();
  });
});
