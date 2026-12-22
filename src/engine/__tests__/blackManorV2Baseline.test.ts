import { describe, it, expect } from 'vitest';
import { createCardPractice } from '../cardPractice';
import { dispatchAction } from '../reducer';
import { getCardDef } from '../cardRegistry';
import { canActivateAbility } from '../validation';
import { placeMinionInSlot } from '../effects';
import type { GameState } from '../types';

const skeleton='dec12-black-002';
const entry=(cardId:string,instanceId:string)=>({cardId,instanceId});
const setup=(id:string)=>{
  const s=createCardPractice(id,29)!;
  const p=s.players.player;
  p.board.fill(null);s.players.ai.board.fill(null);
  p.hand=[entry(id,'spell')];
  p.manaPool.BLACK=40;p.maxManaPool.BLACK=40;
  const play=()=>dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'spell',...(getCardDef(id).type==='CREATURE'?{slotIndex:3}:{})}).state;
  return {s,p,play};
};
const pick=(s:GameState,instanceIds:string[])=>dispatchAction(s,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds}).state;
describe('Black V2 existing-card corrections',()=>{
  it('Bone Armor may select zero or six but rejects seven and twelve',()=>{
    const {p,play}=setup('dec12-black-006');
    p.graveyard=Array.from({length:12},(_,i)=>entry(skeleton,'b'+i));
    const q=play();
    expect(q.pendingBoardKeepChoice?.limit).toBe(6);
    const ids=p.graveyard.map(c=>c.instanceId);
    expect(pick(q,[]).players.player.hero.armor).toBe(q.players.player.hero.armor);
    expect(pick(q,ids.slice(0,6)).players.player.hero.armor).toBe(q.players.player.hero.armor+6);
    expect(()=>pick(q,ids.slice(0,7))).toThrow();
    expect(()=>pick(q,ids)).toThrow();
  });
  it.each([0,11,12,13])('Coins for the Dead taxes at most 12 distinct creatures with deterministic RNG (%i)',count=>{
    const {p,play}=setup('ccr-black-087');
    p.graveyard=[...Array.from({length:count},(_,i)=>entry(skeleton,'b'+i)),entry('ccr-black-087','spell-in-grave')];
    const first=play(),second=play();
    const taxed=(s:GameState)=>s.players.player.graveyard.filter(c=>c.coloredManaDiscount?.BLACK===-1).map(c=>c.instanceId);
    expect(taxed(first)).toHaveLength(Math.min(count,12));
    expect(taxed(second)).toEqual(taxed(first));
    expect(taxed(first)).not.toContain('spell-in-grave');
  });
  it('Skeleton Marionettist charges four printed mana, only once during an owner turn',()=>{
    const {p,play}=setup('ccr-black-058');
    p.graveyard=[entry('ccr-black-058','a'),entry('ccr-black-058','b'),entry('ccr-green-070','small')];
    const q=play();
    const m=q.players.player.board[3]!;
    m.summoningSickness=false;
    const activate=(s:GameState)=>dispatchAction(s,{type:'ACTIVATE_ABILITY',sourceKind:'MINION',playerId:'player',instanceId:m.instanceId,abilityId:'corpsecraft'}).state;
    const a=activate(q);
    expect(a.pendingBoardKeepChoice?.graveCost).toBe(4);
    const done=pick(a,['a']);
    expect(done.players.player.board[3]?.activatedUsedThisTurn).toBe(true);
    expect(canActivateAbility(done,'player','MINION',m.instanceId,'corpsecraft').valid).toBe(false);
    expect(done.players.player.board.filter(c=>c?.cardId===skeleton)).toHaveLength(1);
  });
  it('DOOM costs ten, destroys printed cost <=10, and shares two uses across copies',()=>{
    const id='dec12-black-033';
    const {s,p}=setup(id);
    const d=getCardDef(id);
    const doom=placeMinionInSlot(s,'player',d,'doom',0);doom.summoningSickness=false;
    const second=placeMinionInSlot(s,'player',d,'second',1);second.summoningSickness=false;
    const third=placeMinionInSlot(s,'player',d,'third',2);third.summoningSickness=false;
    const testCard=(cardId:string,slot:number)=>placeMinionInSlot(s,'ai',getCardDef(cardId),'enemy'+slot,slot);
    testCard('glo-grn-013',1);
    testCard('glo-grn-023',2);
    const activate=(state:GameState,instanceId:string)=>dispatchAction(state,{type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'MINION',instanceId,abilityId:'glojo-black-tap'}).state;
    const a=activate(s,doom.instanceId);
    expect(a.players.player.manaPool.BLACK).toBe(30);
    expect(a.players.ai.board[1]).toBeNull();
    expect(a.players.ai.board[2]?.cardId).toBe('glo-grn-023');
    const b=activate(a,second.instanceId);
    expect(b.players.player.manaPool.BLACK).toBe(20);
    expect(()=>activate(b,third.instanceId)).toThrow();
    expect(canActivateAbility(b,'player','MINION',third.instanceId,'glojo-black-tap').valid).toBe(false);
  });

});
