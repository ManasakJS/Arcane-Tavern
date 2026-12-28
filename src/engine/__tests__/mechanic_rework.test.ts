import { describe, expect, it } from 'vitest';
import { applyStatus, createMatch } from '@/engine';
import type { GameEvent } from '../events';
const make=()=>createMatch({playerDeckId:'red_deck',aiDeckId:'gray_deck',aiDifficulty:'normal',seed:1}).state;
describe('mechanic rework', () => {
  it('combusts four untouched burn stacks for exactly 14 damage', () => {
    const state=make(), events:GameEvent[]=[];
    const hero = state.players.ai.hero, oldHp=hero.hp;
    applyStatus(state,'player',{kind:'HERO',playerId:'ai'},'burn',4,events);
    expect(oldHp - hero.hp).toBe(14);
    expect(hero.statuses.burn).toBe(0);
  });
  it('lacerates at four stacks, not three', () => {
    const state=make(), events:GameEvent[]=[];
    const hero = state.players.ai.hero, oldHp=hero.hp;
    applyStatus(state,'player',{kind:'HERO',playerId:'ai'},'bleeding',3,events);
    expect(hero.statuses.bleeding).toBe(3);
    expect(hero.hp).toBe(oldHp);
    applyStatus(state,'player',{kind:'HERO',playerId:'ai'},'bleeding',1,events);
    expect(hero.hp).toBe(oldHp-6);
    expect(hero.statuses.bleeding).toBe(0);
  });
});

import {
  addCardToGraveyard, applyDamage, buffCreature, cloneGameState, dispatchAction, getAllDecks,
  getCardDef, getEffectiveCreatureStats, getGraveResourceAmount,
  placeMinionInSlot, resolveBurnTick, resolveCombatWear, resolveEffects, resolveStatusEndOfTurn, setCreatureTapped,
} from '@/engine';
import {maxCopiesPerCard} from '../deckRules';
import {projectStateForSeat} from '../../../server/projection';
import {validateDeckSubmission} from '../../../server/deckValidator';
const rival = {kind:'HERO',playerId:'ai'} as const;
const unitRef = {kind:'MINION',instanceId:'test-unit'} as const;
const addUnit = (s:ReturnType<typeof make>) => {
  const card={...getCardDef('iron_golem'),attack:5,health:30,baseArmor:0};
  return placeMinionInSlot(s,'ai',card,unitRef.instanceId,3);
};

