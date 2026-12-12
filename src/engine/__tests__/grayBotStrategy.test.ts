import { describe, expect, it } from 'vitest';
import { createMatch, getCardDef } from '@/engine';
import { placeMinionInSlot } from '@/engine/effects';
import { grayPlayAdjustment } from '../grayBotStrategy';

const testState = () => createMatch({playerDeckId:'green_deck',aiDeckId:'yg_chronomech',aiDifficulty:'hard',seed:56}).state;
const spell = (n:number) => `dec12-gray-${String(n).padStart(3,'0')}`;
describe('Gray combo decisions',()=>{
  it('holds a symmetric purge when far ahead, but values it as a catch-up play',()=>{
    const state = testState();
    placeMinionInSlot(state,'ai',getCardDef('dec12-black-086'),'big-own',3);
    const {players}=state;
    expect(grayPlayAdjustment(state,spell(52))).toBeLessThan(-24);
    players.ai.board[3]=null;
    placeMinionInSlot(state,'player',getCardDef('dec12-black-086'),'big-enemy',3);
    expect(grayPlayAdjustment(state,spell(52))).toBeGreaterThan(10);
  });
  it('saves the time-gain spell when the clock is full, but spends it to avoid timing out',()=>{
    const state=testState();
    expect(grayPlayAdjustment(state,spell(24))).toBeLessThan(0);
    state.clock.remainingMs.ai=32_000;
    expect(grayPlayAdjustment(state,spell(24))).toBeGreaterThan(14);
  });
  it('prefers a train cast with empty slots to a train that cannot deploy',()=>{
    const state=testState();
    expect(grayPlayAdjustment(state,spell(36))).toBeGreaterThan(8);
    for(let i=0;i<7;i++)placeMinionInSlot(state,'ai',getCardDef('dawn_squire'),`unit-${i}`,i);
    expect(grayPlayAdjustment(state,spell(36))).toBeLessThan(-24);
  });
});
