import { findCardDefView as findCardDef } from './cardRegistry';
import { canAffordManaCost, getMinimumX, MANA_COLOR_ORDER } from './mana';
import type { CardEffect, CardInstance, GameState, ManaPool, PlayerId } from './types';

export type OpponentReplyKind = 'NO_TRICK' | 'RESERVE_INTERACTION' | 'SPEND_ON_THREAT';

export interface OpponentReplyPressure {
  /** Current response/combat risk. Zero does not rule out unusual free effects. */
  interactionPressure: number;
  /** Opponent's ability to make a board play on their turn; based on public refill only. */
  deploymentPressure: number;
  /** Exclusive hypothetical replies for a small exposure penalty, not calibrated predictions. */
  scenarios: ReadonlyArray<{ kind: OpponentReplyKind; weight: number }>;
}

const BOARD_INTERACTION = new Set<CardEffect['type']>([
  'DAMAGE', 'X_DAMAGE', 'DESTROY_MINION', 'EXILE_BOARD_BY_COST', 'DESTROY_BOARD_BY_COST',
  'RANDOM_ENEMY_CREATURE_DAMAGE', 'RANDOM_GROUNDED_ENEMY_DAMAGE',
  'RANDOM_ENEMY_CHARACTER_DAMAGE', 'BOARD_DAMAGE_HEAL_PER_KILLED', 'DEBUFF_BLOCKED_ATTACKER',
  'REDUCE_ATTACK', 'REMOVE_ENEMY_KEYWORD_THIS_TURN', 'TEMP_BUFF_MINION', 'COMBAT_HEALTH_BUFF',
  'BUFF_FRIENDLY_BLOCKERS_THIS_TURN', 'PHASE_OUT_RETURN',
]);

function handOpportunity(count: number): number {
  // More cards makes an answer likelier, but watching a huge hand should not dominate plans.
  return [0, 0.42, 0.65, 0.8, 0.9, 1][Math.min(count, 5)];
}

function publicBudget(pool: ManaPool): number {
  let upper = 0;
  let total = 0;
  for (const color of MANA_COLOR_ORDER) {
    const visible = Math.min(8, Math.max(0, pool[color] ?? 0));
    upper = Math.max(upper, visible);
    total += visible;
  }
  // Separate colored mana is not fungible (mono-color cards cannot spend generic mana).
  return upper + Math.min(2, (total - upper) * 0.35);
}

function publicSpellHints(graveyard: readonly CardInstance[], current: ManaPool, refill: ManaPool) {
  let reaction = 0;
  let deployment = 0;
  const seen = new Set<string>();
  // Bounded work even if the match accumulated dozens of graveyard entries.
  for (let i = graveyard.length - 1; i >= Math.max(0, graveyard.length - 12); i--) {
    const { cardId } = graveyard[i];
    if (seen.has(cardId)) continue;
    seen.add(cardId);
    const card = findCardDef(cardId);
    if (!card || (card.type !== 'INSTANT' && card.type !== 'SORCERY')) continue;
    const interacts = card.targetRequirement === 'ENEMY_MINION' ||
      card.targetRequirement === 'ANY_MINION' ||
      card.effects.some(effect => BOARD_INTERACTION.has(effect.type));
    if (!interacts) continue;
    const cost = card.manaCost;
    if (card.type === 'INSTANT' && canAffordManaCost(current, cost, getMinimumX(cost))) reaction += 0.07;
    if (card.type === 'SORCERY' && canAffordManaCost(refill, cost, getMinimumX(cost))) deployment += 0.045;
  }
  return { reaction: Math.min(0.14, reaction), deployment: Math.min(0.09, deployment) };
}

/**
 * Heuristic from public information only: the hand's size (never identities),
 * remaining/public maximum colored mana, publicly visible spells in the graveyard.
 * Do not inspect decks, hand entries, RNG state, deck archetype, or combat pass
 * bookkeeping (it sometimes encodes whether a hidden card could have been cast).
 * Revealed spells are light archetype evidence, not presumed duplicates in hand.
 */
export function estimateOpponentReplyPressure(state: GameState, actorId: PlayerId): OpponentReplyPressure {
  const opponentId = actorId === 'ai' ? 'player' : 'ai';
  const { hand, manaPool, maxManaPool, graveyard } = state.players[opponentId];
  const handSize = hand.length;
  const opportunity = handOpportunity(handSize);
  const currentBudget = publicBudget(manaPool);
  const deployPool = state.activePlayer === opponentId ? manaPool : maxManaPool;
  const deployBudget = publicBudget(deployPool);
  const hints = opportunity ? publicSpellHints(graveyard, manaPool, deployPool) : {reaction: 0, deployment: 0};

  const interactionPressure = opportunity * Math.min(0.42,
    0.30 * Math.min(1, currentBudget / 6) + hints.reaction);
  // Rolling into the opponent's turn gives them a draw and refill opportunity,
  // but here the unseen draw stays unknown: do not inspect or assume its identity.
  const deploymentPressure = opportunity * Math.min(0.39,
    0.36 * Math.min(1, deployBudget / 8) + hints.deployment);
  const commitWeight = (1 - interactionPressure) * deploymentPressure;

  return {
    interactionPressure,
    deploymentPressure,
    scenarios: [
      { kind: 'NO_TRICK', weight: 1 - interactionPressure - commitWeight },
      { kind: 'RESERVE_INTERACTION', weight: interactionPressure },
      { kind: 'SPEND_ON_THREAT', weight: commitWeight },
    ],
  };
}
