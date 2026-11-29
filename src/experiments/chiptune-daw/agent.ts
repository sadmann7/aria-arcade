"use client";

import {
  type AgentStep,
  createAgent,
  registerTools,
} from "@ui-sdk/react/agent";

export interface JamRoutine {
  id: string;
  label: string;
  summary: string;
  steps: AgentStep[];
}

export const JAM_ROUTINES: JamRoutine[] = [
  {
    id: "boss-rush",
    label: "Jam boss rush",
    summary: "148 BPM sawtooth lead with driving kick and tight 1–8 loop.",
    steps: [
      { ref: "Tempo BPM", action: "setValue", args: [148] },
      { ref: "Oscillator waveform", action: "setValue", args: ["sawtooth"] },
      { ref: "Loop bounds", action: "setValue", args: [[1, 8]] },
      {
        ref: "Kick steps",
        action: "setValue",
        args: [["step-1", "step-3", "step-5", "step-7", "step-9", "step-13"]],
      },
      {
        ref: "Lead steps",
        action: "setValue",
        args: [["step-1", "step-2", "step-4", "step-6", "step-7", "step-8"]],
      },
    ],
  },
  {
    id: "acid-funk",
    label: "Jam acid funk",
    summary:
      "118 BPM pulse synth with syncopated snare and full 16-step groove.",
    steps: [
      { ref: "Tempo BPM", action: "setValue", args: [118] },
      { ref: "Oscillator waveform", action: "setValue", args: ["pulse"] },
      { ref: "Loop bounds", action: "setValue", args: [[1, 16]] },
      {
        ref: "Snare steps",
        action: "setValue",
        args: [["step-5", "step-8", "step-13", "step-15"]],
      },
      {
        ref: "Hi-hat steps",
        action: "setValue",
        args: [
          [
            "step-2",
            "step-4",
            "step-6",
            "step-8",
            "step-10",
            "step-12",
            "step-14",
            "step-16",
          ],
        ],
      },
    ],
  },
  {
    id: "ambient-arp",
    label: "Jam dreamy arp",
    summary: "96 BPM triangle wave with soft ADSR envelope and warm EQ.",
    steps: [
      { ref: "Tempo BPM", action: "setValue", args: [96] },
      { ref: "Oscillator waveform", action: "setValue", args: ["triangle"] },
      { ref: "Envelope timing", action: "setValue", args: [[140, 420, 760]] },
      { ref: "EQ bands", action: "setValue", args: [[200, 1200, 3600]] },
      {
        ref: "Lead steps",
        action: "setValue",
        args: [["step-1", "step-3", "step-5", "step-9", "step-11", "step-13"]],
      },
    ],
  },
];

let sharedAgent: ReturnType<typeof createAgent> | null = null;

export function getDawAgent() {
  sharedAgent ??= createAgent();
  return sharedAgent;
}

let jamAgent: ReturnType<typeof createAgent> | null = null;

export function getJamAgent() {
  jamAgent ??= createAgent();
  return jamAgent;
}

export function registerDawWebMcp() {
  const agent = getDawAgent();
  Object.assign(window, { chiptuneAgent: agent });
  const unregister = registerTools(agent, { allow: (step) => !step.confirm });
  return () => {
    unregister();
    Reflect.deleteProperty(window, "chiptuneAgent");
  };
}
