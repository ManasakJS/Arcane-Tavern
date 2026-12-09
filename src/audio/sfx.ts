import type { CardColor } from '@/engine/types';
import { FantasySamples } from './fantasySamples';

export type SfxName =
  | 'draw'
  | 'play_minion'
  | 'play_spell'
  | 'attack'
  | 'damage'
  | 'heal'
  | 'buff'
  | 'death'
  | 'turn_start'
  | 'rope_tick'
  | 'victory'
  | 'defeat'
  | 'click'
  | 'hover'
  | 'invalid'
  | 'armor'
  | 'legendary'
  | 'tap'
  | 'block'
  | 'poison'
  | 'bleed'
  | 'reanimate'
  | 'day_shift'
  | 'night_shift'
  | 'land_tap'
  | 'field_play'
  | 'resource_use'
  | 'burn'
  | 'freeze'
  | 'phase_out'
  | 'final_trigger'
  | 'emote';

type WindowWithWebkitAudio = Window & {
  webkitAudioContext?: typeof AudioContext;
};

class ProceduralSfx {
  private ctx: AudioContext | null = null;
  private muted = false;
  private noiseBuffer: AudioBuffer | null = null;
  private samples = new FantasySamples();

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) this.samples.stop();
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public play(name: SfxName, color?: CardColor): void {
    if (this.muted) return;

    // Hover only after a gesture has unlocked audio, never as an autoplay attempt.
    if (name === 'hover' && this.ctx?.state !== 'running') return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const ready = () => {
      if (!this.muted && ctx.state === 'running') this.playSound(ctx, name, color);
    };
    try {
      if (ctx.state === 'running') ready();
      else if (ctx.state !== 'closed') void ctx.resume().then(ready).catch(() => {});
    } catch {
      // Audio playback must never break game state transitions.
    }
  }

  private playSound(ctx: AudioContext, name: SfxName, color?: CardColor): void {
    try {
      this.samples.warm(ctx);
      if (this.samples.play(ctx, name, color)) return;

      const now = ctx.currentTime;
      switch (name) {
        case 'hover':
          break;
        case 'invalid':
          this.playTone(ctx, now, 'triangle', 210, 105, 0.12, 0.1);
          break;
        case 'click':
          this.playTone(ctx, now, 'triangle', 680, 320, 0.045, 0.12);
          break;
        case 'draw':
          this.playNoise(ctx, now, 0.11, 1400, 'bandpass', 0.09);
          this.playTone(ctx, now, 'sine', 260, 520, 0.09, 0.06);
          break;
        case 'play_minion':
          this.playTone(ctx, now, 'triangle', 155, 52, 0.16, 0.24);
          this.playNoise(ctx, now, 0.07, 450, 'lowpass', 0.14);
          break;
        case 'play_spell':
          this.playTone(ctx, now, 'sine', 420, 940, 0.22, 0.14);
          this.playTone(ctx, now + 0.04, 'triangle', 660, 1320, 0.2, 0.09);
          this.playTone(ctx, now + 0.08, 'sine', 1320, 1760, 0.16, 0.06);
          this.playNoise(ctx, now + 0.02, 0.12, 2600, 'highpass', 0.05);
          break;
        case 'attack':
          this.playNoise(ctx, now, 0.11, 2100, 'bandpass', 0.17);
          this.playTone(ctx, now, 'sawtooth', 360, 105, 0.14, 0.12);
          this.playTone(ctx, now + 0.01, 'triangle', 1100, 380, 0.06, 0.08);
          break;
        case 'damage':
          this.playTone(ctx, now, 'sine', 120, 36, 0.18, 0.28);
          this.playTone(ctx, now, 'triangle', 480, 140, 0.06, 0.12);
          this.playNoise(ctx, now, 0.1, 850, 'lowpass', 0.17);
          break;
        case 'heal':
          this.playChord(ctx, now, [523.25, 659.25, 783.99], 0.06, 0.24, 'sine', 0.11);
          break;
        case 'buff':
          this.playChord(ctx, now, [392.0, 493.88, 587.33, 783.99], 0.05, 0.22, 'triangle', 0.11);
          break;
        case 'death':
          this.playTone(ctx, now, 'sawtooth', 230, 55, 0.26, 0.14);
          this.playNoise(ctx, now, 0.22, 900, 'lowpass', 0.14);
          break;
        case 'turn_start':
          this.playChord(ctx, now, [293.66, 440.0], 0.09, 0.28, 'triangle', 0.14);
          break;
        case 'rope_tick':
          this.playTone(ctx, now, 'square', 1120, 760, 0.035, 0.06);
          break;
        case 'armor':
          this.playNoise(ctx, now, 0.06, 2400, 'bandpass', 0.12);
          this.playTone(ctx, now, 'triangle', 480, 320, 0.14, 0.14);
          this.playTone(ctx, now + 0.015, 'sine', 960, 1280, 0.22, 0.12);
          break;
        case 'tap':
          this.playNoise(ctx, now, 0.045, 2200, 'bandpass', 0.08);
          this.playTone(ctx, now, 'triangle', 520, 260, 0.055, 0.09);
          break;
        case 'block':
          this.playTone(ctx, now, 'triangle', 220, 88, 0.13, 0.2);
          this.playNoise(ctx, now, 0.07, 1300, 'bandpass', 0.14);
          this.playTone(ctx, now + 0.01, 'sine', 540, 420, 0.09, 0.09);
          break;
        case 'legendary':
          this.playChord(
            ctx,
            now,
            [293.66, 440.0, 587.33, 739.99, 880.0],
            0.075,
            0.48,
            'triangle',
            0.14
          );
          this.playTone(ctx, now, 'sine', 146.83, 293.66, 0.35, 0.12);
          break;
        case 'victory':
          this.playChord(
            ctx,
            now,
            [523.25, 659.25, 783.99, 1046.5],
            0.11,
            0.42,
            'triangle',
            0.15
          );
          break;
        case 'defeat':
          this.playChord(
            ctx,
            now,
            [440.0, 349.23, 293.66, 220.0],
            0.14,
            0.42,
            'sawtooth',
            0.1
          );
          break;
        case 'poison':
          this.playTone(ctx, now, 'sine', 340, 175, 0.22, 0.12);
          this.playTone(ctx, now + 0.04, 'triangle', 480, 220, 0.18, 0.08);
          this.playNoise(ctx, now, 0.16, 1750, 'bandpass', 0.07);
          break;
        case 'bleed':
          this.playNoise(ctx, now, 0.08, 2600, 'bandpass', 0.14);
          this.playTone(ctx, now, 'sawtooth', 520, 130, 0.14, 0.11);
          this.playTone(ctx, now + 0.03, 'sine', 120, 52, 0.15, 0.16);
          break;
        case 'reanimate':
          this.playTone(ctx, now, 'sine', 98, 196, 0.34, 0.14);
          this.playChord(
            ctx,
            now + 0.03,
            [146.83, 174.61, 220.0, 293.66],
            0.07,
            0.34,
            'triangle',
            0.11
          );
          break;
        case 'day_shift':
          this.playChord(
            ctx,
            now,
            [523.25, 659.25, 783.99, 1046.5],
            0.06,
            0.32,
            'sine',
            0.11
          );
          break;
        case 'night_shift':
          this.playTone(ctx, now, 'sine', 220, 130.81, 0.34, 0.12);
          this.playChord(
            ctx,
            now + 0.02,
            [659.25, 493.88, 392.0, 293.66],
            0.07,
            0.34,
            'triangle',
            0.1
          );
          break;
        case 'land_tap':
          this.playTone(ctx, now, 'sine', 784, 1174.66, 0.14, 0.1);
          this.playTone(ctx, now + 0.02, 'triangle', 587.33, 880, 0.12, 0.07);
          this.playNoise(ctx, now, 0.06, 2800, 'highpass', 0.04);
          break;
        case 'field_play':
          this.playTone(ctx, now, 'triangle', 130.81, 261.63, 0.34, 0.18);
          this.playChord(ctx, now + 0.04, [392.0, 523.25, 659.25], 0.06, 0.36, 'sine', 0.12);
          break;
        case 'resource_use':
          this.playTone(ctx, now, 'sine', 523.25, 1046.5, 0.15, 0.12);
          this.playTone(ctx, now + 0.03, 'triangle', 783.99, 1318.5, 0.14, 0.08);
          break;
        case 'burn':
          this.playNoise(ctx, now, 0.18, 1200, 'bandpass', 0.14);
          this.playTone(ctx, now, 'sawtooth', 260, 110, 0.18, 0.1);
          break;
        case 'freeze':
          this.playTone(ctx, now, 'sine', 1480, 2093, 0.14, 0.1);
          this.playNoise(ctx, now, 0.09, 3200, 'highpass', 0.07);
          break;
        case 'phase_out':
          this.playTone(ctx, now, 'sine', 660, 330, 0.24, 0.12);
          this.playTone(ctx, now + 0.04, 'triangle', 990, 440, 0.22, 0.08);
          break;
        case 'final_trigger':
          this.playChord(ctx, now, [220, 329.63, 440, 659.25], 0.05, 0.32, 'triangle', 0.12);
          break;
        case 'emote':
          this.playTone(ctx, now, 'sine', 587.33, 880, 0.09, 0.1);
          this.playTone(ctx, now + 0.06, 'triangle', 880, 1046.5, 0.11, 0.08);
          break;
      }
    } catch {
      // Audio playback must never break game state transitions.
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.ctx && this.ctx.state !== 'closed') {
      return this.ctx;
    }
    this.ctx = null;
    this.noiseBuffer = null;
    this.samples = new FantasySamples();
    if (typeof window === 'undefined') return null;

    const AudioCtx =
      window.AudioContext || (window as WindowWithWebkitAudio).webkitAudioContext;
    if (!AudioCtx) return null;

    try {
      this.ctx = new AudioCtx();
      return this.ctx;
    } catch {
      return null;
    }
  }

  private playTone(
    ctx: AudioContext,
    startTime: number,
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    duration: number,
    volume: number
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, startFreq), startTime);
    if (startFreq !== endFreq) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(20, endFreq),
        startTime + duration
      );
    }

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + Math.min(0.015, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  private playChord(
    ctx: AudioContext,
    startTime: number,
    frequencies: number[],
    stepSeconds: number,
    noteDuration: number,
    type: OscillatorType,
    volume: number
  ): void {
    frequencies.forEach((freq, idx) => {
      this.playTone(
        ctx,
        startTime + idx * stepSeconds,
        type,
        freq,
        freq,
        noteDuration,
        volume
      );
    });
  }

  private playNoise(
    ctx: AudioContext,
    startTime: number,
    duration: number,
    filterFreq: number,
    filterType: BiquadFilterType,
    volume: number
  ): void {
    const buffer = this.getNoiseBuffer(ctx);
    const source = ctx.createBufferSource();
    source.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, startTime);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);

    source.start(startTime);
    source.stop(startTime + duration + 0.02);
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseBuffer.sampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const length = Math.floor(ctx.sampleRate * 0.4);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }
}

export const sfx = new ProceduralSfx();
