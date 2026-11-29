import { describe, expect, test } from "vitest";

import {
  buildArrangement,
  computeStepMeters,
  findPresetByPattern,
  getPreset,
  stepDurationMs,
} from "./engine";

describe("chiptune daw engine", () => {
  test("computes sixteenth-note step duration from BPM", () => {
    expect(stepDurationMs(120)).toBe(125);
    expect(stepDurationMs(150)).toBe(100);
  });

  test("groups adjacent active steps into clips in the arrangement waterfall", () => {
    const arrangement = buildArrangement(
      {
        kick: ["step-1", "step-2", "step-5"],
        snare: ["step-5"],
        hihat: [],
        lead: ["step-1", "step-2", "step-3"],
      },
      120,
      [1, 8],
    );

    expect(arrangement.totalDuration).toBe(2000);
    const loopItem = arrangement.items[0];
    expect(loopItem?.start).toBe(0);
    expect(loopItem?.duration).toBe(1000);

    const drumBus = arrangement.items[1];
    const kickTrack = drumBus?.children?.[0];
    expect(kickTrack?.children).toHaveLength(2);
    expect(kickTrack?.children?.[0]?.duration).toBe(250);
    expect(kickTrack?.children?.[1]?.start).toBe(500);
  });

  test("computes zero VU levels when muted and nonzero on active hits", () => {
    const preset = getPreset("arcade-boss");
    expect(preset).toBeDefined();
    if (!preset) return;
    expect(computeStepMeters(0, preset.pattern, 80, true)).toEqual({
      masterLeft: 0,
      masterRight: 0,
      drumBus: 0,
      synthBus: 0,
    });
    const active = computeStepMeters(0, preset.pattern, 80, false);
    expect(active.drumBus).toBeGreaterThan(0);
    expect(active.synthBus).toBeGreaterThan(0);
    expect(active.masterLeft).toBeGreaterThan(0);
  });

  test("matches a pattern to its preset regardless of step order", () => {
    const preset = getPreset("neon-funk");
    if (!preset) throw new Error("Neon Funk preset is missing.");
    const neonFunk = preset.pattern;
    expect(
      findPresetByPattern({ ...neonFunk, kick: neonFunk.kick.toReversed() })
        ?.value,
    ).toBe("neon-funk");
    expect(
      findPresetByPattern({ ...neonFunk, kick: ["step-2"] }),
    ).toBeUndefined();
  });
});
