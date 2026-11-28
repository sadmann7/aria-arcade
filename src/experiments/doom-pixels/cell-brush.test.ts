import { expect, it } from "vitest";

import { packCells } from "./cell-brush";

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