describe('status interactions, temporary modifiers, and mirrored multiplayer state', () => {
  it('uses per-stack snapshots and consumes them immediately on Tap or hero end turn', () => {
    const s=make(), m=addUnit(s), events:GameEvent[]=[];
    const before = m.health;
    applyStatus(s,'player',unitRef,'bleeding',1,events,8);
    applyStatus(s,'player',unitRef,'bleeding',1,events,15);
    applyStatus(s,'player',unitRef,'bleeding',1,events,1);
    expect(m.statuses.bleedingDamage).toEqual([2,5,1]);
    setCreatureTapped(s,'ai',m,true,events);
    expect(m.health).toBe(before-8);
    expect(m.statuses.bleeding).toBe(0);
    setCreatureTapped(s,'ai',m,false,events);
    setCreatureTapped(s,'ai',m,true,events);
    expect(m.health).toBe(before-8);
    applyStatus(s,'player',rival,'bleeding',2,events,9);
    resolveStatusEndOfTurn(s,'player',events);
    expect(s.players.ai.hero.hp).toBe(40);
    resolveStatusEndOfTurn(s,'ai',events);
    expect(s.players.ai.hero.hp).toBe(34);
    expect(s.players.ai.hero.statuses.bleeding).toBe(0);
  });

  it('adds exactly +2 to four independently snapshotted hits and consumes them', () => {
    const s=make(), m=addUnit(s), events:GameEvent[]=[];
    m.armor=50;
    for (const hit of [10, 8, 15]) applyStatus(s,'player',unitRef,'bleeding',1,events,hit);
    expect(m.statuses.bleedingDamage).toEqual([3,2,5]);
    expect(m.health).toBe(30);
    applyStatus(s,'player',unitRef,'bleeding',1,events,2);
    expect(m).toMatchObject({health:17,armor:50,statuses:{bleeding:0,bleedingDamage:[]}});
    expect(events.filter(e=>e.type==='STATUS_EVOLVED')).toEqual([
      expect.objectContaining({fromStatus:'bleeding',toStatus:'laceration',stacks:4,damage:13}),
    ]);
  });

  it('uses independent Wet durations; consumes matching stacks once even if Freeze was extended', () => {
    const s=make(), m=addUnit(s), events:GameEvent[]=[];
    const before=m.health;
    applyStatus(s,'player',unitRef,'wet',1,events);
    resolveStatusEndOfTurn(s,'ai',events);
    applyStatus(s,'player',unitRef,'wet',1,events);
    resolveStatusEndOfTurn(s,'player',events);
    expect(m.statuses.wetTurns).toEqual([1,2]);
    resolveStatusEndOfTurn(s,'ai',events);
    expect(m.statuses.wetTurns).toEqual([1]);
    s.rngState=6274; // Deterministic successes at resistance 0 and 1.
    applyStatus(s,'player',unitRef,'freeze',2,events);
    applyStatus(s,'player',unitRef,'wet',1,events);
    resolveStatusEndOfTurn(s,'ai',events);
    expect(m.statuses.freeze).toBe(1);
    expect(m.statuses.wet).toBe(0);
    expect(m.health).toBe(before-4);
    applyStatus(s,'player',unitRef,'wet',1,events);
    resolveStatusEndOfTurn(s,'ai',events);
    expect(m.statuses.wetTurns).toEqual([1]);
    expect(m.health).toBe(before-4);
    applyStatus(s,'player',unitRef,'freeze',1,events);
    resolveStatusEndOfTurn(s,'ai',events);
    expect(m.health).toBe(before-6);
    expect(events.filter(e=>e.type==='STATUS_TRIGGERED' && e.status==='wet')).toHaveLength(2);
  });

  it('deals one damage per 10 seconds on the other side and 15 on the target side, with separate partial clocks', () => {
    const s=make(), events:GameEvent[]=[];
    applyStatus(s,'player',rival,'burn',1,events);
    resolveBurnTick(s,'player',9000,events);
    resolveBurnTick(s,'ai',14000,events);
    expect(s.players.ai.hero.hp).toBe(40);
    const projected=projectStateForSeat(s,'ai');
    expect(projected.players.player.hero.statuses.burnStacks?.[0].sourcePlayerId).toBe('ai');
    expect(s.players.ai.hero.statuses.burnStacks?.[0].sourcePlayerId).toBe('player');
    const c=cloneGameState(s);
    resolveBurnTick(c,'player',1000,events);
    expect(c.players.ai.hero.hp).toBe(39);
    expect(s.players.ai.hero.statuses.burnStacks?.[0].ticksLeft).toBe(3);
    resolveBurnTick(c,'ai',1000,events);
    expect(c.players.ai.hero.hp).toBe(38);
    resolveBurnTick(c,'player',20000,events);
    expect(c.players.ai.hero.hp).toBe(37);
    expect(c.players.ai.hero.statuses.burn).toBe(0);
  });

  it('counts remaining Combustion damage and unlocks only after the affected side ends five turns', () => {
    let s=make();
    const events:GameEvent[]=[];
    s.phase='PLAYING';
    s.activePlayer='player';
    s.turnStep='MAIN_1';
    addUnit(s);
    applyStatus(s,'player',rival,'burn',1,events);
    resolveBurnTick(s,'player',10000,events);
    applyStatus(s,'player',rival,'burn',3,events);
    expect(s.players.ai.hero.hp).toBe(26); // one tick, then 13 Combustion
    applyStatus(s,'player',unitRef,'burn',1,events);
    expect(s.players.ai.board[3]?.statuses.burn).toBe(1); // immunity is per target
    applyStatus(s,'player',unitRef,'burn',3,events);
    const verifyLocked = () => {
      applyStatus(s,'player',rival,'burn',1,events);
      applyStatus(s,'player',unitRef,'burn',1,events);
      expect(s.players.ai.hero.statuses.burn).toBe(0);
      expect(s.players.ai.board[3]?.statuses.burn).toBe(0);
    };
    for (let ownerTurns=0; ownerTurns<5; ownerTurns++) {
      verifyLocked();
      if (ownerTurns > 0) s=dispatchAction(s,{type:'PICK_TURN_MANA',playerId:'player',color:'RED'}).state;
      s=dispatchAction(s,{type:'END_TURN',playerId:'player'}).state;
      verifyLocked();
      s=dispatchAction(s,{type:'PICK_TURN_MANA',playerId:'ai',color:'GRAY'}).state;
      s=dispatchAction(s,{type:'END_TURN',playerId:'ai'}).state;
    }
    applyStatus(s,'player',rival,'burn',1,events);
    applyStatus(s,'player',unitRef,'burn',1,events);
    expect(s.players.ai.hero.statuses.burn).toBe(1);
    expect(s.players.ai.board[3]?.statuses.burn).toBe(1);
  });

  it('uses the target’s 15-second interval even for self-inflicted Burn', () => {
    const s=make(), events:GameEvent[]=[];
    applyStatus(s,'ai',rival,'burn',1,events);
    resolveBurnTick(s,'ai',14999,events);
    expect(s.players.ai.hero.hp).toBe(40);
    resolveBurnTick(s,'ai',1,events);
    expect(s.players.ai.hero.hp).toBe(39);
    resolveBurnTick(s,'player',10000,events);
    expect(s.players.ai.hero.hp).toBe(38);
  });

  it('applies Vulnerable once on creatures, and Weakened halves modified ATK and expires without mutating base values', () => {
    const s=make(), m=addUnit(s), events:GameEvent[]=[];
    applyStatus(s,'player',unitRef,'vulnerable',1,events);
    applyStatus(s,'player',rival,'vulnerable',1,events);
    applyStatus(s,'player',unitRef,'weakened',1,events);
    expect(applyDamage(s,'player',undefined,undefined,unitRef,2,events)).toBe(4);
    expect(applyDamage(s,'player',undefined,undefined,rival,2,events)).toBe(2);
    expect(getEffectiveCreatureStats(s,m).attack).toBe(2);
    buffCreature(s,m,2,0,true,undefined,events);
    expect(getEffectiveCreatureStats(s,m).attack).toBe(3);
    m.attack = 1;
    m.tempAttackBonus = 0;
    expect(getEffectiveCreatureStats(s,m).attack).toBe(1);
    m.attack = 5;
    resolveStatusEndOfTurn(s,'ai',events);
    expect(getEffectiveCreatureStats(s,m).attack).toBe(5);
    expect(m.baseAttack).toBe(5);
  });

  it('rolls Yellow token wear independently and respects explicitly defined wear', () => {
    const s=make(), events:GameEvent[]=[];
    const yellow={...getCardDef('dawn_squire'),combatWear:undefined};
    const token={...getCardDef('squire_token'),combatWear:undefined};
    const rolls=new Set<string>();
    for (let i=0;i<24;i++) {
      const m=placeMinionInSlot(s,'player',token,'token-'+i,3,{isToken:true,tokenSource:yellow},events);
      rolls.add(JSON.stringify(m.combatWear));
    }
    expect([...rolls].sort()).toEqual([
      JSON.stringify({attackDelta:-1,healthDelta:0}),JSON.stringify({attackDelta:0,healthDelta:-1}),
    ]);
    const explicit={attackDelta:-1,healthDelta:-1,onBlock:true};
    expect(placeMinionInSlot(s,'player',token,'explicit',0,{isToken:true,tokenSource:{...yellow,combatWear:explicit}}).combatWear).toEqual(explicit);
  });

  it('gives intrinsically Yellow creature tokens Wear even without a Yellow summoner', () => {
    const s=make(), events:GameEvent[]=[];
    const gray=getCardDef('iron_golem');
    for (const [index,id] of ['squire_token','glo-tok-yel-soldier','glo-echo-dawn_squire'].entries()) {
      const token=placeMinionInSlot(s,'player',getCardDef(id),id,index,{isToken:true,tokenSource:gray});
      const wear=token.combatWear!;
      expect(wear).toBeDefined();
      const before=[token.attack,token.maxHealth];
      resolveCombatWear(s,token,'BLOCK',events);
      expect(token.attack).toBe(Math.max(0,before[0]+wear.attackDelta));
      expect(token.maxHealth).toBe(Math.max(1,before[1]+wear.healthDelta));
    }
    expect(placeMinionInSlot(s,'player',getCardDef('wolf_pup_token'),'wolf',4,{isToken:true,tokenSource:gray}).combatWear).toBeUndefined();
    expect(placeMinionInSlot(s,'player',{...getCardDef('dawn_squire'),combatWear:undefined},'regular',5).combatWear).toBeUndefined();
  });

  it('evolves without replacing the board instance, preserving wounds and temporary status', () => {
    const s=make(), m=addUnit(s), events:GameEvent[]=[];
    m.health -= 2;
    applyStatus(s,'player',unitRef,'wet',1,events);
    const newForm=getCardDef('inferno_hellkite');
    resolveEffects(s,'ai',getCardDef('iron_golem'),m.instanceId,undefined,events,0,
      [{type:'EVOLVE_CREATURE',intoCardId:newForm.id}]);
    expect(m.cardId).toBe(newForm.id);
    expect(m.instanceId).toBe(unitRef.instanceId);
    expect(m.maxHealth-m.health).toBe(2);
    expect(m.keywords).toEqual(newForm.keywords);
    expect(m.statuses.wet).toBe(1);
  });
});

