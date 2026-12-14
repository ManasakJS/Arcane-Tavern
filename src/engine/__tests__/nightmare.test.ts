import {expect,it} from 'vitest';
import { createMatch, computeNextAiAction, createEmptyManaPool, dispatchAction } from '..';
import type {GameState} from '../types';
function scene():GameState {
 const s=createMatch({playerDeckId:'red_deck',aiDeckId:'white_deck',aiDifficulty:'nightmare',seed:123}).state;
 s.phase='PLAYING';s.activePlayer='ai';s.turnStep='MAIN_1';s.roundNumber=5;
 for(const p of Object.values(s.players)) {p.board.fill(null);p.hand=[];p.resources=createEmptyManaPool();p.manaPool=createEmptyManaPool();p.maxManaPool=createEmptyManaPool();p.deck=Array.from({length:12},(_,i)=>({cardId:'fire_elemental',instanceId:p.id+'d'+i}))}
 const {ai,player}=s.players;
 ai.hero.hp=1;ai.hero.armor=0;
 ai.manaPool.WHITE=ai.maxManaPool.WHITE=ai.resources.WHITE=5;
 player.maxManaPool.RED=player.resources.RED=1;
 ai.hand=['ex-white-005','ex-white-023'].map(cardId=>({instanceId:cardId,cardId}));
 return s;
}

it.each(['hand','next'] as const)('anticipates lethal from %s without changing the live match',where=>{
 const s=scene();
 const p=s.players.player;
 if(where==='hand')p.hand.push({instanceId:'bolt',cardId:'lightning_bolt'});
 else p.deck[0].cardId='lightning_bolt';
 const before=structuredClone(s);
 const action=computeNextAiAction(s);
 expect(action).toMatchObject({type:'PLAY_CARD',instanceId:'ex-white-005'});
 expect(s).toEqual(before);
 expect(dispatchAction(s,action!).state.players.ai.hero.armor).toBe(1);
});
it('distinguishes a distant draw from the next draw only on Nightmare',()=>{
 const s=scene();
 const d=s.players.player.deck;
 d[10].cardId='lightning_bolt';
 expect(computeNextAiAction(s)).toMatchObject({instanceId:'ex-white-023'});
 const hard=computeNextAiAction(s,'hard'),normal=computeNextAiAction(s,'normal');
 [d[0],d[10]]=[d[10],d[0]];
 expect(computeNextAiAction(s,'hard')).toEqual(hard);
 expect(computeNextAiAction(s,'normal')).toEqual(normal);
 expect(computeNextAiAction(s)).toMatchObject({instanceId:'ex-white-005'});
});
it('takes guaranteed lethal before planning defense',()=>{
 const s=scene();
 s.players.player.hero.hp=1;
 s.players.player.hero.armor=0;
 s.players.ai.manaPool.RED=1;
 s.players.ai.hand.push({instanceId:'finish',cardId:'lightning_bolt'});
 const move=computeNextAiAction(s);
 expect(dispatchAction(s,move!).state.winner).toBe('AI_WIN');
});

import {startTurn,drawCards} from '../effects';
import type {GameEvent} from '../events';

function drawScene(){
  const s=scene();
  const {ai,player}=s.players;
  ai.deckColors=['RED'];
  ai.hero.hp=20;
  ai.hand=[];
  ai.manaPool= createEmptyManaPool();
  ai.resources= createEmptyManaPool();
  ai.maxManaPool= createEmptyManaPool();
  ai.maxManaPool.RED=ai.resources.RED=5;
  ai.deck[8].cardId='lightning_bolt';
  player.hero.hp=3;
  player.hero.armor=0;
  return s;
}
it('draws a finishing card once and preserves the remaining order',()=>{
  const s=drawScene(),ai=s.players.ai;
  const before=ai.deck.slice(),events:GameEvent[]=[];
  startTurn(s,'ai',events);
  expect(s.players.ai.hand).toEqual([before[8]]);
  expect(s.players.ai.deck).toEqual(before.filter((_,i)=>i!==8));
  expect(events.filter(e=>e.type==='CARD_DRAWN')).toHaveLength(1);
});
it('prefers building a board when the same spell is not lethal',()=>{
  const s=drawScene();
  s.players.player.hero.hp=20;
  startTurn(s,'ai',[]);
  expect(s.players.ai.hand[0].cardId).toBe('fire_elemental');
});
it.each(['normal','hard'] as const)('keeps the original draw in %s',difficulty=>{
  const s=drawScene();
  s.aiDifficulty=difficulty;
  const first=s.players.ai.deck[0];
  startTurn(s,'ai',[]);
  expect(s.players.ai.hand).toEqual([first]);
});
it('preserves bonus draws, player draws and empty deck fatigue',()=>{
  const s=drawScene();
  const {ai,player}=s.players;
  const top=ai.deck[0],other=player.deck[0];
  drawCards(s,'ai',1,[]);
  expect(ai.hand).toEqual([top]);
  startTurn(s,'player',[]);
  expect(s.players.player.hand).toEqual([other]);
  s.players.ai.deck=[];
  startTurn(s,'ai',[]);
  expect(s.players.ai.fatigueCounter).toBe(1);
});
