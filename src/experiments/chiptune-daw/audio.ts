import {
  computeStepMeters,
  type MeterLevels,
  type SynthConfig,
  type TrackPattern,
  TRACKS,
  type WaveformKind,
} from "./engine";

export interface SynthEngine {
  start: () => void;
  triggerStep: (
    stepIndex: number,
    pattern: TrackPattern,
    config: SynthConfig,
    muted: boolean,
    metronome: boolean,
  ) => MeterLevels;
  readMeters: (fallback: MeterLevels) => MeterLevels;
  dispose: () => void;
}

function mapOscillatorType(waveform: WaveformKind): OscillatorType {
  return waveform === "pulse" ? "square" : waveform;
}

function triggerKick(ctx: AudioContext, destination: AudioNode, time: number) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(140, time);
  osc.frequency.exponentialRampToValueAtTime(38, time + 0.14);
  gain.gain.setValueAtTime(0.85, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.16);
  osc.connect(gain);
  gain.connect(destination);
  osc.start(time);
  osc.stop(time + 0.17);
}

function triggerLead(
  ctx: AudioContext,
  destination: AudioNode,
  time: number,
  frequency: number,
  config: SynthConfig,
) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = mapOscillatorType(config.waveform);
  osc.frequency.setValueAtTime(frequency, time);

  const attackSec = Math.max(0.005, config.adsr[0] / 1000);
  const decaySec = Math.max(0.03, (config.adsr[1] - config.adsr[0]) / 1000);
  const releaseSec = Math.max(0.04, (900 - config.adsr[2]) / 1000);

  gain.gain.setValueAtTime(0.001, time);
  gain.gain.linearRampToValueAtTime(0.32, time + attackSec);
  gain.gain.exponentialRampToValueAtTime(0.16, time + attackSec + decaySec);
  gain.gain.exponentialRampToValueAtTime(
    0.001,
    time + attackSec + decaySec + releaseSec,
  );

  osc.connect(gain);
  gain.connect(destination);
  osc.start(time);
  osc.stop(time + attackSec + decaySec + releaseSec + 0.02);
}

export function createSynthEngine(): SynthEngine {
  let context: AudioContext | null = null;
  let masterGainNode: GainNode | null = null;
  let eqFilter: BiquadFilterNode | null = null;
  let midBand: BiquadFilterNode | null = null;
  let highBand: BiquadFilterNode | null = null;
  let analyser: AnalyserNode | null = null;
  let timeDomainData: Uint8Array<ArrayBuffer> | null = null;
  let noiseBuffer: AudioBuffer | null = null;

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
        masterGainNode = context.createGain();
        eqFilter = context.createBiquadFilter();
        eqFilter.type = "lowshelf";
        eqFilter.gain.value = 4;
        midBand = context.createBiquadFilter();
        midBand.type = "peaking";
        midBand.gain.value = 3;
        highBand = context.createBiquadFilter();
        highBand.type = "highshelf";
        highBand.gain.value = 3;
        analyser = context.createAnalyser();
        analyser.fftSize = 256;
        timeDomainData = new Uint8Array(new ArrayBuffer(analyser.fftSize));

        eqFilter.connect(midBand);
        midBand.connect(highBand);
        highBand.connect(masterGainNode);
        masterGainNode.connect(analyser);
        analyser.connect(context.destination);

        const bufferLength = Math.floor(context.sampleRate * 0.2);
        noiseBuffer = context.createBuffer(1, bufferLength, context.sampleRate);
        const channel = noiseBuffer.getChannelData(0);
        for (let index = 0; index < bufferLength; index++) {
          channel[index] = Math.random() * 2 - 1;
        }
      } catch {
        return null;
      }
    }
    if (context.state === "suspended") {
      void context.resume().catch(() => {});
    }
    return context;
  }

  function triggerNoise(
    ctx: AudioContext,
    destination: AudioNode,
    time: number,
    highpassHz: number,
    durationSec: number,
    volume: number,
  ) {
    if (!noiseBuffer) return;
    const source = ctx.createBufferSource();
    source.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.setValueAtTime(highpassHz, time);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + durationSec);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(destination);
    source.start(time);
    source.stop(time + durationSec + 0.01);
  }

  function triggerStep(
    stepIndex: number,
    pattern: TrackPattern,
    config: SynthConfig,
    muted: boolean,
    metronome: boolean,
  ): MeterLevels {
    const levels = computeStepMeters(
      stepIndex,
      pattern,
      config.masterGain,
      muted,
    );
    if (muted || config.masterGain <= 0) {
      return levels;
    }

    const ctx = ensureContext();
    if (!ctx || !masterGainNode || !eqFilter || !midBand || !highBand) {
      return levels;
    }

    const now = ctx.currentTime;
    masterGainNode.gain.setTargetAtTime(config.masterGain / 100, now, 0.01);
    eqFilter.frequency.setTargetAtTime(config.eqBands[0], now, 0.01);
    midBand.frequency.setTargetAtTime(config.eqBands[1], now, 0.01);
    highBand.frequency.setTargetAtTime(config.eqBands[2], now, 0.01);

    const stepId = `step-${stepIndex + 1}`;
    if (pattern.kick.includes(stepId)) {
      triggerKick(ctx, eqFilter, now);
    }
    if (pattern.snare.includes(stepId)) {
      triggerNoise(ctx, eqFilter, now, 1100, 0.14, 0.35);
    }
    if (pattern.hihat.includes(stepId)) {
      triggerNoise(ctx, eqFilter, now, 5200, 0.05, 0.22);
    }
    if (pattern.lead.includes(stepId)) {
      const freq = TRACKS[3]?.notes[stepIndex % 16] ?? 440;
      triggerLead(ctx, eqFilter, now, freq, config);
    }
    if (metronome && stepIndex % 4 === 0) {
      const click = ctx.createOscillator();
      const clickGain = ctx.createGain();
      click.frequency.setValueAtTime(stepIndex === 0 ? 1320 : 880, now);
      clickGain.gain.setValueAtTime(0.14, now);
      clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
      click.connect(clickGain);
      clickGain.connect(eqFilter);
      click.start(now);
      click.stop(now + 0.035);
    }

    return levels;
  }

  function readMeters(fallback: MeterLevels): MeterLevels {
    if (
      !analyser ||
      !timeDomainData ||
      !context ||
      context.state !== "running"
    ) {
      return fallback;
    }
    analyser.getByteTimeDomainData(timeDomainData);
    let peak = 0;
    for (let index = 0; index < timeDomainData.length; index++) {
      const sample = Math.abs(((timeDomainData[index] ?? 128) - 128) / 128);
      if (sample > peak) peak = sample;
    }
    const audioLevel = Math.min(100, Math.round(peak * 140));
    if (audioLevel <= 2) return fallback;
    return {
      masterLeft: Math.max(fallback.masterLeft, audioLevel),
      masterRight: Math.max(fallback.masterRight, Math.max(0, audioLevel - 4)),
      drumBus: fallback.drumBus,
      synthBus: fallback.synthBus,
    };
  }

  function dispose() {
    if (context) {
      void context.close().catch(() => {});
      context = null;
      masterGainNode = null;
      eqFilter = null;
      midBand = null;
      highBand = null;
      analyser = null;
      timeDomainData = null;
      noiseBuffer = null;
    }
  }

  function start() {
    ensureContext();
  }

  return { start, triggerStep, readMeters, dispose };
}
