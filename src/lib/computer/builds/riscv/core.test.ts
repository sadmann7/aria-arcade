import { describe, expect, test } from "vitest";

import { riscvCore } from "@/lib/builds/riscv/core";
import { lockstep } from "@/lib/builds/riscv/lockstep";
import { createGateMachine } from "@/lib/builds/riscv/machine";
import { flat } from "@/lib/circuit/chips";
import { assemble } from "@/lib/riscv/assemble";
import { randomProgram } from "@/lib/riscv/random";

function compare(source: string, size = 4096) {
  return lockstep(assemble(source, size).memory);
}

describe("risc-v core", () => {
  test("ticks and cycles agree at every clock edge", () => {
    const { memory } = assemble(randomProgram(7, 25), 4096);
    const ticks = createGateMachine(memory.slice(), "ticks");
    const cycles = createGateMachine(memory.slice(), "cycles");
    for (let cycle = 0; cycle < 60; cycle++) {
      ticks.cycle();
      cycles.cycle();
      expect(cycles.pc(), `pc after cycle ${cycle}`).toBe(ticks.pc());
      expect(cycles.phase()).toBe(ticks.phase());
      for (let register = 1; register < 32; register++) {
        expect(
          cycles.register(register),
          `x${register} after cycle ${cycle}`,
        ).toBe(ticks.register(register));
      }
    }
  }, 120_000);

  test("is built from NAND gates", () => {
    const nands = flat(riscvCore()).gates.filter(
      (gate) => gate.kind === "nand",
    );
    expect(nands.length).toMatchInlineSnapshot(`25500`);
  });

  test("runs Fibonacci like the reference", () => {
    const { count } = compare(`
      li a0, 0
      li a1, 1
      li t0, 40
    loop:
      add a2, a0, a1
      mv a0, a1
      mv a1, a2
      addi t0, t0, -1
      bnez t0, loop
      ecall
    `);
    expect(count).toBeGreaterThan(60);
  }, 60_000);

  test("calls, returns and uses the stack like the reference", () => {
    compare(`
      li sp, 0x1000
      li a0, 7
      call fact
      ecall
    fact:
      addi sp, sp, -8
      sw ra, 4(sp)
      sw a0, 0(sp)
      li t0, 2
      blt a0, t0, base
      addi a0, a0, -1
      call fact
      lw t1, 0(sp)
      mv a1, x0
      mv t0, x0
    mul:
      add a1, a1, a0
      addi t0, t0, 1
      bne t0, t1, mul
      mv a0, a1
      j back
    base:
      li a0, 1
    back:
      lw ra, 4(sp)
      addi sp, sp, 8
      ret
    `);
  }, 60_000);

  test("clears the low bit of a jalr target like the reference", () => {
    compare(`
      la t0, there
      jalr ra, 1(t0)
      li a0, 99
    there:
      li a1, 7
      ecall
    `);
  }, 60_000);

  test("loads and stores bytes, halves and words like the reference", () => {
    const { gate, reference } = compare(`
      li t0, 0x400
      li t1, 0x8081f0f1
      sw t1, 0(t0)
      lb a0, 0(t0)
      lbu a1, 1(t0)
      lh a2, 2(t0)
      lhu a3, 2(t0)
      sb t1, 5(t0)
      sh t1, 6(t0)
      lw a4, 4(t0)
      sb a0, 11(t0)
      lw a5, 8(t0)
      ecall
    `);
    expect(gate.register(14)).toBe(reference.registers[14]);
  }, 60_000);

  test("multiplies every way zmmul does like the reference", () => {
    const values = [0, 1, -1, 7, 0x7fffffff, -0x80000000, -0x7fffffff];
    const lines = values.flatMap((a, index) => {
      const b = values[(index * 3 + 2) % values.length] ?? 0;
      return [
        `li t0, ${a}`,
        `li t1, ${b}`,
        "mul a0, t0, t1",
        "mulh a1, t0, t1",
        "mulhsu a2, t0, t1",
        "mulhu a3, t0, t1",
        "mulh t0, t0, t0",
        "mul t1, t1, t0",
      ];
    });
    const { count, gate } = compare(`${lines.join("\n")}\n ecall`);
    expect(count).toBeGreaterThan(values.length * 8);
    expect(gate.stats().cycles).toBeGreaterThan(values.length * 6 * 34);
  }, 120_000);

  test("ticks and cycles agree through a multiply", () => {
    const { memory } = assemble(
      `
      li t0, -12345
      li t1, 0x7654321
      mulh a0, t0, t1
      mulhsu a1, t1, t0
      add a2, a0, a1
      ecall
    `,
      4096,
    );
    const ticks = createGateMachine(memory.slice(), "ticks");
    const cycles = createGateMachine(memory.slice(), "cycles");
    while (ticks.stepInstruction()) {
      cycles.stepInstruction();
      expect(cycles.pc()).toBe(ticks.pc());
      for (let register = 1; register < 32; register++)
        expect(cycles.register(register)).toBe(ticks.register(register));
    }
    expect(ticks.register(12)).toBe(
      (ticks.register(10) + ticks.register(11)) | 0,
    );
  }, 120_000);

  test.each(Array.from({ length: 30 }, (_, index) => index + 1))(
    "runs random program %i like the reference",
    (seed) => {
      const { count } = compare(randomProgram(seed, 50));
      expect(count).toBeGreaterThan(40);
    },
    120_000,
  );
});
