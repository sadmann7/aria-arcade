import type { WaterfallData } from "@ui-sdk/react/waterfall";

export type TrackId = "kick" | "snare" | "hihat" | "lead";
export type WaveformKind = "square" | "pulse" | "triangle" | "sawtooth";
export type PresetId = "arcade-boss" | "neon-funk" | "cyber-arp" | "blank";

export interface TrackPattern {
  kick: string[];
  snare: string[];
  hihat: string[];
  lead: string[];
}

export interface SynthConfig {
  waveform: WaveformKind;
  bpm: number;
  masterGain: number;
  loopBounds: [number, number];
  adsr: [number, number, number];
  eqBands: [number, number, number];
}

export interface MeterLevels {
  masterLeft: number;
  masterRight: number;
  drumBus: number;
  synthBus: number;
}

export interface TrackMeta {
  id: TrackId;
  label: string;
  groupLabel: string;
  accent: string;
  notes: number[];
}

export const STEP_IDS: string[] = Array.from(
  { length: 16 },
  (_, index) => `step-${index + 1}`,
);

export const TRACKS: TrackMeta[] = [
  {
    id: "kick",
    label: "Kick",
    groupLabel: "Kick steps",
    accent: "#ff5fa2",
    notes: [55, 55, 55, 55, 55, 55, 55, 55, 55, 55, 55, 55, 55, 55, 55, 55],
  },
  {
    id: "snare",
    label: "Snare",
    groupLabel: "Snare steps",
    accent: "#ffc23d",
    notes: [
      180, 180, 180, 180, 180, 180, 180, 180, 180, 180, 180, 180, 180, 180, 180,
      180,
    ],
  },
  {
    id: "hihat",
    label: "Hi-hat",
    groupLabel: "Hi-hat steps",
    accent: "#38bdf8",
    notes: [
      820, 820, 820, 820, 820, 820, 820, 820, 820, 820, 820, 820, 820, 820, 820,
      820,
    ],
  },
  {
    id: "lead",
    label: "Lead",
    groupLabel: "Lead steps",
    accent: "#a78bfa",
    notes: [
      261.63, 311.13, 349.23, 392.0, 466.16, 523.25, 466.16, 392.0, 349.23,
      392.0, 466.16, 523.25, 622.25, 523.25, 466.16, 392.0,
    ],
  },
];

export const WAVEFORMS: { value: WaveformKind; label: string }[] = [
  { value: "square", label: "Square" },
  { value: "pulse", label: "Pulse" },
  { value: "triangle", label: "Triangle" },
  { value: "sawtooth", label: "Sawtooth" },
];

export const PRESETS: {
  value: PresetId;
  label: string;
  bpm: number;
  waveform: WaveformKind;
  pattern: TrackPattern;
}[] = [
  {
    value: "arcade-boss",
    label: "Arcade Boss",
    bpm: 132,
    waveform: "square",
    pattern: {
      kick: ["step-1", "step-5", "step-9", "step-11", "step-13"],
      snare: ["step-5", "step-13", "step-16"],
      hihat: [
        "step-1",
        "step-3",
        "step-5",
        "step-7",
        "step-9",
        "step-11",
        "step-13",
        "step-15",
      ],
      lead: ["step-1", "step-4", "step-7", "step-9", "step-12", "step-15"],
    },
  },
  {
    value: "neon-funk",
    label: "Neon Funk",
    bpm: 116,
    waveform: "pulse",
    pattern: {
      kick: ["step-1", "step-4", "step-9", "step-12"],
      snare: ["step-5", "step-13"],
      hihat: [
        "step-2",
        "step-4",
        "step-6",
        "step-8",
        "step-10",
        "step-12",
        "step-14",
        "step-16",
      ],
      lead: ["step-1", "step-3", "step-6", "step-10", "step-13", "step-14"],
    },
  },
  {
    value: "cyber-arp",
    label: "Cyber Arp",
    bpm: 144,
    waveform: "sawtooth",
    pattern: {
      kick: ["step-1", "step-5", "step-9", "step-13"],
      snare: ["step-9"],
      hihat: ["step-3", "step-7", "step-11", "step-15"],
      lead: [
        "step-1",
        "step-2",
        "step-3",
        "step-5",
        "step-6",
        "step-8",
        "step-9",
        "step-10",
        "step-12",
        "step-13",
        "step-14",
        "step-16",
      ],
    },
  },
  {
    value: "blank",
    label: "Empty Grid",
    bpm: 120,
    waveform: "triangle",
    pattern: {
      kick: [],
      snare: [],
      hihat: [],
      lead: [],
    },
  },
];

export function getPreset(id: PresetId) {
  return PRESETS.find((preset) => preset.value === id) ?? PRESETS[0];
}

export function findPresetByPattern(pattern: TrackPattern) {
  return PRESETS.find((preset) =>
    TRACKS.every((track) => {
      const steps = new Set(pattern[track.id]);
      const presetSteps = preset.pattern[track.id];
      return (
        steps.size === presetSteps.length &&
        presetSteps.every((step) => steps.has(step))
      );
    }),
  );
}

export function stepDurationMs(bpm: number) {
  return Math.round(60_000 / Math.max(40, bpm) / 4);
}

export function stepNumber(stepId: string) {
  return Number.parseInt(stepId.replace("step-", ""), 10);
}

