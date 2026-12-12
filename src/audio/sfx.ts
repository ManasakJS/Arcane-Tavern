import type { CardColor } from '@/engine/types';
import { audioBus } from './audioBus';
import { FantasySamples } from './fantasySamples';
import { LegendaryVoices, type LegendaryEffectCue } from './legendaryVoicePaths';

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

const DUCKING_CUES = new Set<SfxName>(['legendary', 'field_play', 'victory', 'defeat']);

const SPELL_PALETTE: Record<CardColor, { root: number; fifth: number; shimmer: number; wave: OscillatorType }> = {
  YELLOW: { root: 440.0, fifth: 659.25, shimmer: 1318.5, wave: 'triangle' },
  WHITE: { root: 523.25, fifth: 783.99, shimmer: 1567.98, wave: 'sine' },
  BLUE: { root: 392.0, fifth: 587.33, shimmer: 1760.0, wave: 'sine' },
  BLACK: { root: 220.0, fifth: 311.13, shimmer: 622.25, wave: 'sawtooth' },
  RED: { root: 293.66, fifth: 440.0, shimmer: 880.0, wave: 'sawtooth' },
  GREEN: { root: 329.63, fifth: 493.88, shimmer: 987.77, wave: 'triangle' },
  GRAY: { root: 349.23, fifth: 523.25, shimmer: 1396.91, wave: 'triangle' },
  COLORLESS: { root: 415.3, fifth: 622.25, shimmer: 1244.51, wave: 'sine' },
  MULTI: { root: 392.0, fifth: 587.33, shimmer: 1479.98, wave: 'triangle' },
};

function jitterFreq(freq: number, spread = 0.025): number {
  return freq * (1 + (Math.random() - 0.5) * 2 * spread);
}

class ProceduralSfx {
  private lastCtx: AudioContext | null = null;
  private samples = new FantasySamples();
  private legendaryVoices = new LegendaryVoices();

  public setMuted(muted: boolean): void {
    audioBus.applySettings({ muted });
    if (muted) {
      this.samples.stop();
      this.stopLegendaryVoices();
    }
  }

  public isMuted(): boolean {
    return audioBus.getSettings().muted;
  }

  public playLegendarySummon(cardId: string): void {
    this.play('legendary', undefined, cardId);
  }

  public stopLegendaryVoices(): void {
    this.legendaryVoices.stop();
  }

  public play(name: SfxName, color?: CardColor, specialCardId?: string, cue?: LegendaryEffectCue): void {
    const settings = audioBus.getSettings();
    if (settings.muted || settings.sfxVolume <= 0) return;

    const ctx = this.ensureContext();
    if (!ctx) return;

    // Hover only after a gesture has unlocked audio, never as an autoplay attempt.
    if (name === 'hover' && ctx.state !== 'running') return;

    const ready = () => {
      const live = audioBus.getSettings();
      if (!live.muted && live.sfxVolume > 0 && ctx.state === 'running') {
        try {
          if (specialCardId && this.legendaryVoices.play(ctx, specialCardId,
            () => this.playSound(ctx, name, color, cue), cue)) return;
        } catch {
          // Fall back to the original chime if an audio feature is unavailable.
        }
        this.playSound(ctx, name, color, cue);
      }
    };
    try {
      if (ctx.state === 'running') ready();
      else if (ctx.state !== 'closed') audioBus.unlock();
      if (ctx.state !== 'running' && ctx.state !== 'closed' && typeof ctx.resume === 'function') {
        void ctx.resume().then(ready).catch(() => {});
      }
    } catch {
      // Audio playback must never break game state transitions.
    }
  }

