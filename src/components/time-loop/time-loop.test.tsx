// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, test, vi } from "vitest";

import { getTimeLoopAgent } from "@/lib/time-loop/agent";
import { LOOP_DURATION_MS } from "@/lib/time-loop/levels";

import { TimeLoop } from "./time-loop";

declare global {
  var __UI_SDK_STRICT__: boolean | undefined;
}

const said: string[] = [];

vi.mock("@ui-sdk/core", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@ui-sdk/core")>()),
  announce: (text: string) => said.push(text),
}));

const agent = getTimeLoopAgent();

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

let flushFrames = () => {};

afterEach(() => {
  cleanup();
  flushFrames();
  flushFrames = () => {};
  vi.restoreAllMocks();
  said.length = 0;
});

function driveFrames() {
  const callbacks = new Map<number, FrameRequestCallback>();
  let nextHandle = 0;
  vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
    nextHandle += 1;
    callbacks.set(nextHandle, callback);
    return nextHandle;
  });
  vi.spyOn(window, "cancelAnimationFrame").mockImplementation((handle) => {
    callbacks.delete(handle);
  });
  flushFrames = () => {
    for (let depth = 0; depth < 10 && callbacks.size > 0; depth++) {
      const due = [...callbacks.values()];
      callbacks.clear();
      for (const callback of due) callback(performance.now());
    }
  };
  return {
    pending: () => callbacks.size,
    async advance(ms: number) {
      await act(async () => {
        let now = performance.now();
        for (let elapsed = 0; elapsed < ms; elapsed += 40) {
          now += 40;
          const due = [...callbacks.values()];
          callbacks.clear();
          for (const callback of due) callback(now);
          await new Promise((resolve) => setTimeout(resolve, 0));
        }
      });
    },
  };
}

