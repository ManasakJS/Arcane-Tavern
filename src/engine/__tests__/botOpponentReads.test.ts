import { describe, expect, it } from 'vitest';
import { estimateOpponentReplyPressure } from '../botOpponentReads';
import { createMatch } from '../reducer';
import { createEmptyManaPool } from '../mana';
import type { CardInstance, GameState } from '../types';

function cards(...ids: string[]): CardInstance[] {
  return ids.map((cardId, i) => ({ cardId, instanceId: 'fixture-' + i }));
}

function state(): GameState {
  const s = createMatch({playerDeckId:'red_deck', aiDeckId:'white_deck', aiDifficulty:'hard', seed:42}).state;
  s.phase = 'PLAYING';
  s.activePlayer = 'ai';
  s.turnStep = 'MAIN_1';
  s.players.player.graveyard = [];
  s.players.player.hand = cards('squire_token','lightning_bolt','sky_griffin');
  s.players.player.manaPool = {...createEmptyManaPool(), RED:3};
  s.players.player.maxManaPool = {...createEmptyManaPool(), RED:5};
  return s;
}

describe('public opposite-side pressure priors', () => {
  it('has identical output if either deck or the opposing hand changes identity', () => {
    const s = state();
    const original = estimateOpponentReplyPressure(s, 'ai');
    // Fail on direct inspection, iteration, object spread or array iteration of either deck.
    s.players.player.deck = s.players.ai.deck = new Proxy([] as CardInstance[], {
      get() { throw new Error('deck should never be read'); },
    });
    s.players.player.hand = new Proxy(cards('iron_golem','iron_golem','iron_golem'), {
      get(target, key) {
        if (key === 'length') return target.length;
        throw new Error('opposing hand identities are hidden');
      },
    });
    expect(estimateOpponentReplyPressure(s, 'ai')).toEqual(original);
  });

  it('ignores pass flags that can encode implicit hidden instant availability', () => {
    const s = state();
    s.turnStep = 'COMBAT_TRICKS';
    s.combat = {
      attackingPlayer:'ai', defendingPlayer:'player', attackers:[], blockers:{},
      blockedSnapshot:{}, priorityPlayer:'player', tricksPassedBy:[],
    };
    const noPass = estimateOpponentReplyPressure(s, 'ai');
    s.combat.tricksPassedBy = ['player'];
    expect(estimateOpponentReplyPressure(s, 'ai')).toEqual(noPass);
  });

  it('recognizes revealed instant evidence only with enough mana of the right color', () => {
    const s = state();
    const neutral = estimateOpponentReplyPressure(s, 'ai').interactionPressure;
    s.players.player.graveyard = cards('lightning_bolt','lightning_bolt');
    expect(estimateOpponentReplyPressure(s, 'ai').interactionPressure).toBeGreaterThan(neutral);
    s.players.player.manaPool = {...createEmptyManaPool(), BLUE:3};
    const wrongColor = estimateOpponentReplyPressure(s, 'ai').interactionPressure;
    s.players.player.graveyard = [];
    expect(estimateOpponentReplyPressure(s, 'ai').interactionPressure).toBe(wrongColor);
  });

  it('separates current response from next own turn deployment after mana refill', () => {
    const s = state();
    s.players.player.manaPool = createEmptyManaPool();
    const exhausted = estimateOpponentReplyPressure(s, 'ai');
    expect(exhausted.interactionPressure).toBe(0);
    expect(exhausted.deploymentPressure).toBeGreaterThan(0);
    s.players.player.hand = [];
    const noHand = estimateOpponentReplyPressure(s, 'ai');
    expect(noHand.interactionPressure).toBe(0);
    expect(noHand.deploymentPressure).toBeLessThan(exhausted.deploymentPressure);
  });

  it('does not turn graveyard evidence into certainty or overcount copies', () => {
    const s = state();
    const p = s.players.player;
    p.manaPool.RED = p.maxManaPool.RED = 100;
    p.hand = Array.from({length:20}, (_, i) => ({cardId:'squire_token',instanceId:String(i)}));
    p.graveyard = cards('lightning_bolt');
    const once = estimateOpponentReplyPressure(s, 'ai');
    p.graveyard = cards(...Array<string>(12).fill('lightning_bolt'));
    expect(estimateOpponentReplyPressure(s, 'ai')).toEqual(once);
    expect(once.scenarios.map(x => x.kind)).toEqual(['NO_TRICK','RESERVE_INTERACTION','SPEND_ON_THREAT']);
    expect(once.scenarios.reduce((sum, x) => sum + x.weight, 0)).toBeCloseTo(1);
    expect(once.scenarios.every(x => x.weight >= 0 && x.weight <= 1)).toBe(true);
    expect(once.scenarios[0].weight).toBeGreaterThanOrEqual(0.35);
  });

  it('treats the same public information the same for either actor', () => {
    const s = state();
    s.players.ai.manaPool = {...s.players.player.manaPool};
    s.players.ai.maxManaPool = {...s.players.player.maxManaPool};
    s.players.ai.graveyard = s.players.player.graveyard = cards('lightning_bolt');
    s.players.ai.hand = cards('dawn_squire','iron_golem','red_rework_phoenix');
    const reserve = estimateOpponentReplyPressure(s, 'ai');
    s.activePlayer = 'player';
    expect(estimateOpponentReplyPressure(s, 'player')).toEqual(reserve);
  });
});
