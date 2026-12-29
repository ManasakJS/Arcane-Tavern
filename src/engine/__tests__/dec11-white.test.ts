import {describe, expect, it} from 'vitest';
import {createMatch, dispatchAction, getCardDef, getCollectibleCards, getAllDecks} from '..';
import {applyDamage, applyStatus, placeMinionInSlot, resolveEffects, healTarget, resolveDeaths, resolveWhiteEndTurn, settleCoreWhitePacts, startTurn} from '../effects';
import {getEffectiveCreatureStats} from '../positioning';
import {resolveCombatDamage} from '../combat';
import {awardForestReclaimLethal} from '../status';
import type {GameEvent} from '../events';

const id=(n:number)=>'dec11-white-'+String(n).padStart(3,'0');
function setup() {
 const s=createMatch({playerDeckId:'white_deck',aiDeckId:'red_deck',aiDifficulty:'normal',seed:23}).state;
 s.phase='PLAYING';s.activePlayer='player';s.turnStep='MAIN_1';s.turnNumber=4;s.timeOfDay='DAY';
 s.players.player.board.fill(null);s.players.ai.board.fill(null);
 return s;
}
describe('GLOJO white draft',()=>{
 it('assigns mono-white mana, rarity and collectible status in the white set',()=>{
  expect(getCardDef(id(2))).toMatchObject({cost:1,rarity:'COMMON',attack:1,health:2,manaCost:{colored:{WHITE:1},generic:0}});
  expect(getCollectibleCards().some(c=>c.id===id(2))).toBe(false);expect(getCardDef(id(2)).retired).toBe(true);
 });
 it('only grants the dawn bonus in daylight',()=>{
  const s=setup();const m=placeMinionInSlot(s,'player',getCardDef(id(2)),'dawn',3);
  expect(getEffectiveCreatureStats(s,m).attack).toBe(2);
  s.timeOfDay='NIGHT';
  expect(getEffectiveCreatureStats(s,m).attack).toBe(1);
 });
 it('adds two maximum HP permanently with Shield of Light',()=>{
  const s=setup(); const m=placeMinionInSlot(s,'player',getCardDef(id(2)),'dawn',3); m.health=1;
  resolveEffects(s,'player',getCardDef(id(3)),'shield',{kind:'MINION',instanceId:m.instanceId},[]);
  expect(m.maxHealth).toBe(4);expect(m.health).toBe(3);
 });
 it('draws no white card if the deck has only multicolor/ineligible cards',()=>{
  const s=setup(); s.players.player.deck=[{cardId:id(7),instanceId:'cost4'}];s.players.player.hand=[];
  resolveEffects(s,'player',getCardDef(id(61)),'draw',undefined,[]);
  expect(s.players.player.hand).toHaveLength(0);
  s.players.player.deck.push({cardId:id(2),instanceId:'cost1'});
  resolveEffects(s,'player',getCardDef(id(61)),'draw',undefined,[]);
  expect(s.players.player.hand.map(c=>c.instanceId)).toEqual(['cost1']);
 });
});

