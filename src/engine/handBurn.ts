import { findCardDef } from './cardRegistry';
import { recordPermanentExile } from './grayTimeline';
import type { CardInstance, GameState, PlayerId } from './types';

const HAND_BURN_DURATION_MS = 90_000;

type MarkKind = 'BORROWED' | 'DRILL';

export function applyHandBurnMark(state: GameState, ownerId: PlayerId, card: CardInstance, kind: MarkKind): void {
  const elapsed = state.clock.ownerTurnElapsedMs ??= { player: 0, ai: 0 };
  const deadline = elapsed[ownerId] + HAND_BURN_DURATION_MS;
  if (kind === 'BORROWED') {
    card.borrowedEmberExpiresAtMs = Math.min(card.borrowedEmberExpiresAtMs ?? deadline, deadline);
  } else {
    card.forgeDrillExpiresAtMs = Math.min(card.forgeDrillExpiresAtMs ?? deadline, deadline);
    card.handAttackBonus = (card.handAttackBonus ?? 0) + 2;
    card.handHealthPenalty = (card.handHealthPenalty ?? 0) + 1;
  }
}

export function canChooseForgeDrill(card: CardInstance): boolean {
  return findCardDef(card.cardId)?.type === 'CREATURE';
}

export function getHandBurnSeconds(state: GameState, ownerId: PlayerId, card: CardInstance): number | undefined {
  const deadline = Math.min(card.borrowedEmberExpiresAtMs ?? Infinity, card.forgeDrillExpiresAtMs ?? Infinity);
  return Number.isFinite(deadline)
    ? Math.ceil(Math.max(0, deadline - (state.clock.ownerTurnElapsedMs?.[ownerId] ?? 0)) / 1000)
    : undefined;
}

/** Uses the actual turn, even while the other player has combat-trick priority. */
export function advanceHandBurnClock(state: GameState, deltaMs: number): { expired: number; flame: number } {
  const elapsed = state.clock.ownerTurnElapsedMs;
  if (!elapsed) return { expired: 0, flame: 0 };
  const ownerId = state.activePlayer;
  const owner = state.players[ownerId];
  elapsed[ownerId] += deltaMs;
  let expired = 0;
  let flame = 0;
  const keep = (card: CardInstance) => {
    const borrowed = card.borrowedEmberExpiresAtMs ?? Infinity;
    const drill = card.forgeDrillExpiresAtMs ?? Infinity;
    if (Math.min(borrowed, drill) > elapsed[ownerId]) return true;
    expired++;
    recordPermanentExile(state,ownerId,card);
    if (borrowed <= drill) flame++;
    return false;
  };
  owner.hand = owner.hand.filter(keep);
  owner.deck = owner.deck.filter(keep);
  if (expired) owner.hiddenZoneEpoch = (owner.hiddenZoneEpoch ?? 0) + 1;
  if (state.pendingDrawHandChoice?.destination === 'FORGE_DRILL' &&
      state.pendingDrawHandChoice.playerId === ownerId && !owner.hand.some(canChooseForgeDrill)) {
    delete state.pendingDrawHandChoice;
  }
  return { expired, flame };
}
