import { describe, expect, it } from 'vitest';
import { createCardPractice } from '../cardPractice';
import { getCardDef } from '../cardRegistry';
import { applyStatus, placeMinionInSlot } from '../effects';
import { nextInt } from '../rng';
import type { GameState, PlayerId } from '../types';

const seedFor = (roll: number) => {
  for (let seed=0;seed<100000;seed++) {
    if (nextInt(seed,100).value===roll) return seed;
  }
  throw new Error('Missing RNG seed');
};

describe('Patch 0.10002 Freeze plan A', () => {
  it.each([75,50,25,12,5].flatMap((threshold,level)=>[
    {level,roll:threshold-1,success:true},
    {level,roll:threshold,success:false},
  ]))('resistance $level roll $roll success $success', ({level,roll,success}) => {
    for(const side of ['player','ai'] as PlayerId[]) {
      const s=createCardPractice('gbr-v2-red-034',53)! as GameState;
      s.players[side].board.fill(null);
      const m=placeMinionInSlot(s,side,getCardDef('gbr-v2-red-126'),'frozen-target',0);
      m.statuses.frostResistance=level;
      s.rngState=seedFor(roll);
      const expectedState=nextInt(s.rngState,100).nextState;
      applyStatus(s,side==='player'?'ai':'player',{kind:'MINION',instanceId:m.instanceId},'freeze',1,[]);
      expect(m.statuses.freeze).toBe(success?1:0);
      expect(s.rngState).toBe(expectedState);
      if(success){
        applyStatus(s,side==='player'?'ai':'player',{kind:'MINION',instanceId:m.instanceId},'freeze',1,[]);
        expect(m.statuses.freeze).toBe(1);
        expect(s.rngState).toBe(expectedState);
      }
    }
  });
});
