import {describe,expect,it} from 'vitest';
import {buildCardScenario} from '../cardPractice';
import {getCardDef} from '../cardRegistry';
import {placeMinionInSlot} from '../effects';
import {getEffectiveCreatureStats} from '../positioning';
import {dispatchAction} from '../reducer';
const ID='gbr-v2-red-115',P='player' as const,Q='ai' as const;
function blank(){
 const s=buildCardScenario(getCardDef(ID),115);
 for(const p of Object.values(s.players)){p.board.fill(null);p.hand=[];p.field=null;p.deck=[];p.graveyard=[];p.hero.hp=40;p.maxManaPool.RED=p.manaPool.RED=20;}
 s.activePlayer=P;s.turnStep='MAIN_1';
 return s;
}
function put(s:ReturnType<typeof blank>,side:typeof P|typeof Q,slot:number,atk:number,hp:number,max:number){
 const m=placeMinionInSlot(s,side,getCardDef('squire_token'),side+slot,slot);
 m.attack=m.baseAttack=atk;m.health=hp;m.maxHealth=max;
 return m;
}
function cast(s:ReturnType<typeof blank>,id='spell'){
 s.players.player.hand.push({cardId:ID,instanceId:id});
 return dispatchAction(s,{type:'PLAY_CARD',playerId:P,instanceId:id}).state;
}
const atk=(s:ReturnType<typeof blank>,side:typeof P|typeof Q,i:number)=>getEffectiveCreatureStats(s,s.players[side].board[i]!).attack;
describe('Patch 0.10003 Break Their Will',()=>{
 it('costs Red 4 and is an Instant',()=>{
  expect(getCardDef(ID)).toMatchObject({type:'INSTANT',cost:4,manaCost:{colored:{RED:4},generic:0}});
 });
 it('only affects wounded enemies using their current attack and rounds the loss down',()=>{
  const s=blank();
  put(s,Q,0,7,5,10);put(s,Q,1,3,9,10);put(s,Q,2,7,1,10);
  const full=put(s,Q,3,7,10,10);full.statuses.burn=3;
  const friend=put(s,P,0,7,5,10);friend.statuses.burn=3;
  const out=cast(s);
  expect([atk(out,Q,0),atk(out,Q,1),atk(out,Q,2),atk(out,Q,3),atk(out,P,0)]).toEqual([4,3,1,7,7]);
  expect(out.players.ai.board[0]?.attack).toBe(7);
  expect(out.players.ai.board[0]?.health).toBe(5);
  expect(out.players.ai.board[0]?.gbrRedWillBreakAmount).toBe(3);
 });
 it('uses post-Weakened ATK and does not halve the loss again',()=>{
  const s=blank();const m=put(s,Q,0,14,5,10);m.statuses.weakened=1;
  expect(atk(s,Q,0)).toBe(7);
  let out=cast(s);
  expect(atk(out,Q,0)).toBe(4);
  out=cast(out,'spell2');
  expect(atk(out,Q,0)).toBe(2);
  out.turnNumber++;
  expect(atk(out,Q,0)).toBe(7);
  expect(out.players.ai.board[0]?.attack).toBe(14);
 });
 it('never affects a fully healed creature and wound changes do not recalculate a resolved loss',()=>{
  const s=blank();put(s,Q,0,7,5,10);
  const out=cast(s);
  out.players.ai.board[0]!.health=10;
  expect(atk(out,Q,0)).toBe(4);
  out.turnNumber++;
  expect(atk(out,Q,0)).toBe(7);
 });
});
