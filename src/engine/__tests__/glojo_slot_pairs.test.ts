import { remapActionFromClient } from '../../../server/projection';
import { describe, expect, it, vi } from 'vitest';
import {
  computeNextAiAction,
  getBoardSlotPairOptions,
  createEmptyManaPool,
  createEmptyStatuses,
  createMatch,
  dispatchAction,
  getEffectiveCreatureStats,
  type CardDefinition,
  type GameState,
  type MinionInstance,
  type BoardSlotPair,
} from '@/engine';

type Fixture = Pick<CardDefinition, 'id' | 'targetRequirement' | 'boardSlotPair' | 'effects' | 'type'>;

const specs = vi.hoisted((): Fixture[] => [
  {id: 'red', type: 'SORCERY', targetRequirement: 'NONE', effects: [],
    boardSlotPair: {scope:'EITHER_ROW', effects:[{type:'DAMAGE',amount:2}]}},
  {id: 'white', type: 'SORCERY', targetRequirement: 'NONE',
    effects:[{type:'GAIN_ARMOR',target:'SELF_HERO',amount:1,onlyWithEmptyFriendlyBoard:true}],
    boardSlotPair:{scope:'ENEMY_ROW',effects:[{type:'REDUCE_ATTACK',amount:2,duration:'NEXT_OWNER_TURN'}]}},
  {id: 'yellow', type: 'SORCERY', targetRequirement: 'NONE',
    effects:[{type:'GAIN_ARMOR',target:'SELF_HERO',amount:2}],
    boardSlotPair:{scope:'BOTH_OUTSIDE',effects:[{type:'REDUCE_ATTACK',amount:2,duration:'UNTIL_CASTER_START'}]}},
]);

vi.mock('../cardRegistry', async (importOriginal) => {
  const registry = await importOriginal<typeof import('../cardRegistry')>();
  const getFixture = (id: string): CardDefinition | undefined => {
    const fixture = specs.find((c) => c.id === id);
    if (!fixture) return undefined;
    const color = 'GREEN';
    const cost = 1;
    return {
      ...fixture, name: id, nameEn: id, color, colors: [color], cost,
      manaCost: {colored: {[color]: 1}, generic: cost - 1},
      keywords: [], collectible: true, description: '', rarity: 'COMMON',
      art: {theme: 'nature', emblem: 'test', accentColor: '#000', bgGradient: '#000'},
    };
  };
  return {
    ...registry,
    getCardDef: (id: string) => getFixture(id) ?? registry.getCardDef(id),
    getCardDefView: (id: string) => getFixture(id) ?? registry.getCardDefView(id),
    findCardDefView: (id: string) => getFixture(id) ?? registry.findCardDefView(id),
    findCardDef: (id: string) => getFixture(id) ?? registry.findCardDef(id),
  };
});

function creature(id: string, ownerId: 'player' | 'ai', slotIndex: number,
  overrides: Partial<MinionInstance> = {}): MinionInstance {
  return {instanceId: id, cardId: 'iron_golem', ownerId, slotIndex,
    attack: 2, health: 3, maxHealth: 6, baseAttack: 2, baseHealth: 6, armor: 0, keywords: [],
    tempAttackBonus: 0, tempHealthBonus: 0, tempKeywords: [], statuses: createEmptyStatuses(),
    tapped: false, summoningSickness: false, activatedUsedThisTurn: false, ...overrides};
}

function scene(id: string): GameState {
  const {state} = createMatch({playerDeckId: 'green_deck', aiDeckId: 'green_deck',
    aiDifficulty: 'normal', seed: 42});
  state.phase = 'PLAYING';
  state.activePlayer = 'player';
  state.turnStep = 'MAIN_1';
  state.timeOfDay = 'DAY';
  state.players.player.hand = [{instanceId: 'spell', cardId: id}];
  state.players.player.manaPool = {...createEmptyManaPool(), GREEN: 10, RED: 10, WHITE: 10, BLACK: 10};
  state.players.ai.hand = [];
  return state;
}


function cast(s:GameState, boardSlotPair?:BoardSlotPair) {
  return dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'spell',boardSlotPair}).state;
}
function end(s:GameState) {
  return dispatchAction({...s,turnStep:'MAIN_2'},{type:'END_TURN',playerId:s.activePlayer}).state;
}
const atk=(s:GameState,side:'ai'|'player',slot:number) =>
  getEffectiveCreatureStats(s,s.players[side].board[slot]!).attack;

