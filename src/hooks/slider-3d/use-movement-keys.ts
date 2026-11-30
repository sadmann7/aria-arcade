import { announce } from "@ui-sdk/core";
import * as React from "react";

const MOVE_SPEED = 2.9;
const STRAFE_SPEED = MOVE_SPEED * 0.85;
const TURN_SPEED = 2.05;
const MAX_STEP_SECONDS = 0.05;

const ARROW_KEYS = new Set(["arrowup", "arrowdown", "arrowleft", "arrowright"]);
const MOVE_KEYS = new Set([...ARROW_KEYS, "w", "a", "s", "d", "q", "e"]);
const SHORTCUT_KEYS = ["t", "r", "v", "m"] as const;

type ShortcutKey = (typeof SHORTCUT_KEYS)[number];

function isShortcutKey(key: string): key is ShortcutKey {
  return (SHORTCUT_KEYS as readonly string[]).includes(key);
}

function isSliderThumbFocus(element: Element | null) {
  return element?.closest('[data-slot="slider-thumb"]') != null;
}

function isEditableControl(element: Element | null) {
  if (!element) return false;
  if (
    element.closest('[role="combobox"], [role="listbox"], [role="option"]') !=
    null
  ) {
    return true;
  }
  if (element instanceof HTMLTextAreaElement) return true;
  return element instanceof HTMLInputElement && element.type !== "range";
}

function axis(held: Set<string>, positive: string[], negative: string[]) {
  return (
    Number(positive.some((key) => held.has(key))) -
    Number(negative.some((key) => held.has(key)))
  );
}

interface UseMovementKeysOptions {
  stageRef: React.RefObject<HTMLElement | null>;
  isSuspended: () => boolean;
  onMove: (
    forward: number,
    strafe: number,
    turn: number,
    frameMs: number,
  ) => void;
  onStop: () => void;
  onShortcut: (key: ShortcutKey) => void;
}

export function useMovementKeys({
  stageRef,
  isSuspended,
  onMove,
  onStop,
  onShortcut,
}: UseMovementKeysOptions) {
  const keysRef = React.useRef<Set<string>>(new Set());

  const onFrame = React.useEffectEvent((elapsedMs: number) => {
    const held = keysRef.current;
    if (held.size === 0) return;
    const dt = Math.min(elapsedMs / 1000, MAX_STEP_SECONDS);
    const forward = axis(held, ["w", "arrowup"], ["s", "arrowdown"]);
    const strafe = axis(held, ["d"], ["a"]);
    const turn = axis(held, ["e", "arrowright"], ["q", "arrowleft"]);
    if (forward === 0 && strafe === 0 && turn === 0) return;
    onMove(
      forward * MOVE_SPEED * dt,
      strafe * STRAFE_SPEED * dt,
      turn * TURN_SPEED * dt,
      elapsedMs,
    );
  });

  const onKeyDown = React.useEffectEvent((event: KeyboardEvent) => {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey) return;
    if (event.altKey || isSuspended()) return;
    const active = document.activeElement;
    if (isEditableControl(active)) return;

    const key = event.key.toLowerCase();
    const isThumbFocused = isSliderThumbFocus(active);

    if (key === "escape" && isThumbFocused) {
      event.preventDefault();
      stageRef.current?.focus();
      announce("Returned focus to viewport");
      return;
    }
    if (isThumbFocused && ARROW_KEYS.has(key)) return;

    if (MOVE_KEYS.has(key)) {
      event.preventDefault();
      keysRef.current.add(key);
      return;
    }
    if (event.repeat || !isShortcutKey(key)) return;
    event.preventDefault();
    onShortcut(key);
  });

  const onRelease = React.useEffectEvent((key: string | null) => {
    const held = keysRef.current;
    const hadKeys = held.size > 0;
    if (key === null) {
      held.clear();
    } else if (!held.delete(key)) {
      return;
    }
    if (hadKeys && held.size === 0) onStop();
  });

  React.useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    const loop = (now: number) => {
      onFrame(now - lastTime);
      lastTime = now;
      rafId = window.requestAnimationFrame(loop);
    };
    rafId = window.requestAnimationFrame(loop);

    const onKeyUp = (event: KeyboardEvent) =>
      onRelease(event.key.toLowerCase());
    const onBlur = () => onRelease(null);

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, []);
}
