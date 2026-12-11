import {describe, expect, it} from 'vitest';
import {getCardDef,type GameEvent} from '../../engine';
import {armorySignature,ARMORY_SIGNATURE_MS} from '../armorySignature';
import {planSpellShowcase,type SpellAnchors} from '../spellShowcase';
import {spellMotionLifetime} from '../spellMotion';

const anchors:SpellAnchors={
  hero:s=>({x:s==='player'?90:550,y:s==='player'?380:100}),
  board:s=>({x:300,y:s==='player'?370:140,width:570}),
  target:r=>r.kind==='MINION'?{x:388,y:r.instanceId==='ally'?330:180}:null,
  owner:r=>r.kind==='MINION'&&r.instanceId==='ally'?'player':'ai'
};
function cues(cardId:string,target?:string) {
  const cast:Extract<GameEvent,{type:'SPELL_CAST'}>={id:'test',type:'SPELL_CAST',cardId,instanceId:'hand',playerId:'player',
    ...(target?{target:{kind:'MINION',instanceId:target}}:{})};
  return planSpellShowcase(getCardDef(cardId),cast,anchors);
}
describe('signature armory cast visuals',()=>{
  it('animates a cross-cut only where the engine supplied the blade target',()=>{
    const [confirmed]=cues('murder_blade','foe');
    expect(armorySignature(confirmed)).toBe('blade');
    expect(confirmed.at).toEqual({x:388,y:180});
    expect(armorySignature(cues('murder_blade')[0])).toBeUndefined();
  });
  it('charges slingshot at the caster without adding a hit cue',()=>{
    const all=cues('dec11-blue-023');
    expect(all).toHaveLength(1);
    expect(armorySignature(all[0])).toBe('sling');
    expect(all[0]).toMatchObject({at:{x:90,y:380},kind:'ritual'});
    expect(all[0].impact).toBeUndefined();
  });
  it('marks the selected ally with a clock, not the hero or enemy row',()=>{
    const all=cues('glo-ctl-gry-10','ally');
    expect(all).toHaveLength(1);
    expect(armorySignature(all[0])).toBe('clock');
    expect(all[0]).toMatchObject({at:{x:388,y:330},kind:'shield'});
    expect(cues('glo-ctl-gry-10').some(c=>armorySignature(c)==='clock')).toBe(false);
    expect(ARMORY_SIGNATURE_MS).toBeLessThanOrEqual(spellMotionLifetime(all[0],false));
    expect(spellMotionLifetime(all[0],true)).toBe(390);
  });
});
