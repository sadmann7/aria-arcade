import { describe, expect, test } from "vitest";

import {
  compileShaderPipeline,
  DEFAULT_CROP,
  SHADER_PRESETS,
} from "./pipeline";

describe("shader studio pipeline compiler", () => {
  test("compiles CSS filters and active directives from passes and code", () => {
    const preset = SHADER_PRESETS[0];
    expect(preset).toBeDefined();
    if (!preset) return;

    const compiled = compileShaderPipeline(
      preset.uniforms,
      preset.enabledPasses,
      `${preset.code}\n/invert\n/noise`,
      DEFAULT_CROP,
      640,
      400,
    );

    expect(compiled.filterCss).toContain("contrast(128%)");
    expect(compiled.filterCss).toContain("invert(0.88)");
    expect(compiled.hasScanlines).toBe(true);
    expect(compiled.hasVignette).toBe(true);
    expect(compiled.hasNoise).toBe(true);
    expect(compiled.uv).toEqual({ u0: 0.1, v0: 0.1, u1: 0.9, v1: 0.9 });
  });

  test("clamps UV coordinates within unit range", () => {
    const compiled = compileShaderPipeline(
      {
        primaryColor: "#ffffff",
        accentColor: "#000000",
        intensity: 50,
        blurPx: 0,
        contrastPct: 100,
        hueShiftDeg: 15,
      },
      [],
      "",
      {
        x: -20,
        y: 100,
        width: 800,
        height: 400,
        rotation: 0,
        flipX: false,
        flipY: false,
      },
      640,
      400,
    );

    expect(compiled.uv.u0).toBe(0);
    expect(compiled.uv.u1).toBe(1);
    expect(compiled.uv.v0).toBe(0.25);
    expect(compiled.uv.v1).toBe(1);
    expect(compiled.filterCss).toContain("hue-rotate(15deg)");
  });
});
