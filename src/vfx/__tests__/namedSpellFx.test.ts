import {readFileSync} from 'node:fs';
import {describe, expect, it} from 'vitest';
import {getCardDef,type GameEvent} from '@/engine';
import {namedSpellStyle,usesNamedSpell} from '../namedSpellFx';
import {planSpellShowcase,type SpellAnchors} from '../spellShowcase';

const fixtures=[
 ['radiant_smite','sword'], ['ex-multi-029','frost-cage'], ['glo-ctl-grn-14','roots'],
 ['ex-gray-011','watch'], ['radiant_aegis_x','shield'], ['red-rework-charcoal-kiln','furnace'],
] as const;
const testAnchors:SpellAnchors={
 hero: side=>({x:50,y:side==='player'?300:50}),
 board: side=>({x:250,y:side==='player'?320:220,width:420}),
 target:()=>({x:340,y:210}),
 flanks: side=>[75,445].map(x=>({x,y:side==='player'?320:220,width:74})),
};
describe('named Effekseer components',()=>{
 it('delivers six different assets and stable named-cast cues',()=>{
   expect(new Set(fixtures.map(([id])=>namedSpellStyle(id)?.sprite)).size).toBe(6);
   let bytes=0;
   for(const [cardId,sprite] of fixtures){
     const def=getCardDef(cardId);
     const spell:Extract<GameEvent,{type:'SPELL_CAST'}>={
       type:'SPELL_CAST',id:'test_'+cardId,playerId:'player',cardId,instanceId:'spell',
       ...(def.targetRequirement==='NONE'?{}:{target:{kind:'MINION',instanceId:'selected'}}),
     };
     const cues=planSpellShowcase(def,spell,testAnchors);
     expect(cues.length,cardId).toBeGreaterThan(0);
     expect(cues.every(c=>namedSpellStyle(c.cardId)?.sprite===sprite),cardId).toBe(true);
     expect(cues.some(usesNamedSpell),cardId).toBe(true);
     const art=readFileSync('public/fx/effekseer/named-'+sprite+'.webp');
     expect(art.toString('ascii',8,12)).toBe('WEBP');bytes+=art.length;
   }
   expect(bytes).toBeLessThan(640_000);
   expect(namedSpellStyle('lightning_bolt')).toBeUndefined();
   expect(namedSpellStyle('__proto__')).toBeUndefined();
   const hidden:Extract<GameEvent,{type:'SPELL_CAST'}>={type:'SPELL_CAST',id:'h',playerId:'player',cardId:'radiant_smite',instanceId:'r'};
   expect(planSpellShowcase(getCardDef(hidden.cardId),hidden,testAnchors).some(usesNamedSpell)).toBe(false);
 });
});
