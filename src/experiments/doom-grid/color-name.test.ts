import { describe, expect, it } from "vitest";

import { colorName } from "./color-name";

describe("colorName", () => {
  it.each([
    [0x000000, "black"],
    [0x101010, "black"],
    [0x383838, "dark grey"],
    [0x808080, "grey"],
    [0xc0c0c0, "light grey"],
    [0xffffff, "white"],
    [0xff0000, "red"],
    [0x800000, "red"],
    [0x400000, "dark red"],
    [0xff8000, "orange"],
    [0xffff00, "yellow"],
    [0x302810, "dark brown"],
    [0x6b4a20, "brown"],
    [0x00c000, "green"],
    [0x0000ff, "blue"],
    [0xa0a0ff, "light blue"],
    [0x8000ff, "purple"],
    [0xff5fa2, "pink"],
  ])("names %s as %s", (color, name) => {
    expect(colorName(color)).toBe(name);
  });
});
