// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { settle } from "@ui-sdk/core/testing";
import { afterEach, beforeAll, describe, expect, test, vi } from "vitest";

import { getPopoverHellAgent } from "@/lib/popover-hell/agent";
import {
  DEFAULT_ARENA_SIZE,
  fallbackNodeRect,
  nodePositionInArena,
  startRun,
} from "@/lib/popover-hell/engine";

import { PopoverHell } from "./popover-hell";

declare global {
  var __UI_SDK_STRICT__: boolean | undefined;
}

const said: string[] = [];

vi.mock("@ui-sdk/core", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@ui-sdk/core")>()),
  announce: (text: string) => said.push(text),
}));

const agent = getPopoverHellAgent();

beforeAll(() => {
  globalThis.__UI_SDK_STRICT__ = true;
  const measure = HTMLElement.prototype.getBoundingClientRect;
  HTMLElement.prototype.getBoundingClientRect = function () {
    const nodeId = this.dataset.nodeId;
    if (!nodeId) return measure.call(this);
    const rect = fallbackNodeRect(nodeId, DEFAULT_ARENA_SIZE);
    return { ...rect, x: rect.left, y: rect.top, toJSON: () => ({}) };
  };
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
  localStorage.clear();
});

function waypoint(id: string) {
  const el = document.querySelector<HTMLButtonElement>(
    `[data-node-id="${id}"]`,
  );
  if (!el) throw new Error(`Missing waypoint ${id}`);
  return el;
}

