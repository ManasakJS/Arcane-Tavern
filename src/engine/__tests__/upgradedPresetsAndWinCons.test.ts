import { describe, expect, it } from 'vitest';
import {
  computeAiMulligan,
  createEmptyManaPool,
  createMatch,
  getAllDecks,
  getCardDef,
} from '@/engine';
import { isDeckCardAvailable } from '@/engine/deckVisibility';
import { getPresetBotPlan, presetPlayAdjustment } from '@/engine/botPresetPlans';
import { masterCardKeepValue, masterMulligan } from '@/engine/masterChoices';
import { placeMinionInSlot } from '@/engine/effects';
import { validateDeckSubmission } from '../../../server/deckValidator';

describe('Competitive Constructed 76-deck upgrade & AI Win-Condition piloting', () => {
  it('upgrades all 76 preset decks to valid 40-card Competitive rosters (>=4 Legendaries, >=9 Epics, >=20 Creatures)', () => {
    const decks = getAllDecks();
    expect(decks).toHaveLength(76);

    const uniqueLegendaries = new Set<string>();
    for (const deck of decks) {
      const validated = validateDeckSubmission({ deckId: deck.id, cardIds: deck.cardIds });
      expect(validated.cardIds, deck.id).toHaveLength(40);

      const defs = deck.cardIds.map((id) => getCardDef(id));
      expect(defs.every((c) => isDeckCardAvailable(c)), deck.id).toBe(true);

      const legendaries = defs.filter((c) => c.rarity === 'LEGENDARY');
      const epics = defs.filter((c) => c.rarity === 'EPIC');
      const creatures = defs.filter((c) => c.type === 'CREATURE');
      for (const l of legendaries) uniqueLegendaries.add(l.id);

      expect(legendaries.length, `${deck.id} legendaries`).toBeGreaterThanOrEqual(4);
      expect(epics.length, `${deck.id} epics`).toBeGreaterThanOrEqual(9);
      expect(creatures.length, `${deck.id} creatures`).toBeGreaterThanOrEqual(20);

      const plan = getPresetBotPlan(deck.id);
      expect(plan, `${deck.id} bot plan`).toBeDefined();
      expect(deck.cardIds, `${deck.id} keyCards`).toEqual(expect.arrayContaining([...plan!.keyCards]));
    }

    // Showcase broad Legendary variety across all 7 colors + multi-color packages
    expect(uniqueLegendaries.size).toBeGreaterThanOrEqual(75);
  });

  it('keeps cheap modern ramp spells in Mulligan and ships 12m-40m high-cost finishers back', () => {
    const { state } = createMatch({
      playerDeckId: 'red_deck',
      aiDeckId: 'green_deck',
      aiDifficulty: 'nightmare',
      seed: 314,
    });
    state.phase = 'MULLIGAN';
    state.players.ai.hand = [
      { instanceId: 'early-ant', cardId: 'dec13-green-003' }, // 3m ramp creature
      { instanceId: 'ramp-fruit', cardId: 'ccr-green-037' }, // 2m +1 Max Green sorcery
      { instanceId: 'finisher-1', cardId: 'glo-grn-014' }, // 12m Hydra
      { instanceId: 'finisher-2', cardId: 'dec13-green-001' }, // 12m Tortoise
    ];

    const hardShip = computeAiMulligan(state, 'ai', 'hard');
    expect(hardShip).toContain('finisher-1');
    expect(hardShip).toContain('finisher-2');
    expect(hardShip).not.toContain('ramp-fruit');
    expect(hardShip).not.toContain('early-ant');

    const masterShip = masterMulligan(state, 'ai');
    expect(masterShip).toContain('finisher-1');
    expect(masterShip).toContain('finisher-2');
    expect(masterShip).not.toContain('ramp-fruit');
    expect(masterShip).not.toContain('early-ant');
  });

  it('protects active Frost/Leviathan hand-combo ingredients in masterCardKeepValue when partner is held', () => {
    const { state } = createMatch({
      playerDeckId: 'red_deck',
      aiDeckId: 'variant_blue_fusion',
      aiDifficulty: 'nightmare',
      seed: 271,
    });
    state.phase = 'PLAYING';
    state.activePlayer = 'ai';
    state.turnStep = 'MAIN_1';
    state.players.ai.maxManaPool.BLUE = 6;
    state.players.ai.manaPool.BLUE = 6;

    const partA = { instanceId: 'combo-a', cardId: 'ccr-blue-132' }; // วารีฉีกกระชาก (partner: ccr-blue-125)
    const partB = { instanceId: 'combo-b', cardId: 'ccr-blue-125' }; // ยกคลื่นสร้างมีดเหมันต์

    state.players.ai.hand = [partA];
    const aloneVal = masterCardKeepValue(state, partA);

    state.players.ai.hand = [partA, partB];
    const pairedVal = masterCardKeepValue(state, partA);

    expect(pairedVal).toBeGreaterThan(aloneVal + 4);
  });

  it('restrains symmetric wipes on empty/winning boards and protects active Legendary Fields from downgrade', () => {
    const { state } = createMatch({
      playerDeckId: 'red_deck',
      aiDeckId: 'variant_white_light_vault',
      aiDifficulty: 'nightmare',
      seed: 512,
    });
    state.phase = 'PLAYING';
    state.activePlayer = 'ai';
    state.turnStep = 'MAIN_1';
    state.players.ai.board.fill(null);
    state.players.player.board.fill(null);
    state.players.ai.manaPool = createEmptyManaPool();
    state.players.ai.manaPool.WHITE = 20;

    // Empty enemy board -> symmetric board wipe must be heavily penalized
    const wipeAdjEmpty = presetPlayAdjustment(state, getCardDef('core-white-v2-157'), 'wipe-1');
    expect(wipeAdjEmpty).toBeLessThanOrEqual(-40);

    // Enemy ahead with 3 attackers vs 0 allies -> wipe should be encouraged
    placeMinionInSlot(state, 'player', getCardDef('glo-yel-011'), 'e1', 0);
    placeMinionInSlot(state, 'player', getCardDef('glo-yel-011'), 'e2', 1);
    placeMinionInSlot(state, 'player', getCardDef('glo-yel-011'), 'e3', 2);
    const wipeAdjBehind = presetPlayAdjustment(state, getCardDef('core-white-v2-157'), 'wipe-1');
    expect(wipeAdjBehind).toBeGreaterThan(0);

    // Active Legendary Field (Eden Garden) should not be downgraded by a non-Legendary Field
    state.players.ai.field = {
      instanceId: 'eden-field',
      cardId: 'dec13-eden-039',
      ownerId: 'ai',
      biome: getCardDef('dec13-eden-039').fieldBiome ?? 'STONE',
      tapped: false,
      activatedUsedThisTurn: false,
    };
    const downgradeAdj = presetPlayAdjustment(state, getCardDef('dec11-white-028'), 'temple-field');
    expect(downgradeAdj).toBeLessThan(-10);
  });
});