export function buildArrangement(
  pattern: TrackPattern,
  bpm: number,
  loopBounds: [number, number],
): {
  items: WaterfallData;
  totalDuration: number;
  meta: Record<string, { bus: string; hits: number; color: string }>;
} {
  const stepMs = stepDurationMs(bpm);
  const totalDuration = stepMs * 16;
  const loopStartMs = (loopBounds[0] - 1) * stepMs;
  const loopDurationMs = (loopBounds[1] - loopBounds[0] + 1) * stepMs;
  const meta: Record<string, { bus: string; hits: number; color: string }> = {};

  function buildTrackChildren(track: TrackMeta) {
    const activeSteps = pattern[track.id]
      .map(stepNumber)
      .filter((step) => Number.isFinite(step))
      .sort((a, b) => a - b);

    const spans: WaterfallData = [];
    let index = 0;
    while (index < activeSteps.length) {
      const startStep = activeSteps[index];
      if (startStep === undefined) break;
      let endStep = startStep;
      while (
        index + 1 < activeSteps.length &&
        activeSteps[index + 1] === endStep + 1
      ) {
        const nextStep = activeSteps[index + 1];
        if (nextStep === undefined) break;
        endStep = nextStep;
        index++;
      }
      const clipId = `${track.id}-clip-${startStep}`;
      const hits = endStep - startStep + 1;
      spans.push({
        value: clipId,
        label:
          hits === 1
            ? `${track.label} hit #${startStep}`
            : `${track.label} phrase ${startStep}–${endStep}`,
        start: (startStep - 1) * stepMs,
        duration: hits * stepMs,
      });
      meta[clipId] = { bus: track.label, hits, color: track.accent };
      index++;
    }
    return spans;
  }

  const drumHits =
    pattern.kick.length + pattern.snare.length + pattern.hihat.length;
  const [kickTrack, snareTrack, hihatTrack, leadTrack] = TRACKS;
  const kickClips = kickTrack ? buildTrackChildren(kickTrack) : [];
  const snareClips = snareTrack ? buildTrackChildren(snareTrack) : [];
  const hihatClips = hihatTrack ? buildTrackChildren(hihatTrack) : [];
  const leadClips = leadTrack ? buildTrackChildren(leadTrack) : [];

  meta["bus-drums"] = { bus: "Drum Bus", hits: drumHits, color: "#ff5fa2" };
  meta["track-kick"] = {
    bus: "Ch 1",
    hits: pattern.kick.length,
    color: "#ff5fa2",
  };
  meta["track-snare"] = {
    bus: "Ch 2",
    hits: pattern.snare.length,
    color: "#ffc23d",
  };
  meta["track-hihat"] = {
    bus: "Ch 3",
    hits: pattern.hihat.length,
    color: "#38bdf8",
  };
  meta["bus-synth"] = {
    bus: "Synth Bus",
    hits: pattern.lead.length,
    color: "#a78bfa",
  };
  meta["loop-region"] = {
    bus: "Loop",
    hits: loopBounds[1] - loopBounds[0] + 1,
    color: "#34d399",
  };

  const items: WaterfallData = [
    {
      value: "loop-region",
      label: `Loop window (steps ${loopBounds[0]}–${loopBounds[1]})`,
      start: loopStartMs,
      duration: loopDurationMs,
    },
    {
      value: "bus-drums",
      label: "Drum Kit Bus",
      start: 0,
      duration: totalDuration,
      children: [
        {
          value: "track-kick",
          label: "Kick Drum",
          start: 0,
          duration: totalDuration,
          children: kickClips.length > 0 ? kickClips : undefined,
        },
        {
          value: "track-snare",
          label: "Noise Snare",
          start: 0,
          duration: totalDuration,
          children: snareClips.length > 0 ? snareClips : undefined,
        },
        {
          value: "track-hihat",
          label: "Metallic Hi-Hat",
          start: 0,
          duration: totalDuration,
          children: hihatClips.length > 0 ? hihatClips : undefined,
        },
      ],
    },
    {
      value: "bus-synth",
      label: "Chiptune Lead Bus",
      start: 0,
      duration: totalDuration,
      children: leadClips.length > 0 ? leadClips : undefined,
    },
  ];

  return { items, totalDuration, meta };
}

export function computeStepMeters(
  stepIndex: number,
  pattern: TrackPattern,
  masterGain: number,
  muted: boolean,
): MeterLevels {
  if (muted || masterGain <= 0) {
    return { masterLeft: 0, masterRight: 0, drumBus: 0, synthBus: 0 };
  }
  const stepId = `step-${stepIndex + 1}`;
  const kickHit = pattern.kick.includes(stepId) ? 46 : 0;
  const snareHit = pattern.snare.includes(stepId) ? 38 : 0;
  const hatHit = pattern.hihat.includes(stepId) ? 20 : 0;
  const leadHit = pattern.lead.includes(stepId) ? 64 : 0;

  const gainScale = masterGain / 100;
  const drumBus = Math.min(
    100,
    Math.round((kickHit + snareHit + hatHit) * gainScale),
  );
  const synthBus = Math.min(
    100,
    Math.round((leadHit + (stepIndex % 2 === 0 ? 12 : 4)) * gainScale),
  );
  const combined = Math.min(100, Math.round(drumBus * 0.65 + synthBus * 0.55));
  const stereoOffset = stepIndex % 2 === 0 ? 4 : -4;

  return {
    masterLeft: Math.max(0, Math.min(100, combined + stereoOffset)),
    masterRight: Math.max(0, Math.min(100, combined - stereoOffset)),
    drumBus,
    synthBus,
  };
}