  private playSound(ctx: AudioContext, name: SfxName, color?: CardColor, cue?: LegendaryEffectCue): void {
    try {
      const dest = audioBus.getSfxOutput(ctx);
      if (DUCKING_CUES.has(name)) {
        audioBus.duckBgm(name === 'victory' || name === 'defeat' ? 0.22 : 0.34, 0.7, 0.8);
      }

      this.samples.warm(ctx);
      // Only card casts opt into the sourced spell clips. Activated abilities keep their cue.
      if ((name !== 'play_spell' || cue === 'cast') && this.samples.play(ctx, name, color, dest)) return;

      const now = ctx.currentTime;
      switch (name) {
        case 'hover':
          break;
        case 'invalid':
          this.playTone(ctx, dest, now, 'triangle', 210, 105, 0.12, 0.1);
          break;
        case 'click':
          this.playTone(ctx, dest, now, 'triangle', jitterFreq(680), 320, 0.045, 0.11);
          break;
        case 'draw':
          this.playNoise(ctx, dest, now, 0.11, 1400, 'bandpass', 0.09);
          this.playTone(ctx, dest, now, 'sine', 260, 520, 0.09, 0.06);
          break;
        case 'play_minion':
          this.playTone(ctx, dest, now, 'triangle', 155, 52, 0.18, 0.24);
          this.playNoise(ctx, dest, now, 0.09, 460, 'lowpass', 0.14);
          break;
        case 'play_spell':
          this.playSpellCue(ctx, dest, now, color);
          break;
        case 'attack':
          this.playNoise(ctx, dest, now, 0.11, 2100, 'bandpass', 0.17);
          this.playTone(ctx, dest, now, 'sawtooth', jitterFreq(360), 105, 0.14, 0.12);
          this.playTone(ctx, dest, now + 0.01, 'triangle', 1100, 380, 0.06, 0.08);
          break;
        case 'damage':
          this.playTone(ctx, dest, now, 'sine', jitterFreq(132), 34, 0.2, 0.28);
          this.playTone(ctx, dest, now, 'triangle', jitterFreq(460), 120, 0.08, 0.13);
          this.playNoise(ctx, dest, now, 0.11, 880, 'lowpass', 0.18);
          break;
        case 'heal':
          this.playChord(ctx, dest, now, [523.25, 659.25, 783.99], 0.06, 0.26, 'sine', 0.11);
          break;
        case 'buff':
          this.playTone(ctx, dest, now, 'triangle', 196, 293.66, 0.22, 0.1);
          this.playChord(ctx, dest, now + 0.02, [392.0, 493.88, 587.33, 783.99], 0.045, 0.26, 'triangle', 0.1);
          break;
        case 'death':
          this.playTone(ctx, dest, now, 'sawtooth', 196, 48, 0.34, 0.13);
          this.playTone(ctx, dest, now, 'sine', 293.66, 146.83, 0.38, 0.11);
          this.playNoise(ctx, dest, now + 0.02, 0.26, 760, 'lowpass', 0.15);
          break;
        case 'turn_start':
          this.playChord(ctx, dest, now, [293.66, 440.0], 0.09, 0.28, 'triangle', 0.14);
          break;
        case 'rope_tick':
          this.playNoise(ctx, dest, now, 0.018, 3200, 'bandpass', 0.045);
          this.playTone(ctx, dest, now, 'triangle', 980, 620, 0.03, 0.05);
          break;
        case 'armor':
          this.playNoise(ctx, dest, now, 0.05, 2900, 'bandpass', 0.11);
          this.playTone(ctx, dest, now, 'triangle', jitterFreq(510), 340, 0.16, 0.13);
          this.playTone(ctx, dest, now + 0.01, 'sine', 1120, 1480, 0.26, 0.1);
          this.playTone(ctx, dest, now + 0.015, 'sine', 1680, 1620, 0.22, 0.06);
          break;
        case 'tap':
          this.playNoise(ctx, dest, now, 0.04, 2100, 'bandpass', 0.08);
          this.playTone(ctx, dest, now, 'triangle', jitterFreq(500), 250, 0.055, 0.085);
          break;
        case 'block':
          this.playTone(ctx, dest, now, 'triangle', 190, 74, 0.16, 0.22);
          this.playNoise(ctx, dest, now, 0.08, 1150, 'bandpass', 0.15);
          this.playTone(ctx, dest, now + 0.01, 'sine', 620, 410, 0.12, 0.09);
          break;
        case 'legendary':
          this.playTone(ctx, dest, now, 'sine', 146.83, 293.66, 0.45, 0.14);
          this.playChord(
            ctx,
            dest,
            now + 0.02,
            [293.66, 440.0, 587.33, 739.99, 880.0, 1174.66],
            0.065,
            0.55,
            'triangle',
            0.12,
          );
          break;
        case 'victory':
          this.playChord(ctx, dest, now, [523.25, 659.25, 783.99, 1046.5], 0.11, 0.44, 'triangle', 0.15);
          break;
        case 'defeat':
          this.playChord(ctx, dest, now, [440.0, 349.23, 293.66, 220.0], 0.14, 0.44, 'sawtooth', 0.1);
          break;
        case 'poison':
          this.playTone(ctx, dest, now, 'sine', 360, 165, 0.24, 0.11);
          this.playTone(ctx, dest, now + 0.05, 'triangle', 495, 215, 0.2, 0.08);
          this.playNoise(ctx, dest, now, 0.2, 1650, 'bandpass', 0.08);
          break;
        case 'bleed':
          this.playNoise(ctx, dest, now, 0.09, 2800, 'bandpass', 0.15);
          this.playTone(ctx, dest, now, 'sawtooth', 540, 120, 0.15, 0.11);
          this.playTone(ctx, dest, now + 0.025, 'sine', 130, 50, 0.16, 0.16);
          break;
        case 'reanimate':
          this.playTone(ctx, dest, now, 'sine', 87.31, 174.61, 0.42, 0.15);
          this.playChord(ctx, dest, now + 0.03, [146.83, 174.61, 220.0, 293.66], 0.075, 0.42, 'triangle', 0.1);
          break;
        case 'day_shift':
          this.playTone(ctx, dest, now, 'sine', 261.63, 523.25, 0.34, 0.1);
          this.playChord(ctx, dest, now + 0.03, [523.25, 659.25, 783.99, 1046.5], 0.055, 0.36, 'sine', 0.1);
          break;
        case 'night_shift':
          this.playTone(ctx, dest, now, 'sine', 220, 110.0, 0.4, 0.13);
          this.playChord(ctx, dest, now + 0.02, [659.25, 493.88, 392.0, 293.66], 0.07, 0.38, 'triangle', 0.095);
          break;
        case 'land_tap':
          this.playTone(ctx, dest, now, 'sine', 784, 1174.66, 0.14, 0.1);
          this.playTone(ctx, dest, now + 0.02, 'triangle', 587.33, 880, 0.12, 0.07);
          this.playNoise(ctx, dest, now, 0.06, 2800, 'highpass', 0.04);
          break;
        case 'field_play':
          this.playTone(ctx, dest, now, 'sine', 98.0, 196.0, 0.45, 0.18);
          this.playNoise(ctx, dest, now, 0.25, 650, 'lowpass', 0.12);
          this.playChord(ctx, dest, now + 0.04, [293.66, 440.0, 587.33, 783.99], 0.06, 0.45, 'triangle', 0.11);
          break;
        case 'resource_use':
          this.playTone(ctx, dest, now, 'sine', 587.33, 1174.66, 0.16, 0.11);
          this.playTone(ctx, dest, now + 0.035, 'triangle', 880, 1396.91, 0.14, 0.08);
          break;
        case 'burn':
          this.playNoise(ctx, dest, now, 0.22, 1100, 'bandpass', 0.15);
          this.playNoise(ctx, dest, now + 0.05, 0.14, 2400, 'highpass', 0.06);
          this.playTone(ctx, dest, now, 'sawtooth', 240, 95, 0.2, 0.1);
          break;
        case 'freeze':
          this.playTone(ctx, dest, now, 'sine', 1567.98, 2349.32, 0.18, 0.09);
          this.playTone(ctx, dest, now + 0.03, 'sine', 2093.0, 2637.02, 0.16, 0.07);
          this.playNoise(ctx, dest, now, 0.1, 3400, 'highpass', 0.07);
          break;
        case 'phase_out':
          this.playTone(ctx, dest, now, 'sine', 740, 310, 0.28, 0.11);
          this.playTone(ctx, dest, now + 0.03, 'triangle', 1046.5, 440, 0.26, 0.08);
          this.playNoise(ctx, dest, now, 0.18, 1900, 'bandpass', 0.05);
          break;
        case 'final_trigger':
          this.playTone(ctx, dest, now, 'sine', 146.83, 110, 0.35, 0.14);
          this.playChord(ctx, dest, now + 0.02, [220, 329.63, 440, 659.25], 0.045, 0.36, 'triangle', 0.11);
          break;
        case 'emote':
          this.playTone(ctx, dest, now, 'sine', 587.33, 880, 0.09, 0.1);
          this.playTone(ctx, dest, now + 0.06, 'triangle', 880, 1046.5, 0.11, 0.08);
          break;
      }
    } catch {
      // Audio playback must never break game state transitions.
    }
  }

