"use client";

import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@ui-sdk/react/popover";

export const controls = [
  { key: "↑ ↓ or W S", caps: ["↑", "↓"], hint: "Move", isShown: true },
  { key: "← →", caps: ["←", "→"], hint: "Turn", isShown: true },
  { key: "A D", caps: ["A", "D"], hint: "Strafe", isShown: true },
  { key: "F or Ctrl", caps: ["F"], hint: "Fire", isShown: true },
  { key: "E or Space", caps: ["E"], hint: "Use", isShown: true },
  { key: "1–7", caps: ["1–7"], hint: "Weapons", isShown: false },
  { key: "Shift", caps: ["Shift"], hint: "Run", isShown: false },
  { key: "M", caps: ["M"], hint: "Map", isShown: false },
  { key: "Esc", caps: ["Esc"], hint: "Menu", isShown: false },
  {
    key: "P",
    caps: ["P"],
    hint: "Pause · inspect pixels",
    isShown: true,
  },
  { key: "Tab", caps: ["Tab"], hint: "Leave the screen", isShown: false },
];

const allCaps: Record<string, string[]> = {
  "↑ ↓ or W S": ["↑", "↓", "W", "S"],
  "F or Ctrl": ["F", "Ctrl"],
  "E or Space": ["E", "Space"],
};

export const shownControls = controls.filter((control) => control.isShown);

export function Controls() {
  return (
    <Popover>
      <PopoverTrigger className="silk-glass flex h-13 items-center gap-2 rounded-control px-5 font-ui text-sm leading-[18px] font-medium whitespace-nowrap text-foreground hover:bg-white/10 data-open:bg-foreground data-open:text-background">
        All keys
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="end"
        sideOffset={8}
        className="silk-popup m-0 flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-3 rounded-sheet p-4 text-foreground"
      >
        <PopoverTitle className="font-ui text-base leading-5 font-semibold">
          Keys
        </PopoverTitle>
        <dl className="grid grid-cols-[auto_1fr] items-center gap-x-4 gap-y-2 font-ui text-sm leading-[18px]">
          {controls.map(({ key, caps, hint }) => (
            <div key={hint} className="contents">
              <dt>
                <kbd className="flex gap-[3px]">
                  {(allCaps[key] ?? caps).map((cap) => (
                    <span key={cap} aria-hidden="true" className="silk-keycap">
                      {cap}
                    </span>
                  ))}
                  <span className="sr-only">{key}</span>
                </kbd>
              </dt>
              <dd className="text-secondary-foreground">{hint}</dd>
            </div>
          ))}
        </dl>
      </PopoverContent>
    </Popover>
  );
}
