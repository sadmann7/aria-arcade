import type { ControlPowerState, RoomEvaluation } from "@/lib/time-loop/engine";

import {
  GHOST_COLORS,
  PARADOX_COLOR,
  PRESENT_COLOR,
  type PuzzleLevel,
  UNLOCKED_COLOR,
} from "@/lib/time-loop/levels";

interface VaultConduitsProps {
  level: PuzzleLevel;
  evaluation: RoomEvaluation;
}

function getConduitStroke(
  state: ControlPowerState,
  isUnlocked: boolean,
  isTripped: boolean,
): string {
  if (isTripped) return PARADOX_COLOR;
  if (isUnlocked) return UNLOCKED_COLOR;
  if (state.ghosts.includes("ghost-1")) return GHOST_COLORS["ghost-1"];
  if (state.ghosts.includes("ghost-2")) return GHOST_COLORS["ghost-2"];
  if (state.isPresent) return PRESENT_COLOR;
  return "var(--color-border)";
}

export function VaultConduits({ level, evaluation }: VaultConduitsProps) {
  const nodeXs = level.controls.length === 2 ? [150, 450] : [100, 300, 500];
  const junctionStroke = evaluation.isBarrierTripped
    ? PARADOX_COLOR
    : evaluation.isUnlocked
      ? UNLOCKED_COLOR
      : undefined;

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 600 68"
      className="my-0.5 hidden h-11 w-full sm:block"
      preserveAspectRatio="none"
    >
      {level.controls.map((control, index) => {
        const x = nodeXs[index] ?? 300;
        const state = evaluation.controls[control.id];
        const isTripped =
          control.id === "safety-breaker" && evaluation.isBarrierTripped;
        const isLit = state.isEnergized || evaluation.isUnlocked;
        return (
          <path
            key={control.id}
            d={`M ${x} 0 L ${x} 24 L 300 24 L 300 36`}
            fill="none"
            stroke={getConduitStroke(state, evaluation.isUnlocked, isTripped)}
            strokeWidth={isLit ? 3 : 2}
            strokeDasharray={isLit ? undefined : "5 5"}
          />
        );
      })}

      {level.id === "airlock-relay" && (
        <path
          d="M 100 12 L 500 12"
          fill="none"
          stroke={
            evaluation.isRelayPowered
              ? evaluation.isUnlocked
                ? UNLOCKED_COLOR
                : GHOST_COLORS["ghost-1"]
              : "var(--color-divider)"
          }
          strokeWidth={evaluation.isRelayPowered ? 2.5 : 1.5}
          strokeDasharray={evaluation.isRelayPowered ? undefined : "4 4"}
        />
      )}

      <path
        d="M 300 44 L 300 68"
        fill="none"
        stroke={junctionStroke ?? "var(--color-border)"}
        strokeWidth={evaluation.isUnlocked ? 3.5 : 2}
      />

      <rect
        x="256"
        y="24"
        width="88"
        height="22"
        rx="3"
        fill="var(--color-card)"
        stroke={junctionStroke ?? "var(--color-input)"}
        strokeWidth="1.5"
      />
      <text
        x="300"
        y="39"
        textAnchor="middle"
        fill={
          evaluation.isBarrierTripped
            ? "#fca5a5"
            : evaluation.isUnlocked
              ? "#6ee7b7"
              : "var(--color-muted-foreground)"
        }
        fontSize="10"
        fontFamily="ui-monospace, monospace"
        fontWeight="700"
      >
        {level.junctionLabel}
      </text>
    </svg>
  );
}
