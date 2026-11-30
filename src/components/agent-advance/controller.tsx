"use client";

import { Toolbar, ToolbarButton, ToolbarGroup } from "@ui-sdk/react/toolbar";

import type { GbaButton } from "@/lib/agent-advance/buttons";

interface ControllerProps {
  onPress: (button: GbaButton) => void;
}

const dpad: { button: GbaButton; glyph: string; area: string }[] = [
  { button: "Up", glyph: "▲", area: "col-start-2 row-start-1" },
  { button: "Left", glyph: "◀", area: "col-start-1 row-start-2" },
  { button: "Right", glyph: "▶", area: "col-start-3 row-start-2" },
  { button: "Down", glyph: "▼", area: "col-start-2 row-start-3" },
];

const keyClass =
  "grid place-items-center font-ui font-semibold text-foreground select-none hover:bg-foreground/14 active:bg-primary active:text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

export function Controller({ onPress }: ControllerProps) {
  return (
    <Toolbar
      aria-label="Controller"
      className="flex flex-wrap items-center justify-center gap-x-8 gap-y-4"
    >
      <ToolbarGroup
        aria-label="Shoulder buttons"
        className="flex gap-2 max-sm:order-first max-sm:w-full max-sm:justify-between"
      >
        {(["L", "R"] as const).map((button) => (
          <ToolbarButton
            key={button}
            aria-label={button}
            onClick={() => onPress(button)}
            className={`${keyClass} h-9 w-16 rounded-full bg-foreground/8 text-sm`}
          >
            {button}
          </ToolbarButton>
        ))}
      </ToolbarGroup>
      <ToolbarGroup
        aria-label="D-pad"
        className="grid grid-cols-[repeat(3,2.75rem)] grid-rows-[repeat(3,2.75rem)]"
      >
        {dpad.map(({ button, glyph, area }) => (
          <ToolbarButton
            key={button}
            aria-label={button}
            onClick={() => onPress(button)}
            className={`${keyClass} ${area} rounded-control bg-foreground/8 text-xs`}
          >
            <span aria-hidden="true">{glyph}</span>
          </ToolbarButton>
        ))}
      </ToolbarGroup>
      <ToolbarGroup aria-label="Menu buttons" className="flex gap-2">
        {(["Select", "Start"] as const).map((button) => (
          <ToolbarButton
            key={button}
            aria-label={button}
            onClick={() => onPress(button)}
            className={`${keyClass} h-8 rounded-full bg-foreground/8 px-4 text-xs tracking-wide uppercase`}
          >
            {button}
          </ToolbarButton>
        ))}
      </ToolbarGroup>
      <ToolbarGroup aria-label="Action buttons" className="flex gap-3">
        {(["B", "A"] as const).map((button) => (
          <ToolbarButton
            key={button}
            aria-label={button}
            onClick={() => onPress(button)}
            className={`${keyClass} size-14 rounded-full bg-primary/85 text-lg text-primary-foreground hover:bg-primary`}
          >
            {button}
          </ToolbarButton>
        ))}
      </ToolbarGroup>
    </Toolbar>
  );
}
