import { audioBus } from './audioBus';

// Only playable, collectible Legendary Creatures get a same-origin summon audio cue.
export const LEGENDARY_VOICE_IDS: ReadonlySet<string> = new Set([
  'aeon_chronomancer',
  'archangel_aurelia',
  'chronos_rex',
  'dec11-blue-035',
  'dec11-blue-038',
  'dec11-blue-042',
  'dec11-blue-065',
  'dec11-grn-king-hedgehog',
  'dreadlord_malakor',
  'ex-black-026',
  'ex-black-027',
  'ex-gray-031',
  'ex-neutral-033',
  'ex-neutral-034',
  'ex-red-028',
  'ex-red-029',
  'ex-red-030',
  'ex-white-030',
  'glo-grn-014',
  'glo-grn-015',
  'glo-yel-014',
  'glo-yel-015',
  'glo-yel-023',
  'red-rework-phoenix',
  'seraph_lumina',
  'timeless_dragon',
  'worldspine_behemoth',
]);

export function legendaryVoicePath(cardId: string): string | undefined {
  return LEGENDARY_VOICE_IDS.has(cardId) ? `${import.meta.env.BASE_URL}audio/summon-${cardId}.mp3` : undefined;
}

/** Lazy-load only the legendary that was summoned, not the whole voice pack at startup. */
export class LegendaryVoices {
  private cache = new Map<string, Promise<AudioBuffer>>();
  private active = new Set<AudioBufferSourceNode>();
  private epoch = 0;

  play(ctx: AudioContext, cardId: string, fallback: () => void): boolean {
    const url = legendaryVoicePath(cardId);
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
      audioBus.duckBgm(0.31, buffer.duration + 0.12, 0.55);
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
