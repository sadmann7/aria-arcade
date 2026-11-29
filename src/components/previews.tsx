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
