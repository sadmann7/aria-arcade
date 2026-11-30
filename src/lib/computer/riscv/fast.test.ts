import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { describe, expect, test } from "vitest";

import { assemble } from "@/lib/riscv/assemble";
import { createDevices, type Devices, frameCount } from "@/lib/riscv/devices";
import { loadDoom } from "@/lib/riscv/doom";
import {
  createMachine,
  type Machine,
  run,
  stepMachine,
} from "@/lib/riscv/emulator";
import { createFastRunner } from "@/lib/riscv/fast";
import {
  consoleText,
  expectedText,
  loadProgram,
  programNames,
} from "@/lib/riscv/programs";
import { randomProgram } from "@/lib/riscv/random";

const wad = () => gunzipSync(readFileSync("public/doom/freedoom1.wad.gz"));

function copy(machine: Machine, devices?: Devices) {
  const twin = createMachine(machine.memory.slice(), machine.pc, devices);
  twin.registers.set(machine.registers);
  twin.count = machine.count;
  return twin;
}

function same(fast: Machine, reference: Machine, where: string) {
  expect(fast.pc, `pc ${where}`).toBe(reference.pc);
  expect(fast.count, `count ${where}`).toBe(reference.count);
  expect(fast.halted, `halted ${where}`).toBe(reference.halted);
  expect(Array.from(fast.registers), `registers ${where}`).toEqual(
    Array.from(reference.registers),
  );
}

// Runs the two side by side in chunks of varying length, so blocks get cut
// at limits too, comparing their state after each chunk and memory at the
// end.
function lockstep(fast: Machine, reference: Machine, total: number) {
  const runner = createFastRunner(fast);
  let seed = 5;
  let ran = 0;
  while (ran < total && !reference.halted) {
    seed = (Math.imul(seed, 1103515245) + 12345) | 0;
    const chunk = 1 + ((seed >>> 8) % 3000);
    const fastRan = runner(chunk);
    let referenceRan = 0;
    while (referenceRan < chunk && stepMachine(reference)) referenceRan++;
    expect(fastRan, `ran after ${ran}`).toBe(referenceRan);
    same(fast, reference, `after ${ran + fastRan}`);
    ran += fastRan;
  }
  expect(Buffer.from(fast.memory).equals(Buffer.from(reference.memory))).toBe(
    true,
  );
  return ran;
}

function pair(memory: Uint8Array) {
  return [
    createMachine(memory.slice()),
    createMachine(memory.slice()),
  ] as const;
}

describe("fast runner", () => {
  test.each(programNames("rv32ui"))("passes rv32ui %s", (name) => {
    const [fast, reference] = pair(loadProgram("rv32ui", name));
    lockstep(fast, reference, 100_000);
    expect(fast.halted).toBe(true);
    expect(fast.registers[3]).toBe(1);
  });

  test.each(programNames("c"))("prints what %s prints natively", (name) => {
    const machine = createMachine(loadProgram("c", name));
    createFastRunner(machine)(5_000_000);
    expect(machine.halted).toBe(true);
    expect(consoleText(machine.memory)).toBe(expectedText(name));
    const [fast, reference] = pair(loadProgram("c", name));
    lockstep(fast, reference, 5_000_000);
  });

  test("reads the timer and draws the square like the reference", () => {
    const memory = loadProgram("screen", "square");
    const fast = createMachine(memory.slice(), 0, createDevices());
    const reference = createMachine(memory.slice(), 0, createDevices());
    lockstep(fast, reference, 300_000);
    expect(frameCount(fast.devices ?? createDevices())).toBeGreaterThan(100);
    expect(fast.devices?.io).toEqual(reference.devices?.io);
  });

  test("matches the reference on random programs", () => {
    for (let seed = 1; seed <= 30; seed++) {
      const { memory } = assemble(randomProgram(seed, 400), 4096);
      const [fast, reference] = pair(memory);
      expect(lockstep(fast, reference, 50_000)).toBeGreaterThan(300);
    }
  });

  test("multiplies like the reference", () => {
    const lines = ["li t0, 0x7fffffff", "li t1, -3", "li t2, 0x89abcdef"];
    for (const op of ["mul", "mulh", "mulhsu", "mulhu"])
      for (const [a, b] of [
        ["t0", "t1"],
        ["t1", "t2"],
        ["t2", "t2"],
      ])
        lines.push(`${op} a0, ${a}, ${b}`, "add a1, a1, a0", "xor a2, a2, a0");
    const { memory } = assemble(`${lines.join("\n")}\n ecall`, 4096);
    const [fast, reference] = pair(memory);
    lockstep(fast, reference, 1000);
  });

  test("runs code a store has just written", () => {
    const { memory } = assemble(
      `
      li a0, 0
      li t0, 0
      la t1, slot
    again:
      jal ra, slot
      addi t0, t0, 1
      li t3, 0x00150513
      sw t3, 0(t1)
      li t4, 3
      blt t0, t4, again
      ecall
    slot:
      addi a0, a0, 7
      jalr x0, 0(ra)
    `,
      4096,
    );
    const [fast, reference] = pair(memory);
    lockstep(fast, reference, 1000);
    expect(fast.registers[10]).toBe(7 + 1 + 1);
  });

  test("forgets compiled code that a store near a limit overwrites", () => {
    const { memory } = assemble(
      `
      li a0, 0
      la t1, slot
      jal ra, slot
      li t3, 0x00150513
      sw t3, 0(t1)
      jal ra, slot
      ecall
    slot:
      addi a0, a0, 7
      jalr x0, 0(ra)
    `,
      4096,
    );
    const [fast, reference] = pair(memory);
    const runner = createFastRunner(fast);
    const beforeStore = 8;
    expect(runner(beforeStore)).toBe(beforeStore);
    expect(runner(1)).toBe(1);
    runner(100);
    run(reference, 100);
    same(fast, reference, "at the end");
    expect(fast.registers[10]).toBe(8);
  });

  test.each([
    ["a misaligned load", "li t0, 2\n lw a0, 0(t0)"],
    ["a misaligned jump", "li t0, 6\n jalr x0, 0(t0)"],
    ["a load outside memory", "li t0, 0x8000\n lw a0, 0(t0)"],
    ["a word that isn't an instruction", "li t0, 1\n .word 0"],
  ])("throws where the reference does on %s", (_, source) => {
    const { memory } = assemble(`li a1, 5\n${source}\n ecall`, 4096);
    const [fast, reference] = pair(memory);
    let message = "";
    try {
      run(reference, 100);
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).not.toBe("");
    expect(() => createFastRunner(fast)(100)).toThrow(message);
    same(fast, reference, "at the fault");
  });

  test("runs Doom's first and drawing instructions like the reference", () => {
    const program = readFileSync("programs/bin/doom/doom.bin");
    const memory = loadDoom(program, wad(), "freedoom1.wad");
    const [fast, reference] = [
      createMachine(memory.slice(), 0, createDevices()),
      createMachine(memory, 0, createDevices()),
    ];
    lockstep(fast, reference, 2_000_000);

    const ahead = createMachine(
      loadDoom(program, wad(), "freedoom1.wad"),
      0,
      createDevices(),
    );
    const devices = ahead.devices;
    if (!devices) throw new Error("No devices.");
    const runner = createFastRunner(ahead);
    while (frameCount(devices) < 3) runner(100_000);
    const twin = (twinned: Machine) => {
      const io = createDevices();
      io.io.set(devices.io);
      return copy(twinned, io);
    };
    lockstep(twin(ahead), twin(ahead), 2_000_000);
  }, 120_000);
});