  private playSpellCue(
    ctx: AudioContext,
    dest: AudioNode,
    now: number,
    color?: CardColor,
  ): void {
    const palette = SPELL_PALETTE[color ?? 'COLORLESS'];
    this.playTone(ctx, dest, now, palette.wave, palette.root, palette.fifth, 0.24, 0.12);
    this.playTone(ctx, dest, now + 0.04, 'sine', palette.fifth, palette.shimmer, 0.22, 0.085);
    this.playTone(ctx, dest, now + 0.08, 'sine', palette.shimmer, palette.shimmer * 1.25, 0.16, 0.05);
    this.playNoise(ctx, dest, now + 0.015, 0.14, 2400, 'highpass', 0.05);
  }

  private ensureContext(): AudioContext | null {
    const ctx = audioBus.ensureContext();
    if (!ctx) {
      this.lastCtx = null;
      return null;
    }
    if (this.lastCtx !== ctx) {
      this.lastCtx = ctx;
      this.samples = new FantasySamples();
      this.legendaryVoices.stop();
      this.legendaryVoices = new LegendaryVoices();
    }
    return ctx;
  }

  private playTone(
    ctx: AudioContext,
    dest: AudioNode,
    startTime: number,
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    duration: number,
    volume: number,
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, startFreq), startTime);
    if (startFreq !== endFreq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), startTime + duration);
    }

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + Math.min(0.015, duration * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    gain.connect(dest);

    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  private playChord(
    ctx: AudioContext,
    dest: AudioNode,
    startTime: number,
    frequencies: number[],
    stepSeconds: number,
    noteDuration: number,
    type: OscillatorType,
    volume: number,
  ): void {
    frequencies.forEach((freq, idx) => {
      this.playTone(
        ctx,
        dest,
        startTime + idx * stepSeconds,
        type,
        freq,
        freq,
        noteDuration,
        volume,
      );
    });
  }

  private playNoise(
    ctx: AudioContext,
    dest: AudioNode,
    startTime: number,
    duration: number,
    filterFreq: number,
    filterType: BiquadFilterType,
    volume: number,
  ): void {
    const buffer = audioBus.getNoiseBuffer(ctx);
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
    gain.connect(dest);

    source.start(startTime);
    source.stop(startTime + duration + 0.02);
  }
}

export const sfx = new ProceduralSfx();
