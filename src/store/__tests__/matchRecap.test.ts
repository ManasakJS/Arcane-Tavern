import { describe, expect, it } from 'vitest';
import { createMatch, type GameEvent } from '@/engine';
import { buildLogEntries } from '@/store/useGameStore';
import { appendRecap, summarizeMatch } from '@/store/matchRecap';

describe('match recap', () => {
  it('ranks public turning points, attributes real damage and healing, and keeps earlier turns across batches', () => {
    const { state } = createMatch({ playerDeckId:'red_deck', aiDeckId:'white_deck', aiDifficulty:'hard', seed:31 });
    const before = { ...state, turnNumber: 7 };
    const after = { ...state, turnNumber: 8 };
    const hero = { kind:'HERO', playerId:'ai' } as const;
    const events: GameEvent[] = [
      { id:'a', type:'CARD_PLAYED', playerId:'player', instanceId:'spell', cardId:'lightning_bolt', manaSpent:1 },
      { id:'b', type:'DAMAGE_DEALT', sourcePlayerId:'player', sourceCardId:'lightning_bolt', target:hero, amount:7, remainingHp:13 },
      { id:'c', type:'DAMAGE_DEALT', sourcePlayerId:'player', sourceCardId:'hidden_card', target:hero, amount:2, remainingHp:11 },
      { id:'d', type:'TURN_STARTED', turnNumber:8, roundNumber:4, activePlayer:'ai', timeOfDay:'DAY' },
      { id:'e', type:'CARD_PLAYED', playerId:'ai', instanceId:'heal', cardId:'blessing_of_vitality', manaSpent:3 },
      { id:'f', type:'HEALING_DONE', sourcePlayerId:'ai', sourceCardId:'blessing_of_vitality', target:hero, amount:5, newHp:16 },
      { id:'g', type:'DAMAGE_DEALT', sourcePlayerId:'player', sourceCardId:'lightning_bolt', target:hero, amount:0, armorAbsorbed:4, remainingHp:16 },
      { id:'h', type:'CARD_DRAWN', playerId:'ai', instanceId:'secret', cardId:'seraph_lumina', handCount:4, deckRemaining:30 },
    ];
    const logs = buildLogEntries(events, before, after, true);
    const recap = appendRecap(appendRecap([], logs.slice(0,4)), logs);
    const summary = summarizeMatch(recap);
    expect(summary.highlights.map(h=>h.turn)).toEqual([7,8]);
    expect(summary.leaders.map(h=>[h.kind,h.cardId,h.amount])).toEqual([
      ['damage','lightning_bolt',7], ['heal','blessing_of_vitality',5],
    ]);
    expect(JSON.stringify(recap)).not.toContain('seraph_lumina');
    expect(JSON.stringify(recap)).not.toContain('hidden_card');
    expect(summary.highlights[0]?.heroDamage.ai).toBe(9);
  });

  it('groups removals without counting temporary phasing, and does not invent a highlight for an empty match', () => {
    const { state } = createMatch({ playerDeckId:'red_deck', aiDeckId:'white_deck', aiDifficulty:'hard', seed:32 });
    const events: GameEvent[] = [
      {id:'k',type:'CREATURE_LEFT_BOARD',ownerId:'ai',instanceId:'1',cardId:'sky_griffin',destination:'DECK_BOTTOM'},
      {id:'l',type:'CREATURE_BOUNCED',ownerId:'ai',instanceId:'2',cardId:'halo_valkyrie',burned:false},
      {id:'m',type:'CREATURE_PHASED_OUT',ownerId:'ai',instanceId:'3',cardId:'temporal_rift_mage',turns:1},
    ];
    const after={...state,turnNumber:5};
    const recap=summarizeMatch(appendRecap([],buildLogEntries(events,after,after)));
    expect(recap.highlights[0]?.removed.ai).toBe(2);
    expect(summarizeMatch([])).toEqual({highlights:[],leaders:[]});
  });
});
