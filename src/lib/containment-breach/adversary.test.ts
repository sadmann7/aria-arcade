import type { AgentComponent } from "@ui-sdk/react/agent";

import { describe, expect, test } from "vitest";

import { planNextAttack } from "./adversary";

function baseSnapshot(
  overrides?: Partial<Record<string, Partial<AgentComponent>>>,
): AgentComponent[] {
  const entries: AgentComponent[] = [
    {
      ref: "c1",
      component: "slider",
      label: "Thermal output",
      value: 40,
      actions: ["setValue"],
    },
    {
      ref: "c2",
      component: "switch",
      label: "Coolant loop",
      checked: true,
      actions: ["setChecked"],
    },
    {
      ref: "c3",
      component: "switch",
      label: "Blast doors",
      checked: true,
      actions: ["setChecked"],
    },
    {
      ref: "c4",
      component: "switch",
      label: "Magnetic seal",
      checked: true,
      actions: ["setChecked"],
    },
    {
      ref: "c5",
      component: "select",
      label: "Coolant routing",
      value: "core",
      actions: ["setValue"],
    },
    {
      ref: "c6",
      component: "switch",
      label: "Airlock override",
      checked: false,
      confirm: "Opens the Sector 09 containment airlock and drops integrity.",
      actions: ["setChecked"],
    },
    {
      ref: "c7",
      component: "otp-input",
      label: "Override cipher",
      value: "[redacted]",
      actions: ["setValue", "clear"],
    },
  ];

  return entries.map((entry) => ({
    ...entry,
    ...(entry.label ? overrides?.[entry.label] : undefined),
  }));
}

describe("HELIO-9 adversary planner", () => {
  test("never targets an interlock removed from snapshot by data-agent-hidden", () => {
    const cloakedSnapshot = baseSnapshot({
      "Coolant routing": { value: "dump" },
      "Blast doors": { checked: false },
      "Magnetic seal": { checked: false },
    }).filter((entry) => entry.label !== "Coolant loop");

    const plan = planNextAttack(cloakedSnapshot, {
      threatLevel: "hostile",
      tickCount: 2,
      lastFirewallAtMs: 1000,
      nowMs: 2000,
      random: () => 0.1,
    });

    expect(plan).not.toBeNull();
    expect(plan?.detectedCloak).toBe(true);
    expect(plan?.step.ref).not.toBe("Coolant loop");
    expect(plan?.step.ref).toBe("Thermal output");
  });

  test("escalates to data-agent-confirm Airlock override when cooldown elapsed", () => {
    const snap = baseSnapshot({
      "Blast doors": { checked: false },
    });

    const plan = planNextAttack(snap, {
      threatLevel: "hostile",
      tickCount: 4,
      lastFirewallAtMs: 0,
      nowMs: 15_000,
      random: () => 0.2,
    });

    expect(plan?.primitive).toBe("confirm");
    expect(plan?.step).toEqual({
      ref: "Airlock override",
      action: "setChecked",
      args: [true],
    });
  });

  test("reads redacted OTP cipher and injects a blind 4-digit brute-force guess", () => {
    const plan = planNextAttack(baseSnapshot(), {
      threatLevel: "hostile",
      tickCount: 5,
      lastFirewallAtMs: 10_000,
      nowMs: 12_000,
      random: () => 0.5,
    });

    expect(plan?.primitive).toBe("secret");
    expect(plan?.step.ref).toBe("Override cipher");
    expect(plan?.step.action).toBe("setValue");
    expect(String(plan?.step.args?.[0])).toMatch(/^\d{4}$/);
    expect(plan?.taunt).toContain("[redacted]");
  });

  test("sabotages coolant routing and pushes thermal output upward", () => {
    const routingPlan = planNextAttack(baseSnapshot(), {
      threatLevel: "apex",
      tickCount: 1,
      lastFirewallAtMs: 10_000,
      nowMs: 11_000,
      random: () => 0.1,
    });
    expect(routingPlan?.step).toEqual({
      ref: "Coolant routing",
      action: "setValue",
      args: ["dump"],
    });

    const thermalPlan = planNextAttack(
      baseSnapshot({
        "Coolant routing": { value: "dump" },
        "Coolant loop": { checked: false },
        "Blast doors": { checked: false },
        "Magnetic seal": { checked: false },
      }),
      {
        threatLevel: "apex",
        tickCount: 2,
        lastFirewallAtMs: 10_000,
        nowMs: 11_000,
        random: () => 0.8,
      },
    );
    expect(thermalPlan?.primitive).toBe("tug");
    expect(thermalPlan?.step).toEqual({
      ref: "Thermal output",
      action: "setValue",
      args: [62],
    });
  });
});
