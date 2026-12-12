import { describe, expect, it } from 'vitest';
import { projectEventsForSeat, projectStateForSeat, remapActionFromClient } from '../../../server/projection';
import {
  createMatch, dispatchAction, getCardDef, resolveEffects, computeNextAiAction,
  END_TURN_HAND_LIMIT, type DrawHandDestination, type GameEvent, type GameState,
} from '..';

function game(): GameState {
  const cards = Array.from({ length:30 }, () => 'dawn_squire');
  const { state: s0 } = createMatch({ playerDeckId: 'yellow_deck', aiDeckId: 'yellow_deck',
    playerDeckCardIds: cards, aiDeckCardIds: cards, aiDifficulty: 'normal', seed: 42 });
  const s1 = dispatchAction(s0, { type:'CONFIRM_MULLIGAN', playerId:'player', replaceInstanceIds: [] }).state;
  const s2 = dispatchAction(s1, { type:'CONFIRM_MULLIGAN', playerId:'ai', replaceInstanceIds: [] }).state;
  return dispatchAction(s2, { type:'PICK_TURN_MANA', playerId:s2.activePlayer, color:'YELLOW' }).state;
}

function begin(s: GameState, destination: DrawHandDestination) {
  const events: GameEvent[] = [];
  resolveEffects(s, s.activePlayer, getCardDef('dawn_squire'), 'spell-test', undefined, events, 0, [
    { type:'DRAW_THEN_CHOOSE_HAND_CARD', count:3, destination },
  ]);
  return events;
}

function advance(s: GameState) {
  const n = s.turnStep === 'MANA_PICK' ? dispatchAction(s, { type:'PICK_TURN_MANA', playerId:s.activePlayer, color:'YELLOW' }).state : s;
  return dispatchAction(n, { type:'END_TURN', playerId:n.activePlayer });
}

