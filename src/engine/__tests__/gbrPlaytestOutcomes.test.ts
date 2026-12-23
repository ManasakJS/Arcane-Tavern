import {describe,it,expect} from 'vitest';
import {createCardPractice} from '../cardPractice';
import {getCardDef} from '../cardRegistry';
import {dispatchAction} from '../reducer';
import {placeMinionInSlot,resolveDeaths,startTurn,applyDamage,applyStatus} from '../effects';
import {hasKeyword} from '../validation';
import {salvageCandidates} from '../salvage';
import {isFrozen,type GameState,type PlayerId} from '../types';
import {getBoardMinions} from '../positioning';

function cast(s:GameState,id:string,xValue?:number){
 const inst=s.players.player.hand.find(c=>c.cardId===id)!;
 return dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:inst.instanceId,xValue});
}
function start(s:GameState,side:PlayerId){s.turnNumber++;s.activePlayer=side;startTurn(s,side,[]);s.turnStep='MAIN_1';s.players[side].manaPickedThisTurn=true;}
describe('GBR playtest effect outcomes',()=>{
 it('repeated random Frost Volley chooses the same surviving enemy 6 times; no loss of remaining rolls',()=>{
  const id='gbr-v2-blue-100',s=createCardPractice(id,435)!;
  s.players.ai.board.fill(null);
  const foe=placeMinionInSlot(s,'ai',getCardDef('ccr-blue-025'),'foe',3);
  foe.health=foe.maxHealth=20;
  const {state,events}=cast(s,id);
  expect(state.players.ai.board[3]?.statuses.freeze).toBe(1);
  expect(state.players.ai.board[3]?.health).toBe(15);
  expect(events.filter(e=>e.type==='DAMAGE_DEALT'&&e.target.kind==='MINION'&&e.target.instanceId==='foe')).toHaveLength(5);
 });
 it('Water Volley gives all six applications to the only surviving enemy; both sides never mix',()=>{
  const id='gbr-v2-blue-101',s=createCardPractice(id,435)!;
  s.players.ai.board.fill(null);
  placeMinionInSlot(s,'ai',getCardDef('ccr-blue-025'),'foe',3);
  const {state}=cast(s,id);
  expect(state.players.ai.board[3]?.statuses.wet).toBe(6);
  expect(getBoardMinions(state.players.player).every(m=>m.statuses.wet===0)).toBe(true);
 });
 it('Arcane Orb uses floor(X/2) on both boards and no heroes',()=>{
  const id='dec11-blue-037',s=createCardPractice(id,435)!;
  for(const p of Object.values(s.players))for(const m of getBoardMinions(p)){m.health=m.maxHealth=20;m.armor=0;}
  const {state}=cast(s,id,7);
  for(const p of Object.values(state.players))for(const m of getBoardMinions(p))expect(m.health).toBe(17);
  expect(state.players.player.hero.hp).toBe(s.players.player.hero.hp);
  expect(state.players.ai.hero.hp).toBe(s.players.ai.hero.hp);
 });
 it('real Merida ETB freezes existing and newly summoned creatures on both sides, except Xingling, and expires',()=>{
  const id='dec11-blue-042',s=createCardPractice(id,435)!;
  s.players.ai.board[2]=placeMinionInSlot(s,'ai',getCardDef('gbr-v2-blue-151'),'immune',2);
  const {state:q}=cast(s,id);
  expect(getBoardMinions(q.players.player).every(m=>isFrozen(m.statuses))).toBe(true);
  expect(isFrozen(q.players.ai.board[2]!.statuses)).toBe(false);
  const m=placeMinionInSlot(q,'ai',getCardDef('dawn_squire'),'new',4);
  expect(isFrozen(m.statuses)).toBe(true);
  for(const side of ['ai','player','ai','player'] as const)start(q,side);
  expect(isFrozen(q.players.ai.board[4]!.statuses)).toBe(true);
  start(q,'ai');expect(isFrozen(q.players.ai.board[4]!.statuses)).toBe(false);
 });
 it('Spore deaths give hand Infection only to owner, one count per creature even when simultaneously dead',()=>{
  const id='ccr-green-117',s=createCardPractice(id,435)!;
  const a={cardId:'ccr-green-081',instanceId:'a',infection:1};
  const b={cardId:'ccr-green-114',instanceId:'b',infection:4};
  const enemyCard={cardId:'ccr-green-081',instanceId:'enemy',infection:0};
  s.players.player.hand.push(a,b);s.players.ai.hand.push(enemyCard);
  const q=cast(s,id).state;
  const own=getBoardMinions(q.players.player),enemy=getBoardMinions(q.players.ai);
  for(const m of own)m.health=0;enemy[0]!.health=0;
  resolveDeaths(q,[]);
  expect(q.players.player.hand.find(c=>c.instanceId==='a')?.infection).toBe(1+own.length);
  expect(q.players.player.hand.find(c=>c.instanceId==='b')?.infection).toBe(4+own.length);
  expect(q.players.ai.hand.find(c=>c.instanceId==='enemy')?.infection).toBe(1);
 });
 it('center Salvage scenario actually exposes eligible nearby diver; successful salvage wins exactly once, no ordinary draw',()=>{
  const id='ccr-blue-036',s=createCardPractice(id,435)!;
  const inst=s.players.player.hand.find(c=>c.cardId===id)!;
  const q=dispatchAction(s,{type:'CAST_SALVAGE',playerId:'player',instanceId:inst.instanceId,amount:3,slot:3}).state;
  const chest=q.salvageChests![0]!,candidates=salvageCandidates(q,'player',chest);
  expect(candidates.length).toBeGreaterThan(0);
  const before=q.players.player.resources.BLUE;
  const {state,events}=dispatchAction(q,{type:'RECOVER_SALVAGE',playerId:'player',chestId:chest.id,instanceIds:[candidates[0]!.instanceId]});
  expect(state.salvageChests).toHaveLength(0);
  expect(state.players.player.resources.BLUE).toBeGreaterThanOrEqual(before+4);
  expect(events.filter(e=>e.type==='SPELL_CAST'&&e.cardId===id)).toHaveLength(1);
  expect(state.players.player.graveyard.filter(c=>c.instanceId===inst.instanceId)).toHaveLength(1);
  expect(state.players.player.hand).toHaveLength(q.players.player.hand.length);
 });
});
