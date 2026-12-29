import {describe,it,expect} from 'vitest';
import {createCardPractice} from '../cardPractice';
import {getCardDef,getCollectibleCards} from '../cardRegistry';
import {computeNextAiAction} from '../ai';
import {dispatchAction,resolveMandatoryChoiceOnTimeout} from '../reducer';
import {mirror,unmirror} from '../botPerspective';
import {placeMinionInSlot} from '../effects';
import {masterCardKeepValue} from '../masterChoices';
import {orderKind} from '../refreshChoices';
import {salvageCandidates} from '../salvage';
import type {GameState,AiDifficulty} from '../types';
const tiers:AiDifficulty[]=['normal','hard','master','nightmare'];
function blank(){
 const s=createCardPractice('gbr-v2-red-034',42)!;
 s.activePlayer='ai';s.turnStep='MAIN_1';s.combat=null;
 for(const p of Object.values(s.players)){p.board.fill(null);p.hand=[];p.deck=[];p.graveyard=[];p.field=null;p.altars=[null,null,null];p.hero.hp=40;for(const k of Object.keys(p.manaPool) as (keyof typeof p.manaPool)[]){p.manaPool[k]=40;p.maxManaPool[k]=40;}}
 return s;
}
const settings={worlds:1,maxCandidates:3,maxRolloutSteps:3,maxTotalNodes:12};
const choose=(s:GameState,d:AiDifficulty)=>computeNextAiAction(s,d,undefined,settings);
describe('Bot audit Patch 0.10002',()=>{
 it.each(tiers)('%s picks at most one creature and one spell from publicly revealed deck candidates',d=>{
   const s=blank();const p=s.players.ai;
   p.deck=[{instanceId:'u1',cardId:'glo-ctl-yel-05'},{instanceId:'u2',cardId:'gray-v2-127'},{instanceId:'u3',cardId:'ccr-yellow-106'},{instanceId:'u4',cardId:'glo-yel-001'}];
   s.pendingBoardKeepChoice={casterId:'ai',playerId:'ai',sourceInstanceId:'cast',casterCardId:'ccr-yellow-107',outcome:'DECK_SPLIT',limit:2,privateCards:[...p.deck]};
   const a=choose(s,d);expect(a?.type).toBe('RESOLVE_BOARD_KEEP_CHOICE');
   if(a?.type!=='RESOLVE_BOARD_KEEP_CHOICE')throw Error('no choice');
   const picked=p.deck.filter(c=>a.instanceIds.includes(c.instanceId));expect(new Set(picked.map(orderKind)).size).toBe(picked.length);
   expect(dispatchAction(s,a).state.pendingBoardKeepChoice).toBeUndefined();
   expect(()=>resolveMandatoryChoiceOnTimeout(s)).not.toThrow();
 });
 it('mirrors public Salvage, solar, abyssal and queued MYR prompt ownership consistently',()=>{
   const s=blank();
   const m=placeMinionInSlot(s,'player',getCardDef('ccr-blue-114'),'diver',2);m.summoningSickness=false;
   s.activePlayer='player';s.salvageChests=[{id:'c',ownerId:'player',slotIndex:3,remaining:2,initial:3}];
   s.gbrRedSolarOwner='player';s.abyssalStrikes=[{side:'player',source:'diver'}];
   s.myrQueue=[{owner:'player',cardId:'million-year-004',source:'amber',kind:'amber-summon',options:['rare/0']}];
   s.pendingBoardKeepChoice={casterId:'player',playerId:'player',sourceInstanceId:'amber',casterCardId:'million-year-004',outcome:'GRAY_MODE_CHOICE',limit:1,eligibleInstanceIds:['rare/0'],myr:s.myrQueue[0]};
   const view=mirror(s);
   expect(view.salvageChests![0].ownerId).toBe('ai');
   expect(view.gbrRedSolarOwner).toBe('ai');expect(view.abyssalStrikes![0].side).toBe('ai');
   expect(view.myrQueue![0].owner).toBe('ai');expect(view.pendingBoardKeepChoice?.myr?.owner).toBe('ai');
   expect(mirror(view)).toEqual(s);
   delete view.pendingBoardKeepChoice;
   expect(salvageCandidates(view,'ai',view.salvageChests![0]).map(x=>x.instanceId)).toEqual(['diver']);
 });
 it.each(tiers)('%s can deploy a Titan on a full field by replacing a weak creature',d=>{
   const s=blank();
   for(let i=0;i<7;i++)placeMinionInSlot(s,'ai',getCardDef('squire_token'),'body'+i,i);
   const p=s.players.ai;
   p.hand=[{instanceId:'titan',cardId:'gbr-v2-red-125'}];
   const def=getCardDef(p.hand[0].cardId);
   if(!def.keywords.includes('TITAN'))p.hand[0].cardId=getCollectibleCards().find(c=>c.keywords.includes('TITAN'))!.id;
   for(const m of p.board)if(m){m.tapped=true;}
   const a=choose(s,d);
   expect(a?.type).toBe('PLAY_CARD');
   if(a?.type!=='PLAY_CARD')throw Error('Titan skipped');
   expect(a.instanceId).toBe('titan');expect(dispatchAction(s,a).state.players.ai.hand).toHaveLength(0);
 });
 it('keeps useful Altar cards in the distinct Altar zone rather than treating them as free slots',()=>{
   const s=blank();const c={cardId:'core-white-v2-138',instanceId:'altar'};
   const free=masterCardKeepValue(s,c);
   s.players.ai.altars=Array.from({length:3},(_,i)=>({cardId:'core-white-v2-138',instanceId:'full'+i}));
   expect(masterCardKeepValue(s,c)).toBeLessThan(free);
   s.players.ai.hand=[c];const a=choose(s,'normal');
   expect(a?.type).not.toBe('PLAY_CARD');
 });
 it('mirrors an action and preserves the real seat',()=>{
   const s=blank();s.activePlayer='player';s.players.player.hand=[{instanceId:'a',cardId:'core-white-v2-138'}];
   const a=choose(mirror(s),'normal');expect(a?.type).toBe('PLAY_CARD');
   const res=dispatchAction(s,unmirror(a!)).state;expect(res.players.player.altars?.filter(Boolean)).toHaveLength(1);
 });
});

