import type * as React from "react";

export interface Cover {
  surface: string;
  banner: { surface: string; ink: string };
  title: { surface?: string; ink: string };
  isOutlined?: boolean;
  spine: string;
  accent: string;
  tags: string;
  sticker: [string, string, string];
  mechanic: string;
  art: React.ReactNode;
  featuredArt?: React.ReactNode;
}

const ink = "#0b0a0d";
const red = "#e5484d";
const amber = "#ffc23d";
const pink = "#ff5fa2";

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

const tetrisBlocks: [number, number, number, number][] = [
  [40, 20, 132, 40],
  [128, 60, 44, 40],
  [232, 64, 44, 40],
  [232, 104, 44, 40],
  [276, 104, 44, 40],
  [232, 144, 44, 40],
  [0, 230, 176, 40],
  [0, 270, 88, 40],
  [200, 230, 172, 40],
  [132, 270, 240, 40],
];

const tetrisSeams: [number, number, number, number][] = [
  [84, 20, 84, 60],
  [128, 20, 128, 60],
  [232, 104, 276, 104],
  [232, 144, 276, 144],
  [44, 230, 44, 270],
  [88, 230, 88, 270],
  [132, 230, 132, 270],
  [244, 230, 244, 270],
  [288, 230, 288, 270],
  [332, 230, 332, 270],
  [44, 270, 44, 310],
  [176, 270, 176, 310],
  [220, 270, 220, 310],
  [264, 270, 264, 310],
  [308, 270, 308, 310],
];

const tetrisKeys: [number, number][] = [
  [50, 37],
  [94, 37],
  [138, 37],
  [138, 77],
  [242, 81],
  [242, 121],
  [286, 121],
  [242, 161],
];

export const covers: Record<string, Cover> = {
  "calendar-snake": {
    surface: "#c9c5d2",
    banner: { surface: ink, ink: "#c9c5d2" },
    title: { ink },
    spine: "#8e879c",
    accent: "#c9c5d2",
    tags: "Days · weeks · quarters",
    sticker: ["Eat", "Cake", "Skip calls"],
    mechanic: "Calendar grid · Selection",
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
    banner: { surface: red, ink },
    title: { ink: red },
    isOutlined: true,
    spine: "#7a1f24",
    accent: red,
    tags: "Screen reader · map · Freedoom",
    sticker: ["24 × 24", "Map", "Cells"],
    mechanic: "Grid · Screen reader",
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
  "doom-pixels": {
    surface: "#f2f0f5",
    banner: { surface: ink, ink: "#f2f0f5" },
    title: { ink },
    spine: "#9a95a6",
    accent: "#f2f0f5",
    tags: "One grid cell per pixel",
    sticker: ["One", "Pixel", "Per cell"],
    mechanic: "Grid · Canvas paint",
    art: (
      <svg viewBox="0 0 104 80">
        <g fill={ink}>
          <rect x="0" y="64" width="104" height="16" />
          <rect x="8" y="56" width="16" height="8" />
          <rect x="40" y="48" width="24" height="16" />
          <rect x="80" y="52" width="16" height="12" />
          <rect x="44" y="20" width="16" height="8" />
          <rect x="40" y="28" width="24" height="20" />
          <rect x="36" y="32" width="4" height="12" />
          <rect x="64" y="32" width="4" height="12" />
        </g>
        <rect x="46" y="22" width="4" height="4" fill={red} />
        <rect x="54" y="22" width="4" height="4" fill={red} />
        <g fill={amber}>
          <rect x="4" y="8" width="4" height="4" />
          <rect x="24" y="0" width="4" height="4" />
          <rect x="88" y="12" width="4" height="4" />
          <rect x="72" y="4" width="4" height="4" />
        </g>
      </svg>
    ),
  },
  "infinite-combobox": {
    surface: amber,
    banner: { surface: ink, ink: amber },
    title: { ink },
    spine: "#c98f12",
    accent: amber,
    tags: "400 layers · escape climbs up",
    sticker: ["400", "Deep", "Layers"],
    mechanic: "Nested comboboxes · Escape",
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
  "menu-tetris": {
    surface: pink,
    banner: { surface: ink, ink: pink },
    title: { surface: ink, ink: pink },
    spine: "#c2185b",
    accent: pink,
    tags: "Toolbars · menubars · tabs",
    sticker: ["Arrow", "Every", "Cell"],
    mechanic: "Roving focus · Arrow keys",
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
    featuredArt: (
      <svg viewBox="0 0 372 310">
        <g fill={ink}>
          {tetrisBlocks.map(([x, y, width, height]) => (
            <rect key={`${x}-${y}`} x={x} y={y} width={width} height={height} />
          ))}
        </g>
        <g stroke={pink} strokeWidth="2">
          {tetrisSeams.map(([x1, y1, x2, y2]) => (
            <line key={`${x1}-${y1}-${x2}`} x1={x1} y1={y1} x2={x2} y2={y2} />
          ))}
        </g>
        <g fill="#f2f0f5">
          {tetrisKeys.map(([x, y]) => (
            <rect key={`${x}-${y}`} x={x} y={y} width="24" height="6" />
          ))}
        </g>
        <rect x="88" y="230" width="44" height="40" fill={amber} />
        <polygon points="102,244 102,258 116,251" fill={ink} />
        <g fill="none" stroke={ink} strokeWidth="2" strokeDasharray="4 4">
          <rect x="176" y="230" width="24" height="40" />
          <rect x="88" y="270" width="44" height="40" />
        </g>
      </svg>
    ),
  },
};

export const fallbackCover: Cover = {
  surface: "#17151c",
  banner: { surface: ink, ink: "#9a95a6" },
  title: { ink: "#f2f0f5" },
  isOutlined: true,
  spine: "#2a2733",
  accent: "#f2f0f5",
  tags: "New on the shelf",
  sticker: ["Just", "New", "In"],
  mechanic: "Keyboard · Screen reader",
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
