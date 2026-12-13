import {describe, expect, it} from 'vitest';
import {canPlayCard, createMatch, dispatchAction, getAllDecks, getCardDef, getCollectibleCards, type GameState, type PlayerId} from '..';
import {getBoardKeepChoiceCandidates} from '../reducer';
import {bounceCreature, placeMinionInSlot, resolveEffects, startTurn} from '../effects';
import {validateDeckSubmission} from '../../../server/deckValidator';
import retired from '../../data/blue-rework-retired.json';

const id = (row:number) => 'dec11-blue-'+String(row).padStart(3,'0');
function setup() {
  const state = createMatch({playerDeckId:'blue_deck',aiDeckId:'red_deck',aiDifficulty:'normal',seed:29}).state;
  state.phase='PLAYING'; state.turnStep='MAIN_1'; state.activePlayer='player'; state.turnNumber=4;
  state.timeOfDay='DAY';
  state.players.player.hand=[];
  state.players.player.manaPool.BLUE=40;
  state.players.player.maxManaPool.BLUE=40;
  return state;
}
function hand(s:GameState,i:number) {
  s.players.player.hand.push({cardId:id(i),instanceId:'spell'+i});
  return 'spell'+i;
}
function minion(s:GameState,p:PlayerId,slot:number,cardId=id(2)) {
  return placeMinionInSlot(s,p,getCardDef(cardId),p+slot,slot);
}

describe('December 11 blue set', () => {
  it('retires the exact 50 old cards, keeps backward lookup and all preset decks legal', () => {
    expect(retired).toHaveLength(50);
    expect(getCollectibleCards().filter(c=>retired.includes(c.id))).toHaveLength(0);
    expect(retired.every(i=>getCardDef(i).retired)).toBe(true);
    expect(getAllDecks().every(d=>validateDeckSubmission({deckId:d.id,cardIds:d.cardIds}).cardIds.length===40)).toBe(true);
  });

  it('checks the zero-cost spell mana condition without spending any and enforces its Wet target floor', () => {
    const s=setup();
    const mist=hand(s,3);
    const undertow=hand(s,8);
    minion(s,'ai',2).statuses.wet=2;
    s.players.player.manaPool.BLUE=0;
    expect(canPlayCard(s,'player',mist).valid).toBe(false);
    s.players.player.manaPool.BLUE=1;
    const target={kind:'MINION',instanceId:'ai2'} as const;
    const after=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:mist,target}).state;
    expect(after.players.player.manaPool.BLUE).toBe(1);
    expect(after.players.ai.board[2]?.statuses.wet).toBe(3);
    after.players.player.manaPool.BLUE=10;
    after.players.ai.board[2]!.statuses.wet=1;
    expect(canPlayCard(after,'player',undertow).valid).toBe(false);
    after.players.ai.board[2]!.statuses.wet=2;
    expect(canPlayCard(after,'player',undertow).valid).toBe(true);
  });

  it('spends all blue mana rather than the client-submitted value for Arcane Sphere', () => {
    const s=setup(), spell=hand(s,37);
    minion(s,'player',0,id(35));
    minion(s,'ai',3,id(35));
    s.players.player.manaPool.BLUE=9;
    s.players.player.manaPool.RED=7;
    const next=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:spell,xValue:1}).state;
    expect(next.players.player.manaPool).toMatchObject({BLUE:0,RED:7});
    expect(next.players.player.board[0]?.health).toBe(14);
    expect(next.players.ai.board[3]?.health).toBe(14);
  });

  it('ticks rain on exactly three future global turn starts, never immediately', () => {
    const s=setup(), spell=getCardDef(id(26));
    minion(s,'player',0); minion(s,'ai',0);
    resolveEffects(s,'player',spell,'rain',undefined,[]);
    expect(s.players.player.board[0]?.statuses.wet).toBe(0);
    for (let i=0;i<3;i++) {
      startTurn(s,i%2 ? 'player':'ai',[]);
      expect(s.players.player.scheduledBlueEffects?.[0]?.turns).toBe(i===2 ? undefined : 2-i);
      expect(s.players.player.board[0]?.statuses.wet).toBeGreaterThan(0);
      expect(s.players.ai.board[0]?.statuses.wet).toBeGreaterThan(0);
    }
    const events: Parameters<typeof startTurn>[2]=[];
    startTurn(s,'player',events);
    expect(events.some(e=>e.type==='STATUS_APPLIED' && e.status==='wet')).toBe(false);
  });

  it('Circling Current requires a non-token non-Legendary choice from each side and returns only those two', () => {
    const s=setup(), spell=hand(s,33);
    minion(s,'player',0); minion(s,'player',1,id(35)); minion(s,'player',2,id(69));
    minion(s,'ai',0); minion(s,'ai',1);
    const prompt=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:spell}).state;
    expect(getBoardKeepChoiceCandidates(prompt,'player').map(m=>m.instanceId)).toEqual(['player0']);
    const chosen=dispatchAction(prompt,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:['player0']}).state;
    const settled=dispatchAction(chosen,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'ai',instanceIds:['ai0']}).state;
    expect(settled.players.player.board[1]).not.toBeNull();
    expect(settled.players.player.board[2]).not.toBeNull();
    expect(settled.players.ai.board[1]).not.toBeNull();
    expect(settled.players.player.hand.find(c=>c.instanceId==='player0')).toBeDefined();
    expect(settled.players.ai.hand.find(c=>c.instanceId==='ai0')).toBeDefined();
  });

  it('replaces a bounced sprite with an ability-less 2/4 echo and does not chain', () => {
    const s=setup(); minion(s,'player',0,id(56));
    bounceCreature(s,'player0',[]);
    const echo=s.players.player.board[0];
    expect(echo).toMatchObject({cardId:id(69),attack:2,health:4,keywords:[]});
    bounceCreature(s,echo!.instanceId,[]);
    expect(s.players.player.board[0]).toBeNull();
  });

  it('tracks the Buoy Keeper limit across turn refresh and bounce', () => {
    let s=setup(); const keeper=minion(s,'player',0,id(21));
    keeper.summoningSickness=false;
    s.players.player.resources.BLUE=10;
    for(let i=0;i<2;i++){
      s=dispatchAction(s,{type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'MINION',instanceId:'player0',abilityId:id(21)+'-tap'}).state;
      s.players.player.board[0]!.tapped=false;
      s.players.player.board[0]!.activatedUsedThisTurn=false;
    }
    bounceCreature(s,'player0',[]);
    s=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'player0',slotIndex:0}).state;
    s.players.player.board[0]!.summoningSickness=false;
    expect(s.players.player.board[0]?.activatedUseCount).toBe(2);
    expect(()=>dispatchAction(s,{type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'MINION',instanceId:'player0',abilityId:id(21)+'-tap'})).toThrow('per-card limit');
  });
});
