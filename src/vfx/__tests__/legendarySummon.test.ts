import { createElement } from 'react';
import { act, render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useGameStore } from '@/store/useGameStore';
import { VfxCanvas } from '@/components/VfxCanvas';
import { ParticleEngine } from '../particleEngine';
import { createMatch, dispatchAction, getAllCards, getCardDef } from '@/engine';
import { getLegendarySummon, fitLegendarySprite, summonChoreography, getLegendarySummonArtwork, sampleDissolveCells } from '../legendarySummon';

describe('Legendary summon presentation', () => {
  it('has unique WebP cutouts for all base legendary creatures, not spells', () => {
    const cards = getAllCards().filter(c => c.rarity === 'LEGENDARY' && c.type === 'CREATURE');
    expect(cards.length).toBeGreaterThanOrEqual(32);
    expect(getLegendarySummon('red-rework-phoenix')?.styles[0].key).toBe('RED');
    const urls = cards.map(c => getLegendarySummonArtwork(c.id));
    expect(urls.every(Boolean)).toBe(true);
    expect(new Set(urls).size).toBe(cards.length);
    expect(getLegendarySummonArtwork('dec13-purple-002')).not.toBe(getLegendarySummonArtwork('dec13-purple-001'));
    expect(getLegendarySummon('squire_token')).toBeNull();
    expect(getLegendarySummon(getAllCards().find(c => c.rarity === 'LEGENDARY' && c.type !== 'CREATURE')!.id)).toBeNull();
  });
  it('preserves both color signatures on dual-color cards and handles neutral cards', () => {
    expect(getLegendarySummon('bloodflame_reaver')?.styles.map(s => s.key)).toEqual(getCardDef('bloodflame_reaver').colors);
    expect(getLegendarySummon('ex-neutral-034')?.styles.map(s => s.key)).toEqual(['COLORLESS']);
    expect(getLegendarySummon('glo-grn-014')?.styles[0].key).toBe('GREEN');
  });
  it('keeps the natural aspect ratio and keeps wide, tall and edge-slot cutouts inside the viewport', () => {
    for (const [ax,ay,iw,ih,vw,vh] of [[26,170,620,390,375,720],[930,134,275,630,960,540],[710,66,640,360,740,350]]) {
      const b = fitLegendarySprite({x:ax,y:ay},iw,ih,vw,vh);
      expect(b.w/b.h).toBeCloseTo(iw/ih);
      expect(b.x-b.w/2).toBeGreaterThanOrEqual(7);
      expect(b.x+b.w/2).toBeLessThanOrEqual(vw-7);
      expect(b.y-b.h).toBeGreaterThanOrEqual(7);
      expect(b.y).toBeLessThanOrEqual(vh-7);
    }
  });
  it('starts small, rises, holds and fades without leaving a ghost', () => {
    expect(summonChoreography(0).alpha).toBe(0);
    expect(summonChoreography(.14).scale).toBeLessThan(summonChoreography(.58).scale);
    expect(summonChoreography(.7).alpha).toBe(1);
    expect(summonChoreography(1.65).alpha).toBeLessThan(1);
    expect(summonChoreography(2.48).alpha).toBe(0);
  });

  it('sheds silhouette pixels into motes without emitting from transparent regions', () => {
    const pixels = new Uint8ClampedArray(8*8*4);
    for (let y=1; y<7; y++) for(let x=2; x<6; x++) {
      pixels[(y*8+x)*4+3] = 255;
    }
    const cells=sampleDissolveCells(pixels, 8, 8, 8);
    expect(cells).toHaveLength(24);
    expect(cells.every(c=>c.x>2/8 && c.x<6/8)).toBe(true);
    expect(Math.min(...cells.filter(c=>c.y<.3).map(c=>c.threshold)))
      .toBeLessThan(Math.min(...cells.filter(c=>c.y>.7).map(c=>c.threshold)));
    expect(sampleDissolveCells(new Uint8ClampedArray(8*8*4),8,8,8)).toEqual([]);
  });

  it('renders a single effect for an actual Hydra summon event without mutating the match', () => {
    const {state} = createMatch({playerDeckId:'green_deck',aiDeckId:'red_deck',aiDifficulty:'normal',seed:5});
    state.phase='PLAYING';
    state.activePlayer='player';
    state.turnStep='MAIN_1';
    state.players.player.hand=[{instanceId:'hydra-test',cardId:'glo-grn-014'}];
    state.players.player.manaPool.GREEN=12;
    const played=dispatchAction(state,{type:'PLAY_CARD',playerId:'player',instanceId:'hydra-test',slotIndex:3});
    const summon=played.events.find(e=>e.type==='MINION_SUMMONED')!;
    expect(summon).toMatchObject({cardId:'glo-grn-014',slotIndex:3});
    const original=useGameStore.getState();
    let scheduled:FrameRequestCallback=()=>{};
    const req=vi.spyOn(window,'requestAnimationFrame').mockImplementation(cb=>{scheduled=cb;return 1;});
    const imageDraw=vi.fn();
    const ambient=vi.spyOn(ParticleEngine.prototype,'isAmbientEnabled').mockReturnValue(false);
    const oldVfx=vi.spyOn(ParticleEngine.prototype,'render').mockImplementation(()=>{});
    const gradient={addColorStop:vi.fn()};
    const ellipse=vi.fn();
    const method=vi.fn();
    const stub={setTransform:method,clearRect:method,ellipse,beginPath:method,stroke:method,moveTo:method,lineTo:method,
      closePath:method,fill:method,fillRect:method,save:method,restore:method,translate:method,rotate:method,
      createRadialGradient:()=>gradient,drawImage:imageDraw};
    const canvas=vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue(stub as unknown as CanvasRenderingContext2D);
    const html=render(createElement('div',{},createElement('div',{'data-target-kind':'MINION','data-target-id':summon.instanceId}),createElement(VfxCanvas)));
    const target=html.container.querySelector('[data-target-kind=MINION]')!;
    const rect=vi.spyOn(target,'getBoundingClientRect').mockReturnValue({left:340,top:260,width:100,height:120} as DOMRect);
    try {
      const before=JSON.stringify(played.state);
      act(()=>useGameStore.setState({activeEvent:summon,gameState:played.state}));
      const start=performance.now()+20;
      act(()=>scheduled(start));
      ellipse.mockClear();
      act(()=>scheduled(start+480));
      const sigilCalls=ellipse.mock.calls.length;
      expect(sigilCalls).toBeGreaterThan(0);
      act(()=>useGameStore.setState({activeEvent:null}));
      act(()=>useGameStore.setState({activeEvent:{...summon}}));
      ellipse.mockClear();
      act(()=>scheduled(start+490));
      expect(ellipse.mock.calls.length).toBe(sigilCalls);
      act(()=>scheduled(start+3000));
      ellipse.mockClear();
      act(()=>scheduled(start+3050));
      expect(ellipse).not.toHaveBeenCalled();
      expect(JSON.stringify(useGameStore.getState().gameState)).toBe(before);
    } finally {
      html.unmount(); rect.mockRestore();canvas.mockRestore();req.mockRestore();ambient.mockRestore();oldVfx.mockRestore();
      useGameStore.setState(original);
    }
  });
});
