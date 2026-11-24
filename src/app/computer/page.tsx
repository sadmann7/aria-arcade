import { EditorScreen } from "@/components/editor/editor-screen";
import { SiteHeader } from "@/components/site-header";

export default function Page() {
  return (
    <main className="flex h-dvh flex-col">
      <SiteHeader
        current="adder"
        description="A 4-bit adder made of 36 NAND gates. Every tick moves each signal through one gate."
      />
      <EditorScreen build="adder" />
    </main>
  );
}
