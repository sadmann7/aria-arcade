import type { InputController } from "@ui-sdk/react/input";

import {
  shortcuts,
  useShortcut,
  useShortcutHint,
} from "@ui-sdk/react/shortcuts";
import * as React from "react";

const DUNGEON_SCOPE = "find-dungeon";

function isEditableElement(element: Element | null) {
  if (!element) return false;
  return (
    element.closest("input, textarea, select, [contenteditable='true']") !==
    null
  );
}

export function useTorchShortcut(inputController: InputController) {
  React.useEffect(() => {
    shortcuts.setScope(DUNGEON_SCOPE, true);
    return () => shortcuts.setScope(DUNGEON_SCOPE, false);
  }, []);

  useShortcut(
    "/",
    () => {
      inputController.focus();
    },
    {
      scope: DUNGEON_SCOPE,
      description: "Focus Torch Search",
      when: () => !isEditableElement(document.activeElement),
    },
  );

  return useShortcutHint("/");
}
