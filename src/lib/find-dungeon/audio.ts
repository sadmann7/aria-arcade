import type { RoomKind } from "./dungeon";

export interface DungeonAudio {
  playLocked: () => void;
  playDiscovery: (kind: RoomKind) => void;
  playMimic: () => void;
  playLoot: () => void;
  playHeal: () => void;
  playVictory: () => void;
  playDefeat: () => void;
  dispose: () => void;
}

export function createDungeonAudio(): DungeonAudio {
  let context: AudioContext | null = null;

  function ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    const AudioCtor =
      window.AudioContext ??
      (window as Window & { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtor) return null;
    if (!context) {
      context = new AudioCtor();
    }
    if (context.state === "suspended") {
      void context.resume().catch(() => {});
    }
    return context;
  }

  function tone(
    frequency: number,
    endFrequency: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    delay = 0,
  ) {
    const ctx = ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, now);
    if (endFrequency !== frequency) {
      oscillator.frequency.exponentialRampToValueAtTime(
        Math.max(20, endFrequency),
        now + duration,
      );
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    oscillator.connect(gain);
    gain.connect(ctx.destination);
    oscillator.start(now);
    oscillator.stop(now + duration + 0.02);
  }

  return {
    playLocked() {
      tone(108, 46, 0.14, "triangle", 0.18, 0);
      tone(74, 38, 0.12, "sine", 0.14, 0.03);
    },
    playDiscovery(kind) {
      if (kind === "key") {
        tone(587.33, 587.33, 0.16, "triangle", 0.12, 0);
        tone(739.99, 739.99, 0.18, "triangle", 0.12, 0.08);
        tone(880, 880, 0.22, "sine", 0.14, 0.16);
        tone(1174.66, 1174.66, 0.34, "sine", 0.12, 0.24);
        return;
      }
      if (kind === "healing") {
        tone(523.25, 523.25, 0.16, "sine", 0.11, 0);
        tone(659.25, 659.25, 0.2, "sine", 0.11, 0.08);
        tone(783.99, 783.99, 0.28, "triangle", 0.1, 0.16);
        return;
      }
      if (kind === "stairs") {
        tone(146.83, 146.83, 0.55, "triangle", 0.14, 0);
        tone(220, 220, 0.52, "sine", 0.11, 0.05);
        tone(293.66, 293.66, 0.48, "sine", 0.1, 0.12);
        return;
      }
      tone(329.63, 440, 0.16, "sine", 0.08, 0);
    },
    playMimic() {
      tone(220, 68, 0.26, "sawtooth", 0.14, 0);
      tone(233.08, 54, 0.3, "square", 0.09, 0.04);
    },
    playLoot() {
      tone(587.33, 880, 0.13, "triangle", 0.1, 0);
      tone(880, 1046.5, 0.14, "sine", 0.08, 0.06);
    },
    playHeal() {
      tone(440, 554.37, 0.18, "sine", 0.1, 0);
      tone(659.25, 880, 0.26, "triangle", 0.1, 0.09);
    },
    playVictory() {
      tone(293.66, 293.66, 0.18, "triangle", 0.12, 0);
      tone(440, 440, 0.18, "triangle", 0.12, 0.1);
      tone(587.33, 587.33, 0.22, "triangle", 0.12, 0.2);
      tone(739.99, 739.99, 0.24, "sine", 0.12, 0.3);
      tone(880, 880, 0.45, "sine", 0.14, 0.4);
    },
    playDefeat() {
      tone(220, 196, 0.2, "sawtooth", 0.09, 0);
      tone(174.61, 146.83, 0.24, "triangle", 0.1, 0.16);
      tone(130.81, 82.41, 0.42, "sine", 0.12, 0.34);
    },
    dispose() {
      if (context && context.state !== "closed") {
        void context.close().catch(() => {});
      }
      context = null;
    },
  };
}
