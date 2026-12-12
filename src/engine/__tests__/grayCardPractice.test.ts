import { describe, expect, it } from 'vitest';
import { canPlayCard, dispatchAction, getAllCards, getValidTargetsForCard, placeMinionInSlot } from '@/engine';
import { createCardPractice } from '@/engine/cardPractice';

const cards = getAllCards().filter(c => c.id.startsWith('dec12-gray-') && !c.retired);
const permanents = cards.filter(c => c.collectible && (c.type === 'CREATURE' || c.type === 'FIELD'));
const summonOnly = cards.filter(c => !c.collectible && c.type === 'CREATURE' && c.cost === 0);

describe('Gray card practice on the real reducer', () => {
  it.each(permanents.map(c => [c.id, c] as const))('plays %s from hand and applies its printed zone rules', (id, card) => {
    const before = createCardPractice(id, 978)!;
    expect(before).not.toBeNull();
    const played = before.players.player.hand[0];
    const check = canPlayCard(before, 'player', played.instanceId);
    expect(check.valid, check.reason).toBe(true);
    const target = check.requiresTarget ? getValidTargetsForCard(before, 'player', played.instanceId)[0] : undefined;
    const { state, events } = dispatchAction(before, {
      type:'PLAY_CARD', playerId:'player', instanceId:played.instanceId, ...(target && {target}),
      ...(card.type === 'CREATURE' && {slotIndex:3}),
    });
    expect(state.players.player.manaPool.GRAY).toBe(before.players.player.manaPool.GRAY - card.cost);
    expect(state.players.player.hand.some(c=>c.instanceId===played.instanceId)).toBe(false);
    if (card.type === 'FIELD') expect(state.players.player.field?.cardId).toBe(id);
    else {
      expect(events.some(e=>e.type==='MINION_SUMMONED' && e.cardId===id)).toBe(true);
      expect(state.players.player.board.some(c=>c?.cardId===id)
        || state.players.player.phasedOut.some(p=>p.minion.cardId===id)
        || events.some(e=>e.type==='CREATURE_LEFT_BOARD' && e.cardId===id), id).toBe(true);
    }
  });
  it.each(summonOnly.map(c => [c.id, c] as const))('spawns %s as a generated-only token with exact base values', (id, card) => {
    const s = createCardPractice('dec12-gray-001', 35)!;
    const token = placeMinionInSlot(s, 'player', card, 'gray-generated-practice', 3, {isToken:true});
    expect(token?.baseAttack).toBe(card.attack);
    expect(token?.baseHealth).toBe(card.health);
    expect(token?.keywords).toEqual(card.keywords);
    expect(s.players.player.board[3]?.cardId).toBe(id);
    expect(s.players.player.hand.some(c=>c.cardId===id)).toBe(false);
  });
});
