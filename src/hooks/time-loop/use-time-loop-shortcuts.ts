"use client";

import { matchesShortcut } from "@ui-sdk/core";
import * as React from "react";

import { SPAN_STEP_MS } from "@/lib/time-loop/levels";

interface UseTimeLoopShortcutsOptions {
  isPopupOpen: () => boolean;
  isSolved: boolean;
  hasSelectedGhostSpan: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onRewind: () => void;
  onTogglePlay: () => void;
  onEscape: () => void;
  onShiftSelected: (deltaMs: number) => void;
  onResizeSelected: (deltaEndMs: number) => void;
}

function closest(target: EventTarget | null, selector: string): boolean {
  return target instanceof HTMLElement && target.closest(selector) !== null;
}

const INTERACTIVE_SELECTOR =
  'button, a, input, textarea, select, [role="button"], [role="switch"], [role="combobox"], [role="listbox"], [role="option"], [role="gridcell"], [role="row"], [data-slot="timeline-spans-bar"], [contenteditable="true"]';

const SHORTCUT_BLOCKED_SELECTOR =
  'input, textarea, select, [contenteditable="true"], [role="combobox"], [role="listbox"], [role="option"]';

const SPAN_KEYS: Record<string, { kind: "shift" | "resize"; delta: number }> = {
  "[": { kind: "shift", delta: -SPAN_STEP_MS },
  "]": { kind: "shift", delta: SPAN_STEP_MS },
  "{": { kind: "resize", delta: -SPAN_STEP_MS },
  "}": { kind: "resize", delta: SPAN_STEP_MS },
};

export function useTimeLoopShortcuts(options: UseTimeLoopShortcutsOptions) {
  const onKeyDown = React.useEffectEvent((event: KeyboardEvent) => {
    if (event.defaultPrevented) return;
    if (closest(event.target, SHORTCUT_BLOCKED_SELECTOR)) return;
    if (options.isPopupOpen()) return;

    if (matchesShortcut(event, "mod+shift+z")) {
      event.preventDefault();
      options.onRedo();
      return;
    }
    if (matchesShortcut(event, "mod+z")) {
      event.preventDefault();
      options.onUndo();
      return;
    }
    if (event.metaKey || event.ctrlKey || event.altKey) return;

    if (event.key === "Escape") {
      options.onEscape();
      return;
    }

    if (
      (event.key === "r" || event.key === "R") &&
      !closest(event.target, '[role="treegrid"]')
    ) {
      event.preventDefault();
      options.onRewind();
      return;
    }

    if (
      event.key === " " &&
      !options.isSolved &&
      !closest(event.target, INTERACTIVE_SELECTOR)
    ) {
      event.preventDefault();
      options.onTogglePlay();
      return;
    }

    const spanKey = SPAN_KEYS[event.key];
    if (!spanKey || !options.hasSelectedGhostSpan) return;
    event.preventDefault();
    if (spanKey.kind === "shift") {
      options.onShiftSelected(spanKey.delta);
    } else {
      options.onResizeSelected(spanKey.delta);
    }
  });

  React.useEffect(() => {
    function listener(event: KeyboardEvent) {
      onKeyDown(event);
    }
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);
}
