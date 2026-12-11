import type { CardDefinition, CardEffect, GameEvent, ManaColor, PlayerId, TargetRef } from '@/engine';
import type { Point } from './types';

export type SpellKind = 'bolt' | 'wave' | 'shield' | 'growth' | 'veil' | 'ritual';
type Motif = 'fire' | 'water' | 'frost' | 'shadow' | 'light' | 'vine' | 'steel' | 'time' | 'arcane' | 'lightning';
type Tint = { glow: string; core: string; motif: Motif };
const palette: Record<ManaColor | 'COLORLESS', Tint> = {
  RED: { glow: '#ff6942', core: '#fff0ab', motif: 'fire' },
  BLUE: { glow: '#42c8ff', core: '#c6faff', motif: 'water' },
  GREEN: { glow: '#66ed82', core: '#e5ffa8', motif: 'vine' },
  WHITE: { glow: '#f9ca78', core: '#fffbd6', motif: 'light' },
  YELLOW: { glow: '#ecaf3d', core: '#fff0a3', motif: 'steel' },
  BLACK: { glow: '#c257ff', core: '#f5c4ff', motif: 'shadow' },
  GRAY: { glow: '#91a6ff', core: '#dff4ff', motif: 'time' },
  COLORLESS: { glow: '#9cafca', core: '#f3f7ff', motif: 'arcane' },
};
// Non-impact Legendary rituals still need cast feedback, without faking a hit.
const additionalLegendaryRituals = new Set(['dec11-blue-019', 'dec11-grn-hydra-carrion-feast', 'ex-neutral-035']);
const damage = new Set(['DAMAGE', 'DRAIN_TARGET', 'MANA_CONVERSION', 'X_DAMAGE', 'AOE_ENEMY_MINIONS', 'AOE_ALL_ENEMIES', 'DESTROY_WALLS_AND_DAMAGE_PER_TAPPED', 'ARCANE_SPHERE_DAMAGE', 'EXILE_OWN_HYDRAS_FOR_DAMAGE']);
const guard = new Set(['GAIN_ARMOR', 'GAIN_ARMOR_PER_RETURNED', 'ARMOR_HERO_IF_TARGET_KEYWORD',
  'TIMED_CREATURE_ARMOR', 'COMBAT_ARMOR_WITH_ZERO_ATTACK', 'X_GAIN_ARMOR', 'HERO_ARMOR_OR_WALL_HP']);
const growth = new Set(['BUFF_ALL_FRIENDLY', 'BUFF_MINION', 'COMBAT_HEALTH_BUFF', 'INCREASE_MAX_HP',
  'PHASE_OUT_RETURN', 'SPEND_CLOCK_BUFF', 'TEMP_BUFF_MINION', 'BUFF_CENTER_HP', 'BUFF_WALL_FORMATION']);

const activatesDamage = (e: CardEffect) => damage.has(e.type) ||
  (e.type === 'AFFECT_FILTERED_CREATURES' && e.action.kind === 'DAMAGE') ||
  (e.type === 'BOTH_CHOOSE_SURVIVORS' && e.outcome === 'DAMAGE_UNSELECTED');
const activatesBuff = (e: CardEffect) => guard.has(e.type) || growth.has(e.type) ||
  (e.type === 'TIMED_KEYWORD' && e.operation === 'GRANT') ||
  (e.type === 'HEAL_TARGET' && !!e.maxHpIfFriendlyDied) ||
  (e.type === 'MOVE_CREATURE_ADJACENT' && e.armor > 0);

function allEffects(card: CardDefinition): CardEffect[] {
  const m = card.multiCreatureTargets;
  const effects = [...card.effects, ...(card.boardSlotPair?.effects ?? []),
    ...(m?.effects ?? []), ...(m?.singleEffects ?? []), ...(m?.afterEffects ?? []),
    ...(m?.orderedRoles?.primary.effects ?? []), ...(m?.orderedRoles?.optional.effects ?? []),
    ...(m?.opposingPair?.friendlyEffects ?? []), ...(m?.opposingPair?.enemyEffects ?? [])];
  return effects.flatMap(e => e.type === 'SACRIFICE_FRIENDLY_FOR' ? [e, ...e.bonusEffects] : [e]);
}