describe('interactions on the white draft branch',()=>{
 it('cleanses only the selected ally including hero bleeding payload',()=>{
  const s=setup();
  const own={kind:'HERO',playerId:'player'} as const, opponent={kind:'HERO',playerId:'ai'} as const;
  for(const target of [own,opponent]) applyStatus(s,'ai',target,'bleeding',2,[],12);
  resolveEffects(s,'player',getCardDef(id(4)),'cure',own,[]);
  expect(s.players.player.hero.statuses.bleeding).toBe(0);
  expect(s.players.player.hero.statuses.bleedingDamage).toEqual([]);
  expect(s.players.ai.hero.statuses.bleeding).toBe(2);
 });
 it('puts exactly two noncollectible healing jars on the bottom of the deck',()=>{
  const s=setup(); s.players.player.deck=[{cardId:id(2),instanceId:'top'}];
  resolveEffects(s,'player',getCardDef(id(8)),'reserve',undefined,[]);
  expect(s.players.player.deck.map(c=>c.cardId)).toEqual([id(2),id(9),id(9)]);
  expect(s.players.player.deck[1]?.instanceId).not.toBe(s.players.player.deck[2]?.instanceId);
  expect(getCardDef(id(9)).collectible).toBe(false);
 });
 it('only activates the cathedral archer crest after taking nonlethal HP damage',()=>{
  const s=setup();const m=placeMinionInSlot(s,'player',getCardDef(id(33)),'archer',2);
  const t={kind:'MINION',instanceId:m.instanceId} as const;
  m.armor=1;
  applyDamage(s,'ai',undefined,undefined,t,1,[]);
  expect(getEffectiveCreatureStats(s,m).keywords).toContain('REACH');
  applyDamage(s,'ai',undefined,undefined,t,1,[]);
  expect(getEffectiveCreatureStats(s,m).keywords).toContain('FLYING');
  expect(getEffectiveCreatureStats(s,m).keywords).not.toContain('REACH');
 });
 it('temporarily gives the adjacent ally its day crest at night, not the next slot',()=>{
  const s=setup();s.timeOfDay='NIGHT';
  const place=(n:number,i:number)=>placeMinionInSlot(s,'player',getCardDef(id(n)),'pos'+i,i);
  place(12,1);const near=place(2,2), far=place(2,3);
  expect(getEffectiveCreatureStats(s,near).attack).toBe(2);
  expect(getEffectiveCreatureStats(s,far).attack).toBe(1);
 });
 it('peaceful owner gains a ward through the following opposing turn',()=>{
  const s=setup();const m=placeMinionInSlot(s,'player',getCardDef(id(2)),'warded',2);
  const target={kind:'MINION',instanceId:m.instanceId} as const;
  resolveEffects(s,'player',getCardDef(id(34)),'ward',undefined,[]);
  settleCoreWhitePacts(s,'player',[]);
  s.turnNumber++;s.activePlayer='ai';
  expect(getEffectiveCreatureStats(s,m).attack).toBe(2);
  expect(applyDamage(s,'ai',undefined,undefined,target,1,[])).toBe(0);
  s.turnNumber++;s.activePlayer='player';
  expect(applyDamage(s,'ai',undefined,undefined,target,1,[])).toBe(1);
 });
});

