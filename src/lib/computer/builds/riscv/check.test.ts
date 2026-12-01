import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { describe, expect, test } from "vitest";

import { createDevices, frameCount, keys } from "@/lib/computer/riscv/devices";
import { loadDoom } from "@/lib/computer/riscv/doom";
import { createMachine, type Machine } from "@/lib/computer/riscv/emulator";
import { createFastRunner } from "@/lib/computer/riscv/fast";
import { loadProgram } from "@/lib/computer/riscv/programs";

import { createSliceChecker, type Slice, takeSlice } from "./check";
import { createComputer } from "./computer";

function check(slice: Slice | undefined) {
  if (!slice) throw new Error("No slice.");
  const checker = createSliceChecker();
  checker.load(slice);
  for (;;) {
    const found = checker.work(1_000);
    if (found !== undefined) return found;
  }
}

function slices(machine: Machine, count: number, size: number) {
  const runner = createFastRunner(machine);
  const found: string[] = [];
  for (let slice = 0; slice < count; slice++) {
    runner(size * 3);
    found.push(check(takeSlice(machine, size, (most) => runner(most))));
  }
  return found;
}

describe("checking the emulator on the gates", () => {
  test("re-runs slices of the square and finds them equal", () => {
    const machine = createMachine(
      loadProgram("screen", "square"),
      0,
      createDevices(),
    );
    expect(slices(machine, 5, 500)).toEqual(["", "", "", "", ""]);
  }, 30_000);

  test("says where the emulator went wrong", () => {
    const machine = createMachine(
      loadProgram("zmmul", "runtime"),
      0,
      createDevices(),
    );
    const runner = createFastRunner(machine);
    runner(5_000);
    const slice = takeSlice(machine, 200, (most) => {
      const ran = runner(most);
      machine.registers[9] = (machine.registers[9] ?? 0) ^ 4;
      return ran;
    });
    expect(check(slice)).toMatch(/^x9 is 0x[0-9a-f]{8} on the gates/);
  });

  test("takes no slice that a halt cuts short", () => {
    const machine = createMachine(loadProgram("c", "hello"));
    const runner = createFastRunner(machine);
    expect(takeSlice(machine, 1_000_000, (most) => runner(most))).toBe(
      undefined,
    );
    expect(machine.halted).toBe(true);
  });

  test("re-runs slices of Doom and finds them equal", () => {
    const machine = createMachine(
      loadDoom(
        readFileSync("src/lib/computer/programs/doom/bin/doom.bin"),
        gunzipSync(readFileSync("public/computer/doom/freedoom1.wad.gz")),
        "freedoom1.wad",
      ),
      0,
      createDevices(),
    );
    const runner = createFastRunner(machine);
    while (frameCount(machine.devices ?? createDevices()) < 3) runner(100_000);
    expect(slices(machine, 3, 2_000)).toEqual(["", "", ""]);
  }, 60_000);

  test("one checker goes on across programs, mismatches and a stopped core", () => {
    const checker = createSliceChecker();
    const run = (slice: Slice | undefined) => {
      if (!slice) throw new Error("No slice.");
      checker.load(slice);
      for (;;) {
        const found = checker.work(1_000);
        if (found !== undefined) return found;
      }
    };
    const square = createMachine(
      loadProgram("screen", "square"),
      0,
      createDevices(),
    );
    const squareRunner = createFastRunner(square);
    squareRunner(3_000);
    expect(run(takeSlice(square, 300, (most) => squareRunner(most)))).toBe("");

    const doom = createMachine(
      loadDoom(
        readFileSync("src/lib/computer/programs/doom/bin/doom.bin"),
        gunzipSync(readFileSync("public/computer/doom/freedoom1.wad.gz")),
        "freedoom1.wad",
      ),
      0,
      createDevices(),
    );
    const doomRunner = createFastRunner(doom);
    doomRunner(200_000);
    expect(run(takeSlice(doom, 300, (most) => doomRunner(most)))).toBe("");

    const wrong = takeSlice(square, 300, (most) => {
      const ran = squareRunner(most);
      square.registers[5] = (square.registers[5] ?? 0) + 1;
      return ran;
    });
    expect(run(wrong)).toMatch(/^x5 /);

    const hello = createMachine(loadProgram("c", "hello"));
    const helloRunner = createFastRunner(hello);
    helloRunner(200);
    const past = takeSlice(hello, 10, (most) => helloRunner(most));
    if (!past) throw new Error("No slice.");
    const stopped = { ...past, end: { ...past.end, count: 1_000_000 } };
    expect(run(stopped)).toMatch(/^the gates ran/);
    squareRunner(1_000);
    expect(run(takeSlice(square, 300, (most) => squareRunner(most)))).toBe("");
  }, 60_000);

  test("cuts slices from a running computer that check out", () => {
    const computer = createComputer({
      memory: loadProgram("screen", "square"),
      cpu: "emulator",
      rate: 100_000,
      onFrame: () => {},
    });
    computer.run(1_000, 10);
    const before = computer.count();
    const slice = computer.takeSlice();
    expect(computer.count()).toBe(before + 2_000);
    expect(check(slice)).toBe("");
    computer.switchTo("gates");
    expect(computer.takeSlice()).toBe(undefined);
    computer.switchTo("emulator");
    computer.pressKey(keys.Escape, true);
    computer.run(1_000, 100);
    expect(computer.halted()).toBe(true);
    expect(computer.takeSlice()).toBe(undefined);
  }, 60_000);
});
