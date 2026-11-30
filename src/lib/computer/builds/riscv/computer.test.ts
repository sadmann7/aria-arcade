import { describe, expect, test } from "vitest";

import { createDevices, frameCount, keys } from "@/lib/computer/riscv/devices";
import { createMachine, stepMachine } from "@/lib/computer/riscv/emulator";
import { loadProgram } from "@/lib/computer/riscv/programs";

import { createComputer } from "./computer";

describe("a computer switching cpu", () => {
  test("keeps the square running from where it was", () => {
    const memory = loadProgram("screen", "square");
    const computer = createComputer({
      memory,
      cpu: "emulator",
      rate: 1_000_000,
      onFrame: () => {},
    });
    computer.run(5_000, 5);
    expect(computer.count()).toBe(5_000);
    expect(computer.switchTo("gates")).toBe(true);
    expect(computer.count()).toBe(5_000);
    computer.run(300, 0);
    const onGates = computer.count();
    expect(onGates).toBeGreaterThan(5_000);
    expect(computer.switchTo("emulator")).toBe(true);
    expect(computer.count()).toBe(onGates);
    computer.run(5_000, 3);
    expect(computer.count()).toBe(onGates + 3_000);

    const devices = createDevices();
    const reference = createMachine(
      loadProgram("screen", "square"),
      0,
      devices,
    );
    while (reference.count < computer.count()) stepMachine(reference);
    expect(Buffer.from(memory).equals(Buffer.from(reference.memory))).toBe(
      true,
    );
    expect(computer.frames()).toBe(frameCount(devices));
  }, 60_000);

  test("won't switch a program that has halted", () => {
    const computer = createComputer({
      memory: loadProgram("screen", "square"),
      cpu: "emulator",
      rate: 1_000_000,
      onFrame: () => {},
    });
    computer.run(5_000, 2);
    computer.pressKey(keys.Escape, true);
    computer.run(5_000, 50);
    expect(computer.halted()).toBe(true);
    expect(computer.switchTo("gates")).toBe(false);
  });
});
