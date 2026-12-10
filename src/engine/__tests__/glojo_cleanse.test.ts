import { describe, expect, it } from 'vitest';
import { createMatch, createEmptyStatuses, applyStatus, getCardDef, resolveEffects, resolveBurnTick, type GameEvent, type MinionInstance } from '../index';

const target = {kind:'MINION',instanceId:'to-cleanse'} as const;
function setup(){
  const {state}=createMatch({playerDeckId:'yellow_deck',aiDeckId:'black_deck',aiDifficulty:'normal'});
  const minion:MinionInstance = {
    instanceId:target.instanceId,cardId:'iron_golem',ownerId:'player',slotIndex:0,
    attack:2,health:2,maxHealth:4,baseAttack:2,baseHealth:4,armor:0,keywords:[],
    tempAttackBonus:0,tempHealthBonus:0,tempKeywords:[],statuses:createEmptyStatuses(),
    tapped:false,summoningSickness:false,activatedUsedThisTurn:false,
  };
  state.players.player.board[0]=minion;
  return {state,minion,card:getCardDef('dawn_squire'),events:[] as GameEvent[]};
}

describe('GLOJO limited cleanses',()=>{
  it('keeps the Burn timer with a remaining stack and clears it when the last stack is removed',()=>{
    const {state,minion,card,events}=setup();
    applyStatus(state,'ai',target,'burn',1,events);
    resolveBurnTick(state,'player',1000,events);
    applyStatus(state,'ai',target,'burn',1,events);
    resolveBurnTick(state,'player',456,events);
    const run=()=>resolveEffects(state,'player',card,'glojo-cleanse',target,events,0,[{type:'REMOVE_CREATURE_STATUS',status:'burn',amount:1}]);
    run();
    expect(minion.statuses).toMatchObject({burn:1,burnRemainingMs:29696,burnTickAccumMs:304});
    expect(minion.statuses.burnStacks?.[0].opposingElapsedMs).toBe(456);
    run();
    expect(minion.statuses).toMatchObject({burn:0,burnRemainingMs:0,burnTickAccumMs:0});
    expect(events.filter(e=>e.type==='STATUS_REMOVED')).toHaveLength(2);
  });
  it('heals only when a requested stack was actually removed',()=>{
    const {state,minion,card,events}=setup();
    const run=()=>resolveEffects(state,'player',card,'glojo-awaken',target,events,0,[{type:'REMOVE_CREATURE_STATUS',status:'sleep',amount:1,healIfRemoved:1}]);
    run();
    expect(minion.health).toBe(2);
    minion.statuses.sleep=1;
    run();run();
    expect(minion.health).toBe(3);
    expect(minion.statuses.sleep).toBe(0);
  });
});
