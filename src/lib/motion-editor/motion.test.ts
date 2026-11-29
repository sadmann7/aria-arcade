import { describe, expect, test } from "vitest";

import {
  cameraViewBox,
  evaluateLayerAt,
  evaluateSpan,
  INITIAL_LAYERS,
  layersToWaterfall,
} from "./motion";

describe("motion editor keyframe evaluator", () => {
  test("evaluates eased span progress at boundaries and midpoint", () => {
    expect(evaluateSpan(400, 1000, "linear", 200)).toBe(0);
    expect(evaluateSpan(400, 1000, "linear", 900)).toBeCloseTo(0.5, 4);
    expect(evaluateSpan(400, 1000, "linear", 1800)).toBe(1);
    expect(evaluateSpan(0, 1000, "ease-out-expo", 500)).toBeGreaterThan(0.9);
  });

  test("computes layer transforms and waterfall hierarchy", () => {
    const ring = INITIAL_LAYERS[0];
    expect(ring).toBeDefined();
    if (!ring) return;

    const mid = evaluateLayerAt(ring, 1800);
    expect(mid.rotateDeg).toBeCloseTo(180, 1);
    expect(mid.scale).toBeGreaterThan(0.72);

    const model = layersToWaterfall(INITIAL_LAYERS);
    expect(model.items).toHaveLength(3);
    expect(model.items[0]?.children).toHaveLength(2);
    expect(model.easingById["span-prism-slide"]).toBe("elastic-snap");
  });

  test("converts camera crop into a valid SVG viewBox string", () => {
    expect(
      cameraViewBox({
        x: 40.4,
        y: 20.6,
        width: 480,
        height: 270,
        rotation: 0,
        flipX: false,
        flipY: false,
      }),
    ).toBe("40 21 480 270");
  });
});
