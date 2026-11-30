import { pixelWord } from "./brand/pixels";

const ui = pixelWord("UI");
const arcade = pixelWord("ARCADE", ui.width + 4);
const width = ui.width + 4 + arcade.width;

export function Logo({ className }: { className?: string }) {
  return (
    <svg
      role="img"
      aria-label="UI Arcade"
      viewBox={`0 0 ${width} 7`}
      className={`h-[1em] w-auto shrink-0 ${className ?? ""}`}
    >
      <path d={ui.d} fill="var(--color-primary)" />
      <path d={arcade.d} fill="var(--color-foreground)" />
    </svg>
  );
}
