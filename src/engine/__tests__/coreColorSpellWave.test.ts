import {describe,expect,it} from 'vitest';
import {createCardPractice} from '../cardPractice';
import {getCardDef} from '../cardRegistry';
import {dispatchAction} from '../reducer';
import {getEffectiveCreatureStats} from '../positioning';
import {planSpellShowcase} from '@/vfx/spellShowcase';
import {armoryFxFor} from '@/vfx/armorySpellFx';
import type {GameState, TargetRef} from '../types';

const yellow='ccr-yellow-029',green='ccr-green-030',blue='ccr-blue-043',black='ccr-black-029';
const setup=(id:string)=>{
 const state=createCardPractice(id,42)!;
 const inst=state.players.player.hand.find(c=>c.cardId===id)!;
 const friendly=state.players.player.board.find(m=>m!==null)!;
 const enemy=state.players.ai.board.find(m=>m!==null)!;
 return {state,inst,friendly,enemy,cast:(target?:TargetRef)=>dispatchAction(state,{type:'PLAY_CARD',playerId:'player',instanceId:inst.instanceId,target})};
};
const minion=(instanceId:string):TargetRef=>({kind:'MINION',instanceId});
function opposingHealth(s:GameState,id:string){return s.players.ai.board.find(m=>m?.instanceId===id)?.health}
describe('Core color spell wave',()=>{
 it('yellow shield adds +4 permanent health only to its friendly target',()=>{
  const {state,friendly,enemy,cast}=setup(yellow);
  expect(()=>cast(minion(enemy.instanceId))).toThrow();
  const out=cast(minion(friendly.instanceId));
  const added=out.state.players.player.board[friendly.slotIndex]!;
  expect(added.health).toBe(friendly.health+4);
  expect(added.maxHealth).toBe(friendly.maxHealth+4);
  expect(added.tempHealthBonus).toBe(0);
  expect(out.state.players.player.manaPool.YELLOW).toBe(state.players.player.manaPool.YELLOW-1);
 });
 it('green strength adds +2 ATK temporarily and not HP',()=>{
  const {state,friendly,cast}=setup(green);
  const out=cast(minion(friendly.instanceId));
  const added=out.state.players.player.board[friendly.slotIndex]!;
  expect(added.attack).toBe(friendly.attack+2);
  expect(added.health).toBe(friendly.health);
  expect(added.tempAttackBonus).toBe(2);
  expect(getEffectiveCreatureStats(out.state,added).attack).toBe(getEffectiveCreatureStats(state,friendly).attack+2);
  const next=dispatchAction(out.state,{type:'END_TURN',playerId:'player'}).state;
  expect(next.players.player.board[friendly.slotIndex]?.tempAttackBonus).toBe(0);
  expect(next.players.player.board[friendly.slotIndex]?.attack).toBe(friendly.attack);
 });
 it('blue exploration actually takes the bottom two cards in order and leaves the top card',()=>{
  const {state,cast}=setup(blue);
  const p=state.players.player,name=p.deck[0].cardId;
  p.deck=[{instanceId:'top',cardId:name},{instanceId:'second-bottom',cardId:name},{instanceId:'bottom',cardId:name}];
  const {state:next,events}=cast();
  expect(next.players.player.deck.map(c=>c.instanceId)).toEqual(['top']);
  expect(next.players.player.hand.map(c=>c.instanceId)).toEqual(['bottom','second-bottom']);
  expect(events.flatMap(e=>e.type==='CARD_DRAWN'?[e.instanceId]:[])).toEqual(['bottom','second-bottom']);
  expect(next.players.player.manaPool.BLUE).toBe(p.manaPool.BLUE-4);
 });
 it('blue bottom drawing preserves existing fatigue for a short deck',()=>{
  const {state,cast}=setup(blue);
  const p=state.players.player;p.deck=[];
  const out=cast();
  expect(out.state.players.player.hero.hp).toBe(p.hero.hp-(2*p.fatigueCounter+3));
  expect(out.events.filter(e=>e.type==='FATIGUE_DAMAGE')).toHaveLength(2);
 });
 it('black spell pays exactly 3 HP through own armor and only damages selected enemy',()=>{
  const {state,friendly,enemy,cast}=setup(black);
  const p=state.players.player;p.hero.armor=4;
  enemy.armor=0;enemy.health=enemy.maxHealth=6;
  expect(()=>cast(minion(friendly.instanceId))).toThrow();
  const out=cast(minion(enemy.instanceId));
  expect(out.state.players.player.hero.hp).toBe(p.hero.hp-3);
  expect(out.state.players.player.hero.armor).toBe(4);
  expect(opposingHealth(out.state,enemy.instanceId)).toBe(3);
  expect(out.state.players.player.manaPool.BLACK).toBe(p.manaPool.BLACK-3);
 });
 it.each([[yellow,'FRIENDLY','growth'],[green,'FRIENDLY','growth'],[blue,'NONE','ritual'],[black,'ENEMY','bolt']])(
  '%s has a result-matched visual cue', (id,side,kind)=>{
   const {friendly,enemy,cast}=setup(id);
   const out=cast(side==='NONE'?undefined:minion(side==='FRIENDLY'?friendly.instanceId:enemy.instanceId));
   const event=out.events.find(e=>e.type==='SPELL_CAST')!;
   const anchor={x:70,y:80}, target={x:170,y:130};
   const anchors={hero:()=>anchor, target:()=>target,board:()=>null,deck:()=>anchor,draw:()=>target};
   const cues=planSpellShowcase(getCardDef(id),event,anchors,out.events);
   expect(cues.some(c=>c.kind===kind)).toBe(true);
   if(id===yellow)expect(armoryFxFor(cues[0])).toBeDefined();
   if(id===blue)expect(cues[0].from).toEqual(anchor);
  });
});
