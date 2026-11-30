import { readFileSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { describe, expect, test } from "vitest";

import {
  createDevices,
  type Devices,
  drawScreen,
  screenHeight,
  screenOffset,
  screenWidth,
} from "@/lib/computer/riscv/devices";
import { loadDoom } from "@/lib/computer/riscv/doom";
import { createMachine } from "@/lib/computer/riscv/emulator";
import { createFastRunner } from "@/lib/computer/riscv/fast";

import { handToGates } from "./handoff";
import { createGateMachine } from "./machine";

interface Shown {
  count: number;
  screen: Uint8Array;
}

// Keeps each frame the program presents, with the instructions retired
// before it.
function recorder(count: () => number) {
  const frames: Shown[] = [];
  const devices: Devices = createDevices(() =>
    frames.push({
      count: count(),
      screen: devices.io.slice(
        screenOffset,
        screenOffset + screenWidth * screenHeight,
      ),
    }),
  );
  return { devices, frames };
}

// Minutes on the gates, so it runs only when GATES_FRAME names the frame to
// hand over after. GATES_ARGUMENTS starts Doom with arguments, and GATES_SAVE
// writes the gates' frame there as RGBA.
describe.runIf(process.env.GATES_FRAME)("doom on the gates", () => {
  test("draws the next frame pixel for pixel as the emulator does", () => {
    const after = Number(process.env.GATES_FRAME);
    const emulated = recorder(() => machine.count);
    const machine = createMachine(
      loadDoom(
        readFileSync("src/lib/computer/programs/doom/bin/doom.bin"),
        gunzipSync(readFileSync("public/computer/doom/freedoom1.wad.gz")),
        "freedoom1.wad",
        process.env.GATES_ARGUMENTS ?? "",
      ),
      0,
      emulated.devices,
    );
    const runner = createFastRunner(machine);
    while (emulated.frames.length < after) runner(10_000);

    const drawn = recorder(() => gates.count());
    drawn.devices.io.set(emulated.devices.io);
    const gates = createGateMachine(
      new Uint8Array(machine.memory.length),
      "cycles",
      drawn.devices,
    );
    handToGates(machine, gates);
    const handed = machine.count;
    const start = performance.now();
    while (drawn.frames.length < 1) gates.stepInstruction();
    const seconds = (performance.now() - start) / 1000;
    while (emulated.frames.length < after + 1) runner(10_000);

    const expected = emulated.frames[after];
    const actual = drawn.frames[0];
    const { cycles } = gates.stats();
    console.log(
      `Frame ${after + 1} on the gates: ${(actual?.count ?? 0) - handed} instructions and ${cycles} cycles in ${seconds.toFixed(0)} s, ${Math.round(cycles / seconds)} cycles a second.`,
    );
    if (process.env.GATES_SAVE && actual) {
      const pixels = new Uint8ClampedArray(screenWidth * screenHeight * 4);
      const shown = createDevices();
      shown.io.set(drawn.devices.io);
      shown.io.set(actual.screen, screenOffset);
      drawScreen(shown, pixels);
      writeFileSync(process.env.GATES_SAVE, pixels);
    }
    expect(actual?.count).toBe(expected?.count);
    expect(
      Buffer.from(actual?.screen ?? []).equals(
        Buffer.from(expected?.screen ?? []),
      ),
    ).toBe(true);
  }, 7_200_000);
});
