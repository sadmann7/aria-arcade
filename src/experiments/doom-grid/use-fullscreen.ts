"use client";

import * as React from "react";

interface KeyboardLock {
  lock: (codes?: string[]) => Promise<void>;
  unlock: () => void;
}

function keyboardLock() {
  return (navigator as Navigator & { keyboard?: KeyboardLock }).keyboard;
}

function subscribe(onChange: () => void) {
  document.addEventListener("fullscreenchange", onChange);
  return () => document.removeEventListener("fullscreenchange", onChange);
}

async function exitFullscreen() {
  keyboardLock()?.unlock();
  if (document.fullscreenElement) await document.exitFullscreen();
}

export function useFullscreen(ref: React.RefObject<HTMLElement | null>) {
  const isEnabled = React.useSyncExternalStore(
    subscribe,
    () => document.fullscreenEnabled,
    () => false,
  );
  const isFullscreen = React.useSyncExternalStore(
    subscribe,
    () => ref.current !== null && document.fullscreenElement === ref.current,
    () => false,
  );

  React.useEffect(() => () => keyboardLock()?.unlock(), []);

  const enter = async () => {
    const element = ref.current;
    if (!element) return false;
    try {
      await element.requestFullscreen({ navigationUI: "hide" });
    } catch {
      return false;
    }
    // Escape opens Doom's menu, so Chromium holds it for the page and leaves
    // full screen only on a long press.
    await keyboardLock()
      ?.lock(["Escape"])
      .catch(() => {});
    return true;
  };

  return { isEnabled, isFullscreen, enter, exit: exitFullscreen };
}
