import { describe,expect,it } from 'vitest';
import { createCardPractice } from '../cardPractice';
import { dispatchAction, getCardDef, canActivateAbility, getEffectiveCreatureStats } from '..';
import { placeMinionInSlot } from '../effects';
import { projectStateForSeat } from '../../../server/projection';
import type { GameState, PlayerId } from '../types';

const yellow='dec12-yellow-035', canopyField='emerald_canopy_field', canopySpell='glo-pdf-grn-canopy-veil';
function testMatch(id:string) {
 const s=createCardPractice(id,112)!;
 for(const p of Object.values(s.players))p.board.fill(null);
 return s;
}
function play(s:GameState,p:PlayerId='player'){
 return dispatchAction(s,{type:'PLAY_CARD',playerId:p,instanceId:s.players[p].hand[0]!.instanceId}).state;
}
function end(s:GameState,p:PlayerId){
 s.turnStep='MAIN_1';
 return dispatchAction(s,{type:'END_TURN',playerId:p}).state;
}
function castField(s:GameState,target:string,p:PlayerId='player'){
 const f=s.players[p].field!;
 return dispatchAction(s,{type:'ACTIVATE_ABILITY',playerId:p,sourceKind:'FIELD',instanceId:f.instanceId,
  abilityId:getCardDef(f.cardId).activatedAbility!.id,target:{kind:'MINION',instanceId:target}}).state;
}
const unit=()=>getCardDef('glo-grn-006');
describe('GLOJO final yellow and green rulings',()=>{
 it('No Retreat grants permanent +4/+4 only to allied creatures present at cast',()=>{
  const s=testMatch(yellow);
  const own=placeMinionInSlot(s,'player',unit(),'own',1);
  own.health-=1;
  const foe=placeMinionInSlot(s,'ai',unit(),'foe',2);
  const def=getCardDef(yellow);
  expect(def).toMatchObject({rarity:'LEGENDARY',type:'SORCERY',cost:8,manaCost:{colored:{YELLOW:8},generic:0}});
  const a=play(s);
  expect(a.players.player.board[1]).toMatchObject({attack:own.attack+4,maxHealth:own.maxHealth+4});
  expect(a.players.ai.board[2]).toMatchObject({attack:foe.attack,maxHealth:foe.maxHealth});
  const late=placeMinionInSlot(a,'player',unit(),'late',4);
  const keep={attack:own.attack+4,maxHealth:own.maxHealth+4,health:own.health+4};
  const b=end(a,'player');
  expect(b.players.player.board[1]).toMatchObject(keep);
  const c=end(b,'ai');
  expect(c.players.player.board[1]).toMatchObject(keep);
  expect(c.players.player.board[4]).toMatchObject({attack:late.attack,maxHealth:late.maxHealth});
  expect(c.players.ai.board[2]).toMatchObject({attack:foe.attack,maxHealth:foe.maxHealth});
 });
 it('shows two Emerald Canopy cards with their printed types, colors, costs and rarities',()=>{
  const a=getCardDef(canopyField),b=getCardDef(canopySpell);
  expect(a.id).not.toBe(b.id); expect(a.name).toBe('เรือนยอดป่ามรกต'); expect(b.name).toBe(a.name);
  expect(a).toMatchObject({type:'FIELD',rarity:'EPIC',cost:5,manaCost:{colored:{GREEN:5},generic:0}});
  expect(b).toMatchObject({type:'SORCERY',rarity:'RARE',cost:4,manaCost:{colored:{GREEN:4},generic:0}});
 });
 it('Sorcery affects only currently bleeding enemies and lasts through the end of their next turn',()=>{
  const s=testMatch(canopySpell);
  const foe=placeMinionInSlot(s,'ai',unit(),'wounded',2);
  foe.statuses.bleeding=1;
  placeMinionInSlot(s,'ai',unit(),'unwounded',3);
  placeMinionInSlot(s,'player',unit(),'ally',3).statuses.bleeding=1;
  const a=play(s);
  const power=(x:GameState,p:PlayerId,slot:number)=>getEffectiveCreatureStats(x,x.players[p].board[slot]!).attack;
  expect(power(a,'ai',2)).toBe(foe.attack-2);
  expect(power(a,'ai',3)).toBe(foe.attack);
  expect(power(a,'player',3)).toBe(foe.attack);
  const b=end(a,'player');
  expect(power(b,'ai',2)).toBe(foe.attack-2);
  const c=end(b,'ai');
  expect(power(c,'ai',2)).toBe(foe.attack);
 });
 it('Field ETB gives four Fertilizer, Bleeding costs one per valid enemy, and two uses reset on the owner turn',()=>{
  const s=testMatch(canopyField);
  s.players.player.resources.GREEN=0;
  const ally=placeMinionInSlot(s,'player',unit(),'ally',1);
  placeMinionInSlot(s,'ai',unit(),'foe-a',1);
  placeMinionInSlot(s,'ai',unit(),'foe-b',2);
  const a=play(s);
  expect(a.players.player.resources.GREEN).toBe(4);
  expect(a.players.player.hero.maxHp).toBe(s.players.player.hero.maxHp);
  expect(()=>castField(a,ally.instanceId)).toThrow();
  const b=castField(a,'foe-a');
  expect(b.players.player.resources.GREEN).toBe(3);
  expect(b.players.ai.board[1]!.statuses.bleeding).toBe(1);
  const c=castField(b,'foe-b');
  expect(c.players.player.resources.GREEN).toBe(2);
  expect(c.players.ai.board[2]!.statuses.bleeding).toBe(1);
  expect(c.players.ai.hero.statuses.bleeding).toBe(0);
  expect(()=>castField(c,'foe-b')).toThrow();
  const f=c.players.player.field!;
  const mirrored=projectStateForSeat(c,'ai');
  expect(canActivateAbility(mirrored,'ai','FIELD',f.instanceId,getCardDef(f.cardId).activatedAbility!.id).valid).toBe(false);
  expect(()=>castField(end(c,'player'),'foe-a')).toThrow();
  const next=end(end(c,'player'),'ai');
  next.turnStep='MAIN_1';
  expect(()=>castField(next,'foe-a')).not.toThrow();
 });
});
