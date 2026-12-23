import {
  DEFAULT_AUDIO_SETTINGS,
  clampVolume,
  type AudioSettingsSnapshot,
} from '@/storage/audioSettings';

type WindowWithWebkitAudio = Window & {
  webkitAudioContext?: typeof AudioContext;
};

type UnlockListener = () => void;

function setGainTarget(param: AudioParam | undefined, target: number, time: number, tau = 0.025): void {
  if (!param) return;
  if (typeof param.setTargetAtTime === 'function') {
    param.setTargetAtTime(target, time, tau);
  } else {
    param.value = target;
  }
}

function createTavernImpulseResponse(ctx: AudioContext): AudioBuffer | null {
  if (typeof ctx.createBuffer !== 'function' || !ctx.sampleRate) return null;
  const durationSec = 1.05;
  const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    const data = buffer.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      const env = Math.pow(1 - t, 2.8);
      const white = Math.random() * 2 - 1;
      // Gentle high-frequency damping simulates a warm stone-and-timber tavern hall.
      lp = lp * 0.62 + white * 0.38;
      data[i] = lp * env;
    }
  }
  return buffer;
}

/**
 * Central Web Audio mixer routing SFX (with warm tavern reverb send) and BGM
 * (with ducking) into a master gain and soft DynamicsCompressor limiter.
 */
class MasterAudioBus {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private bgmGain: GainNode | null = null;
  private bgmDuckGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private settings: AudioSettingsSnapshot = { ...DEFAULT_AUDIO_SETTINGS };
  private unlockListeners = new Set<UnlockListener>();

  public getSettings(): AudioSettingsSnapshot {
    return { ...this.settings };
  }

  public applySettings(partial: Partial<AudioSettingsSnapshot>): void {
    this.settings = {
      muted: partial.muted ?? this.settings.muted,
      bgmMuted: partial.bgmMuted ?? this.settings.bgmMuted,
      sfxVolume:
        partial.sfxVolume !== undefined
          ? clampVolume(partial.sfxVolume, this.settings.sfxVolume)
          : this.settings.sfxVolume,
      bgmVolume:
        partial.bgmVolume !== undefined
          ? clampVolume(partial.bgmVolume, this.settings.bgmVolume)
          : this.settings.bgmVolume,
    };
    this.syncGains();
  }

  public onUnlock(listener: UnlockListener): () => void {
    this.unlockListeners.add(listener);
    return () => {
      this.unlockListeners.delete(listener);
    };
  }

