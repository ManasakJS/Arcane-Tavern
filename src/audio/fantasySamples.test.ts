import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CardColor } from '@/engine/types';
import { FantasySamples, fantasySamplePath } from './fantasySamples';

afterEach(() => vi.unstubAllGlobals());

describe('fantasy audio', () => {
  it('assigns an individual attack clip to each color, with a neutral fallback', () => {
    const colors: CardColor[] = [
      'YELLOW', 'WHITE', 'BLUE', 'BLACK', 'RED', 'GREEN', 'GRAY', 'COLORLESS', 'MULTI',
    ];
    expect(colors.map((color) => fantasySamplePath('attack', color))).toEqual(
      colors.map((color) => `/audio/arcane-attacks/${color.toLowerCase()}.mp3`),
    );
    expect(fantasySamplePath('attack')).toBe(fantasySamplePath('attack', 'COLORLESS'));
  });

  it('assigns a sourced spell cast sample to each color', () => {
    const colors: CardColor[] = [
      'YELLOW', 'WHITE', 'BLUE', 'BLACK', 'RED', 'GREEN', 'GRAY', 'COLORLESS', 'MULTI',
    ];
    expect(colors.map((color) => fantasySamplePath('play_spell', color))).toEqual(
      colors.map((color) => `/audio/arcane-spells/${color.toLowerCase()}.mp3`),
    );
    expect(fantasySamplePath('play_spell')).toBe(fantasySamplePath('play_spell', 'COLORLESS'));
  });

  it('keeps uncatalogued cues on the original synthesizer', () => {
    expect(fantasySamplePath('damage')).toBeUndefined();
    expect(fantasySamplePath('click')).toBe('/audio/arcane-ui/click.mp3');
  });

  it('warms once, falls back early, plays decoded samples, and can stop them on mute', async () => {
    const clip = {};
    const neutralSpell = {};
    const source = { connect: vi.fn(), start: vi.fn(), stop: vi.fn(), disconnect: vi.fn() };
    const ctx = {
      decodeAudioData: vi.fn().mockImplementation(async (bytes: ArrayBuffer) => bytes.byteLength === 2 ? neutralSpell : clip),
      createBufferSource: vi.fn().mockReturnValue(source),
      createGain: vi.fn().mockReturnValue({ gain: { value: 1 }, connect: vi.fn() }),
    } as unknown as AudioContext;
    const fetch = vi.fn().mockImplementation(async (url: string) => ({
      ok: !url.endsWith('/red.mp3'),
      arrayBuffer: async () => new ArrayBuffer(url.endsWith('/arcane-spells/colorless.mp3') ? 2 : 1),
    }));
    vi.stubGlobal('fetch', fetch);
    const bank = new FantasySamples();
    bank.warm(ctx);
    bank.warm(ctx);
    expect(bank.play(ctx, 'click')).toBe(false);
    await vi.waitFor(() => expect(ctx.decodeAudioData).toHaveBeenCalledTimes(26));
    expect(fetch).toHaveBeenCalledTimes(28);
    expect(bank.play(ctx, 'attack', 'RED')).toBe(false);
    expect(bank.play(ctx, 'attack', 'BLUE')).toBe(true);
    expect(source.start).toHaveBeenCalledOnce();
    expect(bank.play(ctx, 'play_spell', 'BLUE')).toBe(true);
    expect((source as unknown as AudioBufferSourceNode).buffer).toBe(clip);
    expect(bank.play(ctx, 'play_spell', 'RED')).toBe(true);
    expect((source as unknown as AudioBufferSourceNode).buffer).toBe(neutralSpell);
    bank.stop();
    expect(source.stop).toHaveBeenCalledOnce();
  });
});
