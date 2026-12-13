import { describe, expect, it } from 'vitest';
import { createEmptyManaPool, createMatch, dispatchAction, findCardDef, getAllCards, type GameEvent, type TargetRef } from '@/engine';
import { planResolvedSpellImpact, planSpellShowcase, spellShowcaseProfile } from '../spellShowcase';
import { placeMinionInSlot } from '@/engine/effects';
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
  it('renders real Harmony hero follow-ups as separate ice/water shots, without inventing a hero hit',()=>{
    const cardId='dec13-frost-023', ev=cast(cardId);
    const mark=(id:string,status:'freeze'|'wet',instanceId=ev.instanceId)=>({
      id,type:'STATUS_APPLIED' as const,sourcePlayerId:ev.playerId,
      sourceCardId:cardId,sourceInstanceId:instanceId,target:{kind:'HERO' as const,playerId:'ai' as const},
      amount:1,totalStacks:1,status,
    });
    const card=findCardDef(cardId)!;
    const fx=planSpellShowcase(card,ev,anchors,[ev,mark('a','freeze'),mark('b','wet'),mark('other','wet','other')]);
    expect(fx.filter(x=>x.at.y===anchors.hero('ai').y).map(x=>x.motif)).toEqual(['frost','water']);
    expect(fx[1].delay).toBeLessThan(fx[2].delay);
    expect(planSpellShowcase(card,ev,anchors,[ev]).filter(x=>x.at.y===anchors.hero('ai').y)).toEqual([]);
  });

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
  it('drops Meteor from high above its actual chosen target with a dedicated single-target cinematic', () => {
    const cues = plan('red-rework-meteor', {target:minion});
    expect(cues).toMatchObject([
      {kind:'bolt',at:anchors.target(minion),motif:'fire',impact:'hit',cinematic:'legendaryMeteor'},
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
  it('keeps Ashes quiet during both choices and animates only confirmed creature damage', () => {
    const cardId = 'glo-ctl-red-15';
    const { state } = createMatch({ playerDeckId: 'red_deck', aiDeckId: 'blue_deck', aiDifficulty: 'normal', seed: 38 });
    state.phase = 'PLAYING'; state.turnStep = 'MAIN_1'; state.activePlayer = 'player';
    state.players.player.hand = [{ cardId, instanceId: 'ashes' }];
    state.players.player.manaPool = { ...createEmptyManaPool(), RED: 10 };
    for (const side of ['player', 'ai'] as const) {
      placeMinionInSlot(state, side, findCardDef('glo-grn-016')!, side + '-kept', 0);
      placeMinionInSlot(state, side, findCardDef('glo-grn-016')!, side + '-hit', 6);
    }
    const played = dispatchAction(state, { type: 'PLAY_CARD', playerId: 'player', instanceId: 'ashes' });
    const playedCue = played.events.find(e => e.type === 'SPELL_CAST')!;
    expect(played.state.pendingBoardKeepChoice?.playerId).toBe('player');
    expect(planSpellShowcase(findCardDef(cardId)!, playedCue, anchors)).toEqual([]);
    expect(played.events.filter(e => e.type === 'DAMAGE_DEALT')).toEqual([]);
    const first = dispatchAction(played.state, { type: 'RESOLVE_BOARD_KEEP_CHOICE', playerId: 'player', instanceIds: ['player-kept'] });
    expect(first.state.pendingBoardKeepChoice?.playerId).toBe('ai');
    expect(first.events.filter(e => e.type === 'DAMAGE_DEALT')).toEqual([]);
    const final = dispatchAction(first.state, { type: 'RESOLVE_BOARD_KEEP_CHOICE', playerId: 'ai', instanceIds: ['ai-kept'] });
    expect(final.state.pendingBoardKeepChoice).toBeUndefined();
    const hits = projectEventsForSeat(final.events, 'ai').filter(e => e.type === 'DAMAGE_DEALT');
    expect(hits.map(e => e.target)).toEqual([
      { kind: 'MINION', instanceId: 'player-hit' }, { kind: 'MINION', instanceId: 'ai-hit' },
    ]);
    const points = [{ x: 90, y: 200 }, { x: 210, y: 340 }];
    expect(hits.map((e, i) => planResolvedSpellImpact(e, points[i]))).toMatchObject(
      points.map(at => ({ kind: 'wave', at, motif: 'fire', cardId })));
    expect(planResolvedSpellImpact({ ...hits[0], amount: 0, armorAbsorbed: 8 }, points[0])).toBeUndefined();
    expect(planResolvedSpellImpact({ ...hits[0], sourceCardId: 'flame_sweep' }, points[0])).toBeUndefined();
  });

  it('centers Arcane Sphere between the two rows without inventing hits', () => {
    expect(plan('dec11-blue-037')).toMatchObject([
      { cinematic: 'arcaneSphere', at: { x: 370, y: 299.5 }, sphereHits: [] },
    ]);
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
