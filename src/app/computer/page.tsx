import type { Metadata } from "next";

import { ComputerHome } from "@/components/computer/computer-home";

export const metadata: Metadata = {
  title: "Computer",
  description:
    "A computer built from NAND gates, wired up in the browser: a 4-bit adder, a clock and register, a CPU, then a RISC-V core that runs Doom.",
};

export default function ComputerPage() {
  return <ComputerHome />;
}
