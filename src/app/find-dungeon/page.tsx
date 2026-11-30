import type { Metadata } from "next";

import { FindDungeon } from "@/components/find-dungeon/find-dungeon";

export const metadata: Metadata = {
  title: "Ctrl+F Dungeon",
  description:
    "Explore 500 sealed accordion rooms where native Ctrl+F (beforematch) is your flashlight, greedy searches wake Mimics, and a reorderable Tree is your loot satchel.",
};

export default function FindDungeonPage() {
  return <FindDungeon />;
}
