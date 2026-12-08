import { findCardDef } from './cardRegistry';
import { getDayNightCrestBonus } from './status';
import {
  MAX_CREATURE_SLOTS,
  MAX_RELIC_SLOTS,
  type GameState,
  type Keyword,
  type MinionInstance,
  type PlayerState,
  type RelicInstance,
  type StatusEffects,
} from './types';

export interface EffectiveCreatureStats {
  attack: number;
  health: number;
  maxHealth: number;
  armor: number;
  keywords: Keyword[];
  statuses: StatusEffects;
}

/**
 * Returns all non-null creatures currently occupying board slots for `player`.
 */
export function getBoardMinions(player: PlayerState): MinionInstance[] {
  return player.board.filter((m): m is MinionInstance => m !== null);
}

/**
 * Returns the indices (0..6) of empty creature slots on `player.board`.
 */
export function getFreeBoardSlots(player: PlayerState): number[] {
  const free: number[] = [];
  for (let i = 0; i < MAX_CREATURE_SLOTS; i++) {
    if (player.board[i] === null || player.board[i] === undefined) {
      free.push(i);
    }
  }
  return free;
}

/**
 * Returns all non-null relics currently occupying relic slots for `player`.
 */
export function getActiveRelics(player: PlayerState): RelicInstance[] {
  return player.relics.filter((r): r is RelicInstance => r !== null);
}

/**
 * Returns the indices (0..2) of empty relic slots on `player.relics`.
 */
export function getFreeRelicSlots(player: PlayerState): number[] {
  const free: number[] = [];
  for (let i = 0; i < MAX_RELIC_SLOTS; i++) {
    if (player.relics[i] === null || player.relics[i] === undefined) {
      free.push(i);
    }
  }
  return free;
}

/**
 * Returns true if `slotIndex` is one of the two outer flank slots (0 or 6).
 */
export function isFlankSlot(slotIndex: number): boolean {
  return slotIndex === 0 || slotIndex === MAX_CREATURE_SLOTS - 1;
}

/**
 * Returns true if `slotIndex` is the center slot (3) of the 7-slot lane.
 */
export function isCenterSlot(slotIndex: number): boolean {
  return slotIndex === 3;
}

/**
 * Returns up to 2 non-null creatures immediately adjacent (slotIndex - 1 and slotIndex + 1).
 */
export function getAdjacentMinions(
  board: readonly (MinionInstance | null)[],
  slotIndex: number,
): MinionInstance[] {
  const adjacent: MinionInstance[] = [];
  if (slotIndex - 1 >= 0) {
    const left = board[slotIndex - 1];
    if (left) adjacent.push(left);
  }
  if (slotIndex + 1 < board.length) {
    const right = board[slotIndex + 1];
    if (right) adjacent.push(right);
  }
  return adjacent;
}

/**
 * Computes a creature's effective stats by combining:
 * - Current instance stats & temporary buffs
 * - Its own Flank / Center position rule
 * - Adjacent friendly ADJACENT_AURA creatures
 * - Friendly FRIENDLY_CREATURES_BUFF relics
 * - Active Day / Night crest bonuses
 */
export function getEffectiveCreatureStats(
  state: GameState,
  minion: MinionInstance,
): EffectiveCreatureStats {
  const owner = state.players[minion.ownerId];
  const cardDef = findCardDef(minion.cardId);

  let attackBonus = 0;
  let healthBonus = 0;
  let armorBonus = 0;
  const keywordSet = new Set<Keyword>([...minion.keywords, ...minion.tempKeywords]);

  // 1. Self position rule (FLANK / CENTER)
  if (cardDef?.positionRule) {
    const rule = cardDef.positionRule;
    const matchesSelf =
      (rule.kind === 'FLANK' && isFlankSlot(minion.slotIndex)) ||
      (rule.kind === 'CENTER' && isCenterSlot(minion.slotIndex));
    if (matchesSelf) {
      attackBonus += rule.attackBonus ?? 0;
      healthBonus += rule.healthBonus ?? 0;
      armorBonus += rule.armorBonus ?? 0;
      for (const kw of rule.grantKeywords ?? []) {
        keywordSet.add(kw);
      }
    }
  }

  // 2. Adjacent friendly ADJACENT_AURA rules
  const adjacent = getAdjacentMinions(owner.board, minion.slotIndex);
  for (const neighbor of adjacent) {
    const neighborDef = findCardDef(neighbor.cardId);
    const rule = neighborDef?.positionRule;
    if (rule?.kind === 'ADJACENT_AURA') {
      attackBonus += rule.attackBonus ?? 0;
      healthBonus += rule.healthBonus ?? 0;
      armorBonus += rule.armorBonus ?? 0;
      for (const kw of rule.grantKeywords ?? []) {
        keywordSet.add(kw);
      }
    }
  }

  // 3. Friendly Relic aura buffs
  for (const relic of getActiveRelics(owner)) {
    const relicDef = findCardDef(relic.cardId);
    const aura = relicDef?.relicAura;
    if (aura?.kind === 'FRIENDLY_CREATURES_BUFF') {
      attackBonus += aura.attackBonus ?? aura.amount ?? 0;
      healthBonus += aura.healthBonus ?? 0;
    }
  }

  // 4. Day / Night crest bonus
  const dayNight = getDayNightCrestBonus(state, minion);
  attackBonus += dayNight.attackBonus;
  healthBonus += dayNight.healthBonus;
  for (const kw of dayNight.grantKeywords) {
    keywordSet.add(kw);
  }

  return {
    attack: Math.max(0, minion.attack + attackBonus),
    health: minion.health + healthBonus,
    maxHealth: Math.max(1, minion.maxHealth + healthBonus),
    armor: Math.max(0, minion.armor + armorBonus),
    keywords: [...keywordSet],
    statuses: { ...minion.statuses },
  };
}
