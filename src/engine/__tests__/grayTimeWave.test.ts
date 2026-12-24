import {describe,it,expect} from 'vitest';
import {getAllCards,getCardDef} from '../cardRegistry';
import {createCardPractice} from '../cardPractice';
import {dispatchAction} from '../reducer';
import {nextInt} from '../rng';
const id=(n:number)=>'dec13-time-'+String(n).padStart(3,'0');
describe('Gray Time source contract',()=>{
 it('keeps the three card IDs stable and registers 21 collectible Gray cards',()=>{
  expect(getAllCards().filter(c=>c.id.startsWith('dec13-time-')&&c.collectible&&c.color==='GRAY')).toHaveLength(21);
  for(const name of ['dec12-gray-011','dec12-gray-056','glo-dr-07'])expect(getCardDef(name).effects[0]?.type).toBe('GRAY_TIME_WAVE');
 });
 it('retired timer cards keep their IDs but cannot open Collection practice',()=>{
  for(const c of getAllCards().filter(c=>c.id.startsWith('dec13-time-')&&c.retired))expect(createCardPractice(c.id,412)).toBeNull();
 });
});

import {placeMinionInSlot,resolveEffects,returnPhasedCreatures} from '../effects';
import {finishGrayV2Afk} from '../grayV2';
import {canActivateAbility,canAttackCreature,canPlayCard} from '../validation';
import {spendGrayCardTime} from '../grayCore';
import {isGrayAfk} from '../grayClockControl';
import {timeBeforeStart,timeManaSpent,timeTurnEnd,timeTurnStart} from '../grayTimeWave';
import {projectEventsForSeat,projectStateForSeat} from '../../../server/projection';
import type {GameEvent} from '../events';
import type {GameState,PlayerId} from '../types';
const setup=()=>{const s=createCardPractice(id(1),139)!;for(const p of Object.values(s.players)){p.board.fill(null);p.hand=[];p.field=null;p.deck=[];p.graveyard=[];}return s;};
const give=(s:GameState,n:number)=>{s.players.player.hand.push({instanceId:'test-'+n,cardId:id(n)});return 'test-'+n;};
const own=(s:GameState,side:PlayerId='player')=>s.players[side];
function start(s:GameState,p:PlayerId,events:GameEvent[]=[]){s.turnNumber++;s.activePlayer=p;timeBeforeStart(s,p);timeTurnStart(s,p,events);}
describe('Clock forecasts and state ownership',()=>{
 it('Future Notes ignore enemy turns and draw on own third start following the cast',()=>{
  const s=setup(),p=own(s);p.deck=Array.from({length:9},(_,i)=>({instanceId:'safe-'+i,cardId:id(5)}));
  resolveEffects(s,'player',getCardDef('glo-dr-07'),'notes',undefined,[]);
  for(let i=0;i<3;i++){start(s,'ai');expect(p.hand).toHaveLength(0);start(s,'player');}
  expect(p.hand).toHaveLength(3);
 });
 it('Station free arrival can fill three slots without charging/refunding, while a paid failed full arrival refunds 15s',()=>{
  const s=setup(),p=own(s),d=getCardDef('dec12-gray-011');
  resolveEffects(s,'player',d,'station',undefined,[]);start(s,'ai');expect(p.board.filter(Boolean)).toHaveLength(0);
  start(s,'player');expect(p.board.filter(Boolean)).toHaveLength(3);
  for(let slot=3;slot<7;slot++)placeMinionInSlot(s,'player',getCardDef(id(5)),'filler'+slot,slot);
  p.timeJobs=[{kind:'TRAIN',turns:1,count:3,refund:true}];const before=s.clock.remainingMs.player;
  start(s,'player');expect(s.clock.remainingMs.player-before).toBe(15_000);
  p.timeJobs=[{kind:'TRAIN',turns:1,count:0,refund:true}];start(s,'player');
  expect(s.clock.remainingMs.player-before).toBe(15_000);
 });
 it('Fish never generates itself or Legendary, reducing colored cost by three with floor one',()=>{
  for(let seed=0;seed<10;seed++){
    const s=setup(),p=own(s);s.rngState=seed;
    resolveEffects(s,'player',getCardDef('dec12-gray-056'),'fish',undefined,[]);
    expect(p.hand).toHaveLength(10);
    expect(p.hand.every(c=>c.cardId!=='dec12-gray-056'&&getCardDef(c.cardId).rarity!=='LEGENDARY'&&(c.fixedManaPip||c.coloredManaDiscount))).toBe(true);
  }
 });
 it.each([[89,'exiled'],[90,'stays']] as const)('Time Thief roll %i means it %s and charges 30s only once',(value,outcome)=>{
  const s=setup(),p=own(s),e:GameEvent[]=[],d=getCardDef(id(3));
  placeMinionInSlot(s,'player',d,'thief',3);
  s.rngState=Array.from({length:1000},(_,seed)=>seed).find(seed=>nextInt(seed,100).value===value)!;
  const before=s.clock.remainingMs.player;
  resolveEffects(s,'player',d,'thief',undefined,e);
  expect(s.clock.remainingMs.player).toBe(before-30_000);
  expect(p.board[3]?.instanceId==='thief').toBe(outcome==='stays');
  expect(p.phasedOut).toHaveLength(0);
  expect(e.some(x=>x.type==='CREATURE_LEFT_BOARD'&&x.destination==='EXILE')).toBe(outcome==='exiled');
  start(s,'ai');start(s,'player');expect(p.board[3]?.instanceId==='thief').toBe(outcome==='stays');
  expect(s.clock.remainingMs.player).toBe(before-30_000);
 });
 it('Hourglass includes the cast cost, ignores enemy mana and returns half to original colors after three own starts',()=>{
  const s=setup(),p=own(s);p.manaPool.GRAY=p.maxManaPool.GRAY=8;
  timeManaSpent(s,'player','RED',1);
  const r=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:give(s,8)}).state;
  const q=own(r);expect(q.timeJobs?.[0]).toMatchObject({kind:'HOURGLASS',record:{RED:1,GRAY:4},total:5});
  for(let i=0;i<2;i++){start(r,'ai');timeManaSpent(r,'ai','RED',20);start(r,'player');expect(q.timeTempMana).toBeUndefined();}
  start(r,'ai');start(r,'player');expect(q.timeTempMana).toEqual({GRAY:2});
  timeTurnEnd(r,'player',true,[]);expect(q.timeTempMana).toBeUndefined();
 });
 it('Hourglass cancels when a later owner turn spends the threshold',()=>{
  const s=setup(),p=own(s);p.manaPool.GRAY=p.maxManaPool.GRAY=20;
  const r=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:give(s,8)}).state;
  start(r,'ai');start(r,'player');timeManaSpent(r,'player','BLUE',4);
  expect(own(r).timeJobs).toEqual([]);
 });
 it('the Bank tallies 8 per owner start, consumes the integer half of sacrifice, and confiscates three minutes below zero',()=>{
  const s=setup(),p=own(s),e:GameEvent[]=[];p.field={ownerId:'player',instanceId:'bank',cardId:id(9),tapped:false,biome:'CHRONOS',activatedUsedThisTurn:false,timeBankSeconds:0};
  const before=s.clock.remainingMs.player;start(s,'ai',e);expect(p.field.timeBankSeconds).toBe(0);
  start(s,'player',e);expect(p.field.timeBankSeconds).toBe(8);
  spendGrayCardTime(s,'player',15_000,e);expect(p.field.timeBankSeconds).toBe(1);
  spendGrayCardTime(s,'player',4_000,e);expect(p.field).toBeNull();expect(s.clock.remainingMs.player-before).toBe(-204_000);
 });
 it.each([[44999,'UNDER'],[45000,'OVER'],[45001,'OVER']] as const)('Observer classifies %i ms as %s',(elapsed, guess)=>{
  const s=setup(),p=own(s);p.deck=[{instanceId:'prize',cardId:id(5)}];
  const r=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:give(s,12),timeMode:guess}).state;
  start(r,'ai');r.clock.ownerTurnElapsedMs!.ai+=elapsed;
  const before=r.clock.remainingMs.player;timeTurnEnd(r,'ai',true,[]);
  expect(r.clock.remainingMs.player-before).toBe(elapsed===45000?0:45_000);expect(own(r).hand[0]?.instanceId).toBe('prize');
 });
 it('Pawner locks one owner turn and gives two discounted Epic cards only on the next owner start',()=>{
  const s=setup();
  const r=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:give(s,10),xValue:5}).state;
  for(let i=1;i<5;i++){start(r,'ai');start(r,'player');expect(isGrayAfk(r,'player')).toBe(false);}
  start(r,'ai');start(r,'player');expect(isGrayAfk(r,'player')).toBe(true);
  expect(own(r).hand).toHaveLength(0);timeTurnEnd(r,'player',true,[]);
  start(r,'ai');start(r,'player');expect(isGrayAfk(r,'player')).toBe(false);
  expect(own(r).hand).toHaveLength(2);expect(own(r).hand.every(c=>getCardDef(c.cardId).rarity==='EPIC')).toBe(true);
 });
 it('Traveler debits only Max Gray, then returns the same physical card and repays the original amount on free recast',()=>{
  const s=setup(),p=own(s);p.maxManaPool.GRAY=10;p.manaPool.GRAY=0;
  const r=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:give(s,13),xValue:4}).state;
  expect(own(r).maxManaPool.GRAY).toBe(6);expect(own(r).graveyard).toHaveLength(0);
  for(let i=0;i<10&&!own(r).hand.length;i++)start(r,'player');
  expect(own(r).hand).toEqual([{cardId:id(13),instanceId:'test-13',timeReturnX:4}]);
  const result=dispatchAction(r,{type:'PLAY_CARD',playerId:'player',instanceId:'test-13'}).state;
  expect(own(result).maxManaPool.GRAY).toBe(10);expect(own(result).manaPool.GRAY).toBe(4);
 });
 it('Bell and Flower keep private rolls out of the opponent projection',()=>{
  const s=setup(),p=own(s);give(s,20);p.timeJobs=[{kind:'BELL',turns:1}];
  start(s,'player');expect(p.timeBellTarget).toBeGreaterThanOrEqual(1);
  expect(p.hand[0]?.timeFlower).toBeDefined();
  const mirrored=projectStateForSeat(s,'ai');
  expect(mirrored.players.ai.timeBellTarget).toBeUndefined();expect(mirrored.players.ai.hand[0]?.timeFlower).toBeUndefined();
  expect(projectStateForSeat(s,'player').players.player.timeBellTarget).toBe(p.timeBellTarget);
 });
 it('Dragon rolls natural wake only on owner start, retains failed-attempt odds, and stays awake',()=>{
  const s=setup(),e:GameEvent[]=[];
  const m=placeMinionInSlot(s,'player',getCardDef(id(7)),'dragon',3);
  const winningSeed=Array.from({length:10_000},(_,seed)=>seed).find(seed=>nextInt(seed,10_000).value<50)!;
  m.timeDragonFailedAttempts=2;s.rngState=winningSeed;const before=s.clock.remainingMs.player;
  start(s,'ai',e);expect(s.rngState).toBe(winningSeed);expect(m.timeDragonAwake).not.toBe(true);
  expect(m.timeDragonFailedAttempts).toBe(2);
  start(s,'player',e);expect(m.timeDragonAwake).toBe(true);expect(s.clock.remainingMs.player-before).toBe(10_000);
  start(s,'ai',e);start(s,'player',e);expect(m.statuses.sleep).toBe(0);
  expect(e.filter(x=>x.type==='TIME_DRAGON_AWAKENED')).toHaveLength(1);
 });
 it('Dragon can only be activated at most 3 times per turn, and a successful wake event mirrors to both seats',()=>{
  const s=setup();const m=placeMinionInSlot(s,'player',getCardDef(id(7)),'dragon',3);
  s.turnNumber=12;m.summoningSickness=false;m.timeDragonAttemptTurn=12;m.timeDragonAttemptCount=3;
  expect(canActivateAbility(s,'player','MINION','dragon',id(7)+'-ability').valid).toBe(false);
  expect(canAttackCreature(s,'player','dragon').valid).toBe(false);
  m.timeDragonAttemptCount=2;m.timeDragonFailedAttempts=150;
  const out=dispatchAction(s,{type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'MINION',instanceId:'dragon',abilityId:id(7)+'-ability'});
  expect(out.state.players.player.board[3]?.timeDragonAwake).toBe(true);expect(out.state.clock.remainingMs.player-s.clock.remainingMs.player).toBe(151*5000-20000);
  expect(out.events.filter(x=>x.type==='TIME_DRAGON_AWAKENED')).toHaveLength(1);
  expect(projectEventsForSeat(out.events,'ai').find(x=>x.type==='TIME_DRAGON_AWAKENED')).toMatchObject({playerId:'ai',instanceId:'dragon',slotIndex:3});
 });
 it('Time Coin advances only on the owner’s starts',()=>{
  const s=setup();
  const state=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:give(s,2),xValue:2,timeMode:'HEADS'}).state;
  const q=own(state);expect(q.hand).toHaveLength(0);
  start(state,'ai');expect(q.timeJobs?.[0]?.turns).toBe(2);
  start(state,'player');expect(q.timeJobs?.[0]?.turns).toBe(1);
  start(state,'ai');expect(q.hand).toHaveLength(0);
  start(state,'player');expect(q.hand).toHaveLength(1);
 });
 it('Two-Sided Coin rolls on the first owner start, not on cast or opponent turn',()=>{
  const s=setup();
  const state=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:give(s,18)}).state;
  const p=own(state);expect(p.timeJobs).toEqual([{kind:'SPIN',turns:1}]);
  p.deck=[{instanceId:'prize',cardId:id(5)}];state.rngState=1;
  start(state,'ai');expect(p.hand).toHaveLength(0);expect(p.timeTempMana).toBeUndefined();
  start(state,'player');expect(p.hand[0]?.instanceId).toBe('prize');expect(p.timeJobs).toHaveLength(0);
 });
 it('Two-Sided Coin rejects a second cast from a distinct copy of the same card during the turn',()=>{
  const s=setup();const state=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:give(s,18)}).state;
  expect(canPlayCard(state,'player',give(state,18)).valid).toBe(false);
 });
 it('Frog phases once after an idle later own turn, including turn timeout',()=>{
  const s=setup(),m=placeMinionInSlot(s,'player',getCardDef(id(16)),'frog',0);
  finishGrayV2Afk(s,'player',true,[]);expect(own(s).board[0]?.instanceId).toBe('frog');
  s.turnNumber+=2;finishGrayV2Afk(s,'player',false,[]);expect(own(s).board[0]).toBeNull();
  s.turnNumber+=2;returnPhasedCreatures(s,'player',[],'START');expect(own(s).board[0]).toBeNull();
  s.turnNumber+=2;returnPhasedCreatures(s,'player',[],'START');expect(own(s).board[0]).toMatchObject({attack:7,health:7});expect(m.grayV2AfkUses).toBe(1);
 });
});
it.each(getAllCards().filter(c=>c.id.startsWith('dec13-time-')&&!c.retired).map(c=>[c.id,c] as const))('%s casts through its legal authoritative path',(_,c)=>{
 const s=createCardPractice(c.id,48)!;const p=own(s);const instanceId=p.hand[0]!.instanceId;
 p.manaPool.GRAY=p.maxManaPool.GRAY=20;
 const opts=c.id===id(2)?{xValue:3,timeMode:'HEADS' as const}:c.id===id(10)?{xValue:5}:c.id===id(12)?{timeMode:'OVER' as const}:c.id===id(13)?{xValue:3}:{};
 const out=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId,...opts,...(c.id===id(4)?{target:{kind:'MINION' as const,instanceId:p.board.find(m=>m?.cardId==='dec12-gray-053')!.instanceId}}:{}),...(c.type==='CREATURE'?{slotIndex:3}:{})});
 expect(out.events.some(e=>e.type==='CARD_PLAYED'&&e.cardId===c.id)).toBe(true);
});
