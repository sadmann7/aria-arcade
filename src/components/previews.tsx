import type * as React from "react";

export interface Preview {
  surface: string;
  isOutlined?: boolean;
  behavior: string;
  art: React.ReactNode;
}

const ink = "#0b0a0d";
const red = "#e5484d";
const amber = "#ffc23d";
const pink = "#ff5fa2";
const violet = "#a78bfa";
const sky = "#38bdf8";
const emerald = "#34d399";

const doomGridCells = [
  [0.25, 0.5, 1, 1, 0.5, 0.25],
  [0.5, 2, 1, 1, 2, 0.5],
  [1, 1, 0.5, 0.5, 1, 1],
  [0.25, 1, 0.25, 0.25, 1, 0.25],
  [0, 0.5, 1, 1, 0.5, 0],
];

const snakeEmpty: [number, number, number][] = [
  [2, 10, 12],
  [17, 10, 12],
  [32, 10, 12],
  [47, 10, 12],
  [62, 10, 12],
  [2, 25, 12],
  [17, 25, 12],
  [77, 25, 12],
  [2, 40, 12],
  [32, 40, 12],
  [47, 40, 12],
  [77, 40, 12],
  [92, 40, 12],
  [2, 55, 12],
  [17, 55, 12],
  [32, 55, 12],
  [47, 55, 12],
  [62, 55, 12],
  [77, 55, 12],
  [92, 55, 12],
  [2, 70, 10],
  [17, 70, 10],
  [32, 70, 10],
];

