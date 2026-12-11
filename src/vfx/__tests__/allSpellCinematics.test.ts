import { describe,expect,it } from 'vitest';
import { coverageCues } from './spellCoverageCue';
import { getAllCards,getCardDef, type GameEvent, type TargetRef } from '@/engine';
import { planSpellShowcase, type SpellAnchors } from '../spellShowcase';
import { atmosphereCue } from '@/components/AtmosphereFx';
const target={kind:'MINION',instanceId:'1'} as const;
const at={x:288,y:210},own={x:414,y:474};
const anchors:SpellAnchors={
 hero:s=>s==='player'?own:{x:414,y:63},
 board:s=>({x:414,y:s==='player'?370:210,width:610}),
 flanks:s=>[{x:128,y:s==='player'?370:210,width:75},{x:680,y:s==='player'?370:210,width:75}],
 target:()=>at,owner:()=> 'ai',
};
function cast(cardId:string,ref?:TargetRef): Extract<GameEvent,{type:'SPELL_CAST'}>{
 return {type:'SPELL_CAST',id:'spell',instanceId:'preview',playerId:'player',cardId,...(ref?{target:ref}:{})};
}
describe('full spell cinema coverage',()=>{
 it('plans a distinct, bounded cue for every playable Instant and Sorcery including generated spells',()=>{
   const cards=getAllCards().filter(c=>!c.retired&&(c.type==='INSTANT'||c.type==='SORCERY'));
   expect(cards.length).toBeGreaterThan(285);
   expect(cards.some(c=>!c.collectible)).toBe(true);
   const cues=cards.flatMap(c=>{
     const fx=coverageCues(c,cast(c.id,c.targetRequirement==='NONE'?undefined:target),anchors);
     expect(fx.length,c.id).toBeGreaterThan(0);
     expect(fx.length,c.id).toBeLessThanOrEqual(8);
     expect(fx.every(c=>c.signature&&c.delay>=0&&c.delay<=180),c.id).toBe(true);
     return fx;
   });
   expect(new Set(cues.map(c=>c.signature)).size).toBeGreaterThanOrEqual(9);
 });
 it('supports a token heal without drawing an enemy hit or a projectile',()=>{
   const id='glo-pdf-tok-fruit';
   expect(planSpellShowcase(getCardDef(id),cast(id,target),anchors))
     .toMatchObject([{kind:'growth',signature:'restore',at}]);
 });
 it('keeps the global meteor impact separate from a harmless countdown cast and from the single-target Meteor',()=>{
   const id='meteor_cataclysm';
   expect(planSpellShowcase(getCardDef(id),cast(id),anchors))
     .toMatchObject([{kind:'ritual',signature:'countdown',at:own}]);
   expect(planSpellShowcase(getCardDef(id),cast(id),anchors).some(c=>c.impact)).toBe(false);
   expect(atmosphereCue({type:'METEOR_IMPACT',id:'m',playerId:'ai',cardId:id})).toMatchObject({cinematicMeteor:true});
   expect(planSpellShowcase(getCardDef('red-rework-meteor'),cast('red-rework-meteor',target),anchors)
     .every(c=>c.at.x===at.x && c.at.y===at.y)).toBe(true);
 });
 it('does not turn a missing target anchor into a phantom hit',()=>{
   const id='lightning_bolt';
   const cues=planSpellShowcase(getCardDef(id),cast(id,target),{...anchors,target:()=>null});
   expect(cues.every(c=>!c.impact && c.kind!=='bolt')).toBe(true);
 });
});
