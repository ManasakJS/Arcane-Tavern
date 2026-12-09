import {describe,expect,it} from 'vitest';
import {cloneGameState,createMatch,createEmptyStatuses,getCardDef,resolveCombatDamage,resolveEffects,startTurn,type GameEvent,type MinionInstance} from '../index';

describe('GLOJO Gray clock and capped combat',()=>{
  function setup(){
    const {state}=createMatch({playerDeckId:'yellow_deck',aiDeckId:'black_deck',aiDifficulty:'normal'});
    state.phase='PLAYING';
    const attacker:MinionInstance={instanceId:'gray-test',cardId:'iron_golem',ownerId:'player',slotIndex:0,
      attack:8,baseAttack:8,health:8,maxHealth:8,baseHealth:8,armor:0,keywords:[],tempAttackBonus:0,
      tempHealthBonus:0,tempKeywords:[],statuses:createEmptyStatuses(),tapped:false,
      summoningSickness:false,activatedUsedThisTurn:false};
    state.players.player.board[0]=attacker;
    const card=getCardDef('dawn_squire');
    const events:GameEvent[]=[];
    return {state,attacker,card,events};
  }
  it('limits actual combat damage only and ends on the caster next start',()=>{
    const {state,attacker,card,events}=setup();
    resolveEffects(state,'player',card,'clock-cap',undefined,events,0,[{type:'CAP_COMBAT_ATTACK_UNTIL_CASTER_START',attackCap:2}]);
    const hp=state.players.ai.hero.hp;
    state.combat={attackingPlayer:'player',defendingPlayer:'ai',attackers:[attacker.instanceId],blockers:{},blockedSnapshot:{},priorityPlayer:'player',tricksPassedBy:[]};
    resolveCombatDamage(state,events);
    expect(state.players.ai.hero.hp).toBe(hp-2);
    expect(attacker.attack).toBe(8);
    startTurn(state,'ai',events);
    expect(state.players.player.combatAttackCap).toBe(2);
    startTurn(state,'player',events);
    expect(state.players.player.combatAttackCap).toBeUndefined();
  });
  it('grants time only once per source definition and only if the clock was behind',()=>{
    const {state,card,events}=setup();
    state.clock.remainingMs.player=8000;state.clock.remainingMs.ai=6000;
    const play=(s=state)=>resolveEffects(s,'player',card,'recover',undefined,events,0,[{type:'GAIN_CLOCK_IF_BEHIND_ONCE',seconds:5}]);
    play();
    expect(state.clock.remainingMs.player).toBe(8000);
    state.clock.remainingMs.ai=9000;
    play();
    expect(state.clock.remainingMs.player).toBe(13000);
    const cloned=cloneGameState(state);
    cloned.clock.remainingMs.ai=15000;
    play(cloned);
    expect(cloned.clock.remainingMs.player).toBe(13000);
  });
});
