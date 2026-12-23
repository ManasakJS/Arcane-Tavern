import { afterEach, describe, expect, it, vi } from 'vitest';
import { getCollectibleCards, getCardDef } from '@/engine/cardRegistry';
import { audioBus } from './audioBus';
import { VAMPIRE_MANOR_MAID_ID } from '@/vfx/legendarySummon';
import { LEGENDARY_VOICE_IDS, legendaryEffectPath, legendaryVoicePath, LegendaryVoices } from './legendaryVoicePaths';

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('Legendary summon audio', () => {
  it('retains released summon clips, leaving the new staged audio unassigned', () => {
    const cards = getCollectibleCards().filter(c => c.rarity === 'LEGENDARY' && c.type === 'CREATURE' && !c.id.startsWith('gbr-v2-') && !c.id.startsWith('core-white-v2-') && !c.id.startsWith('black-v2-') && !c.id.startsWith('manor-v2-') && !c.id.startsWith('w7-white-') && !c.id.startsWith('dec12-gray-') && !c.id.startsWith('dec13-midas-') && !c.id.startsWith('dec13-purple-') && !c.id.startsWith('dec13-green-') && !['dec12-black-031','dec12-black-032','dec12-black-033','dec12-black-035','dec12-black-086','dec12-blue-020','dec12-purple-eresa-day','dec13-ember-012','dec13-ember-014'].includes(c.id));
    for (const id of ['w7-white-010','w7-white-020','w7-white-030','w7-white-040','dec13-purple-001','dec13-purple-018','dec13-midas-001','dec13-midas-036','dec13-midas-039','dec12-black-031','dec12-black-032','dec12-black-035','dec12-black-086','dec12-blue-020','dec13-ember-012','dec13-ember-014']) expect(legendaryVoicePath(id)).toBeUndefined();
    const staged=getCollectibleCards().filter(c=>c.rarity==='LEGENDARY'&&c.type==='CREATURE'&&(c.id.startsWith('gbr-v2-')||c.id.startsWith('core-white-v2-')));
    expect(staged.length).toBeGreaterThan(0);
    for(const card of staged)expect(legendaryVoicePath(card.id)).toBeUndefined();
    // Compare using the current central retirement registry; historic clips are
    // still available by ID but cannot imply current collection eligibility.
    expect([...LEGENDARY_VOICE_IDS].filter(id=>!getCardDef(id).retired).sort()).toEqual([...cards.map(c => c.id), VAMPIRE_MANOR_MAID_ID].sort());
    expect(legendaryVoicePath(VAMPIRE_MANOR_MAID_ID)).toBe('/audio/summon-dec12-black-044.mp3');
    for (const id of ['ex-red-028','ex-gray-031','glo-grn-015','red-rework-phoenix']) {
      expect(legendaryVoicePath(id)).toBe(`/audio/summon-${id}.mp3`);
    }
    expect(legendaryVoicePath('red-rework-meteor')).toBeUndefined();
    expect(legendaryVoicePath('squire_token')).toBeUndefined();
  });

  it('keeps White Legendary cast and death cue paths separate from summons', () => {
    expect(legendaryEffectPath('dec11-white-052','cast')).toBe('/audio/cast-dec11-white-052.mp3');
    expect(legendaryEffectPath('dec11-white-054','cast')).toBe('/audio/cast-dec11-white-054.mp3');
    expect(legendaryEffectPath('dec11-white-044','final')).toBe('/audio/final-dec11-white-044.mp3');
    expect(legendaryEffectPath('dec11-white-044','cast')).toBeUndefined();
    expect(legendaryEffectPath('red-rework-meteor','cast')).toBeUndefined();
    expect(legendaryVoicePath('dec11-white-052')).toBeUndefined();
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
