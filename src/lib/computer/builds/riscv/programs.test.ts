import { describe, expect, test } from "vitest";

import { keys } from "@/lib/computer/riscv/devices";
import {
  consoleStart,
  consoleText,
  expectedText,
  loadProgram,
  programNames,
} from "@/lib/computer/riscv/programs";
import { drawnBox } from "@/lib/computer/riscv/screen";

import { lockstep } from "./lockstep";

describe("official rv32ui tests on the gate core", () => {
  test.each(programNames("rv32ui"))(
    "%s passes like the reference",
    (name) => {
      const { gate } = lockstep(loadProgram("rv32ui", name), { limit: 2_000 });
      expect(gate.register(3), "gp is (case << 1) | 1 on a failure").toBe(1);
    },
    60_000,
  );
});

describe("c programs on the gate core", () => {
  test.each([
    ...programNames("c").map((name) => ["c", name] as const),
    ...programNames("zmmul").map((name) => ["zmmul", name] as const),
  ])(
    "%s/%s prints what the reference prints",
    (folder, name) => {
      const { gate, gateMemory, reference } = lockstep(
        loadProgram(folder, name),
        { limit: 150_000 },
      );
      expect(gate.register(10)).toBe(0);
      expect(consoleText(gateMemory)).toBe(expectedText(name));
      expect(gateMemory.subarray(0, consoleStart)).toEqual(
        reference.memory.subarray(0, consoleStart),
      );
    },
    120_000,
  );
});

describe("the bouncing square on the gate core", () => {
  test("draws the frames the reference draws", () => {
    const frames = { gates: [] as string[], reference: [] as string[] };
    const { count, gateDevices, referenceDevices } = lockstep(
      loadProgram("screen", "square"),
      {
        limit: 30_000,
        devices: true,
        keys: [
          { at: 9_000, key: keys.ArrowUp, pressed: true },
          { at: 15_000, key: keys[" "], pressed: true },
          { at: 22_000, key: keys.Escape, pressed: true },
        ],
        onFrame: (cpu, at, devices) => {
          frames[cpu].push(`${at} ${JSON.stringify(drawnBox(devices))}`);
        },
      },
    );
    expect(count).toBeGreaterThan(22_000);
    expect(frames.gates.length).toBeGreaterThan(10);
    expect(frames.gates).toEqual(frames.reference);
    expect(gateDevices?.io).toEqual(referenceDevices?.io);
  }, 120_000);
});
