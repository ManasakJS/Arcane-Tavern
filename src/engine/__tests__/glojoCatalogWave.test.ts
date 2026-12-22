import {describe,it,expect} from 'vitest';
import { buildLegacyCardScenario as createCardPractice } from './legacyCardScenario';
import {dispatchAction,getCardDef,getCollectibleCards} from '..';
import {placeMinionInSlot,resolveDeaths} from '../effects';
import type {GameEvent} from '../events';
import {getEffectiveCreatureStats} from '../positioning';
const id=(row:number)=>'dec12-black-'+String(row).padStart(3,'0');
function play(row:number) {
 const s=createCardPractice(id(row),313)!;
 return {s,act:{type:'PLAY_CARD',playerId:'player',instanceId:s.players.player.hand[0]!.instanceId} as const};
}
describe('GLOJO new Black catalog',()=>{
 it('charges only Black mana for colored cards, and does not expose generated cards',()=>{
  expect(getCardDef(id(43)).manaCost).toEqual({colored:{BLACK:4},generic:0});
  expect(getCollectibleCards().some(c=>c.id===id(65))).toBe(false);
  expect(getCardDef(id(65)).cost).toBe(0);
 });
 it('exiles both boards only up to the printed cost cap and does not fire Final Trigger or grant Corpse',()=>{
  const {s,act}=play(30);
  for(const x of Object.values(s.players))x.board.fill(null);
  placeMinionInSlot(s,'player',getCardDef(id(3)),'rat',0);
  placeMinionInSlot(s,'ai',getCardDef(id(12)),'summoner',0);
  placeMinionInSlot(s,'ai',getCardDef('dec11-blue-065'),'expensive',6);
  s.players.player.hero.hp=15;
  const r=dispatchAction(s,act);
  expect(r.state.players.ai.board[0]).toBeNull();
  expect(r.state.players.player.board[0]).toBeNull();
  expect(r.state.players.ai.board[6]?.instanceId).toBe('expensive');
  expect(r.state.players.ai.resources.BLACK).toBe(s.players.ai.resources.BLACK);
  expect(r.state.players.ai.graveyard).toEqual(s.players.ai.graveyard);
  expect(r.state.players.player.hero.hp).toBe(15);
  expect(r.events.filter(e=>e.type==='FINAL_TRIGGER_FIRED'||e.type==='MINION_DIED')).toHaveLength(0);
 });
 it('clears creature armor on both sides and leaves hero armor intact',()=>{
  const {s,act}=play(16);
  for(const x of Object.values(s.players)){x.board[0]!.armor=5;x.hero.armor=8;}
  const r=dispatchAction(s,act);
  for(const x of Object.values(r.state.players)){expect(x.board[0]!.armor).toBe(0);expect(x.hero.armor).toBe(8);}
 });
 it('only denies the marked enemies their resources, even several turns later',()=>{
  const {s,act}=play(8);
  const c=getCardDef(id(2));
  s.players.ai.board.fill(null);s.players.player.board.fill(null);
  placeMinionInSlot(s,'ai',c,'marked',0);
  placeMinionInSlot(s,'player',c,'unmarked',0);
  const t=dispatchAction(s,act).state;
  const q=t.players.ai.resources.BLACK,p=t.players.player.resources.BLACK;
  t.turnNumber+=6;
  resolveDeaths(t,[],new Set(['marked','unmarked']));
  expect(t.players.ai.resources.BLACK).toBe(q);
  expect(t.players.player.resources.BLACK).toBe(p+1);
  expect(t.players.ai.graveyard.some(x=>x.cardId===id(2))).toBe(true);
 });
 it('runs the rat and coffin maker Final Triggers precisely once on death',()=>{
  const {s}=play(8);
  const hero=s.players.player.hero;hero.hp=20;hero.armor=0;
  placeMinionInSlot(s,'player',getCardDef(id(3)),'rat',2);
  placeMinionInSlot(s,'player',getCardDef(id(4)),'coffin',3);
  const e:GameEvent[]=[];
  resolveDeaths(s,e,new Set(['rat','coffin']));
  resolveDeaths(s,e,new Set(['rat','coffin']));
  expect(hero).toMatchObject({hp:21,armor:1});
  expect(e.filter(x=>x.type==='FINAL_TRIGGER_FIRED')).toHaveLength(2);
 });
});

