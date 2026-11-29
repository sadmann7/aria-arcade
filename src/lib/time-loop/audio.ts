export interface ChronoAudio {
  playPlateToggle: (isActive: boolean, isGhost: boolean) => void;
  playBreakerFlip: (isActive: boolean, isGhost: boolean) => void;
  playRewindSweep: () => void;
  playSpanTick: () => void;
  playParadoxSpark: () => void;
  playVaultUnlock: () => void;
  playVaultClear: () => void;
  dispose: () => void;
}

export function createChronoAudio(): ChronoAudio {
  let context: AudioContext | null = null;

  function ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    const AudioCtor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtor) return null;
    if (!context) {
      try {
        context = new AudioCtor();
      } catch {
        return null;
      }
    }
    if (context.state === "suspended") {
      void context.resume().catch(() => {});
    }
    return context;
  }

  function playTone(
    freqStart: number,
    freqEnd: number,
    durationSec: number,
    waveform: OscillatorType,
    volume: number,
    delaySec = 0,
  ) {
    const ctx = ensureContext();
    if (!ctx) return;
    const start = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = waveform;
    osc.frequency.setValueAtTime(freqStart, start);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(20, freqEnd),
        start + durationSec,
      );
    }
    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, start + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + durationSec + 0.02);
  }

  function playPlateToggle(isActive: boolean, isGhost: boolean) {
    if (isGhost) {
      playTone(isActive ? 520 : 380, isActive ? 780 : 280, 0.13, "sine", 0.11);
      return;
    }
    playTone(
      isActive ? 220 : 260,
      isActive ? 330 : 170,
      0.12,
      "triangle",
      0.14,
    );
  }

  function playBreakerFlip(isActive: boolean, isGhost: boolean) {
    if (isGhost) {
      playTone(
        isActive ? 640 : 420,
        isActive ? 880 : 320,
        0.09,
        "square",
        0.07,
      );
      return;
    }
    playTone(
      isActive ? 410 : 280,
      isActive ? 580 : 190,
      0.08,
      "sawtooth",
      0.09,
    );
  }

  function playRewindSweep() {
    playTone(760, 140, 0.28, "sawtooth", 0.09, 0);
    playTone(220, 560, 0.22, "sine", 0.08, 0.14);
  }

  function playSpanTick() {
    playTone(840, 620, 0.04, "triangle", 0.06);
  }

  function playParadoxSpark() {
    playTone(190, 92, 0.14, "sawtooth", 0.12, 0);
    playTone(460, 130, 0.12, "square", 0.07, 0.05);
  }

  function playVaultUnlock() {
    playTone(392, 392, 0.22, "triangle", 0.11, 0);
    playTone(493.88, 493.88, 0.24, "triangle", 0.11, 0.07);
    playTone(587.33, 587.33, 0.3, "sine", 0.12, 0.14);
  }

  function playVaultClear() {
    playTone(523.25, 523.25, 0.22, "triangle", 0.11, 0);
    playTone(659.25, 659.25, 0.24, "triangle", 0.11, 0.08);
    playTone(783.99, 783.99, 0.28, "triangle", 0.11, 0.16);
    playTone(1046.5, 1046.5, 0.42, "sine", 0.13, 0.24);
  }

  function dispose() {
    if (context) {
      void context.close().catch(() => {});
      context = null;
    }
  }

  return {
    playPlateToggle,
    playBreakerFlip,
    playRewindSweep,
    playSpanTick,
    playParadoxSpark,
    playVaultUnlock,
    playVaultClear,
    dispose,
  };
}
