import { describe, expect, it } from 'vitest';
import { dispatchAction, getCardDef, type GameState, type PlayerId } from '..';
import { createCardPractice } from '../cardPractice';
import { placeMinionInSlot } from '../effects';
import { getEffectiveCreatureStats } from '../positioning';
import { resolveCombatWear } from '../status';
import { canPlayCard } from '../validation';

function practice(id: string) {
  const state = createCardPractice(id,23)!;
  for (const side of ['player','ai'] as const) state.players[side].board.fill(null);
  return state;
}

function add(state: GameState, owner: PlayerId, slot: number, attack: number, health: number, armor = 0) {
  const m = placeMinionInSlot(state,owner,getCardDef('iron_golem'),owner+slot,slot);
  Object.assign(m,{attack,health,maxHealth:health,armor});
  return m;
}

function play(state: GameState, slotIndex?: number) {
  return dispatchAction(state,{type:'PLAY_CARD',playerId:'player',
    instanceId:state.players.player.hand[0]!.instanceId,slotIndex});
}

describe('Midas wave: revisions of existing Yellow cards', () => {
  it('adds -1/-1 Wear only to the Elite Warrior and still summons two retainers with their own printed Wear', () => {
    const {state} = play(practice('glo-yel-010'),3);
    const warrior = state.players.player.board[3]!;
    const retainers = state.players.player.board.filter(m => m?.cardId==='glo-yel-003');
    expect(retainers).toHaveLength(2);
    expect(retainers.map(m => m!.combatWear)).toEqual(Array(2).fill({attackDelta:-1,healthDelta:0}));
    expect(warrior.combatWear).toEqual({attackDelta:-1,healthDelta:-1});
    resolveCombatWear(state,warrior,'ATTACK',[]);
    resolveCombatWear(state,warrior,'BLOCK',[]);
    expect([warrior.attack,warrior.health,warrior.maxHealth]).toEqual([4,4,4]);
  });

  it('makes each complete enemy flank pair deal simultaneous ATK damage, respecting armor and excluding heroes', () => {
    const initial = practice('glo-ctl-yel-12');
    add(initial,'player',0,10,25);
    add(initial,'ai',0,3,2);
    add(initial,'ai',1,4,3); // Slot 1 dies, but its already-snapshotted hit still kills slot 0.
    add(initial,'ai',2,10,25);
    add(initial,'ai',5,2,13,1);
    add(initial,'ai',6,7,11);
    const {state,events} = play(initial);
    expect(state.players.ai.board.slice(0,2)).toEqual([null,null]);
    expect(state.players.ai.board[2]?.health).toBe(25);
    expect(state.players.ai.board[5]?.health).toBe(7);
    expect(state.players.ai.board[6]?.health).toBe(9);
    expect(state.players.player.board[0]?.health).toBe(25);
    expect(state.players.ai.hero.hp).toBe(initial.players.ai.hero.hp);
    expect(state.players.player.hero.hp).toBe(initial.players.player.hero.hp);
    expect(events.filter(e => e.type==='DAMAGE_DEALT').map(e=>[e.sourceInstanceId,e.target,e.amount]))
      .toEqual([
        ['ai0',{kind:'MINION',instanceId:'ai1'},3],
        ['ai1',{kind:'MINION',instanceId:'ai0'},4],
        ['ai6',{kind:'MINION',instanceId:'ai5'},6],
        ['ai5',{kind:'MINION',instanceId:'ai6'},2],
      ]);
  });

  it('skips incomplete pairs; practice mode shows both valid pairs', () => {
    const initial = practice('glo-ctl-yel-12');
    add(initial,'ai',0,5,10); add(initial,'ai',2,5,10);
    add(initial,'ai',4,5,10); add(initial,'ai',6,5,10);
    expect(play(initial).events.some(e => e.type==='DAMAGE_DEALT')).toBe(false);
    expect(createCardPractice('glo-ctl-yel-12',1)!.players.ai.board.flatMap((m,i)=>m?[i]:[])).toEqual([0,1,5,6]);
  });

  it('keeps Ballista Crew Reach, with -2 ATK and no HP loss on wear', () => {
    const {state} = play(practice('glo-pdf-yel-crew'),2);
    const m = state.players.player.board[2]!;
    expect(getEffectiveCreatureStats(state,m).keywords).toContain('REACH');
    const events: Parameters<typeof resolveCombatWear>[3] = [];
    resolveCombatWear(state,m,'BLOCK',events);
    expect([m.attack,m.health,m.maxHealth]).toEqual([2,6,6]);
    expect(events).toContainEqual(expect.objectContaining({type:'COMBAT_WEAR_APPLIED',attackDelta:-2,healthDelta:0}));
  });

  it('costs 10 Yellow, has printed 6/6 without an aura, and summons both named guards', () => {
    const initial = practice('glo-yel-022');
    const p = initial.players.player;
    const id = p.hand[0]!.instanceId;
    p.manaPool.YELLOW = 9;
    p.maxManaPool.YELLOW = 9;
    expect(canPlayCard(initial,'player',id).valid).toBe(false);
    p.manaPool.YELLOW = 10;
    p.maxManaPool.YELLOW = 10;
    const ally = add(initial,'player',0,3,5);
    const {state} = play(initial,2);
    const m = state.players.player.board[2]!;
    expect(state.players.player.manaPool.YELLOW).toBe(0);
    expect([m.attack,m.health]).toEqual([6,6]);
    expect(getCardDef(m.cardId).globalFriendlyAura).toBeUndefined();
    expect(getEffectiveCreatureStats(state,state.players.player.board[0]!).attack).toBe(ally.attack);
    const ids = state.players.player.board.flatMap(a=>a?[a.cardId]:[]);
    expect(ids).toContain('glo-yel-019');
    expect(ids).toContain('aegis_bastion_guard');
    expect(ids).not.toContain('glo-yel-005');
  });
});
