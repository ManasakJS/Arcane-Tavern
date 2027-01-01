import {describe,it,expect} from 'vitest';
import { createMatch,dispatchAction } from '../reducer';
import { findCardDef,getAllCards,getCardDef,getDeckPreset } from '../cardRegistry';
import { placeMinionInSlot,resolveDeaths,exileCreature } from '../effects';
import { canPlayCard,canActivateAbility } from '../validation';
import { getEffectiveCreatureStats } from '../positioning';
import { validateDeckSubmission } from '../../../server/deckValidator';
import { projectStateForSeat } from '../../../server/projection';
import { tofuCardId,TOFU_POT_ID,TOFU_KITCHEN_ID,tofuPoints } from '../tofuCampaignRules';
import { advanceTofuTurn,settleTofuCampaign } from '../tofuCampaign';
import type { GameState } from '../types';
function game(){const s=createMatch({playerDeckId:'variant_white_tofu',aiDeckId:'variant_white_tofu',aiDifficulty:'normal',seed:33}).state;
 Object.assign(s,{phase:'PLAYING',activePlayer:'player',turnStep:'MAIN_1',turnNumber:3});
 for(const p of Object.values(s.players)){p.hand=[];p.manaPool.WHITE=40;p.maxManaPool.WHITE=40;}
 return s;
}
function hand(s:GameState,row:number,id='card'){s.players.player.hand.push({instanceId:id,cardId:tofuCardId(row)});}
function play(s:GameState,row:number,id='card',slotIndex?:number){hand(s,row,id);return dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:id,slotIndex}).state;}
function kitchen(s:GameState){return play(s,9,'kitchen');}
function activate(s:GameState){return dispatchAction(s,{type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'FIELD',instanceId:'kitchen',abilityId:getCardDef(TOFU_KITCHEN_ID).activatedAbility!.id}).state;}
describe('Tofu campaign game and Ranked entry points',()=>{
 it('has precisely 48 playable definitions and 32 generated cards, without old IDs',()=>{
  const cards=getAllCards().filter(c=>c.tofuCampaignRow);
  expect(cards.length).toBe(80);expect(cards.filter(c=>c.collectible)).toHaveLength(48);expect(cards.filter(c=>!c.collectible)).toHaveLength(32);
  expect(new Set(cards.map(c=>c.id)).size).toBe(80);
  expect(cards.filter(c=>c.collectible&&c.rarity==='LEGENDARY')).toHaveLength(4);
  for(const n of [2,4,5,6,8,9,10,11,12,15,16,25,26,27,28])expect(findCardDef('dec13-eden-'+String(n).padStart(3,'0'))).toBeUndefined();
  expect(validateDeckSubmission({deckId:'variant_white_tofu'}).cardIds).toHaveLength(40);
  expect(getDeckPreset('variant_white_tofu').cardIds).toContain(TOFU_POT_ID);
 });
 it('installs one starting pot per owner outside hand and deck',()=>{
  const s=game();for(const p of Object.values(s.players)){expect(p.altars?.filter(a=>a?.cardId===TOFU_POT_ID)).toHaveLength(1);expect(p.deck.some(c=>c.cardId===TOFU_POT_ID)).toBe(false);expect(tofuPoints(p)).toBe(0);}
 });
 it('counts permanent zone exits once and diverts deaths from graveyard',()=>{
  const s=game(),p=s.players.player;const m=placeMinionInSlot(s,'player',getCardDef(tofuCardId(71)),'tofu1',0);
  resolveDeaths(s,[],new Set([m.instanceId]));expect(tofuPoints(p)).toBe(1);expect(p.graveyard.some(c=>c.instanceId==='tofu1')).toBe(false);
  const second=placeMinionInSlot(s,'player',getCardDef(tofuCardId(72)),'tofu2',0);exileCreature(s,second.instanceId,[]);expect(tofuPoints(p)).toBe(2);expect(tofuPoints(s.players.ai)).toBe(0);
 });
 it('charges 60 points for Legendary Tofu and rejects an insufficient cast',()=>{
  let s=game();s.players.player.tofuRestPoints=59;hand(s,8,'legend');
  expect(canPlayCard(s,'player','legend').valid).toBe(false);
  s.players.player.tofuRestPoints=120;s=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'legend',slotIndex:3}).state;
  expect(tofuPoints(s.players.player)).toBe(60);const m=s.players.player.board[3]!;expect(getEffectiveCreatureStats(s,m)).toMatchObject({attack:14,maxHealth:15});
 });
 it('Cook chooses real distinct hand ingredients; cancel and malformed input cannot consume them',()=>{
  let s=kitchen(game()); hand(s,71,'a');hand(s,72,'b');hand(s,86,'menu');hand(s,39,'food');
  expect(canActivateAbility(s,'player','FIELD','kitchen',getCardDef(TOFU_KITCHEN_ID).activatedAbility!.id).valid).toBe(true);
  s=activate(s);expect(s.pendingBoardKeepChoice?.tofuPick).toBe('COOK');expect(s.pendingBoardKeepChoice?.privateCards?.map(c=>c.instanceId)).not.toContain('menu');
  expect(()=>dispatchAction(s,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:['a']})).toThrow();
  s=dispatchAction(s,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:[]}).state;
  expect(s.players.player.hand).toHaveLength(4);expect(s.players.player.field?.tapped).toBe(false);
  s=activate(s);s=dispatchAction(s,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:['a','b']}).state;
  expect(s.players.player.tofuCookDueTurn).toBe(4);expect(s.players.player.hand.map(c=>c.instanceId)).toEqual(['menu','food']);
  expect(projectStateForSeat(s,'ai').players.ai.tofuCookJob).toBeUndefined();
  s.players.player.field=null;s.turnNumber=4;advanceTofuTurn(s,'ai',[]);
  expect(s.players.player.tofuCookJob).toBeUndefined();expect(s.players.player.tofuCookReport?.menus).toHaveLength(1);
  expect(s.players.player.hand.length).toBeGreaterThanOrEqual(3);
 });
 it('free Cook pan asks the owner to select one to four board tofu rather than auto-exiling them',()=>{
  const s=game();s.players.player.hero.hp=20;
  placeMinionInSlot(s,'player',getCardDef(tofuCardId(71)),'tofu-pan-a',0);
  placeMinionInSlot(s,'player',getCardDef(tofuCardId(72)),'tofu-pan-b',1);
  s.players.player.tofuPendingPan=1;settleTofuCampaign(s,[]);
  expect(s.pendingBoardKeepChoice?.tofuPick).toBe('PAN');expect(s.players.player.board[0]?.instanceId).toBe('tofu-pan-a');
  const next=dispatchAction(s,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:['tofu-pan-b']}).state;
  expect(next.players.player.board[0]?.instanceId).toBe('tofu-pan-a');
  expect(next.players.player.board[1]).toBeNull();expect(next.players.player.hero.hp).toBe(23);
 });
 it('heavenly chef summons two tofu normally and three in the kitchen without charging Light',()=>{
  for(const withKitchen of [false,true]){
   const s=withKitchen?kitchen(game()):game(),p=s.players.player;
   const c=placeMinionInSlot(s,'player',getCardDef(tofuCardId(77)),'chef',3);c.summoningSickness=false;
   p.resources.WHITE=0;
   const next=dispatchAction(s,{type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'MINION',instanceId:'chef',abilityId:getCardDef(tofuCardId(77)).activatedAbility!.id}).state;
   expect(next.players.player.board.filter(x=>x?.cardId===tofuCardId(71))).toHaveLength(withKitchen?3:2);
   expect(next.players.player.resources.WHITE).toBe(0);
  }
 });
 it('keeps points and a single overflow resolution bounded when crossing 120',()=>{
  const s=game();s.players.player.tofuRestPoints=120;settleTofuCampaign(s,[]);expect(tofuPoints(s.players.player)).toBeLessThan(120);
 });
 it('stock altar lasts three owner starts, not the opposite turn',()=>{
  let s=play(game(),60,'stock');const a=()=>s.players.player.altars?.find(a=>a?.cardId===tofuCardId(60));expect(a()?.remaining).toBe(3);
  advanceTofuTurn(s,'ai',[]);expect(a()?.remaining).toBe(3);
  advanceTofuTurn(s,'player',[]);expect(a()?.remaining).toBe(2);expect(s.players.player.hand.length).toBe(2);
 });
});

