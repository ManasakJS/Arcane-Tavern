// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { createAppServer } from '../index';
import { computeProjectedPlayOptions } from '../playOptions';
import { EXCALIBUR_WAVE } from '../../src/engine/midasQueen';
import { createMatch, dispatchAction } from '../../src/engine/reducer';
import { createCardPractice } from '../../src/engine/cardPractice';
import { placeMinionInSlot } from '../../src/engine/effects';
import { getCardDef } from '../../src/engine/cardRegistry';
import { createEmptyStatuses } from '../../src/engine/status';
import type { MinionInstance } from '../../src/engine/types';

function makeTestMinion(
  instanceId: string,
  cardId: string,
  ownerId: 'player' | 'ai',
  slotIndex: number,
  attack = 4,
  health = 5,
): MinionInstance {
  return {
    instanceId,
    cardId,
    ownerId,
    slotIndex,
    baseAttack: attack,
    baseHealth: health,
    attack,
    health,
    maxHealth: health,
    armor: 0,
    keywords: [],
    tempKeywords: [],
    tempAttackBonus: 0,
    tempHealthBonus: 0,
    statuses: createEmptyStatuses(),
    tapped: false,
    summoningSickness: false,
    activatedUsedThisTurn: false,
  };
}

describe('computeProjectedPlayOptions choice specs', () => {
  it('projects Valkarian as a mandatory private four-card discard choice', () => {
    const state=createCardPractice('gbr-v2-red-124',42)!;
    const hand=state.players.player.hand.filter(c=>c.cardId!=='gbr-v2-red-124');
    expect(hand.length).toBeGreaterThanOrEqual(4);
    state.players.player.hand=hand;
    const m=placeMinionInSlot(state,'player',getCardDef('gbr-v2-red-124'),'v',3,{isToken:false});
    m.summoningSickness=false;
    const activated=dispatchAction(state,{type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'MINION',instanceId:'v',abilityId:'gbr-v2-red-124-ability'}).state;
    const opts=computeProjectedPlayOptions(activated,'player').boardKeepChoice!;
    expect(opts).toMatchObject({min:4,max:4,titleTh:'เลือกทิ้งการ์ดบนมือ 4 ใบ'});
    expect(opts.descriptionEn).toContain('Discard four selected cards');
    expect(opts.cardCandidates.map(c=>c.instanceId)).toEqual(hand.map(c=>c.instanceId));
    expect(computeProjectedPlayOptions(activated,'ai').boardKeepChoice).toBeUndefined();
  });

  it('projects both Attendant ETB selections independently and only to the acting seat', () => {
    let state=createCardPractice('manor-v2-052',42)!;
    for(const p of Object.values(state.players)){p.board.fill(null);p.hand=[];p.manaPool.BLACK=40;p.maxManaPool.BLACK=40;}
    state.players.player.hand=[{cardId:'manor-v2-052',instanceId:'contract'}];
    state.players.player.hero.hp=10;
    placeMinionInSlot(state,'ai',getCardDef('dec12-black-002'),'enemy',0);
    state=dispatchAction(state,{type:'PLAY_CARD',playerId:'player',instanceId:'contract'}).state;
    for(let i=0;i<2;i++){
      const opts=computeProjectedPlayOptions(state,'player').boardKeepChoice!;
      expect(opts).toMatchObject({min:1,max:1,titleTh:'ETB คนรับใช้แวมไพร์: เลือกศัตรู 1 ตัว'});
      expect(opts.cardCandidates.map(c=>c.instanceId)).toEqual(['enemy']);
      expect(computeProjectedPlayOptions(state,'ai').boardKeepChoice).toBeUndefined();
      state=dispatchAction(state,{type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'player',instanceIds:['enemy']}).state;
    }
    expect(computeProjectedPlayOptions(state,'player').boardKeepChoice).toBeUndefined();
    expect(state.players.ai.board[0]?.statuses.bloodMark).toBe(2);
  });

  it('projects EXCALIBUR_CHOICE with EXCALIBUR_WAVE modeOption and enemy Legendary candidates only for acting seat', () => {
    const { state } = createMatch({
      playerDeckId: 'white_deck',
      aiDeckId: 'white_deck',
      aiDifficulty: 'hard',
      seed: 101,
    });
    state.phase = 'PLAYING';
    state.turnStep = 'MAIN_1';
    state.activePlayer = 'player';

    const enemyLegendary = makeTestMinion('ai-leg-1', 'archangel_aurelia', 'ai', 2, 5, 6);
    const enemyCommon = makeTestMinion('ai-com-1', 'dawn_squire', 'ai', 0, 1, 2);
    state.players.ai.board[2] = enemyLegendary;
    state.players.ai.board[0] = enemyCommon;

    state.pendingBoardKeepChoice = {
      casterId: 'player',
      playerId: 'player',
      sourceInstanceId: 'excalibur-cast-1',
      limit: 1,
      outcome: 'EXCALIBUR_CHOICE',
      casterMustMaximize: true,
    };

    const playerOpts = computeProjectedPlayOptions(state, 'player');
    expect(playerOpts.actingSeat).toBe('player');
    expect(playerOpts.boardKeepChoice).toBeDefined();
    expect(playerOpts.boardKeepChoice!.outcome).toBe('EXCALIBUR_CHOICE');
    expect(playerOpts.boardKeepChoice!.singleSelect).toBe(true);
    expect(playerOpts.boardKeepChoice!.modeOptions.map((m) => m.id)).toContain(EXCALIBUR_WAVE);
    expect(playerOpts.boardKeepChoice!.cardCandidates.map((c) => c.instanceId)).toEqual(['ai-leg-1']);

    const aiOpts = computeProjectedPlayOptions(state, 'ai');
    expect(aiOpts.boardKeepChoice).toBeUndefined();
  });

  it('projects HOUSEKEEPER_BOTTOM top 3 own deck cards only for acting seat (Fog-of-War)', () => {
    const { state } = createMatch({
      playerDeckId: 'white_deck',
      aiDeckId: 'red_deck',
      aiDifficulty: 'hard',
      seed: 202,
    });
    state.phase = 'PLAYING';
    state.turnStep = 'MAIN_1';
    state.activePlayer = 'player';
    state.pendingDrawHandChoice = {
      playerId: 'player',
      destination: 'HOUSEKEEPER_BOTTOM',
      sourceInstanceId: 'hk-1',
    };

    const expectedTop3 = state.players.player.deck.slice(0, 3).map((c) => c.instanceId);
    const playerOpts = computeProjectedPlayOptions(state, 'player');
    expect(playerOpts.drawHandChoice).toBeDefined();
    expect(playerOpts.drawHandChoice!.destination).toBe('HOUSEKEEPER_BOTTOM');
    expect(playerOpts.drawHandChoice!.min).toBe(1);
    expect(playerOpts.drawHandChoice!.max).toBe(1);
    expect(playerOpts.drawHandChoice!.multiSelect).toBe(false);
    expect(playerOpts.drawHandChoice!.cardCandidates.map((c) => c.instanceId)).toEqual(expectedTop3);

    const aiOpts = computeProjectedPlayOptions(state, 'ai');
    expect(aiOpts.drawHandChoice).toBeUndefined();
  });

  it('projects WHITE_BOUNDARY_SLOT with 7 white-slot-0..6 options', () => {
    const { state } = createMatch({
      playerDeckId: 'white_deck',
      aiDeckId: 'red_deck',
      aiDifficulty: 'normal',
      seed: 303,
    });
    state.phase = 'PLAYING';
    state.turnStep = 'MAIN_1';
    state.activePlayer = 'player';
    state.players.player.board[3] = makeTestMinion('ply-c', 'dawn_squire', 'player', 3, 1, 2);
    state.pendingBoardKeepChoice = {
      casterId: 'player',
      playerId: 'player',
      sourceInstanceId: 'white-bound-1',
      limit: 1,
      outcome: 'WHITE_BOUNDARY_SLOT',
      casterMustMaximize: true,
    };

    const opts = computeProjectedPlayOptions(state, 'player');
    expect(opts.boardKeepChoice).toBeDefined();
    expect(opts.boardKeepChoice!.slotOptions).toHaveLength(7);
    expect(opts.boardKeepChoice!.slotOptions.map((s) => s.id)).toEqual([
      'white-slot-0',
      'white-slot-1',
      'white-slot-2',
      'white-slot-3',
      'white-slot-4',
      'white-slot-5',
      'white-slot-6',
    ]);
    expect(opts.boardKeepChoice!.slotOptions[3].occupantCardId).toBe('dawn_squire');
  });

  it('projects END_TURN_DISCARD with exact excess count and multiSelect=true', () => {
    const { state } = createMatch({
      playerDeckId: 'white_deck',
      aiDeckId: 'red_deck',
      aiDifficulty: 'normal',
      seed: 404,
    });
    state.phase = 'PLAYING';
    state.turnStep = 'MAIN_2';
    state.activePlayer = 'player';
    while (state.players.player.hand.length < 12 && state.players.player.deck.length > 0) {
      state.players.player.hand.push(state.players.player.deck.shift()!);
    }
    state.pendingDrawHandChoice = {
      playerId: 'player',
      destination: 'END_TURN_DISCARD',
      sourceInstanceId: 'end-turn',
    };

    const opts = computeProjectedPlayOptions(state, 'player');
    expect(opts.drawHandChoice).toBeDefined();
    expect(opts.drawHandChoice!.destination).toBe('END_TURN_DISCARD');
    expect(opts.drawHandChoice!.min).toBe(2);
    expect(opts.drawHandChoice!.max).toBe(2);
    expect(opts.drawHandChoice!.multiSelect).toBe(true);
    expect(opts.drawHandChoice!.cardCandidates.length).toBeGreaterThanOrEqual(12);
  });

  it('serves GET /api/auth/client-config from env without hardcoding secrets', async () => {
    const prevVite = process.env.VITE_FIREBASE_API_KEY;
    const prevArcane = process.env.ARCANE_FIREBASE_API_KEY;
    const prevDomain = process.env.VITE_FIREBASE_AUTH_DOMAIN;
    const prevProject = process.env.VITE_FIREBASE_PROJECT_ID;
    const app = createAppServer({ authVerifier: { verifyIdToken: async () => null } });
    try {
      await new Promise<void>((resolve) => {
        app.server.listen(0, '127.0.0.1', () => resolve());
      });
      const addr = app.server.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;

      delete process.env.VITE_FIREBASE_API_KEY;
      delete process.env.ARCANE_FIREBASE_API_KEY;
      delete process.env.VITE_FIREBASE_AUTH_DOMAIN;
      delete process.env.VITE_FIREBASE_PROJECT_ID;
      const r1 = await fetch(`http://127.0.0.1:${port}/api/auth/client-config`);
      expect(r1.status).toBe(200);
      const j1 = (await r1.json()) as { ok: boolean; firebaseConfigured: boolean; apiKey?: string };
      expect(j1.ok).toBe(true);
      expect(j1.firebaseConfigured).toBe(false);
      expect(j1.apiKey).toBeUndefined();

      process.env.VITE_FIREBASE_API_KEY = 'mock-public-web-api-key';
      process.env.VITE_FIREBASE_AUTH_DOMAIN = 'mock-app.firebaseapp.com';
      process.env.VITE_FIREBASE_PROJECT_ID = 'mock-proj';
      const r2 = await fetch(`http://127.0.0.1:${port}/api/auth/client-config`);
      expect(r2.status).toBe(200);
      const j2 = (await r2.json()) as {
        ok: boolean;
        firebaseConfigured: boolean;
        apiKey?: string;
        authDomain?: string;
        projectId?: string;
      };
      expect(j2.ok).toBe(true);
      expect(j2.firebaseConfigured).toBe(true);
      expect(j2.apiKey).toBe('mock-public-web-api-key');
      expect(j2.authDomain).toBe('mock-app.firebaseapp.com');
      expect(j2.projectId).toBe('mock-proj');
    } finally {
      if (prevVite === undefined) delete process.env.VITE_FIREBASE_API_KEY;
      else process.env.VITE_FIREBASE_API_KEY = prevVite;
      if (prevArcane === undefined) delete process.env.ARCANE_FIREBASE_API_KEY;
      else process.env.ARCANE_FIREBASE_API_KEY = prevArcane;
      if (prevDomain === undefined) delete process.env.VITE_FIREBASE_AUTH_DOMAIN;
      else process.env.VITE_FIREBASE_AUTH_DOMAIN = prevDomain;
      if (prevProject === undefined) delete process.env.VITE_FIREBASE_PROJECT_ID;
      else process.env.VITE_FIREBASE_PROJECT_ID = prevProject;
      await app.close();
    }
  });

  it('projects reduced effectiveCost on playableHand items for dynamically discounted cards', () => {
    const { state } = createMatch({
      playerDeckId: 'white_deck',
      aiDeckId: 'red_deck',
      aiDifficulty: 'normal',
      seed: 505,
    });
    state.phase = 'PLAYING';
    state.turnStep = 'MAIN_1';
    state.activePlayer = 'player';
    state.players.player.deck = [];
    state.players.player.hand = [
      { instanceId: 'val-1', cardId: 'dec12-black-086' },
      { instanceId: 'hk-h1', cardId: 'dec12-black-046' },
    ];
    state.players.player.graveyard = [
      { instanceId: 'hk-g1', cardId: 'dec12-black-046' },
      { instanceId: 'hk-g2', cardId: 'dec12-black-046' },
    ];

    expect(computeProjectedPlayOptions(state,'player').playableHand.find(item=>item.instanceId==='val-1')?.effectiveCost).toBe(40);
    state.players.player.manorValerianCostDelta=-14;
    const opts = computeProjectedPlayOptions(state, 'player');
    const valOpt = opts.playableHand.find((item) => item.instanceId === 'val-1');
    expect(valOpt).toBeDefined();
    expect(valOpt!.effectiveCost).toBe(26);
  });
});
