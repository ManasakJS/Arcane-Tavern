import {describe,expect,it} from 'vitest';
import {getCardDef} from '../cardRegistry';
import {applyTurnStartManaAndUntap} from '../mana';
import {placeMinionInSlot,startTurn} from '../effects';
import {createMatch,dispatchAction} from '../reducer';
import {getEffectiveCreatureStats} from '../positioning';
import {canPlayCard} from '../validation';
import type {GameState,GameAction,PlayerId} from '../types';

const id=(n:number)=>'dec12-gray-'+String(n).padStart(3,'0');
function fixture():GameState {
  const s=createMatch({playerDeckId:'gray_deck',aiDeckId:'red_deck',aiDifficulty:'hard',seed:88}).state;
  Object.assign(s,{phase:'PLAYING',turnStep:'MAIN_1',activePlayer:'player',turnNumber:6});
  s.clock.remainingMs.player=300_000;
  s.clock.remainingMs.ai=400_000;
  s.players.player.hand=[];
  s.players.player.manaPool.GRAY=s.players.player.maxManaPool.GRAY=40;
  return s;
}
function cast(s:GameState,n:number,opts:Partial<Extract<GameAction,{type:'PLAY_CARD'}>>={}) {
  const instanceId='gray-cast-'+n;
  s.players.player.hand.push({instanceId,cardId:id(n)});
  return dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId,...opts});
}
function next(s:GameState,playerId:PlayerId,turn:number) {
  s.turnNumber=turn;s.activePlayer=playerId;
  const events:Parameters<typeof startTurn>[2]=[];
  startTurn(s,playerId,events);
  s.turnStep='MAIN_1';
  return events;
}
function put(s:GameState,n:number,slot:number,side:PlayerId='player') {
  return placeMinionInSlot(s,side,getCardDef(id(n)),'m'+side+slot,slot);
}

