import {describe,expect,it} from 'vitest';
import {createCardPractice} from '../cardPractice';
import {getCardDef} from '../cardRegistry';
import {dispatchAction,resolveMandatoryChoiceOnTimeout} from '../reducer';
import {canPlayCard} from '../validation';
import {isBoardSlotAvailable} from '../positioning';
import {placeMinionInSlot,startTurn} from '../effects';
import {resolveCombatDamage} from '../combat';
import type {GameState,PlayerId,SelectedCreatureRef} from '../types';
const ref=(instanceId:string):SelectedCreatureRef=>({kind:'MINION',instanceId});
const place=(s:GameState,side:PlayerId,id:string,slotIndex:number)=>placeMinionInSlot(s,side,getCardDef(id),side+'-'+slotIndex,slotIndex);
const choose=(s:GameState,instanceIds:string[])=>dispatchAction(s,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds}).state;
const setup=(id:string)=>{
 const s=createCardPractice(id,221)!;const p=s.players.player,e=s.players.ai, card=p.hand.find(c=>c.cardId===id)!;
 return {s,p,e,card,cast:(opt:{target?:SelectedCreatureRef;targets?:SelectedCreatureRef[];slotIndex?:number}={})=>
  dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:card.instanceId,...opt})};
};
describe('Yellow formation round thirteen',()=>{
 it('permanent HP: center +7, outside +4',()=>{
  const {s,p,cast}=setup('glo-ctl-yel-06');p.board.fill(null);
  const a=place(s,'player','dawn_squire',3),b=place(s,'player','dawn_squire',0);
  expect(cast({target:ref(a.instanceId)}).state.players.player.board[3]?.maxHealth).toBe(a.maxHealth+7);
  expect(cast({target:ref(b.instanceId)}).state.players.player.board[0]?.maxHealth).toBe(b.maxHealth+4);
 });
 it('moves two physical instances to valid chosen slots without ETB, healing or untapping',()=>{
  const {s,p,cast}=setup('glo-ctl-yel-03');p.board.fill(null);
  const a=place(s,'player','dawn_squire',0),b=place(s,'player','dawn_squire',6);a.tapped=true;a.statuses.wet=2;
  const q=cast().state, selected=choose(q,[a.instanceId,b.instanceId]);
  expect(()=>choose(selected,['midas-slot-6'])).toThrow();
  const first=choose(selected,['midas-slot-5']), second=choose(first,['midas-slot-0']);
  expect(second.players.player.board[5]).toMatchObject({instanceId:a.instanceId,tapped:true,statuses:{wet:2}});
  expect(second.players.player.board[0]?.instanceId).toBe(b.instanceId);
  expect(second.players.player.board[6]).toBeNull();
 });
 it('adjacency gives +3 instead of +2 and does not stack in the middle of three Walls',()=>{
  const {s,p,cast}=setup('glo-ctl-yel-05');p.board.fill(null);
  for(const slot of [0,1,2,6])place(s,'player','ccr-yellow-010',slot);
  const out=cast().state.players.player.board;
  expect([0,1,2,6].map(i=>out[i]?.maxHealth)).toEqual([9,9,9,8]);
 });
 it('Rampart works only on 1–2 declared friendly blockers and expires after combat',()=>{
  const {s,p,e,cast}=setup('glo-ctl-yel-11');p.board.fill(null);e.board.fill(null);
  const a=place(s,'player','ccr-yellow-010',1),b=place(s,'player','ccr-yellow-010',2),idle=place(s,'player','ccr-yellow-010',5);
  const foe=place(s,'ai','dawn_squire',2);foe.attack=1;foe.health=foe.maxHealth=20;
  s.combat={attackingPlayer:'ai',defendingPlayer:'player',priorityPlayer:'player',attackers:[foe.instanceId],
   blockers:{[foe.instanceId]:[a.instanceId,b.instanceId]},blockedSnapshot:{[foe.instanceId]:true},tricksPassedBy:[]};
  expect(()=>cast({targets:[ref(idle.instanceId)]})).toThrow();
  const result=cast({targets:[ref(a.instanceId),ref(b.instanceId)]});
  expect(result.events.filter(e=>e.type==='MINION_BUFFED'&&e.healthDelta===5)).toEqual([
    expect.objectContaining({targetInstanceId:a.instanceId}),expect.objectContaining({targetInstanceId:b.instanceId}),
  ]);
  const q=result.state;
  expect(q.players.player.board[5]?.combatHealthBonus).toBeUndefined();
  if(q.combat)resolveCombatDamage(q,[]);
  expect(q.players.player.board[1]?.combatHealthBonus??0).toBe(0);
  expect(q.players.player.board[2]?.combatHealthBonus??0).toBe(0);
 });
 it('summons four on an empty board; each missing 2/2 grants exactly two Scrap',()=>{
  const {s,p,cast}=setup('glo-yel-030');p.board.fill(null);
  const count=(q:GameState)=>q.players.player.board.filter(m=>m?.cardId==='glo-tok-yel-soldier').length;
  expect(count(cast().state)).toBe(4);
  for(let i=0;i<5;i++)place(s,'player','dawn_squire',i);
  const out=cast();
  expect(count(out.state)).toBe(2);
  expect(out.events).toContainEqual(expect.objectContaining({type:'RESOURCE_GAINED',sourceCardId:'glo-yel-030',amount:4}));
 });
 it('Heavy Shieldbearer is a 1/6 Wall with HP Wear −2',()=>{
  const {cast}=setup('ccr-yellow-010');
  expect(cast({slotIndex:3}).state.players.player.board[3]).toMatchObject({cardId:'ccr-yellow-010',attack:1,maxHealth:6,
    keywords:['WALL'],combatWear:{attackDelta:0,healthDelta:-2}});
 });
 it('Tribute exiles chosen creatures and adds exactly their printed costs as armor',()=>{
  const {p,cast}=setup('ccr-yellow-104');
  p.graveyard=[{cardId:'ccr-yellow-010',instanceId:'l'},{cardId:'ccr-green-101',instanceId:'h'},
    {cardId:'ccr-green-081',instanceId:'spell'},{cardId:'ccr-green-099',instanceId:'other',graveyardOriginalOwnerId:'ai'}];
  const q=cast().state;
  expect(()=>choose(q,['spell'])).toThrow();
  expect(()=>choose(q,['other'])).toThrow();
  const out=choose(q,['l','h']).players.player;
  expect(out.hero.armor).toBe(p.hero.armor+12);
  expect(out.graveyard.some(c=>c.instanceId==='h')).toBe(false);
  expect(choose(q,[]).players.player.hero.armor).toBe(p.hero.armor);
 });
 it('Fortress pays only for chosen newborns, excluding previously summoned units',()=>{
  const {s,p,cast}=setup('ccr-yellow-108');p.board.fill(null);
  const old=place(s,'player','glo-tok-yel-soldier',0);p.resources.YELLOW=4;
  const castResult=cast(),q=castResult.state;
  expect(q.players.player.board.filter(Boolean)).toHaveLength(5);
  const picks=q.pendingBoardKeepChoice!.eligibleInstanceIds!;
  expect(()=>choose(q,[old.instanceId])).toThrow();
  expect(()=>choose(q,picks.slice(0,3))).toThrow();
  const out=choose(q,picks.slice(0,2)).players.player;
  expect(out.resources.YELLOW).toBe(q.players.player.resources.YELLOW-4);
  expect(out.board.filter(m=>m?.attack===3&&m.health===3)).toHaveLength(2);
  expect(resolveMandatoryChoiceOnTimeout(q).state.players.player.resources.YELLOW).toBe(q.players.player.resources.YELLOW);
 });
 it('Rear Guard takes two actual tapped creatures and immediately fields two untapped heavy shields',()=>{
  const {s,p,card,cast}=setup('ccr-yellow-109');p.board.fill(null);
  const a=place(s,'player','dawn_squire',0),b=place(s,'player','dawn_squire',6),c=place(s,'player','dawn_squire',3);
  a.tapped=true;expect(canPlayCard(s,'player',card.instanceId).valid).toBe(false);
  b.tapped=true;
  const q=cast().state;
  expect(()=>choose(q,[a.instanceId,c.instanceId])).toThrow();
  const out=choose(q,[a.instanceId,b.instanceId]).players.player;
  expect(out.hand.map(c=>c.instanceId)).toEqual([a.instanceId,b.instanceId]);
  expect(out.board.filter(c=>c?.cardId==='ccr-yellow-010'&&!c.tapped)).toHaveLength(2);
  expect(out.board.find(x=>x?.instanceId===c.instanceId)).toBeTruthy();
 });
 it('Seal chooses any legal empty enemy slots, keeps our side open, and releases on the caster’s next turn',()=>{
  const {s,e,cast}=setup('ccr-yellow-110');e.board.fill(null);place(s,'ai','dawn_squire',3);
  const q=cast().state;
  expect(()=>choose(q,['citadel-seal-3','citadel-seal-6'])).toThrow();
  const out=choose(q,['citadel-seal-1','citadel-seal-5']);
  expect(isBoardSlotAvailable(out.players.ai,1)).toBe(false);
  expect(isBoardSlotAvailable(out.players.ai,5)).toBe(false);
  expect(isBoardSlotAvailable(out.players.ai,2)).toBe(true);
  expect(isBoardSlotAvailable(out.players.player,1)).toBe(true);
  out.activePlayer='ai';out.turnNumber++;startTurn(out,'ai',[]);
  expect(isBoardSlotAvailable(out.players.ai,1)).toBe(false);
  out.activePlayer='player';out.turnNumber++;startTurn(out,'player',[]);
  expect(isBoardSlotAvailable(out.players.ai,1)).toBe(true);
 });
});
