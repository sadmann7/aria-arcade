import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { describe, expect, test } from "vitest";

import {
  createDevices,
  keys,
  paletteOffset,
  pushKey,
  screenHeight,
  screenOffset,
  screenWidth,
} from "@/lib/riscv/devices";
import { doomConsole, loadDoom, textAt } from "@/lib/riscv/doom";
import { createMachine } from "@/lib/riscv/emulator";
import { createFastRunner } from "@/lib/riscv/fast";

const wad = () => gunzipSync(readFileSync("public/doom/freedoom1.wad.gz"));

function boot() {
  const memory = loadDoom(
    readFileSync("programs/bin/doom/doom.bin"),
    wad(),
    "freedoom1.wad",
  );
  const frames: number[] = [];
  const devices = createDevices(() => frames.push(machine.count));
  const machine = createMachine(memory, 0, devices);
  const runner = createFastRunner(machine);
  const until = (count: number) => {
    while (machine.count < count && !machine.halted)
      runner(count - machine.count);
  };
  const screen = () =>
    devices.io.slice(screenOffset, screenOffset + screenWidth * screenHeight);
  return { machine, devices, frames, until, screen };
}

describe("doom on the emulator", () => {
  test("boots Freedoom to its title screen", () => {
    const { machine, devices, frames, until, screen } = boot();
    until(80_000_000);
    expect(machine.halted).toBe(false);
    expect(frames.length).toBeGreaterThan(0);
    expect(frames[0]).toBeLessThan(60_000_000);
    const text = textAt(machine.memory, doomConsole);
    expect(text).toContain("Freedoom: Phase 1");
    expect(text).toContain("I_InitGraphics");
    expect(new Set(screen()).size).toBeGreaterThan(64);
    const palette = devices.io.slice(paletteOffset, paletteOffset + 1024);
    expect(palette.some(Boolean)).toBe(true);
  });

  test("opens its menu on Escape", () => {
    const plain = boot();
    const pressed = boot();
    plain.until(70_000_000);
    pressed.until(70_000_000);
    expect(pressed.screen()).toEqual(plain.screen());
    pushKey(pressed.devices, keys.Escape, true);
    pushKey(pressed.devices, keys.Escape, false);
    plain.until(80_000_000);
    pressed.until(80_000_000);
    expect(pressed.screen()).not.toEqual(plain.screen());
  });
});
