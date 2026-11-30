import type { Metadata } from "next";

import { EditorScreen } from "@/components/computer/editor/editor-screen";
import { SiteHeader } from "@/components/computer/site-header";

export const metadata: Metadata = {
  title: "Adder · Computer",
};

export default function AdderPage() {
  return (
    <main className="flex h-dvh flex-col">
      <SiteHeader
        current="adder"
        description="A 4-bit adder made of 36 NAND gates. Every tick moves each signal through one gate, so you can watch a carry ripple from column to column."
      />
      <EditorScreen build="adder" />
    </main>
  );
}
