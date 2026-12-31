import {describe,it,expect} from 'vitest';
import {createCardPractice} from '../cardPractice';
import {getCardDef} from '../cardRegistry';
import {instanceManaCost} from '../mana';
import {mergeMidasGold,resolveMidasCampaignEffect,settleMidasCampaignPick} from '../midasCampaign';
import {gainedMidasLetter} from '../midas';
import {midasRebelEffects,isMidasDeckSizeLegal,MIDAS_PACKAGE} from '../midasCampaignRules';
import {placeMinionInSlot} from '../effects';
import {getBoardKeepChoiceBounds} from '../reducer';
const state=()=>createCardPractice('midas-campaign-005',10005)!;
describe('Patch 0.10005 Midas mechanics',()=>{
 it('king counts received physical gold including fusion and letters separately',()=>{
  const s=state(),p=s.players.player;const king=getCardDef('dec13-midas-001'),q={cardId:king.id,instanceId:'king'};p.hand=[0,1,2].map(i=>({cardId:'midas-campaign-aux-71',instanceId:'gold'+i}));
  expect(king.cost).toBe(120);mergeMidasGold(s,'player',[]);expect(instanceManaCost(king,q,s,'player').cost).toBe(102);gainedMidasLetter(s,'player');expect(instanceManaCost(king,q,s,'player').cost).toBe(107);mergeMidasGold(s,'player',[]);expect(instanceManaCost(king,q,s,'player').cost).toBe(107);
 });
 it('requires 50 cards for Midas only and combines independent escape odds',()=>{
  expect(isMidasDeckSizeLegal([...MIDAS_PACKAGE,...Array(37).fill('dawn_squire')])).toBe(false);expect(isMidasDeckSizeLegal([...MIDAS_PACKAGE,...Array(47).fill('dawn_squire')])).toBe(true);expect(midasRebelEffects(28).escapePercent).toBe(90.625);
 });
 it('molten wave selects the highest affordable tier and only top tier grants gold',()=>{
  const s=state(),p=s.players.player;p.board.fill(null);s.players.ai.board.fill(null);p.field={cardId:'dec13-midas-013',instanceId:'castle',ownerId:'player',biome:'CITADEL',tapped:false,activatedUsedThisTurn:false};p.hand=[];p.midasMoltenGold=23;
  const d={...getCardDef('midas-campaign-012'),cost:24};const own=placeMinionInSlot(s,'player',getCardDef('dawn_squire'),'own',0),foe=placeMinionInSlot(s,'ai',getCardDef('dawn_squire'),'foe',0);
  const events:Parameters<typeof resolveMidasCampaignEffect>[7]=[];resolveMidasCampaignEffect(s,'player',d,'wave',12,'CAST',undefined,events,0);expect(p.midasMoltenGold).toBe(3);expect(own.health).toBeLessThanOrEqual(0);expect(foe.health).toBeLessThanOrEqual(0);expect(p.hand).toHaveLength(0);
  p.midasMoltenGold=24;placeMinionInSlot(s,'ai',getCardDef('dawn_squire'),'foe2',0);resolveMidasCampaignEffect(s,'player',d,'wave2',12,'CAST',undefined,[],0);expect(p.midasMoltenGold).toBe(0);expect(p.hand.some(c=>c.cardId==='midas-campaign-aux-72')).toBe(true);
 });
 it('guard selects at least one and cannot exceed five lifetime discards',()=>{
  const s=state(),p=s.players.player,d=getCardDef('midas-campaign-008');p.board.fill(null);const m=placeMinionInSlot(s,'player',d,'guard',0);m.activatedUseCount=4;p.hand=[{cardId:'midas-campaign-aux-70',instanceId:'small'},{cardId:'midas-campaign-aux-71',instanceId:'large'},{cardId:'midas-campaign-aux-72',instanceId:'crate'}];
  resolveMidasCampaignEffect(s,'player',d,m.instanceId,8,'ACTIVATE',undefined,[],0);expect(getBoardKeepChoiceBounds(s,'player')).toEqual({min:1,max:2});settleMidasCampaignPick(s,'player',s.pendingBoardKeepChoice!,['small','large'],[]);expect(m.activatedUseCount).toBe(5);expect(m.attack).toBe(9);expect(m.maxHealth).toBe(11);
 });
});