function rowScope(e: CardEffect): 'own' | 'enemy' | 'both' | undefined {
  switch (e.type) {
    case 'WEAKEN_HIGH_ATTACK_THIS_TURN':
    case 'DESTROY_WALLS_AND_DAMAGE_PER_TAPPED':
    case 'AOE_ALL_ENEMIES':
    case 'AOE_ENEMY_MINIONS':
    case 'FOREST_RECLAIM_BLEEDING': return 'enemy';
    case 'ARCANE_SPHERE_DAMAGE':
    case 'TRIGGER_OR_APPLY_BOARD_BLEEDING': return 'both';
    case 'BUFF_WALL_FORMATION': return 'own';
    case 'BUFF_ALL_FRIENDLY': return e.includeEnemies ? 'both' : 'own';
    case 'CAP_COMBAT_ATTACK_UNTIL_CASTER_START':
    case 'BOTH_CHOOSE_SURVIVORS': return 'both';
    case 'AFFECT_FILTERED_CREATURES': return e.scope === 'BOTH' ? 'both' : e.scope === 'ENEMY' ? 'enemy' : 'own';
    case 'REDUCE_ATTACK':
      if (e.target === 'ALL_ENEMY_MINIONS') return 'enemy';
      if (e.target === 'BOTH_FLANKS' || e.target === 'BOTH_ROWS') return 'both';
  }
}

export function spellShowcaseProfile(card: CardDefinition) {
  if (!card.collectible || (card.type !== 'INSTANT' && card.type !== 'SORCERY')) return;
  const effects = allEffects(card);
  const selection = card.multiCreatureTargets;
  const direct = effects.some(activatesDamage);
  const buff = !!selection?.sacrificeFirstForHalfBaseStats ||
    selection?.afterResolution?.type === 'GAIN_ARMOR_PER_RETURNED' || effects.some(activatesBuff);
  const area = Boolean(
    (selection && selection.max > 1 && !selection.opposingPair?.sacrificeFriendly && !selection.sacrificeFirstForHalfBaseStats) ||
    (card.boardSlotPair && card.boardSlotPair.scope !== 'ENEMY_CENTER_OR_FLANK') ||
    effects.some(e => rowScope(e) || (e.type === 'DAMAGE' && e.adjacentIfStatus) ||
      (e.type === 'REDUCE_ATTACK' && e.target === 'TARGET_AND_ALLIED_NEIGHBORS')),
  );
  if (!direct && !buff && !area && !effects.some(e=>e.type==='FORBID_COMBAT') && !additionalLegendaryRituals.has(card.id)) return;
  return { effects, direct, buff: Boolean(buff), area };
}

type SpellCast = Extract<GameEvent, { type: 'SPELL_CAST' }>;
export type SpellCue = { kind: SpellKind; at: Point; from?: Point; width?: number; delay: number;
  glow: string; accent: string; core: string; motif: Motif; seed: number; scale: number; impact?: 'hit' | 'sweep' };
export type SpellAnchors = {
  hero: (side: PlayerId) => Point | null;
  board: (side: PlayerId) => (Point & { width: number }) | null;
  flanks?: (side: PlayerId) => (Point & { width: number })[];
  target: (ref: TargetRef) => Point | null;
  owner?: (ref: TargetRef) => PlayerId | undefined;
};

export const spellSeed = (text: string) => Array.from(text).reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
const otherSide = (side: PlayerId): PlayerId => side === 'player' ? 'ai' : 'player';

