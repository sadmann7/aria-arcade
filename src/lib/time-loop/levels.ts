export const LOOP_DURATION_MS = 8000;
export const SPAN_STEP_MS = 200;
export const MIN_SPAN_MS = 400;
export const MAX_GHOSTS = 2;

export type LevelId =
  | "twin-plates"
  | "airlock-relay"
  | "chrono-triad"
  | "paradox-vault";

export type ControlId =
  | "plate-a"
  | "plate-b"
  | "plate-c"
  | "breaker-alpha"
  | "safety-breaker";

export type GhostId = "ghost-1" | "ghost-2";

export type ActorId = "present" | GhostId;

export type GhostOccupancy = Record<ControlId, GhostId[]>;

export interface PresentOccupancy {
  plateId: ControlId | null;
  breakers: ControlId[];
}

export interface VaultControlSpec {
  id: ControlId;
  label: string;
  shortLabel: string;
  kind: "plate" | "breaker";
  subtitle: string;
  unpoweredSubtitle?: string;
}

interface SecurityWindow {
  start: number;
  end: number;
}

export interface PuzzleLevel {
  id: LevelId;
  code: string;
  name: string;
  selectLabel: string;
  objective: string;
  hint: string;
  junctionLabel: string;
  securityWindow?: SecurityWindow;
  controls: VaultControlSpec[];
}

export const CONTROL_IDS: ControlId[] = [
  "plate-a",
  "plate-b",
  "plate-c",
  "breaker-alpha",
  "safety-breaker",
];

export const GHOST_LABELS: Record<GhostId, string> = {
  "ghost-1": "Ghost 1",
  "ghost-2": "Ghost 2",
};

export const GHOST_COLORS: Record<GhostId, string> = {
  "ghost-1": "#38bdf8",
  "ghost-2": "#a78bfa",
};

export const PRESENT_COLOR = "#ffc23d";
export const UNLOCKED_COLOR = "#34d399";
export const PARADOX_COLOR = "#e5484d";

const DEFAULT_LEVEL: PuzzleLevel = {
  id: "twin-plates",
  code: "01",
  name: "Twin Pressure Plates",
  selectLabel: "01 · Twin Pressure Plates",
  objective:
    "Hold Plate A and Plate B simultaneously to energize the Vault Exit.",
  hint: "Present Self can only stand on one plate at a time. Stand on Plate A, rewind to spawn Ghost 1, then step onto Plate B while Ghost 1 holds Plate A.",
  junctionLabel: "AND",
  controls: [
    {
      id: "plate-a",
      label: "Plate A",
      shortLabel: "A",
      kind: "plate",
      subtitle: "West pressure pad",
    },
    {
      id: "plate-b",
      label: "Plate B",
      shortLabel: "B",
      kind: "plate",
      subtitle: "East pressure pad",
    },
  ],
};

export const PUZZLE_LEVELS: PuzzleLevel[] = [
  DEFAULT_LEVEL,
  {
    id: "airlock-relay",
    code: "02",
    name: "Airlock Relay",
    selectLabel: "02 · Airlock Relay",
    objective:
      "Power the relay with Plate A and Breaker Alpha so Plate B goes live, then hold Plate B.",
    hint: "In Loop 1, engage Plate A and flip Breaker Alpha on, then rewind. While Ghost 1 powers the relay in Loop 2, stand on Plate B to unlock the airlock.",
    junctionLabel: "RELAY",
    controls: [
      {
        id: "plate-a",
        label: "Plate A",
        shortLabel: "A",
        kind: "plate",
        subtitle: "Relay bus pad",
      },
      {
        id: "breaker-alpha",
        label: "Breaker Alpha",
        shortLabel: "α",
        kind: "breaker",
        subtitle: "Relay power switch",
      },
      {
        id: "plate-b",
        label: "Plate B",
        shortLabel: "B",
        kind: "plate",
        subtitle: "Aux lock pad",
        unpoweredSubtitle: "Waiting for Relay bus",
      },
    ],
  },
  {
    id: "chrono-triad",
    code: "03",
    name: "Chrono Triad",
    selectLabel: "03 · Chrono Triad",
    objective:
      "Synchronize all three pressure plates at once using two Ghosts and Present Self.",
    hint: "Record Plate A for Ghost 1, record Plate B for Ghost 2, then hold Plate C yourself. Drag Ghost spans on the Chrono timeline if their windows miss.",
    junctionLabel: "TRIAD",
    controls: [
      {
        id: "plate-a",
        label: "Plate A",
        shortLabel: "A",
        kind: "plate",
        subtitle: "Triad node 1",
      },
      {
        id: "plate-b",
        label: "Plate B",
        shortLabel: "B",
        kind: "plate",
        subtitle: "Triad node 2",
      },
      {
        id: "plate-c",
        label: "Plate C",
        shortLabel: "C",
        kind: "plate",
        subtitle: "Triad node 3",
      },
    ],
  },
  {
    id: "paradox-vault",
    code: "04",
    name: "Paradox Vault",
    selectLabel: "04 · Paradox Vault",
    objective:
      "Align Plate A, Plate B, and Safety Breaker inside the 2.4s–5.6s Security Window.",
    hint: "Safety Breaker trips the barrier if armed outside 2.4s–5.6s. Record Plate A and Safety Breaker, drag or trim spans into the green window, then hold Plate B inside it.",
    junctionLabel: "GATE",
    securityWindow: { start: 2400, end: 5600 },
    controls: [
      {
        id: "plate-a",
        label: "Plate A",
        shortLabel: "A",
        kind: "plate",
        subtitle: "West vault pad",
      },
      {
        id: "safety-breaker",
        label: "Safety Breaker",
        shortLabel: "S",
        kind: "breaker",
        subtitle: "Window-gated switch",
      },
      {
        id: "plate-b",
        label: "Plate B",
        shortLabel: "B",
        kind: "plate",
        subtitle: "East vault pad",
      },
    ],
  },
];

export function isLevelId(value: unknown): value is LevelId {
  return PUZZLE_LEVELS.some((level) => level.id === value);
}

export function getLevelById(id: LevelId): PuzzleLevel {
  return PUZZLE_LEVELS.find((level) => level.id === id) ?? DEFAULT_LEVEL;
}

export function getControlSpec(
  level: PuzzleLevel,
  controlId: ControlId,
): VaultControlSpec | undefined {
  return level.controls.find((control) => control.id === controlId);
}

export function getControlByLabel(
  level: PuzzleLevel,
  label: string | undefined,
): VaultControlSpec | undefined {
  if (!label) return undefined;
  return level.controls.find(
    (control) => control.label.toLowerCase() === label.toLowerCase(),
  );
}

export function emptyGhostOccupancy(): GhostOccupancy {
  return {
    "plate-a": [],
    "plate-b": [],
    "plate-c": [],
    "breaker-alpha": [],
    "safety-breaker": [],
  };
}

export function formatSeconds(ms: number): string {
  return `${(ms / 1000).toFixed(1)}s`;
}

export function formatSpanWindow(start: number, end: number): string {
  return `${formatSeconds(start)}–${formatSeconds(end)}`;
}
