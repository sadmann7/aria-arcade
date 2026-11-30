"use client";

import * as React from "react";

function isTextInputElement(element: Element | null) {
  if (!element) return false;
  if (element instanceof HTMLTextAreaElement) return true;
  if (element instanceof HTMLElement && element.isContentEditable) return true;
  if (element instanceof HTMLInputElement) {
    return !["range", "checkbox", "radio", "button", "submit"].includes(
      element.type,
    );
  }
  return false;
}

interface UseReactorShortcutsOptions {
  isBlocked: () => boolean;
  shortcuts: Partial<Record<string, () => void>>;
}

export function useReactorShortcuts({
  isBlocked,
  shortcuts,
}: UseReactorShortcutsOptions) {
  const onKeyDown = React.useEffectEvent((event: KeyboardEvent) => {
    if (
      event.defaultPrevented ||
      event.repeat ||
      event.metaKey ||
      event.ctrlKey ||
      event.altKey
    ) {
      return;
    }
    const active = document.activeElement;
    if (isTextInputElement(active)) return;
    if (active?.getAttribute("role") === "combobox") return;
    if (isBlocked()) return;

    const run = shortcuts[event.key.toLowerCase()];
    if (!run) return;
    event.preventDefault();
    run();
  });

  React.useEffect(() => {
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}
