import { describe, expect, it } from 'vitest';
import { dispatchAction, getCardDef, type GameEvent } from '@/engine';
import { createCardPractice } from '@/engine/cardPractice';
import { HYDRA_FEAST_ID } from '../hydraFeast';
import { planSpellShowcase } from '../spellShowcase';
import { spellMotionLifetime } from '../spellMotion';

const anchors = {
  board: (side: 'player'|'ai') => ({ x: 400, y: side === 'player' ? 420 : 250, width: 580 }),
  hero: () => null,
  target: () => null,
  graveyard: (side: 'player'|'ai') => ({ x: 66, y: side === 'player' ? 480 : 145 }),
};

describe('Hydra Carrion Feast Blender cue', () => {
  it.each([false, true])('uses real exile results; empty grave = %s', (empty) => {
    const base = createCardPractice(HYDRA_FEAST_ID, 9)!;
    if (empty) base.players.player.graveyard = [];
    const spell = base.players.player.hand[0];
    const { state, events } = dispatchAction(base, { type: 'PLAY_CARD', playerId: 'player', instanceId: spell.instanceId });
    const cast = events.find((e): e is Extract<GameEvent, { type: 'SPELL_CAST' }> => e.type === 'SPELL_CAST')!;
    const [cue] = planSpellShowcase(getCardDef(HYDRA_FEAST_ID), cast, anchors, events);
    expect(cue).toMatchObject({ cinematic: 'hydraFeast', at: {x:400,y:420}, from: {x:66,y:480}, hydraConsumed: empty ? 0 : 3 });
    expect(cue.impact).toBeUndefined();
    expect(spellMotionLifetime(cue, false)).toBe(empty ? 390 : 1750);
    expect(spellMotionLifetime(cue, true)).toBe(390);
    expect(state.players.ai.graveyard).toEqual(base.players.ai.graveyard);
    expect(state.players.player.graveyard.filter(c => c.cardId === 'dec11-grn-hydra-one-head')).toHaveLength(empty ? 0 : 6);
    expect(events.some(e => e.type === 'DAMAGE_DEALT')).toBe(false);
  });
});
