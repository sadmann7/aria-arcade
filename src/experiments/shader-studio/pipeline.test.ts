import { describe, expect, test } from "vitest";

import {
  compileShaderPipeline,
  DEFAULT_CROP,
  getTextureAsset,
  SHADER_PRESETS,
} from "./pipeline";

const texture = getTextureAsset("plasma-grid");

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
      texture,
    );

    expect(compiled.filterCss).toContain("contrast(128%)");
    expect(compiled.filterCss).toContain("invert(0.88)");
    expect(compiled.hasScanlines).toBe(true);
    expect(compiled.hasVignette).toBe(true);
    expect(compiled.hasNoise).toBe(true);
    expect(compiled.textureSrc).toBe(texture.src);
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
      texture,
    );

    expect(compiled.uv.u0).toBe(0);
    expect(compiled.uv.u1).toBe(1);
    expect(compiled.uv.v0).toBe(0.25);
    expect(compiled.uv.v1).toBe(1);
    expect(compiled.filterCss).toContain("hue-rotate(15deg)");
  });

  test("leaves tree-backed overlays to the pass tree, not the code", () => {
    const preset = SHADER_PRESETS[0];
    if (!preset) throw new Error("missing preset");
    const compiled = compileShaderPipeline(
      preset.uniforms,
      [],
      preset.code,
      DEFAULT_CROP,
      texture,
    );
    expect(preset.code).toContain("/scanlines");
    expect(compiled.hasScanlines).toBe(false);
    expect(compiled.hasVignette).toBe(false);
    expect(compiled.hasColorGrade).toBe(false);
  });

  test("measures UVs against the texture as it shows once turned", () => {
    const preset = SHADER_PRESETS[0];
    if (!preset) throw new Error("missing preset");
    const compiled = compileShaderPipeline(
      preset.uniforms,
      [],
      "",
      { x: 0, y: 320, width: 400, height: 320, rotation: 90 },
      texture,
    );
    expect(compiled.uv).toEqual({ u0: 0, v0: 0.5, u1: 1, v1: 1 });
    expect(compiled.textureSrc).toContain("rotate(90)");
  });
});
