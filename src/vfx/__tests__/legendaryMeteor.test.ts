import { expect, it } from 'vitest';
import { legendaryMeteorFrame, LEGENDARY_METEOR_MS, LEGENDARY_METEOR_IMPACT_MS } from '../legendaryMeteor';
import { planSpellShowcase, type SpellAnchors } from '../spellShowcase';
import { spellMotionLifetime } from '../spellMotion';
import { getCardDef } from '@/engine';
const chosen={x:811,y:155};
const from={x:60,y:401};
const anchors:SpellAnchors={hero:()=>from,board:()=>null,target:()=>chosen};
const caster={type:'SPELL_CAST',id:'x',playerId:'player',cardId:'red-rework-meteor',instanceId:'a',target:{kind:'HERO',playerId:'ai'}} as const;

it('moves one rock from above into the chosen target in desktop and compact',()=>{
 for(const low of [false,true]){
  const start=legendaryMeteorFrame(chosen,0,low);
  const mid=legendaryMeteorFrame(chosen,LEGENDARY_METEOR_IMPACT_MS/2,low);
  const hit=legendaryMeteorFrame(chosen,LEGENDARY_METEOR_IMPACT_MS,low);
  expect(start.y).toBeLessThan(mid.y);
  expect(mid.y).toBeLessThan(chosen.y);
  expect(mid.impact).toBe(false);
  expect(hit).toMatchObject({...chosen,impact:true,after:0});
 }
});
it('uses only the selected target, preserves reduced motion and falls back when hidden',()=>{
 const [cue,...other]=planSpellShowcase(getCardDef('red-rework-meteor'),caster,anchors);
 expect(other).toEqual([]);
 expect(cue).toMatchObject({at:chosen,cinematic:'legendaryMeteor',impact:'hit'});
 expect(spellMotionLifetime(cue,false)).toBe(LEGENDARY_METEOR_MS);
 expect(spellMotionLifetime(cue,true)).toBe(390);
 expect(planSpellShowcase(getCardDef('red-rework-meteor'),caster,{...anchors,target:()=>null}).some(c=>c.impact||c.cinematic)).toBe(false);
});

it('recognizes a single projected target list but does not depict an explicitly empty list',()=>{
 const {target,...publicCast}=caster;
 expect(planSpellShowcase(getCardDef(caster.cardId),{...publicCast,targets:[target]},anchors)[0]).toMatchObject({at:chosen,cinematic:'legendaryMeteor'});
 expect(planSpellShowcase(getCardDef(caster.cardId),{...caster,targets:[]},anchors).some(c=>c.cinematic)).toBe(false);
});
