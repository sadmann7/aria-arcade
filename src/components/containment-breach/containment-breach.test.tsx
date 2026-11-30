// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeAll, describe, expect, test, vi } from "vitest";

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

const agent = getContainmentAgent();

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
      "Signal jammer",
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

    const jammer = screen.getByRole("button", { name: "Signal jammer" });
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
});
