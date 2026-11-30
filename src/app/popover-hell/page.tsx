import type { Metadata } from "next";

import { PopoverHell } from "@/components/popover-hell/popover-hell";

export const metadata: Metadata = {
  title: "Popover Bullet Hell",
  description:
    "Bullet hell driven by UI primitives: pilot document.activeElement with spatialMove(), dodge moving top-layer Popover projectiles, and face a modal AlertDialog on game over.",
};

export default function PopoverHellPage() {
  return <PopoverHell />;
}