function localKind(effects: CardEffect[], fallback: SpellKind = 'veil'): SpellKind {
  if (effects.some(activatesDamage)) return 'bolt';
  if (effects.some(e => guard.has(e.type))) return 'shield';
  if (effects.some(activatesBuff)) return 'growth';
  return fallback;
}
function heroBuff(e: CardEffect) {
  return e.type === 'INCREASE_MAX_HP' || e.type === 'X_GAIN_ARMOR' ||
    e.type === 'ARMOR_HERO_IF_TARGET_KEYWORD' ||
    (e.type === 'GAIN_ARMOR' && e.target !== 'TARGET');
}

export function planSpellShowcase(card: CardDefinition, cast: SpellCast, anchors: SpellAnchors): SpellCue[] {
  const profile = spellShowcaseProfile(card);
  if (!profile) return [];
  const { effects, area } = profile;
  const foe = otherSide(cast.playerId);
  const origin = anchors.hero(cast.playerId) ?? anchors.board(cast.playerId);
  if (!origin) return [];
  const base = palette[card.colors[0] ?? 'COLORLESS'];
  const second = card.colors[1] ? palette[card.colors[1]] : undefined;
  const seed = spellSeed(card.id + ':' + cast.id);
  const scale = card.rarity === 'LEGENDARY' ? 1.15 : card.rarity === 'EPIC' ? 1.07 : 1;
  const cues: SpellCue[] = [];
  const emit = (kind: SpellKind, at: Point, cause: CardEffect[], width?: number, areaHint = false,
    strikeFrom?: Point, withoutImpact = false) => {
    const element: Motif = card.id === 'lightning_bolt' ? 'lightning'
      : cause.some(e => (e.type === 'APPLY_STATUS' && e.status === 'freeze') || e.type === 'APPLY_STATUS_BY_TARGET_STATE') ? 'frost'
      : base.motif;
    if (cues.some(c => c.kind === kind && c.at.x === at.x && c.at.y === at.y && c.width === width &&
      (!strikeFrom || (c.from?.x === strikeFrom.x && c.from?.y === strikeFrom.y)))) return;
    const force = !areaHint && !withoutImpact && (Boolean(strikeFrom) || cause.some(activatesDamage) || cause.some(e =>
      (e.type === 'AFFECT_FILTERED_CREATURES' && e.action.kind === 'DESTROY') ||
      (e.type === 'BOTH_CHOOSE_SURVIVORS' && e.outcome === 'DESTROY') || e.type === 'DESTROY_MINION'));
    const impact = force && (kind === 'bolt' || kind === 'wave' || kind === 'veil')
      ? (kind === 'wave' ? 'sweep' : 'hit') : undefined;
    cues.push({ kind, at, ...(kind === 'bolt' ? { from: strikeFrom ?? origin } : {}), width,
      glow: base.glow, accent: second?.glow ?? base.core, core: base.core,
      motif: element, seed: (seed + cues.length * 653) >>> 0,
      delay: Math.min(cues.length, 4) * 40, scale, ...(impact ? { impact } : {}) });
  };

  if (card.id === 'red-rework-meteor' && cast.target) {
    const impact = anchors.target(cast.target);
    if (impact) {
      emit('bolt', impact, card.effects, undefined, false,
        { x: impact.x + 76, y: Math.max(8, impact.y - 260) });
      emit('wave', impact, card.effects, 116);
      cues[1].delay = 165;
      return cues;
    }
  }

  if (additionalLegendaryRituals.has(card.id)) {
    emit('ritual', origin, [], 128, true);
    return cues;
  }

  // Use the real projected selections, including an explicitly empty on-board
  // selection. Never infer a hit on unselected neighbors or the opposite row.
  const selected = cast.targets ?? (cast.target ? [cast.target] : []);
  const m = card.multiCreatureTargets;
  const duel = m?.coordinatedClash || m?.opposingPair?.duel;
  const opponents = duel && selected.length >= 2 ? selected.filter(r => anchors.owner?.(r) === foe) : [];
  if (opponents.length === 1) {
    const enemyAt = anchors.target(opponents[0]);
    if (enemyAt) selected.filter(r => anchors.owner?.(r) === cast.playerId).forEach((r, i) => {
      const ownAt = anchors.target(r);
      if (!ownAt) return;
      // A clash is caused by the selected creatures, not by the hero casting a bolt.
      emit('bolt', enemyAt, [], undefined, false, ownAt, i > 0);
      if (m?.opposingPair?.duel) emit('bolt', ownAt, [], undefined, false, enemyAt);
    });
  }
  if (!cues.length) selected.forEach((ref, i) => {
    const at = anchors.target(ref);
    if (!at) return;
    const owner = anchors.owner?.(ref);
    if ((m?.opposingPair?.sacrificeFriendly && owner === cast.playerId) ||
        (m?.sacrificeFirstForHalfBaseStats && i === 0)) {
      emit('veil', at, []);
      return;
    }
    const local = m?.orderedRoles ? (i === 0 ? m.orderedRoles.primary.effects : m.orderedRoles.optional.effects)
      : m?.opposingPair ? (owner === cast.playerId ? m.opposingPair.friendlyEffects : m.opposingPair.enemyEffects) ?? m.effects
      : m ? (selected.length === 1 ? m.singleEffects : undefined) ?? m.effects
      : card.boardSlotPair?.effects ?? card.effects.filter(e => !rowScope(e) && !heroBuff(e));
    if (!local.length && m?.sacrificeFirstForHalfBaseStats) { emit('growth', at, []); return; }
    const kind = localKind(local);
    if (kind === 'bolt' && card.boardSlotPair) emit('wave', at, local, 90);
    else emit(kind, at, local);
    if (local.some(e => (e.type === 'DAMAGE' && e.adjacentIfStatus) ||
        (e.type === 'REDUCE_ATTACK' && e.target === 'TARGET_AND_ALLIED_NEIGHBORS'))) {
      // A local ring suggests the range, without playing a hit on every neighbor.
      emit('wave', at, local, 104, true);
    }
  });

  // True row effects use the actual board geometry. A background wave doesn't
  // imply the status/HP of every creature changed (the engine applies filters).
  for (const side of [cast.playerId, foe]) {
    const scoped = effects.filter(e => {
      const scope = rowScope(e);
      return scope === 'both' || (scope === 'own' ? side === cast.playerId : scope === 'enemy' && side === foe);
    });
    const flankOnly = (e: CardEffect) => (e.type === 'REDUCE_ATTACK' && e.target === 'BOTH_FLANKS') ||
      (e.type === 'AFFECT_FILTERED_CREATURES' && e.filter.flank);
    const flankEffects = scoped.filter(flankOnly);
    const rowEffects = scoped.filter(e => !flankOnly(e));
    if (flankEffects.length) {
      for (const flank of anchors.flanks?.(side) ?? []) emit('wave', flank, flankEffects, flank.width);
    }
    const row = rowEffects.length ? anchors.board(side) : null;
    if (row) emit(rowEffects.every(e => e.type === 'BUFF_ALL_FRIENDLY') ? 'growth' : 'wave',
      row, rowEffects, row.width);
  }

  const sourceBuff = effects.filter(heroBuff);
  if (m?.afterResolution?.type === 'GAIN_ARMOR_PER_RETURNED') emit('shield', origin, []);
  if (sourceBuff.length) {
    emit(localKind(sourceBuff, 'growth'), origin, sourceBuff);
    if (sourceBuff.some(e => e.type === 'GAIN_ARMOR' && e.target === 'BOTH_HEROES')) {
      const hero = anchors.hero(foe);
      if (hero) emit('shield', hero, sourceBuff);
    }
  }
  if (!cues.length) emit(area || profile.direct ? 'ritual' : localKind(effects), origin, effects);
  return cues.slice(0, 8);
}
