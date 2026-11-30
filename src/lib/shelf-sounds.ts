export type ShelfSound = "move" | "select" | "launch" | "back";

export type SoundStyle = "silent" | "ticks" | "arcade";

const storageKey = "ui-combo:shelf-sound";
const moveGapMs = 120;

const listeners = new Set<() => void>();
let context: AudioContext | null = null;
let output: GainNode | null = null;
let noise: AudioBuffer | null = null;
let lastMoveAt = -Infinity;
let hasLaunched = false;

export function readSoundStyle(): SoundStyle {
  if (typeof window === "undefined") return "silent";
  const value = new URLSearchParams(window.location.search).get("sounds");
  return value === "ticks" || value === "arcade" ? value : "silent";
}

export function subscribeSound(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

export function isSoundOn() {
  try {
    return window.localStorage.getItem(storageKey) === "on";
  } catch {
    return false;
  }
}

export function setSoundOn(isOn: boolean) {
  try {
    window.localStorage.setItem(storageKey, isOn ? "on" : "off");
  } catch {}
  for (const listener of listeners) listener();
}

export function takeLaunched() {
  const launched = hasLaunched;
  hasLaunched = false;
  return launched;
}

export function playShelfSound(style: SoundStyle, sound: ShelfSound) {
  if (sound === "launch") hasLaunched = true;
  if (style === "silent" || !isSoundOn()) return;
  if (sound === "move") {
    const now = performance.now();
    if (now - lastMoveAt < moveGapMs) return;
    lastMoveAt = now;
  }
  const ctx = ensureContext();
  if (!ctx || !output) return;
  const at = ctx.currentTime + 0.005;
  const palette = style === "ticks" ? ticks : arcade;
  palette[sound](ctx, output, at);
}

function ensureContext() {
  if (typeof window === "undefined") return null;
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

const ticks: Record<ShelfSound, Voice> = {
  move: (ctx, out, at) =>
    tone(ctx, out, {
      type: "triangle",
      from: 1600,
      at,
      length: 0.025,
      volume: 0.08,
    }),
  select: (ctx, out, at) =>
    tone(ctx, out, {
      type: "sine",
      from: 990,
      to: 740,
      at,
      length: 0.06,
      volume: 0.14,
    }),
  launch: (ctx, out, at) => {
    tone(ctx, out, { type: "sine", from: 740, at, length: 0.09, volume: 0.12 });
    tone(ctx, out, {
      type: "sine",
      from: 1110,
      at: at + 0.04,
      length: 0.09,
      volume: 0.1,
    });
  },
  back: (ctx, out, at) =>
    tone(ctx, out, {
      type: "sine",
      from: 740,
      to: 520,
      at,
      length: 0.07,
      volume: 0.12,
    }),
};

const arcade: Record<ShelfSound, Voice> = {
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
      volume: 0.35,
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