describe('GLOJO existing-card corrections',()=>{
 it('specifies the agreed mana and stats and preserves the existing play limits',()=>{
  expect(getCardDef('dec11-blue-065')).toMatchObject({cost:40,health:65,attack:0,manaCost:{colored:{BLUE:40}}});
  expect(getCardDef('dec11-blue-065').cannotGainStats).toBeUndefined();
  expect(getCardDef('dec11-blue-059')).toMatchObject({attack:4,health:12,historyBlueDiscount:'OWN_BLUE_SPENT'});
  expect(getCardDef('dec11-blue-060')).toMatchObject({attack:4,health:12,historyBlueDiscount:'CREATURE_FREEZE_APPLICATIONS'});
  expect(getCardDef('dec11-blue-053')).toMatchObject({waterDropWetField:true,activatedAbility:{ownerTurnCooldown:2,graveResourceCost:{color:'BLUE',amount:3}}});
  expect(getCardDef('glo-grn-023')).toMatchObject({attack:9,health:10});
  expect(getCardDef('glo-grn-023').creatureDeathReaction).toBeUndefined();
 });
 it('counts empty space within the legendary warrior aura and ends the buff when the source leaves',()=>{
  const s=createCardPractice('glo-yel-015',314)!;
  const {player,ai}=s.players;
  player.board.fill(null);ai.board.fill(null);
  const plain=getCardDef('glo-grn-016');
  const source=placeMinionInSlot(s,'player',getCardDef('glo-yel-015'),'warrior',3);
  const left=placeMinionInSlot(s,'player',plain,'left',0);
  const right=placeMinionInSlot(s,'player',plain,'right',6);
  const rival=placeMinionInSlot(s,'ai',plain,'rival',6);
  expect(getEffectiveCreatureStats(s,left).maxHealth).toBe(left.maxHealth+2);
  expect(getEffectiveCreatureStats(s,right).attack).toBe(right.attack+2);
  expect(getEffectiveCreatureStats(s,rival).attack).toBe(rival.attack);
  expect(getEffectiveCreatureStats(s,source).attack).toBe(source.attack);
  player.board[3]=null;
  expect(getEffectiveCreatureStats(s,right).attack).toBe(right.attack);
 });
});

describe('GLOJO additional runtime cases',()=>{
 it('caps skeletons by available slots and consolidates the missed summon buffs at night only',()=>{
  const {s,act}=play(9);
  s.timeOfDay='NIGHT';
  const r=dispatchAction(s,act).state.players.player;
  const skeletons=r.board.filter(m=>m?.cardId===id(2));
  expect(skeletons).toHaveLength(5);
  for(const m of skeletons)expect(m).toMatchObject({attack:3,maxHealth:3});
  s.timeOfDay='DAY';
  expect(dispatchAction(s,act).state.players.player.board.filter(m=>m?.cardId===id(2))).toHaveLength(0);
 });
 it('a newly generated blood vial enters the deck and draws normally, not the hand when brewed',()=>{
  const {s,act}=play(64);
  const p=s.players.player;p.hero.hp=20;p.hero.armor=5;
  const r=dispatchAction(s,act).state.players.player;
  expect(r.hero).toMatchObject({hp:16,armor:5});
  expect(r.deck.filter(c=>c.cardId===id(65))).toHaveLength(1);
  expect(r.hand.some(c=>c.cardId===id(65))).toBe(false);
 });
 it('Sunlight destroys vampire-family summons; night keeps them intact',()=>{
  const {s,act}=play(57);
  s.players.player.board.fill(null);
  s.timeOfDay='NIGHT';
  const r=dispatchAction(s,act).state;
  expect(r.players.player.board.filter(Boolean)).toHaveLength(6);
  s.timeOfDay='DAY';
  const out=dispatchAction(s,act).state;
  expect(out.players.player.board.filter(Boolean)).toHaveLength(0);
  expect(out.players.player.graveyard.filter(c=>/^dec12-black-06[0-3]|^dec12-black-05[89]/.test(c.cardId))).toHaveLength(6);
 });
 it('blood collector heals and damages only at night, and does not block a legal day cast',()=>{
  const {s,act}=play(10);
  const m=s.players.ai.board[0]!;
  m.health=m.maxHealth=12;
  s.players.player.hero.hp=15;
  s.timeOfDay='DAY';
  expect(dispatchAction(s,act).state.players.player.hero.hp).toBe(15);
  s.timeOfDay='NIGHT';
  const r=dispatchAction(s,{...act,target:{kind:'MINION',instanceId:m.instanceId}}).state;
  expect(r.players.player.hero.hp).toBe(17);
  expect(r.players.ai.board[0]?.health).toBe(10);
 });
});

