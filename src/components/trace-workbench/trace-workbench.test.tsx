// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createAgent } from "@ui-sdk/react/agent";
import { afterEach, beforeAll, describe, expect, test, vi } from "vitest";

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
  Range.prototype.getBoundingClientRect = () => new DOMRect();
  Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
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
});

function getTraceAgent() {
  return (window as unknown as { traceAgent: typeof agent }).traceAgent;
}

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
      "Add status:5xx filter",
    ]) {
      expect(labels, `${expectedLabel} is missing from snapshot`).toContain(
        expectedLabel,
      );
    }

    vi.spyOn(window, "confirm").mockReturnValue(true);
    const result = await getTraceAgent().act({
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
    await user.click(
      screen.getByRole("button", { name: "Add status:5xx filter" }),
    );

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

  test("drops service chips the HAR capture doesn't have", async () => {
    const user = userEvent.setup();
    render(<TraceWorkbench />);
    await user.click(screen.getByRole("textbox", { name: "Trace query" }));
    await user.keyboard("@pay");
    await user.click(
      await screen.findByRole("option", { name: "service:payments" }),
    );
    await user.click(
      screen.getByRole("button", { name: "Add status:5xx filter" }),
    );
    const query = screen.getByRole("textbox", { name: "Trace query" });
    expect(query.textContent).toContain("service:payments");

    await user.click(screen.getByRole("radio", { name: "HAR capture" }));
    expect(query.textContent).not.toContain("service:payments");
    expect(query.textContent).toContain("status:5xx");
    expect(
      screen.getByRole("heading", { name: "GET /api/recommendations" }),
    ).toBeDefined();
  });

  test("shows no payload when the query matches no span", async () => {
    const user = userEvent.setup();
    render(<TraceWorkbench />);
    await user.click(screen.getByRole("radio", { name: "HAR capture" }));
    await user.click(screen.getByRole("textbox", { name: "Trace query" }));
    await user.keyboard("zzz");

    expect(
      screen.getByText("No spans match the active query chips."),
    ).toBeDefined();
    expect(screen.queryByRole("heading", { name: "GET /studio" })).toBeNull();
    expect(screen.getByText("No span matches the query.")).toBeDefined();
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

  test("refuses an agent that asks for a span the waterfall doesn't show", async () => {
    render(<TraceWorkbench />);
    const traceAgent = getTraceAgent();

    for (const value of ["zzz-unknown", "har-recs"]) {
      const result = await traceAgent.act({
        steps: [{ ref: "Span waterfall", action: "setValue", args: [value] }],
      });
      expect(result.ok).toBe(false);
      expect(result.error?.message).toMatch(
        new RegExp(
          `^No item "${value}" in Span waterfall \\(c\\d+\\)\\. Its items: .*payments\\.captureIntent`,
        ),
      );
      expect(result.error?.message).not.toMatch(/refused/);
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
    expect(result.ok).toBe(false);
    expect(result.error?.message).toMatch(/^No item "zzz-unknown"/);
    expect(
      screen.getByRole("heading", { name: "payments.captureIntent" }),
    ).toBeDefined();
  });

  test("asks a person before an agent clears the query", async () => {
    const user = userEvent.setup();
    render(<TraceWorkbench />);
    await user.click(
      screen.getByRole("button", { name: /^(chip|add) status:5xx/i }),
    );

    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const refused = await getTraceAgent().act({
      steps: [{ ref: "Clear query", action: "press" }],
    });
    expect(confirm).toHaveBeenCalledWith(
      "Removes every chip and word from the trace query.",
    );
    expect(refused.ok).toBe(false);
    expect(screen.queryByText("auth.verifySession")).toBeNull();

    confirm.mockReturnValue(true);
    const allowed = await getTraceAgent().act({
      steps: [{ ref: "Clear query", action: "press" }],
    });
    expect(allowed.ok, allowed.error?.message).toBe(true);
    expect(screen.getByText("auth.verifySession")).toBeDefined();
  });

  test("marks the controls that wipe the person's view", () => {
    render(<TraceWorkbench />);
    const marked = agent
      .snapshot()
      .filter((entry) => entry.confirm)
      .map((entry) => entry.label);
    expect(marked).toEqual(
      expect.arrayContaining([
        "Clear query",
        "Reset window",
        "Emit error burst",
      ]),
    );
  });

  test("names only the agent bridge when the browser has no WebMCP", () => {
    render(<TraceWorkbench />);
    expect(screen.getByText("window.traceAgent ready")).toBeDefined();
  });
});
