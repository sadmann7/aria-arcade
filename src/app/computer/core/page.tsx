import type { Metadata } from "next";

import { EditorScreen } from "@/components/computer/editor/editor-screen";
import { SiteHeader } from "@/components/computer/site-header";

export const metadata: Metadata = {
  title: "RISC-V core · Computer",
};

export default function CorePage() {
  return (
    <main className="flex h-dvh flex-col">
      <SiteHeader
        current="core"
        description="The RV32I core of 25,500 NAND gates that runs Doom's frames, with buses drawn as one wire and their values as numbers. The 32 read switches stand in for memory and hold addi x1, x1, 1, so flip Clock four times for each instruction and watch x1 count up. Double-click a chip to see inside it."
      />
      <EditorScreen build="core" />
    </main>
  );
}
