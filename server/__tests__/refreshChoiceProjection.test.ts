import {describe,expect,it} from 'vitest';
import {createCardPractice} from '../../src/engine/cardPractice';
import {dispatchAction} from '../../src/engine/reducer';
import {projectStateForSeat} from '../projection';
describe('Private deck selection and reports',()=>{
 it.each(['player','ai'] as const)('permits only the casting seat (%s) to see top card identities',side=>{
  const s=createCardPractice('ccr-yellow-103')!;
  const p=s.players[side];
  p.hiddenZoneEpoch=0;
  p.hand=[{cardId:'ccr-yellow-103',instanceId:'cast-it'}];
  p.deck=[{cardId:'glo-yel-001',instanceId:'secret-pick',hiddenDeckBloodMarks:2}];
  p.manaPool.YELLOW=10;
  s.activePlayer=side;p.manaPickedThisTurn=true;
  const out=dispatchAction(s,{type:'PLAY_CARD',playerId:side,instanceId:'cast-it'}).state;
  const caster=projectStateForSeat(out,side);
  const opponent=projectStateForSeat(out,side==='ai'?'player':'ai');
  expect(caster.pendingBoardKeepChoice?.privateCards).toEqual([{cardId:'glo-yel-001',instanceId:'secret-pick'}]);
  expect(opponent.pendingBoardKeepChoice?.privateCards).toBeUndefined();
  expect(JSON.stringify(caster)).not.toContain('hiddenDeckBloodMarks');
  expect(JSON.stringify(opponent)).not.toContain('secret-pick');
  expect(out.players[side].deck[0]?.hiddenDeckBloodMarks).toBe(2);
 });
});
