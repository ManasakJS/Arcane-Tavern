import {describe,expect,it} from 'vitest';
import {createCardPractice} from '../cardPractice';
import {getCardDef} from '../cardRegistry';
import {dispatchAction} from '../reducer';
import {applyDamage,applyStatus,placeMinionInSlot,resolveEffects,setCreatureTapped,startTurn} from '../effects';
import {isBoardSlotAvailable,getEffectiveCreatureStats} from '../positioning';
import {canAttackCreature,canBlockAttacker,getValidTargetsForRequirement} from '../validation';
import {salvageCandidates} from '../salvage';
import {projectEventsForSeat,projectStateForSeat} from '../../../server/projection';
import type {GameState,PlayerId} from '../types';

const add=(s:GameState,side:PlayerId,i:number,cardId='glo-yel-001')=>{
 const m=placeMinionInSlot(s,side,getCardDef(cardId),side+'-'+i,i);m.summoningSickness=false;return m;
};
function setup(id='ccr-blue-036'){
 const s=createCardPractice(id,9331)!,p=s.players.player,e=s.players.ai;
 p.board.fill(null);e.board.fill(null);p.graveyard=[];e.graveyard=[];
 const inst=p.hand.find(c=>c.cardId===id)!;
 return {s,p,e,inst,cast:()=>dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:inst.instanceId}),
 open:(amount=3,slot=3)=>dispatchAction(s,{type:'CAST_SALVAGE',playerId:'player',instanceId:inst.instanceId,amount,slot})};
}
function tick(s:GameState,side:PlayerId){
 s.activePlayer=side;s.turnNumber++;startTurn(s,side,[]);s.turnStep='MAIN_1';s.players[side].manaPickedThisTurn=true;
}
const dispatchRecover=(s:GameState,side:PlayerId,id:string,instances:string[])=>dispatchAction(s,{type:'RECOVER_SALVAGE',playerId:side,chestId:id,instanceIds:instances});
describe('Salvage, Deep Dive and Abyssal',()=>{
 it('alternate cast reserves the actual center and hides the source from the opposing seat until claimed',()=>{
  const {s,open,inst}=setup();
  expect(()=>open(3,0)).toThrow();
  const r=open(),chest=r.state.salvageChests![0]!;
  expect(chest.source?.cardId).toBe('ccr-blue-036');
  expect(chest.remaining).toBe(3);expect(chest.id).not.toBe(inst.instanceId);
  expect(isBoardSlotAvailable(r.state.players.player,3)).toBe(false);
  expect(r.state.players.player.graveyard).toHaveLength(0);
  expect(projectStateForSeat(r.state,'ai').salvageChests?.[0]).toMatchObject({ownerId:'ai',remaining:3});
  expect(projectStateForSeat(r.state,'ai').salvageChests?.[0]?.source).toBeUndefined();
  expect(projectEventsForSeat(r.events,'ai',r.state).every(e=>!JSON.stringify(e).includes('ccr-blue-036'))).toBe(true);
  expect(s.salvageChests).toBeUndefined();
 });
 it('GBR B36 normal cast makes no chest and draws the actual bottom deck card',()=>{
  const {p,cast}=setup();
  p.deck=[{cardId:'dawn_squire',instanceId:'top'},{cardId:'dec11-blue-035',instanceId:'bottom'}];
  const out=cast().state;
  expect(out.salvageChests).toBeUndefined();
  expect(out.players.player.hand).toContainEqual({cardId:'dec11-blue-035',instanceId:'bottom'});
  expect(out.players.player.deck).toEqual([{cardId:'dawn_squire',instanceId:'top'}]);
 });
 it('only a deliberate tap counts, solo dives score on owner return and enemy front works',()=>{
  const {s,open}=setup();const own=add(s,'player',2),friend=add(s,'player',4),enemy=add(s,'ai',3);
  const q=open().state,id=q.salvageChests![0]!.id;
  setCreatureTapped(q,'player',q.players.player.board[2]!,true,[]);
  expect(q.salvageChests?.[0]?.remaining).toBe(3);
  expect(salvageCandidates(q,'player',q.salvageChests![0]!).map(m=>m.instanceId)).toEqual([friend.instanceId]);
  expect(()=>dispatchRecover(q,'player',id,[own.instanceId])).toThrow();
  const r=dispatchRecover(q,'player',id,[friend.instanceId]).state;
  expect(r.salvageChests?.[0]?.remaining).toBe(3);
  expect(r.players.player.board[4]?.diveState?.level).toBe('DEEP');
  expect(()=>dispatchRecover(r,'player',id,[friend.instanceId])).toThrow();
  tick(r,'ai');const d=dispatchRecover(r,'ai',id,[enemy.instanceId]).state;
  tick(d,'player');expect(d.salvageChests?.[0]?.remaining).toBe(2);
  expect(d.players.player.board[4]).toMatchObject({tapped:true});
  tick(d,'ai');expect(d.salvageChests?.[0]?.remaining).toBe(1);
  expect(d.players.ai.board[3]?.diveState).toBeUndefined();
 });
 it('bleeding kills before descent and cannot add salvage progress',()=>{
  const {s,open}=setup();const m=add(s,'player',2);m.health=1;m.statuses.bleeding=1;m.statuses.bleedingDamage=[2];
  const q=open().state;
  const r=dispatchRecover(q,'player',q.salvageChests![0]!.id,[m.instanceId]);
  expect(r.state.players.player.board[2]).toBeNull();tick(r.state,'player');
  expect(r.state.salvageChests?.[0]?.remaining).toBe(3);
 });
 it('Iron Diver reduces 4 immediately, consumes and reveals the actual chest only once',()=>{
  const {s,open,inst}=setup();const m=add(s,'player',2,'ccr-blue-114');
  const q=open().state,chest=q.salvageChests![0]!;
  const before={...q.players.player.resources};
  const r=dispatchRecover(q,'player',chest.id,[m.instanceId]);
  expect(r.state.salvageChests).toHaveLength(0);
  expect(isBoardSlotAvailable(r.state.players.player,3)).toBe(true);
  expect(r.state.players.player.graveyard.filter(c=>c.instanceId===inst.instanceId)).toHaveLength(1);
  expect(r.state.players.player.resources.BLUE).toBe(before.BLUE+5);
  expect(r.events.some(e=>e.type==='SPELL_CAST'&&e.cardId===inst.cardId)).toBe(true);
  expect(()=>dispatchRecover(r.state,'player',chest.id,[m.instanceId])).toThrow();
 });
 it('Deep Dive preserves slot, cannot target/attack/block, takes area damage and sheds Burn',()=>{
  const {s,inst}=setup('ccr-blue-023');const e=add(s,'ai',3);
  const q=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:inst.instanceId,slotIndex:2}).state;
  const m=q.players.player.board[2]!;
  expect(m.diveState?.level).toBe('DEEP');
  expect(isBoardSlotAvailable(q.players.player,2)).toBe(false);
  expect(getValidTargetsForRequirement(q,'ai','ENEMY_MINION')).toEqual([]);
  expect(canAttackCreature(q,'player',m.instanceId).valid).toBe(false);
  expect(canBlockAttacker(m,e,q)).toBe(false);
  applyDamage(q,'ai','aoe','ccr-blue-124',{kind:'MINION',instanceId:m.instanceId},2,[]);
  expect(m.health).toBe(3);
  applyStatus(q,'ai',{kind:'MINION',instanceId:m.instanceId},'sleep',1,[]);
  expect(m.statuses.sleep).toBe(0);
 });
 it('Abyssal ignores damage and status effects, surfaces fatigued, and Gulper bonus procs once',()=>{
  const {s}=setup('ccr-blue-026');const eel=add(s,'player',2,'ccr-blue-026');
  const a={type:'SET_DIVE',playerId:'player',instanceId:eel.instanceId} as const;
  let q=dispatchAction(s,{...a,level:'ABYSSAL'}).state;
  const m=q.players.player.board[2]!;
  applyDamage(q,'ai','aoe','ccr-blue-124',{kind:'MINION',instanceId:eel.instanceId},5,[]);
  applyStatus(q,'ai',{kind:'MINION',instanceId:eel.instanceId},'wet',2,[]);
  expect(m).toMatchObject({health:9,statuses:{wet:0}});
  tick(q,'ai');tick(q,'player');q=dispatchAction(q,a).state;
  expect(q.players.player.board[2]).toMatchObject({attack:4,tapped:true,skipUntapOwnerTurns:1});
 });
 it('Octopus pressure lasts only while its selected target is present and the octopus is submerged',()=>{
  const {s}=setup('ccr-blue-074');const m=add(s,'player',2,'ccr-blue-074'),e=add(s,'ai',2,'ccr-green-101');
  const before=getEffectiveCreatureStats(s,e).health;
  const q=dispatchAction(s,{type:'SET_DIVE',playerId:'player',instanceId:m.instanceId,level:'DEEP',targetInstanceId:e.instanceId}).state;
  expect(getEffectiveCreatureStats(q,q.players.ai.board[2]!).health).toBe(before-3);
  tick(q,'ai');tick(q,'player');
  const r=dispatchAction(q,{type:'SET_DIVE',playerId:'player',instanceId:m.instanceId}).state;
  expect(getEffectiveCreatureStats(r,r.players.ai.board[2]!).health).toBe(before);
 });
 it('Cargo return is free only with the real Cargo Ship and grants all seven colors',()=>{
  const {s,p,open}=setup('ccr-blue-126');p.manaPool.BLUE=0;
  expect(()=>open(0,-1)).toThrow();
  add(s,'player',2,'ccr-blue-113');
  const q=open(0,-1).state;
  expect(q.players.player.manaPool.BLUE).toBe(0);expect(q.salvageChests).toBeUndefined();
  for(const c of Object.keys(p.resources) as Array<keyof typeof p.resources>)expect(q.players.player.resources[c]).toBeGreaterThanOrEqual(p.resources[c]+2);
 });
 it('different chest locations and choice costs are validated',()=>{
  const bottle=setup('ccr-blue-094');expect(()=>bottle.open(6,3)).toThrow();expect(bottle.open(6,0).state.salvageChests?.[0]?.slotIndex).toBe(0);
  const chart=setup('ccr-blue-136');expect(()=>chart.open(6,3)).toThrow();expect(chart.open(10,3).state.salvageChests?.[0]?.remaining).toBe(10);
  const crate=setup('ccr-blue-085');expect(crate.open(6,3).state.salvageChests?.[0]?.remaining).toBe(6);
 });
 it('Cavern Orb normal gain waits for the caster’s next owner turn',()=>{
  const {cast}=setup('ccr-blue-089');const q=cast().state;
  expect(q.players.player.manaPool.BLUE).toBe(14);tick(q,'ai');expect(q.players.player.manaPool.BLUE).toBe(14);
  tick(q,'player');expect(q.players.player.manaPool.BLUE).toBe(23);
  // A standard resolver can still safely execute other spells alongside the chest mechanism.
  expect(()=>resolveEffects(q,'player',getCardDef('ccr-blue-085'),'orb-regression',undefined,[])).not.toThrow();
 });
 it('an opponent can claim the final point and only the caster receives the source in their grave',()=>{
  const {s,open,inst}=setup();const opp=add(s,'ai',3);
  const q=open().state;const chest=q.salvageChests![0]!;chest.remaining=1;
  tick(q,'ai');const old={...q.players.ai.resources};
  const attempt=dispatchRecover(q,'ai',chest.id,[opp.instanceId]).state;
  expect(attempt.salvageChests?.[0]?.remaining).toBe(1);
  tick(attempt,'player');tick(attempt,'ai');
  expect(attempt.salvageChests).toHaveLength(0);
  expect(attempt.players.player.graveyard.some(c=>c.instanceId===inst.instanceId)).toBe(true);
  expect(attempt.players.ai.graveyard.some(c=>c.instanceId===inst.instanceId)).toBe(false);
  expect(attempt.players.ai.resources.BLUE).toBe(old.BLUE+4);
 });

});
