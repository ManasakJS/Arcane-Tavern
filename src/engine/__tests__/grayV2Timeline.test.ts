import {describe,it,expect} from 'vitest';
import {createCardPractice} from '../cardPractice';
import {createMatch,dispatchAction} from '../reducer';
import {getCardDef} from '../cardRegistry';
import {placeMinionInSlot,emitClockUpdated} from '../effects';
import type {GameEvent} from '../events';
import type {GameState,PlayerId,FieldInstance} from '../types';
import {finishGrayV2Afk} from '../grayV2';
import {GRAY_V2_REST_PLATFORM,GRAY_V2_SACRED_TIMELINE,beginGrayV2AutoTurn,isGrayV2AutoTurn,grayV2TimelineOptions,advanceGrayV2TimelineOnClock,resolveGrayV2TimelinePower} from '../grayV2Timeline';
import {computeAutoSeatAction,isAiPriority} from '../pveActions';
import {projectStateForSeat} from '../../../server/projection';
import {computeProjectedPlayOptions} from '../../../server/playOptions';

const setup=()=>{
  const s=createCardPractice(GRAY_V2_REST_PLATFORM,29)!;
  for(const p of Object.values(s.players)){p.board.fill(null);p.hand=[];p.deck=[];p.graveyard=[];p.field=null;delete p.grayV2Timeline;}
  s.phase='PLAYING';s.activePlayer='player';s.turnStep='MAIN_1';s.turnNumber=8;
  s.clock.remainingMs={player:900000,ai:900000};s.clock.activeClockPlayer='player';
  return s;
};
const restField=(s:GameState,owner:PlayerId='player'):FieldInstance=>s.players[owner].field={cardId:GRAY_V2_REST_PLATFORM,instanceId:'platform-'+owner,ownerId:owner,biome:'CHRONOS',tapped:false,activatedUsedThisTurn:false};

