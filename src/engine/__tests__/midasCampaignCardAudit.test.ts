import { describe, expect, it } from 'vitest';
import { createCardPractice } from '../cardPractice';
import { getAllCards } from '../cardRegistry';
import { canPlayCard, getValidTargetsForCard, canActivateAbility, getValidAbilityTargets } from '../validation';
import { dispatchAction, resolveMandatoryChoiceOnTimeout } from '../reducer';
import { MIDAS_MINE_ID } from '../midasCampaignRules';
const cards=getAllCards().filter(c=>c.cardSet==='CAMPAIGN'&&(c.id.startsWith('midas-campaign-')||['dec13-midas-001','dec13-midas-013','dec13-midas-036'].includes(c.id))&&c.collectible&&c.id!==MIDAS_MINE_ID);
describe('Midas campaign card practice',()=>{
 it.each(cards)('plays $id via actual reducer with bounded choices', card=>{
  let s=createCardPractice(card.id,91)!;
  const inHand=s.players.player.hand.find(c=>c.cardId===card.id)!;
  expect(inHand).toBeTruthy();
  const check=canPlayCard(s,'player',inHand.instanceId);
  expect(check.valid,check.reason).toBe(true);
  const target=check.requiresTarget?getValidTargetsForCard(s,'player',inHand.instanceId)[0]:undefined;
  const result=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:inHand.instanceId,...(target?{target}:{})});
  expect(result.events.some(e=>e.type==='CARD_PLAYED'&&e.cardId===card.id)).toBe(true);
  s=result.state;
  for(let i=0;i<8&&(s.pendingBoardKeepChoice||s.pendingDrawHandChoice);i++)s=resolveMandatoryChoiceOnTimeout(s).state;
  expect(s.pendingBoardKeepChoice).toBeUndefined();expect(s.pendingDrawHandChoice).toBeUndefined();
 });
});

describe('Midas campaign activated abilities',()=>{
 it.each(cards.filter(c=>c.activatedAbility))('activates $id in real game state', card=>{
  let s=createCardPractice(card.id,121)!;
  const instanceId=s.players.player.hand.find(c=>c.cardId===card.id)!.instanceId;
  const check=canPlayCard(s,'player',instanceId);
  expect(check.valid,check.reason).toBe(true);
  const target=check.requiresTarget?getValidTargetsForCard(s,'player',instanceId)[0]:undefined;
  s=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId,...(target?{target}:{})}).state;
  const source=card.type==='FIELD'?s.players.player.field:s.players.player.board.find(m=>m?.instanceId===instanceId);
  expect(source).toBeTruthy();
  if(!source)return;
  const ability=card.activatedAbility!;
  const sourceKind=card.type==='FIELD'?'FIELD':'MINION';
  const legal=canActivateAbility(s,'player',sourceKind,source.instanceId,ability.id);
  expect(legal.valid,legal.reason).toBe(true);
  const targetAbility=legal.requiresTarget?getValidAbilityTargets(s,'player',ability,source.instanceId)[0]:undefined;
  s=dispatchAction(s,{type:'ACTIVATE_ABILITY',playerId:'player',sourceKind,instanceId:source.instanceId,abilityId:ability.id,...(targetAbility?{target:targetAbility}:{})}).state;
  for(let i=0;i<8&&(s.pendingBoardKeepChoice||s.pendingDrawHandChoice);i++)s=resolveMandatoryChoiceOnTimeout(s).state;
  expect(s.pendingBoardKeepChoice).toBeUndefined();
  expect(canActivateAbility(s,'player',sourceKind,source.instanceId,ability.id).valid).toBe(false);
 });
});
