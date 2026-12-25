import { describe, expect, it } from 'vitest';
import { advanceDinosaurEgg,createDinosaurEgg,digEggChance,eggBand,eggRarityAtRoll,rollEggRarity } from '../millionYearEggRules';
import type { CardRarity } from '../types';
const levels:CardRarity[]=['COMMON','RARE','EPIC','LEGENDARY'];
describe('Million Year egg rules (pure sheet probabilities, before zone integration)',()=>{
 it.each([[1,[80,18,2,0]],[5,[80,18,2,0]],[6,[50,35,15,0]],[10,[50,35,15,0]],[11,[25,40,30,5]],[15,[25,40,30,5]],[16,[10,30,50,10]],[20,[10,30,50,10]]] as const)('uses exact boundary band for N=%i',(n,expected)=>{
  const outcomes=Array.from({length:100},(_,roll)=>eggRarityAtRoll({initialTurns:n,remainingTurns:0},roll));
  expect(levels.map(level=>outcomes.filter(x=>x===level).length)).toEqual(expected);
  expect(Object.values(eggBand(n).weights).reduce((a,b)=>a+b,0)).toBe(100);
 });
 it('mystery pile uses fixed Common 99/Rare 1 regardless of N',()=>{
  const result=Array.from({length:100},(_,roll)=>eggRarityAtRoll({initialTurns:20,remainingTurns:0,fixedWeights:'MYSTERY_PILE'},roll));
  expect(levels.map(x=>result.filter(y=>x===y).length)).toEqual([99,1,0,0]);
 });
 it.each(levels)('excavation success percentage and initial N are independent (%s)',rarity=>{
  const i=levels.indexOf(rarity);
  expect(Array.from({length:100},(_,r)=>digEggChance(rarity,r)).filter(Boolean).length).toBe((i+1)*25);
  for(let seed=1;seed<100;seed++){
    const {egg}=createDinosaurEgg(seed,rarity);expect(egg.initialTurns).toBeGreaterThanOrEqual(i*5+1);expect(egg.initialTurns).toBeLessThanOrEqual((i+1)*5);
    expect(egg.remainingTurns).toBe(egg.initialTurns);
  }
 });
 it('advancing only mutates remaining turns, and replay seed is deterministic',()=>{
  const egg=createDinosaurEgg(42);expect(createDinosaurEgg(42)).toEqual(egg);
  const ready=advanceDinosaurEgg(egg.egg,30);expect(ready.initialTurns).toBe(egg.egg.initialTurns);expect(ready.remainingTurns).toBe(0);
  expect(rollEggRarity(ready,42)).toEqual(rollEggRarity(ready,42));
  expect(advanceDinosaurEgg(ready,1)).toEqual(ready);
  expect(()=>eggRarityAtRoll({...ready,remainingTurns:1},0)).toThrow();
  expect(()=>eggBand(0)).toThrow();
 });
});
