import {describe,expect,it} from 'vitest';
import {projectEventsForSeat,projectStateForSeat} from '../../../server/projection';
import {getCardDef} from '../cardRegistry';
import {addCardToGraveyard,exileCreature,phaseCreature,placeMinionInSlot,resolveEffects,startTurn} from '../effects';
import type {GameEvent} from '../events';
import {withInstanceManaCost} from '../mana';
import {createMatch,dispatchAction} from '../reducer';
import type {GameState,PlayerId} from '../types';

const TIMELINE='dec12-gray-033';
const CREATURE='gray-v2-012';
function fixture():GameState {
 const s=createMatch({playerDeckId:'gray_deck',aiDeckId:'blue_deck',aiDifficulty:'normal',seed:75}).state;
 Object.assign(s,{phase:'PLAYING',activePlayer:'player',turnNumber:6,turnStep:'MAIN_1'});
 for (const p of Object.values(s.players)) {
  p.hand=[];p.deck=Array.from({length:12},(_,i)=>({instanceId:p.id+'-d'+i,cardId:CREATURE}));
  p.board.fill(null);p.graveyard=[];
  p.manaPool.GRAY=40;p.maxManaPool.GRAY=40;
 }
 return s;
}
function board(s:GameState,side:PlayerId,id:string,slot:number,cardId=CREATURE){
 return placeMinionInSlot(s,side,getCardDef(cardId),id,slot);
}
function cast(s:GameState) {
 s.players.player.hand.unshift({instanceId:'timeline',cardId:TIMELINE});
 return dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'timeline'});
}
const hasInDeckOrHand=(s:GameState,owner:PlayerId,id:string)=>
 [...s.players[owner].deck,...s.players[owner].hand].some(c=>c.instanceId===id);

