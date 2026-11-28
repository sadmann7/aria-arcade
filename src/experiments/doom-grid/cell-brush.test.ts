import { expect, it } from "vitest";

import { isSoftwareRenderer, packCells } from "./cell-brush";

it("packs each changed cell as its position and color", () => {
  const colors = new Int32Array(8 * 4);
  colors[2] = 0x102030;
  colors[8 * 3 + 7] = 0xf8f8f8;
  const into = new ArrayBuffer(16);
  const bytes = packCells(colors, Int32Array.of(2, 8 * 3 + 7), 2, 8, into);
  expect(bytes).toBe(16);
  expect([...new Uint16Array(into, 0, 2)]).toEqual([2, 0]);
  expect([...new Uint8Array(into, 4, 4)]).toEqual([16, 32, 48, 255]);
  expect([...new Uint16Array(into, 8, 2)]).toEqual([7, 3]);
  expect([...new Uint8Array(into, 12, 4)]).toEqual([248, 248, 248, 255]);
});

it("treats software WebGL renderers as having no GPU", () => {
  for (const renderer of [
    "ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (LLVM 10.0.0) (0x0000C0DE)), SwiftShader driver)",
    "llvmpipe (LLVM 15.0.7, 256 bits)",
    "ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11 vs_5_0 ps_5_0, D3D11)",
  ]) {
    expect(isSoftwareRenderer(renderer)).toBe(true);
  }
  expect(
    isSoftwareRenderer(
      "ANGLE (Apple, ANGLE Metal Renderer: Apple M4 Max, Unspecified Version)",
    ),
  ).toBe(false);
});
