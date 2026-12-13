import {describe,expect,it} from 'vitest';
import {projectStateForSeat} from '../../../server/projection';
import {getCardDef} from '../cardRegistry';
import {placeMinionInSlot,startTurn} from '../effects';
import {advanceGrayPugs} from '../grayChaos';
import type {GameEvent} from '../events';
import {createMatch,dispatchAction} from '../reducer';
import {nextRandom} from '../rng';
import {END_TURN_HAND_LIMIT,type GameState,type PlayerId} from '../types';

const PUG='dec12-gray-053';
const CHAOS='dec12-gray-059';
function setup():GameState{
 const s=createMatch({playerDeckId:'gray_deck',aiDeckId:'blue_deck',aiDifficulty:'normal',seed:72}).state;
 Object.assign(s,{phase:'PLAYING',turnStep:'MAIN_1',turnNumber:6,activePlayer:'player'});
 for(const p of Object.values(s.players)){
  p.hand=[];p.deck=Array.from({length:6},(_,i)=>({instanceId:p.id+'-d'+i,cardId:'dawn_squire'}));
  p.graveyard=[];p.board.fill(null);p.manaPool.GRAY=30;
 }
 return s;
}
function seedWhere(first:(n:number)=>boolean, second:(n:number)=>boolean=()=>true) {
 for(let seed=1;seed<10000;seed++){
  const a=nextRandom(seed),b=nextRandom(a.nextState);
  if(first(a.value)&&second(b.value))return seed;
 }
 throw new Error('No deterministic test seed');
}
function start(s:GameState,owner:PlayerId,turn:number):GameEvent[]{
 const events:GameEvent[]=[];
 s.turnNumber=turn;s.activePlayer=owner;
 startTurn(s,owner,events);
 return events;
}
function castChaos(s:GameState){
 s.players.player.hand=[{instanceId:'chaos',cardId:CHAOS}];
 return dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'chaos'});
}
const add=(s:GameState,owner:PlayerId,id:string,slot:number,cardId='dawn_squire')=>
 placeMinionInSlot(s,owner,getCardDef(cardId),id,slot);
const entry=(id:string,cardId='dawn_squire')=>({instanceId:id,cardId});

