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

  it('keeps uncatalogued cues on the original synthesizer', () => {
    expect(fantasySamplePath('damage')).toBeUndefined();
    expect(fantasySamplePath('click')).toBe('/audio/arcane-ui/click.mp3');
  });

  it('warms once, falls back early, plays decoded samples, and can stop them on mute', async () => {
    const clip = {};
    const source = { connect: vi.fn(), start: vi.fn(), stop: vi.fn(), disconnect: vi.fn() };
    const ctx = {
      decodeAudioData: vi.fn().mockResolvedValue(clip),
      createBufferSource: vi.fn().mockReturnValue(source),
      createGain: vi.fn().mockReturnValue({ gain: { value: 1 }, connect: vi.fn() }),
    } as unknown as AudioContext;
    const fetch = vi.fn().mockImplementation(async (url: string) => ({
      ok: !url.endsWith('/red.mp3'),
      arrayBuffer: async () => new ArrayBuffer(1),
    }));
    vi.stubGlobal('fetch', fetch);
    const bank = new FantasySamples();
    bank.warm(ctx);
    bank.warm(ctx);
    expect(bank.play(ctx, 'click')).toBe(false);
    await vi.waitFor(() => expect(ctx.decodeAudioData).toHaveBeenCalledTimes(18));
    expect(fetch).toHaveBeenCalledTimes(19);
    expect(bank.play(ctx, 'attack', 'RED')).toBe(false);
    expect(bank.play(ctx, 'attack', 'BLUE')).toBe(true);
    expect(source.start).toHaveBeenCalledOnce();
    bank.stop();
    expect(source.stop).toHaveBeenCalledOnce();
  });
});
