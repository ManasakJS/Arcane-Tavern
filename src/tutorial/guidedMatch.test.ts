import { describe, expect, it } from 'vitest';
import { startGuide, advanceGuide, lessons, activeLesson } from './guidedMatch';

describe('guided match', () => {
  it('does not let the learner bypass, restart, or act on the wrong target', () => {
    const s = startGuide();
    expect(advanceGuide(s, 'skip')).toBe(s);
    expect(advanceGuide(s, 'exit')).toBe(s);
    expect(advanceGuide(s, lessons[lessons.length-1]!.id)).toBe(s);
  });
  it('applies blocking, Field effects, resources, paid time, and the cycle', () => {
    const frames = new Map();
    let s = startGuide();
    for (const l of lessons) {
      s = advanceGuide(s, l.id);
      frames.set(l.id, s.state);
    }
    const player = (id: string) => frames.get(id).players.player;
    const enemy = (id: string) => frames.get(id).players.ai;
    expect(player('mana').maxManaPool.RED).toBe(1);
    expect(player('place').board[0].cardId).toBe('ember_goblin');
    expect(frames.get('assign').combat.blockers['practice-squire']).toEqual(['practice-guard']);
    expect(player('block').hero.hp).toBe(player('assign').hero.hp);
    expect(enemy('next-drill').board[4].armor).toBe(1);
    const sorceryTarget = enemy('sorcery-target').board[4];
    if (sorceryTarget) expect(sorceryTarget.armor).toBe(0);
    expect(enemy('flame-target').board[5].health).toBeLessThan(enemy('flame-resource').board[5].health);
    expect(enemy('field-red').board[1].health).toBeLessThan(enemy('sorcery-target').board[1].health);
    expect(player('burn').field.tapped).toBe(true);
    expect(enemy('burn').hero.statuses.burn).toBeGreaterThan(0);
    expect(player('field-blue').field.biome).toBe('OCEAN');
    expect(player('field-blue').graveyard.some((c: {cardId:string})=>c.cardId==='volcanic_caldera_field')).toBe(true);
    expect(player('resource').hero.armor).toBeGreaterThan(player('graveyard').hero.armor);
    expect(player('green-target').board[2].attack).toBeGreaterThan(player('green-resource').board[2].attack);
    expect(player('blue-target').board[2].maxHealth).toBeGreaterThan(player('blue-resource').board[2].maxHealth);
    expect(player('white-resource').hero.hp).toBeGreaterThan(player('black-resource').hero.hp);
    expect(frames.get('gray-resource').clock.remainingMs.player - frames.get('white-resource').clock.remainingMs.player).toBe(10_000);
    expect(frames.get('creature-ability').clock.remainingMs.player).toBe(frames.get('gray-resource').clock.remainingMs.player - 15_000);
    expect(frames.get('clock-target').clock.remainingMs.player).toBe(frames.get('clock').clock.remainingMs.player);
    expect(enemy('burn-tick').hero.hp).toBeLessThan(enemy('clock-target').hero.hp);
    expect(frames.get('night').timeOfDay).toBe('NIGHT');
    expect(frames.get('instant').turnStep).toBe('COMBAT_TRICKS');
    expect(frames.get('pass').turnStep).toBe('MAIN_2');
  });
  it('resolves every required action with the real rules, including win and the clock', () => {
    let s = startGuide();
    const seen = new Set<string>();
    while (activeLesson(s)) {
      const step = activeLesson(s)!;
      expect(advanceGuide(s, 'not-this-step')).toBe(s);
      s = advanceGuide(s, step.id);
      seen.add(step.id);
    }
    expect(seen.size).toBe(lessons.length);
    expect(s.state.winner).toBe('PLAYER_WIN');
  });
});