describe('Gray Phasing Pug',()=>{
 it('rolls only on the owner start, leaves without ETB/death, and restores the same injured and buffed instance',()=>{
  const s=setup(),m=add(s,'player','pug',3,PUG);m.attack=3;m.maxHealth=5;m.health=4;
  s.rngState=seedWhere(a=>a<.8,b=>b>=.05);
  expect(start(s,'ai',7).some(e=>e.type==='CREATURE_PHASED_OUT')).toBe(false);
  expect(s.players.player.board[3]?.instanceId).toBe('pug');
  s.rngState=seedWhere(a=>a<.8,b=>b>=.05);
  const leaves=start(s,'player',8);
  expect(leaves).toContainEqual(expect.objectContaining({type:'CREATURE_PHASED_OUT',instanceId:'pug',turns:0}));
  expect(leaves.some(e=>e.type==='MINION_DIED'||e.type==='FINAL_TRIGGER_FIRED')).toBe(false);
  expect(s.players.player.board.every(x=>x?.instanceId!=='pug')).toBe(true);
  expect(s.players.player.phasedOut).toHaveLength(1);
  expect(s.players.player.graveyard).toEqual([]);
  s.rngState=seedWhere(a=>a<.2,b=>b>=.05);
  const arrives=start(s,'player',10);
  expect(s.players.player.board[3]).toMatchObject({instanceId:'pug',cardId:PUG,attack:3,health:4,maxHealth:5});
  expect(s.players.player.phasedOut).toHaveLength(0);
  expect(arrives.filter(e=>e.type==='CREATURE_PHASED_IN')).toHaveLength(1);
  expect(arrives.some(e=>e.type==='MINION_SUMMONED'||e.type==='BATTLECRY_TRIGGERED'||e.type==='CREATURE_PHASED_OUT')).toBe(false);
 });
 it('refuses an inactive owner even when the start hook is called directly, before consuming rolls',()=>{
  const s=setup();add(s,'player','pug',3,PUG);
  s.activePlayer='ai';s.rngState=seedWhere(a=>a<.2,b=>b<.05);
  const rng=s.rngState, events:GameEvent[]=[];
  advanceGrayPugs(s,'player',events);
  expect(s.players.player.board[3]?.instanceId).toBe('pug');
  expect(s.players.player.hand).toHaveLength(0);
  expect(s.rngState).toBe(rng);
  expect(events).toEqual([]);
 });
 it.each(['player','ai'] as const)('does not roll a phased-out Pug reward or return on the other side’s actual turn (%s owner)',(owner)=>{
  const opponent=owner==='player'?'ai':'player', s=setup();
  s.activePlayer=owner;
  add(s,owner,'pug',3,PUG);
  s.rngState=seedWhere(a=>a<.8,b=>b>=.05);
  start(s,owner,8);
  expect(s.players[owner].phasedOut[0]?.grayPugAway).toBe(true);
  const seed=seedWhere(a=>a<.2,b=>b<.05);
  s.rngState=seed;
  const ownerMain=dispatchAction(s,{type:'PICK_TURN_MANA',playerId:owner,color:s.players[owner].deckColors[0]!}).state;
  const next=dispatchAction(ownerMain,{type:'END_TURN',playerId:owner});
  expect(next.state.activePlayer).toBe(opponent);
  expect(next.state.rngState).toBe(seed);
  expect(next.state.players[owner].phasedOut[0]?.minion.instanceId).toBe('pug');
  expect(next.state.players[owner].hand).toEqual(s.players[owner].hand);
  expect(next.events.some(e=>e.type==='CREATURE_PHASED_IN')).toBe(false);
  const otherMain=dispatchAction(next.state,{type:'PICK_TURN_MANA',playerId:opponent,color:next.state.players[opponent].deckColors[0]!}).state;
  const back=dispatchAction(otherMain,{type:'END_TURN',playerId:opponent});
  expect(back.state.activePlayer).toBe(owner);
  expect(back.state.players[owner].board[3]?.instanceId).toBe('pug');
  expect(back.state.players[owner].hand.some(c=>getCardDef(c.cardId).rarity==='EPIC')).toBe(true);
 });
 it('keeps waiting if return succeeds while no slot is legal; does not bounce, die, or re-roll after return',()=>{
  const s=setup();add(s,'player','pug',3,PUG);s.rngState=seedWhere(a=>a<.8,b=>b>=.05);start(s,'player',8);
  for(let i=0;i<7;i++)if(i!==3)add(s,'player','fill'+i,i);
  s.players.player.centerLockedThroughTurn=12;
  s.rngState=seedWhere(a=>a<.2,b=>b>=.05);
  const waiting=start(s,'player',10);
  expect(waiting.some(e=>e.type==='CREATURE_PHASED_IN'||e.type==='CREATURE_BOUNCED')).toBe(false);
  expect(s.players.player.phasedOut).toHaveLength(1);
  s.players.player.board[2]=null;
  s.rngState=seedWhere(a=>a<.2,b=>b>=.05);
  start(s,'player',12);
  expect(s.players.player.board[2]).toMatchObject({instanceId:'pug'});
  expect(s.players.player.board[3]).toBeNull();
  expect(s.players.player.phasedOut).toHaveLength(0);
 });
 it('5% Epic reward can occur independently while moving out even above ten',()=>{
  const s=setup();add(s,'player','pug',3,PUG);s.rngState=seedWhere(a=>a<.8,b=>b<.05);
  const events=start(s,'player',8);
  expect(events.some(e=>e.type==='CREATURE_PHASED_OUT')).toBe(true);
  const reward=s.players.player.hand.find(c=>getCardDef(c.cardId).rarity==='EPIC')!;
  expect(reward).toBeDefined();
  expect(getCardDef(reward.cardId)).toMatchObject({collectible:true,rarity:'EPIC'});
  expect(events.some(e=>e.type==='CARD_DRAWN'&&e.cardId===reward.cardId)).toBe(false);
  const full=setup();add(full,'player','pug-full',3,PUG);
  full.players.player.hand=Array.from({length:END_TURN_HAND_LIMIT},(_,i)=>entry('full'+i));
  full.rngState=seedWhere(a=>a<.8,b=>b<.05);
  start(full,'player',8);
  // A normal turn draw plus the independently generated Epic.
  expect(full.players.player.hand).toHaveLength(END_TURN_HAND_LIMIT + 2);
  expect(full.players.player.hand.some(c=>getCardDef(c.cardId).rarity==='EPIC')).toBe(true);
 });
 it('does not send predictability or generated Epic identity to the PvP opposing seat',()=>{
  const s=setup();add(s,'player','pug',3,PUG);s.rngState=seedWhere(a=>a<.8,b=>b<.05);start(s,'player',8);
  expect(s.rngState).not.toBe(0);
  for(const side of ['player','ai'] as const)expect(projectStateForSeat(s,side).rngState).toBe(0);
  const other=projectStateForSeat(s,'ai');
  const generated=s.players.player.hand.find(c=>getCardDef(c.cardId).rarity==='EPIC')!;
  expect(generated).toBeDefined();
  expect(other.players.ai.hand.map(c=>c.cardId)).not.toContain(generated.cardId);
 });
});

