import table from '../data/million-year-egg-rules.json';
import type { CardRarity } from './types';
import { nextInt } from './rng';
export type DinosaurEgg = { initialTurns: number; remainingTurns: number; attackBuffRemainder?:number; fixedWeights?: 'MYSTERY_PILE'|'FIELD' };
const levels: readonly CardRarity[]=['COMMON','RARE','EPIC','LEGENDARY'];
export function eggBand(initialTurns:number) {
  const band=table.bands.find(b=>Number.isInteger(initialTurns)&&initialTurns>=b.min&&initialTurns<=b.max);
  if(!band)throw new Error('Dinosaur egg initial turns must be an integer 1–20');
  return band;
}
/** Initialized once when a specific egg enters the game. Original N survives all accelerations. */
export function createDinosaurEgg(rngState:number, digRarity?:CardRarity, fixedWeights?:DinosaurEgg['fixedWeights']) {
  const band=digRarity!==undefined?table.bands[levels.indexOf(digRarity)]:undefined;
  const min=band?.min??1,max=band?.max??20;
  const r=nextInt(rngState,max-min+1);
  const initialTurns=r.value+min;
  return {egg:{initialTurns,remainingTurns:initialTurns,...(fixedWeights&&{fixedWeights})},nextState:r.nextState};
}
export function advanceDinosaurEgg(egg:DinosaurEgg,turns=1):DinosaurEgg{
  if(!Number.isInteger(turns)||turns<0)throw new Error('Dinosaur egg acceleration must be a nonnegative integer');
  return {...egg,remainingTurns:Math.max(0,egg.remainingTurns-turns)};
}
/** Roll the rarity exactly once at hatching; the actual pool belongs to the caller. */
export function eggRarityAtRoll(egg:DinosaurEgg,roll:number):CardRarity{
  if(!Number.isInteger(roll)||roll<0||roll>=100||egg.remainingTurns!==0)throw new Error('Dinosaur egg must be ready and rolled from 0–99');
  const weights=egg.fixedWeights==='FIELD'?table.fieldWeights:egg.fixedWeights==='MYSTERY_PILE'?table.mysteryPileWeights:eggBand(egg.initialTurns).weights;
  let total=0;
  for(const rarity of levels){total+=weights[rarity];if(roll<total)return rarity;}
  throw new Error('Dinosaur egg rarity table must total 100');
}
export function rollEggRarity(egg:DinosaurEgg,rngState:number){
  const r=nextInt(rngState,100);
  return {rarity:eggRarityAtRoll(egg,r.value),nextState:r.nextState};
}
export function digEggChance(rarity:CardRarity,roll:number){
  if(!Number.isInteger(roll)||roll<0||roll>=100)throw new Error('Excavation roll must be 0–99');
  return roll<table.bands[levels.indexOf(rarity)].digChance;
}
