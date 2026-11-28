import type { Metadata } from "next";

import { DoomGrid } from "@/experiments/doom-grid/doom-grid";

export const metadata: Metadata = {
  title: "Doom grid",
  description:
    "Play Freedoom drawn into a UI SDK grid, one cell per pixel, and see what each resolution costs.",
};

export default function DoomGridPage() {
  return <DoomGrid />;
}
