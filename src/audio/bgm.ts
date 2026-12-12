import { audioBus } from './audioBus';
import type { AudioSettingsSnapshot } from '@/storage/audioSettings';

type ProceduralMood = 'lobby' | 'battle_day' | 'battle_night' | 'battle_tension';
export type BgmMood = ProceduralMood | 'tower_lobby' | 'battle_castle' | 'deck_library' | 'silence';
type AudibleMood = Exclude<BgmMood, 'silence'>;

const RECORDED_TRACKS: Readonly<Partial<Record<AudibleMood, string>>> = {
  tower_lobby: 'emerald-tower',
  battle_castle: 'castle-theme',
  deck_library: 'bards-tale',
};

export function getAppBgmMood(scene: {
  inMatch: boolean; inLibrary: boolean; inPractice: boolean; inTowerMenu?: boolean;
  gameOver: boolean; night: boolean; tension: boolean;
}): BgmMood {
  if (!scene.inMatch) return scene.inLibrary ? 'deck_library' : scene.inTowerMenu ? 'tower_lobby' : 'lobby';
  if (scene.gameOver) return 'silence';
  // One unchanged record over all match turns, not timed to animations or combat.
  if (!scene.inPractice) return 'battle_castle';
  return scene.tension ? 'battle_tension' : scene.night ? 'battle_night' : 'battle_day';
}

interface ActiveLayer {
  mood: Exclude<BgmMood, 'silence'>;
  gain: GainNode;
  stop: () => void;
}

interface MoodConfig {
  bpm: number;
  baseBass: number[];
  arpNotes: number[];
  bellNotes: number[];
  padRoots: number[][];
  drumSteps: number[];
  shakerSteps: number[];
  padGain: number;
  arpGain: number;
  bellGain: number;
  drumGain: number;
}

// D Dorian / Aeolian / Phrygian / Harmonic Minor pitch table (Hz)
const N = {
  A1: 55.0,
  D2: 73.42,
  Eb2: 77.78,
  F2: 87.31,
  G2: 98.0,
  A2: 110.0,
  Bb2: 116.54,
  C3: 130.81,
  Cs3: 138.59,
  D3: 146.83,
  Eb3: 155.56,
  E3: 164.81,
  F3: 174.61,
  G3: 196.0,
  Ab3: 207.65,
  A3: 220.0,
  Bb3: 233.08,
  B3: 246.94,
  C4: 261.63,
  Cs4: 277.18,
  D4: 293.66,
  Eb4: 311.13,
  E4: 329.63,
  F4: 349.23,
  G4: 392.0,
  A4: 440.0,
  Bb4: 466.16,
} as const;

