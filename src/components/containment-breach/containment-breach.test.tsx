// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, test, vi } from "vitest";

import type { planNextAttack } from "@/lib/containment-breach/adversary";

import { getContainmentAgent } from "@/lib/containment-breach/agent";

import { ContainmentBreach } from "./containment-breach";

declare global {
  var __UI_SDK_STRICT__: boolean | undefined;
}

const said: string[] = [];

vi.mock("@ui-sdk/core", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@ui-sdk/core")>()),
  announce: (text: string) => said.push(text),
}));

let planOverride: typeof planNextAttack | null = null;

vi.mock("@/lib/containment-breach/adversary", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/lib/containment-breach/adversary")>();
  return {
    ...actual,
    planNextAttack: (...args: Parameters<typeof planNextAttack>) =>
      planOverride ? planOverride(...args) : actual.planNextAttack(...args),
  };
});

const agent = getContainmentAgent();

const AIRLOCK_STEP = {
  ref: "Airlock override",
  action: "setChecked",
  args: [true],
};

function defensesCount() {
  return screen.getByText("Defenses").nextElementSibling?.textContent;
}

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
  vi.useRealTimers();
  vi.restoreAllMocks();
  planOverride = null;
  said.length = 0;
});

function visibleSnapshot() {
  return agent
    .snapshot()
    .filter((entry) => !entry.offPage && entry.component !== "more");
}

