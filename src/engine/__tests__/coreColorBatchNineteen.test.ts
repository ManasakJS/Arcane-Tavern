import {describe,it,expect} from 'vitest';
import {createCardPractice} from '../cardPractice';
import {dispatchAction,getCardDef,canCastSoulHarvest,getEffectiveCreatureStats,canPlayCard} from '..';
import {placeMinionInSlot,addCardToGraveyard,resolveDeaths} from '../effects';
import {CARRION_RAT,GRAVE_MIASMA,GRAVE_SKELETON,PUPPETEER,SPIRIT_POT,WRATHBOUND} from '../batchNineteen';
import {projectStateForSeat} from '../../../server/projection';
import {getSoulHarvestProgress,soulHarvestThreshold} from '../soulHarvest';
import type {CardInstance,GameState,PlayerId} from '../types';
const item=(cardId:string,instanceId=cardId):CardInstance=>({cardId,instanceId});
const pet=(s:GameState,side:PlayerId,slot:number,cardId='glo-grn-006',instanceId=side+slot)=>placeMinionInSlot(s,side,getCardDef(cardId),instanceId,slot);
const progress=(c:CardInstance)=>getSoulHarvestProgress(c,soulHarvestThreshold(getCardDef));
const resolve=(s:GameState,...instanceIds:string[])=>dispatchAction(s,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds}).state;
function setup(id:string){
 const s=createCardPractice(id,7)!;
 const p=s.players.player;
 for(const side of Object.values(s.players)){side.board.fill(null);side.deck=[];side.graveyard=[];}
 p.hand=[item(id,'spell')];
 return {s,p,play:(target?:string,slotIndex?:number)=>dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'spell',...(target&&{target:{kind:'MINION',instanceId:target}}),slotIndex}).state};
}
const harvest=(s:GameState,i='spell')=>dispatchAction(s,{type:'CAST_SOUL_HARVEST',playerId:'player',instanceId:i}).state;

