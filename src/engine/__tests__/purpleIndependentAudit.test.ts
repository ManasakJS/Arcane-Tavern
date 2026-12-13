import {describe,it,expect} from 'vitest';
import {createMatch,getCardDef} from '..';
import {placeMinionInSlot,applyStatus,cleanupEndOfTurn,resolveEffects} from '../effects';
import {resolveBleedingOnCombatAction,resolveEndOfTurnPoison,resolveStatusEndOfTurn,resolveStartOfTurnStatuses,resolveBurnTick} from '../status';
import type {CardInstance} from '../types';
import {syncEvangelineForms} from '../purpleEvangeline';

function unit(n='001') {
 const {state:s}=createMatch({playerDeckId:'variant_black_manor',aiDeckId:'green_deck',aiDifficulty:'normal',seed:27});
 Object.assign(s,{phase:'PLAYING',activePlayer:'player',turnStep:'MAIN_1',timeOfDay:n==='001'?'NIGHT':'DAY'});
 const m=placeMinionInSlot(s,'player',getCardDef('dec13-purple-'+n),'eva',0);
 return {s,m,t:{kind:'MINION',instanceId:m.instanceId} as const};
}
describe('Independent status audit',()=>{
 it.each([['001',8],['002',4]] as const)('frost %s doubles actual damage only', (n, damage) => {
  const {s,m,t}=unit(n); const e:Parameters<typeof applyStatus>[5]=[];
  const hp=m.health;
  applyStatus(s,'ai',t,'wet',2,e);
  applyStatus(s,'ai',t,'freeze',2,e);
  resolveStatusEndOfTurn(s,'ai',e);expect(m.statuses.freeze).toBe(2);
  resolveStatusEndOfTurn(s,'player',e);
  expect(m.statuses.freeze).toBe(1);
  expect(m.statuses.wet).toBe(0);
  expect(m.health).toBe(hp-damage);
  resolveStatusEndOfTurn(s,'player',e);
  expect(m.health).toBe(hp-damage);
 });
 it.each([['001',2],['002',1]] as const)('bleeding and laceration %s each trigger the expected damage', (n,k) => {
  const {s,m,t}=unit(n); const hp=m.health;
  m.statuses.bleeding=2;m.statuses.bleedingDamage=[1,2];
  resolveBleedingOnCombatAction(s,m,[]);
  expect(m.health).toBe(hp-3*k);expect(m.statuses.bleeding).toBe(0);
  applyStatus(s,'ai',t,'laceration',2,[]);
  resolveStartOfTurnStatuses(s,'player',[]);
  expect(m.health).toBe(hp-5*k);expect(m.statuses.laceration).toBe(0);
 });
 it('existing burn and poison from the human form cannot harm the vampire; poison does resume in human form',()=>{
  const {s,m,t}=unit('002');
  applyStatus(s,'ai',t,'burn',1,[]);
  applyStatus(s,'ai',t,'poison',2,[]);
  expect(m.statuses.burn).toBe(1);expect(m.statuses.poison).toBe(2);
  s.timeOfDay='NIGHT';syncEvangelineForms(s);
  const hp=m.health;
  resolveBurnTick(s,'player',18000,[]);
  expect(m.health).toBe(hp);
  expect(resolveEndOfTurnPoison(s,'player',[]).size).toBe(0);
  expect(m.statuses.poison).toBe(2);
  s.timeOfDay='DAY';syncEvangelineForms(s);
  expect(resolveEndOfTurnPoison(s,'player',[]).size).toBe(0);
  expect(m.statuses.poison).toBe(1);
 });
 it('temporary Night flips same Evangeline instance and removes only Valerian sunlight; restoration restores both',()=>{
  const {s,m}=unit('002');
  const p=placeMinionInSlot(s,'player',getCardDef('dec12-black-086'),'val',1);
  applyStatus(s,'ai',{kind:'MINION',instanceId:p.instanceId},'burn',1,[]);
  expect(p.statuses.burn).toBe(4);
  const spell=getCardDef('dec13-purple-025');
  resolveEffects(s,'player',spell,'night',undefined,[]);
  expect(m.cardId).toBe('dec13-purple-001');expect(m.health).toBe(20);
  expect(p.statuses.burn).toBe(1);
  cleanupEndOfTurn(s,[],'player');
  expect(m.cardId).toBe('dec13-purple-002');expect(m.health).toBe(10);
  expect(p.statuses.burn).toBe(4);
 });
});
describe('Additional exact card outcomes',()=>{
 it.each([['026',20,2],['027',15,2],['030',15,4]] as const)('%s threshold follows owner HP, regardless of opponent HP',async(n,k,delta)=>{
  const {getEffectiveCreatureStats}=await import('..');
  const {s,m}=unit(n); const own=s.players.player;
  s.players.ai.hero.hp=1;own.hero.hp=k+1;
  expect(getEffectiveCreatureStats(s,m)).toMatchObject({attack:m.baseAttack,maxHealth:m.baseHealth});
  own.hero.hp=k;
  expect(getEffectiveCreatureStats(s,m)).toMatchObject({attack:m.baseAttack+delta,maxHealth:m.baseHealth+delta});
  if(n==='026')expect(getEffectiveCreatureStats(s,m).keywords).toContain('UNTIRING');
  own.hero.hp=k+1;
  expect(getEffectiveCreatureStats(s,m)).toMatchObject({attack:m.baseAttack,maxHealth:m.baseHealth});
  if(n==='026')expect(getEffectiveCreatureStats(s,m).keywords).not.toContain('UNTIRING');
 });
 it('wardrobe ETB and meal-service Final Trigger each reduce Evangeline by one',async()=>{
  const {withInstanceManaCost,dispatchAction}=await import('..');
  const {resolveDeaths}=await import('../effects');
  const {s}=unit();
  const p=s.players.player, wife:CardInstance={cardId:'dec13-purple-001',instanceId:'next-eva'}, ward={cardId:'dec13-purple-006',instanceId:'ward'};
  p.hand=[wife,ward];p.manaPool.BLACK=40;
  const def=getCardDef(wife.cardId), base=withInstanceManaCost(def,wife,s,'player').cost;
  const next=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:ward.instanceId,slotIndex:1}).state;
  expect(next.players.player.evangelineMaidDiscount).toBe(1);
  expect(withInstanceManaCost(def,wife,next,'player').cost).toBe(base);
  const meal=placeMinionInSlot(next,'player',getCardDef('dec13-purple-007'),'meal',2);
  resolveDeaths(next,[],new Set([meal.instanceId]));
  expect(next.players.player.evangelineMaidDiscount).toBe(2);
  expect(withInstanceManaCost(def,wife,next,'player').cost).toBe(base-2);
 });
 it('risky healing at 1 HP should lose the match and is not a damage payment',async()=>{
  const {dispatchAction}=await import('..');
  const {s}=unit();const p=s.players.player;
  p.hero.hp=1;
  p.manaPool.BLACK=40;
  p.hand=[{cardId:'dec13-purple-031',instanceId:'risk'}];
  const next=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'risk'});
  expect(next.state.players.player.hero.hp).toBe(0);
  expect(next.state.phase).toBe('GAME_OVER');
  expect(next.events.some(e=>e.type==='DAMAGE_DEALT')).toBe(false);
 });
});
it('doubles Forest Reclaims status-path healing too',async()=>{
 const {awardForestReclaimLethal}=await import('../status');
 const {dispatchAction}=await import('..');
 const {s}=unit();const p=s.players.player;
 p.hero.hp=15;p.manaPool.BLACK=40;p.hand=[{cardId:'dec13-purple-031',instanceId:'risk'}];
 const next=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'risk'}).state;
 expect(next.players.player.hero.hp).toBe(7);
 awardForestReclaimLethal(next,'player',[]);
 expect(next.players.player.hero.hp).toBe(9);
});
describe('Independent zone and buff cases',()=>{
 const maid='dec12-black-044', val='dec12-black-086';
 const play=(s:ReturnType<typeof unit>['s'],n:string,t?:{kind:'MINION',instanceId:string})=>{
  const p=s.players.player;
  p.manaPool.BLACK=40;
  p.hand.push({cardId:'dec13-purple-'+n,instanceId:'spell'});
  return {p, id:'dec13-purple-'+n, t};
 };
 it('maids meeting exiles four per own non-board zone, not their fifth or enemy maids',async()=>{
  const {dispatchAction}=await import('..');
  const {s}=unit();
  const {p}=play(s,'005');
  for(const zone of ['hand','deck','graveyard'] as const){
   p[zone]=[];p[zone].push(...Array.from({length:5},(_,i)=>({cardId:maid,instanceId:zone+i})));
   s.players.ai[zone].push({cardId:maid,instanceId:'foe'+zone});
  }
  p.hand.push({cardId:"dec13-purple-005",instanceId:"spell"});
  placeMinionInSlot(s,'player',getCardDef(maid),'boardMaid',1);
  const r=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'spell'}).state;
  expect(r.players.player.exiledCards?.filter(c=>c.cardId===maid)).toHaveLength(12);
  expect(r.players.player.board[1]?.instanceId).toBe('boardMaid');
  for(const zone of ['hand','deck','graveyard'] as const){
   expect(r.players.player[zone].filter(c=>c.cardId===maid)).toHaveLength(1);
   expect(r.players.ai[zone].some(c=>c.instanceId==='foe'+zone)).toBe(true);
  }
 });
 it('permanent dress buff requires a friendly Manor-named creature',async()=>{
  const {dispatchAction,getValidTargetsForCard,getEffectiveCreatureStats}=await import('..');
  const {s}=unit();
  const target={kind:'MINION',instanceId:'ally'} as const;
  play(s,'008',target);
  const ally=placeMinionInSlot(s,'player',getCardDef(maid),target.instanceId,1);
  placeMinionInSlot(s,'player',getCardDef('dawn_squire'),'wrong-name',2);
  placeMinionInSlot(s,'ai',getCardDef(maid),'enemy-name',0);
  expect(getValidTargetsForCard(s,'player','spell')).toEqual([target]);
  const r=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'spell',target}).state;
  cleanupEndOfTurn(r,[],'player');
  expect(getEffectiveCreatureStats(r,r.players.player.board[1]!)).toMatchObject({
   attack:ally.attack+3,maxHealth:ally.maxHealth+3,keywords:expect.arrayContaining(['INFLICT_BLEED'])});
 });
 it('Black Rose Cemetery independently moves the specified IDs and changes only own Evangeline cost',async()=>{
  const {dispatchAction,withInstanceManaCost}=await import('..');
  const {s}=unit();s.players.player.hand=[];const {p}=play(s,'014');
  const wife:CardInstance={cardId:'dec13-purple-001',instanceId:'wife'};
  p.deck=[{cardId:maid,instanceId:'special-maid'},wife];p.graveyard=[{cardId:val,instanceId:'special-val'}];
  const graveRes=p.resources.BLACK;
  const r=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'spell'}).state;
  const rp=r.players.player;
  expect(rp.deck.some(c=>c.instanceId==='special-val')).toBe(true);
  expect(rp.graveyard.some(c=>c.instanceId==='special-maid')).toBe(true);
  expect(rp.resources.BLACK).toBe(graveRes+2);
  expect(rp.evangelineCostTurns).toEqual([10]);expect(r.players.ai.evangelineCostTurns).toBeUndefined();
  expect(withInstanceManaCost(getCardDef(wife.cardId),wife,r,'player').cost).toBe(60);
 });
 it('Draw Blood hits only own hero and bypasses armor',async()=>{
  const {dispatchAction}=await import('..');
  const {s}=unit(),{p}=play(s,'022');
  p.hero.armor=10;
  const result=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'spell'});
  expect(result.state.players.player.hero).toMatchObject({hp:36,armor:10});
  expect(result.state.players.ai.hero.hp).toBe(40);
  expect(result.events.filter(e=>e.type==='DAMAGE_DEALT')).toHaveLength(1);
 });
});

it('Bloodstained Grin checks death once at end of turn; phasing cannot carry its temporary buff or mark',async()=>{
 const {phaseCreature,returnPhasedCreatures}=await import('../effects');
 const {s,m,t}=unit('027');
 const baseAtk=m.attack,baseHp=m.maxHealth;
 const spell=getCardDef('dec13-purple-032');
 resolveEffects(s,'player',spell,'grin',t,[]);
 expect(m.attack).toBe(baseAtk+5);
 phaseCreature(s,m.instanceId,[],{returnAt:'END'});
 const events:Parameters<typeof cleanupEndOfTurn>[1]=[];
 cleanupEndOfTurn(s,events,'player');
 returnPhasedCreatures(s,'player',events,'END');
 expect(m.purpleGrinDeathTurn).toBeUndefined();
 expect([m.attack,m.maxHealth]).toEqual([baseAtk,baseHp]);
 expect(s.players.player.board.some(c=>c?.instanceId===m.instanceId)).toBe(true);
});
