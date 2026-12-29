import {describe,expect,it} from 'vitest';
import {getCardDef} from '../cardRegistry';
import {createCardPractice} from '../cardPractice';
import {dispatchAction,createMatch} from '../reducer';
import {placeMinionInSlot,settleAltars,cloneGameState,bounceCreature} from '../effects';
import {grayV2OutsideCountForSource,advanceGrayV2Outside} from '../grayV2';
import {advanceGrayV2TimelineOnClock,isGrayV2AutoTurn} from '../grayV2Timeline';
import {finishGrayAfkOwnerTurn} from '../grayClockControl';
import {resolveGrayBrideEndTurn} from '../grayBride';
import {withInstanceManaCost} from '../mana';
import {canPlayCard} from '../validation';
import type {GameState} from '../types';
const T='gray-v2-155',O='gray-v2-149',W='gray-v2-142',B='dec12-gray-058';
const practice=(id:string)=>createCardPractice(id,11)!;
const cast=(s:GameState)=>dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:s.players.player.hand[0]!.instanceId}).state;
describe('Patch 0.10003 Gray Altars and AFK Bride',()=>{
 it('collectible Sacred Timeline auto occupies an independent Altar and is not drawn or recast; retires only after all thresholds',()=>{
   const ids=Array(39).fill('gray-v2-012').concat(T);
   const n=createMatch({playerDeckId:'p',aiDeckId:'q',playerDeckCardIds:ids,aiDeckCardIds:ids,playerColor:'GRAY',aiColor:'GRAY',aiDifficulty:'normal',seed:20}).state;
   for(const p of Object.values(n.players)){
     expect(p.altars?.filter(a=>a?.cardId===T)).toHaveLength(1);
     expect([...p.hand,...p.deck].some(c=>c.cardId===T)).toBe(false);
   }
   const s=practice(T),p=s.players.player;
   p.hand.push({cardId:T,instanceId:'invalid-recast'});
   expect(canPlayCard(s,'player','invalid-recast').valid).toBe(false);
   s.clock.remainingMs.player=45000;
   advanceGrayV2TimelineOnClock(s,[]);
   expect(p.grayV2Timeline?.fired).toBe(4);
   settleAltars(s,[]);
   expect(p.altars?.some(a=>a?.cardId===T)).toBe(false);
   expect(p.graveyard.filter(c=>c.cardId===T)).toHaveLength(1);
   settleAltars(s,[]);
   expect(p.graveyard.filter(c=>c.cardId===T)).toHaveLength(1);
 });
 it('Outside Time only returns one cheapest per global advance and releases its own Altar when queue empties',()=>{
   const s=practice(O);
   for(const p of Object.values(s.players)){p.board.fill(null);p.field=null;}
   placeMinionInSlot(s,'player',getCardDef('gray-v2-012'),'cheap',1);
   placeMinionInSlot(s,'ai',getCardDef('gray-v2-021'),'more-expensive',1);
   s.players.player.manaPool.GRAY=40;
   const before=s.permanentExileCount,after=cast(s),p=after.players.player,source=p.altars?.find(a=>a?.cardId===O)?.instanceId;
   expect(source).toBeDefined();expect(grayV2OutsideCountForSource(after,source!)).toBe(2);
   expect(after.permanentExileCount).toBe(before);
   const cloned=cloneGameState(after);
   advanceGrayV2Outside(cloned,[]);settleAltars(cloned,[]);
   expect(grayV2OutsideCountForSource(cloned,source!)).toBe(1);
   expect(cloned.players.player.altars?.find(a=>a?.cardId===O)).toBeDefined();
   advanceGrayV2Outside(cloned,[]);settleAltars(cloned,[]);
   expect(grayV2OutsideCountForSource(cloned,source!)).toBe(0);
   expect(cloned.players.player.altars?.find(a=>a?.cardId===O)).toBeUndefined();
   expect(cloned.players.player.graveyard.filter(c=>c.cardId===O)).toHaveLength(1);
   expect(grayV2OutsideCountForSource(after,source!)).toBe(2);
 });
 it('Bride Work uses per-altar owner turns, automates real current turn and awards six true generic-cost creatures only once',()=>{
   const fixture=practice(W);fixture.players.player.board.fill(null);fixture.players.player.manaPool.GRAY=4;
   const s=cast(fixture),p=s.players.player;
   expect(isGrayV2AutoTurn(s,'player')).toBe(true);
   expect(p.altars?.find(a=>a?.cardId===W)?.remaining).toBe(3);
   // Opponent turn never decrements our countdown.
   finishGrayAfkOwnerTurn(s,'ai');expect(p.grayV2BrideAfkTurnsRemaining).toBe(3);
   for(let i=0;i<3;i++){finishGrayAfkOwnerTurn(s,'player',[]);settleAltars(s,[]);}
   expect(p.grayV2BrideAfkTurnsRemaining).toBeUndefined();
   expect(p.altars?.some(a=>a?.cardId===W)).toBe(false);
   expect(p.hand.map(c=>getCardDef(c.cardId).rarity)).toEqual(['COMMON','COMMON','RARE','RARE','EPIC','EPIC']);
   for(const c of p.hand)expect(withInstanceManaCost(getCardDef(c.cardId),c,s,'player').manaCost).toEqual({colored:{},generic:2});
   finishGrayAfkOwnerTurn(s,'player',[]);expect(p.hand).toHaveLength(6);
 });
 it('Bride outcome history survives bounce and replay; next trigger takes remaining cycle outcomes before reuse',()=>{
   const s=practice(B),p=s.players.player;p.board.fill(null);
   const m=placeMinionInSlot(s,'player',getCardDef(B),'bride-mask',0);
   // Only one result is not used yet (mode 7); next AFK must trigger it before any reuse.
   m.grayV2BrideMask=63;p.grayV2LastOwnTurnWasAfk=true;
   resolveGrayBrideEndTurn(s,'player',[]);
   expect(p.hand.some(c=>c.cardId===W)).toBe(true);
   const onBoard=p.board.find(x=>x?.instanceId==='bride-mask');
   if(onBoard)bounceCreature(s,'bride-mask',[]);
   const c=p.hand.find(x=>x.instanceId==='bride-mask');expect(c?.grayV2BrideMask).toBeDefined();
   p.manaPool.GRAY=10;s.turnStep='MAIN_1';
   const replay=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'bride-mask',slotIndex:0}).state;
   expect(replay.players.player.board[0]?.grayV2BrideMask).toBe(c?.grayV2BrideMask);
 });
});
