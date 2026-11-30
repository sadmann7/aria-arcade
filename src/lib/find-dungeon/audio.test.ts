// @vitest-environment jsdom
import { afterEach, describe, expect, test, vi } from "vitest";

import { createDungeonAudio } from "./audio";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("createDungeonAudio", () => {
  test("handles rejected Web Audio resume and close promises without unhandled rejection", async () => {
    const resume = vi.fn(() => Promise.reject(new Error("autoplay blocked")));
    const close = vi.fn(() => Promise.reject(new Error("already closed")));
    const originalAudioContext = window.AudioContext;

    class StubAudioContext {
      state: AudioContextState = "suspended";
      currentTime = 0;
      destination = {};
      resume = resume;
      close = close;
      createOscillator() {
        return {
          type: "sine",
          frequency: {
            setValueAtTime: vi.fn(),
            exponentialRampToValueAtTime: vi.fn(),
          },
          connect: vi.fn(),
          start: vi.fn(),
          stop: vi.fn(),
        };
      }
      createGain() {
        return {
          gain: {
            setValueAtTime: vi.fn(),
            linearRampToValueAtTime: vi.fn(),
            exponentialRampToValueAtTime: vi.fn(),
          },
          connect: vi.fn(),
        };
      }
    }

    Object.defineProperty(window, "AudioContext", {
      configurable: true,
      writable: true,
      value: StubAudioContext,
    });

    try {
      const audio = createDungeonAudio();
      audio.playLocked();
      audio.dispose();
      await Promise.resolve();
      expect(resume).toHaveBeenCalled();
      expect(close).toHaveBeenCalledTimes(1);
    } finally {
      Object.defineProperty(window, "AudioContext", {
        configurable: true,
        writable: true,
        value: originalAudioContext,
      });
    }
  });
});
