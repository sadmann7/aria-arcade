import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

import type { GbaButton } from "./buttons";

import { createGba, screenHeight, screenWidth } from "./gba";
import { readScreenText } from "./screen-text";

function load(path: string) {
  const file = readFileSync(path);
  return file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
}

function boot() {
  return createGba(
    load("public/agent-advance/bios.bin"),
    load("public/agent-advance/ucity-advance.gba"),
  );
}

function run(gba: ReturnType<typeof boot>, frames: number) {
  for (let frame = 0; frame < frames; frame += 1) gba.advanceFrame();
}

function press(gba: ReturnType<typeof boot>, button: GbaButton) {
  gba.setHeld([button]);
  run(gba, 5);
  gba.setHeld([]);
  run(gba, 30);
}

it("boots µCity Advance to its menu and reads the menu as text", () => {
  const gba = boot();
  run(gba, 400);
  press(gba, "Start");
  run(gba, 300);

  const text = readScreenText(gba.read16);
  expect(text).toContain("Load Saved Game");
  expect(text).toContain("Random Map");
  expect(text).toContain("Credits");
  expect(gba.frame).toBe(735);
  expect(gba.pixels()).toHaveLength(screenWidth * screenHeight * 4);
}, 20_000);

it("follows the menu cursor as the player moves it", () => {
  const gba = boot();
  run(gba, 400);
  press(gba, "Start");
  run(gba, 300);
  press(gba, "Down");

  expect(readScreenText(gba.read16)).toMatch(/• Random Map/);
}, 20_000);

it("refuses a file that isn't a GBA game", () => {
  expect(() =>
    createGba(load("public/agent-advance/bios.bin"), new ArrayBuffer(1024)),
  ).toThrow("isn't a GBA game");
});