describe('confirmed white card rules',()=>{
 it('removes only Burn and heals three per removed stack',()=>{
  const s=setup(), t={kind:'HERO',playerId:'player'} as const;
  s.players.player.hero.hp=21;
  applyStatus(s,'ai',t,'burn',2,[]);applyStatus(s,'ai',t,'bleeding',1,[],9);
  resolveEffects(s,'player',getCardDef(id(6)),'cleanse',t,[]);
  expect(s.players.player.hero.hp).toBe(27);
  expect(s.players.player.hero.statuses.burn).toBe(0);
  expect(s.players.player.hero.statuses.bleeding).toBe(1);
 });
 it('summons only available altars and withholds the heal unless all three arrive',()=>{
  const s=setup();
  const m=placeMinionInSlot(s,'player',getCardDef(id(3)),'block',0);
  const w=placeMinionInSlot(s,'player',getCardDef(id(25)),'wounded',4);
  w.health=1;
  resolveEffects(s,'player',getCardDef(id(24)),'altars',undefined,[]);
  expect(s.players.player.board[0]).toBe(m);
  expect(s.players.player.board[3]?.cardId).toBe(id(21));
  expect(s.players.player.board[6]?.cardId).toBe(id(23));
  expect(w.health).toBe(1);
  s.players.player.board[0]=s.players.player.board[3]=s.players.player.board[6]=null;
  resolveEffects(s,'player',getCardDef(id(24)),'altars2',undefined,[]);
  expect(w.health).toBe(5);
 });
 it('heals at the start of our next three turns, never enemy turns',()=>{
  const s=setup();
  const m=placeMinionInSlot(s,'player',getCardDef(id(25)),'wounded',3);
  m.health=1;
  resolveEffects(s,'player',getCardDef(id(10)),'zone',undefined,[],0,undefined,3);
  resolveWhiteEndTurn(s,[]);s.turnNumber++;s.activePlayer='ai';startTurn(s,'ai',[]);
  expect(m.health).toBe(1);
  resolveWhiteEndTurn(s,[]);s.turnNumber++;s.activePlayer='player';startTurn(s,'player',[]);
  expect(s.players.player.board[3]?.health).toBe(4);
  for(let i=0;i<2;i++){resolveWhiteEndTurn(s,[]);s.turnNumber+=2;s.players.player.board[3]!.health=1;startTurn(s,'player',[]);expect(s.players.player.board[3]?.health).toBe(4);}
  resolveWhiteEndTurn(s,[]);s.turnNumber+=2;s.players.player.board[3]!.health=1;startTurn(s,'player',[]);expect(s.players.player.board[3]?.health).toBe(1);
 });
 it('uses actual effective healing for Dome without stealing HP from the recipient',()=>{
  const s=setup();
  const dome=placeMinionInSlot(s,'player',getCardDef(id(44)),'dome',3);
  const t={kind:'HERO',playerId:'ai'} as const;
  s.players.ai.hero.hp=36;
  healTarget(s,'ai',undefined,t,12,[]);healTarget(s,'ai',undefined,t,39,[]);
  expect(s.players.ai.hero.hp).toBe(40);expect(dome.whiteDomeCharges).toBe(2);
  resolveDeaths(s,[],new Set([dome.instanceId]));
  expect(s.players.ai.hero.hp).toBe(38);
 });
 it('Aurelia can exchange and restore multiple crests preserving damage',()=>{
  const s=setup();
  const c=getCardDef(id(51)),m=placeMinionInSlot(s,'player',c,'aurelia',0);
  const tap=(n:number)=>resolveEffects(s,'player',c,m.instanceId,undefined,[],n,c.activatedAbility!.effects);
  tap(3);
  expect(getEffectiveCreatureStats(s,m)).toMatchObject({attack:12,health:12,maxHealth:12});
  expect(getEffectiveCreatureStats(s,m).keywords).toContain('ARMOR_PIERCE');
  expect(getEffectiveCreatureStats(s,m).keywords).not.toContain('FLYING');
  m.health-=2;tap(3);
  expect(getEffectiveCreatureStats(s,m)).toMatchObject({attack:6,health:4,maxHealth:6});
  expect(getEffectiveCreatureStats(s,m).keywords).toContain('FLYING');
  expect(getEffectiveCreatureStats(s,m).keywords).not.toContain('ARMOR_PIERCE');
 });
 it('Remiel doubles card hits, only their derived bleed, and not combat or status hits',()=>{
  const s=setup();placeMinionInSlot(s,'player',getCardDef(id(53)),'remiel',0);
  const m=placeMinionInSlot(s,'ai',getCardDef(id(44)),'target',3);
  const t={kind:'MINION',instanceId:m.instanceId} as const;
  resolveEffects(s,'player',getCardDef(id(16)),'spell',t,[],0,[{type:'DAMAGE',amount:4},{type:'APPLY_STATUS',status:'bleeding',amount:1}]);
  expect(m.health).toBe(8);
  expect(m.statuses.bleedingDamage).toEqual([2]);
  applyDamage(s,'player','attacker',id(2),t,3,[],{combatAttack:true});
  applyDamage(s,'player',undefined,undefined,t,2,[]);
  expect(m.health).toBe(3);
 });
 it.each(['player','ai'] as const)('Remiel doubles all incoming healing on its own side (%s), without doubling twice',side=>{
  const s=setup(),enemy=side==='player'?'ai':'player';
  const remiel=placeMinionInSlot(s,side,getCardDef(id(53)),'remiel',3);
  const own={kind:'HERO',playerId:side} as const,foe={kind:'HERO',playerId:enemy} as const;
  const p=s.players[side],q=s.players[enemy];
  p.field=null;q.field=null;p.hero.hp=q.hero.hp=10;
  healTarget(s,side,undefined,own,3,[]);
  expect(p.hero.hp).toBe(16);
  healTarget(s,enemy,id(7),own,2,[]);
  expect(p.hero.hp).toBe(20);
  healTarget(s,side,id(7),foe,3,[]);
  expect(q.hero.hp).toBe(13);
  remiel.health=3;
  healTarget(s,side,undefined,{kind:'MINION',instanceId:remiel.instanceId},3,[]);
  expect(remiel.health).toBe(9);
  p.field={cardId:'celestial_sanctuary_field',instanceId:'sanctuary',ownerId:side,biome:getCardDef('celestial_sanctuary_field').fieldBiome??'STONE',tapped:false,activatedUsedThisTurn:false};
  awardForestReclaimLethal(s,side,[]);
  expect(p.hero.hp).toBe(24);
  p.field=null;
  s.players[side].board[3]=null;s.players[side].board[0]=remiel;remiel.slotIndex=0;
  healTarget(s,side,undefined,own,3,[]);
  expect(p.hero.hp).toBe(27);
 });
 it('center Remiel doubles actual Lifelink after combat damage without doubling the damage',()=>{
  const s=setup(),p=s.players.player,q=s.players.ai;
  p.field=null;q.field=null;p.hero.hp=12;q.hero.hp=30;q.hero.armor=0;
  const r=placeMinionInSlot(s,'player',getCardDef(id(53)),'remiel',3),events:GameEvent[]=[];
  r.attack=4;r.health=4;r.summoningSickness=false;
  s.combat={attackingPlayer:'player',defendingPlayer:'ai',attackers:[r.instanceId],blockers:{},blockedSnapshot:{},priorityPlayer:'player',tricksPassedBy:[]};
  resolveCombatDamage(s,events);
  expect(q.hero.hp).toBe(26);
  expect(p.hero.hp).toBe(20);
  expect(r.health).toBe(8);
  expect(events.filter(e=>e.type==='HEALING_DONE').map(e=>e.amount)).toEqual([8,4]);
 });
 it('Covenant reacts to actual spell damage absorbed by armor and ignores self-damage',()=>{
  const s=setup();s.players.ai.hero.armor=9;
  resolveEffects(s,'player',getCardDef(id(43)),'oath',undefined,[]);
  const t={kind:'HERO',playerId:'ai'} as const;
  applyDamage(s,'ai',undefined,id(16),t,1,[]);
  expect(s.whiteCovenants).toHaveLength(1);
  applyDamage(s,'player',undefined,id(16),t,1,[]);
  expect(s.whiteCovenants).toHaveLength(0);
  expect(s.players.player.hero.hp).toBe(28);
 });
 it('the opponent may choose an empty sanctuary slot but may not choose another side',()=>{
  const s=setup();s.players.player.manaPool.WHITE=20;s.players.player.maxManaPool.WHITE=20;
  s.players.player.hand=[{instanceId:'wall',cardId:id(42)}];
  const {state}=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'wall',boardSlotPair:{side:'player',startIndex:1}});
  expect(state.pendingBoardKeepChoice?.playerId).toBe('ai');
  expect(()=>dispatchAction(state,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:['white-slot-5']})).toThrow();
  const after=dispatchAction(state,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'ai',instanceIds:['white-slot-5']}).state;
  expect(after.players.ai.whiteZones?.[0]).toMatchObject({slot:5,zone:'BOUNDARY',throughTurn:s.turnNumber+2});
 });
 it('butterflies remain generated-only and use original ID with 1/1 Flying',()=>{
  const d=getCardDef(id(64)); expect(d.collectible).toBe(false);
  expect(d.attack).toBe(1); expect(d.health).toBe(1);expect(d.keywords).toContain('FLYING'); expect(d.manaCost).toEqual({colored:{},generic:0});
  const s=setup(),m=placeMinionInSlot(s,'player',getCardDef(id(62)),'moths',3);
  resolveDeaths(s,[],new Set([m.instanceId]));
  expect(s.players.player.graveyard.filter(c=>c.cardId===d.id)).toHaveLength(4);expect(s.players.player.board.filter(c=>c?.cardId===d.id)).toHaveLength(2);
  expect(getAllDecks().some(deck=>deck.cardIds.includes(d.id))).toBe(false);
 });
});
