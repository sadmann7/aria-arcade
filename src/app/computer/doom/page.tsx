import type { Metadata } from "next";

import { ChapterGuide } from "@/components/computer/chapter-guide";
import { RiscvScreen } from "@/components/computer/riscv/riscv-screen";
import { SiteHeader } from "@/components/computer/site-header";

export const metadata: Metadata = {
  title: "Doom · Computer",
};

export default function DoomPage() {
  return (
    <main className="flex min-h-dvh flex-col">
      <SiteHeader
        current="doom"
        description="Doom, compiled for the RV32I core, on a 320 by 200 screen in memory. A software copy of the core plays it at 35 frames a second; hand it to the NAND gates and they draw the next frame, pixel for pixel the same."
      />
      <div className="flex flex-1 flex-col gap-4 p-4 lg:flex-row lg:items-start">
        <ChapterGuide
          name="doom"
          className="rounded-xl border border-border bg-popover lg:sticky lg:top-4 lg:w-[300px] lg:shrink-0"
        >
          Pick a program and the CPU that runs it above the screen. Click the
          screen to give it the keyboard. The emulator is the software copy of
          the core, checked against the gates instruction by instruction, and
          switching CPU hands the running program over where it is.
        </ChapterGuide>
        <RiscvScreen initialProgram="doom" />
      </div>
    </main>
  );
}
