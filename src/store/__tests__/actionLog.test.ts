import { describe, expect, it } from 'vitest';
import { createMatch, createEmptyStatuses, type GameEvent, type MinionInstance } from '@/engine';
import { HIDDEN_CARD_ID } from '@/net/onlineClient';
import { buildLogEntries } from '../useGameStore';

const state = () => createMatch({ playerDeckId: 'red_deck', aiDeckId: "blue_deck", aiDifficulty: "normal", seed: 22 }).state;

describe('Action Log public card previews', () => {
  it('attaches known played cards, but not either seat’s draw or any hidden/missing ID', () => {
    const game = state();
    const played = { type: 'CARD_PLAYED', id: 'play', playerId: 'ai', cardId: 'lightning_bolt', instanceId: 'a', manaSpent: 1 } as const;
    const draw = { type: 'CARD_DRAWN', id: 'draw', playerId: 'ai', cardId: 'fire_elemental', instanceId: 'b', handCount: 3, deckRemaining: 24 } as const;
    const logs = buildLogEntries([
      played, draw, { ...draw, id: 'my-draw', playerId: 'player' },
      { ...draw, id: 'hidden-draw', cardId: HIDDEN_CARD_ID },
      { ...played, id: 'hidden-play', cardId: HIDDEN_CARD_ID },
      { ...played, id: 'bad-id', cardId: 'unknown-card' },
    ], game, game, true);
    expect(logs[0].textEn).toContain('Opponent played Lightning Bolt');
    expect(logs[1].textEn).toBe('Opponent drew a card');
    expect(logs[1].textEn).not.toContain('Fire Elemental');
    expect(logs[2].textEn).toBe('You drew Fire Elemental');
    expect(logs.every((entry) => !/[ก-๛]/.test(entry.textEn ?? ''))).toBe(true);
    expect(logs.map(x => x.previewCardId)).toEqual(['lightning_bolt', undefined, undefined, undefined, undefined, undefined]);
  });

  it('labels the real Solar Wall penalty and canceled combat in both languages',()=>{
    const game=state();
    const logs=buildLogEntries([{type:'MINION_BUFFED',id:'solar',playerId:'ai',targetInstanceId:'missing-minion',attackDelta:-4,healthDelta:-3,newAttack:5,newHealth:1,newMaxHealth:1,solarWall:{canceled:true}}],game,game,true);
    expect(logs[0].text).toContain('กำแพงแสงดวงตะวัน');
    expect(logs[0].text).toContain('ยกเลิก');
    expect(logs[0].textEn).toContain('Solar Wall');
    expect(logs[0].textEn).toContain('canceled and untapped');
  });

  it('retains the public attacker after it leaves the board and previews summoned tokens', () => {
    const before = state();
    const after = state();
    const attacker: MinionInstance = {
      instanceId: 'goblin', cardId: 'ember_goblin', ownerId: 'player',
      slotIndex: 0, attack: 1, health: 1, maxHealth: 1, baseAttack: 1, baseHealth: 1,
      armor: 0, keywords: ['HASTE'], tempAttackBonus: 0, tempHealthBonus: 0, tempKeywords: [],
      statuses: createEmptyStatuses(), tapped: false, summoningSickness: false, activatedUsedThisTurn: false,
    };
    before.players.player.board[0] = attacker;
    const events: GameEvent[] = [
      { type: 'COMBAT_STRIKE', id: 'attack', step: 'REGULAR', attackerInstanceId: 'goblin', target: { kind: 'HERO', playerId: 'ai' }, amount: 1 },
      { type: 'MINION_SUMMONED', id: 'token', playerId: 'player', cardId: 'ember_spark_token', instanceId: 'tok', boardIndex: 1, slotIndex: 1, attack: 2, health: 1, keywords: ['HASTE'], isToken: true },
    ];
    expect(buildLogEntries(events, before, after).map(x => x.previewCardId)).toEqual(['ember_goblin', 'ember_spark_token']);
  });
});
