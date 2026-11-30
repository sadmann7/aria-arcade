export interface AudioEngine {
  unlock: () => void;
  playTeleport: () => void;
  playCorePickup: () => void;
  playRicochet: () => void;
  playGraze: () => void;
  playHit: () => void;
  playEmp: () => void;
  playWaveUp: () => void;
  playGameOver: () => void;
  dispose: () => void;
}

export function createAudioEngine(isEnabled: () => boolean): AudioEngine {
  let context: AudioContext | null = null;
  let lastRicochetAt = 0;
  let lastGrazeAt = 0;

  function ensureContext(): AudioContext | null {
    if (!isEnabled() || typeof window === "undefined") return null;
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

  function tone(
    type: OscillatorType,
    startHz: number,
    endHz: number,
    durationSec: number,
    volume: number,
    delaySec = 0,
  ) {
    const ctx = ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startHz, now);
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(24, endHz),
      now + durationSec,
    );
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  function unlock() {
    ensureContext();
  }

  function playTeleport() {
    tone("triangle", 320, 760, 0.075, 0.12);
    tone("sine", 640, 980, 0.05, 0.06, 0.015);
  }

  function playCorePickup() {
    tone("sine", 523.25, 659.25, 0.11, 0.14, 0);
    tone("triangle", 783.99, 1046.5, 0.15, 0.14, 0.065);
  }

  function playRicochet() {
    const now = performance.now();
    if (now - lastRicochetAt < 110) return;
    lastRicochetAt = now;
    tone("square", 920, 560, 0.045, 0.045);
  }

  function playGraze() {
    const now = performance.now();
    if (now - lastGrazeAt < 80) return;
    lastGrazeAt = now;
    tone("sine", 1320, 1760, 0.05, 0.08);
  }

  function playHit() {
    tone("sawtooth", 180, 48, 0.24, 0.2);
    tone("square", 110, 42, 0.19, 0.12, 0.02);
  }

  function playEmp() {
    tone("sine", 240, 52, 0.38, 0.22);
    tone("triangle", 880, 1480, 0.22, 0.1, 0.04);
    tone("sine", 1320, 440, 0.28, 0.08, 0.08);
  }

  function playWaveUp() {
    tone("triangle", 440, 440, 0.09, 0.12, 0);
    tone("triangle", 554.37, 554.37, 0.09, 0.12, 0.08);
    tone("triangle", 659.25, 880, 0.18, 0.14, 0.16);
  }

  function playGameOver() {
    tone("sawtooth", 392, 349.23, 0.18, 0.14, 0);
    tone("sawtooth", 311.13, 261.63, 0.22, 0.14, 0.16);
    tone("triangle", 233.08, 130.81, 0.42, 0.16, 0.34);
  }

  function dispose() {
    if (!context) return;
    void context.close().catch(() => {});
    context = null;
  }

  return {
    unlock,
    playTeleport,
    playCorePickup,
    playRicochet,
    playGraze,
    playHit,
    playEmp,
    playWaveUp,
    playGameOver,
    dispose,
  };
}
