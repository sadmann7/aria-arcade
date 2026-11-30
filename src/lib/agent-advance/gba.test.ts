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

function press(gba: ReturnType<typeof boot>, button: GbaButton, times = 1) {
  for (let time = 0; time < times; time += 1) {
    gba.setHeld([button]);
    run(gba, 6);
    gba.setHeld([]);
    run(gba, 30);
  }
}

const toCity: [GbaButton, number?][] = [
  ["Start"],
  ["Down"],
  ["A"],
  ["Right", 2],
  ["A"],
  ["Down"],
  ["Left", 2],
  ["A"],
  ["Up"],
  ["A"],
  ["Down"],
  ["Right", 9],
  ["A"],
  ["Up"],
  ["Left", 6],
  ["A"],
  ["Right"],
  ["A"],
  ["Down", 4],
  ["Right"],
  ["Down", 3],
  ["Right", 17],
  ["Down", 4],
  ["Right"],
  ["A"],
  ["B"],
  ["Right", 20],
  ["A"],
  ["Up"],
  ["A"],
  ["Up", 5],
  ["A"],
];

it("boots µCity Advance to its menu and reads the menu as text", () => {
  const gba = boot();
  run(gba, 400);
  press(gba, "Start");
  run(gba, 300);

  const text = readScreenText(gba.read16, gba.scrollOf);
  expect(text).toContain("Load Saved Game");
  expect(text).toContain("Random Map");
  expect(text).toContain("Credits");
  expect(gba.frame).toBe(736);
  expect(gba.pixels()).toHaveLength(screenWidth * screenHeight * 4);
}, 20_000);

it("skips the title logo, whose tiles happen to fall in the font's range", () => {
  const gba = boot();
  run(gba, 300);

  expect(readScreenText(gba.read16, gba.scrollOf)).not.toMatch(
    /[<>@[\]^_{|}~]/,
  );
}, 20_000);

it("follows the menu cursor as the player moves it", () => {
  const gba = boot();
  run(gba, 400);
  press(gba, "Start");
  run(gba, 300);
  press(gba, "Down");

  expect(readScreenText(gba.read16, gba.scrollOf)).toMatch(/• Random Map/);
}, 20_000);

it("draws a new city's map in 256 colors and reads its status bar", () => {
  const gba = boot();
  run(gba, 250);
  for (const [button, times] of toCity) press(gba, button, times);
  run(gba, 2100);
  press(gba, "Down", 2);
  press(gba, "A");
  run(gba, 300);

  const text = readScreenText(gba.read16, gba.scrollOf);
  expect(text).toMatch(/Funds:\s+20000/);
  expect(text).toMatch(/Date:\s+\w+ 1950/);
  const pixels = gba.pixels();
  let green = 0;
  for (let index = 0; index < pixels.length; index += 4) {
    const red = pixels[index] ?? 0;
    const greenValue = pixels[index + 1] ?? 0;
    if (greenValue > red * 1.5) green += 1;
  }
  expect(green / (screenWidth * screenHeight)).toBeGreaterThan(0.5);

  press(gba, "A");
  const popup = readScreenText(gba.read16, gba.scrollOf);
  expect(popup).toMatch(/Field|Forest|Water/);
  expect(popup).not.toContain("Funds");
}, 60_000);

it("refuses a file that isn't a GBA game", () => {
  expect(() =>
    createGba(load("public/agent-advance/bios.bin"), new ArrayBuffer(1024)),
  ).toThrow("isn't a GBA game");
});