describe("TimeLoop", () => {
  test("names every UI SDK control cleanly in the agent snapshot", () => {
    render(<TimeLoop />);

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
      "Puzzle chamber",
      "Plate A",
      "Plate B",
      "Vault Exit",
      "Run loop",
      "Rewind & spawn ghost",
      "Undo",
      "Redo",
      "Sound",
      "Reset room",
      "Loop tracks",
      "Shift earlier",
      "Shift later",
      "Shorten span",
      "Extend span",
      "Remove span",
      "Expand tracks",
      "Collapse tracks",
    ]) {
      expect(labels, `${expectedLabel} is missing from snapshot`).toContain(
        expectedLabel,
      );
    }

    expect(screen.getByText("window.timeLoopAgent ready")).toBeDefined();
  });

  test("records Loop 1, spawns Ghost 1 replaying via agent.act(), triggers paradox guard, and unlocks Vault Exit", async () => {
    const user = userEvent.setup();
    render(<TimeLoop />);

    const plateA = screen.getByRole("button", { name: "Plate A" });
    const plateB = screen.getByRole("button", { name: "Plate B" });
    const vaultExit = screen.getByRole("button", { name: "Vault Exit" });

    expect(vaultExit.getAttribute("aria-disabled")).toBe("true");
    const plateADescId = plateA.getAttribute("aria-describedby") ?? "";
    expect(document.getElementById(plateADescId)?.textContent).toContain(
      "Unoccupied",
    );

    await user.click(plateA);
    expect(plateA.getAttribute("aria-pressed")).toBe("true");
    expect(document.getElementById(plateADescId)?.textContent).toContain(
      "Held by Present",
    );

    await user.click(plateB);
    expect(plateB.getAttribute("aria-pressed")).toBe("true");
    expect(plateA.getAttribute("aria-pressed")).toBe("false");
    expect(vaultExit.getAttribute("aria-disabled")).toBe("true");

    await user.click(plateA);
    expect(plateA.getAttribute("aria-pressed")).toBe("true");

    await user.click(
      screen.getByRole("button", { name: "Rewind & spawn ghost" }),
    );

    expect(screen.getByText("#2")).toBeDefined();
    const waterfall = screen.getByRole("treegrid", { name: "Loop tracks" });
    expect(within(waterfall).getByText("Ghost 1 · agent")).toBeDefined();

    await waitFor(
      () => {
        expect(plateA.getAttribute("aria-pressed")).toBe("true");
        expect(plateA.textContent).toContain("Ghost 1 · agent");
        expect(document.getElementById(plateADescId)?.textContent).toContain(
          "Held by Ghost 1 via agent",
        );
      },
      { timeout: 3000 },
    );

    const telemetryList = screen.getByRole("list", {
      name: "Control source telemetry",
    });
    expect(telemetryList.textContent).toContain('source: "agent"');

    await user.click(plateA);
    expect(
      screen.getByText(/Temporal paradox: Ghost 1 occupies Plate A/),
    ).toBeDefined();
    expect(plateA.getAttribute("aria-pressed")).toBe("true");

    await user.click(plateB);
    expect(plateB.getAttribute("aria-pressed")).toBe("true");
    expect(plateA.getAttribute("aria-pressed")).toBe("true");
    expect(vaultExit.getAttribute("aria-disabled")).toBeNull();

    await user.click(vaultExit);
    expect(
      screen.getByText(/Vault Airlock Breached — Chamber 01 Cleared/),
    ).toBeDefined();
    expect(screen.getByText("1/4")).toBeDefined();
    await waitFor(() => {
      expect(document.activeElement).toBe(
        screen.getByRole("button", { name: "Next chamber" }),
      );
    });

    const runLoop = screen.getByRole("button", { name: "Run loop" });
    expect(runLoop.getAttribute("aria-disabled")).toBe("true");
    expect(runLoop.getAttribute("aria-pressed")).toBe("false");
    said.length = 0;
    fireEvent.keyDown(window, { key: " " });
    expect(said).not.toContain("Loop playing.");
    expect(runLoop.getAttribute("aria-pressed")).toBe("false");
  });

  test("edits a Ghost span on the Waterfall via createSpans and undoes/redoes with createUndoStack", async () => {
    const user = userEvent.setup();
    render(<TimeLoop />);

    await user.click(screen.getByRole("button", { name: "Plate A" }));
    await user.click(
      screen.getByRole("button", { name: "Rewind & spawn ghost" }),
    );

    const undoButton = screen.getByRole<HTMLButtonElement>("button", {
      name: "Undo",
    });
    const redoButton = screen.getByRole<HTMLButtonElement>("button", {
      name: "Redo",
    });
    expect(undoButton.getAttribute("aria-disabled")).toBeNull();
    expect(redoButton.getAttribute("aria-disabled")).toBe("true");

    const waterfall = screen.getByRole("treegrid", { name: "Loop tracks" });
    const editableBar = within(waterfall).getByLabelText(/Edit Plate A span/i);
    expect(editableBar.getAttribute("role")).toBe("group");
    expect(editableBar.getAttribute("aria-roledescription")).toBe(
      "editable timeline span",
    );

    const initialWindow = editableBar.textContent;
    expect(initialWindow).toBeTruthy();

    said.length = 0;
    await user.click(screen.getByRole("button", { name: "Shift earlier" }));
    expect(
      within(waterfall).getByLabelText(/Edit Plate A span/i).textContent,
    ).toBe(initialWindow);
    expect(said).toEqual([]);

    editableBar.focus();
    fireEvent.keyDown(editableBar, { key: "ArrowRight" });

    await waitFor(() => {
      expect(
        within(waterfall).getByLabelText(/Edit Plate A span/i).textContent,
      ).not.toBe(initialWindow);
    });

    const shiftedWindow =
      within(waterfall).getByLabelText(/Edit Plate A span/i).textContent;

    await user.click(screen.getByRole("button", { name: "Extend span" }));
    await waitFor(() => {
      expect(
        within(waterfall).getByLabelText(/Edit Plate A span/i).textContent,
      ).not.toBe(shiftedWindow);
    });

    await user.click(undoButton);
    expect(
      within(waterfall).getByLabelText(/Edit Plate A span/i).textContent,
    ).toBe(shiftedWindow);
    expect(redoButton.getAttribute("aria-disabled")).toBeNull();

    await user.click(undoButton);
    expect(
      within(waterfall).getByLabelText(/Edit Plate A span/i).textContent,
    ).toBe(initialWindow);

    await user.click(redoButton);
    expect(
      within(waterfall).getByLabelText(/Edit Plate A span/i).textContent,
    ).toBe(shiftedWindow);
  });

  test("guards global shortcuts in Select and treegrid, supports rapid ] nudges, and preserves focus on deletion", async () => {
    const user = userEvent.setup();
    render(<TimeLoop />);

    const selectTrigger = screen.getByRole("combobox", {
      name: "Puzzle chamber",
    });
    selectTrigger.focus();
    fireEvent.keyDown(selectTrigger, { key: "r" });
    expect(screen.getByText("#1")).toBeDefined();

    await user.click(selectTrigger);
    fireEvent.keyDown(document.activeElement ?? selectTrigger, { key: "r" });
    expect(screen.getByText("#1")).toBeDefined();
    await user.keyboard("{Escape}");

    const batch = await agent.act({
      steps: [
        { ref: "Plate A", action: "setPressed", args: [true] },
        { ref: "Rewind & spawn ghost", action: "press" },
      ],
    });
    expect(batch.ok, batch.error?.message).toBe(true);
    expect(screen.getByText("#2")).toBeDefined();

    const waterfall = screen.getByRole("treegrid", { name: "Loop tracks" });
    const editableBar = within(waterfall).getByLabelText(/Edit Plate A span/i);
    editableBar.focus();
    fireEvent.keyDown(editableBar, { key: "r" });
    expect(screen.getByText("#2")).toBeDefined();

    const beforeRapid = editableBar.textContent;
    fireEvent.keyDown(window, { key: "]" });
    fireEvent.keyDown(window, { key: "]" });
    await waitFor(() => {
      const afterRapid =
        within(waterfall).getByLabelText(/Edit Plate A span/i).textContent;
      const start = (text: string | null) =>
        Number(text?.match(/(\d+\.\d)s–/)?.[1]);
      expect(start(afterRapid) - start(beforeRapid)).toBeCloseTo(0.4);
    });

    editableBar.focus();
    const beforeArrowUpUndo = said.length;
    fireEvent.keyDown(editableBar, { key: "ArrowUp" });
    expect(said.length).toBe(beforeArrowUpUndo);

    editableBar.focus();
    fireEvent.keyDown(editableBar, { key: "Delete" });
    await waitFor(() => {
      expect(
        within(waterfall).queryByLabelText(/Edit Plate A span/i),
      ).toBeNull();
      expect(document.activeElement).not.toBe(document.body);
    });

    await user.click(screen.getByRole("button", { name: "Undo" }));
    await waitFor(() => {
      expect(
        within(waterfall).getByLabelText(/Edit Plate A span/i),
      ).toBeDefined();
    });

    const clearGhost1 = screen.getByRole("button", { name: "Clear Ghost 1" });
    clearGhost1.focus();
    await user.click(clearGhost1);
    await waitFor(() => {
      expect(
        screen.queryByRole("button", { name: "Clear Ghost 1" }),
      ).toBeNull();
      expect(document.activeElement).not.toBe(document.body);
    });
  });

  test("triggers paradox guard when Redo restores a Ghost onto a Present-held plate and logs Ghost 2 releases as Ghost 2", async () => {
    const user = userEvent.setup();
    render(<TimeLoop />);

    await user.click(screen.getByRole("button", { name: "Plate A" }));
    await user.click(
      screen.getByRole("button", { name: "Rewind & spawn ghost" }),
    );
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Plate A" }).textContent,
      ).toContain("Ghost 1 · agent");
    });

    await user.click(screen.getByRole("button", { name: "Plate B" }));
    await user.click(
      screen.getByRole("button", { name: "Rewind & spawn ghost" }),
    );
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Plate B" }).textContent,
      ).toContain("Ghost 2 · agent");
    });

    await user.click(screen.getByRole("button", { name: "Clear Ghost 2" }));
    const telemetryList = screen.getByRole("list", {
      name: "Control source telemetry",
    });
    await waitFor(() => {
      expect(telemetryList.textContent).toContain("Ghost 2 Plate B OFF");
    });

    await user.click(screen.getByRole("button", { name: "Plate B" }));
    await user.click(screen.getByRole("button", { name: "Undo" }));
    await waitFor(() => {
      expect(
        screen.getByText(
          /Temporal paradox: Ghost 2 collided with Present Self on Plate B/,
        ),
      ).toBeDefined();
    });
  });

  test("refuses an agent that selects a span the loop tracks don't have", async () => {
    render(<TimeLoop />);
    const selected = () =>
      agent.snapshot().find((entry) => entry.label === "Loop tracks")?.value;
    const before = selected();

    const result = await agent.act({
      steps: [
        { ref: "Loop tracks", action: "setValue", args: ["zzz-unknown"] },
      ],
    });
    expect(result.ok).toBe(false);
    expect(result.error?.message).toMatch(
      /^No item "zzz-unknown" in Loop tracks \(c\d+\)\. Its items: /,
    );
    expect(selected()).toBe(before);
  });

  test("gates Reset room with data-agent-confirm once ghosts or progress exist", async () => {
    const user = userEvent.setup();
    render(<TimeLoop />);

    const initialReset = agent
      .snapshot()
      .find((entry) => !entry.offPage && entry.label === "Reset room");
    expect(initialReset?.confirm).toBeUndefined();

    await user.click(screen.getByRole("button", { name: "Plate A" }));
    await user.click(
      screen.getByRole("button", { name: "Rewind & spawn ghost" }),
    );

    const markedReset = agent
      .snapshot()
      .find((entry) => !entry.offPage && entry.label === "Reset room");
    expect(markedReset?.confirm).toBe(
      "Clears all recorded ghosts, timeline edits, and room progress.",
    );

    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(false);
    const refused = await agent.act({
      steps: [{ ref: "Reset room", action: "press" }],
    });
    expect(refused.ok).toBe(false);
    expect(confirmSpy).toHaveBeenCalledWith(
      "Clears all recorded ghosts, timeline edits, and room progress.",
    );
    const waterfall = screen.getByRole("treegrid", { name: "Loop tracks" });
    expect(within(waterfall).getByText("Ghost 1 · agent")).toBeDefined();

    confirmSpy.mockReturnValue(true);
    const accepted = await agent.act({
      steps: [{ ref: "Reset room", action: "press" }],
    });
    expect(accepted.ok, accepted.error?.message).toBe(true);
    expect(within(waterfall).queryByText("Ghost 1 · agent")).toBeNull();
    expect(screen.getByText("#1")).toBeDefined();
  });

  test("switches across all 4 chambers via Puzzle chamber select and supports WebMCP badge", async () => {
    Object.assign(document, {
      modelContext: {
        registerTool: () => Promise.resolve(),
      },
    });
    try {
      render(<TimeLoop />);
      expect(
        screen.getByText("WebMCP & window.timeLoopAgent ready"),
      ).toBeDefined();

      const level2 = await agent.act({
        steps: [
          {
            ref: "Puzzle chamber",
            action: "setValue",
            args: ["airlock-relay"],
          },
        ],
      });
      expect(level2.ok, level2.error?.message).toBe(true);
      const breaker = screen.getByRole("switch", { name: "Breaker Alpha" });
      expect(breaker).toBeDefined();
      const breakerDescId = breaker.getAttribute("aria-describedby") ?? "";
      expect(document.getElementById(breakerDescId)?.textContent).toContain(
        "Unoccupied",
      );

      fireEvent.click(breaker);
      expect(document.getElementById(breakerDescId)?.textContent).toContain(
        "Held by Present",
      );

      fireEvent.click(
        screen.getByRole("button", { name: "Rewind & spawn ghost" }),
      );
      await waitFor(() => {
        expect(document.getElementById(breakerDescId)?.textContent).toContain(
          "Held by Ghost 1 via agent",
        );
      });

      const level3 = await agent.act({
        steps: [
          {
            ref: "Puzzle chamber",
            action: "setValue",
            args: ["chrono-triad"],
          },
        ],
      });
      expect(level3.ok, level3.error?.message).toBe(true);
      expect(screen.getByRole("button", { name: "Plate C" })).toBeDefined();

      const level4 = await agent.act({
        steps: [
          {
            ref: "Puzzle chamber",
            action: "setValue",
            args: ["paradox-vault"],
          },
        ],
      });
      expect(level4.ok, level4.error?.message).toBe(true);
      expect(
        screen.getByRole("switch", { name: "Safety Breaker" }),
      ).toBeDefined();
      expect(
        screen.getByText(/Security window \(2\.4s–5\.6s\)/i),
      ).toBeDefined();
    } finally {
      Reflect.deleteProperty(document, "modelContext");
    }
  });

  test("aborts an in-flight ghost replay on Undo and resyncs appliedGhostsRef cleanly on Redo", async () => {
    const user = userEvent.setup();
    const originalAct = agent.act.bind(agent);

    const capturedSignals: (AbortSignal | undefined)[] = [];
    let releaseFirstAct = () => {};
    let interceptNext = false;

    const actSpy = vi
      .spyOn(agent, "act")
      .mockImplementation(async (input, options) => {
        capturedSignals.push(options?.signal);
        if (interceptNext) {
          interceptNext = false;
          await new Promise<void>((resolve) => {
            releaseFirstAct = resolve;
          });
          return originalAct(input, options);
        }
        return originalAct(input, options);
      });

    render(<TimeLoop />);

    await user.click(screen.getByRole("button", { name: "Plate A" }));
    interceptNext = true;
    await user.click(
      screen.getByRole("button", { name: "Rewind & spawn ghost" }),
    );

    await waitFor(() => {
      expect(capturedSignals.length).toBeGreaterThanOrEqual(1);
    });
    const firstSignal = capturedSignals[0];
    expect(firstSignal).toBeInstanceOf(AbortSignal);
    expect(firstSignal?.aborted).toBe(false);

    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(firstSignal?.aborted).toBe(true);

    releaseFirstAct();
    await new Promise((resolve) => setTimeout(resolve, 20));

    const plateA = screen.getByRole("button", { name: "Plate A" });
    expect(plateA.getAttribute("aria-pressed")).toBe("false");
    const telemetryList = screen.getByRole("list", {
      name: "Control source telemetry",
    });
    expect(telemetryList.textContent).not.toContain("External Agent");

    const callsBeforeRedo = actSpy.mock.calls.length;
    await user.click(screen.getByRole("button", { name: "Redo" }));
    await waitFor(() => {
      expect(actSpy.mock.calls.length).toBeGreaterThan(callsBeforeRedo);
      expect(plateA.getAttribute("aria-pressed")).toBe("true");
      expect(plateA.textContent).toContain("Ghost 1 · agent");
    });
  });

  test("recovers focus when deleting Ghost 1 while Ghost 2 is collapsed and on Ctrl+Z over unmounting Ghost controls", async () => {
    const user = userEvent.setup();
    render(<TimeLoop />);

    await user.click(screen.getByRole("button", { name: "Plate A" }));
    await user.click(
      screen.getByRole("button", { name: "Rewind & spawn ghost" }),
    );
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Plate A" }).textContent,
      ).toContain("Ghost 1 · agent");
    });

    await user.click(screen.getByRole("button", { name: "Plate B" }));
    await user.click(
      screen.getByRole("button", { name: "Rewind & spawn ghost" }),
    );
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Plate B" }).textContent,
      ).toContain("Ghost 2 · agent");
    });

    const waterfall = screen.getByRole("treegrid", { name: "Loop tracks" });
    const ghost2Row = waterfall.querySelector<HTMLElement>(
      '[data-slot="waterfall-row"][data-row-value="ghost-2"]',
    );
    expect(ghost2Row).not.toBeNull();
    if (!ghost2Row) return;
    ghost2Row.focus();
    fireEvent.keyDown(ghost2Row, { key: "ArrowLeft" });

    await waitFor(() => {
      expect(
        within(waterfall).queryByLabelText(/Edit Plate B span/i),
      ).toBeNull();
    });

    const ghost1Bar = within(waterfall).getByLabelText(/Edit Plate A span/i);
    ghost1Bar.focus();
    fireEvent.keyDown(ghost1Bar, { key: "Delete" });

    await waitFor(() => {
      expect(
        within(waterfall).queryByLabelText(/Edit Plate A span/i),
      ).toBeNull();
      const ghost2Bar = within(waterfall).getByLabelText(/Edit Plate B span/i);
      expect(document.activeElement).toBe(ghost2Bar);
    });

    const ghost2Bar = within(waterfall).getByLabelText(/Edit Plate B span/i);
    ghost2Bar.focus();
    fireEvent.keyDown(window, { key: "z", ctrlKey: true });
    await waitFor(() => {
      expect(
        within(waterfall).getByLabelText(/Edit Plate A span/i),
      ).toBeDefined();
    });

    const clearGhost2 = screen.getByRole("button", { name: "Clear Ghost 2" });
    clearGhost2.focus();
    fireEvent.keyDown(window, { key: "z", ctrlKey: true });
    await waitFor(() => {
      expect(
        screen.queryByRole("button", { name: "Clear Ghost 2" }),
      ).toBeNull();
      expect(document.activeElement).toBe(
        screen.getByRole("button", { name: "Rewind & spawn ghost" }),
      );
    });

    const remainingGhost1Bar =
      within(waterfall).getByLabelText(/Edit Plate A span/i);
    remainingGhost1Bar.focus();
    fireEvent.keyDown(window, { key: "z", ctrlKey: true });
    await waitFor(() => {
      expect(
        within(waterfall).queryByLabelText(/Edit Plate A span/i),
      ).toBeNull();
      expect(document.activeElement).not.toBe(document.body);
      expect(waterfall.contains(document.activeElement)).toBe(true);
    });
  });
  test("announces when a Ghost steps on and off a plate as the loop plays", async () => {
    const frames = driveFrames();
    const user = userEvent.setup();
    render(<TimeLoop />);

    await frames.advance(400);
    await user.click(screen.getByRole("button", { name: "Plate A" }));
    await frames.advance(2000);
    await user.click(
      screen.getByRole("button", { name: "Rewind & spawn ghost" }),
    );
    said.length = 0;

    await frames.advance(1000);
    await waitFor(() => {
      expect(said).toContain("Ghost 1 on Plate A.");
    });
    await frames.advance(3000);
    await waitFor(() => {
      expect(said).toContain("Ghost 1 left Plate A.");
    });
    expect(said.filter((text) => text === "Ghost 1 on Plate A.")).toHaveLength(
      1,
    );
  });

  test("keeps the confirmation of a timeline edit instead of announcing the Ghost it moves", async () => {
    const frames = driveFrames();
    const user = userEvent.setup();
    render(<TimeLoop />);

    await frames.advance(400);
    await user.click(screen.getByRole("button", { name: "Plate A" }));
    await frames.advance(1000);
    await user.click(
      screen.getByRole("button", { name: "Rewind & spawn ghost" }),
    );
    await frames.advance(600);
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Plate A" }).textContent,
      ).toContain("Ghost 1 · agent");
    });

    said.length = 0;
    await user.click(screen.getByRole("button", { name: "Clear Ghost 1" }));
    await frames.advance(200);
    await waitFor(() => {
      expect(
        screen
          .getByRole("button", { name: "Plate A" })
          .getAttribute("aria-pressed"),
      ).toBe("false");
    });
    expect(said).toEqual(["Cleared Ghost 1 from the timeline."]);
  });

  test("keeps Loop tracks a single Tab stop and enters a span bar with Enter", async () => {
    const user = userEvent.setup();
    render(<TimeLoop />);

    await user.click(screen.getByRole("button", { name: "Plate A" }));
    await user.click(
      screen.getByRole("button", { name: "Rewind & spawn ghost" }),
    );

    const treegrid = screen.getByRole("treegrid", { name: "Loop tracks" });
    const bar = within(treegrid).getByLabelText(/Edit Plate A span/i);
    expect(bar.tabIndex).toBe(-1);
    const tabStops = [
      ...treegrid.querySelectorAll<HTMLElement>("[tabindex]"),
    ].filter((element) => element.tabIndex >= 0);
    expect(tabStops).toHaveLength(1);

    const spanId = bar.getAttribute("data-span-id") ?? "";
    const row = treegrid.querySelector<HTMLElement>(
      `[data-slot="waterfall-row"][data-row-value="${spanId}"]`,
    );
    expect(row).not.toBeNull();
    if (!row) return;
    row.focus();
    fireEvent.keyDown(row, { key: "Enter" });
    expect(document.activeElement).toBe(bar);

    fireEvent.keyDown(bar, { key: "Escape" });
    expect(document.activeElement).toBe(
      bar.closest('[data-slot="waterfall-bar"]'),
    );
  });

  test("replays ghosts through the bridge that asks before pressing Reset room", async () => {
    const user = userEvent.setup();
    const actSpy = vi.spyOn(agent, "act");
    render(<TimeLoop />);

    await user.click(screen.getByRole("button", { name: "Plate A" }));
    await user.click(
      screen.getByRole("button", { name: "Rewind & spawn ghost" }),
    );
    await waitFor(() => {
      expect(actSpy).toHaveBeenCalledWith(
        {
          steps: [{ ref: "Plate A", action: "setPressed", args: [true] }],
        },
        expect.anything(),
      );
    });

    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(false);
    const result = await agent.act({
      steps: [{ ref: "Reset room", action: "press" }],
    });
    expect(result.ok).toBe(false);
    expect(confirmSpy).toHaveBeenCalledOnce();
    expect(screen.getByText("#2")).toBeDefined();
  });

  test("closes the held Present span at 8s and reopens it at 0s on wrap", async () => {
    const frames = driveFrames();
    const user = userEvent.setup();
    render(<TimeLoop />);

    await user.click(screen.getByRole("button", { name: "Plate A" }));
    await frames.advance(LOOP_DURATION_MS + 400);

    const treegrid = screen.getByRole("treegrid", { name: "Loop tracks" });
    expect(within(treegrid).getByText("0.0s–8.0s")).toBeDefined();
    expect(within(treegrid).getByText("0.0s–live")).toBeDefined();
    expect(within(treegrid).getByText("Plate A (live)")).toBeDefined();
    expect(screen.getByText("#1")).toBeDefined();
  });

  test("clears the Paradox Vault after trimming the Safety Breaker span into the window", async () => {
    const frames = driveFrames();
    const user = userEvent.setup();
    render(<TimeLoop />);

    await user.click(screen.getByRole("combobox", { name: "Puzzle chamber" }));
    await user.click(screen.getByRole("option", { name: /Paradox Vault/ }));
    await user.click(screen.getByRole("button", { name: "Plate A" }));
    await user.click(screen.getByRole("switch", { name: "Safety Breaker" }));
    await user.click(
      screen.getByRole("button", { name: "Rewind & spawn ghost" }),
    );
    expect(screen.getByText("BARRIER TRIPPED")).toBeDefined();

    const treegrid = screen.getByRole("treegrid", { name: "Loop tracks" });
    const safetyBar = within(treegrid).getByLabelText(
      /Edit Safety Breaker span/i,
    );
    safetyBar.focus();
    for (let step = 0; step < 12; step++) {
      fireEvent.keyDown(window, { key: "]" });
    }
    expect(
      within(treegrid).getByLabelText(/Edit Safety Breaker span/i).textContent,
    ).toContain("2.4s–5.2s");
    expect(screen.queryByText("BARRIER TRIPPED")).toBeNull();

    await frames.advance(2600);
    await waitFor(() => {
      expect(
        screen
          .getByRole("switch", { name: "Safety Breaker" })
          .getAttribute("aria-checked"),
      ).toBe("true");
      expect(
        screen
          .getByRole("button", { name: "Plate A" })
          .getAttribute("aria-pressed"),
      ).toBe("true");
    });

    await user.click(screen.getByRole("button", { name: "Plate B" }));
    const vaultExit = screen.getByRole("button", { name: "Vault Exit" });
    expect(vaultExit.getAttribute("aria-disabled")).toBeNull();
    await user.click(vaultExit);

    expect(
      screen.getByText(/Vault Airlock Breached — Chamber 04 Cleared/),
    ).toBeDefined();
    await waitFor(() => {
      expect(document.activeElement).toBe(
        screen.getByRole("button", { name: "Replay chamber" }),
      );
    });
  });

  test("stops the loop clock and ghost replays once unmounted", async () => {
    const frames = driveFrames();
    const user = userEvent.setup();
    const actSpy = vi.spyOn(agent, "act");
    const { unmount } = render(<TimeLoop />);

    await user.click(screen.getByRole("button", { name: "Plate A" }));
    await user.click(
      screen.getByRole("button", { name: "Rewind & spawn ghost" }),
    );
    const clockFrames = frames.pending();
    expect(clockFrames).toBeGreaterThan(0);

    unmount();
    expect(window.cancelAnimationFrame).toHaveBeenCalled();
    expect(frames.pending()).toBeLessThan(clockFrames);
    expect(Reflect.has(window, "timeLoopAgent")).toBe(false);

    const callsAtUnmount = actSpy.mock.calls.length;
    await frames.advance(1000);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(actSpy.mock.calls.length).toBe(callsAtUnmount);
  });
});
