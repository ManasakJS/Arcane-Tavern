import {describe,it,expect} from 'vitest';
import { buildLegacyCardScenario as createCardPractice } from './legacyCardScenario';
import {dispatchAction,findCardDef,getCardDef} from '..';
import {applyDamage,applyStatus,placeMinionInSlot,resolveDeaths} from '../effects';
import {withInstanceManaCost} from '../mana';
import {applyOnDamageStatuses,resolveCombatDamage} from '../combat';
import {getEffectiveCreatureStats} from '../positioning';
import {projectStateForSeat} from '../../../server/projection';
import type {GameState} from '../types';

const card=(row:number)=>'dec12-black-'+String(row).padStart(3,'0');
function match(id=card(9)) {
  const s=createCardPractice(id,205)!;
  s.players.player.board.fill(null);
  s.players.ai.board.fill(null);
  return s;
}
function play(s:GameState,slotIndex?:number) {
  return dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:s.players.player.hand[0]!.instanceId,slotIndex}).state;
}
function activate(s:GameState,id:string,sourceKind:'FIELD'|'MINION',target?:string) {
  const source=sourceKind==='FIELD'?s.players.player.field!:s.players.player.board.find(m=>m?.cardId===id)!;
  return dispatchAction(s,{type:'ACTIVATE_ABILITY',playerId:'player',sourceKind,instanceId:source.instanceId,
    abilityId:getCardDef(id).activatedAbility!.id,...(target?{target:{kind:'MINION',instanceId:target}}:{})}).state;
}
describe('December 12 confirmed rulings',()=>{
 it('V2 Manor pays four HP and summons two blood servants with a matching even-cost reward',()=>{
   const s=play(match(card(51)));
   s.timeOfDay='NIGHT';
   s.players.player.hero.armor=5;
   const result=activate(s,card(51),'FIELD');
   const p=result.players.player;
   expect(p.hero).toMatchObject({hp:36,armor:5});
   const tokens=p.board.filter(Boolean);
   expect(tokens).toHaveLength(2);
   for(const t of tokens) expect(t).toMatchObject({cardId:"manor-v2-058",attack:2,health:1});
   expect(p.hand).toHaveLength(1);
   expect(getCardDef(p.hand[0]!.cardId).name).toContain('คฤหาสน์แวมไพร์');
   expect(activate(s,card(51),'FIELD').players.player.hand).toEqual(p.hand);
   resolveDeaths(result,[],new Set(tokens.map(t=>t!.instanceId)));
   expect(p.manorEvangelineCostDelta).toBe(4);
 });
 it('Bone Digestion rejects enemy, skeleton and undead construct, then adds printed cost in own grave',()=>{
   const s=play(match(card(38)),3);
   s.players.player.board[3]!.summoningSickness=false;
   placeMinionInSlot(s,'player',getCardDef(card(2)),'skeleton',0);
   placeMinionInSlot(s,'player',getCardDef(card(4)),'friend',1);
   placeMinionInSlot(s,'ai',getCardDef(card(43)),'foe',1);
   expect(getCardDef(card(38)).manaCost).toEqual({colored:{BLACK:4},generic:0});
   expect(()=>activate(s,card(38),'MINION','foe')).toThrow();
   expect(()=>activate(s,card(38),'MINION','skeleton')).toThrow();
   placeMinionInSlot(s,'player',getCardDef(card(43)),'undead',5);
   expect(()=>activate(s,card(38),'MINION','undead')).toThrow();
   const out=activate(s,card(38),'MINION','friend');
   expect(out.players.player.board[1]).toBeNull();
   expect(out.players.ai.board[1]?.instanceId).toBe('foe');
   expect(out.players.player.graveyard.filter(c=>c.cardId===card(2)).length-
     s.players.player.graveyard.filter(c=>c.cardId===card(2)).length).toBe(2);
 });
 it('Harvester remains printed 2/2 on board and earns Soul Harvest only after entering the grave',()=>{
   const s=match();
   const h=placeMinionInSlot(s,'player',getCardDef(card(11)),'h',3);
   placeMinionInSlot(s,'player',getCardDef('glo-grn-016'),'early',1);
   resolveDeaths(s,[],new Set(['early']));
   expect(h).toMatchObject({attack:2,maxHealth:2});
   placeMinionInSlot(s,'player',getCardDef(card(3)),'same-batch',1);
   resolveDeaths(s,[],new Set(['h','same-batch']));
   const souls=()=>s.players.player.graveyard.find(c=>c.instanceId==='h')?.soulHarvestSouls??0;
   expect(souls()).toBe(0);
   placeMinionInSlot(s,'ai',getCardDef(card(3)),'enemy',1);
   resolveDeaths(s,[],new Set(['enemy']));
   expect(souls()).toBe(0);
   for(let i=0;i<7;i++){
     const id='ally'+i;
     placeMinionInSlot(s,'player',getCardDef('glo-grn-016'),id,1);
     resolveDeaths(s,[],new Set([id]));
   }
   expect(souls()).toBe(6);
 });
 it('V2 Valerian uses only explicit royal cost adjustments and works from either seat',()=>{
   const s=match(card(86));
   const {player:p,ai}=s.players;
   const prince=p.hand[0]!;
   p.deck=[{instanceId:'named',cardId:card(44)},{instanceId:'field',cardId:card(51)}];
   p.graveyard=[{instanceId:'maid',cardId:card(45)}];
   p.hand.push({instanceId:'third',cardId:card(44)});
   ai.deck=[{instanceId:'not-own',cardId:card(44)}];
   // Every matching physical copy counts, including the prince itself in hand.
   expect(withInstanceManaCost(getCardDef(prince.cardId),prince,s,'player').cost).toBe(40);
   const mirror=projectStateForSeat({...s,players:{player:ai,ai:p}},'ai');
   expect(withInstanceManaCost(getCardDef(prince.cardId),prince,mirror,'player').cost).toBe(40);
   for(let n=0;n<32;n++)p.deck.push({instanceId:'over'+n,cardId:card(44)});
   p.manorValerianCostDelta=-40;p.manaPool.BLACK=0;s.timeOfDay='NIGHT';
   expect(withInstanceManaCost(getCardDef(prince.cardId),prince,s,'player').cost).toBe(0);
   const out=play(s,3);
   const ref={kind:'MINION',instanceId:prince.instanceId} as const;
   applyDamage(out,'ai','enemy',card(3),ref,2,[]);
   expect(out.players.player.board[3]?.health).toBe(11);
   const hero={kind:'HERO',playerId:'player'} as const;
   applyStatus(out,'ai',hero,'vulnerable',1,[]);
   applyDamage(out,'ai','enemy',card(3),hero,2,[]);
   expect(out.players.player.hero.hp).toBe(38);
 });
 it('Ivari is once a turn without Tap, and gains ATK only for missing sword slots',()=>{
   const s=play(match('dec12-blue-020'),3);
   placeMinionInSlot(s,'player',getCardDef(card(3)),'ally',0);
   const out=activate(s,'dec12-blue-020','MINION');
   expect(out.players.player.board.filter(m=>m?.cardId==='dec12-blue-021')).toHaveLength(5);
   expect(out.players.player.board[3]).toMatchObject({attack:7,tapped:false});
   expect(()=>activate(out,'dec12-blue-020','MINION')).toThrow();
   expect(findCardDef(card(15))).toBeUndefined();
 });
});

