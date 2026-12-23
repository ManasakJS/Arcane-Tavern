import {describe,expect,it} from 'vitest';
import {getCardDef} from '../cardRegistry';
import {createCardPractice} from '../cardPractice';
import {dispatchAction} from '../reducer';
import {applyStatus,placeMinionInSlot} from '../effects';
import {gbrRedId as id,gbrRedCombatAllowed} from '../redGbr';
import {getEffectiveCreatureStats} from '../positioning';
import type {GameState,PlayerId} from '../types';
import type {GameEvent} from '../events';
const fresh=(card:string)=>{const s=createCardPractice(card,42)!;for(const p of Object.values(s.players)){p.board.fill(null);p.hand=[];p.graveyard=[];p.field=null;p.hero.hp=40;p.hero.armor=0;p.maxManaPool.RED=p.manaPool.RED=30;p.maxManaPool.GREEN=p.manaPool.GREEN=30;}return s;};
const field=(s:GameState,side:PlayerId,cardId:string,stored=0)=>s.players[side].field={cardId,instanceId:'field-'+side,ownerId:side,biome:'VOLCANO',tapped:false,activatedUsedThisTurn:false,gbrRedStoredBurn:stored};
const minion=(s:GameState,side:PlayerId,slot:number,hp=30)=>{const m=placeMinionInSlot(s,side,getCardDef('iron_golem'),side+'-'+slot,slot);m.health=m.maxHealth=hp;m.attack=9;m.armor=0;m.summoningSickness=false;m.tapped=false;return m;};
const cast=(s:GameState,cardId:string)=>{s.players.player.hand=[{cardId,instanceId:'spell'}];return dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'spell'});};
describe('GBR actual playtest reports',()=>{
it('Solar Foundry explodes on redirected Burn reaching 10, once only',()=>{
 const s=fresh(id(136));field(s,'player',id(136),9);minion(s,'player',0);minion(s,'ai',0);const e:GameEvent[]=[];
 applyStatus(s,'ai',{kind:'HERO',playerId:'player'},'burn',1,e);
 expect(s.players.player.field).toBeNull();
 expect(s.players.player.graveyard.filter(c=>c.cardId===id(136))).toHaveLength(1);
 expect(e.filter(event=>event.type==='FINAL_TRIGGER_FIRED'&&event.cardId===id(136))).toHaveLength(1);
 expect(s.players.player.hero.hp).toBe(20);expect(s.players.ai.hero.hp).toBe(40);
 expect(s.players.player.board[0]!.health).toBe(10);expect(s.players.ai.board[0]!.health).toBe(10);
 applyStatus(s,'ai',{kind:'HERO',playerId:'player'},'burn',1,e);
 expect(s.players.player.hero.statuses.burn).toBe(1);expect(s.players.player.hero.hp).toBe(20);
});
it('Solar Foundry at 7 may Tap into destruction; grant buff before detonation',()=>{
 const s=fresh(id(136));field(s,'player',id(136),7);
 const m=placeMinionInSlot(s,'player',getCardDef(id(13)),'red-target',0);m.health=m.maxHealth=30;
 const r=dispatchAction(s,{type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'FIELD',instanceId:'field-player',abilityId:id(136)+'-ability'});
 expect(r.state.players.player.field).toBeNull();
 expect(r.state.players.player.board[0]!.health).toBe(14);
 expect(r.state.players.player.hero.hp).toBe(20);
});
it('Final Meltdown forces eligible friendly Field destruction, then deals 10 to both boards',()=>{
 const s=fresh(id(109));field(s,'player',id(85));field(s,'ai',id(85));minion(s,'player',0);minion(s,'ai',0);
 const r=cast(s,id(109)).state;
 expect(r.players.player.field).toBeNull();expect(r.players.ai.field?.cardId).toBe(id(85));
 expect(r.players.player.board[0]!.health).toBe(20);expect(r.players.ai.board[0]!.health).toBe(20);
});
it.each([false,true])('Meltdown with no eligible friendly Field (Legendary=%s) deals 5',legendary=>{
 const s=fresh(id(109));if(legendary)field(s,'player',id(136));minion(s,'player',0);minion(s,'ai',0);
 const r=cast(s,id(109)).state;
 expect(r.players.player.field?.cardId).toBe(legendary?id(136):undefined);
 expect(r.players.player.board[0]!.health).toBe(25);expect(r.players.ai.board[0]!.health).toBe(25);
});
it('Claws from Hydra uses 6 independent rolls and standard ATK/3 Bleeding, including repeated targets',()=>{
 const s=fresh('ccr-green-085');
 s.players.player.graveyard=Array.from({length:6},(_,i)=>({cardId:'dec11-grn-twinhead-hydra',instanceId:'hydra-'+i}));
 const a=minion(s,'ai',0,60),b=minion(s,'ai',1,60);
 const x=cast(s,'ccr-green-085');
 const r=dispatchAction(x.state,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:s.players.player.graveyard.map(c=>c.instanceId)});
 const bleeds=r.events.filter(e=>e.type==='STATUS_APPLIED'&&e.status==='bleeding');
 expect(bleeds).toHaveLength(6);expect(bleeds.every(e=>e.type==='STATUS_APPLIED'&&e.amount===1)).toBe(true);
 const targeted=bleeds.map(e=>e.type==='STATUS_APPLIED'&&e.target.kind==='MINION'?e.target.instanceId:'');
 expect(new Set(targeted).size).toBe(2);expect(targeted.filter(t=>t==='ai-0').length+targeted.filter(t=>t==='ai-1').length).toBe(6);
 expect(r.state.players.player.graveyard.every(c=>!c.instanceId.startsWith('hydra-'))).toBe(true);
 const d=Math.max(1,Math.floor((getCardDef('dec11-grn-twinhead-hydra').attack??0)/3));
 for(const m of r.state.players.ai.board.filter(m=>m!==null))expect(m.statuses.bleedingDamage??[]).toEqual(Array(m.statuses.bleeding).fill(d));
 const evolves=r.events.filter(e=>e.type==='STATUS_EVOLVED'&&e.fromStatus==='bleeding');
 for(const e of evolves)if(e.type==='STATUS_EVOLVED')expect(e.damage).toBe(2+4*d);
 expect(r.state.players.ai.board[0]!.health+r.state.players.ai.board[1]!.health).toBe(a.health+b.health-evolves.length*(2+4*d));
});
it('six Hydras onto the only enemy apply six stacks, evolve once and retain two',()=>{
 const s=fresh('ccr-green-085');
 s.players.player.graveyard=Array.from({length:6},(_,i)=>({cardId:'glo-grn-014',instanceId:'hydra-'+i}));
 minion(s,'ai',0,100);const pending=cast(s,'ccr-green-085').state;
 const result=dispatchAction(pending,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:s.players.player.graveyard.map(c=>c.instanceId)});
 const m=result.state.players.ai.board[0]!;
 const d=Math.max(1,Math.floor((getCardDef('glo-grn-014').attack??0)/3));
 expect(result.events.filter(e=>e.type==='STATUS_APPLIED'&&e.status==='bleeding')).toHaveLength(6);
 expect(result.events.filter(e=>e.type==='STATUS_EVOLVED'&&e.fromStatus==='bleeding')).toHaveLength(1);
 expect(m.statuses.bleeding).toBe(2);expect(m.statuses.bleedingDamage).toEqual([d,d]);
 expect(m.health).toBe(100-2-4*d);
});
it.each(['player','ai'] as const)('actual attacker and opposing blocker commands under Solar Wall from %s',side=>{
 const s=cast(fresh(id(133)),id(133)).state,op=side==='player'?'ai':'player';
 s.activePlayer=side;s.turnStep='DECLARE_ATTACKERS';s.clock.activeClockPlayer=side;
 const a=minion(s,side,0,20);const b=minion(s,op,0,20);
 s.combat={attackingPlayer:side,defendingPlayer:op,attackers:[],blockers:{},blockedSnapshot:{},priorityPlayer:side,tricksPassedBy:[]};
 const attack=dispatchAction(s,{type:'CONFIRM_ATTACKERS',playerId:side,attackerInstanceIds:[a.instanceId]});
 expect(attack.state.players[side].board[0]!.health).toBe(16);
 expect(attack.state.turnStep).toBe('DECLARE_BLOCKERS');
 const blocked=dispatchAction(attack.state,{type:'CONFIRM_BLOCKERS',playerId:op,assignments:{[a.instanceId]:[b.instanceId]}});
 expect(blocked.events).toContainEqual(expect.objectContaining({type:'MINION_BUFFED',targetInstanceId:b.instanceId,attackDelta:-4,healthDelta:-4}));
 expect(blocked.state.players[op].board[0]!.health).toBe(11);
});
it('Wall of Solar Light applies on both sides and stops 1 HP combat declarations through all 3 turns',()=>{
 const s=fresh(id(133));const r=cast(s,id(133)).state;
 for(const side of ['player','ai'] as const){
  const m=minion(r,side,0,10),weak=minion(r,side,1,4);weak.tapped=true;
  expect(gbrRedCombatAllowed(r,m,[])).toBe(true);expect(getEffectiveCreatureStats(r,m).health).toBe(6);expect(m.attack).toBe(5);
  expect(gbrRedCombatAllowed(r,weak,[])).toBe(false);expect(weak.health).toBe(1);expect(weak.tapped).toBe(false);
  r.turnNumber++;
 }
 const last=minion(r,'player',2,10);expect(gbrRedCombatAllowed(r,last,[])).toBe(true);expect(last.health).toBe(6);
 r.turnNumber++;const expired=minion(r,'ai',2,10);expect(gbrRedCombatAllowed(r,expired,[])).toBe(true);expect(expired.health).toBe(10);
});
});