describe('Gray #33 permanent exile history and timeline reset',()=>{
 it('discounts printed Gray 40 on both hands by real exiles only, never below zero',()=>{
  const s=fixture();
  board(s,'player','own-1',0);board(s,'ai','foe-1',0);board(s,'player','temporarily-out',1);
  const events:GameEvent[]=[];
  exileCreature(s,'own-1',events);exileCreature(s,'foe-1',events);
  phaseCreature(s,'temporarily-out',events);
  const cost=()=>withInstanceManaCost(getCardDef(TIMELINE),{coloredManaDiscount:{GRAY:1}},s,'player').manaCost;
  expect(cost()).toEqual({colored:{GRAY:37},generic:0});
  for(let i=0;i<42;i++){board(s,'ai','old-'+i,0);exileCreature(s,'old-'+i,events);}
  expect(cost()).toEqual({colored:{},generic:0});
  expect(getCardDef(TIMELINE).cost).toBe(40);
 });
 it('restores both heroes directly and shuffles each original owner’s cards; no token reinsertion',()=>{
  const s=fixture(),out:GameEvent[]=[];
  const own=board(s,'player','owned',0);own.coloredManaDiscount={GRAY:1};
  board(s,'ai','their-own',0);
  board(s,'player','no-token-return',1,'squire_token');
  exileCreature(s,'owned',out);exileCreature(s,'their-own',out);exileCreature(s,'no-token-return',out);
  Object.assign(s.players.player.hero,{hp:7,maxHp:46,armor:3});
  Object.assign(s.players.ai.hero,{hp:54,maxHp:57,armor:9});
  s.players.player.hand.push({instanceId:'already-in-hand',cardId:CREATURE});
  const {state,events}=cast(s);
  for (const p of Object.values(state.players)) expect(p.hand).toHaveLength(8);
  expect(state.players.player.hero).toMatchObject({hp:40,maxHp:46,armor:3});
  expect(state.players.ai.hero).toMatchObject({hp:40,maxHp:57,armor:9});
  expect(state.players.player.hand.some(c=>c.instanceId==='already-in-hand')).toBe(true);
  expect(hasInDeckOrHand(state,'player','owned')).toBe(true);
  expect(hasInDeckOrHand(state,'ai','their-own')).toBe(true);
  expect(hasInDeckOrHand(state,'ai','owned')).toBe(false);
  expect(hasInDeckOrHand(state,'player','their-own')).toBe(false);
  expect(hasInDeckOrHand(state,'player','no-token-return')).toBe(false);
  expect([...state.players.player.deck,...state.players.player.hand].find(c=>c.instanceId==='owned')).toMatchObject({coloredManaDiscount:{GRAY:1}});
  expect(events.filter(e=>e.type==='HERO_HP_RESET')).toEqual([
   expect.objectContaining({playerId:'player',hp:40}),expect.objectContaining({playerId:'ai',hp:40}),
  ]);
  expect(events.some(e=>e.type==='DAMAGE_DEALT'||e.type==='HEALING_DONE'||e.type==='MINION_SUMMONED'||e.type==='FINAL_TRIGGER_FIRED')).toBe(false);
  expect(withInstanceManaCost(getCardDef(TIMELINE),{},state,'player').cost).toBe(37);
  expect(state.players.player.exiledCards??[]).toHaveLength(0);
  expect(s.players.player.exiledCards).toHaveLength(1);
 });
 it('keeps a retired historical card in exile rather than reintroducing it',()=>{
  const s=fixture(),events:GameEvent[]=[];
  board(s,'player','retired-old',0,'dec12-gray-002');exileCreature(s,'retired-old',events);
  expect(s.players.player.exiledCards?.some(x=>x.instanceId==='retired-old')??false).toBe(false);
  const {state}=cast(s);expect(hasInDeckOrHand(state,'player','retired-old')).toBe(false);
 });
 it('fills only available draws, never fatigues; does not trim an already larger hand',()=>{
  const s=fixture();
  s.players.player.deck=[]; s.players.ai.deck=[];
  s.players.ai.hand=Array.from({length:9},(_,i)=>({instanceId:'old-in-hand-'+i,cardId:CREATURE}));
  const {state,events}=cast(s);
  expect(state.players.player.hand).toHaveLength(0);
  expect(state.players.ai.hand).toHaveLength(9);
  expect(state.players.player.hero.hp).toBe(40);
  expect(events.some(e=>e.type==='FATIGUE_DAMAGE'||e.type==='CARD_BURNED')).toBe(false);
 });
 it('uses true owner, not stolen graveyard, and records permanent grave exiles once',()=>{
  const s=fixture(),events:GameEvent[]=[];
  // Black Fog can send an opponent’s creature to the other grave row.
  addCardToGraveyard(s,'ai',{instanceId:'fog-victim',cardId:CREATURE},events,false,'player');
  s.players.player.hand=[{instanceId:'exile-gy',cardId:'dec12-gray-059'}];
  const gone=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'exile-gy'}).state;
  expect(gone.permanentExileCount).toBe(1);
  expect(gone.players.ai.exiledCards?.map(c=>c.instanceId)).toEqual(['fog-victim']);
  expect(gone.players.player.exiledCards??[]).toHaveLength(0);
  gone.players.player.manaPool.GRAY=40;
  const {state}=cast(gone);
  expect(hasInDeckOrHand(state,'ai','fog-victim')).toBe(true);
  expect(hasInDeckOrHand(state,'player','fog-victim')).toBe(false);
 });
 it('captures existing grave burns but does not recycle spent generated grave-only cards',()=>{
  const s=fixture(),events:GameEvent[]=[];
  s.players.ai.graveyard=[{instanceId:'old-real',cardId:CREATURE},{instanceId:'old-generated',cardId:'squire_token'}];
  resolveEffects(s,'ai',getCardDef(CREATURE),'burner',undefined,events,0,[{type:'BURN_OWN_GRAVEYARD'}]);
  expect(s.permanentExileCount).toBe(2);
  expect(s.players.ai.exiledCards?.map(c=>c.instanceId)).toEqual(['old-real']);
  expect(s.players.ai.graveyard).toEqual([]);
  expect(events.find(e=>e.type==='GRAVEYARD_UPDATED')).toMatchObject({removedCardIds:[CREATURE,'squire_token'],count:0});
  const {state}=cast(s);
  expect(hasInDeckOrHand(state,'ai','old-real')).toBe(true);
  expect(hasInDeckOrHand(state,'ai','old-generated')).toBe(false);
 });
 it('never puts hidden exile IDs into either PvP payload; mirrors reset and draw redactions',()=>{
  const s=fixture();
  s.players.player.hand=[{instanceId:'expiring-secret',cardId:CREATURE,expiresAtTurn:7}];
  s.turnNumber=7; s.activePlayer='player';
  const round:GameEvent[]=[];startTurn(s,'player',round);s.turnStep='MAIN_1';
  expect(s.players.player.exiledCards?.some(x=>x.instanceId==='expiring-secret')).toBe(true);
  for(const side of ['player','ai'] as const){
   const projection=projectStateForSeat(s,side);
   expect(projection.permanentExileCount).toBe(1);
   expect(projection.players.player.exiledCards).toBeUndefined();
   expect(projection.players.ai.exiledCards).toBeUndefined();
   expect(JSON.stringify(projectEventsForSeat(round,side,s))).not.toContain('expiring-secret');
  }
  const {state,events}=cast(s);
  expect(hasInDeckOrHand(state,'player','expiring-secret')).toBe(true);
  const own=[...state.players.player.deck,...state.players.player.hand].find(c=>c.instanceId==='expiring-secret');
  expect(own?.expiresAtTurn).toBeUndefined();
  const pi=projectStateForSeat(state,'ai');
  expect(pi.players.ai.deck.map(c=>c.instanceId)).not.toContain('expiring-secret');
  const projectedEvents=projectEventsForSeat(events,'ai',state);
  expect(projectedEvents.find(e=>e.type==='HERO_HP_RESET')).toMatchObject({playerId:'ai',hp:40});
  expect(projectedEvents.filter(e=>e.type==='CARD_DRAWN').filter(e=>e.playerId==='ai').every(e=>e.cardId==='hidden_card')).toBe(true);
 });
});
