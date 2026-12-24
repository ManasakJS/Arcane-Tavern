import {expect,it} from 'vitest';
import {getAllCards,getCardDef,type GameEvent} from '@/engine';
import {ARMORY_CARD_IDS,armoryFxFor,armoryFrame,paletteStyles} from '../armorySpellFx';
import {planSpellShowcase,type SpellAnchors} from '../spellShowcase';
const anchors:SpellAnchors={hero:s=>({x:s==='player'?124:702,y:s==='player'?391:190}),
 board:s=>({x:440,y:s==='player'?380:205,width:576}), target:()=>({x:606,y:217}),owner:()=> 'ai',
 flanks:s=>[120,760].map(x=>({x,y:s==='player'?380:204,width:85}))};
const cast=(id:string,target=true)=>{
 const def=getCardDef(id);
 const action:Extract<GameEvent,{type:'SPELL_CAST'}>={type:'SPELL_CAST',id:'fx-'+id,cardId:id,instanceId:'c',playerId:'player',
  ...(target&&def.targetRequirement!=='NONE'?{target:{kind:'MINION',instanceId:'actual'}}:{})};
 return planSpellShowcase(def,action,anchors);
};
it('maps the current spell catalogue and animates at least one confirmed cue for each item',()=>{
 const ids=new Set(getAllCards().filter(c=>!c.retired&&(c.type==='SORCERY'||c.type==='INSTANT')).map(c=>c.id));
 expect(ARMORY_CARD_IDS).toHaveLength(25); // Gray V2 retires dec12-gray-020; dedicated Return to the Armory remains.
 expect(ARMORY_CARD_IDS).not.toContain('dec12-gray-020');
 expect(new Set(ARMORY_CARD_IDS).size).toBe(ARMORY_CARD_IDS.length);
 expect(Object.keys(paletteStyles)).toHaveLength(9);
 for(const id of ARMORY_CARD_IDS){
  expect(ids.has(id),id).toBe(true);
  expect(cast(id).some(c=>armoryFxFor(c)),id).toBe(true);
 }
});
it('does not create a visual hit or armor object for a cue on the wrong side',()=>{
 let cues=cast('radiant_smite',false);
 expect(cues.some(c=>armoryFxFor(c))).toBe(false);
 cues=cast('ex-multi-026');
 expect(cues.filter(c=>armoryFxFor(c))).toMatchObject([{kind:'shield',at:anchors.hero('player')}]);
 const ballista=cast('glo-pdf-yel-archery');
 expect(ballista.filter(c=>armoryFxFor(c))).toMatchObject([{kind:'bolt',at:{x:606,y:217}}]);
 expect(cast('glo-pdf-yel-archery',false).some(c=>armoryFxFor(c))).toBe(false);
});
it('keeps the compact silhouette narrower and frames deterministic',()=>{
 const cue=cast('radiant_aegis_x')[0], f=armoryFxFor(cue)!;
 const desktop=armoryFrame(f,cue,.53,false),phone=armoryFrame(f,cue,.53,true);
 expect(phone.size).toBeLessThan(desktop.size);
 expect(phone.frame%2).toBe(0);
 expect(armoryFrame(f,cue,1,false).frame).toBe(23);
});
