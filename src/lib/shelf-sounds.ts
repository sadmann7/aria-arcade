export type ShelfSound = "move" | "select" | "launch" | "back";

const moveGapMs = 120;
const afterBackMs = 300;

let context: AudioContext | null = null;
let output: GainNode | null = null;
let noise: AudioBuffer | null = null;
let lastMoveAt = -Infinity;
let lastBackAt = -Infinity;

export function playShelfSound(sound: ShelfSound) {
  if (typeof window === "undefined") return;
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive)
    return;
  const now = performance.now();
  if (sound === "move") {
    if (now - lastMoveAt < moveGapMs) return;
    lastMoveAt = now;
  }
  if (sound === "select" && now - lastBackAt < afterBackMs) return;
  if (sound === "back") lastBackAt = now;
  const ctx = ensureContext();
  if (!ctx || !output) return;
  const at = ctx.currentTime + 0.005;
  voices[sound](ctx, output, at);
}

function ensureContext() {
  if (!context) {
    try {
      context = new AudioContext();
      output = context.createGain();
      output.gain.value = 0.5;
      output.connect(context.destination);
      const length = Math.floor(context.sampleRate * 0.05);
      noise = context.createBuffer(1, length, context.sampleRate);
      const channel = noise.getChannelData(0);
      for (let index = 0; index < length; index++) {
        channel[index] = Math.random() * 2 - 1;
      }
    } catch {
      context = null;
      return null;
    }
  }
  if (context.state === "suspended") void context.resume().catch(() => {});
  return context;
}

type Voice = (ctx: AudioContext, destination: AudioNode, at: number) => void;

interface ToneOptions {
  type: OscillatorType;
  from: number;
  to?: number;
  at: number;
  length: number;
  volume: number;
  lowpass?: number;
}

function tone(ctx: AudioContext, destination: AudioNode, options: ToneOptions) {
  const { type, from, to = from, at, length, volume, lowpass } = options;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, at);
  if (to !== from) osc.frequency.exponentialRampToValueAtTime(to, at + length);
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.linearRampToValueAtTime(volume, at + 0.003);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  osc.connect(gain);
  if (lowpass) {
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = lowpass;
    gain.connect(filter);
    filter.connect(destination);
  } else {
    gain.connect(destination);
  }
  osc.start(at);
  osc.stop(at + length + 0.01);
}

function click(
  ctx: AudioContext,
  destination: AudioNode,
  at: number,
  highpass: number,
  volume: number,
) {
  if (!noise) return;
  const source = ctx.createBufferSource();
  source.buffer = noise;
  const filter = ctx.createBiquadFilter();
  filter.type = "highpass";
  filter.frequency.value = highpass;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(volume, at);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.025);
  source.connect(filter);
  filter.connect(gain);
  gain.connect(destination);
  source.start(at);
  source.stop(at + 0.03);
}

const voices: Record<ShelfSound, Voice> = {
  move: (ctx, out, at) =>
    tone(ctx, out, {
      type: "square",
      from: 1319,
      at,
      length: 0.035,
      volume: 0.05,
      lowpass: 3200,
    }),
  select: (ctx, out, at) => {
    for (const [index, note] of [1047, 1568].entries()) {
      tone(ctx, out, {
        type: "square",
        from: note,
        at: at + index * 0.04,
        length: 0.05,
        volume: 0.05,
        lowpass: 3200,
      });
    }
  },
  launch: (ctx, out, at) => {
    click(ctx, out, at, 1800, 0.25);
    tone(ctx, out, {
      type: "triangle",
      from: 180,
      to: 70,
      at,
      length: 0.08,
      volume: 0.22,
    });
    for (const [index, note] of [523, 659, 784, 1047].entries()) {
      tone(ctx, out, {
        type: "square",
        from: note,
        at: at + 0.08 + index * 0.04,
        length: 0.05,
        volume: 0.05,
        lowpass: 3200,
      });
    }
  },
  back: (ctx, out, at) => {
    click(ctx, out, at, 2400, 0.12);
    tone(ctx, out, {
      type: "triangle",
      from: 420,
      to: 140,
      at: at + 0.01,
      length: 0.16,
      volume: 0.2,
    });
  },
};
