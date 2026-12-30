import { describe, expect, it } from 'vitest';
import { createMatch, dispatchAction } from '../reducer';
import { getCardDef, getDeckPreset } from '../cardRegistry';
import { allocInstanceId, placeMinionInSlot, resolveDeaths } from '../effects';
import { getEffectiveCreatureStats } from '../positioning';
import { instanceManaCost } from '../mana';
import {canAttackCreature,canPlayCard} from '../validation';
import { mergeMidasGold } from '../midasCampaign';
import { MIDAS_MINE_ID, MIDAS_CASTLE_ID, MIDAS_KING_ID, MIDAS_QUEEN_ID, MIDAS_SMALL_GOLD_ID, MIDAS_LARGE_GOLD_ID, MIDAS_GOLD_CRATE_ID } from '../midasCampaignRules';
import { validateDeckSubmission } from '../../../server/deckValidator';
import {projectStateForSeat} from '../../../server/projection';
import { midasPvpRewards } from '../../../server/midasPvpGold';
import { pvpAward } from '../../../server/pvpGold';
import type { GameState, PlayerId } from '../types';

const campaign='variant_yellow_muster';
function game(side:PlayerId='player'){
 const s=createMatch({playerDeckId:campaign,aiDeckId:campaign,aiDifficulty:'normal',seed:31}).state;
 Object.assign(s,{phase:'PLAYING',turnStep:'MAIN_1',activePlayer:side,turnNumber:3});
 for(const p of Object.values(s.players)){p.hand=[];p.manaPool.YELLOW=40;p.maxManaPool.YELLOW=40;}
 return s;
}
function play(s:GameState,side:PlayerId,cardId:string,slotIndex?:number){
 const instanceId=allocInstanceId(s);s.players[side].hand.push({cardId,instanceId});
 return dispatchAction(s,{type:'PLAY_CARD',playerId:side,instanceId,slotIndex});
}
describe('Midas real engine entry points',()=>{
 it('places the Gold Mine in a starting altar and gives both Midas heroes 50 HP, without consuming a hand slot',()=>{
  const s=createMatch({playerDeckId:campaign,aiDeckId:campaign,aiDifficulty:'normal',seed:31}).state;
  for(const side of ['player','ai'] as const){
   const p=s.players[side]; expect(p.hero.hp).toBe(50);
   expect(p.altars?.filter(a=>a?.cardId===MIDAS_MINE_ID)).toHaveLength(1);
   expect([...p.hand,...p.deck].some(c=>c.cardId===MIDAS_MINE_ID)).toBe(false);
   expect(p.hand.length).toBe(side===s.firstPlayer?3:4);
  }
  expect(validateDeckSubmission({deckId:campaign}).cardIds).toHaveLength(getDeckPreset(campaign).cardIds.length);
 });
 it('rejects casting a second Mine even if its mana cost was discounted to zero',()=>{
  const s=game();s.players.player.hand.push({cardId:MIDAS_MINE_ID,instanceId:'extra-mine',coloredManaDiscount:{YELLOW:41}});
  expect(canPlayCard(s,'player','extra-mine').valid).toBe(false);
 });
 it('does not change a non-Midas deck or starting life',()=>{
  const s=createMatch({playerDeckId:'yellow_deck',aiDeckId:'yellow_deck',aiDifficulty:'normal',seed:31}).state;
  expect(s.players.player.hero.maxHp).toBe(40);expect(s.players.player.altars?.every(a=>a===null)).toBe(true);
 });
 it('tracks actual Yellow casting and Queen floor independently of other discount',()=>{
  const s=game();let p=s.players.player;p.midasYellowManaPaid=100;
  expect(instanceManaCost(getCardDef(MIDAS_KING_ID),{instanceId:'king'},s,'player').cost).toBe(20);
  expect(instanceManaCost(getCardDef(MIDAS_QUEEN_ID),{instanceId:'queen'},s,'player').cost).toBe(40);
  expect(instanceManaCost(getCardDef(MIDAS_QUEEN_ID),{instanceId:'queen',coloredManaDiscount:{YELLOW:12}},s,'player').cost).toBe(28);
  const next=play(s,'player','midas-campaign-035',0).state;
  expect(next.players.player.midasYellowManaPaid).toBe(100); // Rebel zero -> free
  expect(next.players.player.midasRebel).toBe(1);
 });
 it('gives Midas +2/+2 per spent resource and no resource remains',()=>{
  const s=game();s.players.player.midasYellowManaPaid=120;s.players.player.resources.YELLOW=5;
  const next=play(s,'player',MIDAS_KING_ID,3).state;
  expect(next.players.player.resources.YELLOW).toBe(0);
  expect(next.players.player.board[3]).toMatchObject({attack:22,health:22});
 });
 it('does not retain the queen bonus after both queen and Excalibur leave',()=>{
  const s=game();const c=getCardDef('glo-yel-007');const ally=placeMinionInSlot(s,'player',c,'ally',0);
  s.players.player.midasYellowManaPaid=120;
  const q=play(s,'player',MIDAS_QUEEN_ID,3).state;
  expect(getEffectiveCreatureStats(q,q.players.player.board[0]!).attack).toBe(ally.attack+5);
  const queen=q.players.player.board[3]!;
  resolveDeaths(q,[],new Set([queen.instanceId]));
  expect(q.players.player.altars?.some(a=>a?.cardId==='dec13-midas-037')).toBe(true);
  expect(getEffectiveCreatureStats(q,q.players.player.board[0]!).attack).toBe(ally.attack+5);
  q.players.player.altars=q.players.player.altars!.map(a=>a?.cardId==='dec13-midas-037'?null:a);
  expect(getEffectiveCreatureStats(q,q.players.player.board[0]!).attack).toBe(ally.attack);
 });
 it('prevents the night miner attacking by day and permits an awake untapped miner at night',()=>{
  const s=game();const m=placeMinionInSlot(s,'player',getCardDef('midas-campaign-017'),'night-miner',0);
  m.summoningSickness=false;m.tapped=false;m.statuses.sleep=0;s.timeOfDay='DAY';
  expect(canAttackCreature(s,'player',m.instanceId).valid).toBe(false);
  s.timeOfDay='NIGHT';expect(canAttackCreature(s,'player',m.instanceId).valid).toBe(true);
 });
 it('applies strike leader aura immediately at Rebel 12 and never repeats on an already buffed worker',()=>{
  const s=game();const p=s.players.player;p.midasRebel=11;
  placeMinionInSlot(s,'player',getCardDef('midas-campaign-022'),'leader',0);
  const first=play(s,'player','midas-campaign-035',1).state;
  const m=first.players.player.board[1]!;expect(first.players.player.midasRebel).toBe(12);
  expect(m.attack).toBe(getCardDef(m.cardId).attack!+1);
  expect(m.maxHealth).toBe(getCardDef(m.cardId).health!+2);
  const next=play(first,'player','midas-campaign-035',2).state;
  expect(next.players.player.board[1]?.attack).toBe(m.attack);
  expect(next.players.player.board[2]?.attack).toBe(m.attack);
 });
 it('keeps the Worker Ledger deck selection private from the opponent',()=>{
  const s=game(),p=s.players.player;
  p.deck.unshift({cardId:'midas-campaign-035',instanceId:'private-worker-a'},{cardId:'midas-campaign-036',instanceId:'private-worker-b'});
  const next=play(s,'player','midas-campaign-030').state;
  expect(next.pendingBoardKeepChoice?.midasPick).toBe('RECRUIT');
  expect(projectStateForSeat(next,'player').pendingBoardKeepChoice?.privateCards?.some(c=>c.instanceId==='private-worker-a')).toBe(true);
  expect(projectStateForSeat(next,'ai').pendingBoardKeepChoice?.privateCards).toBeUndefined();
  const resolved=dispatchAction(next,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:['private-worker-a','private-worker-b']}).state;
  expect(resolved.players.player.hand.map(c=>c.instanceId)).toEqual(expect.arrayContaining(['private-worker-a','private-worker-b']));
 });
 it('initializes the Field and makes gold combine into a crate',()=>{
  const s=game();const {state}=play(s,'player',MIDAS_CASTLE_ID);const p=state.players.player;
  expect(p.field?.cardId).toBe(MIDAS_CASTLE_ID);expect(p.midasMoltenGold).toBe(20);
  for(let i=0;i<9;i++)p.hand.push({cardId:MIDAS_SMALL_GOLD_ID,instanceId:allocInstanceId(state)});
  mergeMidasGold(state,'player',[]);expect(p.hand.filter(c=>c.cardId===MIDAS_GOLD_CRATE_ID)).toHaveLength(1);
  expect(p.hand.some(c=>c.cardId===MIDAS_LARGE_GOLD_ID||c.cardId===MIDAS_SMALL_GOLD_ID)).toBe(false);
 });
});
describe('Gold server settlement',()=>{
 it('counts held rewards only for eligible human winner and penalizes both sides if castle was destroyed',()=>{
  const s=game();s.phase='GAME_OVER';s.winner='PLAYER_WIN';s.endReason='HP_ZERO';
  s.stats.turnsPlayed=6;s.stats.cardsPlayed.player=4;s.stats.cardsPlayed.ai=4;
  s.players.player.hand=[{cardId:'dec13-midas-032',instanceId:'a'},{cardId:MIDAS_GOLD_CRATE_ID,instanceId:'b'},{cardId:MIDAS_GOLD_CRATE_ID,instanceId:'c'}];
  s.players.player.midasCastleDestroyed=true;s.players.ai.midasCastleDestroyed=true;
  const seats={player:{playerId:'a',authenticated:true},ai:{playerId:'b',authenticated:true}};
  const midas=midasPvpRewards(s,seats);
  const base={settlementId:'midas-test',matchId:'m',players:['a','b'] as [string,string],winner:0 as const,durationMs:120000,earlyExit:false,midas};
  expect(pvpAward(base,0).amount).toBe(28);
  expect(pvpAward(base,1).amount).toBe(1);
  expect(midasPvpRewards(s,{...seats,ai:{playerId:'a',authenticated:true}})[0].treasures).toBe(0);
 });
});
