"use client";

import * as React from "react";

const finePointer = "(any-pointer: fine)";

function subscribe(onChange: () => void) {
  const query = window.matchMedia(finePointer);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

export function useNeedsKeyboard() {
  return React.useSyncExternalStore(
    subscribe,
    () => !window.matchMedia(finePointer).matches,
    () => false,
  );
}
