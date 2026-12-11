import { describe, expect, it } from 'vitest';
import {
  canActivateAbility, canPlayCard, createMatch, dispatchAction, getAdjacentMoveSlots,
  getCardDef, getFreeBoardSlots, placeMinionInSlot, setCreatureTapped, startTurn,
  type GameState, type PlayerId,
} from '..';

function setup() {
  const state = createMatch({playerDeckId:'blue_deck', aiDeckId:'red_deck', aiDifficulty:'normal', seed:74}).state;
  state.phase = 'PLAYING';
  state.activePlayer = 'player';
  state.turnStep = 'MAIN_1';
  state.turnNumber = 8;
  state.players.player.maxManaPool.BLUE = 20;
  state.players.player.manaPool.BLUE = 20;
  return state;
}
function advance(s: GameState, who: PlayerId) {
  s.activePlayer = who;
  s.turnNumber++;
  startTurn(s, who, []);
}
const tentacles = {
  type:'ACTIVATE_ABILITY', playerId:'player', sourceKind:'MINION', abilityId:'octopus-grapple',
  instanceId:'octopus',
} as const;

describe('December 11 timed blue mechanics', () => {
  it('grapples only a lower-effective-ATK creature directly opposite; independently skips enemy one and self two owner untaps', () => {
    const s = setup();
    const octopus = placeMinionInSlot(s,'player',getCardDef('dec11-blue-051'),'octopus',3);
    octopus.summoningSickness = false;
    octopus.tapped = false;
    const defender = placeMinionInSlot(s,'ai',getCardDef('dec11-blue-002'),'front',3);
    const neighbor = placeMinionInSlot(s,'ai',getCardDef('dec11-blue-002'),'side',2);
    defender.attack = 2;
    const valid = () => canActivateAbility(s,'player','MINION','octopus','octopus-grapple').valid;
    expect(valid()).toBe(false);
    octopus.attack = 3;
    expect(valid()).toBe(true);
    defender.keywords.push('UNTAPPABLE');
    expect(valid()).toBe(false);
    defender.keywords.pop();
    const {state: after} = dispatchAction(s, tentacles);
    expect(after.players.player.board[3]?.tapped).toBe(true);
    expect(after.players.ai.board[3]?.tapped).toBe(true);
    expect(after.players.ai.board[2]?.tapped).toBe(neighbor.tapped);
    advance(after,'ai');
    expect(after.players.ai.board[3]?.tapped).toBe(true);
    setCreatureTapped(after,'ai',after.players.ai.board[3]!,false,[]);
    expect(after.players.ai.board[3]?.tapped).toBe(true);
    advance(after,'player');
    expect(after.players.player.board[3]?.tapped).toBe(true);
    advance(after,'ai');
    expect(after.players.ai.board[3]?.tapped).toBe(false);
    advance(after,'player');
    expect(after.players.player.board[3]?.tapped).toBe(true);
    advance(after,'ai');
    advance(after,'player');
    expect(after.players.player.board[3]?.tapped).toBe(false);
  });

  it('blocks both Center slots for two future turns, without deleting occupants or blocking other lanes', () => {
    const s = setup();
    placeMinionInSlot(s, 'ai', getCardDef('dec11-blue-002'), 'enemy-center',3);
    placeMinionInSlot(s, 'player', getCardDef('dec11-blue-002'), 'near-center',2);
    s.players.player.hand = [{instanceId:'prison',cardId:'dec11-blue-054'},{instanceId:'crab',cardId:'dec11-blue-002'}];
    const {state: after} = dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'prison'});
    expect(after.players.ai.board[3]?.instanceId).toBe('enemy-center');
    expect(canPlayCard(after,'player','crab',undefined,3).valid).toBe(false);
    expect(canPlayCard(after,'player','crab',undefined,4).valid).toBe(true);
    expect(getAdjacentMoveSlots(after,{kind:'MINION',instanceId:'near-center'})).toEqual([1]);
    after.players.ai.board[3] = null;
    expect(getFreeBoardSlots(after.players.ai)).not.toContain(3);
    advance(after,'ai');
    expect(getFreeBoardSlots(after.players.ai)).not.toContain(3);
    advance(after,'player');
    expect(getFreeBoardSlots(after.players.player)).not.toContain(3);
    advance(after,'ai');
    expect(getFreeBoardSlots(after.players.player)).toContain(3);
    expect(getFreeBoardSlots(after.players.ai)).toContain(3);
  });
});
