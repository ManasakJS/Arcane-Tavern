import { existsSync,readFileSync } from 'node:fs';
import { coverageCues } from './spellCoverageCue';
import { join } from 'node:path';
import { describe,expect,it } from 'vitest';
import { getAllCards, type GameEvent } from '@/engine';
import { effekseerFrame,effekseerFrameBlend,effekseerLayerFor,spellGroundLight } from '../effekseerSprites';
import { type SpellAnchors } from '../spellShowcase';
const anchors:SpellAnchors={
  hero:s=>({x:280,y:s==='player'?400:50}),
  target:()=>({x:310,y:170}),
  board:s=>({x:310,y:s==='player'?320:190,width:490}),
  flanks:s=>[{x:75,y:s==='player'?320:190,width:90},{x:520,y:s==='player'?320:190,width:90}],
};
describe('Effekseer sheets for Arcane spells',()=>{
  it('maps every playable cast and generated spell to assets, without an unbounded atlas',()=>{
    const spells=getAllCards().filter(c=>!c.retired&&(c.type==='INSTANT'||c.type==='SORCERY'));
    const kids=new Set(['meteor','burst','smoke'] as string[]);
    for(const card of spells){
      const event:Extract<GameEvent,{type:'SPELL_CAST'}>={
        type:'SPELL_CAST',playerId:'player',id:'fixture_'+card.id,instanceId:'spell',cardId:card.id,
        ...(card.targetRequirement==='NONE'?{}:{target:{kind:'MINION',instanceId:'target'}}),
      };
      const cues=coverageCues(card,event,anchors);
      expect(cues.length,card.id).toBeGreaterThan(0);
      cues.forEach(c=>kids.add(effekseerLayerFor(c)));
    }
    expect(kids.size).toBeGreaterThanOrEqual(11);
    let size=0;
    for(const name of kids){
      const p=join(process.cwd(),'public/fx/effekseer',name+'.webp');
      expect(existsSync(p),name).toBe(true);
      const buf=readFileSync(p);
      expect(buf.subarray(8,12).toString('ascii')).toBe('WEBP');
      size+=buf.length;
    }
    expect(size).toBeLessThan(1_250_000);
  });
  it('blends only focal high-FX passes and keeps reflected light inside the spell timing',()=>{
    expect(effekseerFrameBlend(.5,false,true)).toEqual({first:11,second:12,portion:.5});
    expect(effekseerFrameBlend(.5,true,true).portion).toBe(0);
    expect(effekseerFrameBlend(.5,false,false).portion).toBe(0);
    expect(spellGroundLight('wave',.1)).toBe(0);
    expect(spellGroundLight('wave',.38)).toBeGreaterThan(.4);
    expect(spellGroundLight('wave',1)).toBe(0);
  });
  it('uses fewer frame samples in compact mode without requesting an out-of-bounds frame',()=>{
    const t=Array.from({length:61},(_,i)=>i/60);
    expect(effekseerFrame(0)).toBe(0);
    expect(effekseerFrame(1)).toBe(23);
    expect(new Set(t.map(q=>effekseerFrame(q,true))).size).toBeLessThan(new Set(t.map(q=>effekseerFrame(q))).size);
  });
});
