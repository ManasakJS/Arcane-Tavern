import {describe,it,expect} from 'vitest';
import {getCardDef,getRandomCollectibleCards} from '../cardRegistry';
import {createCardPractice} from '../cardPractice';
import {dispatchAction,resolveMandatoryChoiceOnTimeout} from '../reducer';
import {advanceGrayV2Jobs,finishGrayV2Afk} from '../grayV2';
import {placeMinionInSlot} from '../effects';
import {withInstanceManaCost} from '../mana';
import {nextInt} from '../rng';
import {canPlayCard} from '../validation';
import {BUY_HOPE,PAST_GIFT,DISTURB_SIGN,TIME_GACHA,GACHA_PAY,GACHA_STOP} from '../grayV2Future';
import type {GameState} from '../types';
const fixture=()=>{
 const s=createCardPractice('gray-v2-021',7)!;
 for(const p of Object.values(s.players)){p.board.fill(null);p.hand=[];p.deck=[];p.graveyard=[];p.field=null;p.manaPool.GRAY=40;p.maxManaPool.GRAY=40;}
 s.activePlayer='player';s.turnNumber=8;s.turnStep='MAIN_1';s.phase='PLAYING';
 s.clock.remainingMs.player=600_000;s.clock.remainingMs.ai=600_000;return s;
};
function play(s:GameState,id:string,xValue?:number,instanceId='test-card'){
 s.players[s.activePlayer].hand.push({cardId:id,instanceId});
 return dispatchAction(s,{type:'PLAY_CARD',playerId:s.activePlayer,instanceId,xValue}).state;
}
function seedRoll(wants:(n:number)=>boolean){for(let i=1;i<100_000;i++)if(wants(nextInt(i,100).value))return i;throw Error('seed unavailable');}
const choose=(s:GameState,mode:string)=>dispatchAction(s,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:s.activePlayer,instanceIds:[mode]});
describe('Gray V2 future hope, disturbance and time gacha',()=>{
 it('buys two independently timed gifts with exact paid X, then restores current only',()=>{
   let s=fixture();s.players.player.manaPool.GRAY=20;
   s=play(s,BUY_HOPE,3,'hope-a');s=play(s,BUY_HOPE,7,'hope-b');
   expect(s.players.player.manaPool.GRAY).toBe(10);
   const jobs=s.players.player.grayV2Deliveries!;
   expect(jobs).toHaveLength(2);
   expect(jobs.map(j=>j.card.timeReturnX)).toEqual([3,7]);
   expect(new Set(jobs.map(j=>j.card.instanceId)).size).toBe(2);
   expect(jobs.every(j=>j.dueTurn>=18&&j.dueTurn<=28&&j.dueTurn%2===0)).toBe(true);
   expect(jobs.every(j=>j.card.cardId===PAST_GIFT)).toBe(true);
   expect(getCardDef(PAST_GIFT).collectible).toBe(false);
   expect(getRandomCollectibleCards().some(d=>d.id===PAST_GIFT)).toBe(false);
   s.turnNumber=16;advanceGrayV2Jobs(s,'player',[]);expect(s.players.player.hand).toHaveLength(0);
   s.turnNumber=28;advanceGrayV2Jobs(s,'player',[]);
   expect(s.players.player.hand.map(c=>c.timeReturnX).sort()).toEqual([3,7]);
   s.players.player.maxManaPool.GRAY=6;s.players.player.manaPool.GRAY=1;
   for(const c of [...s.players.player.hand])s=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:c.instanceId}).state;
   expect(s.players.player.maxManaPool.GRAY).toBe(6);
   expect(s.players.player.manaPool.GRAY).toBe(11);
 });
 it('rejects X above ten, zero and fractional values',()=>{
   const s=fixture();s.players.player.hand=[{cardId:BUY_HOPE,instanceId:'hope'}];
   for(const x of [11,0,2.5])expect(canPlayCard(s,'player','hope',x).valid).toBe(false);
 });
 it('tax arms after idle AFK, skips a no-play turn, taxes exactly first successful opponent card at most three times',()=>{
   let s=play(fixture(),DISTURB_SIGN,undefined,'post-sign');
   expect(s.players.player.grayV2DisturbJobs?.[0]?.remaining).toBe(3);
   // Playing the sign is deliberate, so its casting turn cannot also be AFK.
   finishGrayV2Afk(s,'player',true,[]);
   expect(s.players.player.grayV2DisturbJobs?.[0]?.dueTurn).toBeUndefined();
   s.turnNumber=10;finishGrayV2Afk(s,'player',true,[]);
   s.activePlayer='ai';s.turnNumber=11;
   const mono=getCardDef('gray-v2-031'),trial={cardId:mono.id,instanceId:'quote'};
   expect(withInstanceManaCost(mono,trial,s,'ai').cost).toBe(mono.cost+2);
   // No cast: the tax expires with that opposing turn and retains its charges.
   s.turnNumber=12;s.activePlayer='player';finishGrayV2Afk(s,'player',true,[]);
   expect(s.players.player.grayV2DisturbJobs?.[0]?.remaining).toBe(3);
   for(let turn=13;turn<=17;turn+=2){
     s.turnNumber=turn;s.activePlayer='ai';
     const mana=s.players.ai.manaPool.GRAY=40;
     s=play(s,mono.id,undefined,'taxed-'+turn);
     expect(s.players.ai.manaPool.GRAY).toBe(mana-mono.cost-2);
     expect(withInstanceManaCost(mono,trial,s,'ai').cost).toBe(mono.cost);
     expect(s.players.player.grayV2DisturbJobs?.[0]?.remaining??0).toBe((17-turn)/2);
     if(turn<17){s.turnNumber=turn+1;s.activePlayer='player';finishGrayV2Afk(s,'player',false,[]);}
   }
   expect(s.players.player.grayV2DisturbJobs).toHaveLength(0);
 });
 it('multicolor tax is exactly one printed color, stable without consuming RNG',()=>{
   const s=fixture();s.players.player.grayV2DisturbJobs=[{sourceId:'sign',remaining:3,seed:789,dueTurn:9}];
   s.turnNumber=9;s.activePlayer='ai';
   const d=getCardDef('aegis_archmage'); // Historical two-color math fixture; active multicolor card was removed.
   const c={cardId:d.id,instanceId:'multi-1'},rng=s.rngState;
   const a=withInstanceManaCost(d,c,s,'ai'),b=withInstanceManaCost(d,c,s,'ai');
   expect(a).toEqual(b);expect(s.rngState).toBe(rng);
   const diffs=d.colors.map(color=>(a.manaCost.colored[color]??0)-(d.manaCost.colored[color]??0));
   expect(diffs.sort()).toEqual([...Array(d.colors.length-1).fill(0),2]);
 });
 it('gacha: an explicit 10 second payment rolls once, failure waits for the next choice, stop summons Rare',()=>{
   let s=play(fixture(),TIME_GACHA);
   expect(s.pendingBoardKeepChoice?.eligibleInstanceIds).toEqual([GACHA_STOP,GACHA_PAY]);
   s.rngState=seedRoll(v=>v>=10);
   const t=s.clock.remainingMs.player;
   s=choose(s,GACHA_PAY).state;
   expect(s.clock.remainingMs.player).toBe(t-10000);
   expect(s.pendingBoardKeepChoice?.grayV2GachaPaid).toBe(10);
   expect(s.players.player.board.filter(Boolean)).toHaveLength(0);
   s=choose(s,GACHA_STOP).state;
   expect(s.clock.remainingMs.player).toBe(t-10000);
   expect(s.pendingBoardKeepChoice).toBeUndefined();
   const m=s.players.player.board.filter(Boolean);
   expect(m).toHaveLength(1);expect(getCardDef(m[0]!.cardId).rarity).toBe('RARE');
 });
 it('gacha: repeated explicit misses advance to a guaranteed Epic at 100% exactly once',()=>{
   let s=play(fixture(),TIME_GACHA);
   const t=s.clock.remainingMs.player;
   for(let i=1;i<=10;i++){
     s.rngState=seedRoll(v=>i===10||v>=i*10);
     s=choose(s,GACHA_PAY).state;
     expect(s.clock.remainingMs.player).toBe(t-i*10000);
     if(i<10){expect(s.pendingBoardKeepChoice?.grayV2GachaPaid).toBe(i*10);expect(s.players.player.board.filter(Boolean)).toHaveLength(0);}
   }
   const m=s.players.player.board.filter(Boolean);
   expect(m).toHaveLength(1);expect(getCardDef(m[0]!.cardId).rarity).toBe('EPIC');expect(s.pendingBoardKeepChoice).toBeUndefined();
   expect(()=>choose(s,GACHA_PAY)).toThrow();
 });
 it('gacha requires an available board slot before the 4 mana is spent',()=>{
   const s=fixture();s.players.player.hand=[{cardId:TIME_GACHA,instanceId:'full-gacha'}];
   for(let i=0;i<s.players.player.board.length;i++)placeMinionInSlot(s,'player',getCardDef('gray-v2-021'),'full-'+i,i);
   expect(canPlayCard(s,'player','full-gacha').valid).toBe(false);
   expect(()=>dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'full-gacha'})).toThrow();
   expect(s.players.player.manaPool.GRAY).toBe(40);expect(s.pendingBoardKeepChoice).toBeUndefined();
 });
 it('gacha timeout defaults to stop without spending, and insufficient time disallows pay',()=>{
   let s=fixture();s.clock.remainingMs.player=9999;s=play(s,TIME_GACHA);
   expect(s.pendingBoardKeepChoice?.eligibleInstanceIds).toEqual([GACHA_STOP]);expect(()=>choose(s,GACHA_PAY)).toThrow();
   s=resolveMandatoryChoiceOnTimeout(s).state;
   expect(s.pendingBoardKeepChoice).toBeUndefined();expect(s.clock.remainingMs.player).toBe(9999);
   expect(getCardDef(s.players.player.board.find(Boolean)!.cardId).rarity).toBe('RARE');
 });
});