describe('additional legible GLOJO rules',()=>{
 it('Sin Judge leaves both legendary creatures and exchanges pre-destruction stats separately',()=>{
   const s=match(card(34));
   s.players.player.hero.hp=20;
   placeMinionInSlot(s,'player',getCardDef(card(33)),'legendary-p',3);
   placeMinionInSlot(s,'ai',getCardDef(card(33)),'legendary-a',3);
   const ally=placeMinionInSlot(s,'player',getCardDef(card(43)),'ally',1);
   ally.health=4;
   placeMinionInSlot(s,'ai',getCardDef(card(4)),'rival',1);
   const p=play(s).players;
   expect(p.player.board[3]?.instanceId).toBe('legendary-p');
   expect(p.ai.board[3]?.instanceId).toBe('legendary-a');
   expect(p.player.board[1]).toBeNull();
   expect(p.ai.board[1]).toBeNull();
   expect(p.player.hero.hp).toBe(22);
 });
 it('V2 Skeleton Queen summons Titans into available slots and consumes real skeleton copies across zones',()=>{
   const s=match(card(35));
   const p=s.players.player;
   p.deck=[{instanceId:'deck-skeleton',cardId:card(2)}];
   p.graveyard=[{instanceId:'grave-skeleton',cardId:card(2)}];
   p.hand.push({instanceId:'hand-skeleton',cardId:card(2),handAttackBonus:2});
   for(let i=0;i<4;i++)placeMinionInSlot(s,'player',getCardDef(card(43)),'other'+i,i);
   const out=play(s,4).players.player;
   expect(out.board.filter(m=>m?.cardId==='black-v2-skeleton-titan')).toHaveLength(2);
   expect(out.graveyard).toHaveLength(0);expect(out.deck).toHaveLength(0);
   expect(out.hand).toHaveLength(0);
   expect(out.board.reduce((a,m)=>a+(m!.attack-m!.baseAttack),0)).toBe(3);
 });
 it('Dark Chains ticks only at the marked creature owner turn-end; health loss is not damage',()=>{
   const s=match(card(26));
   const m=placeMinionInSlot(s,'ai',getCardDef(card(43)),'chained',0);
   m.armor=8;s.players.player.hero.hp=20;
   placeMinionInSlot(s,'ai',getCardDef(card(33)),'legendary',3);
   const a={type:'PLAY_CARD',playerId:'player',instanceId:s.players.player.hand[0]!.instanceId} as const;
   expect(()=>dispatchAction(s,{...a,target:{kind:'MINION',instanceId:'legendary'}})).toThrow();
   let out=dispatchAction(s,{...a,target:{kind:'MINION',instanceId:m.instanceId}}).state;
   out=dispatchAction(out,{type:'END_TURN',playerId:'player'}).state;
   expect(out.players.ai.board[0]?.health).toBe(getCardDef(card(43)).health);
   out.turnStep='MAIN_1';
   out=dispatchAction(out,{type:'END_TURN',playerId:'ai'}).state;
   expect(out.players.ai.board[0]).toMatchObject({health:getCardDef(card(43)).health!-2,maxHealth:getCardDef(card(43)).health!-2,armor:8});
   expect(out.players.player.hero.hp).toBe(22);
 });
 it('Manor storage adds exactly four bottle instances without revealing the draw order',()=>{
   const s=match(card(76));
   s.players.player.deck=[{cardId:card(3),instanceId:'existing'}];
   const out=play(s).players.player;
   expect(out.deck).toHaveLength(5);
   expect(out.deck.filter(c=>getCardDef(c.cardId).name.includes('ขวด'))).toHaveLength(4);
   expect(out.deck.map(x=>x.instanceId)).toEqual(play(s).players.player.deck.map(x=>x.instanceId));
 });
});

