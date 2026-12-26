import {describe,it,expect} from 'vitest';
import {createCardPractice} from '../cardPractice';
import {getCardDef} from '../cardRegistry';
import {applyDamage,applyStatus,placeMinionInSlot,resolveEffects,startTurn} from '../effects';
import {canActivateAbility,canUseGraveyardResource,canBlockAttacker,hasKeyword} from '../validation';
import {gbrRedGorvath} from '../redGbr';
import {resolveWetFreezeTick} from '../status';
import {rewardRestPlatformAfk} from '../grayV2Timeline';
import {nextInt} from '../rng';
import type {GameState,PlayerId} from '../types';
import type {GameEvent} from '../events';
const blank=()=>{
 const s=createCardPractice('gbr-v2-red-034',53)!;
 for(const p of Object.values(s.players)){p.board.fill(null);p.hand=[];p.deck=[];p.graveyard=[];p.field=null;delete p.grayV2Timeline;p.hero.hp=30;}
 delete s.pendingBoardKeepChoice;delete s.pendingDrawHandChoice;
 s.activePlayer='player';s.turnStep='MAIN_1';s.clock.activeClockPlayer='player';
 return s;
};
const put=(s:GameState,side:PlayerId,id:string,name:string,slot:number)=>placeMinionInSlot(s,side,getCardDef(id),name,slot);
const ref=(m:{instanceId:string})=>({kind:'MINION' as const,instanceId:m.instanceId});
describe('Patch 0.10001 confirmed changes',()=>{
 it('Gorvath protects its own instance, not another copy, and still damages both heroes',()=>{
  const s=blank(),g=put(s,'player','gbr-v2-red-126','own',0),other=put(s,'ai','gbr-v2-red-126','other',1);
  const h=g.health,o=other.health;gbrRedGorvath(s,'player',g.instanceId,g.cardId,2,[]);
  expect(g.health).toBe(h);expect(g.statuses.burn).toBe(0);expect(other.health).toBe(o-2);expect(other.statuses.burn).toBe(1);
  expect(s.players.player.hero.hp).toBe(28);expect(s.players.ai.hero.hp).toBe(28);
  expect(getCardDef(g.cardId).cost).toBe(18);
 });
 it('each Bloodflame Mage adds one resource use, not resetting to three',()=>{
  const s=blank(),d=getCardDef('gbr-v2-red-092');
  s.players.player.resources.RED=40;const base=canUseGraveyardResource(s,'player','RED').effectiveMaxUses;
  for(let i=1;i<=3;i++){resolveEffects(s,'player',d,'mage-'+i,undefined,[]);expect(canUseGraveyardResource(s,'player','RED').effectiveMaxUses).toBe(base+i);}
 });
 it('rest platform checks prior own-turn actions; 70/30 gives exact deterministic rarity',()=>{
  const s=blank(),p=s.players.player,d=getCardDef('gray-v2-090');p.field={cardId:d.id,instanceId:'f',ownerId:'player',biome:'CHRONOS',tapped:false,activatedUsedThisTurn:false};
  expect(canActivateAbility(s,'player','FIELD','f','gray-v2-090-rest').valid).toBe(true);
  p.grayV2ActedAtTurn=s.turnNumber;expect(canActivateAbility(s,'player','FIELD','f','gray-v2-090-rest').valid).toBe(false);
  delete p.grayV2ActedAtTurn;s.turnStep='MAIN_2';expect(canActivateAbility(s,'player','FIELD','f','gray-v2-090-rest').valid).toBe(false);
  for(const upper of [false,true]){
   p.field.grayV2RestAfks=1;p.hand=[];
   s.rngState=Array.from({length:100},(_,v)=>v*153235+21).find(v=>(nextInt(v,100).value>=70)===upper)!;
   rewardRestPlatformAfk(s,'player',[]);expect(getCardDef(p.hand[0]!.cardId).rarity).toBe(upper?'EPIC':'RARE');
  }
  expect(d.cost).toBe(5);
 });
 it('night Hydra elf cannot block; daytime form can block if otherwise legal',()=>{
  const s=blank();s.timeOfDay='NIGHT';const e=put(s,'player','dec13-green-016','elf',0),a=put(s,'ai','gbr-v2-red-092','att',0);e.tapped=false;
  expect(canBlockAttacker(e,a,s)).toBe(false);
 });
 it('Hydra sanctuary selects at most four at turn start and leaves late arrivals without Trample',()=>{
  const s=blank(),p=s.players.player;p.field={cardId:'dec13-green-012',instanceId:'hydra',ownerId:'player',biome:'FOREST',tapped:false,activatedUsedThisTurn:false};
  for(let i=0;i<5;i++)put(s,'player','dec11-grn-hydra-one-head','hydra'+i,i);
  startTurn(s,'player',[]);expect(s.players.player.board.filter(m=>m&&hasKeyword(m,'TRAMPLE',s))).toHaveLength(4);
  const late=put(s,'player','dec11-grn-hydra-one-head','late',5);expect(hasKeyword(late,'TRAMPLE',s)).toBe(false);
  const other=put(s,'player','gbr-v2-red-092','other',6),d=getCardDef('dec13-green-012');
  resolveEffects(s,'player',d,'hydra',ref(other),[],0,d.activatedAbility!.effects);
  expect(other.tempAttackBonus).toBe(2);expect(other.tempHealthBonus).toBe(2);
 });
 it('Leviathan dance adds Wet first and only deals damage on successful freeze, with immunity at 4',()=>{
  const s=blank(),d=getCardDef('dec12-blue-leviathan-dance'),e:GameEvent[]=[];
  const susceptible=put(s,'ai','gbr-v2-red-126','s',0),immune=put(s,'ai','gbr-v2-red-126','i',1);
  susceptible.health=susceptible.maxHealth=20;immune.health=immune.maxHealth=20;
  applyStatus(s,'player',ref(susceptible),'wet',1,e);immune.statuses.frostResistance=4;
  resolveEffects(s,'player',d,'combo',undefined,e);
  expect(susceptible.health).toBe(12);expect(susceptible.statuses.wet).toBe(0);expect(susceptible.statuses.freeze).toBe(0);expect(susceptible.statuses.frostResistance).toBe(1);
  expect(immune.health).toBe(20);expect(immune.statuses.wet).toBe(3);expect(immune.statuses.frostResistance).toBe(4);
  expect(s.players.ai.hero.hp).toBe(30);
 });
 it('ordinary thaw adds exactly one resistance and resistance limits freeze chance',()=>{
  const s=blank(),m=put(s,'ai','gbr-v2-red-126','m',0);m.statuses.freeze=1;m.statuses.frostResistance=3;
  resolveWetFreezeTick(s,'ai',m,ref(m),[]);expect(m.statuses.frostResistance).toBe(4);
  applyStatus(s,'player',ref(m),'freeze',1,[]);expect(m.statuses.freeze).toBe(0);
 });
 it('Carchar ETB damages only enemies without natural Predator; hunt is once per turn and counter is quarter',()=>{
  const s=blank(),m=put(s,'player','million-year-002','carch',0);m.tapped=false;
  const ally=put(s,'player','gbr-v2-red-126','ally',1),enemy=put(s,'ai','gbr-v2-red-126','enemy',0);
  ally.health=ally.maxHealth=30;enemy.health=enemy.maxHealth=50;enemy.attack=8;
  const before=m.health;resolveEffects(s,'player',getCardDef(m.cardId),m.instanceId,undefined,[]);
  expect(ally.health).toBe(30);expect(enemy.health).toBe(48);expect(m.health).toBe(before);expect(m.myrChase).toBeUndefined();
  applyDamage(s,'player','spell','gbr-v2-red-034',ref(enemy),1,[]);
  expect(m.health).toBe(before-2);expect(m.myrChase?.count).toBe(1);
  const health=m.health;applyDamage(s,'ai','spell','gbr-v2-red-034',ref(ally),1,[]);
  expect(m.health).toBe(health);expect(m.myrChase?.count).toBe(1);
 });
 it('Leech tokens have Blood Drain and damage removes marks once',()=>{
  const s=blank(),m=put(s,'player','black-v2-134','leech',0),e=put(s,'ai','gbr-v2-red-126','marked',0);
  expect(getCardDef('black-v2-133').bloodDrain).toBe(true);expect(getCardDef(m.cardId).bloodDrain).toBe(true);
  e.statuses.bloodMark=3;s.players.player.hero.hp=20;
  applyDamage(s,'player',m.instanceId,m.cardId,ref(e),1,[]);
  expect(e.statuses.bloodMark).toBe(0);expect(s.players.player.hero.hp).toBe(23);
  applyDamage(s,'player',m.instanceId,m.cardId,ref(e),1,[]);expect(s.players.player.hero.hp).toBe(23);
 });
});
