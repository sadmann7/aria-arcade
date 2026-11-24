import type { Metadata } from "next";

import { RiscvScreen } from "@/components/riscv/riscv-screen";
import { SiteHeader } from "@/components/site-header";

export const metadata: Metadata = {
  title: "RISC-V · Computer",
};

export default function RiscvPage() {
  return (
    <main className="flex min-h-dvh flex-col">
      <SiteHeader
        current="riscv"
        description="C programs on a 320 by 200 screen in memory. Run the bouncing square on the emulator or on the RV32I core of 25,500 NAND gates, which draw the same frames because time is counted in instructions. Doom runs on the emulator, compiled for the same core, multiplies included."
      />
      <RiscvScreen initialProgram="square" />
    </main>
  );
}