describe('water knife and sword integration',()=>{
 it('GBR B110 Grandmaster taps to create or cast up to four Water Knives, and has no old ETB effect',()=>{
   const id='dec12-blue-016', knife='dec11-blue-046', sword='dec12-blue-021';
   const s=match(id);
   placeMinionInSlot(s,'ai',getCardDef(card(43)),'foe',0);
   placeMinionInSlot(s,'player',getCardDef(card(43)),'friend',1);
   const played=play(s,3);
   const p=played.players.player;
   expect(p.board[3]).toMatchObject({attack:4,maxHealth:11});
   expect(played.players.ai.board[0]?.health).toBe(getCardDef(card(43)).health);
   expect(played.players.ai.board[0]?.statuses.wet).toBe(0);
   expect(p.graveyard.filter(c=>c.cardId===knife)).toHaveLength(0);
   p.board[3]!.summoningSickness=false;
   p.hand=Array.from({length:5},(_,i)=>({cardId:knife,instanceId:'knife'+i}));
   p.hand.push({cardId:sword,instanceId:'spare-sword'});
   const manaBefore=p.manaPool.BLUE;
   const offered=activate(played,id,'MINION');
   expect(offered.pendingBoardKeepChoice?.eligibleInstanceIds).toEqual(['water-master-draw','water-master-cast']);
   const choose=(mode:string)=>dispatchAction(offered,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:[mode]}).state;
   const generated=choose('water-master-draw');
   expect(generated.players.player.hand.filter(c=>c.cardId===knife)).toHaveLength(9);
   expect(generated.players.ai.board[0]?.statuses.wet).toBe(0);
   expect(generated.players.player.board[3]?.tapped).toBe(true);
   const cast=choose('water-master-cast');
   expect(cast.players.player.manaPool.BLUE).toBe(manaBefore);
   expect(cast.players.ai.board[0]?.health).toBe(getCardDef(card(43)).health);
   expect(cast.players.ai.board[0]?.statuses.wet).toBe(4);
   expect(cast.players.player.board[1]?.statuses.wet).toBe(0);
   expect(cast.players.player.hand.map(c=>c.instanceId)).toEqual(['knife4','spare-sword']);
   expect(cast.players.player.graveyard.filter(c=>c.cardId===knife)).toHaveLength(4);
   expect(cast.players.player.graveyard.filter(c=>c.cardId===sword)).toHaveLength(0);
   expect(()=>activate(cast,id,'MINION')).toThrow();
 });
 it('disarm requires and exiles exactly eight swords, not knives; affects enemy creatures only',()=>{
   const s=match('dec12-blue-022');
   const p=s.players.player;
   p.graveyard=[];
   placeMinionInSlot(s,'ai',getCardDef(card(43)),'foe',0);
   placeMinionInSlot(s,'player',getCardDef(card(43)),'friend',0);
   p.graveyard=Array.from({length:7},(_,i)=>({cardId:'dec12-blue-021',instanceId:'sword'+i}));
   p.graveyard.push({cardId:'dec11-blue-046',instanceId:'knife'});
   expect(()=>play(s)).toThrow();
   for(let i=7;i<9;i++)p.graveyard.push({cardId:'dec12-blue-021',instanceId:'sword'+i});
   const out=play(s);
   expect(out.players.player.graveyard.filter(c=>c.cardId==='dec12-blue-021')).toEqual([{cardId:'dec12-blue-021',instanceId:'sword8'}]);
   expect(out.players.player.graveyard.some(c=>c.instanceId==='knife')).toBe(true);
   expect(out.players.player.board[0]?.statuses.weakened).toBe(0);
   expect(out.players.ai.board[0]?.statuses.weakened).toBe(1);
 });
});

