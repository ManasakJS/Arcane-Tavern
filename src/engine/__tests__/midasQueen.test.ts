import {describe,expect,it} from 'vitest';
import {getCardDef} from '../cardRegistry';
import {allocInstanceId,applyDamage,placeMinionInSlot,resolveDeaths,startTurn} from '../effects';
import {createMatch,dispatchAction} from '../reducer';
import {resolveCombatWear,resolveStartOfTurnStatuses} from '../status';
import {getEffectiveCreatureStats} from '../positioning';
import {hasKeyword,canBlockAttacker} from '../validation';
import {projectStateForSeat} from '../../../server/projection';
import type {GameState,PlayerId} from '../types';
const queen='dec13-midas-036',excalibur='dec13-midas-037';
function game(owner:PlayerId='player'){
 const s=createMatch({playerDeckId:'yellow_deck',aiDeckId:'yellow_deck',aiDifficulty:'normal',seed:19}).state;
 Object.assign(s,{phase:'PLAYING',turnStep:'MAIN_1',turnNumber:3,activePlayer:owner,firstPlayer:owner,timeOfDay:'NIGHT'});
 for(const p of Object.values(s.players)){p.hand=[];p.manaPool.YELLOW=40;p.maxManaPool.YELLOW=40;p.midasYellowManaPaid=120;}
 return s;
}
function cast(s:GameState,owner:PlayerId){
 const instanceId=allocInstanceId(s);s.players[owner].hand.push({cardId:queen,instanceId});
 return dispatchAction(s,{type:'PLAY_CARD',playerId:owner,instanceId,slotIndex:3}).state;
}
describe('Queen Aetheria and Excalibur campaign',()=>{
 it('grants +5/+5 to friendly mono-yellow only, then Excalibur sustains the aura until removed',()=>{
   const initial=game();const def=getCardDef('glo-yel-010');
   const ally=placeMinionInSlot(initial,'player',def,'ally',0);
   placeMinionInSlot(initial,'ai',def,'other',0);
   const s=cast(initial,'player'),q=s.players.player.board[3]!;
   expect(getEffectiveCreatureStats(s,s.players.player.board[0]!).attack).toBe(ally.attack+5);
   expect(getEffectiveCreatureStats(s,s.players.ai.board[0]!).attack).toBe(ally.attack);
   expect(getEffectiveCreatureStats(s,q).health).toBe(q.health+5);
   resolveDeaths(s,[],new Set([q.instanceId]));
   expect(s.players.player.altars?.some(x=>x?.cardId===excalibur)).toBe(true);
   expect(getEffectiveCreatureStats(s,s.players.player.board[0]!).attack).toBe(ally.attack+5);
   s.players.player.altars=s.players.player.altars!.map(x=>x?.cardId===excalibur?null:x);
   expect(getEffectiveCreatureStats(s,s.players.player.board[0]!).attack).toBe(ally.attack);
 });
 it('reduces actual positive card and status damage to one third, not combat, and suppresses combat wear only while Queen is present',()=>{
   const s=cast(game(),'player'),q=s.players.player.board[3]!;
   const ally=placeMinionInSlot(s,'player',getCardDef('glo-pdf-yel-crew'),'ally',0);
   const enemy=placeMinionInSlot(s,'ai',getCardDef('glo-pdf-yel-crew'),'enemy',0);
   q.armor=2;const hp=q.health;
   expect(applyDamage(s,'ai',undefined,'firebolt',{kind:'MINION',instanceId:q.instanceId},7,[])).toBe(0);
   expect(q.armor).toBe(0);expect(q.health).toBe(hp);
   expect(applyDamage(s,'ai',undefined,'firebolt',{kind:'MINION',instanceId:q.instanceId},2,[])).toBe(1);
   q.statuses.laceration=5;const before=q.health;
   resolveStartOfTurnStatuses(s,'player',[]);
   expect(q.health).toBeLessThan(before);
   const original=ally.attack;resolveCombatWear(s,ally,'ATTACK',[]);expect(ally.attack).toBe(original);
   resolveCombatWear(s,enemy,'ATTACK',[]);expect(enemy.attack).toBeLessThan(enemy.baseAttack);
   resolveDeaths(s,[],new Set([q.instanceId]));resolveCombatWear(s,ally,'ATTACK',[]);
   expect(ally.attack).toBeLessThan(original);
 });
 it('replaces exactly one occupied altar when all are full and exposes no private choice',()=>{
   const s=cast(game('ai'),'ai'),p=s.players.ai;
   p.altars=[0,1,2].map(i=>({cardId:'midas-campaign-011',instanceId:'altar-'+i}));
   const queenInstance=p.board[3]!.instanceId;
   const enemy=placeMinionInSlot(s,'player',getCardDef('glo-yel-010'),'opponent',0);
   resolveDeaths(s,[],new Set([queenInstance]));
   expect(p.altars?.filter(x=>x?.cardId===excalibur)).toHaveLength(1);
   expect(p.altars?.filter(x=>x?.cardId==='midas-campaign-011')).toHaveLength(2);
   expect(s.players.player.board[0]?.instanceId).toBe(enemy.instanceId);
   expect(projectStateForSeat(s,'ai').pendingBoardKeepChoice).toBeUndefined();
   expect(projectStateForSeat(s,'ai').players.player.altars?.some(x=>x?.cardId===excalibur)).toBe(true);
 });
 it('retains center vigilance, Reach, First Strike, healing and untiring',()=>{
   const s=cast(game(),'player'),q=s.players.player.board[3]!;
   for(const keyword of ['VIGILANCE','REACH','FIRST_STRIKE','UNTIRING','HEALING'] as const)expect(hasKeyword(q,keyword,s)).toBe(true);
   const flyer=placeMinionInSlot(s,'ai',getCardDef('glo-yel-010'),'flyer',0);flyer.keywords=['FLYING'];
   expect(canBlockAttacker(q,flyer,s)).toBe(true);
   q.summoningSickness=false;s.dayNightTurnsElapsed=9;startTurn(s,'player',[]);
   expect(q.statuses.sleep).toBe(0);
 });
});
