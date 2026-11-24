import { EditorScreen } from "@/components/editor/editor-screen";

export default function Page() {
  return (
    <main className="flex h-dvh flex-col">
      <header className="flex items-baseline gap-3 border-b border-border px-4 py-3">
        <h1 className="text-base font-semibold">Nandboard</h1>
        <p className="text-sm text-muted-foreground">
          A 4-bit adder made of 36 NAND gates. Every tick moves each signal
          through one gate.
        </p>
      </header>
      <EditorScreen />
    </main>
  );
}