describe('GLOJO exact post-draw choice', () => {
  it('blue really draws three, requires a choice from the whole current hand, and discards publicly', () => {
    const s=game(), owner=s.activePlayer, p=s.players[owner];
    const earlier=p.hand[0];
    const before=p.hand.length;
    const events=begin(s,'DISCARD');
    expect(events.filter(e=>e.type==='CARD_DRAWN')).toHaveLength(3);
    expect(p.hand).toHaveLength(before + 3);
    expect(s.pendingDrawHandChoice).toMatchObject({ playerId:owner, destination:'DISCARD' });
    expect(()=>dispatchAction(s,{type:'END_TURN',playerId:owner})).toThrow(/choose/i);
    expect(()=>dispatchAction(s,{type:'RESOLVE_DRAW_HAND_CHOICE',playerId:owner,instanceId:p.deck[0].instanceId})).toThrow(/hand/i);
    const other=owner==='player'?'ai':'player';
    expect(()=>dispatchAction(s,{type:'RESOLVE_DRAW_HAND_CHOICE',playerId:other,instanceId:earlier.instanceId})).toThrow(/choice/i);
    const resolved=dispatchAction(s,{type:'RESOLVE_DRAW_HAND_CHOICE',playerId:owner,instanceId:earlier.instanceId});
    expect(resolved.state.pendingDrawHandChoice).toBeUndefined();
    expect(resolved.state.players[owner].graveyard).toContainEqual(earlier);
    expect(resolved.state.players[owner].resources.YELLOW).toBe(1);
    expect(resolved.events.some(e=>e.type==='GRAVEYARD_UPDATED' && e.addedCardIds?.includes(earlier.cardId))).toBe(true);
    expect(s.players[owner].hand).toContainEqual(earlier);
  });

  it('green takes the selected card to the exact bottom, not the graveyard, without revealing its card ID', () => {
    const s=game(), owner=s.activePlayer, p=s.players[owner];
    begin(s,'BOTTOM');
    const chosen=p.hand[p.hand.length-1];
    const other=owner==='player'?'ai':'player';
    const beforeProjection=projectStateForSeat(s,other);
    expect(beforeProjection.players.ai.hand.some(c=>c.instanceId===chosen.instanceId)).toBe(true);
    const resolved=dispatchAction(s,remapActionFromClient({type:'RESOLVE_DRAW_HAND_CHOICE',playerId:'player',instanceId:chosen.instanceId},owner));
    const next=resolved.state.players[owner];
    expect(next.deck[next.deck.length-1]).toEqual(chosen);
    expect(next.hand).not.toContainEqual(chosen);
    expect(next.graveyard).toEqual([]);
    expect(next.resources.YELLOW).toBe(0);
    expect(s.players[owner].hand).toContainEqual(chosen);
    expect(JSON.stringify(projectEventsForSeat(resolved.events,other))).not.toContain(chosen.cardId);
    const projection=projectStateForSeat(resolved.state,other);
    expect(projection.players.ai.deck[projection.players.ai.deck.length-1].cardId).toBe('hidden_card');
    const handAndDeck=[...projection.players.ai.hand,...projection.players.ai.deck];
    const priorHandAndDeck=[...beforeProjection.players.ai.hand,...beforeProjection.players.ai.deck];
    expect(handAndDeck.every(c=>!priorHandAndDeck.some(prior=>prior.instanceId===c.instanceId))).toBe(true);
    const ownerProjection=projectStateForSeat(resolved.state,owner);
    expect(ownerProjection.players.player.deck[ownerProjection.players.player.deck.length-1]).toEqual(chosen);
    // Even a later redraw of an instance previously known to the opponent must
    // not reintroduce the same tracking ID into its hidden hand.
    const draw: GameEvent = {
      type:'CARD_DRAWN', id:'redraw', playerId:owner,
      instanceId:chosen.instanceId, cardId:chosen.cardId, handCount:3, deckRemaining:0,
    };
    expect(projectEventsForSeat([draw],other,resolved.state)[0]).toMatchObject({
      instanceId:'fog-1-hand-2', cardId:'hidden_card', playerId:'ai',
    });
    expect(projectEventsForSeat([draw],owner,resolved.state)[0]).toMatchObject({
      instanceId:chosen.instanceId, cardId:chosen.cardId, playerId:'player',
    });
  });

  it('an unresolved choice projects to the correct seat, with the other hand still hidden', () => {
    const s=game(), owner=s.activePlayer, other=owner==='player'?'ai':'player';
    begin(s,'BOTTOM');
    expect(projectStateForSeat(s,owner).pendingDrawHandChoice?.playerId).toBe('player');
    expect(projectStateForSeat(s,other).pendingDrawHandChoice?.playerId).toBe('ai');
    expect(projectStateForSeat(s,other).players.ai.hand.every(c=>c.cardId==='hidden_card')).toBe(true);
  });

  it('the optional card effect can choose newly drawn instances even above ten', () => {
    const s=game(), p=s.players[s.activePlayer];
    p.hand=Array.from({length:END_TURN_HAND_LIMIT},(_,i)=>({instanceId:'held-'+i,cardId:'dawn_squire'}));
    const attempted=p.deck[0];
    expect(begin(s,'BOTTOM').filter(e=>e.type==='CARD_DRAWN')).toHaveLength(3);
    expect(s.pendingDrawHandChoice).toBeDefined();
    const next=dispatchAction(s,{type:'RESOLVE_DRAW_HAND_CHOICE',playerId:s.activePlayer,instanceId:attempted.instanceId});
    expect(next.state.players[s.activePlayer].deck.slice(-1)[0]).toEqual(attempted);
    expect(next.state.players[s.activePlayer].hand).toHaveLength(END_TURN_HAND_LIMIT+2);
  });

  it('a Red mark follows an unplayed Green bottomed card to the absolute expiry and awards exactly one Red resource', () => {
    const s=game(), owner=s.activePlayer, p=s.players[owner];
    const card=p.hand[0]; card.expiresAtTurn=s.turnNumber + 3;
    begin(s,'BOTTOM');
    const moved=dispatchAction(s,{type:'RESOLVE_DRAW_HAND_CHOICE',playerId:owner,instanceId:card.instanceId}).state;
    expect(moved.players[owner].deck[moved.players[owner].deck.length-1].expiresAtTurn).toBe(card.expiresAtTurn);
    const expired=advance(advance(advance(moved).state).state).state;
    expect(expired.players[owner].deck.some(c=>c.instanceId===card.instanceId)).toBe(false);
    expect(expired.players[owner].resources.RED).toBe(1);
    expect(expired.players[owner].graveyard).toEqual([]);
  });

  it('discarding a marked card resolves its usual discard but never pays an additional Red expiry bonus', () => {
    const s=game(), owner=s.activePlayer;
    const card=s.players[owner].hand[0]; card.expiresAtTurn=s.turnNumber + 3;
    begin(s,'DISCARD');
    const moved=dispatchAction(s,{type:'RESOLVE_DRAW_HAND_CHOICE',playerId:owner,instanceId:card.instanceId}).state;
    const expired=advance(advance(advance(moved).state).state).state;
    expect(expired.players[owner].resources.RED).toBe(0);
    expect(expired.players[owner].resources.YELLOW).toBe(1);
    expect(expired.players[owner].graveyard).toContainEqual({instanceId:card.instanceId,cardId:card.cardId});
  });

  it('auto-resolves exactly one choice before advancing the timed-out turn', () => {
    const s=game(), owner=s.activePlayer;
    begin(s,'DISCARD');
    s.clock.turnRemainingMs=1;
    const result=dispatchAction(s,{type:'TICK_CLOCK',deltaMs:2});
    expect(result.state.turnNumber).toBe(s.turnNumber+1);
    expect(result.state.pendingDrawHandChoice).toBeUndefined();
    expect(result.state.players[owner].graveyard).toHaveLength(1);
  });

  it('AI returns an actual choice action when it is the pending owner', () => {
    const s=game();
    const main=s.activePlayer==='ai'?s:advance(s).state;
    const ready=main.turnStep==='MANA_PICK'?dispatchAction(main,{type:'PICK_TURN_MANA',playerId:'ai',color:'YELLOW'}).state:main;
    begin(ready,'BOTTOM');
    const choice=computeNextAiAction(ready);
    expect(choice?.type).toBe('RESOLVE_DRAW_HAND_CHOICE');
    expect(dispatchAction(ready,choice!).state.pendingDrawHandChoice).toBeUndefined();
  });
});
