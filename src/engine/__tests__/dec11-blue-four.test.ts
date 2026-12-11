import { describe, expect, it } from 'vitest';
import {
  bounceCreature, canPlayCard, createMatch, dispatchAction, getAllCards, getCardDef, getValidTargetsForCard,
  placeMinionInSlot, startTurn, withInstanceManaCost, type GameState, type PlayerId,
} from '..';

function setup() {
  const s = createMatch({playerDeckId:'blue_deck', aiDeckId:'red_deck', aiDifficulty:'normal', seed:67}).state;
  s.phase = 'PLAYING';
  s.activePlayer = 'player';
  s.turnStep = 'MAIN_1';
  s.turnNumber = 10;
  s.players.player.manaPool.BLUE = s.players.player.maxManaPool.BLUE = 12;
  return s;
}

function cast(s: GameState, cardId: string, targetId?: string) {
  const instanceId = 'cast-' + cardId;
  s.players.player.hand.push({ instanceId, cardId });
  return dispatchAction(s, {
    type:'PLAY_CARD', playerId:'player', instanceId,
    ...(targetId && { target:{kind:'MINION' as const, instanceId:targetId} }),
  }).state;
}
function tick(s: GameState, active: PlayerId) {
  s.turnNumber++;
  s.activePlayer = active;
  startTurn(s, active, []);
}

describe('confirmed December Blue additions', () => {
  it('adds two Wet stacks only to the selected enemy creature', () => {
    const s = setup();
    const def = getCardDef('dec11-blue-002');
    placeMinionInSlot(s,'player',def,'friend',0);
    placeMinionInSlot(s,'ai',def,'enemy',0);
    const after = cast(s,'dec11-blue-001','enemy');
    expect(after.players.player.manaPool.BLUE).toBe(11);
    expect(after.players.ai.board[0]?.statuses.wet).toBe(2);
    expect(after.players.player.board[0]?.statuses.wet).toBe(0);
  });

  it('draws immediately, then grants one maximum Blue and refills that pip on caster’s next turn only', () => {
    const s = setup();
    const beforeDeck = s.players.player.deck.length;
    const after = cast(s,'dec11-blue-006');
    expect(after.players.player.deck.length).toBe(beforeDeck - 1);
    expect(after.players.player.maxManaPool.BLUE).toBe(12);
    tick(after,'ai');
    expect(after.players.player.maxManaPool.BLUE).toBe(12);
    tick(after,'player');
    expect(after.players.player.maxManaPool.BLUE).toBe(13);
    expect(after.players.player.manaPool.BLUE).toBe(13);
    tick(after,'ai');
    tick(after,'player');
    expect(after.players.player.maxManaPool.BLUE).toBe(13);
  });

  it('bounces only the friendly printed-2 creature and preserves its colored discount across cast and later bounce', () => {
    const s = setup();
    const blueTwo = getAllCards().find(c => c.type === 'CREATURE' && c.color === 'BLUE' && c.cost === 2 && c.collectible && !c.retired)!;
    expect(blueTwo).toBeDefined();
    placeMinionInSlot(s,'player',blueTwo,'two',0);
    placeMinionInSlot(s,'player',getCardDef('dec11-blue-002'),'one',1);
    placeMinionInSlot(s,'ai',blueTwo,'enemy-two',0);
    s.players.player.hand.push({cardId:'dec11-blue-057',instanceId:'jump'});
    expect(getValidTargetsForCard(s,'player','jump')).toEqual([{kind:'MINION',instanceId:'two'}]);
    const result = dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'jump',target:{kind:'MINION',instanceId:'two'}});
    const returned = result.state.players.player.hand.find(c => c.instanceId === 'two')!;
    expect(returned.coloredManaDiscount).toEqual({BLUE:2});
    expect(withInstanceManaCost(blueTwo, returned).cost).toBe(0);
    expect(result.state.players.player.board[0]).toBeNull();
    const played = dispatchAction(result.state,{type:'PLAY_CARD',playerId:'player',instanceId:'two',slotIndex:0}).state;
    expect(played.players.player.board[0]?.coloredManaDiscount).toEqual({BLUE:2});
    bounceCreature(played, 'two', []);
    expect(played.players.player.hand.find(c => c.instanceId === 'two')?.coloredManaDiscount).toEqual({BLUE:2});
    expect(getCardDef(blueTwo.id).cost).toBe(2);
  });

  it('destroys four own maximum Blue immediately and heals once on global turn +3', () => {
    const s = setup();
    s.players.player.hero.hp = 21;
    s.players.ai.hero.hp = 20;
    s.players.ai.maxManaPool.BLUE = 11;
    s.players.player.hand.push({cardId:'dec11-blue-068',instanceId:'flood'});
    s.players.player.maxManaPool.BLUE = 3;
    expect(canPlayCard(s,'player','flood').valid).toBe(false);
    s.players.player.maxManaPool.BLUE = 12;
    const after = dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'flood'}).state;
    expect(after.players.player.maxManaPool.BLUE).toBe(8);
    expect(after.players.ai.maxManaPool.BLUE).toBe(11);
    expect(after.players.player.hero.hp).toBe(21);
    tick(after,'ai');
    tick(after,'player');
    expect(after.players.player.hero.hp).toBe(21);
    tick(after,'ai');
    expect(after.players.player.hero.hp).toBe(29);
    expect(after.players.ai.hero.hp).toBe(20);
    tick(after,'player');
    expect(after.players.player.hero.hp).toBe(29);
  });
});
