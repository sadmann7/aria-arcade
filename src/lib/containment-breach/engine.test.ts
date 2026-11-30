import { describe, expect, test } from "vitest";

import {
  computeContainmentScore,
  computeReactorRates,
  createInitialState,
  executeScram,
  formatCountdown,
  type ReactorState,
  recordMove,
  tickSimulation,
} from "./engine";

describe("containment-breach engine", () => {
  test("recovers integrity slowly when sealed and cool, drains fast when sabotaged", () => {
    const nominal = createInitialState("hostile");
    const nominalRates = computeReactorRates(nominal);
    expect(nominalRates.thermalPerSecond).toBeLessThan(0);
    expect(nominalRates.integrityPerSecond).toBeGreaterThan(0);

    const sabotaged = {
      ...nominal,
      thermalOutput: 92,
      coolantRouting: "dump" as const,
      interlocks: { coolant: false, blastDoors: false, magSeal: true },
      airlockOpen: true,
    };
    const sabotagedRates = computeReactorRates(sabotaged);
    expect(sabotagedRates.thermalPerSecond).toBeGreaterThan(5);
    expect(sabotagedRates.integrityPerSecond).toBeLessThan(-10);
  });

  test("drains cloak and jammer energy and disables them at zero", () => {
    let state: ReactorState = {
      ...createInitialState("calibrated"),
      phase: "active",
      cloakedInterlock: "coolant",
      cloakEnergy: 10,
      isJammerActive: true,
      jammerCharge: 10,
    };

    state = tickSimulation(state, 1000);
    expect(state.cloakEnergy).toBe(0);
    expect(state.cloakedInterlock).toBeNull();
    expect(state.jammerCharge).toBe(0);
    expect(state.isJammerActive).toBe(false);

    const recharged = tickSimulation(state, 1000);
    expect(recharged.cloakEnergy).toBeGreaterThan(0);
    expect(recharged.jammerCharge).toBeGreaterThan(0);
  });

  test("transitions to contained when lockdown timer expires with integrity left", () => {
    const nearWin = {
      ...createInitialState("calibrated"),
      phase: "active" as const,
      timeRemainingMs: 100,
    };
    const won = tickSimulation(nearWin, 200);
    expect(won.phase).toBe("contained");
    expect(won.timeRemainingMs).toBe(0);
    expect(computeContainmentScore(won).grade).toBeDefined();
  });

  test("transitions to breached when integrity reaches zero", () => {
    const nearLoss = {
      ...createInitialState("hostile"),
      phase: "active" as const,
      integrity: 2,
      airlockOpen: true,
      thermalOutput: 95,
    };
    const lost = tickSimulation(nearLoss, 1000);
    expect(lost.phase).toBe("breached");
    expect(lost.integrity).toBe(0);
  });

  test("validates SCRAM cipher, cools core, restores integrity and rotates code", () => {
    const stressed = {
      ...createInitialState("hostile", "4829"),
      phase: "active" as const,
      thermalOutput: 84,
      integrity: 60,
      airlockOpen: true,
      coolantRouting: "dump" as const,
      cipherInput: "1111",
    };

    const invalid = executeScram(stressed, "9031");
    expect(invalid.isValid).toBe(false);
    expect(invalid.state.targetScramCode).toBe("4829");

    const valid = executeScram({ ...stressed, cipherInput: "4829" }, "9031");
    expect(valid.isValid).toBe(true);
    expect(valid.state.thermalOutput).toBe(52);
    expect(valid.state.integrity).toBe(74);
    expect(valid.state.airlockOpen).toBe(false);
    expect(valid.state.coolantRouting).toBe("core");
    expect(valid.state.targetScramCode).toBe("9031");
    expect(valid.state.cipherInput).toBe("");
    expect(valid.state.aiStunRemainingMs).toBeGreaterThan(0);
    expect(valid.state.stats.scramPurges).toBe(1);

    const postGame = executeScram(
      {
        ...stressed,
        phase: "contained",
        cipherInput: "4829",
      },
      "9031",
    );
    expect(postGame.isValid).toBe(false);
    expect(postGame.state.stats.scramPurges).toBe(0);
  });

  test("formats countdown strings consistently", () => {
    expect(formatCountdown(75_000)).toBe("1:15");
    expect(formatCountdown(5001)).toBe("0:06");
    expect(formatCountdown(0)).toBe("0:00");
  });

  test("marks who moved a control and counts the move once", () => {
    const initial = createInitialState("hostile");

    const byAgent = recordMove(initial, "blastDoors", "agent");
    expect(byAgent.lastInterlockActor.blastDoors).toBe("agent");
    expect(byAgent.stats.agentMoves).toBe(1);

    const cancelled = recordMove(byAgent, "airlock", "cancelled");
    expect(cancelled.lastAirlockActor).toBe("cancelled");
    expect(cancelled.stats.cancelledByJammer).toBe(1);
    expect(cancelled.stats.agentMoves).toBe(1);

    const byOperator = recordMove(cancelled, "thermal", "operator");
    expect(byOperator.lastThermalActor).toBe("operator");
    expect(byOperator.stats.operatorMoves).toBe(1);
  });
});