describe("PopoverHell", () => {
  test("renders 30 waypoint nodes with one roving tab stop and moves real focus via spatialMove()", async () => {
    const user = userEvent.setup();
    render(<PopoverHell seed={101} />);

    const nodes =
      document.querySelectorAll<HTMLButtonElement>("[data-node-id]");
    expect(nodes).toHaveLength(30);

    const tabStops = [...nodes].filter((el) => el.tabIndex === 0);
    expect(tabStops).toHaveLength(1);
    expect(tabStops[0]?.dataset.nodeId).toBe("C3");

    await user.click(screen.getByRole("button", { name: "Start run" }));
    expect(document.activeElement).toBe(waypoint("C3"));
    expect(
      document.querySelectorAll('[data-slot="popover-content"][data-open]'),
    ).toHaveLength(6);

    await user.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(waypoint("C4"));
    expect(screen.getByTestId("telemetry-active-node").textContent).toBe(
      "Node C4",
    );

    await user.keyboard("{ArrowDown}");
    const afterDown = (document.activeElement as HTMLElement | null)?.dataset
      .nodeId;
    expect(afterDown).toMatch(/^D/);

    await user.keyboard("a");
    const afterLeft = (document.activeElement as HTMLElement | null)?.dataset
      .nodeId;
    expect(afterLeft).not.toBe(afterDown);
  });

  test("collects an energy core by moving focus onto it and updates score and wave", async () => {
    const user = userEvent.setup();
    const seeded = {
      ...startRun(55, DEFAULT_ARENA_SIZE),
      coreNodeId: "C4",
      cores: 2,
      score: 300,
      empCharge: 68,
    };
    render(<PopoverHell seed={55} initialState={seeded} />);

    act(() => {
      waypoint("C3").focus();
    });
    await user.keyboard("{ArrowRight}");

    expect(document.activeElement).toBe(waypoint("C4"));
    expect(screen.getByTestId("telemetry-score").textContent).toContain("450");
    expect(screen.getByTestId("telemetry-wave").textContent).toContain("W2");
    expect(said).toHaveLength(1);
    expect(said[0]).toContain("Core collected! Score 450.");
    expect(said[0]).toContain("Wave 2 engaged.");
    expect(said[0]).toContain("EMP ready, press Space.");
    expect(said[0]).toMatch(/Next core at Node [A-E][1-6]\./);

    const shieldsMeter = screen.getByRole("meter", { name: "Shields" });
    expect(shieldsMeter.getAttribute("aria-valuenow")).toBe("3");
    expect(shieldsMeter.getAttribute("aria-valuemax")).toBe("3");
  });

  test("fires EMP pulse on Space when fully charged and keeps focus on ship when activated from Fire EMP button", async () => {
    const user = userEvent.setup();
    const shipPos = nodePositionInArena("C3", DEFAULT_ARENA_SIZE);
    const base = startRun(77, DEFAULT_ARENA_SIZE);
    const primed = {
      ...base,
      empCharge: 100,
      bullets: base.bullets.map((bullet, idx) =>
        idx < 2
          ? {
              ...bullet,
              isActive: true,
              x: shipPos.x + 80 + idx * 45,
              y: shipPos.y,
              vx: 0,
              vy: 0,
            }
          : { ...bullet, isActive: false, respawnDelayMs: 5000 },
      ),
    };
    render(<PopoverHell seed={77} initialState={primed} />);

    const empButton = screen.getByRole("button", { name: /Fire EMP/ });
    act(() => {
      empButton.focus();
    });
    await user.keyboard("{Enter}");

    expect(screen.getByTestId("telemetry-score").textContent).toContain("80");
    expect(document.activeElement).toBe(waypoint("C3"));
    expect(document.activeElement).not.toBe(document.body);
    expect(said.some((msg) => msg.includes("EMP blast!"))).toBe(true);
  });

  test("opens modal AlertDialog on game over, traps focus, and Play again resets cleanly", async () => {
    const user = userEvent.setup();
    const overState = {
      ...startRun(88, DEFAULT_ARENA_SIZE),
      status: "over" as const,
      shields: 0,
      score: 625,
      wave: 2,
      cores: 4,
      grazes: 3,
      elapsedMs: 28400,
      bullets: startRun(88, DEFAULT_ARENA_SIZE).bullets.map((bullet) => ({
        ...bullet,
        isActive: false,
      })),
    };
    render(<PopoverHell seed={88} initialState={overState} />);

    await act(async () => {
      await settle();
    });

    const dialog = screen.getByRole("alertdialog", {
      name: "Shields depleted",
    });
    expect(dialog).toBeDefined();
    expect(
      document.querySelectorAll('[data-slot="popover-content"][data-open]'),
    ).toHaveLength(0);

    const playAgain = screen.getByRole("button", { name: "Play again" });
    expect(dialog.contains(document.activeElement)).toBe(true);
    expect(document.activeElement).toBe(playAgain);

    await user.click(playAgain);
    await act(async () => {
      await settle();
    });
    expect(
      screen.queryByRole("alertdialog", { name: "Shields depleted" }),
    ).toBeNull();
    expect(document.activeElement).toBe(waypoint("C3"));
    expect(screen.getByTestId("telemetry-score").textContent).toContain("0");
    expect(
      document.querySelectorAll('[data-slot="popover-content"][data-open]'),
    ).toHaveLength(6);
  });

  test("dying on a non-C3 waypoint and closing AlertDialog lands cleanly on C3 without bouncing back", async () => {
    const user = userEvent.setup();
    const shipPos = nodePositionInArena("E5", DEFAULT_ARENA_SIZE);
    const base = startRun(94, DEFAULT_ARENA_SIZE, "E5");
    const lethalAtE5 = {
      ...base,
      shields: 1,
      invulnMs: 0,
      bullets: base.bullets.map((bullet, idx) =>
        idx === 0
          ? {
              ...bullet,
              isActive: true,
              x: shipPos.x,
              y: shipPos.y,
              vx: 0,
              vy: 0,
            }
          : { ...bullet, isActive: false, respawnDelayMs: 5000 },
      ),
    };
    render(<PopoverHell seed={94} initialState={lethalAtE5} />);
    act(() => {
      waypoint("E5").focus();
    });

    const dialog = await screen.findByRole("alertdialog", {
      name: "Shields depleted",
    });
    await act(async () => {
      await settle();
    });
    expect(dialog.contains(document.activeElement)).toBe(true);

    await user.click(screen.getByRole("button", { name: "Play again" }));
    await act(async () => {
      await settle();
    });
    expect(document.activeElement).toBe(waypoint("C3"));
    expect(screen.getByTestId("telemetry-active-node").textContent).toBe(
      "Node C3",
    );
    expect(screen.getByTestId("telemetry-score").textContent).toContain("0");
  });

  test("dismissing Game Over AlertDialog with Escape resets to ready state at C3", async () => {
    const user = userEvent.setup();
    const shipPos = nodePositionInArena("E5", DEFAULT_ARENA_SIZE);
    const base = startRun(95, DEFAULT_ARENA_SIZE, "E5");
    const lethalAtE5 = {
      ...base,
      shields: 1,
      invulnMs: 0,
      score: 300,
      bullets: base.bullets.map((bullet, idx) =>
        idx === 0
          ? {
              ...bullet,
              isActive: true,
              x: shipPos.x,
              y: shipPos.y,
              vx: 0,
              vy: 0,
            }
          : { ...bullet, isActive: false, respawnDelayMs: 5000 },
      ),
    };
    render(<PopoverHell seed={95} initialState={lethalAtE5} />);
    act(() => {
      waypoint("E5").focus();
    });

    await screen.findByRole("alertdialog", { name: "Shields depleted" });
    await act(async () => {
      await settle();
    });

    await user.keyboard("{Escape}");
    await act(async () => {
      await settle();
    });
    expect(
      screen.queryByRole("alertdialog", { name: "Shields depleted" }),
    ).toBeNull();
    expect(document.activeElement).toBe(waypoint("C3"));
    expect(screen.getByTestId("telemetry-active-node").textContent).toBe(
      "Node C3",
    );
  });

  test("locks arena, disables D-pad, and rejects agent moves while paused including on visibilitychange", async () => {
    const user = userEvent.setup();
    render(<PopoverHell seed={109} />);

    await user.click(screen.getByRole("button", { name: "Start run" }));
    expect(document.activeElement).toBe(waypoint("C3"));

    Object.defineProperty(document, "hidden", {
      configurable: true,
      get: () => true,
    });
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    Object.defineProperty(document, "hidden", {
      configurable: true,
      get: () => false,
    });

    const resumeBtn = screen.getByRole("button", { name: "Resume" });
    expect(document.activeElement).toBe(resumeBtn);
    expect(
      screen
        .getByRole("group", { name: "Constellation arena" })
        .hasAttribute("inert"),
    ).toBe(true);
    expect(waypoint("C3").disabled).toBe(true);
    const moveRightPad = screen.getByRole<HTMLButtonElement>("button", {
      name: "Move right",
    });
    expect(moveRightPad.getAttribute("aria-disabled")).toBe("true");
    await user.click(moveRightPad);
    expect(screen.getByTestId("telemetry-active-node").textContent).toBe(
      "Node C3",
    );

    await user.tab({ shift: true });
    expect(
      screen
        .getByRole("group", { name: "Constellation arena" })
        .contains(document.activeElement),
    ).toBe(false);

    const blockedMove = await agent.act({
      steps: [{ ref: "Constellation arena", action: "jumpTo", args: ["A1"] }],
    });
    expect(blockedMove.ok).toBe(false);
    expect(screen.getByTestId("telemetry-active-node").textContent).toBe(
      "Node C3",
    );

    await user.click(resumeBtn);
    expect(document.activeElement).toBe(waypoint("C3"));
    expect(waypoint("C3").disabled).toBe(false);
  });

  test("converts measured viewport rects to arena-local coordinates without false hits when focus leaves arena", async () => {
    const user = userEvent.setup();
    const shipPos = nodePositionInArena("C3", DEFAULT_ARENA_SIZE);
    const base = startRun(111, DEFAULT_ARENA_SIZE);
    const farBulletState = {
      ...base,
      shields: 3,
      invulnMs: 0,
      bullets: base.bullets.map((bullet, idx) =>
        idx === 0
          ? {
              ...bullet,
              isActive: true,
              x: shipPos.x + 220,
              y: shipPos.y,
              vx: 0,
              vy: 0,
            }
          : { ...bullet, isActive: false, respawnDelayMs: 5000 },
      ),
    };
    const { container } = render(
      <PopoverHell seed={111} initialState={farBulletState} />,
    );
    const arenaDiv = container.querySelector<HTMLElement>(
      '[data-status="playing"]',
    );
    const bulletEl = document.querySelector<HTMLElement>(
      '[data-bullet-slot="0"]',
    );
    if (!arenaDiv || !bulletEl)
      throw new Error("Missing arena or bullet element.");

    const offsetLeft = 260;
    const offsetTop = 180;
    arenaDiv.getBoundingClientRect = () => ({
      left: offsetLeft,
      top: offsetTop,
      right: offsetLeft + DEFAULT_ARENA_SIZE.width,
      bottom: offsetTop + DEFAULT_ARENA_SIZE.height,
      width: DEFAULT_ARENA_SIZE.width,
      height: DEFAULT_ARENA_SIZE.height,
      x: offsetLeft,
      y: offsetTop,
      toJSON: () => ({}),
    });

    // Place measured bullet at raw shipPos viewport coords so mixed spaces would falsely collide.
    bulletEl.getBoundingClientRect = () => ({
      left: shipPos.x - 16,
      top: shipPos.y - 16,
      right: shipPos.x + 16,
      bottom: shipPos.y + 16,
      width: 32,
      height: 32,
      x: shipPos.x - 16,
      y: shipPos.y - 16,
      toJSON: () => ({}),
    });

    await user.click(screen.getByRole("button", { name: "Sound effects" }));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 60));
    });
    expect(
      screen
        .getByRole("meter", { name: "Shields" })
        .getAttribute("aria-valuenow"),
    ).toBe("3");

    bulletEl.getBoundingClientRect = () => ({
      left: offsetLeft + shipPos.x - 16,
      top: offsetTop + shipPos.y - 16,
      right: offsetLeft + shipPos.x + 16,
      bottom: offsetTop + shipPos.y + 16,
      width: 32,
      height: 32,
      x: offsetLeft + shipPos.x - 16,
      y: offsetTop + shipPos.y - 16,
      toJSON: () => ({}),
    });

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 60));
    });
    expect(
      screen
        .getByRole("meter", { name: "Shields" })
        .getAttribute("aria-valuenow"),
    ).toBe("2");
  });

  test("launches from a non-C3 waypoint when moving before starting the run", async () => {
    const user = userEvent.setup();
    render(<PopoverHell seed={114} />);

    await user.click(waypoint("E6"));
    expect(document.activeElement).toBe(waypoint("E6"));

    await user.keyboard("{ArrowLeft}");
    expect(document.activeElement).toBe(waypoint("E5"));
    expect(
      document.querySelectorAll('[data-slot="popover-content"][data-open]'),
    ).toHaveLength(6);
    expect(said.some((msg) => msg.includes("Ship at Node E6."))).toBe(true);
  });

  test("rejects invalid node IDs and invalid directions in agent actions", async () => {
    render(<PopoverHell seed={118} />);

    const badNode = await agent.act({
      steps: [{ ref: "Constellation arena", action: "jumpTo", args: ["Z9"] }],
    });
    expect(badNode.ok).toBe(false);
    expect(badNode.error?.message).toMatch(/Unknown waypoint node/);

    const badDir = await agent.act({
      steps: [
        {
          ref: "Constellation arena",
          action: "moveDirection",
          args: ["diagonal"],
        },
      ],
    });
    expect(badDir.ok).toBe(false);
    expect(badDir.error?.message).toMatch(/Invalid direction/);
  });

  test("tells an agent when a move runs off the edge of the arena", async () => {
    render(<PopoverHell seed={118} />);

    const offEdge = await agent.act({
      steps: [
        { ref: "Constellation arena", action: "jumpTo", args: ["A1"] },
        { ref: "Constellation arena", action: "moveDirection", args: ["up"] },
      ],
    });
    expect(offEdge.ok).toBe(false);
    expect(offEdge.error?.message).toMatch(
      /^No node up of A1, so the cursor stays there\. Try another direction\./,
    );
  });

  test("moves focus via the directional pad toolbar without stealing focus", async () => {
    const user = userEvent.setup();
    render(<PopoverHell seed={108} />);

    await user.click(screen.getByRole("button", { name: "Start run" }));
    expect(document.activeElement).toBe(waypoint("C3"));

    await user.click(screen.getByRole("button", { name: "Move right" }));
    expect(document.activeElement).toBe(waypoint("C4"));

    await user.click(screen.getByRole("button", { name: "Move up" }));
    const afterUp = (document.activeElement as HTMLElement | null)?.dataset
      .nodeId;
    expect(afterUp).toMatch(/^B/);
  });

  test("transitions from playing to modal AlertDialog when the last shield breaks", async () => {
    const shipPos = nodePositionInArena("C3", DEFAULT_ARENA_SIZE);
    const base = startRun(92, DEFAULT_ARENA_SIZE);
    const lethalState = {
      ...base,
      shields: 1,
      invulnMs: 0,
      bullets: base.bullets.map((bullet, idx) =>
        idx === 0
          ? {
              ...bullet,
              isActive: true,
              x: shipPos.x,
              y: shipPos.y,
              vx: 0,
              vy: 0,
            }
          : { ...bullet, isActive: false, respawnDelayMs: 5000 },
      ),
    };
    render(<PopoverHell seed={92} initialState={lethalState} />);

    const dialog = await screen.findByRole("alertdialog", {
      name: "Shields depleted",
    });
    await act(async () => {
      await settle();
    });
    expect(dialog.contains(document.activeElement)).toBe(true);
    expect(
      document.querySelectorAll('[data-slot="popover-content"][data-open]'),
    ).toHaveLength(0);
    expect(said.some((msg) => msg.includes("Game over"))).toBe(true);
  });

  test("pauses on Escape, hides top-layer bullets, and resumes cleanly", async () => {
    const user = userEvent.setup();
    render(<PopoverHell seed={105} />);

    await user.click(screen.getByRole("button", { name: "Start run" }));
    expect(
      document.querySelectorAll('[data-slot="popover-content"][data-open]'),
    ).toHaveLength(6);

    await user.keyboard("{Escape}");
    expect(screen.getByText("Run paused")).toBeDefined();
    expect(
      document.querySelectorAll('[data-slot="popover-content"][data-open]'),
    ).toHaveLength(0);
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: "Resume" }),
    );

    await user.keyboard("{Escape}");
    expect(screen.queryByText("Run paused")).toBeNull();
    expect(document.activeElement).toBe(waypoint("C3"));
    expect(
      document.querySelectorAll('[data-slot="popover-content"][data-open]'),
    ).toHaveLength(6);
  });

  test("exposes named controls to createAgent(), supports piloting and guards Restart run", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    render(<PopoverHell seed={120} />);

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
      "Constellation arena",
      "Start run",
      "Fire EMP",
      "Restart run",
      "Sound effects",
      "Directional pad",
      "Shields depleted",
    ]) {
      expect(labels, `${expected} missing from snapshot`).toContain(expected);
    }

    const launchAndFly = await agent.act({
      steps: [
        { ref: "Start run", action: "press" },
        { ref: "Constellation arena", action: "jumpTo", args: ["B4"] },
        {
          ref: "Constellation arena",
          action: "moveDirection",
          args: ["right"],
        },
        { ref: "Sound effects", action: "setPressed", args: [false] },
      ],
    });
    expect(launchAndFly.ok, launchAndFly.error?.message).toBe(true);
    expect(document.activeElement).toBe(waypoint("B5"));
    expect(
      screen
        .getByRole("button", { name: "Sound effects" })
        .getAttribute("aria-pressed"),
    ).toBe("false");

    const blockedRestart = await agent.act({
      steps: [{ ref: "Restart run", action: "press" }],
    });
    expect(blockedRestart.ok).toBe(false);
    expect(confirm).toHaveBeenCalledWith(
      "Resets the active run, score, and wave.",
    );

    confirm.mockReturnValue(true);
    const allowedRestart = await agent.act({
      steps: [{ ref: "Restart run", action: "press" }],
    });
    expect(allowedRestart.ok, allowedRestart.error?.message).toBe(true);
    expect(document.activeElement).toBe(waypoint("C3"));
  });

  test("registers WebMCP tools when document.modelContext is available", async () => {
    const tools = new Map<
      string,
      { execute: (input: unknown) => Promise<unknown> }
    >();
    Object.assign(document, {
      modelContext: {
        registerTool: (tool: {
          name: string;
          execute: (input: unknown) => Promise<unknown>;
        }) => {
          tools.set(tool.name, tool);
          return Promise.resolve();
        },
      },
    });
    try {
      const { unmount } = render(<PopoverHell seed={125} />);
      expect(
        screen.getByText("WebMCP & window.popoverHellAgent ready"),
      ).toBeDefined();
      const snapshot = await tools.get("snapshot")?.execute({});
      expect(Array.isArray(snapshot)).toBe(true);
      unmount();
      expect("popoverHellAgent" in window).toBe(false);
    } finally {
      Reflect.deleteProperty(document, "modelContext");
    }
  });

  test("keeps bullet popovers out of the accessibility tree", async () => {
    const user = userEvent.setup();
    render(<PopoverHell seed={130} />);

    await user.click(screen.getByRole("button", { name: "Start run" }));
    const bullets = document.querySelectorAll(
      '[data-slot="popover-content"][data-open]',
    );
    expect(bullets).toHaveLength(6);
    for (const bullet of bullets) {
      expect(bullet.getAttribute("aria-hidden")).toBe("true");
    }
    expect(screen.queryAllByRole("dialog")).toHaveLength(0);
    expect(screen.queryAllByRole("heading", { level: 2 })).toHaveLength(0);
  });

  test("offers one launch button in the ready state", () => {
    render(<PopoverHell seed={131} />);

    expect(
      screen.getAllByRole("button", { name: /^(Start|Launch) run$/ }),
    ).toHaveLength(1);
    expect(screen.getByText(/Ship locked on/).closest("[inert]")).toBeNull();
  });

  test("ignores Home and End instead of teleporting across the board", async () => {
    const user = userEvent.setup();
    render(<PopoverHell seed={132} />);

    await user.click(screen.getByRole("button", { name: "Start run" }));
    expect(document.activeElement).toBe(waypoint("C3"));

    await user.keyboard("{Home}");
    expect(document.activeElement).toBe(waypoint("C3"));
    await user.keyboard("{End}");
    expect(document.activeElement).toBe(waypoint("C3"));
    expect(screen.getByTestId("telemetry-active-node").textContent).toBe(
      "Node C3",
    );
  });

  test("restarts from C3 mid-run and while paused", async () => {
    const user = userEvent.setup();
    render(<PopoverHell seed={133} />);

    await user.click(screen.getByRole("button", { name: "Start run" }));
    await user.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(waypoint("C4"));

    await user.click(screen.getByRole("button", { name: "Restart run" }));
    expect(document.activeElement).toBe(waypoint("C3"));
    expect(screen.getByTestId("telemetry-active-node").textContent).toBe(
      "Node C3",
    );

    await user.keyboard("{ArrowRight}");
    await user.keyboard("{Escape}");
    expect(screen.getByRole("heading", { name: "Run paused" })).toBeDefined();

    await user.click(screen.getByRole("button", { name: "Restart run" }));
    expect(screen.queryByRole("heading", { name: "Run paused" })).toBeNull();
    expect(document.activeElement).toBe(waypoint("C3"));
    expect(waypoint("C3").disabled).toBe(false);
  });

  test("records a new best score and shows the NEW BEST badge only when beaten", async () => {
    localStorage.setItem("popover-hell:best", "200");
    const shipPos = nodePositionInArena("C3", DEFAULT_ARENA_SIZE);
    const base = startRun(134, DEFAULT_ARENA_SIZE);
    const lethal = (score: number) => ({
      ...base,
      shields: 1,
      invulnMs: 0,
      score,
      bullets: base.bullets.map((bullet, idx) =>
        idx === 0
          ? { ...bullet, isActive: true, x: shipPos.x, y: shipPos.y, vx: 0 }
          : { ...bullet, isActive: false, respawnDelayMs: 5000 },
      ),
    });

    const { unmount } = render(
      <PopoverHell seed={134} initialState={lethal(450)} />,
    );
    const dialog = await screen.findByRole("alertdialog", {
      name: "Shields depleted",
    });
    expect(dialog.textContent).toContain("NEW BEST");
    expect(localStorage.getItem("popover-hell:best")).toBe("450");
    expect(screen.getByTestId("telemetry-score").textContent).toContain(
      "/ 450",
    );
    unmount();

    render(<PopoverHell seed={134} initialState={lethal(300)} />);
    const second = await screen.findByRole("alertdialog", {
      name: "Shields depleted",
    });
    expect(second.textContent).not.toContain("NEW BEST");
    expect(localStorage.getItem("popover-hell:best")).toBe("450");
  });

  test("links back to the gallery from the Game Over dialog", async () => {
    const overState = {
      ...startRun(135, DEFAULT_ARENA_SIZE),
      status: "over" as const,
      shields: 0,
    };
    render(<PopoverHell seed={135} initialState={overState} />);
    await act(async () => {
      await settle();
    });

    const dialog = screen.getByRole("alertdialog", {
      name: "Shields depleted",
    });
    const back = screen.getAllByRole("link", { name: "Back to gallery" });
    const dialogLink = back.find((link) => dialog.contains(link));
    expect(dialogLink?.getAttribute("href")).toBe("/");
  });

  test("stops the frame loop, audio and agent bridge on unmount", async () => {
    const user = userEvent.setup();
    const cancel = vi.spyOn(window, "cancelAnimationFrame");
    const { unmount } = render(<PopoverHell seed={136} />);

    await user.click(screen.getByRole("button", { name: "Start run" }));
    expect("popoverHellAgent" in window).toBe(true);
    const request = vi.spyOn(window, "requestAnimationFrame");

    unmount();
    expect(cancel).toHaveBeenCalled();
    expect("popoverHellAgent" in window).toBe(false);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    expect(request).not.toHaveBeenCalled();
  });
});
