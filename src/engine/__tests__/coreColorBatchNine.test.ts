import {describe,it,expect} from 'vitest';
import {createCardPractice} from '../cardPractice';
import {getCardDef} from '../cardRegistry';
import {dispatchAction,resolveMandatoryChoiceOnTimeout} from '../reducer';
import {canActivateAbility,canPlayCard} from '../validation';
import {withInstanceManaCost} from '../mana';
import {startTurn,placeMinionInSlot,resolveDeaths} from '../effects';
import type {GameState,TargetRef} from '../types';
const skeleton='dec12-black-002';
const ref=(instanceId:string):TargetRef=>({kind:'MINION',instanceId});
const entry=(instanceId:string,cardId:string)=>({instanceId,cardId});
const choose=(s:GameState,...ids:string[])=>dispatchAction(s,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:ids}).state;
const chooseHand=(s:GameState,instanceId:string)=>dispatchAction(s,{type:'RESOLVE_DRAW_HAND_CHOICE',playerId:'player',instanceId}).state;
function setup(key:string){
 const s=createCardPractice('ccr-'+key,317)!;
 const p=s.players.player,e=s.players.ai, card=p.hand[0];
 const cast=(target?:TargetRef)=>dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:card.instanceId,
  ...(getCardDef(card.cardId).type==='CREATURE'?{slotIndex:3}:{}),...(target?{target}:{})}).state;
 return {s,p,e,card,cast};
}
describe('Web refresh round nine',()=>{
 it.each([['black-021',1,4],['black-058',1,4]] as const)('validates %s cost, actual exile and use limit',(key,uses,cost)=>{
  const {p,e,card,cast}=setup(key);
  p.graveyard=[entry('a','ccr-green-070'),entry('z',skeleton),entry('b','ccr-black-058'),entry('c','ccr-black-058')];
  e.graveyard=[entry('foreign','ccr-black-058')];
  const q=cast();
  const act=(g:GameState)=>dispatchAction(g,{type:'ACTIVATE_ABILITY',sourceKind:'MINION',playerId:'player',instanceId:card.instanceId,abilityId:'corpsecraft'}).state;
  const choice=act(q);
  expect(choice.pendingBoardKeepChoice).toMatchObject({outcome:'CORPSECRAFT',graveCost:cost});
  expect(()=>choose(choice,'foreign')).toThrow();
  expect(()=>choose(choice,'b','b')).toThrow();
  expect(()=>choose(choice,'z')).toThrow();
  if(cost===4)expect(()=>choose(choice,'a','z')).toThrow();
  const cancelled=resolveMandatoryChoiceOnTimeout(choice).state;
  expect(cancelled.players.player.graveyard).toHaveLength(4);
  expect(cancelled.players.player.board[3]?.activatedUseCount??0).toBe(0);
  const done=choose(choice,'b');
  expect(done.players.player.graveyard.some(c=>c.instanceId==='b')).toBe(false);
  expect(done.players.player.board.some(c=>c?.cardId===skeleton&&c.createdToken)).toBe(true);
  expect(done.permanentExileCount).toBe((q.permanentExileCount??0)+1);
  expect(done.players.player.exiledCards?.some(c=>c.instanceId==='b')??false).toBe(false);
  expect(canActivateAbility(done,'player','MINION',card.instanceId,'corpsecraft').valid).toBe(uses>1);
  if(uses>1){
   const twice=choose(act(done),'c');
   expect(twice.players.player.board.filter(c=>c?.cardId===skeleton)).toHaveLength(2);
  }
 });
 it('Bone Bank grants 1–3 Corpses plus one only for three Skeletons, rejecting other cards',()=>{
  const {p,cast}=setup('black-074');
  p.graveyard=[entry('a',skeleton),entry('b',skeleton),entry('c',skeleton),entry('other','ccr-blue-112')];
  const q=cast();expect(()=>choose(q)).toThrow();expect(()=>choose(q,'other')).toThrow();
  expect(choose(q,'a').players.player.resources.BLACK).toBe(q.players.player.resources.BLACK+1);
  const end=choose(q,'a','b','c');
  expect(end.players.player.resources.BLACK).toBe(q.players.player.resources.BLACK+4);
  expect(end.players.player.graveyard.some(c=>c.instanceId==='other')).toBe(true);
 });
 it('burial puts the chosen physical Soul Harvest copy in the grave and moves at most three cards without resource',()=>{
  const {s,p,e,cast}=setup('black-086');
  p.hand.splice(1);
  expect(canPlayCard(s,'player',p.hand[0].instanceId).valid).toBe(false);
  p.hand.push(entry('harvest','core-refresh-blk-077'),entry('plain','dawn_squire'));
  e.graveyard=Array.from({length:4},(_,i)=>entry('foreign-'+i,'dawn_squire'));
  const q=cast();expect(()=>chooseHand(q,'plain')).toThrow();
  const out=chooseHand(q,'harvest');
  expect(out.players.ai.graveyard).toHaveLength(1);
  expect(out.players.player.graveyard.filter(x=>x.graveyardOriginalOwnerId==='ai')).toHaveLength(3);
  expect(out.players.player.graveyard.find(c=>c.instanceId==='harvest')?.soulHarvestSouls??0).toBe(0);
  expect(out.players.player.resources.BLACK).toBe(q.players.player.resources.BLACK);
  const dead=out.players.player.board.find(c=>c!==null)!;dead.health=0;
  resolveDeaths(out,[]);
  expect(out.players.player.graveyard.find(c=>c.instanceId==='harvest')?.soulHarvestSouls).toBe(1);
 });
 it('Trumpeter adds Squires to hand, not the field, and preserves Wear',()=>{
  const {p,cast}=setup('yellow-055');const q=cast();
  expect(q.players.player.hand.map(c=>c.cardId)).toEqual(['squire_token','squire_token']);
  expect(q.players.player.board.filter(Boolean)).toHaveLength(p.board.filter(Boolean).length+1);
  expect(getCardDef('ccr-yellow-055').combatWear).toEqual({attackDelta:0,healthDelta:-1});
 });
 it('Commander adds temporary HP only to the other declared blocker',()=>{
  const {cast}=setup('yellow-056');
  const q=cast(), p=q.players.player,e=q.players.ai;
  const a=p.board[3]!,b=p.board.find(c=>c&&c!==a)!,idle=p.board.find(c=>c&&c!==a&&c!==b)!;
  const attacker=placeMinionInSlot(q,'ai',getCardDef('dawn_squire'),'enemy-center',3);
  a.summoningSickness=false;b.summoningSickness=false;
  q.activePlayer='ai';q.turnStep='DECLARE_BLOCKERS';
  q.combat={attackingPlayer:'ai',defendingPlayer:'player',attackers:[attacker.instanceId],blockers:{},blockedSnapshot:{},priorityPlayer:'player',tricksPassedBy:[]};
  const result=dispatchAction(q,{type:'CONFIRM_BLOCKERS',playerId:'player',assignments:{[attacker.instanceId]:[a.instanceId,b.instanceId]}}).state;
  expect(result.players.player.board[b.slotIndex]?.tempHealthBonus).toBe(1);
  expect(result.players.player.board[a.slotIndex]?.tempHealthBonus).toBe(0);
  expect(result.players.player.board[idle.slotIndex]?.tempHealthBonus).toBe(0);
  expect(e.board[3]?.instanceId).toBe(attacker.instanceId);
 });
 it('Survival Instinct grants temporary HP and prevents only the next cycle Sleep',()=>{
  const {p,cast}=setup('green-070');
  const a=p.board.find(c=>c!==null)!;
  const q=cast(ref(a.instanceId));
  expect(q.players.player.board[a.slotIndex]).toMatchObject({tempHealthBonus:3,guardNextCycleSleep:true});
  q.dayNightTurnsElapsed=99;
  startTurn(q,'ai',[]);
  expect(q.players.player.board[a.slotIndex]?.statuses.sleep).toBe(0);
  expect(q.players.player.board[a.slotIndex]?.guardNextCycleSleep).toBeUndefined();
  q.dayNightTurnsElapsed=99;
  startTurn(q,'ai',[]);
  expect(q.players.player.board[a.slotIndex]?.statuses.sleep).toBe(1);
 });
 it('Hydra claws exile no more than six and use standard Bleeding from printed ATK',()=>{
  const {s,p,e,cast}=setup('green-085');
  p.graveyard=Array.from({length:7},(_,i)=>entry('hydra-'+i,'dec11-grn-twinhead-hydra'));
  e.board.fill(null);
  const foe=placeMinionInSlot(s,'ai',getCardDef('dawn_squire'),'foe',3);
  const q=cast();
  expect(q.pendingBoardKeepChoice?.limit).toBe(6);
  expect(()=>choose(q,...p.graveyard.map(c=>c.instanceId))).toThrow();
  const result=dispatchAction(q,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:['hydra-1']});
  expect(result.state.players.ai.board[foe.slotIndex]?.statuses.bleeding).toBe(1);
  expect(result.state.players.ai.board[foe.slotIndex]?.statuses.bleedingDamage).toEqual([Math.max(1,Math.floor((getCardDef('dec11-grn-twinhead-hydra').attack??0)/3))]);
  expect(result.state.players.ai.board[foe.slotIndex]?.health).toBe(foe.health);
  expect(result.state.permanentExileCount).toBe(1);
 });
 it('Mana Sleight discounts the selected blue card and adds a blue pip penalty to a different card',()=>{
  const {p,cast}=setup('blue-088');
  p.hand.splice(1);
  p.hand.push(entry('blue','ccr-blue-112'),entry('other','dawn_squire'));
  const q=cast();expect(()=>chooseHand(q,'other')).toThrow();
  const out=chooseHand(q,'blue').players.player.hand;
  expect(withInstanceManaCost(getCardDef(out[0].cardId),out[0]).manaCost.colored.BLUE).toBe(5);
  expect(withInstanceManaCost(getCardDef(out[1].cardId),out[1]).manaCost.colored.BLUE).toBe(3);
 });
 it('Wave Sage can swap sides, retains armor, and rejects Legendary and duplicate targets',()=>{
  const {s,p,e,cast}=setup('blue-112');
  const a=p.board.find(c=>c!==null)!,b=e.board.find(c=>c!==null)!;
  a.health=2;a.maxHealth=5;a.armor=3;b.health=6;b.maxHealth=8;
  const legend=placeMinionInSlot(s,'ai',getCardDef('dec11-white-051'),'legend',3);
  const q=cast();
  expect(()=>choose(q,a.instanceId,legend.instanceId)).toThrow();
  expect(()=>choose(q,a.instanceId,a.instanceId)).toThrow();
  const out=choose(q,a.instanceId,b.instanceId);
  expect(out.players.player.board[a.slotIndex]).toMatchObject({health:6,maxHealth:9,armor:3});
  expect(out.players.ai.board[b.slotIndex]).toMatchObject({health:2,maxHealth:4});
 });
});
