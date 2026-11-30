"use client";

import {
  cellKey,
  isWallCollapsed,
  MAP_SIZE,
  RELICS,
  WORLD_MAP,
  type WorldState,
} from "@/lib/slider-3d/world";

interface MinimapProps {
  world: WorldState;
}

const CELL_COLORS: Record<number, string> = {
  1: "#3a322a",
  2: "var(--color-primary)",
  3: "#d9564a",
  4: "#34d399",
  5: "#facc15",
};

export function Minimap({ world }: MinimapProps) {
  const tile = 10;
  const size = MAP_SIZE * tile;
  const px = world.player.x * tile;
  const py = world.player.y * tile;
  const coneLen = 28;
  const leftAngle = world.player.angle - 0.54;
  const rightAngle = world.player.angle + 0.54;
  const lx = px + Math.cos(leftAngle) * coneLen;
  const ly = py + Math.sin(leftAngle) * coneLen;
  const rx = px + Math.cos(rightAngle) * coneLen;
  const ry = py + Math.sin(rightAngle) * coneLen;

  return (
    <svg
      role="img"
      aria-label="Labyrinth minimap"
      viewBox={`0 0 ${size} ${size}`}
      className="aspect-square w-full max-w-[11.5rem] rounded-control border border-border bg-background/90"
    >
      {WORLD_MAP.map((row, y) =>
        row.map((cell, x) => {
          if (cell === 0) return null;
          const warp = world.warps[cellKey(x, y)];
          const collapsed = isWallCollapsed(warp);
          const isBent = warp !== undefined && !collapsed;
          return (
            <rect
              key={`${x}-${y}`}
              x={x * tile + 0.5}
              y={y * tile + 0.5}
              width={tile - 1}
              height={tile - 1}
              fill={
                collapsed
                  ? "rgba(56, 189, 248, 0.16)"
                  : isBent
                    ? "#38bdf8"
                    : (CELL_COLORS[cell] ?? "#3a322a")
              }
              stroke={collapsed ? "#38bdf8" : undefined}
              strokeWidth={collapsed ? 0.8 : undefined}
              strokeDasharray={collapsed ? "2 1.5" : undefined}
            />
          );
        }),
      )}

      {RELICS.map((relic) => {
        if (world.collectedRelics.includes(relic.id)) return null;
        return (
          <circle
            key={relic.id}
            cx={relic.x * tile}
            cy={relic.y * tile}
            r={2.8}
            fill="#facc15"
            stroke="var(--color-background)"
            strokeWidth={1}
          />
        );
      })}

      <polygon
        points={`${px},${py} ${lx},${ly} ${rx},${ry}`}
        fill="var(--color-primary)"
        fillOpacity={0.28}
      />
      <circle
        cx={px}
        cy={py}
        r={3}
        fill="var(--color-foreground)"
        stroke="var(--color-background)"
        strokeWidth={1.2}
      />
    </svg>
  );
}
