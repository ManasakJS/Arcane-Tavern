import { describe, expect, it } from 'vitest';
import { createEmptyManaPool, createMatch, dispatchAction, findCardDef, getAllCards, type GameEvent, type TargetRef } from '@/engine';
import { planSpellShowcase, spellShowcaseProfile } from '../spellShowcase';
import { projectEventsForSeat } from '../../../server/projection';
import type { Point } from '../types';

const caster = { x: 370, y: 540 };
const minion = { kind: 'MINION', instanceId: 'm1' } as const;
const second = { kind: 'MINION', instanceId: 'm2' } as const;
const anchors = {
  hero: (side: string): Point => side === 'player' ? caster : { x: 370, y: 56 },
  board: (side: string) => ({ x: 370, y: side === 'player' ? 394 : 205, width: 597 }),
  target: (t: { kind: string; instanceId?: string }) =>
    t.instanceId === 'm1' ? { x: 195, y: 199 } : { x: 300, y: 203 },
};
const cast = (cardId: string, fields: Partial<Extract<GameEvent, { type: 'SPELL_CAST' }>> = {}) => ({
  id: '17', type: 'SPELL_CAST' as const, playerId: 'player' as const, instanceId: 'card', cardId, ...fields,
});
const plan = (cardId: string, fields?: Parameters<typeof cast>[1]) =>
  planSpellShowcase(findCardDef(cardId)!, cast(cardId, fields), anchors);

describe('spell showcase', () => {
  it('profiles every reviewed collectible, without touching other spells, tokens or creatures', () => {
    const modified = getAllCards().filter(c => spellShowcaseProfile(c));
    expect(modified.length).toBeGreaterThanOrEqual(160);
    expect(new Set(modified.map(c => c.id)).size).toBe(modified.length);
    expect(modified.every(c => c.collectible && ['INSTANT', 'SORCERY'].includes(c.type))).toBe(true);
  });
  it('aims a lightning trail at the real chosen target', () => {
    expect(plan('lightning_bolt', { target: minion })).toMatchObject([
      { kind: 'bolt', at: anchors.target(minion), from: caster, motif: 'lightning', impact: 'hit' },
    ]);
  });
  it('drops Meteor from high above its actual chosen target and follows with a local shockwave', () => {
    const cues = plan('red-rework-meteor', {target:minion});
    expect(cues).toMatchObject([
      {kind:'bolt',at:anchors.target(minion),from:{x:271,y:8},motif:'fire',impact:'hit'},
      {kind:'wave',at:anchors.target(minion),delay:165,impact:'sweep'},
    ]);
  });
  it('uses a friendly hero crest for a self-buff, not a projectile toward the enemy', () => {
    expect(plan('blessing_of_vitality')).toMatchObject([{ kind: 'growth', at: caster }]);
  });
  it('sweeps only the affected enemy row for Flame Sweep, including an AI-side cast', () => {
    expect(plan('flame_sweep', { playerId: 'ai' })).toMatchObject([
      { kind: 'wave', at: { x: 370, y: 394 }, width: 597, impact: 'sweep' },
    ]);
  });
  it('traces a duel between the actual creatures, not their hero portraits', () => {
    const cardId = 'glo-clr-grn-01';
    const out = planSpellShowcase(findCardDef(cardId)!, cast(cardId, { targets: [minion, second] }), {
      ...anchors, owner: ref => ref.kind === 'MINION' && ref.instanceId === 'm1' ? 'player' : 'ai',
    });
    expect(out).toMatchObject([
      { kind: 'bolt', from: anchors.target(minion), at: anchors.target(second), impact: 'hit' },
      { kind: 'bolt', from: anchors.target(second), at: anchors.target(minion), impact: 'hit' },
    ]);
  });
  it('limits flank spells to the two outer positions rather than marking an entire row', () => {
    const flanks = [{ x: 150, y: 205, width: 85 }, { x: 570, y: 205, width: 85 }];
    const cardId = 'ex-blue-023';
    const cues = planSpellShowcase(findCardDef(cardId)!, cast(cardId), { ...anchors,
      flanks: side => side === 'ai' ? flanks : [] });
    expect(cues).toHaveLength(2);
    expect(cues.map(c => c.at)).toEqual(flanks);
    expect(cues.every(c => !c.impact)).toBe(true);
  });
  it('casts both halves for a two-sided board wipe', () => {
    expect(plan('glo-clr-blk-03').map(c => c.at.y).sort((a,b)=>a-b)).toEqual([205,394]);
  });
  it('shows Bleeding on both actual Flank targets of Thornside', () => {
    expect(plan('glo-ctl-grn-03', { target: minion, targets: [minion, second] })).toMatchObject([
      { kind: 'veil', at: anchors.target(minion) },
      { kind: 'veil', at: anchors.target(second) },
    ]);
  });
  it('follows an actual legal cast, including the mirrored PvP projection', () => {
    const { state } = createMatch({ playerDeckId: 'red_deck', aiDeckId: 'blue_deck', aiDifficulty: 'normal', seed: 17 });
    state.phase = 'PLAYING'; state.turnStep = 'MAIN_1'; state.activePlayer = 'player';
    state.players.player.hand = [{ cardId: 'lightning_bolt', instanceId: 'spell' }];
    state.players.player.manaPool = { ...createEmptyManaPool(), RED: 10 };
    const target = { kind: 'HERO', playerId: 'ai' } as const;
    const result = dispatchAction(state, { type: 'PLAY_CARD', playerId: 'player', instanceId: 'spell', target });
    expect(result.state.players.ai.hero.hp).toBe(state.players.ai.hero.hp - 3);
    const event = projectEventsForSeat(result.events, 'ai').find(e => e.type === 'SPELL_CAST')!;
    const spatial = { ...anchors, target: (ref: TargetRef) =>
      ref.kind === 'HERO' ? anchors.hero(ref.playerId) : anchors.target(ref) };
    expect(planSpellShowcase(findCardDef(event.cardId)!, event, spatial)).toMatchObject([
      { kind: 'bolt', from: anchors.hero('ai'), at: caster },
    ]);
  });
  it('does not cover an entire row when a selected slot spell found no creature', () => {
    expect(plan('glo-ctl-red-11', { targets: [] })).toMatchObject([{ kind: 'ritual', at: caster }]);
  });
});
