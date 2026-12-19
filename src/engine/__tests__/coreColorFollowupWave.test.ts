import {describe,expect,it} from 'vitest';
import {createCardPractice} from '../cardPractice';
import {dispatchAction} from '../reducer';
import {getCardDef} from '../cardRegistry';
import {canPlayCard} from '../validation';
import type {TargetRef} from '../types';
import {planSpellShowcase} from '@/vfx/spellShowcase';
import {armoryFxFor} from '@/vfx/armorySpellFx';

const sword='ccr-yellow-028', signal='ccr-green-039', shrimp='ccr-blue-025', well='ccr-black-031';
function fixture(id:string){
 const s=createCardPractice(id,42)!;
 const p=s.players.player;
 const instance=p.hand.find(c=>c.cardId===id)!;
 const friend=p.board.find(c=>c!==null)!;
 const other=s.players.ai.board.find(c=>c!==null)!;
 const cast=(target?:TargetRef)=>dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:instance.instanceId,target});
 return {s,p,friend,other,instance,cast};
}
const minion=(instanceId:string):TargetRef=>({kind:'MINION',instanceId});
describe('Core color follow-up wave',()=>{
 it('yellow Instant buffs only an allied creature by +3 ATK until turn end',()=>{
  const {p,friend,other,cast}=fixture(sword);
  expect(getCardDef(sword).type).toBe('INSTANT');
  expect(()=>cast(minion(other.instanceId))).toThrow();
  const out=cast(minion(friend.instanceId));
  expect(out.state.players.player.board[friend.slotIndex]).toMatchObject({
   attack:friend.attack+3,health:friend.health,tempAttackBonus:3,
  });
  expect(out.state.players.player.manaPool.YELLOW).toBe(p.manaPool.YELLOW-1);
  const end=dispatchAction(out.state,{type:'END_TURN',playerId:'player'}).state;
  expect(end.players.player.board[friend.slotIndex]).toMatchObject({attack:friend.attack,tempAttackBonus:0});
 });
 it('green signal takes exactly the top card without changing maximum mana',()=>{
  const {p,cast}=fixture(signal);
  const top=p.deck[0].instanceId;
  const out=cast();
  expect(out.events.filter(e=>e.type==='CARD_DRAWN')).toEqual([expect.objectContaining({instanceId:top})]);
  expect(out.state.players.player.hand[0]?.instanceId).toBe(top);
  expect(out.state.players.player.maxManaPool.GREEN).toBe(p.maxManaPool.GREEN);
  expect(out.state.players.player.manaPool.GREEN).toBe(p.manaPool.GREEN-1);
 });
 it('blue shrimp enters as 2/9 without hidden battlecry or keyword',()=>{
  const {s,p,instance,cast}=fixture(shrimp);
  expect(canPlayCard(s,'player',instance.instanceId).valid).toBe(true);
  const out=cast();
  expect(out.state.players.player.board.find(c=>c?.instanceId===instance.instanceId)).toMatchObject({
   attack:2,health:9,keywords:[],
  });
  expect(out.state.players.player.manaPool.BLUE).toBe(p.manaPool.BLUE-5);
  expect(out.events.some(e=>e.type==='BATTLECRY_TRIGGERED')).toBe(false);
 });
 it('black mana ritual pays 8 HP through armor and grants maximum, not current, mana',()=>{
  const {p,cast}=fixture(well);p.hero.armor=10;
  const out=cast();
  const own=out.state.players.player;
  expect(own.hero).toMatchObject({hp:p.hero.hp-8,armor:10});
  expect(own.maxManaPool.BLACK).toBe(p.maxManaPool.BLACK+1);
  expect(own.manaPool.BLACK).toBe(p.manaPool.BLACK-3);
 });
 it.each([[sword,'growth'],[signal,'ritual'],[well,'ritual']])('%s routes its own real cast cue',(id,kind)=>{
  const {friend,cast}=fixture(id);const {events}=cast(id===sword?minion(friend.instanceId):undefined);
  const event=events.find(e=>e.type==='SPELL_CAST')!;
  const from={x:160,y:280},to={x:410,y:610};
  const cues=planSpellShowcase(getCardDef(id),event,{hero:()=>from,board:()=>null,target:()=>to,deck:()=>from,draw:()=>to},events);
  expect(cues[0]).toMatchObject({kind,cardId:id});
  if(id===sword)expect(armoryFxFor(cues[0])).toMatchObject({style:'blade'});
  if(id===signal)expect(cues[0]).toMatchObject({from,at:to,signature:'insight',motif:'vine'});
  if(id===well)expect(cues[0]).toMatchObject({signature:'mana',motif:'shadow'});
 });
});
