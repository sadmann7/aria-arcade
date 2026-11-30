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
  window.localStorage.clear();
  vi.stubGlobal("AudioContext", FakeAudioContext);
  vi.spyOn(performance, "now").mockImplementation(() => now);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("stays silent until sound is turned on", async () => {
  const sounds = await load();
  expect(sounds.isSoundOn()).toBe(false);
  sounds.playShelfSound("move");
  sounds.playShelfSound("launch");
  expect(contexts).toBe(0);

  sounds.setSoundOn(true);
  sounds.playShelfSound("move");
  expect(contexts).toBe(1);
  expect(starts).toBeGreaterThan(0);
});

it("remembers the choice between visits", async () => {
  (await load()).setSoundOn(true);
  expect((await load()).isSoundOn()).toBe(true);
  (await load()).setSoundOn(false);
  expect((await load()).isSoundOn()).toBe(false);
});

it("tells subscribers when sound is turned on or off", async () => {
  const sounds = await load();
  const listener = vi.fn();
  const unsubscribe = sounds.subscribeSound(listener);
  sounds.setSoundOn(true);
  expect(listener).toHaveBeenCalledOnce();
  unsubscribe();
  sounds.setSoundOn(false);
  expect(listener).toHaveBeenCalledOnce();
});

it("plays one move at most every 120ms while an arrow key is held", async () => {
  const sounds = await load();
  sounds.setSoundOn(true);
  let moves = 0;
  for (let repeat = 0; repeat < 30; repeat++) {
    const before = starts;
    sounds.playShelfSound("move");
    if (starts > before) moves++;
    now += 33;
  }
  expect(moves).toBe(8);
});

it("ejects only when coming back from a launch", async () => {
  const sounds = await load();
  expect(sounds.takeLaunched()).toBe(false);
  sounds.playShelfSound("launch");
  expect(sounds.takeLaunched()).toBe(true);
  expect(sounds.takeLaunched()).toBe(false);
});