const MOOD_CONFIGS: Record<ProceduralMood, MoodConfig> = {
  lobby: {
    bpm: 78,
    baseBass: [N.D2, 0, 0, 0, N.A2, 0, 0, 0, N.G2, 0, 0, 0, N.A2, 0, N.C3, 0],
    arpNotes: [N.D3, N.A3, N.C4, N.E4, N.D4, N.A3, N.F3, N.A3, N.G3, N.D4, N.F4, N.D4, N.A3, N.E4, N.C4, N.A3],
    bellNotes: [0, 0, 0, N.A4, 0, 0, 0, 0, 0, 0, N.G4, 0, 0, 0, N.E4, 0],
    padRoots: [
      [N.D3, N.A3, N.F4],
      [N.G2, N.D3, N.B3],
    ],
    drumSteps: [1, 0, 0, 0, 0, 0, 0, 0, 0.7, 0, 0, 0, 0, 0, 0, 0],
    shakerSteps: [0, 0, 0.3, 0, 0, 0, 0.25, 0, 0, 0, 0.3, 0, 0, 0, 0.25, 0],
    padGain: 0.055,
    arpGain: 0.085,
    bellGain: 0.04,
    drumGain: 0.065,
  },
  battle_day: {
    bpm: 108,
    baseBass: [N.D2, 0, N.D3, 0, N.F2, 0, N.C3, 0, N.G2, 0, N.D3, 0, N.A2, 0, N.C3, N.A2],
    arpNotes: [N.D3, N.F3, N.A3, N.D4, N.C4, N.A3, N.F3, N.A3, N.G3, N.Bb3, N.D4, N.G4, N.E4, N.C4, N.A3, N.E3],
    bellNotes: [N.A4, 0, 0, 0, N.F4, 0, N.G4, 0, N.D4, 0, 0, 0, N.E4, 0, N.C4, 0],
    padRoots: [
      [N.D3, N.A3, N.F4],
      [N.Bb2, N.F3, N.D4],
    ],
    drumSteps: [1, 0, 0, 0.5, 0, 0, 0.85, 0, 1, 0, 0, 0.45, 0.8, 0, 0.5, 0],
    shakerSteps: [0.4, 0.2, 0.45, 0.2, 0.4, 0.2, 0.45, 0.25, 0.4, 0.2, 0.45, 0.2, 0.4, 0.25, 0.5, 0.3],
    padGain: 0.065,
    arpGain: 0.085,
    bellGain: 0.05,
    drumGain: 0.12,
  },
  battle_night: {
    bpm: 94,
    baseBass: [N.D2, 0, 0, 0, N.Eb2, 0, 0, 0, N.C3, 0, 0, 0, N.A1, 0, N.Eb2, 0],
    arpNotes: [N.D3, N.Eb3, N.G3, N.Bb3, N.A3, N.G3, N.Eb3, 0, N.C3, N.G3, N.Bb3, N.Eb4, N.D4, N.Bb3, N.G3, N.Eb3],
    bellNotes: [0, 0, N.Bb4, 0, 0, N.A4, 0, 0, 0, 0, N.Eb4, 0, 0, N.D4, 0, N.G4],
    padRoots: [
      [N.D3, N.A3, N.Eb4],
      [N.C3, N.G3, N.Eb4],
    ],
    drumSteps: [0.95, 0, 0, 0, 0, 0, 0.65, 0, 0, 0, 0.85, 0, 0, 0, 0.55, 0],
    shakerSteps: [0, 0.25, 0, 0.2, 0, 0.3, 0, 0.2, 0, 0.25, 0, 0.2, 0, 0.35, 0, 0.25],
    padGain: 0.07,
    arpGain: 0.075,
    bellGain: 0.065,
    drumGain: 0.105,
  },
  battle_tension: {
    bpm: 124,
    baseBass: [N.D2, N.D2, 0, N.D3, N.Eb2, 0, N.D2, 0, N.Bb2, 0, N.A2, 0, N.Cs3, 0, N.A2, N.D3],
    arpNotes: [N.D3, N.F3, N.A3, N.D4, N.Cs4, N.A3, N.F3, N.E3, N.D3, N.G3, N.Bb3, N.D4, N.Cs4, N.Bb3, N.A3, N.G3],
    bellNotes: [N.D4, 0, N.F4, 0, N.E4, 0, N.Cs4, 0, N.Bb4, 0, N.A4, 0, N.G4, 0, N.E4, 0],
    padRoots: [
      [N.D3, N.F3, N.A3],
      [N.Cs3, N.E3, N.Bb3],
    ],
    drumSteps: [1, 0, 0.55, 0, 0.9, 0, 0.65, 0.4, 1, 0, 0.6, 0, 0.95, 0.5, 0.8, 0.6],
    shakerSteps: [0.5, 0.3, 0.55, 0.3, 0.5, 0.3, 0.55, 0.35, 0.5, 0.3, 0.55, 0.3, 0.5, 0.4, 0.6, 0.45],
    padGain: 0.075,
    arpGain: 0.09,
    bellGain: 0.055,
    drumGain: 0.145,
  },
};

const FADE_SEC = 0.7;
const SCHEDULER_INTERVAL_MS = 110;
const LOOKAHEAD_SEC = 0.18;

function bgmExternalPaths(mood: AudibleMood): string[] {
  const base = import.meta.env.BASE_URL ?? '/';
  const path = `${base}audio/bgm/`;
  const recording = RECORDED_TRACKS[mood];
  return recording ? [`${path}${recording}.ogg`, `${path}${recording}.wav`] : [`${path}${mood}.mp3`];
}

/**
 * Adaptive Dark-Fantasy BGM engine supporting lobby, battle day/night, tension,
 * and optional external MP3 overrides dropped under `public/audio/bgm/<mood>.mp3`.
 */