describe('Web batch 19: purple grave rites',()=>{
 it('sacrifices an ally and offers a private, strictly lower-cost deck search',()=>{
  const {s,p,play}=setup('ccr-black-033');
  pet(s,'player',2,PUPPETEER,'sacrifice');
  p.deck=[item('glo-grn-006','cheap'),item(PUPPETEER,'equal'),item('dec11-blue-038','expensive')];
  const q=play('sacrifice');
  expect(q.players.player.board[2]?.instanceId).not.toBe('sacrifice');
  expect(q.pendingBoardKeepChoice?.privateCards?.map(c=>c.instanceId)).toEqual(['cheap']);
  expect(projectStateForSeat(q,'ai').pendingBoardKeepChoice?.privateCards).toBeUndefined();
  expect(()=>resolve(q,'equal')).toThrow();
  expect(resolve(q,'cheap').players.player.hand.map(c=>c.instanceId)).toEqual(['cheap']);
 });
 it('Carrion Rat exiles one non-undead creature and recasts twice with fresh souls',()=>{
  const {p,play}=setup(CARRION_RAT);
  p.graveyard=[item(GRAVE_SKELETON,'undead'),item('dec12-black-004','living-purple'),item('glo-grn-006','victim2'),item('dawn_squire','victim3')];
  const q=play();
  expect(()=>resolve(q,'undead')).toThrow();
  let r=resolve(q,'living-purple');
  expect(r.players.player.graveyard.filter(c=>c.cardId===GRAVE_SKELETON)).toHaveLength(4);
  for(let n=0;n<2;n++){
   const onGrave=r.players.player.graveyard.find(c=>c.instanceId==='spell')!;
   expect(progress(onGrave)?.souls).toBe(0);
   expect(canCastSoulHarvest(r,'player','spell')).toBe(false);
   for(let i=0;i<3;i++){
    const m=pet(r,'player',2,'glo-grn-006','new-'+n+'-'+i);m.health=0;
    resolveDeaths(r,[]);
   }
   expect(canCastSoulHarvest(r,'player','spell')).toBe(true);
   r=resolve(harvest(r),'victim'+(n+2));
  }
  const owner=r.players.player;
  expect(owner.graveyard.some(c=>c.instanceId==='spell')).toBe(false);
  expect(owner.exiledCards?.some(c=>c.instanceId==='spell')??false).toBe(false);
  expect(r.permanentExileCount).toBe(4);
 });
 it('Grave Miasma can be cast from hand in Main Phase and reduces only enemy attack',()=>{
  const {s,play}=setup(GRAVE_MIASMA);
  const foe=pet(s,'ai',2);
  pet(s,'player',2);
  s.turnStep='MAIN_1';s.combat=null;
  expect(canPlayCard(s,'player','spell').valid).toBe(true);
  const q=play();
  expect(q.players.ai.board[2]!.attack).toBe(foe.attack);
  expect(q.players.ai.board[2]!.turnAttackReduction?.amount).toBe(1);
  expect(q.players.player.board[2]!.turnAttackReduction).toBeUndefined();
 });
 it('Grave Miasma recasts once in Main Phase at four souls for two mana and reduces enemy attack by two',()=>{
  const {s,p}=setup(GRAVE_MIASMA);
  const foe=pet(s,'ai',2);
  const otherFoe=pet(s,'ai',4);
  s.turnStep='MAIN_2';s.combat=null;
  p.hand=[];addCardToGraveyard(s,'player',item(GRAVE_MIASMA,'spell'),[],false);
  for(let i=0;i<4;i++){
   expect(canCastSoulHarvest(s,'player','spell')).toBe(false);
   pet(s,'player',2,'glo-grn-006','soul-'+i).health=0;
   resolveDeaths(s,[]);
  }
  expect(progress(p.graveyard.find(c=>c.instanceId==='spell')!)?.souls).toBe(4);
  const mana=p.manaPool.BLACK;
  p.manaPool.BLACK=1;
  expect(canCastSoulHarvest(s,'player','spell')).toBe(false);
  p.manaPool.BLACK=mana;
  expect(canCastSoulHarvest(s,'player','spell')).toBe(true);
  const r=harvest(s);
  const reduced=r.players.ai.board[2]!;
  expect(reduced.attack).toBe(foe.attack);
  expect(reduced.turnAttackReduction?.amount).toBe(2);
  expect(r.players.ai.board[4]!.turnAttackReduction?.amount).toBe(2);
  expect(getEffectiveCreatureStats(r,reduced).attack).toBe(Math.max(0,foe.attack-2));
  expect(getEffectiveCreatureStats(r,r.players.ai.board[4]!).attack).toBe(Math.max(0,otherFoe.attack-2));
  expect(r.players.player.manaPool.BLACK).toBe(mana-2);
  expect(r.permanentExileCount).toBe((s.permanentExileCount??0)+1);
  expect(canCastSoulHarvest(r,'player','spell')).toBe(false);
 });
 it('Grave Miasma remains a normal Instant in combat and respects priority',()=>{
  const {s,p,play}=setup(GRAVE_MIASMA);
  const foe=pet(s,'ai',2);
  s.turnStep='COMBAT_TRICKS';s.activePlayer='ai';
  s.combat={attackingPlayer:'ai',defendingPlayer:'player',attackers:[foe.instanceId],blockers:{},blockedSnapshot:{},priorityPlayer:'ai',tricksPassedBy:[]};
  p.graveyard=[{...item(GRAVE_MIASMA,'recast'),soulHarvestSouls:4}];
  expect(canPlayCard(s,'player','spell').valid).toBe(false);
  expect(canCastSoulHarvest(s,'player','recast')).toBe(false);
  s.combat.priorityPlayer='player';
  expect(canPlayCard(s,'player','spell').valid).toBe(true);
  expect(canCastSoulHarvest(s,'player','recast')).toBe(true);
  expect(play().players.ai.board[2]!.turnAttackReduction?.amount).toBe(1);
 });
 it('Spirit Vessel on a normal cast adds souls but does not arm Soul Harvest',()=>{
  const {play}=setup(SPIRIT_POT),q=play(),p=q.players.player;
  expect(p.graveyard.filter(c=>c.cardId===WRATHBOUND)).toHaveLength(4);
  const vessel=p.graveyard.find(c=>c.instanceId==='spell')!;
  vessel.soulHarvestSouls=4;
  expect(progress(vessel)).toBeUndefined();
  expect(canCastSoulHarvest(q,'player','spell')).toBe(false);
 });
 it('buried Spirit Vessel costs printed mana both times and exiles only after the second recast',()=>{
  const {s,p}=setup(SPIRIT_POT);
  p.hand=[];addCardToGraveyard(s,'player',item(SPIRIT_POT,'spell'),[],false);
  p.graveyard[0]!.soulHarvestSouls=4;
  const q=harvest(s);
  const qp=q.players.player,v=qp.graveyard.find(c=>c.instanceId==='spell')!;
  expect(v).toMatchObject({potBuriedWithoutCast:true,soulHarvestRecasts:1});
  expect(progress(v)?.souls).toBe(0);
  v.soulHarvestSouls=4;
  const final=harvest(q);const r=final.players.player;
  expect(r.manaPool.BLACK).toBe(p.manaPool.BLACK-8);
  expect(r.graveyard.filter(c=>c.cardId===WRATHBOUND)).toHaveLength(8);
  expect(final.permanentExileCount).toBe(1);
  expect(r.graveyard.some(c=>c.instanceId==='spell')).toBe(false);
 });
 it('Puppeteer enters with one skeleton and Corpsecraft requires printed costs plus 3 Corpses, once',()=>{
  const {play}=setup(PUPPETEER);const s=play(undefined,3),p=s.players.player;
  expect(p.board.filter(m=>m?.cardId===GRAVE_SKELETON)).toHaveLength(1);
  const h=p.hero.hp;
  p.board[3]!.summoningSickness=false;
  p.resources.BLACK=3;p.graveyard=[item('glo-grn-006','craft')];
  const activate=(q:GameState)=>dispatchAction(q,{type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'MINION',instanceId:'spell',abilityId:'necro-corpsecraft'}).state;
  const q=resolve(activate(s),'craft');
  expect(q.players.player.resources.BLACK).toBe(0);
  expect(q.players.player.hero.hp).toBe(h);
  expect(q.players.player.board.filter(m=>m?.cardId===GRAVE_SKELETON)).toHaveLength(2);
  q.players.player.resources.BLACK=10;q.players.player.graveyard=[item('glo-grn-006','extra')];
  expect(()=>activate(q)).toThrow();
 });
 it('Puppeteer Soul Harvest spends Corpses to summon only a skeleton and exiles the original',()=>{
  const {s,p}=setup(PUPPETEER);p.graveyard=[{...item(PUPPETEER,'source'),soulHarvestSouls:3}];
  p.resources.BLACK=2;expect(canCastSoulHarvest(s,'player','source')).toBe(false);
  p.resources.BLACK=3;
  const final=harvest(s,'source');const q=final.players.player;
  expect(q.manaPool.BLACK).toBe(p.manaPool.BLACK);
  expect(q.resources.BLACK).toBe(0);
  expect(q.board.filter(Boolean).map(m=>m!.cardId)).toEqual([GRAVE_SKELETON]);
  expect(final.permanentExileCount).toBe(1);
  expect(q.graveyard.some(c=>c.instanceId==='source')).toBe(false);
 });
});
