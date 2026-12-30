import {describe,it,expect} from 'vitest';
import {createMatch,dispatchAction} from '../reducer';
import {getCardDef} from '../cardRegistry';
import {allocInstanceId,bounceCreature,exileCreature,phaseCreature,placeMinionInSlot,resolveDeaths,moveCreatureToOwnGraveyard} from '../effects';
import {advanceMidasCampaignTurn,midasCampaignSpellCast} from '../midasCampaign';
import {instanceManaCost,withMidasCoatingCost} from '../mana';
import {midasCurrentCost,MIDAS_CASTLE_ID,MIDAS_KING_ID,MIDAS_QUEEN_ID,MIDAS_SMALL_GOLD_ID,MIDAS_LARGE_GOLD_ID,MIDAS_GOLD_CRATE_ID} from '../midasCampaignRules';
import {midasPvpRewards} from '../../../server/midasPvpGold';
import {pvpAward} from '../../../server/pvpGold';
import {projectStateForSeat} from '../../../server/projection';
import type {GameState,PlayerId} from '../types';
const WORKER='midas-campaign-017',GUARD='midas-campaign-008',FEAST='midas-campaign-016';
function game(side:PlayerId='player'){
 const s=createMatch({playerDeckId:'variant_yellow_muster',aiDeckId:'variant_yellow_muster',aiDifficulty:'normal',seed:31}).state;
 Object.assign(s,{phase:'PLAYING',turnStep:'MAIN_1',activePlayer:side,turnNumber:3});
 for(const p of Object.values(s.players)){p.hand=[];p.manaPool.YELLOW=40;p.maxManaPool.YELLOW=40;p.midasRebel=8;}
 return s;
}
function cast(s:GameState,cardId:string,slotIndex?:number,side:PlayerId='player',instanceId=allocInstanceId(s)){
 if(!s.players[side].hand.some(c=>c.instanceId===instanceId))s.players[side].hand.push({cardId,instanceId});
 return dispatchAction(s,{type:'PLAY_CARD',playerId:side,instanceId,slotIndex}).state;
}
const choose=(s:GameState,ids:string[],side:PlayerId='player')=>dispatchAction(s,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:side,instanceIds:ids}).state;
function fieldAbility(s:GameState,mode:string,ids:string[]){
 const f=s.players.player.field!;
 const picked=dispatchAction(s,{type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'FIELD',instanceId:f.instanceId,abilityId:getCardDef(MIDAS_CASTLE_ID).activatedAbility!.id}).state;
 return choose(choose(picked,[mode]),ids);
}
describe('Patch 0.10004 Midas',()=>{
 it('reduces only active owner Rebel then adds worker count; symmetric and clamped',()=>{
  const s=game();for(let i=0;i<3;i++)placeMinionInSlot(s,'player',getCardDef(WORKER),'p'+i,i);
  advanceMidasCampaignTurn(s,'player',[]);
  expect(s.players.player.midasRebel).toBe(9);expect(s.players.ai.midasRebel).toBe(8);
  advanceMidasCampaignTurn(s,'ai',[]);expect(s.players.ai.midasRebel).toBe(6);expect(s.players.player.midasRebel).toBe(9);
 });
 it('counts each exit from board once (death, bounce, exile, phase, sacrifice), no slot moves',()=>{
  const s=game(),p=s.players.player;
  for(let i=0;i<6;i++)placeMinionInSlot(s,'player',getCardDef(WORKER),'w'+i,i);
  resolveDeaths(s,[],new Set(['w0']));expect(p.midasRebel).toBe(9);
  bounceCreature(s,'w1',[]);expect(p.midasRebel).toBe(10);
  exileCreature(s,'w2',[]);expect(p.midasRebel).toBe(11);
  phaseCreature(s,'w3',[]);expect(p.midasRebel).toBe(12);
  moveCreatureToOwnGraveyard(s,p.board[4]!,[]);expect(p.midasRebel).toBe(13);
  const m=p.board[5]!;p.board[5]=null;p.board[6]=m;m.slotIndex=6;expect(p.midasRebel).toBe(13);
  p.midasRebel=30;exileCreature(s,m.instanceId,[]);expect(p.midasRebel).toBe(30);
 });
 it('melt all three denominations, complete action at burn threshold',()=>{
  let s=cast(game(),MIDAS_CASTLE_ID);s.players.player.hand=[MIDAS_SMALL_GOLD_ID,MIDAS_LARGE_GOLD_ID,MIDAS_GOLD_CRATE_ID].map((cardId,i)=>({cardId,instanceId:'g'+i}));
  s=fieldAbility(s,'midas-melt',['g0','g1','g2']);
  expect(s.players.player.midasMoltenGold).toBe(46);expect(s.players.player.midasCastleBurn).toBe(3);expect(s.players.player.midasCastCrateIds).toBeUndefined();
  expect(s.players.player.hand).toHaveLength(0);
 });
 it('gold coating persists once from hand to field to graveyard/reconnect, not onto other copies',()=>{
  let s=cast(game(),MIDAS_CASTLE_ID);s.players.player.hand=[{cardId:GUARD,instanceId:'coated'},{cardId:GUARD,instanceId:'plain'}];
  s=fieldAbility(s,'midas-coat',['coated']);const d=getCardDef(GUARD);
  expect(instanceManaCost(d,s.players.player.hand[0],s,'player').cost).toBe(16);
  expect(instanceManaCost(d,s.players.player.hand[1],s,'player').cost).toBe(8);
  expect(s.players.player.midasMoltenGold).toBe(12);
  s=cast(s,GUARD,0,'player','coated');
  expect(s.players.player.board[0]?.midasCoatingCost).toBe(8);
  expect(withMidasCoatingCost(d,s.players.player.board[0]!).cost).toBe(16);
  expect(projectStateForSeat(s,'ai').players.ai.board[0]?.midasCoatingCost).toBe(8);
  resolveDeaths(s,[],new Set(['coated']));
  const c=s.players.player.graveyard.find(x=>x.instanceId==='coated')!;
  expect(c.midasCoatingCost).toBe(8);expect(midasCurrentCost(d.cost,c)).toBe(16);expect(withMidasCoatingCost(d,c).cost).toBe(16);
  expect(getCardDef(GUARD).cost).toBe(8);
 });
 it('guard supports all three denominations with distinct legal buffs and limits',()=>{
  let s=cast(game(),MIDAS_CASTLE_ID);s=cast(s,GUARD,0);
  const instanceId=s.players.player.board[0]!.instanceId;
  for(const [cardId,mode] of [[MIDAS_SMALL_GOLD_ID,'midas-small'],[MIDAS_LARGE_GOLD_ID,'midas-large'],[MIDAS_GOLD_CRATE_ID,'midas-crate']] as const){
   const p=s.players.player;p.board[0]!.activatedUsedThisTurn=false;p.board[0]!.tapped=false;p.hand=[{cardId,instanceId:allocInstanceId(s)}];s.turnNumber++;
   const staged=dispatchAction(s,{type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'MINION',instanceId,abilityId:getCardDef(GUARD).activatedAbility!.id}).state;
   expect(staged.pendingBoardKeepChoice?.eligibleInstanceIds).toEqual([mode]);s=choose(staged,[mode]);
  }
  expect(s.players.player.board[0]).toMatchObject({attack:11,maxHealth:13,activatedUseCount:3});expect(s.players.player.midasCastCrateIds).toBeUndefined();
 });
 it('Feast triggers for mono-Yellow spell cost ≥10, 16 altar price doubles reward',()=>{
  for(const altarCost of [15,16]){
   const s=game();const p=s.players.player;p.altars=[{cardId:FEAST,instanceId:'feast',midasCoatingCost:altarCost-8},null,null];
   const base=getCardDef(MIDAS_GOLD_CRATE_ID);
   midasCampaignSpellCast(s,'player',{...base,cost:9},[]);expect(p.hand).toHaveLength(0);
   midasCampaignSpellCast(s,'player',{...base,cost:10},[]);expect(p.hand).toHaveLength(altarCost===16?2:1);
   midasCampaignSpellCast(s,'player',{...base,cost:12,type:'CREATURE'},[]);expect(p.hand).toHaveLength(altarCost===16?2:1);
  }
 });
 it('pasty hero heals one, Rebel +1',()=>{
  let s=game();s.players.player.hero.hp=30;s=cast(s,'midas-campaign-aux-69');
  s=choose(s,['midas-hero-heal']);expect(s.players.player.hero.hp).toBe(31);expect(s.players.player.midasRebel).toBe(9);
 });
 it.each([[0,160,160],[80,80,80],[120,40,40],[160,0,40]])('King and Queen history %i: %i / %i',(spent,k,q)=>{
  const s=game();s.players.player.midasYellowManaPaid=spent;
  expect(instanceManaCost(getCardDef(MIDAS_KING_ID),{instanceId:'k'},s,'player').cost).toBe(k);
  expect(instanceManaCost(getCardDef(MIDAS_QUEEN_ID),{instanceId:'q'},s,'player').cost).toBe(q);
 });
 it('crate cast grants +1 win or loss only, same physical crate never double rewarded',()=>{
  let s=game();s=cast(s,MIDAS_GOLD_CRATE_ID,undefined,'player','pcast');
  s.activePlayer='ai';s=cast(s,MIDAS_GOLD_CRATE_ID,undefined,'ai','acast');
  s.phase='GAME_OVER';s.winner='PLAYER_WIN';s.endReason='HP_ZERO';s.stats.turnsPlayed=6;s.stats.cardsPlayed.player=4;s.stats.cardsPlayed.ai=4;
  s.players.player.hand.push({cardId:MIDAS_GOLD_CRATE_ID,instanceId:'pcast'},{cardId:MIDAS_GOLD_CRATE_ID,instanceId:'held'});
  const seats={player:{playerId:'a',authenticated:true},ai:{playerId:'b',authenticated:true}};
  const r=midasPvpRewards(s,seats);expect(r[0]).toMatchObject({crates:1,castCrates:1});expect(r[1]).toMatchObject({crates:0,castCrates:1});
  const match={settlementId:'settle',matchId:'m',players:['a','b'] as [string,string],winner:0 as const,durationMs:120000,earlyExit:false,midas:r};
  expect(pvpAward(match,0).amount).toBe(15);expect(pvpAward(match,1).amount).toBe(3);
  expect(pvpAward({...match,earlyExit:true},0).amount).toBe(0);
  expect(midasPvpRewards(s,{...seats,ai:{playerId:'bot',authenticated:false}}).every(x=>!x.castCrates&&!x.crates)).toBe(true);
 });
});
