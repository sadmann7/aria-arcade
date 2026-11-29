"use client";

import { createParts } from "@ui-sdk/react/primitive";

import { pixelGrid } from "./pixel-grid";

const {
  Root: PixelGridRoot,
  Row: PixelGridRow,
  Canvas: PixelGridCanvas,
  Cell: PixelGridCell,
  Range: PixelGridRange,
} = createParts(pixelGrid, {
  root: "div",
  canvas: "canvas",
  range: "div",
  row: "div",
  cell: "div",
});

export {
  PixelGridCanvas,
  PixelGridCell,
  PixelGridRange,
  PixelGridRoot,
  PixelGridRow,
};
