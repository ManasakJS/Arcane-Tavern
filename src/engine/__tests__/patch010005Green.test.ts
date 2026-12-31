import {describe,it,expect} from 'vitest';
import {getCardDef} from '../cardRegistry';
import {createCardPractice} from '../cardPractice';
import {placeAltar,placeMinionInSlot,resolveDeaths,resolveEffects,advanceAltarOwnerTurn} from '../effects';
import {canopyFieldLimit} from '../batchEighteen';
const state=()=>createCardPractice('ccr-green-074',10005)!;
describe('Patch 0.10005 green and supply',()=>{
 it('changes harvest to an independent altar and counts allied deaths only',()=>{
  const s=state(),p=s.players.player; p.board.fill(null);s.players.ai.board.fill(null);p.altars=[null,null,null];p.hand=[];p.resources.GREEN=0;
  expect(getCardDef('ccr-green-074')).toMatchObject({type:'ALTAR',cost:3});
  placeAltar(p,{cardId:'ccr-green-074',instanceId:'harvest'});
  for(let i=0;i<3;i++){const m=placeMinionInSlot(s,'ai',getCardDef('grove_botanist'),'enemy'+i,i);m.health=0;}
  resolveDeaths(s,[]);expect(p.altars[0]?.harvestGreenDeathRemainder??0).toBe(0);
  for(let i=0;i<3;i++){const m=placeMinionInSlot(s,'player',getCardDef('grove_botanist'),'own'+i,i);m.health=0;}
  const prior=p.resources.GREEN;resolveDeaths(s,[]);expect(p.hand.some(c=>getCardDef(c.cardId).food)).toBe(true);expect(p.resources.GREEN-prior).toBeGreaterThanOrEqual(3);
 });
 it('canopy uses 1 resource and caps at five uses',()=>{
  const d=getCardDef('emerald_canopy_field');expect(d.activatedAbility?.graveResourceCost?.amount).toBe(1);
  const f={cardId:d.id,instanceId:'canopy',ownerId:'player' as const,biome:'FOREST' as const,tapped:false,activatedUsedThisTurn:false};
  for(const [n,cap] of [[0,2],[7,3],[14,4],[21,5],[99,5]])expect(canopyFieldLimit({...f,canopyInfection:n},2)).toBe(cap);
 });
 it('turtle has Titan and draws normally when no field remains',()=>{
  const s=state(),p=s.players.player;const d=getCardDef('dec13-green-001');expect(d.keywords).toContain('TITAN');p.deck=[{cardId:'grove_botanist',instanceId:'draw'}];p.hand=[];
  resolveEffects(s,'player',d,'turtle',undefined,[]);expect(p.hand.some(c=>c.instanceId==='draw')).toBe(true);
 });
 it('supply route earns now and three owner turns, then leaves altar',()=>{
  const s=state(),p=s.players.player; p.altars=[null,null,null];p.resources.YELLOW=0;
  const d=getCardDef('ccr-yellow-035');expect(d.type).toBe('ALTAR');placeAltar(p,{cardId:d.id,instanceId:'supply'},{remaining:3});resolveEffects(s,'player',d,'supply',undefined,[]);expect(p.resources.YELLOW).toBe(2);
  for(let i=0;i<3;i++)advanceAltarOwnerTurn(s,'player',[]);
  expect(p.altars[0]).toBeNull();expect(p.resources.YELLOW).toBeGreaterThanOrEqual(8);expect(p.graveyard.some(c=>c.instanceId==='supply')).toBe(true);
 });
});
