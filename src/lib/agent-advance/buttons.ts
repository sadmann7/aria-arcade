export const buttons = [
  "Up",
  "Down",
  "Left",
  "Right",
  "A",
  "B",
  "L",
  "R",
  "Start",
  "Select",
] as const;

export type GbaButton = (typeof buttons)[number];

const keypadBits: Record<GbaButton, number> = {
  A: 0,
  B: 1,
  Select: 2,
  Start: 3,
  Right: 4,
  Left: 5,
  Up: 6,
  Down: 7,
  R: 8,
  L: 9,
};

const keyButtons: Record<string, GbaButton> = {
  ArrowUp: "Up",
  ArrowDown: "Down",
  ArrowLeft: "Left",
  ArrowRight: "Right",
  z: "A",
  x: "B",
  a: "L",
  s: "R",
  Enter: "Start",
  Backspace: "Select",
};

export function isButton(name: unknown): name is GbaButton {
  return buttons.some((button) => button === name);
}

export function findButton(name: string) {
  const lower = name.trim().toLowerCase();
  return buttons.find((button) => button.toLowerCase() === lower) ?? null;
}

export function buttonForKey(key: string) {
  return keyButtons[key.length === 1 ? key.toLowerCase() : key] ?? null;
}

export function keypadMask(held: Iterable<GbaButton>) {
  let mask = 0;
  for (const button of held) mask |= 1 << keypadBits[button];
  return mask;
}
