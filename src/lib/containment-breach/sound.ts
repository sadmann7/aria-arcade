export interface SoundEngine {
  playOperatorClick: () => void;
  playAgentStrike: () => void;
  playJammerDeflect: () => void;
  playCloakEngage: () => void;
  playFirewallAlert: () => void;
  playFirewallDenied: () => void;
  playScramPurge: () => void;
  playBreachAlarm: () => void;
  playContainedChime: () => void;
  setMuted: (muted: boolean) => void;
  destroy: () => void;
}

export function createSoundEngine(): SoundEngine {
  let ctx: AudioContext | null = null;
  let isMuted = false;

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
    gain.gain.linearRampToValueAtTime(volume, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  return {
    playOperatorClick() {
      tone(520, 0.045, "triangle", 0.07, 0, 680);
    },
    playAgentStrike() {
      tone(290, 0.11, "sawtooth", 0.06, 0, 150);
    },
    playJammerDeflect() {
      tone(840, 0.06, "square", 0.05, 0, 1180);
      tone(1180, 0.07, "triangle", 0.05, 0.045, 920);
    },
    playCloakEngage() {
      tone(420, 0.12, "sine", 0.06, 0, 220);
    },
    playFirewallAlert() {
      tone(660, 0.14, "sawtooth", 0.08, 0, 880);
      tone(660, 0.14, "sawtooth", 0.08, 0.16, 880);
    },
    playFirewallDenied() {
      tone(523, 0.08, "triangle", 0.08, 0);
      tone(784, 0.13, "triangle", 0.08, 0.07);
    },
    playScramPurge() {
      tone(392, 0.09, "triangle", 0.08, 0);
      tone(523, 0.09, "triangle", 0.08, 0.07);
      tone(784, 0.16, "triangle", 0.09, 0.14);
    },
    playBreachAlarm() {
      tone(220, 0.28, "sawtooth", 0.09, 0, 110);
      tone(180, 0.36, "sawtooth", 0.09, 0.25, 80);
    },
    playContainedChime() {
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