describe('Great Time Chaos',()=>{
 it('one guaranteed round unconditionally selects one creature per nonempty combined pool and leaves Legends / non-creature cards',()=>{
  const s=setup();
  add(s,'player','death-unit',0,'dec12-black-003');add(s,'player','legend',1,'inferno_hellkite');
  s.players.ai.graveyard=[entry('dead-unit'),entry('dead-spell','red-rework-meteor'),entry('dead-legend','inferno_hellkite')];
  const originalAiGrave=s.players.ai.graveyard.map(c=>c.instanceId);
  const {state,events}=castChaos(s);
  expect(state.players.player.board[0]).toBeNull();
  expect(state.players.player.board[1]?.instanceId).toBe('legend');
  expect(state.players.ai.graveyard.map(c=>c.instanceId)).toEqual(['dead-spell','dead-legend']);
  expect(originalAiGrave).toEqual(['dead-unit','dead-spell','dead-legend']);
  expect(s.players.player.board[0]?.instanceId).toBe('death-unit');
  expect(events.some(e=>e.type==='FINAL_TRIGGER_FIRED'||e.type==='MINION_DIED'||e.type==='CARD_DRAWN'||(e.type==='RESOURCE_GAINED'&&e.sourceCardId!==CHAOS))).toBe(false);
  expect(events).toContainEqual(expect.objectContaining({type:'CREATURE_LEFT_BOARD',instanceId:'death-unit',destination:'EXILE'}));
  expect(events).toContainEqual(expect.objectContaining({type:'GRAVEYARD_UPDATED',playerId:'ai',removedCardIds:['dawn_squire']}));
 });
 it('samples each side from a single combined pool, not one hit per zone or per opposing side',()=>{
  const s=setup();
  for(const side of ['player','ai'] as const){
   add(s,side,side+'-board',0);
   s.players[side].graveyard=[entry(side+'-grave')];
  }
  for(let seed=1;seed<10000;seed++){
   const a=nextRandom(seed),b=nextRandom(a.nextState),gate=nextRandom(b.nextState);
   if(a.value>=.5&&b.value<.5&&gate.value>=.5){s.rngState=seed;break;}
  }
  const {state,events}=castChaos(s);
  expect(state.players.player.board[0]?.instanceId).toBe('player-board');
  expect(state.players.player.graveyard.map(c=>c.instanceId)).not.toContain('player-grave');
  expect(state.players.ai.board[0]).toBeNull();
  expect(state.players.ai.graveyard.map(c=>c.instanceId)).toEqual(['ai-grave']);
  expect(events.filter(e=>e.type==='CREATURE_LEFT_BOARD')).toHaveLength(1);
 });
 it('success rounds are 100/50/25/12.5%, stop immediately on first failure and continue the one side with cards',()=>{
  const s=setup();
  for(let i=0;i<6;i++)s.players.ai.graveyard.push(entry('ai'+i));
  // A stable nontrivial manual simulation checks both chances and consumption.
  for(let seed=1;seed<=40;seed++){
   const trial=structuredClone(s);trial.rngState=seed;
   let r=seed,remaining=[...s.players.ai.graveyard],passed=0;
   while(remaining.length){
    if(passed>0){const gate=nextRandom(r);r=gate.nextState;if(gate.value>=Math.pow(.5,passed))break;}
    const pick=nextRandom(r);r=pick.nextState;remaining.splice(Math.floor(pick.value*remaining.length),1);passed++;
   }
   const {state,events}=castChaos(trial);
   const marker=events.find(e=>e.type==='TEMPORAL_CHAOS_RESOLVED');
   expect(marker?.waves).toEqual(Array.from({length:passed},()=>[{ownerId:'ai',zone:'GRAVE'}]));
   expect(state.players.ai.graveyard.map(c=>c.instanceId)).toEqual(remaining.map(c=>c.instanceId));
   expect(state.rngState).toBe(r);
  }
 });
 it('does not remove or phase inactive Pug, and has no meaningful change if only Legends are present',()=>{
  const s=setup();add(s,'player','pug',2,PUG);s.rngState=seedWhere(a=>a<.8,b=>b>=.05);start(s,'player',8);
  s.turnStep='MAIN_1';s.players.player.manaPool.GRAY=30;
  add(s,'ai','flying-legend',3,'inferno_hellkite');
  const originalRng=s.rngState;
  const {state,events}=castChaos(s);
  expect(state.players.player.phasedOut.map(x=>x.minion.instanceId)).toEqual(['pug']);
  expect(state.players.ai.board[3]?.instanceId).toBe('flying-legend');
  expect(events.some(e=>e.type==='CREATURE_LEFT_BOARD'||e.type==='MINION_DIED')).toBe(false);
  expect(state.rngState).toBe(originalRng);
 });
});
