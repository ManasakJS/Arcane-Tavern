// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { createMatch, dispatchAction } from '../../src/engine/reducer';
import { placeMinionInSlot, phaseCreature } from '../../src/engine/effects';
import { getCardDef } from '../../src/engine/cardRegistry';
import { createEmptyManaPool } from '../../src/engine/mana';
import { createEmptyStatuses } from '../../src/engine/status';
import { getEffectiveCreatureStats } from '../../src/engine/positioning';
import type { GameEvent } from '../../src/engine/events';
import { MAX_CREATURE_SLOTS, type GameAction } from '../../src/engine/types';
import {
  flipPlayerId,
  projectClockForSeat,
  projectEventsForSeat,
  projectStateForSeat,
  remapActionFromClient,
} from '../projection';
import { HIDDEN_CARD_ID } from '../protocol';

describe('server/projection', () => {
  it('projects Gray countdown allegiance without mutating authoritative state', () => {
    const {state}=createMatch({playerDeckId:'white_deck',aiDeckId:'red_deck',aiDifficulty:'hard',seed:889});
    const countdown={turns:1,observedOwner:'ai',sourceCardId:'dec12-gray-007',sourceInstanceId:'gray-cast-7',resolve:'GROUND_FLIERS'} as const;
    state.players.player.scheduledGrayCore=[countdown];
    expect(projectStateForSeat(state,'player').players.player.scheduledGrayCore?.[0]?.observedOwner).toBe('ai');
    expect(projectStateForSeat(state,'ai').players.ai.scheduledGrayCore?.[0]?.observedOwner).toBe('player');
    expect(state.players.player.scheduledGrayCore?.[0]?.observedOwner).toBe('ai');
  });
  it('hides exact Gray RNG clocks from both clients, preserving deterministic scheduled return', () => {
    const {state}=createMatch({playerDeckId:'white_deck',aiDeckId:'red_deck',aiDifficulty:'hard',seed:951});
    state.players.player.scheduledGrayManaTurns=[11,18];
    placeMinionInSlot(state,'player',getCardDef('dec12-gray-047'),'secret-phase',0);
    placeMinionInSlot(state,'player',getCardDef('dec12-gray-048'),'known-phase',1);
    phaseCreature(state,'secret-phase',[],{turns:0});
    phaseCreature(state,'known-phase',[],{turns:3});
    Object.assign(state.players.player.phasedOut[0],{grayTempoSecret:true,grayTempoDueTurn:11});
    state.players.player.phasedOut[1].grayTempoDueTurn=8;
    for (const seat of ['player','ai'] as const) {
      const player=projectStateForSeat(state,seat).players[seat==='player'?'player':'ai'];
      expect(player.scheduledGrayManaTurns).toBeUndefined();
      expect(player.phasedOut[0].grayTempoDueTurn).toBeUndefined();
      expect(player.phasedOut[1].grayTempoDueTurn).toBe(8);
    }
    expect(state.players.player.scheduledGrayManaTurns).toEqual([11,18]);
    expect(state.players.player.phasedOut[0].grayTempoDueTurn).toBe(11);
  });
  it('flips player IDs symmetrically', () => {
    expect(flipPlayerId('player')).toBe('ai');
    expect(flipPlayerId('ai')).toBe('player');
  });

  it('redacts opponent hand and deck for seat "player" without mutating source state', () => {
    // Arrange
    const { state } = createMatch({
      playerDeckId: 'white_deck',
      aiDeckId: 'red_deck',
      aiDifficulty: 'hard',
      seed: 12345,
    });
    const originalAiHandFirst = state.players.ai.hand[0].cardId;

    // Act
    const projected = projectStateForSeat(state, 'player');

    // Assert
    expect(projected.players.player.hand.every((c) => c.cardId !== HIDDEN_CARD_ID)).toBe(true);
    expect(projected.players.ai.hand).toHaveLength(state.players.ai.hand.length);
    expect(projected.players.ai.hand.every((c) => c.cardId === HIDDEN_CARD_ID)).toBe(true);
    expect(projected.players.ai.deck).toHaveLength(state.players.ai.deck.length);
    expect(projected.players.ai.deck.every((c) => c.cardId === HIDDEN_CARD_ID)).toBe(true);
    expect(state.players.ai.hand[0].cardId).toBe(originalAiHandFirst);
  });

  it('mirrors state for seat "ai" across players, board/field, resources, phasedOut, clock, combat, winner, and stats while redacting opponent hand/deck', () => {
    // Arrange
    const { state } = createMatch({
      playerDeckId: 'white_deck',
      aiDeckId: 'blue_deck',
      aiDifficulty: 'hard',
      seed: 777,
    });
    state.firstPlayer = 'ai';
    state.activePlayer = 'ai';
    state.winner = 'AI_WIN';
    state.lastFieldPlayedBy = 'player';
    state.clock = {
      remainingMs: { player: 720_000, ai: 845_000 },
      turnRemainingMs: 55_000,
      activeClockPlayer: 'ai',
    };
    state.stats = {
      turnsPlayed: 6,
      cardsPlayed: { player: 4, ai: 9 },
      damageDealt: { player: 12, ai: 30 },
      minionsDestroyed: { player: 3, ai: 1 },
    };
    const emptyStatuses = {
      poison: 0,
      bleeding: 0,
      laceration: 0,
      burn: 0,
      burnRemainingMs: 0,
      burnTickAccumMs: 0,
      wet: 0,
      freeze: 0,
      sleep: 0,
        vulnerable: 0,
        weakened: 0,
        bloodMark: 0,
        spore: 0,
        moltenArmor: 0,
    };
    state.players.ai.board[0] = {
      instanceId: 'm_ai_1',
      cardId: 'zephyr_hawk',
      ownerId: 'ai',
      slotIndex: 0,
      attack: 2,
      health: 2,
      maxHealth: 2,
      baseAttack: 2,
      baseHealth: 2,
      armor: 0,
      keywords: ['FLYING'],
      tempAttackBonus: 0,
      tempHealthBonus: 0,
      tempKeywords: [],
      statuses: { ...emptyStatuses },
      tapped: false,
      summoningSickness: false,
      activatedUsedThisTurn: false,
    };
    state.players.player.field = {
      instanceId: 'f_p_1',
      cardId: 'celestial_sanctuary_field',
      ownerId: 'player',
      biome: 'SANCTUARY',
      tapped: false,
      activatedUsedThisTurn: false,
    };
    state.players.ai.field = {
      instanceId: 'f_ai_1',
      cardId: 'chronos_observatory_field',
      ownerId: 'ai',
      biome: 'CHRONOS',
      tapped: true,
      activatedUsedThisTurn: true,
    };
    state.players.player.resources.WHITE = 3;
    state.players.ai.resources.GRAY = 4;
    state.players.player.resourceUsesThisTurn.WHITE = 1;
    state.players.ai.resourceUsesThisTurn.GRAY = 1;
    state.players.player.timeExtensionsUsed = 2;
    state.players.ai.timeExtensionsUsed = 1;
    state.players.ai.phasedOut = [
      {
        turnsRemaining: 2,
        bonusAttack: 1,
        bonusHealth: 1,
        minion: {
          instanceId: 'm_phased_ai',
          cardId: 'chronos_rex',
          ownerId: 'ai',
          slotIndex: 2,
          attack: 5,
          health: 5,
          maxHealth: 5,
          baseAttack: 5,
          baseHealth: 5,
          armor: 0,
          keywords: ['TRAMPLE'],
          tempAttackBonus: 0,
          tempHealthBonus: 0,
          tempKeywords: [],
          statuses: { ...emptyStatuses },
          tapped: false,
          summoningSickness: false,
          activatedUsedThisTurn: false,
        },
      },
    ];
    state.combat = {
      attackingPlayer: 'ai',
      defendingPlayer: 'player',
      attackers: ['m_ai_1'],
      blockers: { m_ai_1: [] },
      blockedSnapshot: { m_ai_1: false },
      priorityPlayer: 'player',
      tricksPassedBy: ['player'],
    };

    // Act
    const projected = projectStateForSeat(state, 'ai');

    // Assert
    expect(projected.firstPlayer).toBe('player');
    expect(projected.activePlayer).toBe('player');
    expect(projected.winner).toBe('PLAYER_WIN');
    expect(projected.lastFieldPlayedBy).toBe('ai');
    expect(projected.clock).toEqual({
      remainingMs: { player: 845_000, ai: 720_000 },
      turnRemainingMs: 55_000,
      activeClockPlayer: 'player',
    });
    expect(projected.players.player.id).toBe('player');
    expect(projected.players.player.hero.playerId).toBe('player');
    expect(projected.players.player.deckId).toBe('blue_deck');
    expect(projected.players.ai.id).toBe('ai');
    expect(projected.players.ai.hero.playerId).toBe('ai');
    expect(projected.players.ai.deckId).toBe('white_deck');

    expect(projected.players.player.board[0]?.ownerId).toBe('player');
    expect(projected.players.player.field?.ownerId).toBe('player');
    expect(projected.players.player.field?.biome).toBe('CHRONOS');
    expect(projected.players.ai.field?.ownerId).toBe('ai');
    expect(projected.players.ai.field?.biome).toBe('SANCTUARY');
    expect(projected.players.player.resources.GRAY).toBe(4);
    expect(projected.players.ai.resources.WHITE).toBe(3);
    expect(projected.players.player.resourceUsesThisTurn.GRAY).toBe(1);
    expect(projected.players.ai.resourceUsesThisTurn.WHITE).toBe(1);
    expect(projected.players.player.timeExtensionsUsed).toBe(1);
    expect(projected.players.ai.timeExtensionsUsed).toBe(2);
    expect(projected.players.player.phasedOut[0]?.minion.ownerId).toBe('player');

    expect(projected.stats.cardsPlayed).toEqual({ player: 9, ai: 4 });
    expect(projected.stats.damageDealt).toEqual({ player: 30, ai: 12 });
    expect(projected.stats.minionsDestroyed).toEqual({ player: 1, ai: 3 });

    expect(projected.combat).toEqual({
      attackingPlayer: 'player',
      defendingPlayer: 'ai',
      attackers: ['m_ai_1'],
      blockers: { m_ai_1: [] },
      blockedSnapshot: { m_ai_1: false },
      priorityPlayer: 'ai',
      tricksPassedBy: ['ai'],
    });

    expect(projected.players.player.hand.every((c) => c.cardId !== HIDDEN_CARD_ID)).toBe(true);
    expect(projected.players.ai.hand.every((c) => c.cardId === HIDDEN_CARD_ID)).toBe(true);
    expect(projected.players.ai.deck.every((c) => c.cardId === HIDDEN_CARD_ID)).toBe(true);
  });

  it('mirrors events and redacts only opponent CARD_DRAWN while preserving public zone events', () => {
    // Arrange
    const events: GameEvent[] = [
      {
        id: 'e1',
        type: 'GAME_STARTED',
        matchId: 'm1',
        firstPlayer: 'ai',
        playerDeckId: 'white_deck',
        aiDeckId: 'black_deck',
        playerColor: 'WHITE',
        aiColor: 'BLACK',
        playerColors: ['WHITE'],
        aiColors: ['BLACK'],
        aiDifficulty: 'hard',
      },
      {
        id: 'e2',
        type: 'CARD_DRAWN',
        playerId: 'player',
        instanceId: 'c1',
        cardId: 'dawn_squire',
        handCount: 4,
        deckRemaining: 26,
      },
      {
        id: 'e3',
        type: 'CARD_DRAWN',
        playerId: 'ai',
        instanceId: 'c2',
        cardId: 'venom_viper',
        handCount: 5,
        deckRemaining: 25,
      },
      {
        id: 'e4',
        type: 'CARD_PLAYED',
        playerId: 'player',
        instanceId: 'c3',
        cardId: 'radiant_smite',
        manaSpent: 2,
        target: { kind: 'HERO', playerId: 'ai' },
      },
      {
        id: 'e5',
        type: 'GAME_OVER',
        winner: 'AI_WIN',
        reason: 'HP_ZERO',
        turnNumber: 8,
      },
    ];

    // Act
    const forPlayer = projectEventsForSeat(events, 'player');
    const forAi = projectEventsForSeat(events, 'ai');

    // Assert: Seat A ('player')
    expect(forPlayer[1]).toMatchObject({ type: 'CARD_DRAWN', playerId: 'player', cardId: 'dawn_squire' });
    expect(forPlayer[2]).toMatchObject({ type: 'CARD_DRAWN', playerId: 'ai', cardId: HIDDEN_CARD_ID });
    expect(forPlayer[3]).toMatchObject({
      type: 'CARD_PLAYED',
      playerId: 'player',
      cardId: 'radiant_smite',
      target: { kind: 'HERO', playerId: 'ai' },
    });

    // Assert: Seat B ('ai')
    expect(forAi[0]).toMatchObject({
      type: 'GAME_STARTED',
      firstPlayer: 'player',
      playerDeckId: 'black_deck',
      aiDeckId: 'white_deck',
      playerColor: 'BLACK',
      aiColor: 'WHITE',
      playerColors: ['BLACK'],
      aiColors: ['WHITE'],
    });
    expect(forAi[1]).toMatchObject({ type: 'CARD_DRAWN', playerId: 'ai', cardId: HIDDEN_CARD_ID });
    expect(forAi[2]).toMatchObject({ type: 'CARD_DRAWN', playerId: 'player', cardId: 'venom_viper' });
    expect(forAi[3]).toMatchObject({
      type: 'CARD_PLAYED',
      playerId: 'ai',
      cardId: 'radiant_smite',
      target: { kind: 'HERO', playerId: 'player' },
    });
    expect(forAi[4]).toMatchObject({ type: 'GAME_OVER', winner: 'PLAYER_WIN' });
  });

  it('remaps client GameAction playerId and HERO target from client perspective to authoritative seat', () => {
    // Arrange
    const playAction: GameAction = {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'c10',
      target: { kind: 'HERO', playerId: 'ai' },
    };
    const abilityAction: GameAction = {
      type: 'ACTIVATE_ABILITY',
      playerId: 'player',
      sourceKind: 'FIELD',
      instanceId: 'f1',
      abilityId: 'ping',
      target: { kind: 'HERO', playerId: 'player' },
    };
    const resourceAction: GameAction = {
      type: 'USE_GRAVEYARD_RESOURCE',
      playerId: 'player',
      color: 'RED',
      target: { kind: 'HERO', playerId: 'ai' },
    };
    const tickAction: GameAction = {
      type: 'TICK_CLOCK',
      deltaMs: 1000,
    };

    // Act
    const remappedForPlayer = remapActionFromClient(playAction, 'player');
    const remappedPlayForAi = remapActionFromClient(playAction, 'ai');
    const remappedAbilityForAi = remapActionFromClient(abilityAction, 'ai');
    const remappedResourceForAi = remapActionFromClient(resourceAction, 'ai');
    const remappedTick = remapActionFromClient(tickAction, 'ai');

    // Assert
    expect(remappedForPlayer).toEqual({
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'c10',
      target: { kind: 'HERO', playerId: 'ai' },
    });
    expect(remappedPlayForAi).toEqual({
      type: 'PLAY_CARD',
      playerId: 'ai',
      instanceId: 'c10',
      target: { kind: 'HERO', playerId: 'player' },
    });
    expect(remappedAbilityForAi).toEqual({
      type: 'ACTIVATE_ABILITY',
      playerId: 'ai',
      sourceKind: 'FIELD',
      instanceId: 'f1',
      abilityId: 'ping',
      target: { kind: 'HERO', playerId: 'ai' },
    });
    expect(remappedResourceForAi).toEqual({
      type: 'USE_GRAVEYARD_RESOURCE',
      playerId: 'ai',
      color: 'RED',
      target: { kind: 'HERO', playerId: 'player' },
    });
    expect(remappedTick).toEqual({ type: 'TICK_CLOCK', deltaMs: 1000 });
  });

  it('mirrors all v3 GameEvent variants (Field, Resources, Phasing, Status, Clock) for seat "ai"', () => {
    // Arrange
    const v3Events: GameEvent[] = [
      {
        id: 'e10',
        type: 'FIELD_PLAYED',
        playerId: 'player',
        instanceId: 'f1',
        cardId: 'golden_citadel_field',
        biome: 'CITADEL',
      },
      {
        id: 'e11',
        type: 'ABILITY_ACTIVATED',
        playerId: 'ai',
        sourceKind: 'FIELD',
        instanceId: 'f2',
        cardId: 'chronos_observatory_field',
        abilityId: 'time_shift',
        target: { kind: 'HERO', playerId: 'player' },
      },
      {
        id: 'e12',
        type: 'FINAL_TRIGGER_FIRED',
        playerId: 'player',
        sourceInstanceId: 'm1',
        cardId: 'dread_acolyte',
      },
      {
        id: 'e13',
        type: 'STATUS_EVOLVED',
        playerId: 'ai',
        target: { kind: 'HERO', playerId: 'player' },
        fromStatus: 'bleeding',
        toStatus: 'laceration',
        stacks: 3,
        totalStacks: 1,
      },
      {
        id: 'e14',
        type: 'POISON_LETHAL',
        ownerId: 'player',
        instanceId: 'm2',
        cardId: 'dawn_squire',
      },
      {
        id: 'e15',
        type: 'RESOURCE_GAINED',
        playerId: 'ai',
        color: 'GRAY',
        amount: 1,
        newTotal: 2,
      },
      {
        id: 'e16',
        type: 'RESOURCE_USED',
        playerId: 'player',
        color: 'RED',
        costPaid: 2,
        remaining: 0,
        usesThisTurn: 1,
        target: { kind: 'HERO', playerId: 'ai' },
      },
      {
        id: 'e17',
        type: 'CREATURE_PHASED_OUT',
        ownerId: 'ai',
        instanceId: 'm3',
        cardId: 'chronos_rex',
        turns: 2,
      },
      {
        id: 'e18',
        type: 'CREATURE_PHASED_IN',
        ownerId: 'ai',
        instanceId: 'm3',
        cardId: 'chronos_rex',
        slotIndex: 3,
        attack: 6,
        health: 6,
      },
      {
        id: 'e19',
        type: 'CLOCK_UPDATED',
        remainingMs: { player: 800_000, ai: 890_000 },
        turnRemainingMs: 42_000,
        activeClockPlayer: 'player',
      },
    ];

    // Act
    const forAi = projectEventsForSeat(v3Events, 'ai');
    const projectedClock = projectClockForSeat(
      { remainingMs: { player: 800_000, ai: 890_000 }, turnRemainingMs: 42_000, activeClockPlayer: 'player' },
      'ai',
    );

    // Assert
    expect(forAi[0]).toMatchObject({ type: 'FIELD_PLAYED', playerId: 'ai', biome: 'CITADEL' });
    expect(forAi[1]).toMatchObject({
      type: 'ABILITY_ACTIVATED',
      playerId: 'player',
      sourceKind: 'FIELD',
      target: { kind: 'HERO', playerId: 'ai' },
    });
    expect(forAi[2]).toMatchObject({ type: 'FINAL_TRIGGER_FIRED', playerId: 'ai' });
    expect(forAi[3]).toMatchObject({
      type: 'STATUS_EVOLVED',
      playerId: 'player',
      target: { kind: 'HERO', playerId: 'ai' },
      toStatus: 'laceration',
    });
    expect(forAi[4]).toMatchObject({ type: 'POISON_LETHAL', ownerId: 'ai' });
    expect(forAi[5]).toMatchObject({ type: 'RESOURCE_GAINED', playerId: 'player', color: 'GRAY' });
    expect(forAi[6]).toMatchObject({
      type: 'RESOURCE_USED',
      playerId: 'ai',
      color: 'RED',
      target: { kind: 'HERO', playerId: 'player' },
    });
    expect(forAi[7]).toMatchObject({ type: 'CREATURE_PHASED_OUT', ownerId: 'player', turns: 2 });
    expect(forAi[8]).toMatchObject({ type: 'CREATURE_PHASED_IN', ownerId: 'player', slotIndex: 3 });
    expect(forAi[9]).toMatchObject({ type: 'CLOCK_UPDATED', ...projectedClock });
  });

  it('preserves valid right-flank wire coordinates and resolves revised Plankway to all flank/center slots', () => {
    const rightFlank = MAX_CREATURE_SLOTS - 1;
    const clientAction: GameAction = {
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'spell_grn_07',
      boardSlotPair: { side: 'ai', startIndex: rightFlank },
    };

    expect(remapActionFromClient(clientAction, 'player')).toEqual({
      type: 'PLAY_CARD',
      playerId: 'player',
      instanceId: 'spell_grn_07',
      boardSlotPair: { side: 'ai', startIndex: rightFlank },
    });
    const remappedForAi = remapActionFromClient(clientAction, 'ai');
    expect(remappedForAi).toEqual({
      type: 'PLAY_CARD',
      playerId: 'ai',
      instanceId: 'spell_grn_07',
      boardSlotPair: { side: 'player', startIndex: rightFlank },
    });

    expect(() =>
      remapActionFromClient(
        { ...clientAction, boardSlotPair: { side: 'ai', startIndex: MAX_CREATURE_SLOTS } },
        'player',
      ),
    ).toThrow(/Invalid board-slot pair payload/);
    expect(() =>
      remapActionFromClient(
        { ...clientAction, boardSlotPair: { side: 'ai', startIndex: -1 } },
        'player',
      ),
    ).toThrow(/Invalid board-slot pair payload/);

    const { state } = createMatch({
      playerDeckId: 'green_deck',
      aiDeckId: 'green_deck',
      aiDifficulty: 'normal',
      seed: 901,
    });
    state.phase = 'PLAYING';
    state.activePlayer = 'ai';
    state.turnStep = 'MAIN_1';
    state.players.ai.manaPool = { ...createEmptyManaPool(), GREEN: 5 };
    state.players.ai.hand = [{ instanceId: 'spell_grn_07', cardId: 'glo-ctl-grn-07' }];
    state.players.player.board[rightFlank] = {
      instanceId: 'p_flank_6',
      cardId: 'iron_golem',
      ownerId: 'player',
      slotIndex: rightFlank,
      attack: 4,
      health: 5,
      maxHealth: 5,
      baseAttack: 4,
      baseHealth: 5,
      armor: 0,
      keywords: [],
      tempAttackBonus: 0,
      tempHealthBonus: 0,
      tempKeywords: [],
      statuses: createEmptyStatuses(),
      tapped: false,
      summoningSickness: false,
      activatedUsedThisTurn: false,
    };

    expect(() => dispatchAction(state, remappedForAi)).toThrow(/does not accept a board-slot selection/);
    const {boardSlotPair, ...autoTarget} = remappedForAi as Extract<GameAction,{type:'PLAY_CARD'}>;
    expect(boardSlotPair).toBeDefined();
    const next = dispatchAction(state, autoTarget).state;
    expect(getEffectiveCreatureStats(next, next.players.player.board[rightFlank]!).attack).toBe(2);
  });
});

describe('scheduled Gray dragon impact',()=>{
  it('hides exact random deadlines from both seats and projects the actual impact owner',()=>{
    const state=createMatch({playerDeckId:'gray_deck',aiDeckId:'red_deck',aiDifficulty:'hard',seed:555}).state;
    state.players.player.scheduledGrayDragonClaws=[{dueTurn:7,sourceId:'claw-p'}];
    state.players.ai.scheduledGrayDragonClaws=[{dueTurn:11,sourceId:'claw-ai'}];
    for(const seat of ['player','ai'] as const){
      const publicState=projectStateForSeat(state,seat);
      expect(publicState.players.player.scheduledGrayDragonClaws).toBeUndefined();
      expect(publicState.players.ai.scheduledGrayDragonClaws).toBeUndefined();
    }
    expect(state.players.player.scheduledGrayDragonClaws).toHaveLength(1);
    const event:GameEvent={id:'impact-1',type:'SCHEDULED_SPELL_IMPACT',cardId:'dec12-gray-051',playerId:'player'};
    expect(projectEventsForSeat([event],'ai',state)).toContainEqual({...event,playerId:'ai'});
  });
});
