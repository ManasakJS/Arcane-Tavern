import { describe, expect, it } from 'vitest';
import { canPlayCard, createMatch, dispatchAction, getCardDef } from '..';
import { placeMinionInSlot,startTurn } from '../effects';
import {isFrozen} from '../types';

const id = 'dec11-blue-042';
const play = {type:'PLAY_CARD',playerId:'player',instanceId:'merida',slotIndex:3} as const;

function setup() {
  const state = createMatch({playerDeckId:'blue_deck',aiDeckId:'white_deck',seed:42,aiDifficulty:'normal'}).state;
  state.phase = 'PLAYING';
  state.activePlayer = 'player';
  state.turnStep = 'MAIN_1';
  state.players.player.hand = [{cardId:id,instanceId:'merida'}];
  state.players.player.manaPool.BLUE = 8;
  return state;
}

describe('Merida of the Snow Tide', () => {
  it('GBR B148 pays eight and continuously freezes both boards through two future turns each, including entrants', () => {
    const state = setup();
    expect(getCardDef(id)).toMatchObject({type:'CREATURE',rarity:'LEGENDARY',cost:8,attack:5,health:9,keywords:['ETB']});
    const crab = getCardDef('dec11-blue-002');
    placeMinionInSlot(state,'player',crab,'ally',2);
    placeMinionInSlot(state,'ai',crab,'flank',0);
    placeMinionInSlot(state,'ai',crab,'center',3);
    // A fresh cast counts as another Freeze application for Snowball even if a target was already Frozen.
    state.players.ai.board[3]!.statuses.freeze=1;
    const freezeBefore=state.creatureFreezeApplications??0;
    const result = dispatchAction(state,play);
    const next=result.state;
    expect(next.creatureFreezeApplications).toBe(freezeBefore+4);
    expect(next.players.player.manaPool.BLUE).toBe(0);
    expect(next.players.player.board[3]?.cardId).toBe(id);
    const deadline=next.turnNumber+4;
    expect(next.gbrBlueFreezeFieldThroughTurn).toBe(deadline);
    const statusEvents = result.events.filter(e=>e.type==='STATUS_APPLIED');
    expect(statusEvents.map(e=>e.status)).toEqual(Array(4).fill('freeze'));
    for(const owner of ['player','ai'] as const) {
      expect(next.players[owner].hero.statuses).toMatchObject({wet:0,freeze:0});
      for(const minion of next.players[owner].board.filter(Boolean)) {
        expect(minion!.statuses.prisonFreezeThroughTurn).toBe(deadline);
        expect(isFrozen(minion!.statuses)).toBe(true);
      }
    }
    for(let i=1;i<=4;i++){
      const owner=i%2?'ai':'player';
      next.turnNumber++;next.activePlayer=owner;startTurn(next,owner,[]);
      expect(isFrozen(next.players.player.board[2]!.statuses)).toBe(true);
      expect(isFrozen(next.players.ai.board[3]!.statuses)).toBe(true);
      if(i===4){
        const late=placeMinionInSlot(next,'player',crab,'late-entry',5);
        expect(late.statuses.prisonFreezeThroughTurn).toBe(deadline);
        const immune=placeMinionInSlot(next,'player',getCardDef('gbr-v2-blue-151'),'immune',6);
        expect(isFrozen(immune.statuses)).toBe(false);
      }
    }
    next.turnNumber++;next.activePlayer='ai';startTurn(next,'ai',[]);
    expect(isFrozen(next.players.player.board[2]!.statuses)).toBe(false);
    expect(isFrozen(next.players.player.board[5]!.statuses)).toBe(false);
    expect(isFrozen(placeMinionInSlot(next,'ai',crab,'after-end',6).statuses)).toBe(false);
  });

  it('is playable without enemy creatures and cannot use another color for the last pip', () => {
    const state = setup();
    state.players.player.manaPool.BLUE = 7;
    state.players.player.manaPool.RED = 5;
    expect(canPlayCard(state,'player','merida').valid).toBe(false);
    state.players.player.manaPool.BLUE = 8;
    expect(canPlayCard(state,'player','merida').valid).toBe(true);
    expect(dispatchAction(state,play).events.some(e=>e.type==='BATTLECRY_TRIGGERED'&&e.cardId===id)).toBe(true);
  });
});