export class AdaptiveBgmEngine {
  private mood: BgmMood = 'silence';
  private activeLayer: ActiveLayer | null = null;
  private externalBuffers = new Map<string, AudioBuffer | null>();
  private externalPending = new Map<string, Promise<AudioBuffer | null>>();
  private hidden = false;
  private visibilityBound = false;
  private unlockUnsub: (() => void) | null = null;
  private generation = 0;

  private handleVisibilityChange = (): void => {
    if (typeof document === 'undefined') return;
    this.hidden = document.visibilityState === 'hidden';
    if (this.hidden) {
      this.fadeOutActive(0.25);
    } else if (this.mood !== 'silence') {
      this.startMood(this.mood);
    }
  };

  constructor() {
    this.bindLifecycle();
  }

  public getMood(): BgmMood {
    return this.mood;
  }

  public setMood(nextMood: BgmMood): void {
    if (this.mood === nextMood && (this.activeLayer || nextMood === 'silence')) {
      return;
    }
    this.mood = nextMood;
    if (nextMood === 'silence') {
      this.generation++;
      this.fadeOutActive(FADE_SEC);
      return;
    }
    this.startMood(nextMood);
  }

  public onUserGesture(): void {
    audioBus.unlock();
    if (this.mood !== 'silence' && !this.activeLayer && !this.hidden) {
      this.startMood(this.mood);
    }
  }

  public syncSettings(partial: Partial<AudioSettingsSnapshot>): void {
    audioBus.applySettings(partial);
    const settings = audioBus.getSettings();
    if (settings.muted || settings.bgmMuted) {
      this.fadeOutActive(0.2);
    } else if (this.mood !== 'silence' && !this.activeLayer && !this.hidden) {
      this.startMood(this.mood);
    }
  }

  public stop(): void {
    this.generation++;
    this.fadeOutActive(0.15);
  }

  public dispose(): void {
    this.stop();
    if (this.unlockUnsub) {
      this.unlockUnsub();
      this.unlockUnsub = null;
    }
    if (this.visibilityBound && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
      this.visibilityBound = false;
    }
    this.externalBuffers.clear();
    this.externalPending.clear();
  }

