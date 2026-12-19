import {expect,it} from 'vitest';
import {createCardPractice} from '../cardPractice';
import {canPlayCard,dispatchAction,getCardDef,getValidTargetsForCard} from '..';
import {placeMinionInSlot} from '../effects';
import {resolveMandatoryChoiceOnTimeout} from '../reducer';
import type {GameState} from '../types';

const hit='ccr-green-112', breed='ccr-black-084', leech='ccr-black-062';
const card=(cardId:string,instanceId:string)=>({cardId,instanceId});
const play=(s:GameState,id?:string)=>dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'spell',target:id?{kind:'MINION',instanceId:id}:undefined}).state;
const pick=(s:GameState,...instanceIds:string[])=>dispatchAction(s,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds}).state;
function setup(id:string){
 const s=createCardPractice(id,113)!;
 for(const p of Object.values(s.players)){p.board.fill(null);p.deck=[];p.graveyard=[];p.hand=[];p.field=null;}
 const p=s.players.player;p.hand=[card(id,'spell')];p.manaPool.GREEN=20;p.manaPool.BLACK=20;
 return {s,p};
}
const animal='dec13-ember-005';
it('Ape Blow requires a valid animal hand payment and excludes Legendary targets',()=>{
 const {s,p}=setup(hit);
 placeMinionInSlot(s,'ai',getCardDef('dawn_squire'),'victim',3,{},[]);
 placeMinionInSlot(s,'ai',getCardDef('dec11-blue-038'),'legend',4,{},[]);
 p.hand.push(card('dec12-black-086','not-animal'));
 expect(canPlayCard(s,'player','spell').valid).toBe(false);
 expect(getCardDef(animal).cost).toBeGreaterThanOrEqual(8);
 p.hand.push(card(animal,'animal'));
 expect(getValidTargetsForCard(s,'player','spell')).toEqual([{kind:'MINION',instanceId:'victim'}]);
 const cast=play(s,'victim');
 expect(cast.players.ai.board[3]).not.toBeNull();
 expect(()=>pick(cast,'not-animal')).toThrow();
 expect(()=>pick(cast)).toThrow();
 const resolved=dispatchAction(cast,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:['animal']});
 expect(resolved.state.players.player.graveyard.some(c=>c.instanceId==='animal')).toBe(true);
 expect(resolved.state.players.ai.board[3]).toBeNull();
 expect(resolved.events.some(e=>e.type==='DAMAGE_DEALT'&&e.sourceCardId===hit)).toBe(true);
});
function vampires(){
 const {s,p}=setup(breed);
 p.hand.push(card('vampire_initiate','v1'),card('dec12-black-007','v2'),card('dec12-black-042','hunter'));
 p.deck.push(card('dawn_squire','keep-deck'));
 return {s,p};
}
it('Hatchery returns exactly two eligible Vampires to deck, then adds three leeches by default',()=>{
 const {s,p}=vampires();
 p.hand=p.hand.filter(c=>c.instanceId!=='v2');
 expect(canPlayCard(s,'player','spell').valid).toBe(false);
 p.hand.push(card('dec12-black-007','v2'));
 const cast=play(s);
 expect(()=>pick(cast,'v1','v1')).toThrow();
 expect(()=>pick(cast,'v1','hunter')).toThrow();
 const mode=pick(cast,'v1','v2');
 const done=resolveMandatoryChoiceOnTimeout(mode).state.players.player;
 expect(done.deck.map(c=>c.instanceId).sort()).toEqual(['keep-deck','v1','v2']);
 expect(done.hand.filter(c=>c.cardId===leech)).toHaveLength(3);
 expect(done.hero.hp).toBe(p.hero.hp);
});
it('Hatchery pays exactly 6 HP to summon only as many as fit, instead of adding to hand',()=>{
 const {s,p}=vampires();
 for(let i=0;i<5;i++)placeMinionInSlot(s,'player',getCardDef('dawn_squire'),'ally'+i,i,{},[]);
 p.hero.hp=15;p.hero.armor=10;
 const mode=pick(play(s),'v1','v2');
 const done=pick(mode,'leech-summon').players.player;
 expect(done.board.filter(c=>c?.cardId===leech)).toHaveLength(2);
 expect(done.hand.filter(c=>c.cardId===leech)).toHaveLength(0);
 expect([done.hero.hp,done.hero.armor]).toEqual([9,10]);
});
it('Hatchery offers no HP mode with a full board or lethal cost',()=>{
 for(const full of [true,false]){
  const {s,p}=vampires();
  if(full)for(let i=0;i<7;i++)placeMinionInSlot(s,'player',getCardDef('dawn_squire'),'ally'+i,i,{},[]);
  else p.hero.hp=6;
  const done=pick(play(s),'v1','v2');
  expect(done.pendingBoardKeepChoice).toBeFalsy();
  expect(done.players.player.hand.filter(c=>c.cardId===leech)).toHaveLength(3);
 }
});

it('The online picker reveals hand choices only to their owner and publishes both legal delivery options',async()=>{
 const {computeProjectedPlayOptions}=await import('../../../server/playOptions');
 const {projectStateForSeat}=await import('../../../server/projection');
 const cast=play(vampires().s);
 const own=computeProjectedPlayOptions(cast,'player').boardKeepChoice;
 expect(own?.cardCandidates.map(c=>c.instanceId)).toEqual(['v1','v2']);
 expect(projectStateForSeat(cast,'ai').pendingBoardKeepChoice?.privateCards).toBeUndefined();
 expect(computeProjectedPlayOptions(cast,'ai').boardKeepChoice).toBeUndefined();
 const mode=computeProjectedPlayOptions(pick(cast,'v1','v2'),'player').boardKeepChoice;
 expect(mode?.modeOptions.map(c=>c.id)).toEqual(['leech-in-hand','leech-summon']);
});
