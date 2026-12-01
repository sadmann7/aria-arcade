// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";

let starts = 0;
let contexts = 0;
let now = 0;

function param() {
  return {
    value: 0,
    setValueAtTime() {},
    linearRampToValueAtTime() {},
    exponentialRampToValueAtTime() {},
  };
}

function node() {
  return {
    type: "",
    buffer: null,
    gain: param(),
    frequency: param(),
    connect() {},
    start() {
      starts++;
    },
    stop() {},
  };
}

function FakeAudioContext() {
  contexts++;
  return {
    state: "running",
    currentTime: 0,
    sampleRate: 8000,
    destination: node(),
    createGain: node,
    createOscillator: node,
    createBiquadFilter: node,
    createBufferSource: node,
    createBuffer: () => ({ getChannelData: () => new Float32Array(400) }),
  };
}

async function load() {
  vi.resetModules();
  return import("./shelf-sounds");
}

beforeEach(() => {
  starts = 0;
  contexts = 0;
  now = 1000;
  vi.stubGlobal("AudioContext", FakeAudioContext);
  vi.spyOn(performance, "now").mockImplementation(() => now);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function played(
  sounds: typeof import("./shelf-sounds"),
  sound: "move" | "select" | "launch" | "back",
) {
  const before = starts;
  sounds.playShelfSound(sound);
  return starts > before;
}

it("plays without any setting once the page has had a gesture", async () => {
  const sounds = await load();
  expect(played(sounds, "launch")).toBe(true);
  expect(contexts).toBe(1);
});

it("waits for the first click or key press before making a sound", async () => {
  vi.stubGlobal("navigator", { userActivation: { hasBeenActive: false } });
  const sounds = await load();
  sounds.playShelfSound("move");
  sounds.playShelfSound("launch");
  expect(contexts).toBe(0);
});

it("plays one move at most every 120ms while an arrow key is held", async () => {
  const sounds = await load();
  let moves = 0;
  for (let repeat = 0; repeat < 30; repeat++) {
    if (played(sounds, "move")) moves++;
    now += 33;
  }
  expect(moves).toBe(8);
});

it("keeps the restored cartridge's focus from blipping over the eject", async () => {
  const sounds = await load();
  expect(played(sounds, "back")).toBe(true);
  now += 50;
  expect(played(sounds, "select")).toBe(false);
  now += 300;
  expect(played(sounds, "select")).toBe(true);
});