describe('Explicit adjacent board slots', () => {
  it('applies Red to occupants in exactly two chosen slots, on either row', () => {
    const s=scene('red');
    for (const side of ['ai','player'] as const) for (let slot=0;slot<3;slot++) {
      s.players[side].board[slot]=creature(side+slot,side,slot,{health:5,armor:slot===1 ? 1:0});
    }
    for (const side of ['ai','player'] as const) {
      const next=cast(s,{side,startIndex:0});
      expect(next.players[side].board.slice(0,3).map(m=>m?.health)).toEqual([3,4,5]);
      expect(next.players[side==='ai'?'player':'ai'].board.slice(0,3).map(m=>m?.health)).toEqual([5,5,5]);
    }
    expect(()=>cast(s)).toThrow(/legal pair/);
    expect(()=>cast(s,{side:'ai',startIndex:6})).toThrow(/legal pair/);
    expect(()=>cast(s,{side:'BOTH',startIndex:0})).toThrow(/legal pair/);
  });

  it('allows two empty enemy slots, grants White armor only without allies, and rejects own row', () => {
    const s=scene('white');
    expect(cast(s,{side:'ai',startIndex:4}).players.player.hero.armor).toBe(s.players.player.hero.armor+1);
    expect(()=>cast(s,{side:'player',startIndex:4})).toThrow(/legal pair/);
    s.players.player.board[0]=creature('ally','player',0);
    s.players.ai.board[4]=creature('hit','ai',4,{attack:4});
    s.players.ai.board[3]=creature('untouched','ai',3,{attack:4});
    const next=cast(s,{side:'ai',startIndex:4});
    expect(next.players.player.hero.armor).toBe(s.players.player.hero.armor);
    expect(atk(next,'ai',4)).toBe(2);
    expect(atk(next,'ai',3)).toBe(4);
    const enemyTurn=end(next);
    expect(atk(enemyTurn,'ai',4)).toBe(2);
    expect(atk(end(enemyTurn),'ai',4)).toBe(4);
  });

  it('offers only both flanks for Yellow and expires on the caster’s turn start', () => {
    const s=scene('yellow');
    expect(getBoardSlotPairOptions('player', specs[2].boardSlotPair!)).toEqual([
      {side:'BOTH',startIndex:0},{side:'BOTH',startIndex:5},
    ]);
    for (const side of ['ai','player'] as const) for (const slot of [0,4,5,6]) {
      s.players[side].board[slot]=creature(side+slot,side,slot,{attack:4});
    }
    const next=cast(s,{side:'BOTH',startIndex:5});
    expect(next.players.player.hero.armor).toBe(s.players.player.hero.armor+2);
    expect(atk(next,'ai',5)).toBe(2);
    expect(atk(next,'player',6)).toBe(2);
    expect(atk(next,'player',4)).toBe(4);
    expect(atk(next,'ai',0)).toBe(4);
    const enemyTurn=end(next);
    expect(atk(enemyTurn,'player',6)).toBe(2);
    expect(atk(end(enemyTurn),'player',6)).toBe(4);
  });

  it('mirrors PvP row ownership but not local slot numbers and rejects invalid payloads', () => {
    const action={type:'PLAY_CARD',playerId:'player',instanceId:'spell',boardSlotPair:{side:'ai',startIndex:2}} as const;
    expect(remapActionFromClient(action,'ai')).toMatchObject({playerId:'ai',boardSlotPair:{side:'player',startIndex:2}});
    expect(remapActionFromClient({...action,boardSlotPair:{side:'BOTH',startIndex:0}},'ai')).toMatchObject({boardSlotPair:{side:'BOTH',startIndex:0}});
    expect(()=>remapActionFromClient({...action,boardSlotPair:{side:'ai',startIndex:2.5}},'ai')).toThrow();
  });

  it('AI chooses the productive enemy pair rather than harming its own row', () => {
    const s=scene('red');
    s.activePlayer='ai';
    s.players.ai.hand=[{instanceId:'spell',cardId:'red'}];
    s.players.ai.manaPool.GREEN=10;
    s.players.player.hand=[];
    for (const side of ['ai','player'] as const) for (const slot of [2,3]) {
      s.players[side].board[slot]=creature(side+slot,side,slot,{health:2,tapped:true});
    }
    expect(computeNextAiAction(s)).toMatchObject({type:'PLAY_CARD',boardSlotPair:{side:'player',startIndex:2}});
  });
});
