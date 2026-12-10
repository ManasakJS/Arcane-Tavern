import { afterEach, describe, expect, it, vi } from 'vitest';
import { getCollectibleCards } from '@/engine/cardRegistry';
import { audioBus } from './audioBus';
import { LEGENDARY_VOICE_IDS, legendaryVoicePath, LegendaryVoices } from './legendaryVoicePaths';

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('Legendary summon audio', () => {
  it('has an allowlisted clip for every collectible Legendary Creature, not spells or tokens', () => {
    const cards = getCollectibleCards().filter(c => c.rarity === 'LEGENDARY' && c.type === 'CREATURE');
    expect(cards).toHaveLength(27);
    expect([...LEGENDARY_VOICE_IDS].sort()).toEqual(cards.map(c => c.id).sort());
    for (const id of ['ex-red-028','ex-gray-031','glo-grn-015','red-rework-phoenix']) {
      expect(legendaryVoicePath(id)).toBe(`/audio/summon-${id}.mp3`);
    }
    expect(legendaryVoicePath('red-rework-meteor')).toBeUndefined();
    expect(legendaryVoicePath('squire_token')).toBeUndefined();
  });

  function mockAudio() {
    const source = { connect: vi.fn(), start: vi.fn(), stop: vi.fn(), disconnect: vi.fn() };
    const ctx = {
      state: 'running',
      decodeAudioData: vi.fn().mockResolvedValue({duration: 2}),
      createBufferSource: vi.fn().mockReturnValue(source),
      createGain: vi.fn().mockReturnValue({gain:{value:1}, connect:vi.fn(),disconnect:vi.fn()}),
    } as unknown as AudioContext;
    vi.spyOn(audioBus,'getSfxOutput').mockReturnValue({} as AudioNode);
    vi.spyOn(audioBus,'duckBgm').mockImplementation(() => {});
    vi.spyOn(audioBus,'getSettings').mockReturnValue({muted:false,sfxVolume:1,bgmVolume:1,bgmMuted:false});
    return {ctx, source};
  }

  it('loads on demand, reuses a decoded clip and stops playback when the session ends', async () => {
    const {ctx,source} = mockAudio();
    const fetch = vi.fn().mockResolvedValue({ok:true,arrayBuffer:async()=>new ArrayBuffer(1)});
    vi.stubGlobal('fetch',fetch);
    const player = new LegendaryVoices();
    const fallback = vi.fn();
    expect(player.play(ctx,'red-rework-phoenix',fallback)).toBe(true);
    await vi.waitFor(() => expect(source.start).toHaveBeenCalledOnce());
    player.play(ctx,'red-rework-phoenix',fallback);
    await vi.waitFor(() => expect(source.start).toHaveBeenCalledTimes(2));
    expect(fetch).toHaveBeenCalledOnce();
    expect(fallback).not.toHaveBeenCalled();
    player.stop();
    expect(source.stop).toHaveBeenCalledOnce();
  });

  it('uses the original cue when a sample is missing and discards a pending sample on cancel', async () => {
    const {ctx,source} = mockAudio();
    vi.stubGlobal('fetch',vi.fn().mockResolvedValue({ok:false}));
    const player = new LegendaryVoices();
    const fallback = vi.fn();
    player.play(ctx,'ex-red-028',fallback);
    await vi.waitFor(() => expect(fallback).toHaveBeenCalledOnce());
    player.play(ctx,'red-rework-phoenix',fallback);
    player.stop();
    await new Promise(resolve => setTimeout(resolve,0));
    expect(fallback).toHaveBeenCalledOnce();
    expect(source.start).not.toHaveBeenCalled();
  });
});
