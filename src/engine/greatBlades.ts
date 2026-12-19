import type { CardInstance } from './types';

export const WATER_BLADE_FUEL='dec11-blue-046';
export const FROST_BLADE_FUEL='dec13-frost-021';
export type GreatBladeMode='WATER'|'FROST'|'BOTH';

/** Exact named cards only. The oldest held qualifying instances are paid first. */
export function greatBladePayment(hand: readonly CardInstance[], mode: GreatBladeMode): CardInstance[] | null {
 const water=mode==='FROST'?[]:hand.filter(c=>c.cardId===WATER_BLADE_FUEL).slice(0,6);
 const frost=mode==='WATER'?[]:hand.filter(c=>c.cardId===FROST_BLADE_FUEL).slice(0,6);
 if((mode!=='FROST'&&water.length!==6)||(mode!=='WATER'&&frost.length!==6))return null;
 return [...water,...frost];
}
