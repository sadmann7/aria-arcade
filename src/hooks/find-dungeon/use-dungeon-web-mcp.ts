import * as React from "react";

import { hasWebMcp, registerDungeonWebMcp } from "@/lib/find-dungeon/agent";

function subscribeToNothing() {
  return () => {};
}

export function useDungeonWebMcp() {
  React.useEffect(() => registerDungeonWebMcp(), []);

  return React.useSyncExternalStore(subscribeToNothing, hasWebMcp, () => false);
}
