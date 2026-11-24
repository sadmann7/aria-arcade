import { describe, expect, test } from "vitest";

import { lockstep } from "@/lib/builds/riscv/lockstep";
import {
  consoleStart,
  consoleText,
  expectedText,
  loadProgram,
  programNames,
} from "@/lib/riscv/programs";

describe("official rv32ui tests on the gate core", () => {
  test.each(programNames("rv32ui"))(
    "%s passes like the reference",
    (name) => {
      const { gate } = lockstep(loadProgram("rv32ui", name), 2_000);
      expect(gate.register(3), "gp is (case << 1) | 1 on a failure").toBe(1);
    },
    60_000,
  );
});

describe("c programs on the gate core", () => {
  test.each(programNames("c"))(
    "%s prints what the reference prints",
    (name) => {
      const { gate, gateMemory, reference } = lockstep(
        loadProgram("c", name),
        100_000,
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
