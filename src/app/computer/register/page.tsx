import type { Metadata } from "next";

import { EditorScreen } from "@/components/computer/editor/editor-screen";
import { SiteHeader } from "@/components/computer/site-header";

export const metadata: Metadata = {
  title: "Clock and register · Computer",
};

export default function RegisterPage() {
  return (
    <main className="flex h-dvh flex-col">
      <SiteHeader
        current="register"
        description="A clock and a 4-bit register made of 45 NAND gates. Turn on Load and the clock, and Q takes D on each rising edge."
      />
      <EditorScreen build="register" />
    </main>
  );
}
