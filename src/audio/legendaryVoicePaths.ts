import { audioBus } from './audioBus';

// Summon cues are allow-listed, including one Rare cinematic exception.
export const LEGENDARY_VOICE_IDS: ReadonlySet<string> = new Set([
  'aeon_chronomancer',
  'chronos_rex',
  'dec11-blue-035',
  'dec11-blue-038',
  'dec11-blue-042',
  'dec11-blue-065',
  'dec13-frost-001',
  'dec11-grn-king-hedgehog',
  'dec11-white-044',
  'dec11-white-051',
  'dec13-eden-031',
  'dec13-ember-013',
  'dec13-time-007',
  'dec11-white-053',
  'dec11-white-055',
  'dec12-black-044',
  'dreadlord_malakor',
  'ex-black-026',
  'ex-black-027',
  'ex-gray-031',
  'ex-neutral-033',
  'ex-neutral-034',
  'ex-red-028',
  'ex-red-029',
  'ex-red-030',
  'glo-grn-014',
  'glo-grn-015',
  'glo-yel-014',
  'glo-yel-015',
  'glo-yel-023',
  'red-rework-phoenix',
  'timeless_dragon',
  'worldspine_behemoth',
]);

export function legendaryVoicePath(cardId: string): string | undefined {
  return LEGENDARY_VOICE_IDS.has(cardId) ? `${import.meta.env.BASE_URL}audio/summon-${cardId}.mp3` : undefined;
}

export type LegendaryEffectCue = 'cast' | 'final';
const EFFECT_IDS: Readonly<Record<LegendaryEffectCue, ReadonlySet<string>>> = {
  cast: new Set(['dec11-white-052', 'dec11-white-054', 'ex-neutral-036', 'dec12-gray-029','dec13-time-007']),
  final: new Set(['dec11-white-044']),
};

export function legendaryEffectPath(cardId: string, cue: LegendaryEffectCue): string | undefined {
  return EFFECT_IDS[cue].has(cardId) ? `${import.meta.env.BASE_URL}audio/${cue}-${cardId}.mp3` : undefined;
}

/** Lazy-load only the Legendary event sample, not the whole audio pack at startup. */
export class LegendaryVoices {
  private cache = new Map<string, Promise<AudioBuffer>>();
  private active = new Set<AudioBufferSourceNode>();
  private epoch = 0;

  play(ctx: AudioContext, cardId: string, fallback: () => void, cue?: LegendaryEffectCue): boolean {
    const url = cue ? legendaryEffectPath(cardId, cue) : legendaryVoicePath(cardId);
    if (!url) return false;
    const epoch = this.epoch;
    const canPlay = () => {
      const { muted, sfxVolume } = audioBus.getSettings();
      return this.epoch === epoch && ctx.state === 'running' && !muted && sfxVolume > 0;
    };
    let loaded = this.cache.get(url);
    if (!loaded) {
      loaded = fetch(url)
        .then(response => {
          if (!response.ok) throw new Error('Legendary voice unavailable');
          return response.arrayBuffer();
        })
        .then(bytes => ctx.decodeAudioData(bytes))
        .catch(error => {
          this.cache.delete(url);
          throw error;
        });
      this.cache.set(url, loaded);
    }
    const timer = setTimeout(() => {
      expired = true;
      if (canPlay()) fallback();
    }, 1150);
    let expired = false;
    void loaded.then(buffer => {
      if (!canPlay() || expired) return;
      const source = ctx.createBufferSource();
      const gain = ctx.createGain();
      gain.gain.value = 0.82;
      source.buffer = buffer;
      source.connect(gain);
      gain.connect(audioBus.getSfxOutput(ctx));
      source.onended = () => {
        this.active.delete(source);
        source.disconnect();
        gain.disconnect();
      };
      audioBus.duckBgm(cue ? 0.16 : 0.31, buffer.duration + 0.12, 0.55);
      source.start();
      this.active.add(source);
    }).catch(() => {
      if (canPlay() && !expired) fallback();
    }).finally(() => clearTimeout(timer));
    return true;
  }

  stop(): void {
    this.epoch += 1;
    for (const source of this.active) {
      try { source.stop(); } catch { /* may have finished */ }
    }
    this.active.clear();
  }
}
