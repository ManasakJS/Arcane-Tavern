import { findCardDefView } from './cardRegistry';
import { getBoardMinions, getEffectiveCreatureStats, getFreeBoardSlots } from './positioning';
import type { GameState, MinionInstance } from './types';

function unitValue(state: GameState, minion: MinionInstance) {
  const { attack, health, armor } = getEffectiveCreatureStats(state, minion);
  return 1 + 1.5 * attack + .73 * health + .45 * armor;
}

/** Shared extra priorities for clock/phase archetypes. Uses only public boards,
 * public clock/HP totals, and the bot's own mana, hand count and deck count. */
export function grayPlayAdjustment(state: GameState, cardId: string): number {
  if (!cardId.startsWith('dec12-gray-')) return 0;
  const own = state.players.ai, foe = state.players.player;
  const ours = getBoardMinions(own), theirs = getBoardMinions(foe);
  const space = getFreeBoardSlots(own).length;
  const ownClock = state.clock.remainingMs.ai, theirClock = state.clock.remainingMs.player;
  const ownLife = own.hero.hp + own.hero.armor, enemyLife = foe.hero.hp + foe.hero.armor;
  const risk = ownLife <= 10 && theirs.some(m => !m.tapped && m.attack >= 3);
  const swing = (selected: (minion: MinionInstance) => boolean) =>
    theirs.filter(selected).reduce((sum, m) => sum + unitValue(state, m), 0)
      - ours.filter(selected).reduce((sum, m) => sum + unitValue(state, m), 0);

  switch (cardId) {
    case 'dec12-gray-001': // Convert time to permanent Gray capacity early, never on a nearly empty clock.
      return ownClock < 100_000 ? -90 : own.maxManaPool.GRAY >= 36 ? -30 : state.roundNumber <= 5 ? 10 : 0;
    case 'dec12-gray-006':
      return theirs.some(m => m.attack > 1) ? 4 : -24;
    case 'dec12-gray-007':
      return theirs.some(m => getEffectiveCreatureStats(state, m).keywords.includes('FLYING')) ? 5 : -31;
    case 'dec12-gray-011':
      return space >= 3 ? 6 : space >= 1 ? -2 : -17;
    case 'dec12-gray-016': // Permanent exile is much worse than an ordinary heal.
      return ownClock > 490_000 ? -45 : ours.some(m=>unitValue(state,m) < 11) ? 11 : -12;
    case 'dec12-gray-018':
      return own.board[3] === null ? (risk ? 12 : 5) : -40;
    case 'dec12-gray-020':
      return ownClock < theirClock ? 10 : -6;
    case 'dec12-gray-023':
      return -15; // Bot's fast action queue seldom needs extra time for only this turn.
    case 'dec12-gray-024': {
      const gain = ownClock < 120_000 ? 21 : ownClock < 430_000 ? 10 : -24;
      return gain;
    }
    case 'dec12-gray-025':
      return own.deck.length < 2 || own.hand.length >= 7 ? -24 : 7;
    case 'dec12-gray-026':
      return risk && ours.length < 2 ? -44 : ours.length >= 2 ? 7 : -7;
    case 'dec12-gray-027': // Temporary wall formation buys time; it also stalls our attackers.
      if (ours.length < 2 || (!risk && theirs.length < 2)) return -55;
      return risk ? 19 : swing(() => true) >= 3 ? 9 : -35;
    case 'dec12-gray-029':
      if (ownClock < 125_000 && own.hero.hp <= 9) return -65;
      return ownClock < 125_000 || (own.hero.hp <= 16 && ownClock > 260_000) ? 27 : -60;
    case 'dec12-gray-032': // Opponent picks, so assume the less favorable offer.
      return own.hero.hp <= 18 && ownClock < 620_000 && (enemyLife >= 32 || theirClock > 670_000) ? 7 : -43;
    case 'dec12-gray-033':
      return own.hero.hp <= 18 && enemyLife >= 28 && own.hand.length <= foe.hand.length + 1 ? 37 : -115;
    case 'dec12-gray-034':
      return ownClock < 105_000 ? -75 : theirs.some(m=>m.health + m.armor <= 6) ? 7 : -5;
    case 'dec12-gray-036':
      return space >= 5 ? 16 : space >= 3 ? 3 : -33;
    case 'dec12-gray-046':
      return ownClock < 420_000 ? -75 : enemyLife <= 5 && !theirs.length ? 26 : -18;
    case 'dec12-gray-050':
      return own.deck.length >= 7 && own.hand.length <= 5 ? 8 : -35;
    case 'dec12-gray-051': { // Both rows: compare likely losses, never fire it because it is expensive alone.
      const balance = swing(m => {
        const { health, armor } = getEffectiveCreatureStats(state, m);
        return health + armor <= 8;
      });
      return balance >= 5 ? Math.min(20, balance * .75) : -38;
    }
    case 'dec12-gray-052': {
      const balance = swing(() => true);
      return theirs.length && balance >= 6 ? Math.min(24, balance) : -52;
    }
    case 'dec12-gray-056':
      return own.hand.length <= 4 ? 10 : -22;
    case 'dec12-gray-057':
      return -47; // Do not lock the bot out of legal responses in ordinary play.
    case 'dec12-gray-059': {
      const nonLegendary = (m: MinionInstance) => findCardDefView(m.cardId)?.rarity !== 'LEGENDARY';
      const balance = swing(nonLegendary);
      return balance >= 10 ? Math.min(19, balance * .50) : -46;
    }
    default: return 0;
  }
}