describe('Gray expansion core',()=>{
  it('casts Temporal Crystal for zero mana and gains precisely two resources per cast',()=>{
    const s=fixture();
    s.players.player.manaPool.GRAY=0;
    s.players.player.resources.GRAY=0;
    s.players.player.hand=[{cardId:'gray-v2-031',instanceId:'crystal-1'},
      {cardId:'gray-v2-031',instanceId:'crystal-2',coloredManaDiscount:{GRAY:1}}];
    expect(getCardDef('gray-v2-031')).toMatchObject({cost:0,color:'GRAY',type:'INSTANT',manaCost:{colored:{},generic:0}});
    const max=s.players.player.maxManaPool.GRAY;
    const enemyTurn={...s,activePlayer:'ai' as const};
    expect(canPlayCard(enemyTurn,'player','crystal-1').valid).toBe(false);
    expect(canPlayCard(s,'player','crystal-1').valid).toBe(true);
    const first=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'crystal-1'});
    let draft=first.state;
    // 2 from the spell, plus the normal 1 resource on entering the graveyard.
    expect(first.events.flatMap(e=>e.type==='RESOURCE_GAINED'&&e.sourceCardId==='gray-v2-031'?[e.amount]:[]).sort()).toEqual([1,2]);
    expect(draft.players.player.resources.GRAY).toBe(3);
    expect(draft.players.player.manaPool.GRAY).toBe(0);
    const second=dispatchAction(draft,{type:'PLAY_CARD',playerId:'player',instanceId:'crystal-2'});
    draft=second.state;
    expect(second.events.flatMap(e=>e.type==='RESOURCE_GAINED'&&e.sourceCardId==='gray-v2-031'?[e.amount]:[]).sort()).toEqual([1,2]);
    expect(draft.players.player.resources.GRAY).toBe(6);
    expect(draft.players.player.manaPool.GRAY).toBe(0);
    expect(draft.players.player.maxManaPool.GRAY).toBe(max);
    expect(draft.players.player.hand).toHaveLength(0);
  });
  it('charges exactly two gray mana for Temporal Relocation and restores the same creature without ETB',()=>{
    const s=fixture(),m=put(s,21,1);
    s.players.player.hand=[{cardId:id(5),instanceId:'move'}];
    s.players.player.manaPool.GRAY=1;
    expect(getCardDef(id(5))).toMatchObject({cost:2,manaCost:{colored:{GRAY:2},generic:0}});
    expect(canPlayCard(s,'player','move').valid).toBe(false);
    s.players.player.manaPool.GRAY=2;
    expect(canPlayCard(s,'player','move').valid).toBe(true);
    const draft=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'move',target:{kind:'MINION',instanceId:m.instanceId}}).state;
    expect(draft.players.player.manaPool.GRAY).toBe(0);
    expect(draft.players.player.board[1]).toBeNull();
    expect(draft.players.player.phasedOut).toHaveLength(1);
    next(draft,'ai',7);next(draft,'player',8);
    expect(draft.pendingBoardKeepChoice?.outcome).toBe('GRAY_PHASE_SLOT');
    const result=dispatchAction(draft,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:['gray-slot-5']});
    expect(result.state.players.player.board[5]?.instanceId).toBe(m.instanceId);
    expect(result.events.some(e=>e.type==='BATTLECRY_TRIGGERED')).toBe(false);
  });

  it('trades match time for maximum gray mana only, and grants the recorder once per spell',()=>{
    const s=fixture();s.players.player.maxManaPool.GRAY=10;s.players.player.manaPool.GRAY=8;
    const recorder=put(s,35,0);
    const {state:draft}=cast(s,1);
    expect(draft.players.player.maxManaPool.GRAY).toBe(12);
    expect(draft.players.player.manaPool.GRAY).toBe(6);
    expect(draft.clock.remainingMs.player).toBe(270_000);
    expect(draft.players.player.board[0]).toMatchObject({instanceId:recorder.instanceId,attack:2,maxHealth:3});
    expect(s.players.player.board[0]?.attack).toBe(1);
  });
  it('phases an original army, does not activate Final Trigger or ETB, and restores same instances',()=>{
    const s=fixture();
    const first=put(s,21,1);first.health=1;first.armor=2;
    const second=put(s,9,4);
    const castResult=cast(s,27);
    const {state:draft}=castResult;
    expect(draft.clock.remainingMs.player).toBe(300_000);
    expect(draft.players.player.board.filter(Boolean).map(m=>m?.cardId)).toEqual([id(28),id(28)]);
    next(draft,'ai',7);
    const events=next(draft,'player',8);
    expect(draft.players.player.board[1]).toMatchObject({instanceId:first.instanceId,health:1,armor:2});
    expect(draft.players.player.board[4]?.instanceId).toBe(second.instanceId);
    expect(events.some(e=>e.type==='MINION_SUMMONED')).toBe(false);
  });
  it('uses global turn parity rather than round for even-turn ETB',()=>{
    const s=fixture();
    const {state:draft}=cast(s,14,{slotIndex:3});
    expect(draft.players.player.board[3]).toMatchObject({attack:6,health:6});
    const odd=fixture();odd.turnNumber=7;
    expect(cast(odd,14,{slotIndex:3}).state.players.player.board[3]).toMatchObject({attack:4,health:4});
  });
  it('gives 30s to the current turn, not the match',()=>{
    const s=fixture();s.clock.turnRemainingMs=12_000;
    const {state:draft}=cast(s,23);
    expect(draft.clock.turnRemainingMs).toBe(42_000);
    expect(draft.clock.remainingMs.player).toBe(300_000);
  });
  it('checks exact return slot and preserves nonchosen slots',()=>{
    const s=fixture();const m=put(s,21,1);
    const {state:draft}=cast(s,5,{target:{kind:'MINION',instanceId:m.instanceId}});
    expect(draft.players.player.board[1]).toBeNull();
    next(draft,'ai',7);next(draft,'player',8);
    expect(draft.pendingBoardKeepChoice?.outcome).toBe('GRAY_PHASE_SLOT');
    expect(dispatchAction(draft,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:['gray-slot-5']})
      .state.players.player.board[5]?.instanceId).toBe(m.instanceId);
  });
  it('caps clock recorder by distinct card spends, not ordinary clock ticks',()=>{
    let s=fixture();put(s,35,0);put(s,17,1,'ai');s.clock.turnRemainingMs=80_000;s.clock.activeClockPlayer='player';
    s=dispatchAction(s,{type:'TICK_CLOCK',deltaMs:1000}).state;
    expect(s.players.player.board[0]?.attack).toBe(1);
    for(let i=0;i<4;i++)s=cast(s,1).state;
    expect(s.players.player.board[0]).toMatchObject({attack:4,maxHealth:5,grayClockReactions:3});
  });
  it('removes an enemy keyword for the stamped turn without modifying the printed keyword',()=>{
    const s=fixture();const m=put(s,17,0,'ai');m.keywords.push('FIRST_STRIKE');
    const {state:draft}=cast(s,4,{target:{kind:'MINION',instanceId:m.instanceId}});
    expect(getEffectiveCreatureStats(draft,draft.players.ai.board[0]!).keywords).not.toContain('FIRST_STRIKE');
    next(draft,'ai',7);
    expect(getEffectiveCreatureStats(draft,draft.players.ai.board[0]!).keywords).toContain('FIRST_STRIKE');
  });
  it('reduces only previously entered enemy creatures this turn',()=>{
    const s=fixture();const old=put(s,17,0,'ai');old.enteredBoardAtTurn=s.turnNumber-1;
    put(s,17,1,'ai');put(s,17,0);
    const {state:draft}=cast(s,6);
    expect(getEffectiveCreatureStats(draft,draft.players.ai.board[0]!).attack).toBe(0);
    expect(getEffectiveCreatureStats(draft,draft.players.ai.board[1]!).attack).toBe(3);
    expect(getEffectiveCreatureStats(draft,draft.players.player.board[0]!).attack).toBe(3);
  });
  it('grounds opponent flyers at their next turn, then restores printed Flying',()=>{
    const s=fixture();put(s,22,0,'ai');put(s,22,0);
    const {state:draft}=cast(s,7);
    expect(getEffectiveCreatureStats(draft,draft.players.ai.board[0]!).keywords).toContain('FLYING');
    next(draft,'ai',7);
    expect(getEffectiveCreatureStats(draft,draft.players.ai.board[0]!).keywords).not.toContain('FLYING');
    expect(getEffectiveCreatureStats(draft,draft.players.player.board[0]!).keywords).toContain('FLYING');
    next(draft,'player',8);next(draft,'ai',9);next(draft,'player',10);
    expect(getEffectiveCreatureStats(draft,draft.players.ai.board[0]!).keywords).toContain('FLYING');
  });
  it('requires a legal empty center and summons there (not the first empty slot)',()=>{
    const s=fixture();put(s,17,3);
    expect(()=>cast(s,18)).toThrow();
    s.players.player.hand=[];s.players.player.board[3]=null;
    expect(cast(s,18).state.players.player.board[3]?.cardId).toBe(id(19));
  });
  it('expires the +4 HP after opposite turn and compares only current match clocks',()=>{
    const s=fixture(),m=put(s,17,3);
    const opts={target:{kind:'MINION' as const,instanceId:m.instanceId}};
    const {state:draft}=cast(s,20,opts);
    expect(draft.clock.remainingMs.player).toBe(345_000);
    expect(draft.players.player.board[3]?.health).toBe(9);
    next(draft,'ai',7);expect(draft.players.player.board[3]?.maxHealth).toBe(9);
    next(draft,'player',8);expect(draft.players.player.board[3]?.maxHealth).toBe(5);
  });
  it('lets the archmage return on exactly owner turn six, with no second ETB',()=>{
    const s=fixture();const {state:chosen}=cast(s,26,{slotIndex:5});
    const {state:draft}=dispatchAction(chosen,{type:"RESOLVE_BOARD_KEEP_CHOICE",playerId:"player",instanceIds:["gray-v2-phase-6"]});
    expect(draft.players.player.board[5]).toBeNull();
    for(let i=1;i<=6;i++){next(draft,'ai',5+i*2);next(draft,'player',6+i*2);
      if(i<6)expect(draft.players.player.board[5]).toBeNull();}
    expect(draft.players.player.board[5]).toMatchObject({attack:12,health:12,keywords:expect.arrayContaining(['UNTIRING'])});
    expect(draft.players.player.phasedOut).toHaveLength(0);
  });
  it('draws 1 immediately, then on the two stated global boundaries',()=>{
    const s=fixture(), before=s.players.player.deck.length;
    const {state:draft}=cast(s,25);
    expect(draft.players.player.deck.length).toBe(before-1);
    next(draft,'ai',7);expect(draft.players.player.deck.length).toBe(before-1);
    next(draft,'player',8);expect(draft.players.player.deck.length).toBe(before-3);
    next(draft,'ai',9);expect(draft.players.player.deck.length).toBe(before-3);
    next(draft,'player',10);expect(draft.players.player.deck.length).toBe(before-5);
  });
  it('summons only passengers that fit and keeps the station even when no passenger can enter',()=>{
    const s=fixture();
    for(let i=0;i<6;i++)put(s,17,i);
    const {state:draft}=cast(s,11);
    expect(draft.players.player.field?.cardId).toBe(id(11));
    expect(draft.players.player.board.filter(m=>m?.cardId===id(12))).toHaveLength(0);
    next(draft,'ai',7);
    expect(draft.players.player.board.filter(m=>m?.cardId===id(12))).toHaveLength(0);
    next(draft,'player',8);
    expect(draft.players.player.board.filter(m=>m?.cardId===id(12))).toHaveLength(1);
    expect(getCardDef(id(12))).toMatchObject({collectible:false,color:'WHITE',rarity:'COMMON',cost:0,attack:1,health:2});
    const station=draft.players.player.field!;
    const tapped=dispatchAction(draft,{type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'FIELD',
      instanceId:station.instanceId,abilityId:id(11)+'-tap'}).state;
    expect(tapped.clock.remainingMs.player).toBe(255_000);
    const queued=tapped.players.player.timeJobs?.find(job=>job.kind==='TRAIN');
    expect(queued).toBeDefined();
    expect(queued?.kind).toBe('TRAIN');
    const turns=queued!.turns;
    expect([1,2]).toContain(turns);
    const count=queued?.kind==='TRAIN'?queued.count:0;
    expect(count).toBeGreaterThanOrEqual(0);
    expect(count).toBeLessThanOrEqual(3);
    next(tapped,'ai',9);next(tapped,'player',10);
    expect(tapped.players.player.timeJobs?.length).toBe(turns===2?1:0);
    next(tapped,'ai',11);next(tapped,'player',12);
    expect(tapped.players.player.timeJobs).toEqual([]);
    expect(tapped.clock.remainingMs.player).toBe(255_000+(count>0?15_000:0));
    expect(tapped.players.player.board.filter(m=>m?.cardId===id(12))).toHaveLength(1);
    expect(tapped.players.player.field?.instanceId).toBe(station.instanceId);
  });
  it('odd clockwork gets its permanent buff and Reach on odd global turns only',()=>{
    const even=fixture();
    const odd=fixture();odd.turnNumber=7;
    const evenGolem=cast(even,15,{slotIndex:3}).state.players.player.board[3];
    const oddGolem=cast(odd,15,{slotIndex:3}).state.players.player.board[3];
    expect(evenGolem).toMatchObject({attack:5,health:5});
    expect(evenGolem?.keywords).not.toContain('REACH');
    expect(oddGolem).toMatchObject({attack:6,health:6,keywords:expect.arrayContaining(['REACH'])});
  });
  it('persists the dragon activation limit across its owner turn refill and phase return',()=>{
    const s=fixture();const m=put(s,22,1);m.summoningSickness=false;
    const action={type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'MINION',instanceId:m.instanceId,abilityId:id(22)+'-tap'} as const;
    const first=dispatchAction(s,action).state;
    expect(first.players.player.board[1]).toBeNull();
    next(first,'ai',7);next(first,'player',8);
    const second=dispatchAction(first,action).state;
    next(second,'ai',9);next(second,'player',10);
    expect(applyTurnStartManaAndUntap(second.players.player).board[1]?.activatedUseCount).toBe(2);
    expect(()=>dispatchAction(second,action)).toThrow();
  });
});
