import { describe, expect, it } from 'vitest';
import { getCardDef, getCollectibleCards, getRandomCollectibleCards } from '../cardRegistry';
import { createCardPractice } from '../cardPractice';
import { dispatchAction } from '../reducer';
import { placeMinionInSlot, resolveDeaths, startTurn, buffCreature, setCreatureTapped, phaseCreature, triggerOwnerTurnEndCreatureEffects } from '../effects';
import { applyOnDamageStatuses } from '../combat';
import { getEffectiveCreatureStats } from '../positioning';
import { canPlayCard, getTargetRejectionReason } from '../validation';
import { nextInt } from '../rng';
import { triggerPredators } from '../predator';
import type { GameState, TargetRef } from '../types';
const id=(n:number)=>'million-year-'+String(n).padStart(3,'0');
const token=(x:string)=>'million-year-token-'+x;
const prep=(cardId:string)=>{
  const s=createCardPractice(cardId,61)!;
  for(const p of Object.values(s.players)){p.board.fill(null);p.field=null;p.hand=[];p.graveyard=[];p.manaPool.GREEN=p.maxManaPool.GREEN=20;p.manaPool.GRAY=p.maxManaPool.GRAY=20;}
  s.players.player.hand=[{instanceId:'cast',cardId}];return s;
};
const put=(s:GameState,cardId:string,side:'player'|'ai',iid:string,slot:number)=>placeMinionInSlot(s,side,getCardDef(cardId),iid,slot);
const play=(s:GameState,target?:TargetRef,slotIndex?:number)=>dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'cast',target,slotIndex});
describe('Million Year first gameplay slice',()=>{
 it('exposes only completed numbered definitions as deckable campaign and excludes generated cards from all collectible/random pools',()=>{
  const mainIds=[8,9,14,17,19,20,21,22,24,25,26,27,28,29,34,35,36,37,41,42,43,44,45,46,47].map(id),tokenIds=['ankylosaurus-tail','stegosaurus-lava','stegosaurus-frenzy','stegosaurus-aquatic','stegosaurus-diamond','amargasaurus','ancient-dino-meat','raptor-egg'].map(token);
  for(const cardId of mainIds){expect(getCardDef(cardId)).toMatchObject({cardSet:'CAMPAIGN',collectible:true});expect(getCollectibleCards().some(c=>c.id===cardId)).toBe(true);}
  for(const cardId of tokenIds){expect(getCardDef(cardId)).toMatchObject({cardSet:'CAMPAIGN',collectible:false});expect(getCollectibleCards().some(c=>c.id===cardId)).toBe(false);}
  expect(getRandomCollectibleCards().some(c=>[...mainIds,...tokenIds].includes(c.id))).toBe(false);
 });
 it('Ground Hunt holds valid Common/Rare target tapped and permanently reduces health on caster ends, not victim ends',()=>{
   const fixture=prep(id(45));fixture.players.player.hero.hp=20;
   const m=put(fixture,id(19),'ai','marked',2);m.health=m.maxHealth=5;
   put(fixture,id(9),'ai','epic',4);
   expect(()=>play(fixture,{kind:'MINION',instanceId:'epic'})).toThrow();
   const s=play(fixture,{kind:'MINION',instanceId:'marked'}).state;
   const victim=s.players.ai.board[2]!;
   expect(victim.tapped).toBe(true);
   setCreatureTapped(s,'ai',victim,false,[]);expect(victim.tapped).toBe(true);
   triggerOwnerTurnEndCreatureEffects(s,'ai',[],new Set());expect(victim.health).toBe(5);
   triggerOwnerTurnEndCreatureEffects(s,'player',[],new Set());expect(victim.health).toBe(3);expect(victim.maxHealth).toBe(3);expect(s.players.player.hero.hp).toBe(22);
   s.activePlayer='ai';s.turnNumber++;s.players.ai.deck=[{instanceId:'draw',cardId:id(44)}];startTurn(s,'ai',[]);
   expect(s.players.ai.board[2]?.tapped).toBe(true);
   phaseCreature(s,'marked',[],{turns:1,retryIfBoardFull:true});expect(s.players.ai.phasedOut[0].minion.millionYearDevourMarks).toBeUndefined();
   triggerOwnerTurnEndCreatureEffects(s,'player',[],new Set());expect(s.players.player.hero.hp).toBe(22);
 });
 it('Cannibalize selects two allied non-Legendary Dinosaurs, removes weaker or both tied, and shuffles meat from actual combined printed costs',()=>{
   for(const tie of [false,true]){
    const s=prep(id(14)),p=s.players.player;
    const a=put(s,id(8),'player','first',0),b=put(s,id(9),'player','second',3);
    a.attack=3;b.attack=tie?3:8;
    put(s,token('amargasaurus'),'player','legend',5);put(s,'iron_golem','ai','enemy',1);
    p.deck=[{cardId:id(44),instanceId:'existing'}];
    const cast=(one:string,two:string)=>dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'cast',targets:[{kind:'MINION',instanceId:one},{kind:'MINION',instanceId:two}]});
    expect(()=>cast('first','legend')).toThrow();
    expect(()=>cast('first','enemy')).toThrow();
    const r=cast('first','second'),q=r.state.players.player;
    expect(q.board[0]).toBeNull();expect(q.board[3]===null).toBe(tie);
    const meat=q.deck.filter(c=>c.cardId===token('ancient-dino-meat'));
    expect(meat).toHaveLength(tie?11:6);expect(meat.every(c=>c.createdToken)).toBe(true);
    expect(new Set(meat.map(c=>c.instanceId)).size).toBe(meat.length);
    expect(q.deck.some(c=>c.instanceId==='existing')).toBe(true);
   }
 });
 it('Diamondhead ETB clashes with a chosen enemy and can enter normally if no target exists',()=>{
   const empty=play(prep(id(21)),undefined,3).state;
   expect(empty.players.player.board[3]?.health).toBe(4);
   const fixture=prep(id(21)),m=put(fixture,id(34),'ai','victim',0);m.attack=2;m.health=m.maxHealth=7;
   const r=play(fixture,{kind:'MINION',instanceId:'victim'},3).state;
   expect(r.players.ai.board[0]?.health).toBe(3);expect(r.players.player.board[3]?.health).toBe(2);
   expect(r.turnStep).toBe('MAIN_1');expect(r.combat).toBeNull();
 });
 it('Allosaurus can kill both-side victims for printed cost, stops after third or when attacker dies',()=>{
   const fixture=prep(id(29)),p=fixture.players.player;
   p.hero.hp=10;
   const a=put(fixture,id(19),'player','selected',0);a.attack=10;a.health=a.maxHealth=20;
   const own=put(fixture,id(34),'player','ally',1);
   const e1=put(fixture,id(34),'ai','enemy1',1),e2=put(fixture,id(34),'ai','enemy2',2),e3=put(fixture,id(34),'ai','enemy3',3);
   for(const m of [own,e1,e2,e3]){m.attack=0;m.health=m.maxHealth=1;}
   const res=play(fixture,{kind:'MINION',instanceId:'selected'}),r=res.state;
   expect(res.events.filter(e=>e.type==='MINION_DIED'&&e.instanceId!=='selected')).toHaveLength(3);
   expect(r.players.player.hero.hp).toBe(13);
   expect([...r.players.player.board,...r.players.ai.board].filter(m=>m&&m.instanceId!=='selected')).toHaveLength(1);
   const second=prep(id(29));second.players.player.hero.hp=10;
   const doomed=put(second,id(34),'player','selected',0);doomed.health=1;
   const victim=put(second,id(34),'ai','killer',1);victim.attack=5;victim.health=7;
   const final=play(second,{kind:'MINION',instanceId:'selected'});
   expect(final.state.players.player.board[0]).toBeNull();expect(final.state.players.ai.board[1]?.health).toBe(6);
   expect(final.state.players.player.hero.hp).toBe(10);
 });
 it('Mountainback Titan buffs only own Dinosaurs across board, deck, hand; charges one 30s fee for two blocks and pays death resource',()=>{
   const fixture=prep(id(8)),p=fixture.players.player;
   const own=put(fixture,id(34),'player','own-dino',0);
   const other=put(fixture,'iron_golem','player','other',6);
   put(fixture,id(34),'ai','enemy-dino',0);
   p.deck=[{cardId:id(19),instanceId:'dino-deck'},{cardId:id(41),instanceId:'not-deck'}];
   p.hand.push({cardId:id(20),instanceId:'dino-hand'},{cardId:id(41),instanceId:'not-hand'});
   const s=play(fixture,undefined,3).state,q=s.players.player,titan=q.board[3]!;
   expect(titan).toMatchObject({attack:14,health:14});
   expect(q.board[0]).toMatchObject({attack:own.attack+2,health:own.health+2});
   expect(q.board[6]?.attack).toBe(other.attack);
   expect(q.deck[0]).toMatchObject({handAttackBonus:2,handHealthBonus:2});expect(q.deck[1].handAttackBonus).toBeUndefined();
   expect(q.hand.find(c=>c.instanceId==='dino-hand')).toMatchObject({handAttackBonus:2,handHealthBonus:2});
   expect(s.players.ai.board[0]?.attack).toBe(1);
   for(let i=1;i<=2;i++){const m=put(s,'iron_golem','ai','attack'+i,i);m.attack=1;}
   s.turnStep='DECLARE_BLOCKERS';s.activePlayer='ai';s.players.player.hand=[];s.players.ai.hand=[];
   s.combat={attackingPlayer:'ai',defendingPlayer:'player',attackers:['attack1','attack2'],blockers:{},blockedSnapshot:{},priorityPlayer:'player',tricksPassedBy:[]};
   const before=s.clock.remainingMs.player;
   const r=dispatchAction(s,{type:'CONFIRM_BLOCKERS',playerId:'player',assignments:{attack1:[titan.instanceId],attack2:[titan.instanceId]}});
   expect(before-r.state.clock.remainingMs.player).toBe(30000);
   expect(r.state.players.player.board[3]?.tapped).toBe(true);
   r.state.players.player.board[3]!.health=0;const events:Parameters<typeof resolveDeaths>[1]=[];resolveDeaths(r.state,events);
   expect(events).toContainEqual(expect.objectContaining({type:'RESOURCE_GAINED',sourceCardId:id(8),color:'GREEN',amount:12}));
   const ended={...s,clock:{...s.clock,remainingMs:{...s.clock.remainingMs,player:30000}}};
   const dead=dispatchAction(ended,{type:'CONFIRM_BLOCKERS',playerId:'player',assignments:{attack1:[titan.instanceId],attack2:[titan.instanceId]}});
   expect(dead.state.winner).toBe('AI_WIN');expect(dead.state.endReason).toBe('CLOCK_EXPIRED');
 });
 it('Raptor aura uses one stable random stat per other allied hatchling, excludes enemy and loses only departed pair',()=>{
   const s=prep(id(35)),a=put(s,id(35),'player','a',0),b=put(s,id(35),'player','b',1),c=put(s,id(35),'player','c',2);
   const enemy=put(s,id(35),'ai','enemy',0);
   const count=(m:typeof a)=>{const st=getEffectiveCreatureStats(s,m);return st.attack-m.attack+st.maxHealth-m.maxHealth;};
   const seed=s.rngState,first=getEffectiveCreatureStats(s,a);
   expect(count(a)).toBe(2);expect(count(b)).toBe(2);expect(count(c)).toBe(2);expect(count(enemy)).toBe(0);
   for(let i=0;i<5;i++)expect(getEffectiveCreatureStats(s,a)).toEqual(first);
   expect(s.rngState).toBe(seed);
   s.players.player.board[1]=null;
   expect(count(a)).toBe(1);expect(count(c)).toBe(1);
 });
 it('Raptor Nest summons three attack-locked eggs, a positive buff accelerates each by one owner turn',()=>{
   const s=play(prep(id(46))).state;
   const egg=token('raptor-egg'),eggs=s.players.player.board.filter(m=>m?.cardId===egg);
   expect(eggs).toHaveLength(3);
   for(const m of eggs){
    expect(m).toMatchObject({attack:0,health:2,millionYearRaptorEggTurns:2});
    buffCreature(s,m!,5,1,false,undefined,[]);
    expect(m?.attack).toBe(0);expect(getEffectiveCreatureStats(s,m!).attack).toBe(0);expect(m?.maxHealth).toBe(3);expect(m?.millionYearRaptorEggTurns).toBe(1);
   }
   const originalIds=eggs.map(m=>m!.instanceId),initial=s.turnNumber;
   for(const side of ['player','ai'] as const)s.players[side].deck=Array.from({length:5},(_,i)=>({cardId:id(19),instanceId:side+'-draw-'+i}));
   for(let i=1;i<=4;i++){
    s.turnNumber=initial+i;s.activePlayer=i%2?'ai':'player';startTurn(s,s.activePlayer,[]);
    const live=s.players.player.board.filter(m=>m&&originalIds.includes(m.instanceId));
    if(i<2)expect(live.every(m=>m?.cardId===egg&&m.millionYearRaptorEggTurns===1)).toBe(true);
    else{
     expect(live).toHaveLength(3);expect(live.every(m=>m?.cardId===id(35)&&m.attack===1&&m.maxHealth===3&&m.health===3)).toBe(true);
     for(const m of live){const stats=getEffectiveCreatureStats(s,m!);expect(stats.attack-m!.attack+stats.maxHealth-m!.maxHealth).toBe(2);}
    }
   }
 });
 it('Amber Feast exiles only the requested amount from its caster graveyard, pays actual dual resources, rejects forged amounts',()=>{
   const fixture=prep(id(25)),p=fixture.players.player;
   p.resources.GREEN=p.resources.GRAY=0;
   p.graveyard=[...Array.from({length:11},(_,i)=>({cardId:id(41),instanceId:'amber'+i})),{cardId:id(44),instanceId:'other'}];
   fixture.players.ai.graveyard=[{cardId:id(41),instanceId:'enemy'}];
   const cast=(mode?:string)=>dispatchAction(fixture,{type:'PLAY_CARD',playerId:'player',instanceId:'cast',castMode:mode});
   const r=cast('million-amber-3'),owner=r.state.players.player;
   expect(owner.graveyard.filter(c=>c.cardId===id(41))).toHaveLength(8);
   expect(owner.graveyard.some(c=>c.instanceId==='other')).toBe(true);
   expect(r.state.players.ai.graveyard).toHaveLength(1);
   expect(owner.exiledCards?.filter(c=>c.cardId===id(41))).toHaveLength(3);
   for(const color of ['GREEN','GRAY'])expect(r.events).toContainEqual(expect.objectContaining({type:'RESOURCE_GAINED',sourceCardId:id(25),color,amount:3}));
   expect(cast().state.players.player.graveyard.filter(c=>c.cardId===id(41))).toHaveLength(2);
   expect(()=>cast('million-amber-10')).toThrow();
   p.graveyard=p.graveyard.slice(0,2);
   expect(()=>cast('million-amber-3')).toThrow();
   p.graveyard=[];expect(canPlayCard(fixture,'player','cast').valid).toBe(false);
 });
 it('Time-Rending Therizinosaurus applies the exact enemy slot overlap and Bleeding from actual buffed source ATK',()=>{
   const s=prep(id(9));
   s.players.player.hand[0].handAttackBonus=3;
   for(let slot=0;slot<7;slot++){const m=put(s,'iron_golem','ai','victim'+slot,slot);m.health=m.maxHealth=20;m.armor=0;}
   const ally=put(s,'iron_golem','player','ally',0);ally.health=ally.maxHealth=20;ally.armor=0;
   const r=play(s,undefined,3).state;
   for(let slot=0;slot<7;slot++){const m=r.players.ai.board[slot]!;expect(m.health).toBe(slot<=3?17:20);expect(m.statuses.bleeding).toBe(slot>=3?1:0);if(slot>=3)expect(m.statuses.bleedingDamage).toEqual([4]);}
   expect(r.players.player.board[0]?.health).toBe(20);expect(r.players.player.board[0]?.statuses.bleeding).toBe(0);
 });
 it('generated Dinosaur Meat targets hero or Dinosaur only, heals 6 or 8 respectively and costs zero',()=>{
   const food=token('ancient-dino-meat'),s=prep(food);
   s.players.player.hero.hp=10;
   const q=play(s,{kind:'HERO',playerId:'player'}).state.players.player;
   expect(q.hero.hp).toBe(16);
   expect(q.manaPool.GREEN).toBe(20);expect(q.manaPool.GRAY).toBe(20);
   const fixture=prep(food),dino=put(fixture,token('amargasaurus'),'player','dino',2);
   dino.health=1;dino.maxHealth=10;
   put(fixture,'iron_golem','player','other',3);
   expect(getTargetRejectionReason(fixture,'player',getCardDef(food),{kind:'MINION',instanceId:'other'})).not.toBeNull();
   const r=play(fixture,{kind:'MINION',instanceId:'dino'}).state;
   expect(r.players.player.board[2]?.health).toBe(9);
 });
 it('cooked Dinosaur Meat is a separate Epic token with the same targets, +5 healing, no collectible eligibility',()=>{
   const raw=token('ancient-dino-meat'),food=token('ancient-dino-meat-cooked'),s=prep(food);
   expect(getCardDef(food)).toMatchObject({rarity:getCardDef(raw).rarity,collectible:false,cost:0,food:true});
   s.players.player.hero.hp=10;
   const q=play(s,{kind:'HERO',playerId:'player'}).state.players.player;
   expect(q.hero.hp).toBe(21);
   const fixture=prep(food),dino=put(fixture,token('amargasaurus'),'player','dino',2);
   dino.health=1;dino.maxHealth=20;
   put(fixture,'iron_golem','player','other',3);
   expect(getTargetRejectionReason(fixture,'player',getCardDef(food),{kind:'MINION',instanceId:'other'})).not.toBeNull();
   expect(play(fixture,{kind:'MINION',instanceId:'dino'}).state.players.player.board[2]?.health).toBe(14);
 });
 it('legendary generated Amargasaurus has exact stats, armor ETB, Yellow death resource and defined Combat Wear',()=>{
   const fixture=prep(token('amargasaurus')),p=fixture.players.player;
   p.manaPool.YELLOW=p.maxManaPool.YELLOW=20;p.resources.YELLOW=0;
   const armor=p.hero.armor;
   const s=play(fixture,undefined,3).state,m=s.players.player.board[3]!;
   expect(s.players.player.hero.armor-armor).toBe(6);
   expect(m).toMatchObject({attack:10,health:10,combatWear:{attackDelta:-2,healthDelta:-2}});
   expect(m.keywords).toEqual(expect.arrayContaining(['WALL','REACH']));
   m.health=0;const events:Parameters<typeof resolveDeaths>[1]=[];resolveDeaths(s,events);
   expect(events).toContainEqual(expect.objectContaining({type:'RESOURCE_GAINED',sourceCardId:token('amargasaurus'),color:'YELLOW',amount:8}));
 });
 it('T-Rex deals six now or eight to the marked instance later, never a replacement',()=>{
   for(const mode of ['million-rex-now','million-rex-wait']){
    for(const gone of [false,true]){
     const fixture=prep(id(24));const m=put(fixture,'iron_golem','ai','mark',1);m.health=m.maxHealth=20;m.armor=0;
     const s=dispatchAction(fixture,{type:'PLAY_CARD',playerId:'player',instanceId:'cast',castMode:mode,target:{kind:'MINION',instanceId:'mark'}}).state;
     const marked=s.players.ai.board[1]!;
     expect(marked.health).toBe(mode==='million-rex-now'?14:20);
     if(mode==='million-rex-now')continue;
     if(gone){s.players.ai.board[1]=null;const other=put(s,'iron_golem','ai','replacement',1);other.health=other.maxHealth=20;other.armor=0;}
     else {s.players.ai.board[1]=null;s.players.ai.board[4]=marked;}
     const initial=s.turnNumber;
     for(const side of ['player','ai'] as const)s.players[side].deck=Array.from({length:6},(_,i)=>({cardId:id(19),instanceId:side+'-draw-'+i}));
     for(let i=1;i<=4;i++){
      s.turnNumber=initial+i;s.activePlayer=i%2?'ai':'player';startTurn(s,s.activePlayer,[]);
      expect(s.players.ai.board[gone?1:4]?.health).toBe(!gone&&i===4?12:20);
     }
    }
   }
 });
 it('Diverge or Adapt resolves the chosen single immediate Max Mana color or both after four owner turns',()=>{
  for(const mode of ['million-gray','million-green','million-both']){
   const fixture=prep(id(26));const before=fixture.players.player.maxManaPool;
   const s=dispatchAction(fixture,{type:'PLAY_CARD',playerId:'player',instanceId:'cast',castMode:mode}).state;
   expect(s.players.player.maxManaPool.GRAY-before.GRAY).toBe(mode==='million-gray'?2:0);
   expect(s.players.player.maxManaPool.GREEN-before.GREEN).toBe(mode==='million-green'?2:0);
   if(mode!=='million-both'){expect(s.players.player.altars?.some(a=>a?.cardId===id(26))).toBe(false);continue;}
   expect(s.players.player.altars?.some(a=>a?.cardId===id(26))).toBe(true);
   expect(s.players.player.scheduledBlueEffects).toContainEqual(expect.objectContaining({cardId:id(26),dueTurn:s.turnNumber+8,ownerOnly:true}));
   const initial=s.turnNumber;
   for(const side of ['player','ai'] as const)s.players[side].deck=Array.from({length:14},(_,i)=>({cardId:id(19),instanceId:side+'-draw-'+i}));
   for(let i=1;i<=8;i++){
    s.turnNumber=initial+i;s.activePlayer=i%2?'ai':'player';
    startTurn(s,s.activePlayer,[]);
    expect(s.players.player.maxManaPool.GRAY-before.GRAY).toBe(i===8?2:0);
    expect(s.players.player.maxManaPool.GREEN-before.GREEN).toBe(i===8?2:0);
   }
  }
 });
 it('Carnotaurus gets permanent +1/+1 and Trample on only one Predator trigger, keeps Bleeding',()=>{
   const s=prep(id(22)),m=put(s,id(22),'player','carnotaurus',3);
   const victim=put(s,'iron_golem','ai','target',1);
   const before={attack:m.attack,maxHealth:m.maxHealth};
   triggerPredators(s,'player',[],true);
   expect(m.attack-before.attack).toBe(1);expect(m.maxHealth-before.maxHealth).toBe(1);
   expect(m.keywords).toContain('TRAMPLE');
   triggerPredators(s,'player',[],true);
   expect(m.attack-before.attack).toBe(1);expect(m.maxHealth-before.maxHealth).toBe(1);
   applyOnDamageStatuses(s,'player',m,{kind:'MINION',instanceId:victim.instanceId},3,[]);
   expect(victim.statuses.bleeding).toBe(1);
 });
 it('Ancient Resin schedules six fresh Amber only on the second owner turn and never grants a free grave resource',()=>{
   const s=play(prep(id(47))).state,p=s.players.player;
   const initial=s.turnNumber;const amber=()=>s.players.player.graveyard.filter(c=>c.cardId===id(41));
   for(const side of ['player','ai'] as const)s.players[side].deck=Array.from({length:14},(_,i)=>({cardId:id(19),instanceId:side+'-draw-'+i}));
   expect(p.scheduledBlueEffects).toContainEqual(expect.objectContaining({cardId:id(47),dueTurn:initial+4,ownerOnly:true}));
   for(let i=1;i<=4;i++){
    s.turnNumber=initial+i;s.activePlayer=i%2?'ai':'player';
    const events:Parameters<typeof startTurn>[2]=[];startTurn(s,s.activePlayer,events);
    expect(amber()).toHaveLength(i===4?6:0);
    expect(events.filter(e=>e.type==='RESOURCE_GAINED'&&e.sourceCardId===id(41))).toHaveLength(0);
   }
   expect(new Set(amber().map(c=>c.instanceId)).size).toBe(6);
   expect(s.players.ai.graveyard.filter(c=>c.cardId===id(41))).toHaveLength(0);
   expect(s.players.player.scheduledBlueEffects?.some(c=>c.cardId===id(47))).toBe(false);
 });
 it('Ankylosaurus ETB chooses one linked keyword/death reward, both modes across seeds',()=>{
   const seen=new Set<string>();
   for(let seed=1;seed<=8;seed++){
    const fixture=prep(id(36));fixture.rngState=seed;
    const s=play(fixture,undefined,2).state,p=s.players.player,m=p.board[2]!;
    expect(m.millionYearAnkylosaurus).toBeTruthy();
    const wall=m.millionYearAnkylosaurus==='WALL';seen.add(m.millionYearAnkylosaurus!);
    expect(m.keywords).toContain(wall?'WALL':'INFLICT_BLEED');
    expect(m.keywords).not.toContain(wall?'INFLICT_BLEED':'WALL');
    const armor=p.hero.armor;
    m.health=0;resolveDeaths(s,[]);
    expect(p.hero.armor-armor).toBe(wall?4:0);
    expect(p.hand.filter(c=>c.cardId===token('ankylosaurus-tail'))).toHaveLength(wall?0:1);
   }
   expect(seen.size).toBe(2);
 });
 it('Stegosaurus Predator evolves exactly once in its slot into each of the four seed-driven forms',()=>{
  const seen=new Set<string>();
  for(let seed=1;seed<=12;seed++){
   const s=prep(id(37));s.rngState=seed;
   const m=put(s,id(37),'player','stego',3);
   triggerPredators(s,'player',[],true);
   expect(s.players.player.board[3]).toMatchObject({instanceId:'stego',predatorUses:1});
   expect(m.cardId).toMatch(/^million-year-token-stegosaurus-/);
   expect(m.keywords).not.toContain('PREDATOR');
   const evolved=m.cardId;seen.add(evolved);
   triggerPredators(s,'player',[],true);
   expect(m.cardId).toBe(evolved);expect(m.predatorUses).toBe(1);
  }
  expect(seen.size).toBe(4);
 });
 it('draws three then bottoms exactly one of the new cards, keeping prior hand cards and instance data',()=>{
   const s=prep(id(28)),p=s.players.player;
   p.hand.push({cardId:id(19),instanceId:'prior'});
   p.deck=[{cardId:id(19),instanceId:'draw-a',handAttackBonus:2},{cardId:id(20),instanceId:'draw-b',handAttackBonus:2},{cardId:id(34),instanceId:'draw-c',handAttackBonus:2},{cardId:id(41),instanceId:'original-bottom'}];
   const r=play(s).state.players.player;
   expect(r.hand.some(c=>c.instanceId==='prior')).toBe(true);
   expect(r.hand.filter(c=>c.instanceId.startsWith('draw-'))).toHaveLength(2);
   expect(r.deck[0].instanceId).toBe('original-bottom');expect(r.deck[r.deck.length-1]).toMatchObject({instanceId:expect.stringMatching(/^draw-/),handAttackBonus:2});
 });
 it('draw-exile keeps Legendary except literal all three Legendary and never exiles unrelated hand cards',()=>{
   for (const allLegendary of [false,true]) {
     const s=prep(id(27)),p=s.players.player;
     const leg='dec13-time-007';expect(getCardDef(leg).rarity).toBe('LEGENDARY');
     p.hand.push({cardId:id(34),instanceId:'prior'});
     p.deck=[{cardId:leg,instanceId:'legend1'},{cardId:leg,instanceId:'legend2'},{cardId:allLegendary?leg:id(19),instanceId:'last'}];
     const res=play(s).state,q=res.players.player;
     expect(q.hand.some(c=>c.instanceId==='prior')).toBe(true);
     expect(q.exiledCards).toHaveLength(1);
     if(!allLegendary)expect(q.exiledCards![0]).toMatchObject({instanceId:'last',cardId:id(19)});
     else expect(q.exiledCards![0].cardId).toBe(leg);
     expect(q.hand).toHaveLength(3);
   }
 });
 it('fewer than three draws with only Legendary are protected under the literal condition',()=>{
    const s=prep(id(27));s.players.player.deck=[{instanceId:'legend',cardId:'dec13-time-007'}];
    const q=play(s).state.players.player;expect(q.hand.some(c=>c.instanceId==='legend')).toBe(true);expect(q.exiledCards??[]).toHaveLength(0);
 });
 it('prehistoric signal draws one and generates one using the established green Food pool',()=>{
   const s=prep(id(44));s.players.player.deck=[{instanceId:'draw',cardId:id(19)}];
   const p=play(s).state.players.player;
   expect(p.hand).toHaveLength(2);expect(p.hand.some(c=>c.instanceId==='draw')).toBe(true);
   expect(['glo-pdf-tok-fruit','glo-tok-grn-boar-meat','dec13-green-007','red-rework-raw-meat']).toContain(p.hand.find(c=>c.instanceId!=='draw')?.cardId);
 });
 it('amber costs one of each color; grants exactly 2 Green and 2 Gray resources from its effect',()=>{
  const card=id(41),s=prep(card);
  s.players.player.resources.GREEN=s.players.player.resources.GRAY=0;
  expect(getCardDef(card)).toMatchObject({cost:2,manaCost:{colored:{GREEN:1,GRAY:1},generic:0}});
  const r=play(s);
  expect(r.state.players.player.manaPool.GREEN).toBe(19);expect(r.state.players.player.manaPool.GRAY).toBe(19);
  const grants=r.events.filter(e=>e.type==='RESOURCE_GAINED'&&e.sourceCardId===card&&e.amount===2);
  expect(grants).toEqual(expect.arrayContaining([expect.objectContaining({color:'GREEN'}),expect.objectContaining({color:'GRAY'})]));
  expect(grants).toHaveLength(2);
 });
 it.each([[42,'GRAY'],[43,'GREEN']] as const)('raises only the printed Max Mana, not current pool, for card %i',(n,color)=>{
  const s=prep(id(n)),def=getCardDef(id(n)),p=s.players.player;
  s.players.player.maxManaPool.GREEN=s.players.player.maxManaPool.GRAY=25;
  const r=play(s).state.players.player;
  expect(r.maxManaPool[color]).toBe(26);
  expect(r.maxManaPool[color==='GRAY'?'GREEN':'GRAY']).toBe(25);
  expect(r.manaPool.GRAY).toBe(p.manaPool.GRAY-(def.manaCost.colored.GRAY??0));
  expect(r.manaPool.GREEN).toBe(p.manaPool.GREEN-(def.manaCost.colored.GREEN??0));
 });
 it('raptor leader only buffs friendly dinosaurs with the raptor name, not enemy or other dinosaurs',()=>{
   const s=prep(id(17)), leader=put(s,id(17),'player','leader',1),a=put(s,id(19),'player','other',0),enemy=put(s,id(17),'ai','enemy',2);
   expect(getCardDef(leader.cardId).tribe).toBe('DINOSAUR');
   expect(getEffectiveCreatureStats(s,leader).attack).toBe(3);
   expect(getEffectiveCreatureStats(s,a).attack).toBe(3);
   expect(getEffectiveCreatureStats(s,enemy).attack).toBe(3); // own aura, not +2 from the enemy
   resolveDeaths(s,[],new Set([leader.instanceId]));
   expect(getEffectiveCreatureStats(s,a).attack).toBe(3);
 });
 it.each([[19,1],[20,2]])('adds %i printed damage-status stacks without duplicating them',(n,stacks)=>{
  const s=prep(id(n)),m=put(s,id(n),'player','source',1),victim=put(s,'iron_golem','ai','target',1);
  const target={kind:'MINION' as const,instanceId:victim.instanceId};
  applyOnDamageStatuses(s,'player',m,target,0,[]);
  expect(victim.statuses.bleeding).toBe(0);
  applyOnDamageStatuses(s,'player',m,target,3,[]);
  expect(victim.statuses.bleeding).toBe(stacks);
  if(n===19)expect(getEffectiveCreatureStats(s,m).keywords).toContain('FLYING');
 });
 it('common Saichania 50% Final Trigger grants precisely one green resource only on successful roll',()=>{
  for(const shouldWin of [true,false]){
   const s=prep(id(34));const m=put(s,id(34),'player','small-dino',1);
   let rollSeed=1;while((nextInt(rollSeed,100).value<50)!==shouldWin)rollSeed++;
   s.rngState=rollSeed;
   const events:Parameters<typeof resolveDeaths>[1]=[];
   resolveDeaths(s,events,new Set([m.instanceId]));
   // Normal graveyard payout may also occur; conditional effect is sourced and occurs once if won.
   const direct=events.filter(e=>e.type==='RESOURCE_GAINED'&&e.color==='GREEN'&&e.sourceCardId===id(34)&&e.amount===1);
   expect(direct).toHaveLength(shouldWin?1:0);
  }
 });
 it('ankylosaurus tail requires enemy target of printed cost at most 2 and destroys only that target',()=>{
  const card=token('ankylosaurus-tail'),s=prep(card);
  const small=put(s,'iron_golem','ai','small',0),big=put(s,id(19),'ai','big',1);
  expect(canPlayCard(s,'player','cast').valid).toBe(true);
  expect(()=>play(s,{kind:'MINION',instanceId:big.instanceId})).toThrow();
  const r=play(s,{kind:'MINION',instanceId:small.instanceId}).state;
  expect(r.players.ai.board[0]).toBeNull();
  expect(r.players.ai.board[1]?.instanceId).toBe('big');
  expect(r.players.player.manaPool.GREEN).toBe(18);
 });
 it('records actual printed evolution variants as noncollectible with normal Deep Dive and wear rules',()=>{
   expect(getCardDef(token('stegosaurus-lava'))).toMatchObject({attack:4,health:1,manaCost:{colored:{GREEN:2,RED:2}}});
   expect(getCardDef(token('stegosaurus-frenzy'))).toMatchObject({attack:3,health:3,manaCost:{colored:{GREEN:3,GRAY:1}}});
   expect(getCardDef(token('stegosaurus-aquatic'))).toMatchObject({attack:1,health:6,diveOptions:['DEEP']});
   expect(getCardDef(token('stegosaurus-diamond'))).toMatchObject({attack:2,health:8,keywords:['WALL'],combatWear:{attackDelta:-1,healthDelta:-1}});
 });
});
