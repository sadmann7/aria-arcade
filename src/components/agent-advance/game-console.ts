import { definePrimitive } from "@ui-sdk/core";

import {
  buttonForKey,
  buttons,
  findButton,
  type GbaButton,
} from "@/lib/agent-advance/buttons";
import { screenHeight, screenWidth } from "@/lib/agent-advance/gba";

const maxFrames = 600;

interface GameConsoleOptions {
  value?: string;
  frame?: number;
  holdFrames?: number;
  onPress?: (buttons: GbaButton[], frames: number) => Promise<unknown>;
  onWait?: (frames: number) => Promise<unknown>;
  onKey?: (button: GbaButton, isDown: boolean) => void;
}

interface GameConsoleState {
  value: string;
  frame: number;
}

function toButtons(input: unknown) {
  const names = Array.isArray(input) ? input : [input];
  return names.map((name) => {
    const button = typeof name === "string" ? findButton(name) : null;
    if (!button) {
      throw new Error(
        `No button "${String(name)}". Buttons: ${buttons.join(", ")}.`,
      );
    }
    return button;
  });
}

function toFrames(input: unknown, fallback: number) {
  if (input === undefined) return fallback;
  if (typeof input !== "number" || !Number.isInteger(input) || input < 1) {
    throw new Error("Frames must be a whole number of 1 or more.");
  }
  if (input > maxFrames) {
    throw new Error(`Frames can be at most ${maxFrames}, which is 10 seconds.`);
  }
  return input;
}

export const gameConsole = definePrimitive({
  name: "game-console",
  options: {
    value: "string",
    frame: "number",
    holdFrames: "number",
    onPress: "action",
    onWait: "action",
    onKey: "callback",
  },
  controlled: ["value"],
  state: (options: GameConsoleOptions): GameConsoleState => ({
    value: options.value ?? "",
    frame: options.frame ?? 0,
  }),
  sync: (options) => ({
    value: options.value ?? "",
    frame: options.frame ?? 0,
  }),
  api: (context) => ({
    pressButton: (button: unknown, frames?: unknown) => {
      const { onPress, holdFrames = 6 } = context.options();
      return onPress?.(toButtons(button), toFrames(frames, holdFrames));
    },
    wait: (frames?: unknown) =>
      context.options().onWait?.(toFrames(frames, 60)),
    key: (event: KeyboardEvent, isDown: boolean) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      const button = buttonForKey(event.key);
      if (!button) return;
      event.preventDefault();
      if (isDown && event.repeat) return;
      context.options().onKey?.(button, isDown);
    },
  }),
  slots: (slot) => ({
    root: slot({
      role: "application",
      keys: {
        none: "Arrow keys, Z, X, A, S, Enter and Backspace press the console's buttons.",
      },
      attrs: () => ({
        tabindex: "0",
        "aria-roledescription": "game console",
      }),
      on: {
        keydown: (event, { el, api }) => {
          if (event.target === el) api.key(event, true);
        },
        keyup: (event, { api }) => api.key(event, false),
      },
    }),
    screen: slot({
      attrs: () => ({
        "aria-hidden": "true",
        width: String(screenWidth),
        height: String(screenHeight),
      }),
    }),
  }),
  agent: { actions: ["pressButton", "wait"] },
});
