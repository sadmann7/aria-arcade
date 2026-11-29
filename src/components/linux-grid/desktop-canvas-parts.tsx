"use client";

import { createParts } from "@ui-sdk/react/primitive";

import { desktopCanvas } from "./desktop-canvas";

const {
  Root: DesktopCanvasRoot,
  World: DesktopCanvasWorld,
  Window: DesktopCanvasWindow,
  Titlebar: DesktopCanvasTitlebar,
  Handle: DesktopCanvasHandle,
} = createParts(desktopCanvas, {
  root: "div",
  world: "div",
  window: "div",
  titlebar: "div",
  handle: "button",
});

export {
  DesktopCanvasHandle,
  DesktopCanvasRoot,
  DesktopCanvasTitlebar,
  DesktopCanvasWindow,
  DesktopCanvasWorld,
};