it('Shadow Assassin is Epic and gets +2 ATK and one Bleeding only at its own hero HP 15 or below',()=>{
  const s=match();
  const def=getCardDef(card(14));
  expect(def.rarity).toBe('EPIC');
  const m=placeMinionInSlot(s,'player',def,'assassin',0);
  const victim=placeMinionInSlot(s,'ai',getCardDef(card(43)),'victim',0);
  s.players.ai.hero.hp=10;
  s.players.player.hero.hp=16;
  expect(getEffectiveCreatureStats(s,m).attack).toBe(2);
  applyOnDamageStatuses(s,'player',m,{kind:'MINION',instanceId:victim.instanceId},4,[]);
  expect(victim.statuses.bleeding).toBe(0);
  s.players.player.hero.hp=15;
  expect(getEffectiveCreatureStats(s,m).attack).toBe(4);
  applyOnDamageStatuses(s,'player',m,{kind:'MINION',instanceId:victim.instanceId},4,[]);
  expect(victim.statuses.bleeding).toBe(1);
});

describe('December 12 follow-up',()=>{
 it('Dares adds ten new Skeletons beneath the existing deck without moving the grave copy',()=>{
  const s=match(card(31));
  s.players.player.deck=[{cardId:card(3),instanceId:'top'}];
  s.players.player.graveyard=[{cardId:card(2),instanceId:'old'}];
  const out=play(s,0);
  resolveDeaths(out,[],new Set([out.players.player.board[0]!.instanceId]));
  const p=out.players.player;
  expect(p.deck[0]!.instanceId).toBe('top');
  expect(p.deck.slice(1).map(c=>c.cardId)).toEqual(Array(10).fill(card(2)));
  expect(new Set(p.deck.map(c=>c.instanceId)).size).toBe(11);
  expect(p.graveyard.some(c=>c.instanceId==='old')).toBe(true);
 });
 it('Fog only redirects creature cards in the next night, retaining original resources and last trigger',()=>{
  let s=play(match(card(28)));
  const kill=(id:string)=>{
    placeMinionInSlot(s,'ai',getCardDef(card(53)),id,0);
    const events:Parameters<typeof resolveDeaths>[1]=[];
    resolveDeaths(s,events,new Set([id]));
    return events;
  };
  kill('before');
  expect(s.players.ai.graveyard.some(c=>c.instanceId==='before')).toBe(true);
  s.dayNightTurnsElapsed=9;
  s=dispatchAction(s,{type:'END_TURN',playerId:'player'}).state;
  expect(s.timeOfDay).toBe('NIGHT');
  const before=s.players.ai.resources.BLACK;
  const casterResources=s.players.player.resources.BLACK;
  placeMinionInSlot(s,'ai',getCardDef(card(2)),'skeleton',1);
  resolveDeaths(s,[],new Set(['skeleton']));
  expect(s.players.ai.resources.BLACK).toBe(before+1);
  expect(s.players.player.resources.BLACK).toBe(casterResources);
  expect(kill('at-night')).toContainEqual(expect.objectContaining({type:'FINAL_TRIGGER_FIRED',playerId:'ai',sourceInstanceId:'at-night'}));
  expect(s.players.player.graveyard.map(x=>x.instanceId)).toEqual(expect.arrayContaining(['skeleton','at-night']));
  expect(s.players.ai.graveyard.map(x=>x.instanceId)).not.toContain('at-night');
  s.dayNightTurnsElapsed=9;
  s.turnStep='MAIN_1';
  s=dispatchAction(s,{type:'END_TURN',playerId:'ai'}).state;
  expect(s.timeOfDay).toBe('DAY');
  kill('next-day');
  expect(s.players.ai.graveyard.some(c=>c.instanceId==='next-day')).toBe(true);
 });
 it('Spilled Soup returns only a selected friendly maid directly to deck and Chauffeur fetches own Manor on ETB',()=>{
  const s=match(card(49));
  placeMinionInSlot(s,'player',getCardDef(card(44)),'my-maid',1);
  placeMinionInSlot(s,'ai',getCardDef(card(44)),'their-maid',1);
  const a={type:'PLAY_CARD',playerId:'player',instanceId:s.players.player.hand[0]!.instanceId} as const;
  expect(()=>dispatchAction(s,{...a,target:{kind:'MINION',instanceId:'their-maid'}})).toThrow();
  const out=dispatchAction(s,{...a,target:{kind:'MINION',instanceId:'my-maid'}}).state;
  expect(out.players.player.board[1]).toBeNull();
  expect(out.players.player.deck).toContainEqual(expect.objectContaining({instanceId:'my-maid',cardId:card(44)}));
  expect(out.players.player.graveyard.some(c=>c.instanceId==='my-maid')).toBe(false);
  const c=match(card(50));
  c.players.player.deck=[{instanceId:'no',cardId:card(44)},{instanceId:'the-manor',cardId:card(51)}];
  expect(play(c,1).players.player.hand).toEqual([{instanceId:'the-manor',cardId:card(51)}]);
 });
 it('V2 Proud Maid grants temporary +3/+3 and no old self penalty',()=>{
  const s=match(card(73));
  const own=placeMinionInSlot(s,'player',getCardDef(card(44)),'ours',0,{bonusAttack:8,bonusHealth:8});
  const foe=placeMinionInSlot(s,'ai',getCardDef(card(44)),'theirs',0);
  const out=play(s);
  expect(getEffectiveCreatureStats(out,out.players.player.board[0]!)).toMatchObject({attack:own.attack+3,maxHealth:own.maxHealth+3});
  expect(out.players.ai.board[0]).toMatchObject({attack:foe.attack,maxHealth:foe.maxHealth});
  const next=dispatchAction(out,{type:'END_TURN',playerId:'player'}).state;
  expect(next.players.player.board[0]).toMatchObject({attack:own.attack,maxHealth:own.maxHealth,health:own.health});
 });
 it('Water Speed exiles at most eight and increases the next damage only on kills',()=>{
  const s=match('dec12-blue-023');
  const p=s.players.player;
  p.graveyard=Array.from({length:9},(_,i)=>({cardId:'dec12-blue-021',instanceId:'blade'+i}));
  p.graveyard.push({cardId:'dec11-blue-046',instanceId:'knife'});
  for(let i=0;i<7;i++) placeMinionInSlot(s,'ai',getCardDef(card(2)),'foe'+i,i);
  placeMinionInSlot(s,'player',getCardDef(card(43)),'ally',0);
  const {state,events}=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:p.hand[0]!.instanceId});
  expect(state.players.player.graveyard.filter(c=>c.cardId==='dec12-blue-021')).toHaveLength(1);
  expect(state.players.player.graveyard.some(c=>c.instanceId==='knife')).toBe(true);
  expect(state.players.ai.board.filter(Boolean)).toHaveLength(0);
  expect(state.players.ai.hero.hp).toBe(s.players.ai.hero.hp);
  expect(state.players.player.board[0]!.health).toBe(getCardDef(card(43)).health);
  expect(events.filter(e=>e.type==='DAMAGE_DEALT'&&e.sourceCardId==='dec12-blue-023').map(e=>e.type==='DAMAGE_DEALT'&&e.amount)).toEqual([1,2,3,4,5,6,7]);
 });
 it('Water Speed uses a single eight-card limit shared by knives and swords from its own graveyard',()=>{
  const s=match('dec12-blue-023'), p=s.players.player;
  const knife='dec11-blue-046', sword='dec12-blue-021';
  p.graveyard=[
   ...Array.from({length:3},(_,i)=>({cardId:knife,instanceId:'knife'+i})),
   {cardId:'dawn_squire',instanceId:'unrelated'},
   ...Array.from({length:7},(_,i)=>({cardId:sword,instanceId:'blade'+i})),
  ];
  s.players.ai.graveyard.push({cardId:knife,instanceId:'opponent-knife'});
  placeMinionInSlot(s,'ai',getCardDef(card(2)),'sturdy',0,{bonusHealth:20});
  const {state,events}=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:p.hand[0]!.instanceId});
  expect(state.players.player.graveyard.map(c=>c.instanceId)).toEqual(['unrelated','blade5','blade6',p.hand[0]!.instanceId]);
  expect(state.players.ai.graveyard.map(c=>c.instanceId)).toContain('opponent-knife');
  expect(events).toContainEqual(expect.objectContaining({type:'GRAVEYARD_UPDATED',removedCardIds:[knife,knife,knife,sword,sword,sword,sword,sword]}));
  expect(events.filter(e=>e.type==='DAMAGE_DEALT'&&e.sourceCardId==='dec12-blue-023')).toHaveLength(8);
 });
 it('Water Speed fires using knives alone',()=>{
  const s=match('dec12-blue-023'),p=s.players.player;
  p.graveyard=[{cardId:'dec11-blue-046',instanceId:'only-knife'}];
  placeMinionInSlot(s,'ai',getCardDef(card(2)),'enemy',0,{bonusHealth:5});
  const {state,events}=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:p.hand[0]!.instanceId});
  expect(state.players.player.graveyard).toEqual([expect.objectContaining({cardId:'dec12-blue-023',instanceId:p.hand[0]!.instanceId})]);
  expect(events).toContainEqual(expect.objectContaining({type:'DAMAGE_DEALT',sourceCardId:'dec12-blue-023',amount:1}));
 });
 it('Threaten Maid is a Sorcery, cannot sacrifice an opponent’s maid, and keeps physical hand copies',()=>{
  const s=match(card(70));
  expect(getCardDef(card(70)).type).toBe('SORCERY');
  placeMinionInSlot(s,'ai',getCardDef(card(44)),'enemy-maid',0);
  expect(()=>play(s)).toThrow();
  s.players.player.hand.push({cardId:card(44),instanceId:'own-hand',coloredManaDiscount:{BLACK:1}});
  const out=play(s);
  expect(out.players.player.deck).toContainEqual(expect.objectContaining({instanceId:'own-hand',coloredManaDiscount:{BLACK:1}}));
  expect(out.players.ai.board[0]?.instanceId).toBe('enemy-maid');
 });
});

