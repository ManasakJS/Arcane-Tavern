import {describe,expect,it} from 'vitest';
import {createCardPractice} from '../cardPractice';
import {getCardDef} from '../cardRegistry';
import {cloneGameState,placeAltar,placeMinionInSlot,settleAltars} from '../effects';
import {resolveGrayBrideEndTurn} from '../grayBride';
import {advanceGrayV2Jobs} from '../grayV2';
import {resolveGrayV2Bouquet} from '../grayV2Bouquet';
import {dispatchAction} from '../reducer';
import {nextInt} from '../rng';
import {projectStateForSeat,projectEventsForSeat} from '../../../server/projection';
import type {GameEvent} from '../events';
import type {GameState,PlayerId} from '../types';
import {getConditionTrackers} from '../../components/ConditionTracker';
const B='gray-v2-141',BRIDE='dec12-gray-058', C='gray-v2-012',LEG='gray-v2-149';
const sides=['player','ai'] as const;
const empty=():GameState=>{
 const s=createCardPractice(B,11)!;
 Object.assign(s,{phase:'PLAYING',turnStep:'MAIN_1',turnNumber:8,activePlayer:'player'});
 for(const p of Object.values(s.players)){p.board.fill(null);p.hand=[];p.graveyard=[];p.altars=[null,null,null];p.field=null;delete p.grayV2Timeline;}
 return s;
};
const hand=(s:GameState,side:PlayerId,n:number)=>{s.players[side].hand=Array.from({length:n},(_,i)=>({cardId:C,instanceId:side+'-secret-'+i,handAttackBonus:i}));};
const cast=(s:GameState,source:string,owner:PlayerId='player')=>{
 placeAltar(s.players[owner],{instanceId:source,cardId:B,createdToken:true});
 const e:GameEvent[]=[];resolveGrayV2Bouquet(s,owner,source,e);settleAltars(s,e);return e;
};
const outcomes=(events:GameEvent[])=>events.filter((e):e is Extract<GameEvent,{type:'GRAY_V2_BOUQUET_RESOLVED'}>=>e.type==='GRAY_V2_BOUQUET_RESOLVED');
describe('Patch 0.10003 Bouquet',()=>{
 it('retains generated-only Gray zero Altar identity and real card activation',()=>{
  expect(getCardDef(B)).toMatchObject({type:'ALTAR',rarity:'LEGENDARY',cost:0,collectible:false,colors:['GRAY']});
  const s=empty();hand(s,'player',8);hand(s,'ai',8);
  s.players.player.hand.unshift({instanceId:'bouquet',cardId:B,createdToken:true});
  const r=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'bouquet'});
  expect(r.state.players.player.hand.some(c=>c.instanceId==='bouquet')).toBe(false);
  expect(r.state.players.player.altars?.find(a=>a?.instanceId==='bouquet')?.remaining).toBeGreaterThanOrEqual(7);
  expect(outcomes(r.events)).toHaveLength(2);
 });
 it('requires eligible targets on both sides at every round; never touches Legendary cards',()=>{
  const s=empty();hand(s,'player',8);s.players.ai.hand=[{cardId:LEG,instanceId:'legend'}];const before=s.players.player.hand.length;
  const events=cast(s,'gate');
  expect(s.players.player.hand.length).toBe(before);
  expect(s.players.ai.hand.map(c=>c.instanceId)).toEqual(['legend']);
  expect(s.players.player.altars?.find(a=>a?.instanceId==='gate')).toBeUndefined();
  expect(outcomes(events).every(e=>e.handRemoved+e.boardRemoved+e.graveRemoved===0)).toBe(true);
  const t=empty();hand(t,'player',1);hand(t,'ai',8);
  const results=outcomes(cast(t,'one'));
  expect(results.map(e=>e.handRemoved)).toEqual([1,1]);
 });
 it('guaranteed rounds differ and a failed side does not block the other from continuing',()=>{
  const base=empty(),outcomesBySeed=(s:GameState,withBride=false)=>{
   if(withBride)placeMinionInSlot(s,'player',getCardDef(BRIDE),'bride',0);
   hand(s,'player',20);hand(s,'ai',20);
   const events=cast(s,'rounds');const result=outcomes(events).map(e=>e.handRemoved);
   expect(result[0]).toBeGreaterThanOrEqual(withBride?2:3);expect(result[1]).toBeGreaterThanOrEqual(4);
   return result;
  };
  let ownStopped=false,enemyStopped=false;
  for(let seed=1;seed<=80;seed++){
   const s=cloneGameState(base);s.rngState=seed;const [own,enemy]=outcomesBySeed(s);
   if(own===3&&enemy>4)ownStopped=true;
   if(enemy===4&&own>4)enemyStopped=true;
   if(ownStopped&&enemyStopped)break;
  }
  expect(ownStopped&&enemyStopped).toBe(true);
  let brideMinimum=false;
  for(let seed=1;seed<=40;seed++){const s=cloneGameState(base);s.rngState=seed;const r=outcomesBySeed(s,true);if(r[0]===2){brideMinimum=true;expect(s.players.player.board[0]?.maxHealth).toBe(6+r[0]+r[1]);break;}}
  expect(brideMinimum).toBe(true);
 });
 it('board/grave permanent exile exact counts, clock only for board, held cards never permanent',()=>{
  const s=empty();placeMinionInSlot(s,'player',getCardDef(BRIDE),'bride',3);
  for(const side of sides){
   placeMinionInSlot(s,side,getCardDef(C),side+'-board',1);
   s.players[side].graveyard=[{instanceId:side+'-grave',cardId:C}];
   hand(s,side,1);
  }
  const before=s.permanentExileCount??0,clock={...s.clock.remainingMs};
  const e=cast(s,'mix'),rr=outcomes(e),total=rr.reduce((n,x)=>n+x.handRemoved+x.boardRemoved+x.graveRemoved,0);
  expect(s.permanentExileCount).toBe(before+rr.reduce((n,x)=>n+x.boardRemoved+x.graveRemoved,0));
  for(const r of rr)expect(s.clock.remainingMs[r.playerId]).toBe(clock[r.playerId]+30_000*r.boardRemoved);
  expect(s.players.player.board[3]?.maxHealth).toBe(6+total);
 });
 it('same physical hand instances return on each owner third later start and separate Altar waits for both sides',()=>{
  const s=empty();hand(s,'player',8);hand(s,'ai',8);
  const e=cast(s,'first'),p=s.players.player;
  const original=sides.map(side=>[...(s.players[side].grayV2BouquetHeld??[])].map(j=>({...j.card})));
  const initialExile=s.permanentExileCount;
  const firstCount=outcomes(e).reduce((n,x)=>n+x.handRemoved,0);
  expect(p.altars?.find(a=>a?.instanceId==='first')?.remaining).toBe(firstCount);
  expect(projectStateForSeat(s,'player').players.ai.grayV2BouquetHeld).toBeUndefined();
  expect(projectStateForSeat(s,'ai').players.ai.grayV2BouquetHeld).toBeUndefined();
  const mirrored=projectEventsForSeat(e,'ai',s);
  expect(outcomes(mirrored)[0]).toMatchObject({playerId:'ai',handRemoved:original[0].length});
  expect(JSON.stringify(outcomes(mirrored))).not.toContain('secret-');
  expect(getConditionTrackers(projectStateForSeat(s,'player')).find(r=>r.key==='gray-bouquet-first')?.remaining).toBe(firstCount);
  // A second physical altar, cast one turn later, must not clear with the first.
  s.turnNumber=9;s.activePlayer='ai';advanceGrayV2Jobs(s,'ai',[]);
  if(!s.players.player.hand.length)hand(s,'player',8);
  if(!s.players.ai.hand.length)hand(s,'ai',8);
  const second=cast(s,'second','ai'),secondCount=outcomes(second).reduce((n,x)=>n+x.handRemoved,0);
  expect(secondCount).toBeGreaterThan(0);
  const clone=cloneGameState(s);
  const returnedEvents:GameEvent[]=[];
  for(const [turn,side] of [[10,'player'],[11,'ai'],[12,'player'],[13,'ai'],[14,'player']] as const){
   clone.turnNumber=turn;clone.activePlayer=side;advanceGrayV2Jobs(clone,side,returnedEvents);settleAltars(clone,returnedEvents);
   if(turn===12)expect(clone.players.player.altars?.some(a=>a?.instanceId==='first')).toBe(true);
  }
  expect(clone.players.player.altars?.some(a=>a?.instanceId==='first')).toBe(false);
  expect(clone.players.ai.altars?.some(a=>a?.instanceId==='second')).toBe(true);
  for(const [i,side] of sides.entries())for(const c of original[i])expect(clone.players[side].hand).toContainEqual(c);
  expect(clone.permanentExileCount).toBe(initialExile);
  const opponentReturn=projectEventsForSeat(returnedEvents,'player',clone).filter(e=>e.type==='CARD_DRAWN'&&e.playerId==='ai');
  expect(opponentReturn.length).toBeGreaterThan(0);
  expect(JSON.stringify(opponentReturn)).not.toContain('ai-secret-');
  clone.turnNumber=15;clone.activePlayer='ai';advanceGrayV2Jobs(clone,'ai',[]);settleAltars(clone,[]);
  expect(clone.players.ai.altars?.some(a=>a?.instanceId==='second')).toBe(false);
  expect(s.players.player.altars?.some(a=>a?.instanceId==='first')).toBe(true);
 });
 it('Bride free-cast respects the shared three-slot limit',()=>{
   const s=empty(),p=s.players.player;placeMinionInSlot(s,'player',getCardDef(BRIDE),'bride',0);
   hand(s,'player',8);hand(s,'ai',8);p.grayV2LastOwnTurnWasAfk=true;
   // Seed exact first cycle result #6 plus #7 (both not random targets).
   for(let seed=1;seed<1000;seed++){
    const a=nextInt(seed,4),b=nextInt(a.nextState,7),c=nextInt(b.nextState,6);
    if(a.value===0&&b.value===5&&c.value===5){s.rngState=seed;break;}
   }
   p.altars=Array.from({length:3},(_,i)=>({instanceId:'full-'+i,cardId:'million-year-004'}));
   const events:GameEvent[]=[];resolveGrayBrideEndTurn(s,'player',events);
   expect(events.some(e=>e.type==='SPELL_CAST'&&e.cardId===B)).toBe(false);
   expect(p.altars.filter(Boolean)).toHaveLength(3);
   expect(p.grayV2BouquetHeld).toBeUndefined();
 });
});
