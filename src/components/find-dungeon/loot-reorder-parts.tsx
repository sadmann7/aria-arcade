"use client";

import { createParts } from "@ui-sdk/react/primitive";

import { lootReorder } from "./loot-reorder";

const { Root: LootReorderRoot } = createParts(lootReorder, { root: "div" });

export { LootReorderRoot };