describe('GLOJO forms and zone tracking',()=>{
 it('plays Eresa in night form with correct art event, canonicalizes deaths and blocks playing the night face directly',()=>{
  const day='dec12-purple-eresa-day',night='dec12-purple-eresa-night';
  const s=createCardPractice(day,22)!;
  s.timeOfDay='NIGHT';
  const r=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:s.players.player.hand[0]!.instanceId,slotIndex:3});
  expect(r.state.players.player.board[3]).toMatchObject({cardId:night,attack:12,health:12});
  expect(r.events.filter(e=>e.type==='MINION_SUMMONED')).toEqual([expect.objectContaining({cardId:night,isToken:false})]);
  const remaining=r.state.players.player.resources.BLACK;
  const m=r.state.players.player.board[3]!;
  resolveDeaths(r.state,[],new Set([m.instanceId]));
  expect(r.state.players.player.graveyard.slice(-1)[0]?.cardId).toBe(day);
  expect(r.state.players.player.resources.BLACK).toBe(remaining+2);
  const trial=createCardPractice(night,22)!;
  expect(()=>dispatchAction(trial,{type:'PLAY_CARD',playerId:'player',instanceId:trial.players.player.hand[0]!.instanceId})).toThrow();
 });
 it('restarts a full Night cycle and never destroys an existing creature merely for casting',()=>{
   const s=createCardPractice('glo-clr-blk-03',220)!;
   s.timeOfDay='NIGHT';s.dayNightTurnsElapsed=9;
   const r=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:s.players.player.hand[0]!.instanceId});
   expect(r.state.timeOfDay).toBe('NIGHT');
   expect(r.state.dayNightTurnsElapsed).toBe(0);
   expect(r.events.some(e=>e.type==='MINION_DIED')).toBe(false);
 });
 it('returns only the right named cards from graveyard and buffs the instances, not the catalog',()=>{
   const {s,act}=play(71);
   const p=s.players.player;
   p.deck=[];
   p.graveyard=[{cardId:id(44),instanceId:'maid-1'},{cardId:id(44),instanceId:'maid-2'},{cardId:id(47),instanceId:'chef'}];
   const r=dispatchAction(s,act).state;
   expect(r.players.player.deck.map(x=>x.instanceId).sort()).toEqual(['maid-1','maid-2']);
   expect(r.players.player.deck.every(x=>x.handAttackBonus===3&&x.handHealthBonus===3)).toBe(true);
   expect(r.players.player.graveyard.map(x=>x.instanceId)).toContain('chef');
   r.players.player.hand.push(r.players.player.deck.pop()!);
   const p2=dispatchAction(r,{type:'PLAY_CARD',playerId:'player',instanceId:r.players.player.hand[0]!.instanceId,slotIndex:3}).state;
   expect(p2.players.player.board[3]).toMatchObject({attack:4,health:5,maxHealth:5});
   expect(getCardDef(id(44))).toMatchObject({attack:1,health:2});
 });
});

it('brings a blood cleaner directly from the owner deck when Bleeding actually triggers',()=>{
 const s=createCardPractice('glo-clr-grn-03',222)!;
 const p=s.players.player;
 p.deck.unshift({instanceId:'cleaner',cardId:id(45)});
 const foe=s.players.ai.board[0]!;
 foe.statuses.bleeding=1;foe.statuses.bleedingDamage=[1];
 const r=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:p.hand[0]!.instanceId});
 expect(r.events.some(e=>e.type==='STATUS_TRIGGERED'&&e.status==='bleeding')).toBe(true);
 expect(r.state.players.player.deck.some(c=>c.instanceId==='cleaner')).toBe(false);
 expect(r.state.players.player.board.some(c=>c?.instanceId==='cleaner')).toBe(true);
 expect(r.state.players.player.hand.some(c=>c.instanceId==='cleaner')).toBe(false);
 expect(p.deck.some(c=>c.instanceId==='cleaner')).toBe(true);
});