describe('40 HP and 40 cards, with resource scaling', () => {
  it('validates every preset, copy limits and the 40-card custom deck rule on the multiplayer path', () => {
    expect(make().players.player.hero).toMatchObject({hp:40,maxHp:40});
    for (const deck of getAllDecks()) {
      const online=validateDeckSubmission({deckId:deck.id});
      expect(online.cardIds).toHaveLength(40);
      const counts=new Map<string,number>();
      for (const id of online.cardIds) {
        counts.set(id, (counts.get(id)??0)+1);
        expect(counts.get(id)).toBeLessThanOrEqual(maxCopiesPerCard(getCardDef(id).rarity));
      }
      expect(validateDeckSubmission({deckId:'custom',cardIds:online.cardIds}).cardIds).toEqual(deck.cardIds);
      expect(()=>validateDeckSubmission({deckId:'custom',cardIds:online.cardIds.slice(0,30)})).toThrow(/40/);
    }
  });
  it('grants the highest tier reached and retains the no-resource path', () => {
    expect([0,7,8,11,12,15,16,19,20,23,24,29,30].map(getGraveResourceAmount))
      .toEqual([1,1,2,2,3,3,4,4,5,5,6,6,7]);
    const s=make(), events:GameEvent[]=[];
    addCardToGraveyard(s,'player',{cardId:'inferno_hellkite',instanceId:'resource-a'},events);
    expect(s.players.player.resources.RED).toBe(getGraveResourceAmount(getCardDef('inferno_hellkite').cost));
    addCardToGraveyard(s,'player',{cardId:'inferno_hellkite',instanceId:'resource-b'},events,false);
    expect(events.filter(e=>e.type==='RESOURCE_GAINED')).toHaveLength(1);
  });
});

