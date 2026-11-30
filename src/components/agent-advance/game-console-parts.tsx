"use client";

import { createParts } from "@ui-sdk/react/primitive";

import { gameConsole } from "./game-console";

const { Root: GameConsoleRoot, Screen: GameConsoleScreen } = createParts(
  gameConsole,
  { root: "div", screen: "canvas" },
);

export { GameConsoleRoot, GameConsoleScreen };