import {dispatchAutomatedDecision} from '../pveActions';
describe('Automated decision recovery and blue mechanics',()=>{
 it('recovers a rejected choice using the shared legal reducer rather than skipping the turn',()=>{
   const s=blank();
   s.pendingBoardKeepChoice={playerId:'ai',casterId:'ai',sourceInstanceId:'contract',casterCardId:'gray-v2-155',outcome:'GRAY_V2_TIMELINE_SETUP',limit:1,eligibleInstanceIds:['ROAR'],casterMustMaximize:true};
   s.players.ai.grayV2Timeline={powers:['JESTER','IDLE','GIANTS'],fired:0};
   const r=dispatchAutomatedDecision(s,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'ai',instanceIds:['invalid']});
   expect(r.state.players.ai.grayV2Timeline?.powers).toHaveLength(4);
   expect(r.state.pendingBoardKeepChoice).toBeUndefined();
   expect(r.state.turnNumber).toBe(s.turnNumber);
 });
 it.each(tiers)('%s uses legal salvage/dive actions and never tries a creature slot reserved by a chest',d=>{
   const s=blank();s.players.ai.deckColors=['BLUE'];
   const a=placeMinionInSlot(s,'ai',getCardDef('ccr-blue-114'),'diver',2);
   const b=placeMinionInSlot(s,'ai',getCardDef('squire_token'),'helper',4);
   const extra=placeMinionInSlot(s,'ai',getCardDef('squire_token'),'extra',0);
   for(const m of [a,b,extra])m.summoningSickness=false;
   s.players.ai.salvageSlots=[3];s.salvageChests=[{id:'chest',ownerId:'ai',slotIndex:3,remaining:2,initial:3,source:{instanceId:'wreck',cardId:'ccr-blue-036'}}];
   const action=choose(s,d);expect(action?.type).toBe('RECOVER_SALVAGE');
   const res=dispatchAction(s,action!);expect(res.state.players.ai.salvageUsedTurn).toBe(s.turnNumber);
   expect(res.state.salvageChests?.length).toBe(0);
 });
 it.each(tiers)('%s chooses a legal octopus dive and does not repeat the same action in one turn',d=>{
   const s=blank(); const octo=placeMinionInSlot(s,'ai',getCardDef('ccr-blue-074'),'octo',0);
   const other=placeMinionInSlot(s,'ai',getCardDef('squire_token'),'helper',2);
   octo.summoningSickness=other.summoningSickness=false;
   const enemy=placeMinionInSlot(s,'player',getCardDef('squire_token'),'enemy',3);
   const action=choose(s,d);expect(action).toMatchObject({type:'SET_DIVE',instanceId:'octo',level:'DEEP',targetInstanceId:enemy.instanceId});
   const after=dispatchAction(s,action!).state;
   expect(choose(after,d)).not.toMatchObject({type:'SET_DIVE',instanceId:'octo'});
 });
 it('considers Freeze resistance rather than a frozen or highly resistant enemy',()=>{
   const s=blank();
   for(const [i,id,level] of [[2,'resistant',4],[3,'weak',0],[4,'frozen',0]] as const){
     const m=placeMinionInSlot(s,'player',getCardDef('squire_token'),id,i);
     m.statuses.frostResistance=level;if(id==='frozen')m.statuses.freeze=2;
   }
   s.players.ai.hand=[{cardId:'ex-blue-016',instanceId:'freeze'}];
   s.players.ai.deck=[{cardId:'squire_token',instanceId:'draw'}];
   const a=choose(s,'normal');
   expect(a).toMatchObject({type:'PLAY_CARD',target:{kind:'MINION',instanceId:'weak'}});
 });
});