  private bindLifecycle(): void {
    this.unlockUnsub = audioBus.onUnlock(() => {
      if (this.mood !== 'silence' && !this.activeLayer && !this.hidden) {
        this.startMood(this.mood);
      }
    });
    if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
      this.visibilityBound = true;
    }
  }

  private startMood(targetMood: Exclude<BgmMood, 'silence'>): void {
    if (this.hidden) return;
    const settings = audioBus.getSettings();
    if (settings.muted || settings.bgmMuted) return;

    const ctx = audioBus.ensureContext();
    if (!ctx || ctx.state !== 'running') return;
    if (this.activeLayer?.mood === targetMood) return;

    const token = ++this.generation;
    const external = this.externalBuffers.get(targetMood);
    if (external) {
      this.activateExternalLayer(ctx, targetMood, external);
      return;
    }

    // Do not flash the procedural fallback for a moment while a selected
    // recording is downloading; crossfade in when its full loop is decoded.
    const recording = RECORDED_TRACKS[targetMood];
    if (!recording || external === null) this.activateProceduralLayer(ctx, targetMood);
    if (external === undefined) {
      void this.probeExternalTrack(ctx, targetMood).then((buffer) => {
        if (token !== this.generation || this.mood !== targetMood || this.hidden) {
          return;
        }
        const liveSettings = audioBus.getSettings();
        if (liveSettings.muted || liveSettings.bgmMuted) return;
        if (buffer) this.activateExternalLayer(ctx, targetMood, buffer);
        else if (recording) this.activateProceduralLayer(ctx, targetMood);
      });
    }
  }

  private async probeExternalTrack(
    ctx: AudioContext,
    mood: Exclude<BgmMood, 'silence'>,
  ): Promise<AudioBuffer | null> {
    if (this.externalBuffers.has(mood)) {
      return this.externalBuffers.get(mood) ?? null;
    }
    const existing = this.externalPending.get(mood);
    if (existing) return existing;
    if (typeof fetch !== 'function') {
      this.externalBuffers.set(mood, null);
      return null;
    }

    const pending = (async () => {
      for (const url of bgmExternalPaths(mood)) {
        try {
          const response = await fetch(url);
          const type = response.headers?.get?.('content-type') ?? '';
          if (!response.ok || (type && !type.toLowerCase().startsWith('audio/'))) continue;
          return await ctx.decodeAudioData(await response.arrayBuffer());
        } catch {
          // Decode or network failure: older mobile browsers can use the PCM fallback.
        }
      }
      return null;
    })().then((buffer) => {
      this.externalBuffers.set(mood, buffer);
      this.externalPending.delete(mood);
      return buffer;
    });

    this.externalPending.set(mood, pending);
    return pending;
  }

  private fadeOutActive(durationSec: number): void {
    const prev = this.activeLayer;
    this.activeLayer = null;
    if (!prev) return;

    const ctx = audioBus.ensureContext();
    const now = ctx?.currentTime ?? 0;
    try {
      const param = prev.gain.gain;
      if (typeof param.cancelScheduledValues === 'function') {
        param.cancelScheduledValues(now);
      }
      if (typeof param.setValueAtTime === 'function') {
        param.setValueAtTime(param.value, now);
        param.linearRampToValueAtTime(0.0001, now + durationSec);
      } else {
        param.value = 0;
      }
    } catch {
      // Ignore gain ramp errors on shutdown.
    }

    const cleanupDelay = Math.max(20, Math.round(durationSec * 1000) + 40);
    setTimeout(() => {
      prev.stop();
      try {
        prev.gain.disconnect();
      } catch {
        // Already disconnected.
      }
    }, cleanupDelay);
  }

  private activateExternalLayer(
    ctx: AudioContext,
    mood: Exclude<BgmMood, 'silence'>,
    buffer: AudioBuffer,
  ): void {
    if (typeof ctx.createBufferSource !== 'function' || typeof ctx.createGain !== 'function') {
      return;
    }
    this.fadeOutActive(FADE_SEC);

    const layerGain = ctx.createGain();
    const now = ctx.currentTime ?? 0;
    if (typeof layerGain.gain.setValueAtTime === 'function') {
      layerGain.gain.setValueAtTime(0.0001, now);
      layerGain.gain.linearRampToValueAtTime(1, now + FADE_SEC);
    } else {
      layerGain.gain.value = 1;
    }
    layerGain.connect(audioBus.getBgmOutput(ctx));

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.loopStart = 0;
    source.loopEnd = buffer.duration;
    source.connect(layerGain);
    source.start(now);

    this.activeLayer = {
      mood,
      gain: layerGain,
      stop: () => {
        try {
          source.stop();
          source.disconnect();
        } catch {
          // Source already stopped.
        }
      },
    };
  }

  private activateProceduralLayer(
    ctx: AudioContext,
    mood: Exclude<BgmMood, 'silence'>,
  ): void {
    if (typeof ctx.createGain !== 'function' || typeof ctx.createOscillator !== 'function') {
      return;
    }
    this.fadeOutActive(FADE_SEC);

    const fallback = mood === 'battle_castle' ? 'battle_night' : (mood === 'deck_library' || mood === 'tower_lobby') ? 'lobby' : mood;
    const config = MOOD_CONFIGS[fallback];
    const layerGain = ctx.createGain();
    const now = ctx.currentTime ?? 0;
    if (typeof layerGain.gain.setValueAtTime === 'function') {
      layerGain.gain.setValueAtTime(0.0001, now);
      layerGain.gain.linearRampToValueAtTime(1, now + FADE_SEC);
    } else {
      layerGain.gain.value = 1;
    }
    layerGain.connect(audioBus.getBgmOutput(ctx));

    const stepSec = 60 / config.bpm / 2; // Eighth-note grid
    let stepIndex = 0;
    let nextStepTime = now + 0.04;
    let disposed = false;

    const scheduleStep = (step: number, when: number) => {
      const idx = step % 16;

      // 1. Warm bowed pad / drone on bar boundaries (steps 0 and 8)
      if (idx === 0 || idx === 8) {
        const chordIdx = Math.floor(step / 16) % config.padRoots.length;
        const chord = config.padRoots[chordIdx];
        const padDur = stepSec * 8.4;
        for (const freq of chord) {
          this.schedulePadVoice(ctx, layerGain, freq, when, padDur, config.padGain);
        }
      }

      // 2. Deep bass anchor
      const bassFreq = config.baseBass[idx];
      if (bassFreq > 0) {
        this.scheduleBassVoice(ctx, layerGain, bassFreq, when, stepSec * 1.9, config.padGain * 1.35);
      }

      // 3. Plucked lute / arcane harp arpeggio
      const arpFreq = config.arpNotes[idx];
      if (arpFreq > 0) {
        this.schedulePluckVoice(ctx, layerGain, arpFreq, when, stepSec * 1.65, config.arpGain);
      }

      // 4. Arcane bell / chime accent
      const bellFreq = config.bellNotes[idx];
      if (bellFreq > 0) {
        this.scheduleBellVoice(ctx, layerGain, bellFreq, when, stepSec * 2.6, config.bellGain);
      }

      // 5. Frame drum / war drum pulse
      const drumAmt = config.drumSteps[idx];
      if (drumAmt > 0) {
        this.scheduleFrameDrum(ctx, layerGain, when, config.drumGain * drumAmt);
      }

      // 6. Subtle wood/shaker percussion
      const shakerAmt = config.shakerSteps[idx];
      if (shakerAmt > 0) {
        this.scheduleShaker(ctx, layerGain, when, config.drumGain * 0.28 * shakerAmt);
      }
    };

    const tick = () => {
      if (disposed || ctx.state !== 'running') return;
      const horizon = (ctx.currentTime ?? 0) + LOOKAHEAD_SEC;
      if (nextStepTime < (ctx.currentTime ?? 0) - 0.5) {
        nextStepTime = (ctx.currentTime ?? 0) + 0.03;
      }
      while (nextStepTime < horizon) {
        scheduleStep(stepIndex, nextStepTime);
        stepIndex++;
        nextStepTime += stepSec;
      }
    };

    tick();
    const timer = setInterval(tick, SCHEDULER_INTERVAL_MS);

    this.activeLayer = {
      mood,
      gain: layerGain,
      stop: () => {
        disposed = true;
        clearInterval(timer);
      },
    };
  }

  private schedulePadVoice(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    when: number,
    duration: number,
    volume: number,
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, when);

    let output: AudioNode = osc;
    if (typeof ctx.createBiquadFilter === 'function') {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(720, when);
      osc.connect(filter);
      output = filter;
    }

    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(volume, when + Math.min(0.45, duration * 0.35));
    gain.gain.exponentialRampToValueAtTime(0.0001, when + duration);

    output.connect(gain);
    gain.connect(dest);
    osc.start(when);
    osc.stop(when + duration + 0.04);
  }

  private scheduleBassVoice(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    when: number,
    duration: number,
    volume: number,
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, when);

    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(volume, when + 0.035);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + duration);

    osc.connect(gain);
    gain.connect(dest);
    osc.start(when);
    osc.stop(when + duration + 0.03);
  }

  private schedulePluckVoice(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    when: number,
    duration: number,
    volume: number,
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, when);

    let output: AudioNode = osc;
    if (typeof ctx.createBiquadFilter === 'function') {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(Math.min(3400, freq * 5.2), when);
      filter.frequency.exponentialRampToValueAtTime(Math.max(400, freq * 1.5), when + duration);
      osc.connect(filter);
      output = filter;
    }

    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(volume, when + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + duration);

    output.connect(gain);
    gain.connect(dest);
    osc.start(when);
    osc.stop(when + duration + 0.03);
  }

  private scheduleBellVoice(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    when: number,
    duration: number,
    volume: number,
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, when);

    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(volume, when + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + duration);

    osc.connect(gain);
    gain.connect(dest);
    osc.start(when);
    osc.stop(when + duration + 0.03);
  }

  private scheduleFrameDrum(
    ctx: AudioContext,
    dest: AudioNode,
    when: number,
    volume: number,
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(118, when);
    osc.frequency.exponentialRampToValueAtTime(46, when + 0.14);

    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(volume, when + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.2);

    osc.connect(gain);
    gain.connect(dest);
    osc.start(when);
    osc.stop(when + 0.22);
  }

  private scheduleShaker(
    ctx: AudioContext,
    dest: AudioNode,
    when: number,
    volume: number,
  ): void {
    if (typeof ctx.createBufferSource !== 'function' || typeof ctx.createBiquadFilter !== 'function') {
      return;
    }
    const src = ctx.createBufferSource();
    src.buffer = audioBus.getNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2800, when);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.linearRampToValueAtTime(volume, when + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.045);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(dest);
    src.start(when);
    src.stop(when + 0.06);
  }
}

export const bgm = new AdaptiveBgmEngine();
