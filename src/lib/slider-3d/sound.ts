export interface SoundEngine {
  playStep: () => void;
  playBump: () => void;
  playWarp: (heightRatio: number) => void;
  playCollapse: () => void;
  playRelic: () => void;
  playReset: () => void;
  playVictory: () => void;
  setMuted: (muted: boolean) => void;
  destroy: () => void;
}

export function createSoundEngine(): SoundEngine {
  let ctx: AudioContext | null = null;
  let isMuted = false;
  let lastStepAt = 0;

  function ensureContext() {
    if (isMuted || typeof window === "undefined") return null;
    const AudioCtor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtor) return null;
    ctx ??= new AudioCtor();
    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function tone(
    frequency: number,
    durationSec: number,
    type: OscillatorType,
    volume: number,
    delaySec = 0,
    endFrequency?: number,
  ) {
    const audio = ensureContext();
    if (!audio) return;
    const now = audio.currentTime + delaySec;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, now);
    if (endFrequency !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(40, endFrequency),
        now + durationSec,
      );
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  return {
    playStep() {
      const now = performance.now();
      if (now - lastStepAt < 230) return;
      lastStepAt = now;
      tone(110, 0.045, "triangle", 0.035, 0, 72);
    },
    playBump() {
      tone(95, 0.07, "sawtooth", 0.05, 0, 58);
    },
    playWarp(heightRatio: number) {
      const freq = 180 + Math.max(0, Math.min(1, heightRatio)) * 340;
      tone(freq, 0.06, "sine", 0.05, 0, freq * 0.85);
    },
    playCollapse() {
      tone(340, 0.12, "sawtooth", 0.07, 0, 96);
      tone(520, 0.14, "triangle", 0.06, 0.06, 780);
    },
    playRelic() {
      tone(523, 0.09, "triangle", 0.08, 0);
      tone(659, 0.09, "triangle", 0.08, 0.07);
      tone(1046, 0.18, "triangle", 0.09, 0.14);
    },
    playReset() {
      tone(280, 0.1, "triangle", 0.06, 0, 440);
    },
    playVictory() {
      tone(440, 0.1, "triangle", 0.08, 0);
      tone(554, 0.1, "triangle", 0.08, 0.09);
      tone(659, 0.12, "triangle", 0.08, 0.18);
      tone(880, 0.24, "triangle", 0.09, 0.27);
    },
    setMuted(muted: boolean) {
      isMuted = muted;
    },
    destroy() {
      if (ctx) {
        void ctx.close().catch(() => {});
        ctx = null;
      }
    },
  };
}
