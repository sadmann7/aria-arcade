const KEY_HINTS = [
  { key: "R", cap: "R", hint: "Rewind & spawn ghost" },
  { key: "Space", cap: "Space", hint: "Play / pause loop" },
  { key: "Control Z", cap: "Ctrl+Z", hint: "Undo / Redo timeline" },
  { key: "Brackets", cap: "[ ]", hint: "Shift selected span" },
  { key: "Braces", cap: "{ }", hint: "Trim / extend selected span" },
  { key: "Arrow keys", cap: "↑ ↓ ← →", hint: "Move through Loop tracks" },
  { key: "Enter", cap: "Enter", hint: "Edit a Ghost span" },
  {
    key: "Arrow left, Arrow right, Shift, Delete",
    cap: "← → ⇧ Del",
    hint: "Move, resize, remove the span",
  },
];

interface KeyHintsProps {
  isWebMcp: boolean;
}

export function KeyHints({ isWebMcp }: KeyHintsProps) {
  return (
    <footer className="flex flex-wrap items-center justify-between gap-2">
      <ul
        aria-label="Keyboard hints"
        className="silk-glass hidden flex-wrap items-center gap-x-5 gap-y-1.5 rounded-control px-4 py-2 sm:flex"
      >
        {KEY_HINTS.map(({ key, cap, hint }) => (
          <li key={key} className="flex items-center gap-2">
            <kbd className="silk-keycap">
              <span aria-hidden="true">{cap}</span>
              <span className="sr-only">{key}</span>
            </kbd>
            <span className="font-ui text-xs text-secondary-foreground">
              {hint}
            </span>
          </li>
        ))}
      </ul>
      <span className="font-mono text-xs text-muted-foreground">
        {isWebMcp
          ? "WebMCP & window.timeLoopAgent ready"
          : "window.timeLoopAgent ready"}
      </span>
    </footer>
  );
}