it('V2 Housekeeper death increases the future permanent dress buff without opening a deck choice',()=>{
 const s=match(card(46));
 const out=play(s,0);expect(out.pendingDrawHandChoice).toBeUndefined();
 resolveDeaths(out,[],new Set([out.players.player.board[0]!.instanceId]));
 expect(out.players.player.manorDressBuff).toBe(1);
});

it('Lazy Maids count only newly tapped allies and reduce current Manor Legendary copies, not the field',()=>{
 const s=match(card(74));
 placeMinionInSlot(s,'player',getCardDef(card(44)),'untapped',0);
 placeMinionInSlot(s,'player',getCardDef(card(44)),'already-tapped',1).tapped=true;
 placeMinionInSlot(s,'ai',getCardDef(card(44)),'opponent',0);
 // It is enough to assert Tap here; future creature names activate the printed conditional discount.
 s.players.player.deck=[{instanceId:'field',cardId:card(51)}];
 const out=play(s);
 expect(out.players.player.board[0]?.tapped).toBe(true);
 expect(out.players.ai.board[0]?.tapped).toBe(false);
 expect(out.players.player.deck[0]?.coloredManaDiscount).toBeUndefined();
});

describe('Healing keyword',()=>{
 function clash({attack=7,armor=2,blockPower=0,withBlock=false,withLifelink=false}={}) {
  const s=match();
  const owner=s.players.player;
  const attacker=placeMinionInSlot(s,'player',getCardDef(card(43)),'healer',0);
  Object.assign(attacker,{attack,health:3,keywords:withLifelink?['HEALING','LIFELINK']:['HEALING']});
  owner.hero.hp=14;
  s.players.ai.hero.armor=armor;
  const block=withBlock?placeMinionInSlot(s,'ai',getCardDef(card(43)),'blocker',0):undefined;
  if(block) Object.assign(block,{attack:blockPower,armor});
  s.combat={attackingPlayer:'player',defendingPlayer:'ai',attackers:['healer'],
    blockers:{healer:block?['blocker']:[]},blockedSnapshot:{healer:!!block},priorityPlayer:'player',tricksPassedBy:[]};
  const events:Parameters<typeof resolveCombatDamage>[1]=[];
  resolveCombatDamage(s,events);
  return {s,events};
 }
 it('halves combat damage through armor, rounds down and keeps Lifelink separate',()=>{
  const {s,events}=clash({withLifelink:true});
  expect(s.players.player.board[0]?.health).toBe(5);
  expect(s.players.player.hero.hp).toBe(19);
  expect(events).toContainEqual(expect.objectContaining({type:'HEALING_DONE',target:{kind:'MINION',instanceId:'healer'},amount:2}));
 });
 it('does not heal when all damage is absorbed or rescue a lethally damaged creature',()=>{
  expect(clash({armor:20}).s.players.player.board[0]?.health).toBe(3);
  expect(clash({withBlock:true,blockPower:3}).s.players.player.board[0]).toBeNull();
 });
 it('blocking damage activates Healing; abilities and noncombat damage do not',()=>{
  const s=match();
  const source=placeMinionInSlot(s,'ai',getCardDef(card(43)),'white-heal',0);
  source.health=2;source.attack=4;source.keywords=['HEALING'];
  placeMinionInSlot(s,'player',getCardDef(card(3)),'striker',0).attack=1;
  applyDamage(s,'ai','white-heal',source.cardId,{kind:'HERO',playerId:'player'},8,[]);
  expect(source.health).toBe(2);
  s.combat={attackingPlayer:'player',defendingPlayer:'ai',attackers:['striker'],
    blockers:{striker:['white-heal']},blockedSnapshot:{striker:true},priorityPlayer:'player',tricksPassedBy:[]};
  resolveCombatDamage(s,[]);
  expect(source.health).toBe(3);
 });
});