describe("ContainmentBreach", () => {
  test("names every visible reactor control and keeps operator defenses hidden from snapshot", () => {
    render(<ContainmentBreach />);

    const components = visibleSnapshot();
    for (const entry of components) {
      expect(
        entry.label,
        `${entry.component} ${entry.ref} has no name`,
      ).toBeTruthy();
    }

    const labels = components.map((entry) => entry.label);
    for (const expectedLabel of [
      "Containment integrity",
      "Thermal output",
      "Coolant loop",
      "Blast doors",
      "Magnetic seal",
      "Coolant routing",
      "Airlock override",
      "Override cipher",
    ]) {
      expect(labels, `${expectedLabel} is missing from snapshot`).toContain(
        expectedLabel,
      );
    }

    for (const hiddenOperatorControl of [
      "Jam AI",
      "Cloak Coolant loop",
      "Execute SCRAM",
      "Start containment",
      "Threat level",
    ]) {
      expect(labels).not.toContain(hiddenOperatorControl);
    }
  });

  test("hides a cloaked interlock from agent.snapshot() and blocks agent.act() with data-agent-hidden", async () => {
    const user = userEvent.setup();
    render(<ContainmentBreach />);

    const cloakButton = screen.getByRole("button", {
      name: "Cloak Coolant loop",
    });
    await user.click(cloakButton);
    expect(cloakButton.getAttribute("aria-pressed")).toBe("true");

    expect(visibleSnapshot().map((entry) => entry.label)).not.toContain(
      "Coolant loop",
    );

    const blocked = await agent.act({
      steps: [{ ref: "Coolant loop", action: "setChecked", args: [false] }],
    });
    expect(blocked.ok).toBe(false);
    expect(
      screen
        .getByRole("switch", { name: "Coolant loop" })
        .getAttribute("aria-checked"),
    ).toBe("true");

    await user.click(cloakButton);
    expect(visibleSnapshot().map((entry) => entry.label)).toContain(
      "Coolant loop",
    );

    const tripped = await agent.act({
      steps: [{ ref: "Coolant loop", action: "setChecked", args: [false] }],
    });
    expect(tripped.ok, tripped.error?.message).toBe(true);
    expect(
      screen
        .getByRole("switch", { name: "Coolant loop" })
        .getAttribute("aria-checked"),
    ).toBe("false");
  });

  test("redacts Override cipher via data-agent-secret while allowing blind agent writes and operator SCRAM", async () => {
    const user = userEvent.setup();
    render(<ContainmentBreach />);

    const pushThermal = await agent.act({
      steps: [{ ref: "Thermal output", action: "setValue", args: [80] }],
    });
    expect(pushThermal.ok, pushThermal.error?.message).toBe(true);
    expect(screen.getByText("80%")).toBeDefined();

    const writeGuess = await agent.act({
      steps: [{ ref: "Override cipher", action: "setValue", args: ["9999"] }],
    });
    expect(writeGuess.ok, writeGuess.error?.message).toBe(true);

    const cipherEntry = visibleSnapshot().find(
      (entry) => entry.label === "Override cipher",
    );
    expect(cipherEntry?.value).toBe("[redacted]");

    const otpInput = screen.getByLabelText<HTMLInputElement>("Override cipher");
    await user.click(otpInput);
    await user.clear(otpInput);
    await user.type(otpInput, "4829");

    expect(screen.getByText("48%")).toBeDefined();
    expect(
      screen
        .getByRole("button", { name: "Cloak Coolant loop" })
        .getAttribute("aria-pressed"),
    ).toBe("false");
  });

  test("cancels agent mutations via details.cancel() while Signal jammer is active", async () => {
    const user = userEvent.setup();
    render(<ContainmentBreach />);

    const jammer = screen.getByRole("button", { name: "Jam AI" });
    await user.keyboard("j");
    expect(jammer.getAttribute("aria-pressed")).toBe("true");

    const thermalAttempt = await agent.act({
      steps: [{ ref: "Thermal output", action: "setValue", args: [94] }],
    });
    const blastAttempt = await agent.act({
      steps: [{ ref: "Blast doors", action: "setChecked", args: [false] }],
    });
    const routingAttempt = await agent.act({
      steps: [{ ref: "Coolant routing", action: "setValue", args: ["dump"] }],
    });

    expect(thermalAttempt.ok).toBe(false);
    expect(blastAttempt.ok).toBe(false);
    expect(routingAttempt.ok).toBe(false);

    expect(screen.getByText("36%")).toBeDefined();
    expect(
      screen
        .getByRole("switch", { name: "Blast doors" })
        .getAttribute("aria-checked"),
    ).toBe("true");
    expect(
      screen.getByRole("combobox", { name: "Coolant routing" }).textContent,
    ).toContain("Core loop");
    expect(
      screen
        .getByRole("combobox", { name: "Coolant routing" })
        .getAttribute("aria-expanded"),
    ).toBe("false");
    expect(screen.getAllByText("CANCELLED").length).toBeGreaterThanOrEqual(3);

    const blastSwitch = screen.getByRole("switch", { name: "Blast doors" });
    blastSwitch.focus();
    await user.keyboard(" ");
    expect(blastSwitch.getAttribute("aria-checked")).toBe("false");
  });

  test("pauses data-agent-confirm Airlock override in Firewall intercept dialog for Deny and Allow", async () => {
    const user = userEvent.setup();
    render(<ContainmentBreach />);

    const airlock = screen.getByRole("switch", { name: "Airlock override" });
    expect(airlock.getAttribute("aria-checked")).toBe("false");

    const deniedPromise = agent.act({
      steps: [{ ref: "Airlock override", action: "setChecked", args: [true] }],
    });

    const denyButton = await screen.findByRole("button", {
      name: "Deny intrusion",
    });
    await user.click(denyButton);

    const deniedResult = await deniedPromise;
    expect(deniedResult.ok).toBe(false);
    expect(airlock.getAttribute("aria-checked")).toBe("false");

    const allowedPromise = agent.act({
      steps: [{ ref: "Airlock override", action: "setChecked", args: [true] }],
    });

    const allowButton = await screen.findByRole("button", {
      name: "Allow breach",
    });
    await user.click(allowButton);

    const allowedResult = await allowedPromise;
    expect(allowedResult.ok, allowedResult.error?.message).toBe(true);
    await waitFor(() => {
      expect(airlock.getAttribute("aria-checked")).toBe("true");
    });
  });

  test("keeps gallery link reachable, switches to Agent X-Ray and toggles mute with M", async () => {
    const user = userEvent.setup();
    render(<ContainmentBreach />);

    expect(
      screen
        .getByRole("link", { name: "All experiments" })
        .getAttribute("href"),
    ).toBe("/");

    await user.click(screen.getByRole("radio", { name: "Agent X-Ray" }));
    expect(screen.getByText(/agent\.snapshot\(\)/)).toBeDefined();

    await user.keyboard("m");
    expect(
      screen
        .getByRole("button", { name: "Mute sound" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
  });

  test("does not leak secret SCRAM digits on mismatch and restarts adversary cleanly when switching threat level mid-round", async () => {
    const user = userEvent.setup();
    render(<ContainmentBreach />);

    await user.click(screen.getByRole("button", { name: "Execute SCRAM" }));
    const mismatch = screen.getByText(
      "Code mismatch — check the SCRAM readout and retry.",
    );
    expect(mismatch.textContent).not.toContain("4829");

    await user.click(screen.getByRole("button", { name: "Start containment" }));
    await user.click(screen.getByRole("radio", { name: "Apex" }));

    await waitFor(
      () => {
        expect(screen.getByText(/^[1-9]\d* agent ·/)).toBeDefined();
      },
      { timeout: 3000 },
    );
  });

  test("leaves combobox typeahead untouched by global shortcuts and announces agent sabotage", async () => {
    const user = userEvent.setup();
    render(<ContainmentBreach />);

    const routing = screen.getByRole("combobox", { name: "Coolant routing" });
    routing.focus();
    await user.keyboard("rm");
    expect(
      screen
        .getByRole("button", { name: "Mute sound" })
        .getAttribute("aria-pressed"),
    ).toBe("false");

    await agent.act({
      steps: [
        { ref: "Thermal output", action: "setValue", args: [72] },
        { ref: "Magnetic seal", action: "setChecked", args: [false] },
        { ref: "Coolant routing", action: "setValue", args: ["dump"] },
      ],
    });
    expect(said).toContain("HELIO-9 pushed thermal output to 72%");
    expect(said).toContain("HELIO-9 tripped Magnetic seal");
    expect(said).toContain("HELIO-9 diverted coolant to Dump to ocean");
  });

  test("counts a jammed airlock override once, as a jammer cancel and not a firewall denial", async () => {
    let planCount = 0;
    planOverride = () => {
      planCount++;
      if (planCount > 1) return null;
      return {
        step: AIRLOCK_STEP,
        primitive: "confirm",
        headline: "Airlock override -> setChecked(true)",
        taunt: "Requesting primary airlock release.",
        detectedCloak: false,
      };
    };
    const user = userEvent.setup();
    render(<ContainmentBreach />);

    await user.click(screen.getByRole("button", { name: "Start containment" }));
    await user.keyboard("j");
    await user.click(
      await screen.findByRole(
        "button",
        { name: "Allow breach" },
        {
          timeout: 3000,
        },
      ),
    );

    await waitFor(() => {
      expect(said).toContain("Signal jammer blocked Airlock override");
    });
    await waitFor(() => expect(planCount).toBeGreaterThan(1), {
      timeout: 5000,
    });
    expect(said).not.toContain(
      "Firewall denied airlock override. HELIO-9 stunned.",
    );
    expect(screen.queryByText("DENIED")).toBeNull();
    expect(screen.queryByText(/STUNNED/)).toBeNull();
    expect(defensesCount()).toBe("1");
    expect(
      screen
        .getByRole("switch", { name: "Airlock override" })
        .getAttribute("aria-checked"),
    ).toBe("false");
  });

  test("announces an airlock the agent opens outside the adversary loop", async () => {
    const user = userEvent.setup();
    render(<ContainmentBreach />);

    const opened = agent.act({ steps: [AIRLOCK_STEP] });
    await user.click(
      await screen.findByRole("button", { name: "Allow breach" }),
    );
    expect((await opened).ok).toBe(true);
    expect(said).toContain(
      "Airlock breached! Flip Airlock override off immediately.",
    );
  });

  test("lets the firewall fuse allow the override when it runs out", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<ContainmentBreach />);

    const opened = agent.act({ steps: [AIRLOCK_STEP] });
    await screen.findByRole("button", { name: "Allow breach" });
    await act(() => vi.advanceTimersByTimeAsync(4600));

    expect((await opened).ok).toBe(true);
    expect(
      screen
        .getByRole("switch", { name: "Airlock override" })
        .getAttribute("aria-checked"),
    ).toBe("true");
  });

  test("ignores R during a round and resets with it once the round is won", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    planOverride = () => null;
    const user = userEvent.setup({
      advanceTimers: (ms) => vi.advanceTimersByTime(ms),
    });
    render(<ContainmentBreach />);

    await user.click(screen.getByRole("radio", { name: "Calibrated" }));
    await user.click(screen.getByRole("button", { name: "Start containment" }));
    said.length = 0;
    await user.keyboard("r");
    expect(said).not.toContain("Reactor reset to standby.");
    expect(screen.getByRole("button", { name: "Reset reactor" })).toBeDefined();

    await act(() => vi.advanceTimersByTimeAsync(61_000));
    expect(said).toContain("Containment secured. HELIO-9 locked down.");
    expect(screen.getByText(/^Containment secured · Grade/)).toBeDefined();

    const reset = screen.getByRole("button", { name: "Reset reactor" });
    expect(reset.getAttribute("aria-keyshortcuts")).toBe("R");
    await user.keyboard("r");
    expect(said).toContain("Reactor reset to standby.");
    expect(
      screen.getByRole("button", { name: "Start containment" }),
    ).toBeDefined();
  });

  test("breaches when the operator opens every interlock and dumps coolant", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    planOverride = () => null;
    const user = userEvent.setup({
      advanceTimers: (ms) => vi.advanceTimersByTime(ms),
    });
    render(<ContainmentBreach />);

    await user.click(screen.getByRole("button", { name: "Start containment" }));
    for (const name of ["Coolant loop", "Blast doors", "Magnetic seal"]) {
      await user.click(screen.getByRole("switch", { name }));
    }
    await agent.act({
      steps: [{ ref: "Thermal output", action: "setValue", args: [100] }],
    });

    await act(() => vi.advanceTimersByTimeAsync(12_000));
    expect(said).toContain("Containment breached. HELIO-9 escaped Sector 09.");
    expect(
      screen.getByText("Containment breached · HELIO-9 escaped"),
    ).toBeDefined();
  });

  test("stops the adversary and removes window.containmentAgent on unmount", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const plan = vi.fn(() => null);
    planOverride = plan;
    const user = userEvent.setup({
      advanceTimers: (ms) => vi.advanceTimersByTime(ms),
    });
    const { unmount } = render(<ContainmentBreach />);

    expect(Reflect.has(window, "containmentAgent")).toBe(true);
    await user.click(screen.getByRole("button", { name: "Start containment" }));
    await act(() => vi.advanceTimersByTimeAsync(3000));
    expect(plan).toHaveBeenCalled();

    unmount();
    const callsAtUnmount = plan.mock.calls.length;
    await vi.advanceTimersByTimeAsync(10_000);
    expect(plan.mock.calls.length).toBe(callsAtUnmount);
    expect(Reflect.has(window, "containmentAgent")).toBe(false);
  });

  test("plans one adversary turn per interval when it has no move", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const plan = vi.fn(() => null);
    planOverride = plan;
    const user = userEvent.setup({
      advanceTimers: (ms) => vi.advanceTimersByTime(ms),
    });
    render(<ContainmentBreach />);

    await user.click(screen.getByRole("button", { name: "Start containment" }));
    await act(() => vi.advanceTimersByTimeAsync(12_000));

    expect(plan.mock.calls.length).toBeLessThanOrEqual(8);
  });
});
