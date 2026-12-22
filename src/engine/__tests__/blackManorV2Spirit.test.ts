import {describe,expect,it} from 'vitest';
import {createCardPractice} from '../cardPractice';
import {getCardDef} from '../cardRegistry';
import {placeMinionInSlot} from '../effects';
import {dispatchAction} from '../reducer';
import {canPlayCard} from '../validation';
import type {GameState} from '../types';
const f=()=>{
 const s=createCardPractice('ccr-black-042',4)!;s.activePlayer='ai';s.turnStep='COMBAT_TRICKS';
 for(const p of Object.values(s.players)){p.board.fill(null);p.hand=[];p.graveyard=[];p.manaPool.BLACK=40;p.maxManaPool.BLACK=40;}
 const p=s.players.player;p.hand=[{cardId:'black-v2-128',instanceId:'cast'}];p.graveyard=['a','b','c'].map(instanceId=>({cardId:'ccr-black-042',instanceId}));
 for(let i=0;i<3;i++)placeMinionInSlot(s,'ai',getCardDef('dec12-black-002'),'att'+i,i);
 placeMinionInSlot(s,'player',getCardDef('dec12-black-002'),'blk',0);
 s.combat={attackingPlayer:'ai',defendingPlayer:'player',attackers:['att0','att1','att2'],blockers:{att0:['blk'],att1:[],att2:[]},blockedSnapshot:{att0:true,att1:false,att2:false},priorityPlayer:'player',tricksPassedBy:[]};
 return s;
};
const select=(s:GameState,ids:string[])=>dispatchAction(s,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:ids}).state;
describe('Black V2 Spirit Blind',()=>{
 it('pays only after two distinct nonlegendary attackers and two soul cards; removes attacks without successful blocking damage',()=>{
  const s=f();const hp=s.players.player.hero.hp;
  let q=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'cast'}).state;
  expect(q.pendingBoardKeepChoice?.outcome).toBe('SPIRIT_BLIND_ATTACKERS');
  q=select(q,['att0','att1']);expect(q.players.player.graveyard.filter(c=>['a','b'].includes(c.instanceId))).toHaveLength(2);
  q=select(q,['a','b']);
  expect(q.players.player.graveyard.filter(c=>['a','b'].includes(c.instanceId))).toHaveLength(0);
  expect(q.players.ai.board[0]?.tapped).toBe(true);
  expect(q.players.ai.board[1]?.tapped).toBe(true);
  expect(q.players.player.board[0]?.tapped).toBe(false);
  expect(q.players.player.hero.hp).toBe(hp-1);
 });
 it('requires Combat Tricks, two opposing attackers, and two Soul Harvest cards',()=>{
  const s=f();s.turnStep='MAIN_1';expect(canPlayCard(s,'player','cast').valid).toBe(false);
  s.turnStep='COMBAT_TRICKS';s.players.player.graveyard.pop();s.players.player.graveyard.pop();expect(canPlayCard(s,'player','cast').valid).toBe(false);
  s.players.player.graveyard.push({cardId:'ccr-black-042',instanceId:'b'});s.combat!.attackers=['att0'];expect(canPlayCard(s,'player','cast').valid).toBe(false);
 });
});
