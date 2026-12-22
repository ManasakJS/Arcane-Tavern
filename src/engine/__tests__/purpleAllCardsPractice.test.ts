import {awardForestReclaimLethal} from '../status';
import {describe,it,expect} from 'vitest';
import { buildLegacyCardScenario as createCardPractice } from './legacyCardScenario';
import {canActivateAbility,canPlayCard,dispatchAction,getAllCards,getCardDef,getValidTargetsForCard} from '..';
import {placeMinionInSlot,resolveDeaths} from '../effects';
import {projectStateForSeat,projectEventsForSeat} from '../../../server/projection';
import type {CardDefinition,GameState} from '../types';

const old=['dec12-black-051','dec12-black-077','dec12-black-086'];
const cards=getAllCards().filter(c=>c.id.startsWith('dec13-purple-')||old.includes(c.id));
const prince='dec12-black-086', maid='dec12-black-044', wife='dec13-purple-001', evaMaid='dec13-purple-003';
function setup(card:CardDefinition):GameState{
  const state=createCardPractice(card.id,812)!;
  const own=state.players.player, enemy=state.players.ai;
  const add=(cardId:string,instanceId:string)=>({cardId,instanceId});
  own.board.fill(null);enemy.board.fill(null);
  placeMinionInSlot(state,'player',getCardDef(maid),'practice-maid',0);
  placeMinionInSlot(state,'ai',getCardDef('dec13-purple-026'),'practice-enemy',0);
  placeMinionInSlot(state,'ai',getCardDef(prince),'practice-enemy-legend',1);
  own.manaPool.BLACK=40;own.maxManaPool.BLACK=40;
  own.hero.hp=card.id==='dec13-purple-018'?9:card.id==='dec13-purple-031'?15:card.id==='dec13-purple-032'?14:29;
  if(card.id===wife||card.id==='dec13-purple-035')state.timeOfDay='NIGHT';
  if(card.id!==wife)own.deck.unshift(add(wife,'practice-wife'));
  own.deck.unshift(add(evaMaid,'practice-eva-deck'),add(maid,'practice-maid-deck'));
  own.graveyard.unshift(add(evaMaid,'practice-eva-grave'),add(maid,'practice-maid-grave'));
  enemy.graveyard.unshift(add(evaMaid,'practice-enemy-grave'));
  own.hand.push(add(maid,'practice-maid-hand'));
  if(card.id==='dec13-purple-013')own.deck.push(add(prince,'practice-prince-deck'));
  if(card.id==='dec13-purple-014')own.graveyard.push(add(prince,'practice-prince-grave'));
  if(card.id==='dec13-purple-037'||card.id==='dec13-purple-038')placeMinionInSlot(state,'player',getCardDef(prince),'practice-prince',1);
  return state;
}
describe('Purple Manor release audit: coverage matrix',()=>{
  it('audits exactly the 38 new cards/forms and 3 revised cards, with three noncollectible generated/form entries',()=>{
    expect(cards).toHaveLength(41);
    expect(cards.filter(c=>!c.collectible && !c.retired).map(c=>c.id).sort()).toEqual(['dec13-purple-002','dec13-purple-008','dec13-purple-011']);
  });
  it.each(cards.filter(c=>c.collectible))('$id: validates printed tags and executes the legal card in the practice reducer', card=>{
    const s=setup(card);
    const inHand=s.players.player.hand.find(c=>c.cardId===card.id)!;
    const action={type:'PLAY_CARD',playerId:'player',instanceId:inHand.instanceId} as const;
    const xValue=card.graveyardCardX?3:undefined;
    const check=canPlayCard(s,'player',inHand.instanceId,xValue);
    expect(check.valid,check.reason).toBe(true);
    const target=check.requiresTarget?getValidTargetsForCard(s,'player',inHand.instanceId)[0]:undefined;
    if(check.requiresTarget) expect(target).toBeTruthy();
    const result=dispatchAction(s,{...action,...target&&{target},...xValue&&{xValue}});
    expect(result.events).toContainEqual(expect.objectContaining({type:'CARD_PLAYED',cardId:card.id}));
    const p=result.state.players.player, foe=projectStateForSeat(result.state,'ai');
    if(card.keywords.includes('ETB'))expect(result.events).toContainEqual(expect.objectContaining({type:'BATTLECRY_TRIGGERED',cardId:card.id}));
    if(card.keywords.includes('FINAL_TRIGGER')){
      expect(Boolean(card.finalTrigger?.length||card.finalTriggerExilesSelf)).toBe(true);
      const final:Parameters<typeof resolveDeaths>[1]=[];
      resolveDeaths(result.state,final,new Set([inHand.instanceId]));
      expect(final).toContainEqual(expect.objectContaining({type:'FINAL_TRIGGER_FIRED',sourceInstanceId:inHand.instanceId}));
      if(card.finalTriggerExilesSelf)expect(p.exiledCards?.some(c=>c.instanceId===inHand.instanceId)).toBe(true);
    }
    if(card.type==='CREATURE'&&!card.keywords.includes('FINAL_TRIGGER')){
      const summoned=p.board.find(c=>c?.instanceId===inHand.instanceId);
      expect(summoned).toBeTruthy();
      if(card.id!==prince) {
        expect(summoned?.baseAttack).toBe(card.attack);
        expect(summoned?.baseHealth).toBe(card.health);
      }
    }
    expect(foe.players.ai.hand.every(c=>c.cardId==='hidden_card')).toBe(true);
    const mirrored=projectEventsForSeat(result.events,'ai');
    expect(mirrored.some(e=>e.type==='CARD_PLAYED'&&e.playerId==='ai'&&e.cardId===card.id)).toBe(true);
    if(card.activatedAbility){
      const sourceKind=card.type==='FIELD'?'FIELD':'MINION';
      const creature=p.board.find(c=>c?.instanceId===inHand.instanceId);
      if(creature)creature.summoningSickness=false;
      const ac=canActivateAbility(result.state,'player',sourceKind,inHand.instanceId,card.activatedAbility.id);
      expect(ac.valid,ac.reason).toBe(true);
      const fired=dispatchAction(result.state,{type:'ACTIVATE_ABILITY',playerId:'player',sourceKind,instanceId:inHand.instanceId,abilityId:card.activatedAbility.id});
      if(card.activatedAbility.tapSelf) {
        const fp=fired.state.players.player;
        expect(sourceKind==='FIELD'?fp.field?.tapped:fp.board.find(c=>c?.instanceId===inHand.instanceId)?.tapped).toBe(true);
      }
      if(card.id==='dec13-purple-009'){
        expect(fired.state.pendingBoardKeepChoice?.eligibleInstanceIds).toHaveLength(4);
        const picked=dispatchAction(fired.state,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:['eva-dish-085']});
        expect(picked.state.players.player.hand.some(c=>c.cardId==='dec12-black-085')).toBe(true);
      }
    }
  });
  it('the doubled-healing status applies to Forest Reclaim without doubling its Fertilizer',()=>{
    const state=setup(getCardDef('dec13-purple-031'));
    const {state:r}=dispatchAction(state,{type:'PLAY_CARD',playerId:'player',instanceId:state.players.player.hand[0].instanceId});
    const before=r.players.player.resources.GREEN;
    expect(r.players.player.hero.hp).toBe(7);
    awardForestReclaimLethal(r,'player',[]);
    expect(r.players.player.hero.hp).toBe(9);
    expect(r.players.player.resources.GREEN).toBe(before+2);
  });
  it('special entries: human disguise cannot be cast, Blood Avatar is summoned through the field and triggers when it dies',()=>{
    const human=setup(getCardDef('dec13-purple-002'));
    expect(canPlayCard(human,'player',human.players.player.hand[0].instanceId).valid).toBe(false);
    const chamber=setup(getCardDef('dec13-purple-010'));
    const card=chamber.players.player.hand[0];
    const placed=dispatchAction(chamber,{type:'PLAY_CARD',playerId:'player',instanceId:card.instanceId}).state;
    const fired=dispatchAction(placed,{type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'FIELD',instanceId:card.instanceId,abilityId:'evangeline-chamber'}).state;
    const clones=fired.players.player.board.filter(c=>c?.cardId==='dec13-purple-011');
    expect(clones).toHaveLength(2);
    expect(clones[0]?.keywords.filter(k=>!['ETB','FINAL_TRIGGER'].includes(k))).toHaveLength(1);
    const hp=fired.players.player.hero.hp;
    resolveDeaths(fired,[],new Set([clones[0]!.instanceId]));
    expect(fired.players.player.hero.hp).toBe(hp-4);
  });
});
