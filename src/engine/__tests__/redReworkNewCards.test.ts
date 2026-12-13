import { describe, expect, it } from 'vitest';
import {
  createEmptyManaPool, createMatch, dispatchAction, getCardDef, placeMinionInSlot,
} from '@/engine';
import type { GameAction } from '../types';
import { applyStatus, resolveDeaths } from '../effects';

const id = (key: string) => `red-rework-${key}`;

function fixture(key: string) {
  const { state } = createMatch({
    playerDeckId: 'red_deck', aiDeckId: 'black_deck', aiDifficulty: 'normal', seed: 77,
  });
  state.phase = 'PLAYING';
  state.activePlayer = 'player';
  state.turnStep = 'MAIN_1';
  state.players.player.hand = [{ cardId: id(key), instanceId: 'spell' }];
  state.players.player.manaPool = { ...createEmptyManaPool(), RED: 30 };
  return state;
}

function play(state: ReturnType<typeof fixture>, args: Partial<Extract<GameAction, { type: 'PLAY_CARD' }>> = {}) {
  return dispatchAction(state, { type: 'PLAY_CARD', playerId: 'player', instanceId: 'spell', ...args });
}

describe('red rework card additions using the existing engine', () => {
  it('grants the friendly creature a Final Trigger that damages only the opposing slot on death', () => {
    const s=fixture('explosive-collar');
    placeMinionInSlot(s,'player',getCardDef('ember_goblin'),'collared',3);
    placeMinionInSlot(s,'ai',getCardDef('dec13-green-025'),'opposite',3);
    placeMinionInSlot(s,'ai',getCardDef('glo-grn-013'),'untouched',2);
    const {state}=play(s,{target:{kind:'MINION',instanceId:'collared'}});
    const h=state.players.ai.board[3]!.health;
    const untouched=state.players.ai.board[2]!.health;
    const out: Parameters<typeof resolveDeaths>[1] = [];
    resolveDeaths(state,out,new Set(['collared']));
    expect(state.players.ai.board[3]!.health).toBe(h-6);
    expect(state.players.ai.board[2]!.health).toBe(untouched);
    expect(out.filter(e=>e.type==='FINAL_TRIGGER_FIRED')).toHaveLength(1);
  });

  it('converts only its owner’s Flame use into Burn while Flame Wizard is on the board', () => {
    const s=fixture('flame-wizard');
    placeMinionInSlot(s,'ai',getCardDef('glo-grn-013'),'target',3);
    const {state}=play(s,{slotIndex:1,target:{kind:'MINION',instanceId:'target'}});
    const red=state.players.player; const targetHp=state.players.ai.board[3]!.health;
    expect(state.players.ai.board[3]!.statuses.burn).toBe(1);
    red.resources.RED=6;
    const use: GameAction={type:'USE_GRAVEYARD_RESOURCE',playerId:'player',color:'RED',target:{kind:'MINION',instanceId:'target'}};
    const burning=dispatchAction(state,use);
    expect(burning.state.players.ai.board[3]!.health).toBe(targetHp);
    expect(burning.state.players.ai.board[3]!.statuses.burn).toBe(2);
    expect(burning.events.some(e=>e.type==='DAMAGE_DEALT')).toBe(false);
    burning.state.players.player.board[1]=null;
    const damage=dispatchAction(burning.state,use);
    expect(damage.state.players.ai.board[3]!.health).toBe(targetHp-1);
    expect(damage.state.players.ai.board[3]!.statuses.burn).toBe(2);
  });

  it('applies self-Burn on entry rather than burning either hero', () => {
    const r = play(fixture('blazing-bird'), { slotIndex: 0 });
    expect(r.state.players.player.board[0]).toMatchObject({ attack: 3, health: 4, statuses: { burn: 1 } });
    expect(r.state.players.player.hero.statuses.burn).toBe(0);
    expect(r.state.players.ai.hero.statuses.burn).toBe(0);
  });

  it('summons the Foundry Spirits without a graveyard payout, and supports the Field Tap effect', () => {
    const s = fixture('great-foundry');
    const target = placeMinionInSlot(s, 'ai', getCardDef('glo-grn-007'), 'target', 0);
    const { state: played } = play(s);
    const field = played.players.player.field!;
    const spirits = played.players.player.board.filter((minion) => minion !== null);
    expect(spirits).toHaveLength(2);
    expect(spirits[0]).toMatchObject({ cardId: id('foundry-spirit'), attack: 1, health: 1, summoningSickness: false });
    expect(spirits[1]).toMatchObject({ cardId: id('foundry-spirit'), attack: 1, health: 1, summoningSickness: false });
    const flameBefore = played.players.player.resources.RED;
    const graveSize = played.players.player.graveyard.length;
    resolveDeaths(played, [], new Set(spirits.map((minion) => minion.instanceId)));
    expect(played.players.player.resources.RED).toBe(flameBefore);
    expect(played.players.player.graveyard).toHaveLength(graveSize + 2);

    played.players.player.resources.RED = 4;
    const { state: activated } = dispatchAction(played, {
      type: 'ACTIVATE_ABILITY', playerId: 'player', sourceKind: 'FIELD',
      instanceId: field.instanceId, abilityId: 'searing-foundry',
      target: { kind: 'MINION', instanceId: target.instanceId },
    });
    expect(activated.players.player.field?.tapped).toBe(true);
    expect(activated.players.player.resources.RED).toBe(0);
    expect(activated.players.ai.board[0]!.statuses.burn).toBe(2);
  });

  it('creates the existing spells by ID without extra deck copies or drawing', () => {
    const { state } = play(fixture('drying-fire-unit'));
    expect(state.players.player.hand.map((c) => c.cardId)).toEqual(Array(4).fill('ex-red-009'));
    const turtle = placeMinionInSlot(state, 'player', getCardDef(id('fire-turtle')), 'turtle', 1);
    resolveDeaths(state, [], new Set([turtle.instanceId]));
    expect(state.players.player.hand[state.players.player.hand.length - 1]?.cardId).toBe('ex-red-015');
  });

  it('removes only available Fertilizer and grants Flame for complete pairs', () => {
    const s = fixture('charcoal-kiln');
    s.players.ai.resources.GREEN = 3;
    const { state } = play(s);
    expect(state.players.ai.resources.GREEN).toBe(0);
    expect(state.players.player.resources.RED).toBe(2); // One from the spell entering the graveyard; one from two Fertilizer.
    expect(state.players.player.resources.GREEN).toBe(0);
  });

  it('requires and consumes exactly four Haste creatures from your graveyard, then draws two', () => {
    const s = fixture('gravefire-energy');
    expect(getCardDef('cinder_raider').keywords).toContain('HASTE');
    s.players.player.graveyard = Array.from({ length: 3 }, (_, i) => ({
      cardId: 'cinder_raider', instanceId: `haste-${i}`,
    }));
    s.players.player.graveyard.push({ cardId: id('blazing-bird'), instanceId: 'no-haste' });
    expect(() => play(s)).toThrow('ต้องมีครีเชอร์ Haste ในสุสานเพียงพอ');
    s.players.player.graveyard.push({ cardId: 'cinder_raider', instanceId: 'haste-3' });
    s.players.player.graveyard.push({ cardId: 'cinder_raider', instanceId: 'haste-4' });
    const { state } = play(s);
    expect(state.players.player.hand).toHaveLength(2);
    expect(state.players.player.graveyard.map((entry) => entry.instanceId)).toEqual(['no-haste', 'haste-4', 'spell']);
  });

  it('does not apply Burn to the Flame Eater', () => {
    const s = fixture('flame-eater');
    const r = play(s, { slotIndex: 0 });
    const creature = r.state.players.player.board[0]!;
    applyStatus(r.state, 'ai', { kind: 'MINION', instanceId: creature.instanceId }, 'burn', 1, r.events);
    expect(creature.statuses.burn).toBe(0);
  });

  it('damages only both center slots with Central Fireline', () => {
    const s = fixture('central-fireline');
    for (const side of ['player', 'ai'] as const) {
      placeMinionInSlot(s, side, getCardDef('glo-grn-007'), side + '-center', 3);
      placeMinionInSlot(s, side, getCardDef('glo-grn-007'), side + '-neighbor', 2);
    }
    const { state } = play(s);
    for (const side of ['player', 'ai'] as const) {
      expect(state.players[side].board[3]!.health).toBe(s.players[side].board[3]!.health - 3);
      expect(state.players[side].board[2]!.health).toBe(s.players[side].board[2]!.health);
    }
  });

  it('summons two Fire Scorpions and applies the death Burn to an enemy creature only', () => {
    const s = fixture('giant-fire-scorpion');
    const { state } = play(s, { slotIndex: 0 });
    const giant = state.players.player.board[0]!;
    resolveDeaths(state, [], new Set([giant.instanceId]));
    const scorpions = state.players.player.board.filter((creature) => creature?.cardId === id('fire-scorpion'));
    expect(scorpions).toHaveLength(2);
    const enemy = placeMinionInSlot(state, 'ai', getCardDef('glo-grn-007'), 'enemy', 0);
    resolveDeaths(state, [], new Set([scorpions[0]!.instanceId]));
    expect(enemy.statuses.burn).toBe(1);
    expect(state.players.ai.hero.statuses.burn).toBe(0);
  });

  it('splits Lava Eruption into eight seeded hits across both heroes', () => {
    const s = fixture('lava-eruption');
    const result = play(s);
    expect(play(s)).toEqual(result);
    expect(result.state.players.player.hero.hp).toBeLessThan(40);
    expect(result.state.players.ai.hero.hp).toBeLessThan(40);
    expect(result.state.players.player.hero.hp + result.state.players.ai.hero.hp).toBe(72);
  });

  it('deals 12 to the selected target for Meteor', () => {
    const s = fixture('meteor');
    const startingHp = s.players.ai.hero.hp;
    const { state } = play(s, { target: { kind: 'HERO', playerId: 'ai' } });
    expect(state.players.ai.hero.hp).toBe(startingHp - 12);
  });
});
