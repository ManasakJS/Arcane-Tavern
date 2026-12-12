import { GRAY_CLAW_ID, planGrayClawImpact } from '../grayTimeSpellFx';
import type { CardDefinition, GameEvent } from '@/engine';
import { planResolvedSpellImpact, planSpellShowcase, type SpellAnchors } from '../spellShowcase';

/** Coverage includes spells that emit their visuals on resolution rather than initiation. */
export function coverageCues(card: CardDefinition, cast: Extract<GameEvent, { type: 'SPELL_CAST' }>, anchors: SpellAnchors) {
  if (card.id === GRAY_CLAW_ID) {
    const cue=planGrayClawImpact(cast,anchors);
    return cue ? [cue] : [];
  }
  if (card.id !== 'glo-ctl-red-15') return planSpellShowcase(card, cast, anchors);
  const target = { kind: 'MINION', instanceId: 'fixture-target' } as const;
  const at = anchors.target(target);
  const cue = at && planResolvedSpellImpact({
    type: 'DAMAGE_DEALT', id: cast.id, sourcePlayerId: cast.playerId,
    sourceCardId: card.id, target, amount: 8, remainingHp: 0,
  }, at);
  return cue ? [cue] : [];
}
