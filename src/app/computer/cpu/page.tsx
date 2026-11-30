import type { Metadata } from "next";

import { EditorScreen } from "@/components/computer/editor/editor-screen";
import { SiteHeader } from "@/components/computer/site-header";

export const metadata: Metadata = {
  title: "CPU · Computer",
};

export default function CpuPage() {
  return (
    <main className="flex h-dvh flex-col">
      <SiteHeader
        current="cpu"
        description="A 4-bit CPU with RAM, made of 477 NAND gates. Each row of switches is one instruction: three opcode bits (LDA, ADD, SUB, JMP, then LDM, ADM, STA and JNZ for RAM and the conditional jump), then a 4-bit operand. Double-click a chip to see the gates inside. It starts out adding 4 + 3 + 2 + 1 into M0."
      />
      <EditorScreen build="cpu" />
    </main>
  );
}
