import {describe,expect,it} from 'vitest';
import {getCardDef} from '../cardRegistry';
import {applyDamage,placeMinionInSlot,resolveDeaths,resolveEffects,startTurn} from '../effects';
import {getEffectiveCreatureStats} from '../positioning';
import {createMatch,dispatchAction} from '../reducer';
import {canActivateAbility} from '../validation';
import type {GameEvent} from '../events';
import {SKELETON_KING_ID as KING} from '../skeletonKing';

const card=(id:string)=>({instanceId:'g'+id,cardId:'dec12-black-'+id});
const command={type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'MINION',instanceId:'king',abilityId:'royal-command'} as const;
function setup(){
 const s=createMatch({playerDeckId:'black_deck',aiDeckId:'blue_deck',aiDifficulty:'normal',seed:42}).state;
 s.phase='PLAYING';s.turnStep='MAIN_1';s.activePlayer='player';
 const p=s.players.player;
 p.board.fill(null);p.graveyard=[];p.manaPool.BLACK=12;
 const king=placeMinionInSlot(s,'player',getCardDef(KING),'king',3);
 const events:GameEvent[]=[];
 const kill=(...ids:string[])=>resolveDeaths(s,events,new Set(ids));
 const allowed=()=>canActivateAbility(s,'player','MINION','king','royal-command').valid;
 return {s,p,king,events,kill,allowed};
}
describe('Skeleton King',()=>{
 it('plays a 12/12 for 12 black and raises an optimal pair without replaying their ETB',()=>{
  const {s,p}=setup();p.board.fill(null);p.hand=[{instanceId:'king',cardId:KING}];
  p.graveyard=['031','027','020','010'].map(card);
  const {state,events}=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'king',slotIndex:3});
  expect(state.players.player.manaPool.BLACK).toBe(0);
  expect(state.players.player.board[3]).toMatchObject({attack:12,health:12,souls:0});
  expect(state.players.player.graveyard.map(c=>c.cardId)).toEqual(['031','027'].map(n=>card(n).cardId));
  expect(events.filter(e=>e.type==='MINION_SUMMONED'&&e.royalRite==='army')).toHaveLength(2);
  expect(state.players.player.board.filter(Boolean)).toHaveLength(3);
 });
 it('counts non-token deaths on both sides independently and caps ATK',()=>{
  const {s,king,kill}=setup();
  const other=placeMinionInSlot(s,'ai',getCardDef(KING),'other',2);
  for(let i=0;i<9;i++){
    placeMinionInSlot(s,i%2?'ai':'player',getCardDef('fire_elemental'),'body'+i,0,{isToken:i===0});
    kill('body'+i);
    expect(king.souls).toBe(Math.min(i,6));
    expect(other.souls).toBe(king.souls);
  }
  expect(getEffectiveCreatureStats(s,king).attack).toBe(18);
  kill('other');expect(s.players.ai.returningKings?.[0].souls).toBe(3);
  expect(king.souls).toBe(6);
 });
 it('requires Soul, a valid grave and a free slot, then spends 4 black and 2 Soul once',()=>{
  const {s,p,king,allowed}=setup();king.souls=4;
  p.graveyard=[card('027')];expect(allowed()).toBe(false);
  p.graveyard.push(card('020'),card('010'));king.souls=1;expect(allowed()).toBe(false);
  king.souls=4;expect(allowed()).toBe(true);
  const {state,events}=dispatchAction(s,command);
  const q=state.players.player;
  expect(q.manaPool.BLACK).toBe(8);expect(q.board[3]?.souls).toBe(2);
  expect(king.souls).toBe(4);
  expect(canActivateAbility(state,'player','MINION','king','royal-command').valid).toBe(false);
  expect(events.some(e=>e.type==='MINION_SUMMONED'&&e.royalRite==='command')).toBe(true);
  resolveDeaths(state,events,new Set(['g020']));
  expect(q.graveyard.some(c=>c.instanceId==='g020')).toBe(false);
  expect(events.some(e=>e.type==='CREATURE_LEFT_BOARD'&&e.destination==='EXILE')).toBe(true);
 });
 it('returns three times only on friendly starts, retaining excess Souls and no ETB',()=>{
  const {s,p,events,kill}=setup();p.graveyard=[card('010')];
  for(let i=1;i<=3;i++){
    s.players.player.board[3]!.souls=5;
    applyDamage(s,'ai',undefined,undefined,{kind:'MINION',instanceId:'king'},99,events);
    resolveDeaths(s,events);expect(s.players.player.board[3]).toBeNull();
    startTurn(s,'ai',events);expect(s.players.player.board[3]).toBeNull();
    startTurn(s,'player',events);
    expect(s.players.player.board[3]).toMatchObject({instanceId:'king',health:12,souls:2,royalReturns:i});
    expect(s.players.player.graveyard).toHaveLength(1);

  }
  const owner=s.players.player;
  resolveEffects(s,'player',getCardDef(KING),'x',{kind:'MINION',instanceId:'king'},events,0,[{type:'BOUNCE_MINION'}]);
  expect(owner.hand.some(c=>c.instanceId==='king')).toBe(true);
  owner.hand=owner.hand.filter(c=>c.instanceId!=='king');
  const replay=placeMinionInSlot(s,'player',getCardDef(KING),'king',3);
  expect(replay.souls).toBe(0);expect(replay.royalReturns).toBe(3);
  replay.souls=6;kill('king');expect(owner.returningKings).toBeUndefined();
  expect(owner.graveyard.some(c=>c.instanceId==='king')).toBe(true);
 });
 it('does not count itself or simultaneous casualties toward its own revival',()=>{
  const {s,p,king,kill}=setup();king.souls=2;
  placeMinionInSlot(s,'ai',getCardDef('fire_elemental'),'body',0);
  kill('king','body');expect(p.returningKings).toBeUndefined();
 });
 it('never overwrites occupied slots',()=>{
   const {s,p,king,kill,allowed,events}=setup();king.souls=3;p.graveyard=[card('010')];
   for(let i=0;i<7;i++)if(i!==3)placeMinionInSlot(s,'player',getCardDef('fire_elemental'),'f'+i,i);
   expect(allowed()).toBe(false);kill('king');
   placeMinionInSlot(s,'player',getCardDef('fire_elemental'),'f3',3);
   startTurn(s,'player',events);
   expect(s.players.player.board[3]?.instanceId).toBe('f3');
   expect(s.players.player.graveyard.some(c=>c.instanceId==='king')).toBe(true);
 });
});