describe('Gray V2 platform rest and Sacred Timeline',()=>{
  it('real platform Tap delegates current seat, AFK counts twice, and marker persists through discard only until completed turn',()=>{
    const s=setup(),f=restField(s),p=s.players.player;
    f.grayV2RestAfks=1;
    const tapped=dispatchAction(s,{type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'FIELD',instanceId:f.instanceId,abilityId:'gray-v2-090-rest'}).state;
    expect(tapped.players.player.field?.tapped).toBe(true);
    expect(isGrayV2AutoTurn(tapped,'player')).toBe(true);
    expect(isAiPriority(tapped)).toBe(true);
    expect(computeProjectedPlayOptions(tapped,'player').playableAbilities.every(x=>!x.valid)).toBe(true);
    // Deliberate AI play under takeover must not lose the AFK reward.
    tapped.players.player.grayV2ActedAtTurn=tapped.turnNumber;
    const end=dispatchAction(tapped,{type:'END_TURN',playerId:'player'});
    const owner=end.state.players.player;
    expect(owner.grayV2LastOwnTurnWasAfk).toBe(true);
    expect(owner.grayV2AutoTurn).toBeUndefined();
    expect(owner.field?.grayV2RestAfks).toBe(0);
    expect(owner.hand).toHaveLength(1);
    const reward=getCardDef(owner.hand[0]!.cardId);
    expect(['RARE','EPIC']).toContain(reward.rarity);expect(reward.colors).toEqual(['GRAY']);
    expect((owner.hand[0]!.coloredManaDiscount?.GRAY??0)+(owner.hand[0]!.coloredManaDiscount?.GENERIC??0)).toBe(Math.min(3,reward.cost));
    expect(end.events.filter(e=>e.type==='GRAY_V2_AFK_COMPLETED')).toHaveLength(1);
    expect(p.grayV2LastOwnTurnWasAfk).toBeUndefined();
  });
  it('controller uses actual mirrored AI actions and ends the same owner turn',()=>{
    const s=setup();s.players.player.hand=[{cardId:'gray-v2-012',instanceId:'real-play'}];
    s.players.player.manaPool.GRAY=5;
    beginGrayV2AutoTurn(s,'player');
    const action=computeAutoSeatAction(s,'player','hard');
    expect(action?.type).toBe('PLAY_CARD');
    expect(action).toMatchObject({playerId:'player',instanceId:'real-play'});
    const result=dispatchAction(s,action!);
    expect(result.state.players.player.hand.some(c=>c.instanceId==='real-play')).toBe(false);
    expect(result.state.players.player.board.some(m=>m?.cardId==='gray-v2-012')).toBe(true);
    expect(result.state.players.player.grayV2ActedAtTurn).not.toBe(result.state.turnNumber);
    expect(dispatchAction(result.state,{type:'END_TURN',playerId:'player'}).state.players.player.grayV2AutoTurn).toBeUndefined();
  });
  it('both initial-deck contracts produce ordered unique private assignments and use an Altar instead of deck/hand',()=>{
    const ids=Array(39).fill('gray-v2-012').concat(GRAY_V2_SACRED_TIMELINE);
    let s=createMatch({playerDeckId:'gray-timeline',aiDeckId:'gray-timeline',aiDifficulty:'hard',playerColor:'GRAY',aiColor:'GRAY',playerDeckCardIds:ids,aiDeckCardIds:ids,seed:26}).state;
    for(const seat of ['player','ai'] as const){
      expect(s.players[seat].grayV2Timeline).toEqual({powers:[],fired:0});
      expect([...s.players[seat].deck,...s.players[seat].hand].filter(c=>c.cardId===GRAY_V2_SACRED_TIMELINE)).toHaveLength(0);
      expect(s.players[seat].altars?.filter(a=>a?.cardId===GRAY_V2_SACRED_TIMELINE)).toHaveLength(1);
      s=dispatchAction(s,{type:'CONFIRM_MULLIGAN',playerId:seat,replaceInstanceIds:[]}).state;
    }
    for(let i=0;i<8;i++){
      const choice=s.pendingBoardKeepChoice!,owner=choice.playerId;
      expect(choice.outcome).toBe('GRAY_V2_TIMELINE_SETUP');
      expect(choice.eligibleInstanceIds).toHaveLength(4-i%4);
      const projected=projectStateForSeat(s,owner==='player'?'ai':'player');
      expect(projected.players.ai.grayV2Timeline).toBeUndefined();
      expect(projected.pendingBoardKeepChoice?.eligibleInstanceIds).toBeUndefined();
      const action=computeProjectedPlayOptions(s,owner).boardKeepChoice;
      expect(action?.modeOptions).toHaveLength(4-i%4);
      s=dispatchAction(s,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:owner,instanceIds:[choice.eligibleInstanceIds![0]]}).state;
    }
    expect(s.pendingBoardKeepChoice).toBeUndefined();
    for(const p of Object.values(s.players))expect(p.grayV2Timeline?.powers).toEqual(grayV2TimelineOptions.map(x=>x.id));
  });
  it('clock threshold crossings fire in order once, even if clock later increases; cannot cast from hand',()=>{
    const s=setup(),p=s.players.player;
    p.grayV2Timeline={powers:['ROAR','IDLE','JESTER','GIANTS'],fired:0};
    const m=placeMinionInSlot(s,'player',getCardDef('gray-v2-012'),'victim',0);
    const attack=m.attack,health=m.maxHealth;
    s.clock.remainingMs.player=400000;const e:GameEvent[]=[];
    emitClockUpdated(s,e);
    expect(e.filter(x=>x.type==='GRAY_V2_TIMELINE_TRIGGER').map(x=>x.stage)).toEqual([0,1]);
    expect([m.attack,m.maxHealth]).toEqual([attack+2,health+2]);expect(p.grayV2Timeline.fired).toBe(2);
    expect(isGrayV2AutoTurn(s,'player')).toBe(true);
    expect(p.hand).toHaveLength(4);
    s.clock.remainingMs.player=800000;advanceGrayV2TimelineOnClock(s,e);
    s.clock.remainingMs.player=400000;advanceGrayV2TimelineOnClock(s,e);
    expect(p.grayV2Timeline.fired).toBe(2);
    p.hand.push({cardId:GRAY_V2_SACRED_TIMELINE,instanceId:'sacred'});
    p.manaPool.GRAY=40;p.maxManaPool.GRAY=40;
    expect(()=>dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'sacred'})).toThrow();
    expect(s.clock.remainingMs.player).toBe(400000);expect(p.grayV2Timeline?.fired).toBe(2);
  });
  it('last-stage giants only replace creatures actually phased; duplicates allowed, armor 6..8, no giant expiry',()=>{
    const s=setup(),p=s.players.player,events:GameEvent[]=[];
    for(let i=0;i<3;i++)placeMinionInSlot(s,'player',getCardDef('gray-v2-012'),'source-'+i,i);
    resolveGrayV2TimelinePower(s,'player','GIANTS',3,events);
    expect(p.phasedOut).toHaveLength(3);
    const giants=p.board.filter(m=>!!m);
    expect(giants).toHaveLength(3);
    for(const g of giants){
      expect(g!.cardId).toMatch(/^dec12-gray-04[1-4]$/);expect(g!.armor).toBeGreaterThanOrEqual(6);expect(g!.armor).toBeLessThanOrEqual(8);
      expect('grayDragonReturnTurn' in g!).toBe(false);
    }
  });
  it('ordinary two idle turns count once each; no reward on non-AFK or bank defeat',()=>{
    const s=setup(),field=restField(s),events:GameEvent[]=[];
    finishGrayV2Afk(s,'player',true,events);expect(field.grayV2RestAfks).toBe(1);
    s.turnNumber+=2;s.players.player.grayV2ActedAtTurn=s.turnNumber;finishGrayV2Afk(s,'player',false,events);
    expect(field.grayV2RestAfks).toBe(1);expect(s.players.player.hand).toHaveLength(0);
    s.turnNumber+=2;finishGrayV2Afk(s,'player',false,events);expect(field.grayV2RestAfks).toBe(0);
    expect(s.players.player.hand).toHaveLength(1);
    s.players.player.grayV2Timeline={powers:['ROAR','IDLE','JESTER','GIANTS'],fired:0};
    s.clock.remainingMs.player=0;advanceGrayV2TimelineOnClock(s,events);
    expect(s.players.player.grayV2Timeline.fired).toBe(0);
  });
});
