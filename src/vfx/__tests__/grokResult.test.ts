import {describe,it,expect} from 'vitest';
import {grokResultLines} from '../grokResult';
import type {SpellCue} from '../spellShowcase';
const base={at:{x:0,y:0},kind:'ritual',delay:0,glow:'#fff',accent:'#fff',core:'#fff',motif:'steel',seed:1,scale:1} as SpellCue;
describe('Hybrid result panels',()=>{
 it('shows no imaginary mana or card draws',()=>{
  expect(grokResultLines({...base,riceMark:{amount:0,color:null,destination:base.at}})[0][1]).toBe('No mana gained');
  expect(grokResultLines({...base,armoryMark:{origin:base.at,hand:()=>null,deck:null,returned:false,drawn:0}}).map(l=>l[1])).toEqual(['No creature returned','Owner draws 0']);
 });
 it('uses actual ledger counts, and actual tofu count not a baked clip count',()=>{
  expect(grokResultLines({...base,cinematic:'sevenCities',ledgerArmorValues:[5,5],ledgerDraws:[()=>null,()=>null]}).map(l=>l[1])).toEqual(['Hero 1 armor + 5','Hero 2 armor + 5','Draw cards 2']);
  expect(grokResultLines({...base,farewellMark:{count:7,maxGain:7,heal:3,banned:true,hero:null,spirits:[]}}).map(l=>l[1])).toEqual(['Tofu exiled 7','Max HP + 7','Heal HP 3']);
 });
 it('keeps the resolved native dice outcome and ignores target-only cues',()=>{
  expect(grokResultLines({...base,sunDiceFace:6})[0][1]).toBe('Die result 6');
  expect(grokResultLines({...base,cinematic:'infernalPillar',pillarMark:{power:4,index:13}})).toEqual([]);
 });
});

it('retains the resolved meteor damage and Codex cap without inventing health or mana gains',()=>{
 expect(grokResultLines({...base,cinematic:'legendaryMeteor',grayResult:[['HP 9','HP damage 9'],['เกราะ 3','Armor absorbed 3']]}).map(r=>r[1])).toEqual(['HP damage 9','Armor absorbed 3']);
 expect(grokResultLines({...base,cinematic:'arcaneCodex',grayResult:[['ขีดจำกัด +10','Blue Max Mana cap +10']]})).toEqual([['ขีดจำกัด +10','Blue Max Mana cap +10']]);
 expect(grokResultLines({...base,cinematic:'legendaryMeteor'})).toEqual([]);
});
