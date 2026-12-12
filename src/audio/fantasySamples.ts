import type { CardColor } from '@/engine/types';
import type { SfxName } from './sfx';

const UI = {
  hover: 'hover',
  click: 'click',
  draw: 'draw',
  play_minion: 'play',
  heal: 'heal',
  land_tap: 'mana',
  turn_start: 'turn',
  invalid: 'invalid',
  victory: 'victory',
  defeat: 'defeat',
} satisfies Partial<Record<SfxName, string>>;

const ATTACK: Record<CardColor, string> = {
  YELLOW: 'yellow', WHITE: 'white', BLUE: 'blue', BLACK: 'black', RED: 'red',
  GREEN: 'green', GRAY: 'gray', COLORLESS: 'colorless', MULTI: 'multi',
};
const spellColors = Object.values(ATTACK);
const base = import.meta.env.BASE_URL;
const uiPath = (key: string) => `${base}audio/arcane-ui/${key}.mp3`;
const attackPath = (key: string) => `${base}audio/arcane-attacks/${key}.mp3`;

const spellPath = (key: string) => `${base}audio/arcane-spells/${key}.mp3`;

export function fantasySamplePath(name: SfxName, color?: CardColor): string | undefined {
  if (name === 'play_spell') return spellPath(ATTACK[color ?? 'COLORLESS']);
  if (name === 'attack') return attackPath(ATTACK[color ?? 'COLORLESS']);
  const key = (UI as Partial<Record<SfxName, string>>)[name];
  return key ? uiPath(key) : undefined;
}

export class FantasySamples {
  private buffers = new Map<string, AudioBuffer>();
  private active = new Set<AudioBufferSourceNode>();
  private warming = false;

  /** Decode once, after the first interaction. Missing clips retain the procedural fallback. */
  warm(ctx: AudioContext): void {
    if (this.warming) return;
    this.warming = true;
    const urls = [...Object.values(UI).map(uiPath), ...Object.values(ATTACK).map(attackPath), ...spellColors.map(spellPath)];
    for (const url of urls) {
      void fetch(url)
        .then((response) => {
          if (!response.ok) throw new Error('Sound unavailable');
          return response.arrayBuffer();
        })
        .then((bytes) => ctx.decodeAudioData(bytes))
        .then((buffer) => { this.buffers.set(url, buffer); })
        .catch(() => {});
    }
  }

  play(
    ctx: AudioContext,
    name: SfxName,
    color?: CardColor,
    destination?: AudioNode,
  ): boolean {
    const url = fantasySamplePath(name, color);
    const clip = (url ? this.buffers.get(url) : undefined) ??
      (name === 'play_spell' ? this.buffers.get(spellPath('colorless')) : undefined);
    if (!clip) return false;
    const sound = ctx.createBufferSource();
    const gain = ctx.createGain();
    // Transients leave headroom for concurrent damage and armor cues.
    gain.gain.value = name === 'hover' ? 0.24 : name === 'attack' ? 0.58 : name === 'play_spell' ? 0.46 : 0.52;
    if ((name === 'attack' || name === 'click') && sound.playbackRate) {
      sound.playbackRate.value = 0.97 + Math.random() * 0.06;
    }
    sound.buffer = clip;
    sound.connect(gain);
    gain.connect(destination ?? ctx.destination);
    sound.onended = () => {
      this.active.delete(sound);
      sound.disconnect();
      gain.disconnect();
    };
    sound.start();
    this.active.add(sound);
    return true;
  }

  stop(): void {
    for (const sound of this.active) {
      try { sound.stop(); } catch { /* The clip may just have finished. */ }
    }
    this.active.clear();
  }
}
