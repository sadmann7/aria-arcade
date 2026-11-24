import type { Metadata } from "next";

import { EditorScreen } from "@/components/editor/editor-screen";
import { SiteHeader } from "@/components/site-header";

export const metadata: Metadata = {
  title: "CPU · Nandboard",
};

export default function CpuPage() {
  return (
    <main className="flex h-dvh flex-col">
      <SiteHeader
        current="cpu"
        description="A 4-bit CPU made of 214 NAND gates. Each column of switches is one instruction: two opcode bits (00 LDA, 01 ADD, 10 SUB, 11 JMP) over a 4-bit operand. It starts out counting."
      />
      <EditorScreen build="cpu" />
    </main>
  );
}
