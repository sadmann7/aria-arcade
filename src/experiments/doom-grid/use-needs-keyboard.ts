"use client";

import * as React from "react";

const finePointer = "(any-pointer: fine)";

function subscribe(onChange: () => void) {
  const query = window.matchMedia(finePointer);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

export function useNeedsKeyboard() {
  const isTouchOnly = React.useSyncExternalStore(
    subscribe,
    () => !window.matchMedia(finePointer).matches,
    () => false,
  );
  const [hasTyped, setHasTyped] = React.useState(false);

  React.useEffect(() => {
    if (!isTouchOnly || hasTyped) return;
    const onKeyDown = () => setHasTyped(true);
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [isTouchOnly, hasTyped]);

  return isTouchOnly && !hasTyped;
}
