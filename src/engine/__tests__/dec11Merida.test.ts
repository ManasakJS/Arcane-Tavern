import { describe, expect, it } from 'vitest';
import { canPlayCard, createMatch, dispatchAction, getCardDef } from '..';
import { placeMinionInSlot } from '../effects';

const id = 'dec11-blue-042';
const play = {type:'PLAY_CARD',playerId:'player',instanceId:'merida',slotIndex:3} as const;

function setup() {
  const state = createMatch({playerDeckId:'blue_deck',aiDeckId:'white_deck',seed:42,aiDifficulty:'normal'}).state;
  state.phase = 'PLAYING';
  state.activePlayer = 'player';
  state.turnStep = 'MAIN_1';
  state.players.player.hand = [{cardId:id,instanceId:'merida'}];
  state.players.player.manaPool.BLUE = 10;
  return state;
}

describe('Merida of the Snow Tide', () => {
  it('charges ten blue mana and applies Wet before Freeze, only to enemy creatures', () => {
    const state = setup();
    expect(getCardDef(id)).toMatchObject({type:'CREATURE',rarity:'LEGENDARY',cost:10,attack:6,health:10,keywords:['ETB']});
    const crab = getCardDef('dec11-blue-002');
    placeMinionInSlot(state,'player',crab,'ally',2);
    placeMinionInSlot(state,'ai',crab,'flank',0);
    placeMinionInSlot(state,'ai',crab,'center',3);
    state.players.ai.board[3]!.statuses.wet = 2;
    const result = dispatchAction(state,play);
    expect(result.state.players.player.manaPool.BLUE).toBe(0);
    expect(result.state.players.player.board[3]?.cardId).toBe(id);

    const statusEvents = result.events.filter(e=>e.type==='STATUS_APPLIED');
    expect(statusEvents.map(e=>[e.status,e.target])).toEqual([
      ['wet',{kind:'MINION',instanceId:'flank'}], ['wet',{kind:'MINION',instanceId:'center'}],
      ['freeze',{kind:'MINION',instanceId:'flank'}], ['freeze',{kind:'MINION',instanceId:'center'}],
    ]);
    expect(result.state.players.player.board[2]?.statuses).toMatchObject({wet:0,freeze:0});
    for(const owner of ['player','ai'] as const) {
      expect(result.state.players[owner].hero.statuses).toMatchObject({wet:0,freeze:0});
    }
  });

  it('is playable without enemy creatures and cannot use another color for the last pip', () => {
    const state = setup();
    state.players.player.manaPool.BLUE = 9;
    state.players.player.manaPool.RED = 5;
    expect(canPlayCard(state,'player','merida').valid).toBe(false);
    state.players.player.manaPool.BLUE = 10;
    expect(canPlayCard(state,'player','merida').valid).toBe(true);
    expect(dispatchAction(state,play).events.some(e=>e.type==='BATTLECRY_TRIGGERED'&&e.cardId===id)).toBe(true);
  });
});