  public ensureContext(): AudioContext | null {
    if (this.ctx && this.ctx.state !== 'closed') {
      return this.ctx;
    }
    this.clearGraph();
    if (typeof window === 'undefined') return null;

    const AudioCtx =
      window.AudioContext || (window as WindowWithWebkitAudio).webkitAudioContext;
    if (!AudioCtx) return null;

    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;
      this.buildGraph(ctx);
      this.syncGains();
      return ctx;
    } catch {
      this.clearGraph();
      return null;
    }
  }

  public unlock(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const notify = () => {
      if (ctx.state === 'running') {
        for (const listener of this.unlockListeners) {
          try {
            listener();
          } catch {
            // Audio listeners must never break interaction handlers.
          }
        }
      }
    };

    try {
      if (ctx.state === 'running') {
        notify();
      } else if (ctx.state !== 'closed' && typeof ctx.resume === 'function') {
        void ctx.resume().then(notify).catch(() => {});
      }
    } catch {
      // Ignore autoplay errors prior to user gesture.
    }
  }

  public getSfxOutput(ctx: AudioContext): AudioNode {
    if (this.ctx === ctx && this.sfxGain) {
      return this.sfxGain;
    }
    return ctx.destination;
  }

  public getBgmOutput(ctx: AudioContext): AudioNode {
    if (this.ctx === ctx && this.bgmGain) {
      return this.bgmGain;
    }
    return ctx.destination;
  }

  /** Temporarily attenuates BGM so dramatic cues (legendary, field, victory, defeat) cut through cleanly. */
  public duckBgm(targetLevel = 0.34, holdSec = 0.65, recoverSec = 0.75): void {
    const ctx = this.ctx;
    const duck = this.bgmDuckGain;
    if (!ctx || !duck || ctx.state !== 'running') return;

    const now = ctx.currentTime ?? 0;
    const param = duck.gain;
    try {
      if (typeof param.cancelScheduledValues === 'function') {
        param.cancelScheduledValues(now);
      }
      if (typeof param.setValueAtTime === 'function') {
        param.setValueAtTime(param.value, now);
        param.linearRampToValueAtTime(Math.max(0.1, Math.min(1, targetLevel)), now + 0.05);
        param.setValueAtTime(Math.max(0.1, Math.min(1, targetLevel)), now + holdSec);
        param.linearRampToValueAtTime(1, now + holdSec + recoverSec);
      } else {
        param.value = 1;
      }
    } catch {
      // Ignore Web Audio scheduling errors in partial environments.
    }
  }

  /** Smoothly restores BGM duck gain back to unity (e.g. when a video cutscene ends or is skipped early). */
  public restoreBgm(recoverSec = 0.45): void {
    const ctx = this.ctx;
    const duck = this.bgmDuckGain;
    if (!ctx || !duck || ctx.state !== 'running') return;

    const now = ctx.currentTime ?? 0;
    const param = duck.gain;
    try {
      if (typeof param.cancelScheduledValues === 'function') {
        param.cancelScheduledValues(now);
      }
      if (typeof param.setValueAtTime === 'function') {
        param.setValueAtTime(param.value, now);
        param.linearRampToValueAtTime(1, now + Math.max(0.05, recoverSec));
      } else {
        param.value = 1;
      }
    } catch {
      // Ignore Web Audio scheduling errors in partial environments.
    }
  }

  public getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const length = Math.max(1, Math.floor((ctx.sampleRate || 44100) * 1.0));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate || 44100);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  public resetForTest(): void {
    this.clearGraph();
    this.settings = { ...DEFAULT_AUDIO_SETTINGS };
    this.unlockListeners.clear();
  }

  private clearGraph(): void {
    this.ctx = null;
    this.masterGain = null;
    this.sfxGain = null;
    this.bgmGain = null;
    this.bgmDuckGain = null;
    this.noiseBuffer = null;
  }

  private buildGraph(ctx: AudioContext): void {
    if (typeof ctx.createGain !== 'function') return;

    const masterGain = ctx.createGain();
    const sfxGain = ctx.createGain();
    const bgmGain = ctx.createGain();
    const bgmDuckGain = ctx.createGain();

    this.masterGain = masterGain;
    this.sfxGain = sfxGain;
    this.bgmGain = bgmGain;
    this.bgmDuckGain = bgmDuckGain;
    bgmDuckGain.gain.value = 1;

    let masterOutput: AudioNode = ctx.destination;
    if (typeof ctx.createDynamicsCompressor === 'function') {
      const limiter = ctx.createDynamicsCompressor();
      if (limiter.threshold) limiter.threshold.value = -14;
      if (limiter.knee) limiter.knee.value = 18;
      if (limiter.ratio) limiter.ratio.value = 4;
      if (limiter.attack) limiter.attack.value = 0.004;
      if (limiter.release) limiter.release.value = 0.16;
      limiter.connect(ctx.destination);
      masterOutput = limiter;
    }

    masterGain.connect(masterOutput);
    sfxGain.connect(masterGain);

    // Subtle warm hall reverb send for SFX depth without muddying transients.
    if (typeof ctx.createConvolver === 'function') {
      try {
        const impulse = createTavernImpulseResponse(ctx);
        if (impulse) {
          const convolver = ctx.createConvolver();
          convolver.buffer = impulse;
          const reverbSend = ctx.createGain();
          reverbSend.gain.value = 0.16;
          sfxGain.connect(reverbSend);
          reverbSend.connect(convolver);
          convolver.connect(masterGain);
        }
      } catch {
        // Optional reverb send degrades cleanly to dry path.
      }
    }

    bgmGain.connect(bgmDuckGain);
    bgmDuckGain.connect(masterGain);
  }

  private syncGains(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime ?? 0;

    setGainTarget(this.masterGain?.gain, this.settings.muted ? 0 : 1, now, 0.02);
    setGainTarget(this.sfxGain?.gain, this.settings.muted ? 0 : this.settings.sfxVolume, now, 0.02);
    const bgmLevel =
      this.settings.muted || this.settings.bgmMuted ? 0 : this.settings.bgmVolume;
    setGainTarget(this.bgmGain?.gain, bgmLevel, now, 0.05);
  }
}

export const audioBus = new MasterAudioBus();
