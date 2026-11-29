// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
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

  test("announces how many spans the query matches", async () => {
    const user = userEvent.setup();
    render(<TraceWorkbench />);
    const spanStatus = screen.getByText("Showing all 9 spans");

    await user.click(
      screen.getByRole("button", { name: /^(chip|add) status:5xx/i }),
    );
    await waitFor(() =>
      expect(spanStatus.textContent).toBe("3 of 9 spans match"),
    );

    await user.click(
      screen.getByRole("button", { name: /^(chip|add) service:api/i }),
    );
    await user.click(
      screen.getByRole("button", { name: /^(chip|add) >200ms/i }),
    );
    await user.click(screen.getByRole("textbox", { name: "Trace query" }));
    await user.keyboard(" zzz");
    await waitFor(() =>
      expect(spanStatus.textContent).toBe("No spans match the query"),
    );

    await user.click(screen.getByRole("button", { name: "Clear query" }));
    await waitFor(() =>
      expect(spanStatus.textContent).toBe("Showing all 9 spans"),
    );
  });

  test("reads log lines field by field and announces only error bursts", async () => {
    const user = userEvent.setup();
    render(<TraceWorkbench />);
    const log = screen.getByRole("log", { name: "Live log tailer" });
    expect(log.getAttribute("aria-live")).toBe("off");
    expect(log.textContent).toContain(
      "12:04:11.004,info,edge,POST /v2/checkout accepted",
    );

    await user.click(screen.getByRole("button", { name: "Emit error burst" }));
    const logStatus = screen
      .getAllByRole("status")
      .find((status) => status.textContent?.includes(", error, "));
    expect(logStatus?.textContent).toMatch(
      /^12:04:\d\d\.\d{3}, error, \w+, .+\. 12:04:\d\d\.\d{3}, error, /,
    );
  });
});