export const previews: Record<string, Preview> = {
  "agent-advance": {
    surface: violet,
    behavior: "Agent bridge · Toolbar",
    art: (
      <svg viewBox="0 0 104 80">
        <rect x="26" y="4" width="52" height="36" fill={ink} />
        <rect x="32" y="10" width="20" height="4" fill={emerald} />
        <rect x="32" y="18" width="30" height="4" fill={ink} stroke={sky} />
        <rect x="32" y="26" width="16" height="4" fill={emerald} />
        <g fill={ink}>
          <rect x="16" y="50" width="8" height="24" />
          <rect x="8" y="58" width="24" height="8" />
        </g>
        <circle cx="76" cy="66" r="6" fill={amber} />
        <circle cx="90" cy="58" r="6" fill={amber} />
        <rect x="44" y="60" width="16" height="4" fill={ink} />
      </svg>
    ),
  },
  "calendar-snake": {
    surface: "#c9c5d2",
    behavior: "Calendar grid · Selection",
    art: (
      <svg viewBox="0 0 104 80">
        <rect x="2" y="0" width="102" height="6" fill={ink} />
        <g fill={ink} fillOpacity="0.18">
          {snakeEmpty.map(([x, y, height]) => (
            <rect key={`${x}-${y}`} x={x} y={y} width="12" height={height} />
          ))}
        </g>
        <g fill={ink}>
          <rect x="32" y="25" width="12" height="12" />
          <rect x="47" y="25" width="12" height="12" />
          <rect x="62" y="25" width="12" height="12" />
          <rect x="62" y="40" width="12" height="12" />
        </g>
        <rect x="62" y="55" width="12" height="12" fill={pink} />
        <rect x="17" y="40" width="12" height="12" fill={amber} />
        <rect x="77" y="10" width="27" height="12" fill={red} />
      </svg>
    ),
  },
  "containment-breach": {
    surface: red,
    behavior: "Agent bridge · Switch · OTP",
    art: (
      <svg viewBox="0 0 104 80">
        <rect x="6" y="8" width="92" height="10" fill={ink} />
        <rect x="6" y="8" width="66" height="10" fill={amber} />
        <rect x="68" y="4" width="8" height="18" fill={ink} />
        <rect x="6" y="26" width="28" height="20" fill={ink} />
        <rect
          x="38"
          y="26"
          width="28"
          height="20"
          fill="none"
          stroke={ink}
          strokeWidth="2.5"
          strokeDasharray="4 3"
        />
        <rect x="70" y="26" width="28" height="20" fill={ink} />
        <rect x="19" y="32" width="10" height="8" fill={emerald} />
        <rect x="75" y="32" width="10" height="8" fill={amber} />
        <rect x="6" y="54" width="54" height="18" fill={ink} />
        <rect x="12" y="60" width="8" height="6" fill={amber} />
        <rect x="24" y="60" width="8" height="6" fill={amber} />
        <rect x="36" y="60" width="8" height="6" fill={amber} />
        <rect x="48" y="60" width="8" height="6" fill={amber} />
        <rect x="66" y="54" width="32" height="18" fill={amber} />
        <polygon points="82,58 90,69 74,69" fill={ink} />
      </svg>
    ),
  },
  computer: {
    surface: ink,
    isOutlined: true,
    behavior: "Toolbar · Live region",
    art: (
      <svg viewBox="0 0 104 80">
        <g fill="none" strokeWidth="2">
          <path d="M18 24H40" stroke={amber} />
          <path d="M18 56H40" stroke={amber} strokeOpacity="0.35" />
          <path d="M72 40H88" stroke={amber} />
        </g>
        <rect x="6" y="18" width="12" height="12" fill={amber} />
        <rect
          x="7"
          y="51"
          width="10"
          height="10"
          fill="none"
          stroke={amber}
          strokeWidth="2"
        />
        <path d="M40 16H54A24 24 0 0 1 54 64H40Z" fill={amber} />
        <circle
          cx="72"
          cy="40"
          r="5"
          fill={ink}
          stroke={amber}
          strokeWidth="2"
        />
        <circle cx="94" cy="40" r="7" fill={amber} />
      </svg>
    ),
  },
  "doom-grid": {
    surface: ink,
    isOutlined: true,
    behavior: "Grid · Screen reader",
    art: (
      <svg viewBox="0 0 96 80">
        {doomGridCells.flatMap((row, y) =>
          row.map((opacity, x) =>
            opacity === 0 ? null : (
              <rect
                key={`${x}-${y}`}
                x={x * 16}
                y={y * 16}
                width="14"
                height="14"
                fill={opacity === 2 ? amber : red}
                opacity={opacity === 2 ? 1 : opacity}
              />
            ),
          ),
        )}
      </svg>
    ),
  },
  "find-dungeon": {
    surface: "#1a1511",
    isOutlined: true,
    behavior: "Accordion · beforematch · Tree",
    art: (
      <svg viewBox="0 0 104 80">
        <rect
          x="4"
          y="4"
          width="96"
          height="14"
          fill={ink}
          stroke="#463a2a"
          strokeWidth="1.5"
        />
        <rect x="10" y="9" width="32" height="4" fill="#6b5e4c" />
        <rect x="84" y="8" width="10" height="6" fill="#463a2a" />

        <rect
          x="4"
          y="22"
          width="96"
          height="28"
          fill="#261f16"
          stroke={amber}
          strokeWidth="2"
        />
        <rect x="10" y="28" width="44" height="5" fill={amber} />
        <circle
          cx="80"
          cy="36"
          r="5"
          fill="none"
          stroke={amber}
          strokeWidth="2"
        />
        <path d="M84 39L92 45" stroke={amber} strokeWidth="2" />
        <rect
          x="10"
          y="38"
          width="54"
          height="4"
          fill="#ede4d3"
          fillOpacity="0.65"
        />

        <rect
          x="4"
          y="54"
          width="46"
          height="10"
          fill={ink}
          stroke={red}
          strokeWidth="1.5"
        />
        <rect x="10" y="57" width="24" height="4" fill={red} />

        <rect
          x="54"
          y="54"
          width="46"
          height="22"
          fill={ink}
          stroke={amber}
          strokeWidth="1.5"
        />
        <rect x="60" y="59" width="20" height="3.5" fill={amber} />
        <rect x="66" y="66" width="26" height="3.5" fill={emerald} />
        <rect
          x="4"
          y="68"
          width="46"
          height="8"
          fill={ink}
          stroke="#463a2a"
          strokeWidth="1.5"
        />
      </svg>
    ),
  },
  "infinite-combobox": {
    surface: amber,
    behavior: "Nested comboboxes · Escape",
    art: (
      <svg viewBox="0 0 104 84">
        {[
          [4, 4, 64, 24],
          [16, 20, 64, 30],
          [28, 36, 64, 20],
          [40, 52, 60, 26],
        ].map(([x = 0, y = 0, width = 0, bar = 0]) => (
          <g key={y}>
            <rect
              x={x}
              y={y}
              width={width}
              height="16"
              fill={amber}
              stroke={ink}
              strokeWidth="2"
            />
            <rect x={x + 6} y={y + 6} width={bar} height="4" fill={ink} />
            <polygon
              points={`${x + width - 12},${y + 6} ${x + width - 4},${y + 6} ${x + width - 8},${y + 11}`}
              fill={ink}
            />
          </g>
        ))}
        <rect x="52" y="72" width="4" height="4" fill={ink} />
        <rect x="60" y="72" width="4" height="4" fill={ink} />
        <rect x="68" y="72" width="4" height="4" fill={ink} />
      </svg>
    ),
  },
  "linux-grid": {
    surface: "#121614",
    isOutlined: true,
    behavior: "Grid · Dialogs · Canvas",
    art: (
      <svg viewBox="0 0 104 80">
        <rect
          x="3"
          y="4"
          width="62"
          height="48"
          fill={ink}
          stroke={emerald}
          strokeWidth="2"
        />
        <rect x="3" y="4" width="62" height="10" fill={emerald} />
        <rect x="8" y="19" width="24" height="4" fill={amber} />
        <rect
          x="8"
          y="27"
          width="44"
          height="4"
          fill="#ede4d3"
          fillOpacity="0.85"
        />
        <rect
          x="18"
          y="25"
          width="28"
          height="16"
          fill={emerald}
          fillOpacity="0.28"
          stroke={emerald}
          strokeWidth="1.5"
        />
        <rect x="8" y="35" width="38" height="4" fill={emerald} />
        <rect x="8" y="43" width="16" height="4" fill={amber} />
        <rect
          x="69"
          y="4"
          width="32"
          height="72"
          fill={ink}
          stroke={amber}
          strokeWidth="2"
        />
        <rect x="69" y="4" width="32" height="10" fill={amber} />
        <rect
          x="74"
          y="20"
          width="22"
          height="4"
          fill="#ede4d3"
          fillOpacity="0.8"
        />
        <rect
          x="74"
          y="29"
          width="22"
          height="14"
          fill={emerald}
          fillOpacity="0.3"
        />
        <rect
          x="74"
          y="49"
          width="22"
          height="10"
          fill="#ede4d3"
          fillOpacity="0.18"
        />
        <rect x="74" y="64" width="14" height="6" fill={amber} />
        <rect
          x="3"
          y="56"
          width="62"
          height="20"
          fill={ink}
          stroke={sky}
          strokeWidth="2"
        />
        <rect x="8" y="62" width="42" height="3" fill={sky} />
        <rect
          x="8"
          y="69"
          width="32"
          height="3"
          fill="#ede4d3"
          fillOpacity="0.5"
        />
      </svg>
    ),
  },
  "chiptune-daw": {
    surface: emerald,
    behavior: "Waterfall · Toggles · Agent",
    art: (
      <svg viewBox="0 0 104 80">
        <rect x="4" y="6" width="96" height="8" fill={ink} />
        <rect x="10" y="20" width="44" height="8" fill={ink} />
        <rect x="60" y="20" width="34" height="8" fill={pink} />
        <rect x="18" y="33" width="58" height="8" fill={ink} />
        <g fill={ink}>
          <rect x="4" y="50" width="12" height="12" />
          <rect x="20" y="50" width="12" height="12" fillOpacity="0.22" />
          <rect x="36" y="50" width="12" height="12" />
          <rect x="52" y="50" width="12" height="12" fill={amber} />
          <rect x="68" y="50" width="12" height="12" />
          <rect x="84" y="50" width="12" height="12" fillOpacity="0.22" />
          <rect x="4" y="66" width="12" height="10" fill={pink} />
          <rect x="36" y="66" width="12" height="10" />
          <rect x="68" y="66" width="12" height="10" fill={pink} />
        </g>
      </svg>
    ),
  },
  "slider-3d": {
    surface: amber,
    behavior: "Vertical Sliders · Raycaster",
    art: (
      <svg viewBox="0 0 104 80">
        {[
          [6, 6, 68, ink],
          [16, 12, 56, ink],
          [26, 18, 44, red],
          [36, 22, 36, red],
          [46, 26, 28, red],
          [56, 26, 28, red],
          [66, 22, 36, sky],
          [76, 16, 48, ink],
          [86, 10, 60, ink],
        ].map(([x, y, h, fill]) => (
          <g key={String(x)}>
            <rect
              x={Number(x) + 3}
              y="2"
              width="2"
              height="76"
              fill={ink}
              fillOpacity="0.18"
            />
            <rect
              x={Number(x)}
              y={Number(y)}
              width="8"
              height={Number(h)}
              fill={String(fill)}
            />
            <rect
              x={Number(x) - 1}
              y={Number(y) - 2}
              width="10"
              height="3.5"
              fill={ink}
            />
            <rect
              x={Number(x) - 1}
              y={Number(y) + Number(h) - 1.5}
              width="10"
              height="3.5"
              fill={ink}
            />
          </g>
        ))}
      </svg>
    ),
  },
  "trace-workbench": {
    surface: sky,
    behavior: "Waterfall · Token Input · Tree",
    art: (
      <svg viewBox="0 0 104 80">
        <rect x="4" y="6" width="28" height="10" fill={ink} />
        <rect x="36" y="6" width="30" height="10" fill={red} />
        <rect x="70" y="6" width="28" height="10" fill={amber} />
        <rect x="4" y="24" width="94" height="8" fill={ink} />
        <rect x="14" y="36" width="32" height="8" fill={ink} />
        <rect x="42" y="48" width="44" height="8" fill={red} />
        <rect x="54" y="60" width="24" height="8" fill={amber} />
        <rect x="82" y="70" width="16" height="6" fill={ink} />
      </svg>
    ),
  },
  "shader-studio": {
    surface: violet,
    behavior: "Color Picker · Cropper · Tree",
    art: (
      <svg viewBox="0 0 104 80">
        <rect x="6" y="6" width="56" height="50" fill={ink} />
        <circle cx="30" cy="28" r="16" fill={pink} />
        <circle cx="44" cy="36" r="14" fill={amber} fillOpacity="0.85" />
        <rect
          x="16"
          y="14"
          width="34"
          height="28"
          fill="none"
          stroke="#f2f0f5"
          strokeWidth="2"
          strokeDasharray="4 3"
        />
        <rect x="70" y="6" width="28" height="12" fill={ink} />
        <rect x="70" y="24" width="28" height="12" fill={pink} />
        <rect x="70" y="42" width="28" height="12" fill={sky} />
        <rect x="6" y="64" width="92" height="10" fill={ink} />
      </svg>
    ),
  },
  "time-loop": {
    surface: ink,
    isOutlined: true,
    behavior: "Waterfall · Spans · Agent",
    art: (
      <svg viewBox="0 0 104 80">
        <rect x="8" y="6" width="28" height="18" fill={sky} />
        <rect x="68" y="6" width="28" height="18" fill={amber} />
        <path
          d="M 22 24 L 22 33 L 52 33 L 52 40 M 82 24 L 82 33 L 52 33"
          fill="none"
          stroke={emerald}
          strokeWidth="3"
        />
        <rect x="38" y="37" width="28" height="10" fill={emerald} />
        <rect x="8" y="54" width="88" height="6" fill="#241e18" />
        <rect x="14" y="54" width="46" height="6" fill={sky} />
        <rect x="8" y="65" width="88" height="6" fill="#241e18" />
        <rect x="34" y="65" width="44" height="6" fill={violet} />
        <rect x="46" y="50" width="2" height="26" fill={amber} />
      </svg>
    ),
  },
  "motion-editor": {
    surface: "#f2f0f5",
    behavior: "Waterfall · Timeline · Drawer",
    art: (
      <svg viewBox="0 0 104 80">
        <circle
          cx="52"
          cy="34"
          r="24"
          fill="none"
          stroke={ink}
          strokeWidth="3"
          strokeDasharray="10 5"
        />
        <polygon points="52,16 68,44 36,44" fill={pink} />
        <rect x="10" y="64" width="34" height="8" fill={ink} />
        <rect x="48" y="64" width="46" height="8" fill={amber} />
        <rect x="44" y="8" width="2" height="68" fill={violet} />
      </svg>
    ),
  },
  "popover-hell": {
    surface: "#16111e",
    isOutlined: true,
    behavior: "spatialMove · Popover · AlertDialog",
    art: (
      <svg viewBox="0 0 104 80">
        <g stroke="#c9a96a" strokeOpacity="0.3" strokeWidth="1">
          <line x1="20" y1="22" x2="52" y2="40" />
          <line x1="52" y1="40" x2="82" y2="24" />
          <line x1="52" y1="40" x2="26" y2="62" />
          <line x1="52" y1="40" x2="80" y2="60" />
        </g>
        <circle cx="20" cy="22" r="3" fill="#c9a96a" fillOpacity="0.45" />
        <circle cx="26" cy="62" r="3" fill="#c9a96a" fillOpacity="0.45" />
        <circle cx="80" cy="60" r="3" fill="#c9a96a" fillOpacity="0.45" />
        <rect
          x="77"
          y="19"
          width="10"
          height="10"
          transform="rotate(45 82 24)"
          fill={emerald}
        />
        <circle
          cx="52"
          cy="40"
          r="11"
          fill="none"
          stroke={sky}
          strokeWidth="2"
        />
        <polygon points="52,32 59,46 52,43 45,46" fill="#e6cf9a" />
        <circle cx="28" cy="36" r="7" fill={red} />
        <rect x="64" y="42" width="16" height="10" rx="2" fill={amber} />
        <rect x="12" y="10" width="26" height="6" rx="2" fill={violet} />
        <circle cx="68" cy="14" r="5" fill={pink} />
      </svg>
    ),
  },
  "menu-tetris": {
    surface: pink,
    behavior: "Roving focus · Arrow keys",
    art: (
      <svg viewBox="0 0 104 80">
        <g fill={ink}>
          <rect x="8" y="4" width="42" height="13" />
          <rect x="36" y="17" width="14" height="13" />
          <rect x="66" y="12" width="14" height="13" />
          <rect x="66" y="25" width="28" height="13" />
          <rect x="66" y="38" width="14" height="13" />
          <rect x="0" y="54" width="104" height="13" />
          <rect x="0" y="67" width="104" height="13" />
        </g>
        <rect x="28" y="54" width="14" height="13" fill={amber} />
        <g fill={pink}>
          <rect x="56" y="54" width="10" height="13" />
          <rect x="14" y="67" width="1.5" height="13" />
          <rect x="42" y="67" width="1.5" height="13" />
          <rect x="70" y="67" width="1.5" height="13" />
        </g>
      </svg>
    ),
  },
};

export const fallbackPreview: Preview = {
  surface: "#17151c",
  isOutlined: true,
  behavior: "Keyboard · Screen reader",
  art: (
    <svg viewBox="0 0 104 80">
      <rect
        x="2"
        y="2"
        width="100"
        height="76"
        fill="none"
        stroke="#9a95a6"
        strokeWidth="2"
        strokeDasharray="6 6"
      />
    </svg>
  ),
};
