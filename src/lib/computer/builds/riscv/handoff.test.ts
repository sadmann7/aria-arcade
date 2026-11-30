import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { describe, expect, test } from "vitest";

import { assemble } from "@/lib/computer/riscv/assemble";
import {
  createDevices,
  type Devices,
  frameCount,
  screenHeight,
  screenOffset,
  screenWidth,
} from "@/lib/computer/riscv/devices";
import { loadDoom } from "@/lib/computer/riscv/doom";
import {
  createMachine,
  hex,
  type Machine,
  stepMachine,
} from "@/lib/computer/riscv/emulator";
import { createFastRunner } from "@/lib/computer/riscv/fast";
import {
  consoleText,
  expectedText,
  loadProgram,
} from "@/lib/computer/riscv/programs";

import { handToEmulator, handToGates } from "./handoff";
import { createGateMachine, type Mode } from "./machine";

type GateMachine = ReturnType<typeof createGateMachine>;

function twinDevices(devices: Devices | undefined) {
  if (!devices) return undefined;
  const twin = createDevices();
  twin.io.set(devices.io);
  return twin;
}

// A copy of the emulator, to keep running where the other CPU took over.
function copyOf(machine: Machine) {
  const copy = createMachine(
    machine.memory.slice(),
    machine.pc,
    twinDevices(machine.devices),
  );
  copy.registers.set(machine.registers);
  copy.count = machine.count;
  return copy;
}

// Steps the gates and the emulator together, comparing the PC and every
// register after each instruction. Returns how many ran.
function together(gates: GateMachine, machine: Machine, limit: number) {
  let ran = 0;
  while (ran < limit) {
    const gateRan = gates.stepInstruction();
    const machineRan = stepMachine(machine);
    expect(gateRan, `ran after ${ran}`).toBe(machineRan);
    if (!machineRan) break;
    ran++;
    const where = `after ${ran} at ${hex(machine.pc)}`;
    expect(gates.pc(), `pc ${where}`).toBe(machine.pc);
    for (let register = 1; register < 32; register++)
      expect(gates.register(register), `x${register} ${where}`).toBe(
        machine.registers[register],
      );
  }
  expect(gates.count()).toBe(machine.count);
  return ran;
}

function gatesFor(machine: Machine, mode: Mode = "cycles") {
  return createGateMachine(
    new Uint8Array(machine.memory.length),
    mode,
    twinDevices(machine.devices),
  );
}

describe("handing a program between the emulator and the gates", () => {
  test("the gates finish a c program the emulator started", () => {
    const machine = createMachine(loadProgram("zmmul", "runtime"));
    for (let step = 0; step < 30_000; step++) stepMachine(machine);
    const stayed = copyOf(machine);
    const gates = gatesFor(machine);
    handToGates(machine, gates);
    expect(together(gates, stayed, 100_000)).toBeGreaterThan(5_000);
    expect(stayed.halted).toBe(true);
    expect(consoleText(gates.memory)).toBe(expectedText("runtime"));
    expect(gates.memory).toEqual(stayed.memory);
  }, 120_000);

  test("the emulator finishes a program the gates started", () => {
    const memory = loadProgram("zmmul", "libc");
    const gates = createGateMachine(memory.slice());
    for (let step = 0; step < 3_000; step++) gates.stepInstruction();
    const machine = createMachine(new Uint8Array(memory.length));
    handToEmulator(gates, machine);
    expect(machine.count).toBe(3_000);
    const reference = createMachine(memory.slice());
    for (let step = 0; step < 3_000; step++) stepMachine(reference);
    expect(machine.pc).toBe(reference.pc);
    expect(machine.registers).toEqual(reference.registers);
    createFastRunner(machine)(1_000_000);
    expect(machine.halted).toBe(true);
    expect(consoleText(machine.memory)).toBe(expectedText("libc"));
  }, 120_000);

  test("the gates in tick mode take over, again once they have run", () => {
    const { memory } = assemble(
      `
      li a0, 0
      li t0, 12
    loop:
      mul t1, t0, t0
      add a0, a0, t1
      addi t0, t0, -1
      bnez t0, loop
      li t2, 0x400
      sw a0, 0(t2)
      ecall
    `,
      4096,
    );
    const machine = createMachine(memory);
    for (let step = 0; step < 9; step++) stepMachine(machine);
    const stayed = copyOf(machine);
    const gates = gatesFor(machine, "ticks");
    handToGates(machine, gates);
    together(gates, stayed, 10);
    for (let step = 0; step < 7; step++) stepMachine(stayed);
    const after = copyOf(stayed);
    handToGates(stayed, gates);
    together(gates, after, 200);
    expect(after.registers[10]).toBe(650);
  }, 120_000);

  test("goes back and forth through a program", () => {
    const memory = loadProgram("zmmul", "hello");
    const reference = createMachine(memory.slice());
    while (stepMachine(reference)) {}
    const machine = createMachine(memory.slice());
    const gates = createGateMachine(memory.slice());
    let turns = 0;
    let finished: { count: number; memory: Uint8Array } | undefined;
    while (!finished) {
      for (let step = 0; step < 60 && stepMachine(machine); step++) {}
      if (machine.halted) {
        finished = { count: machine.count, memory: machine.memory };
        break;
      }
      handToGates(machine, gates);
      let running = true;
      for (let step = 0; step < 40 && running; step++)
        running = gates.stepInstruction();
      if (!running) finished = { count: gates.count(), memory: gates.memory };
      else handToEmulator(gates, machine);
      turns++;
    }
    expect(turns).toBeGreaterThan(2);
    expect(finished.count).toBe(reference.count);
    expect(consoleText(finished.memory)).toBe(expectedText("hello"));
  }, 120_000);

  test("only hands over at a fetch", () => {
    const machine = createMachine(loadProgram("c", "hello"));
    const gates = gatesFor(machine);
    gates.cycle();
    expect(gates.phase()).toBe("execute");
    expect(() => handToGates(machine, gates)).toThrow("isn't at a fetch");
    expect(() => handToEmulator(gates, machine)).toThrow("isn't at a fetch");
  });

  test("the gates take over Doom where the emulator has drawn a frame", () => {
    const machine = createMachine(
      loadDoom(
        readFileSync("src/lib/computer/programs/doom/bin/doom.bin"),
        gunzipSync(readFileSync("public/computer/doom/freedoom1.wad.gz")),
        "freedoom1.wad",
      ),
      0,
      createDevices(),
    );
    const devices = machine.devices;
    if (!devices) throw new Error("No devices.");
    const runner = createFastRunner(machine);
    while (frameCount(devices) < 3) runner(100_000);
    const stayed = copyOf(machine);
    const gates = gatesFor(machine);
    handToGates(machine, gates);
    expect(together(gates, stayed, 5_000)).toBe(5_000);

    const back = createMachine(
      new Uint8Array(machine.memory.length),
      0,
      twinDevices(stayed.devices),
    );
    handToEmulator(gates, back);
    expect(Buffer.from(back.memory).equals(Buffer.from(stayed.memory))).toBe(
      true,
    );
    const screen = (cpu: Machine) =>
      cpu.devices?.io.slice(
        screenOffset,
        screenOffset + screenWidth * screenHeight,
      );
    for (const cpu of [back, stayed]) {
      const run = createFastRunner(cpu);
      const frames = frameCount(cpu.devices ?? devices);
      while (frameCount(cpu.devices ?? devices) < frames + 2) run(100_000);
    }
    expect(back.count).toBe(stayed.count);
    expect(screen(back)).toEqual(screen(stayed));
  }, 120_000);
});