describe('all 80 card practice entry points',()=>{
 it('validates and plays every castable card in a tailored practice fixture',async()=>{
   const {buildCardScenario}=await import('../cardPractice');
   const {getValidTargetsForCard}=await import('../validation');
   for(const d of getAllCards().filter(d=>d.tofuCampaignRow)){
     const r=d.tofuCampaignRow!,s=buildCardScenario(d,97),p=s.players.player;
     if(r===10){expect(p.altars?.some(a=>a?.cardId===d.id),d.id).toBe(true);continue;}
     const card=p.hand.find(c=>c.cardId===d.id)!;expect(card,d.id).toBeDefined();
     if(d.food&&[35,36,37,38,64,65,66,67,68].includes(r)){expect(canPlayCard(s,'player',card.instanceId).valid,d.id).toBe(false);expect(p.field?.cardId,d.id).toBe(TOFU_KITCHEN_ID);continue;}
     expect(canPlayCard(s,'player',card.instanceId).valid,d.id).toBe(true);
     const target=getValidTargetsForCard(s,'player',card.instanceId)[0];
     const result=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:card.instanceId,...(d.type==='CREATURE'?{slotIndex:2}:{}),...(d.targetRequirement!=='NONE'&&target?{target}:{})});
     expect(result.events.some(e=>e.type==='CARD_PLAYED'&&e.cardId===d.id),d.id).toBe(true);
   }
 });
});