describe('combat entry points', () => {
  it('does not give Bleeding to the hero from Trample overflow or proc a newly bleeding blocker on combat cleanup', () => {
    let s=make();
    s.phase='PLAYING'; s.activePlayer='player'; s.turnStep='MAIN_1';
    s.players.player.hand=[]; s.players.ai.hand=[];
    const attacker=placeMinionInSlot(s,'player',{...getCardDef('iron_golem'),attack:8,keywords:['TRAMPLE','INFLICT_BLEED']},'attacker',0);
    const defender=placeMinionInSlot(s,'ai',{...getCardDef('iron_golem'),attack:1,health:15,baseArmor:0},'defender',0);
    attacker.summoningSickness=false;
    s=dispatchAction(s,{type:'ENTER_COMBAT',playerId:'player'}).state;
    s=dispatchAction(s,{type:'CONFIRM_ATTACKERS',playerId:'player',attackerInstanceIds:['attacker']}).state;
    const res=dispatchAction(s,{type:'CONFIRM_BLOCKERS',playerId:'ai',assignments:{attacker:['defender']}});
    const survivor=res.state.players.ai.board[0]!;
    expect(survivor.statuses.bleedingDamage).toEqual([2]);
    expect(survivor.health).toBe(7);
    expect(res.events.some(e=>e.type==='STATUS_TRIGGERED' && e.status==='bleeding')).toBe(false);
    expect(res.state.players.ai.hero.statuses.bleeding).toBe(0);

    // Repeat with a smaller blocker to ensure the excess really hits the hero.
    let t=make();
    t.phase='PLAYING'; t.activePlayer='player'; t.turnStep='MAIN_1';
    t.players.player.hand=[]; t.players.ai.hand=[];
    placeMinionInSlot(t,'player',{...getCardDef('iron_golem'),attack:8,keywords:['TRAMPLE','INFLICT_BLEED']},'attacker',0).summoningSickness=false;
    placeMinionInSlot(t,'ai',{...getCardDef('iron_golem'),attack:1,health:2,baseArmor:0},'defender',0);
    t=dispatchAction(t,{type:'ENTER_COMBAT',playerId:'player'}).state;
    t=dispatchAction(t,{type:'CONFIRM_ATTACKERS',playerId:'player',attackerInstanceIds:['attacker']}).state;
    t=dispatchAction(t,{type:'CONFIRM_BLOCKERS',playerId:'ai',assignments:{attacker:['defender']}}).state;
    expect(t.players.ai.hero.hp).toBe(34);
    expect(t.players.ai.hero.statuses.bleeding).toBe(0);
    expect(defender.statuses.bleeding).toBe(0); // reducer never mutates input instance
  });
});
