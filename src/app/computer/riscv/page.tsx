import type { Metadata } from "next";

import { readFileSync } from "node:fs";
import { join } from "node:path";

import { RiscvScreen } from "@/components/riscv/riscv-screen";
import { SiteHeader } from "@/components/site-header";

export const metadata: Metadata = {
  title: "RISC-V · Computer",
};

export default function RiscvPage() {
  const program = readFileSync(
    join(process.cwd(), "programs", "bin", "screen", "square.bin"),
  ).toString("base64");
  return (
    <main className="flex min-h-dvh flex-col">
      <SiteHeader
        current="riscv"
        description="A bouncing square in C, on a 320 by 200 screen in memory. Run it on the emulator or on the RV32I core of 23,672 NAND gates. Time is counted in instructions, so both draw the same frames, and the gates are just slower."
      />
      <RiscvScreen program={program} />
    </main>
  );
}
