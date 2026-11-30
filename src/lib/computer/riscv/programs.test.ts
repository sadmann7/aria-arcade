import { describe, expect, test } from "vitest";

import { createMachine, run } from "@/lib/riscv/emulator";
import {
  consoleText,
  expectedText,
  loadProgram,
  programNames,
} from "@/lib/riscv/programs";

const gp = 3;
const a0 = 10;

describe("official rv32ui tests on the emulator", () => {
  test("covers every rv32ui test but fence_i and ma_data", () => {
    expect(programNames("rv32ui")).toHaveLength(40);
  });

  test.each(programNames("rv32ui"))("%s passes", (name) => {
    const machine = createMachine(loadProgram("rv32ui", name));
    const count = run(machine, 100_000);
    expect(machine.halted, `halted after ${count}`).toBe(true);
    expect(machine.registers[gp], "gp is (case << 1) | 1 on a failure").toBe(1);
    expect(machine.registers[a0]).toBe(0);
  });
});

describe("c programs on the emulator", () => {
  test.each([
    ...programNames("c").map((name) => ["c", name] as const),
    ...programNames("zmmul").map((name) => ["zmmul", name] as const),
  ])("%s/%s prints what it prints natively", (folder, name) => {
    const machine = createMachine(loadProgram(folder, name));
    const count = run(machine, 2_000_000);
    expect(machine.halted, `halted after ${count}`).toBe(true);
    expect(machine.registers[a0]).toBe(0);
    expect(consoleText(machine.memory)).toBe(expectedText(name));
  });
});
