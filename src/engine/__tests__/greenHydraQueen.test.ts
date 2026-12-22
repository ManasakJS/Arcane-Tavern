import { describe,expect,it } from 'vitest';
import { createCardPractice } from '../cardPractice';
import { canUseGraveyardResource, dispatchAction, getCardDef } from '..';
import { canAttackCreature, getValidAbilityTargets } from '../validation';
import { cleanupEndOfTurn, placeMinionInSlot, resolveDeaths, startTurn } from '../effects';
import { creatureSleepStacks, HYDRA_QUEEN_DAY, HYDRA_QUEEN_NIGHT, HYDRA_ROYAL_GUARD,
  ONE_HEADED_HYDRA, syncHydraQueenForms } from '../greenHydraQueen';
import type { GameState } from '../types';
import { projectStateForSeat } from '../../../server/projection';
import { hydraQueenShifts } from '@/vfx/greenHydraShift';

function setup(night=false){
  const s=createCardPractice(HYDRA_QUEEN_DAY,251)!;
  s.timeOfDay=night?'NIGHT':'DAY';
  for(const p of Object.values(s.players))p.board.fill(null);
  s.players.player.manaPool.GREEN=40;
  return s;
}
function cast(s:GameState){
  return dispatchAction(s,{type:'PLAY_CARD',playerId:'player',
    instanceId:s.players.player.hand[0]!.instanceId,slotIndex:2});
}
const ref=(instanceId:string)=>({kind:'MINION',instanceId} as const);
const use=(s:GameState)=>dispatchAction(s,{type:'USE_GRAVEYARD_RESOURCE',playerId:'player',color:'GREEN'});

describe('Hydra Queen forms and Fertilizer',()=>{
  it('opens in the appropriate form; night form does not grant the aura or fire ETB',()=>{
    const out=cast(setup(true));
    const queen=out.state.players.player.board[2]!;
    expect(queen).toMatchObject({cardId:HYDRA_QUEEN_NIGHT,health:7,maxHealth:7,attack:7});
    expect(queen.keywords).toEqual([]);
    expect(out.events.filter(e=>e.type==='BATTLECRY_TRIGGERED')).toHaveLength(0);
    expect(out.state.players.player.fertilizerUpgradedForMatch).not.toBe(true);
    expect(canUseGraveyardResource(out.state,'player','GREEN').effectiveMaxUses).toBe(2);
  });
  it('shifts the same instance and preserves damage, buffs, independent statuses and ability state',()=>{
    const {state:s}=cast(setup());
    const queen=s.players.player.board[2]!;
    queen.health-=3;queen.attack+=2;queen.maxHealth+=2;queen.health+=2;
    queen.statuses.wet=1;queen.tempKeywords.push('HASTE');queen.activatedUsedThisTurn=true;
    const before=structuredClone(s);
    s.timeOfDay='NIGHT';
    expect(syncHydraQueenForms(s)).toBe(true);
    expect(queen).toMatchObject({cardId:HYDRA_QUEEN_NIGHT,attack:9,health:6,maxHealth:9,
      tempKeywords:['HASTE'],statuses:{wet:1,sleep:0},activatedUsedThisTurn:true});
    expect(queen.keywords).toEqual([]);
    expect(hydraQueenShifts(before,s)).toEqual([{instanceId:queen.instanceId,intoNight:true}]);
    expect(creatureSleepStacks(queen)).toBe(1);
    s.turnStep='DECLARE_ATTACKERS';
    expect(canAttackCreature(s,'player',queen.instanceId).reason).toContain('Sleep');
    s.timeOfDay='DAY';
    expect(syncHydraQueenForms(s)).toBe(true);
    expect(queen).toMatchObject({cardId:HYDRA_QUEEN_DAY,attack:17,health:14,maxHealth:17,
      keywords:[],statuses:{wet:1},activatedUsedThisTurn:true});
    expect(creatureSleepStacks(queen)).toBe(0);
  });
  it('responds to temporary Night and Day from real card effects without repeating the Queen ETB',()=>{
    const first=cast(setup());
    const s=first.state,p=s.players.player;
    p.manaPool.BLACK=40;
    p.hand.push({instanceId:'darkness',cardId:'dec13-purple-025'});
    const second=dispatchAction(s,{type:'PLAY_CARD',playerId:'player',instanceId:'darkness'});
    const m=second.state.players.player.board[2]!;
    expect(m).toMatchObject({instanceId:p.board[2]!.instanceId,cardId:HYDRA_QUEEN_NIGHT});
    expect(second.events.some(e=>e.type==='BATTLECRY_TRIGGERED')).toBe(false);
    const dawn:typeof second.events=[];
    cleanupEndOfTurn(second.state,dawn,'player');
    expect(m.cardId).toBe(HYDRA_QUEEN_DAY);
    expect(dawn.some(e=>e.type==='BATTLECRY_TRIGGERED')).toBe(false);
    expect(canUseGraveyardResource(second.state,'player','GREEN').effectiveMaxUses).toBe(3);
  });
  it('spends 2 Fertilizer 3 times per owner turn in day form, buffs hydras when full, and expires on death',()=>{
    const {state:s}=cast(setup()),p=s.players.player;
    p.resources.GREEN=12;
    let current=s;
    for(let i=0;i<3;i++){
      expect(canUseGraveyardResource(current,'player','GREEN')).toMatchObject({valid:true,effectiveCost:2,effectiveMaxUses:3,requiresTarget:false});
      const out=use(current);current=out.state;
      expect(out.events.some(e=>e.type==='MINION_SUMMONED'&&e.cardId===ONE_HEADED_HYDRA)).toBe(true);
    }
    expect(current.players.player.resources.GREEN).toBe(6);
    expect(canUseGraveyardResource(current,'player','GREEN').valid).toBe(false);
    startTurn(current,'player',[]);current.turnStep='MAIN_1';
    expect(canUseGraveyardResource(current,'player','GREEN').valid).toBe(true);
    for(let slot=0;slot<current.players.player.board.length;slot++){
      if(!current.players.player.board[slot])placeMinionInSlot(current,'player',getCardDef(ONE_HEADED_HYDRA),'fill'+slot,slot);
    }
    expect(canUseGraveyardResource(current,'player','GREEN')).toMatchObject({valid:true,effectiveMaxUses:3});
    const full=use(current).state;
    expect(full.players.player.board.some((m,i)=>m!.attack>current.players.player.board[i]!.attack)).toBe(true);
    resolveDeaths(full,[],new Set([full.players.player.board[2]!.instanceId]));
    expect(canUseGraveyardResource(full,'player','GREEN').effectiveMaxUses).toBe(2);
  });
  it('can sacrifice only a friendly non-Hydra, spawning the guard with one random legal ETB keyword',()=>{
    const {state:s}=cast(setup()),q=s.players.player.board[2]!;
    q.summoningSickness=false;
    placeMinionInSlot(s,'player',getCardDef(ONE_HEADED_HYDRA),'hydra',1);
    placeMinionInSlot(s,'player',getCardDef('dec13-green-002'),'victim',0);
    placeMinionInSlot(s,'ai',getCardDef('dec13-green-002'),'enemy',0);
    const ability=getCardDef(HYDRA_QUEEN_DAY).activatedAbility!;
    expect(getValidAbilityTargets(s,'player',ability)).toEqual([ref('victim')]);
    const out=dispatchAction(s,{type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'MINION',instanceId:q.instanceId,abilityId:ability.id,target:ref('victim')});
    const p=out.state.players.player;
    const guard=p.board[0];
    expect(guard).toMatchObject({cardId:HYDRA_ROYAL_GUARD,health:1,attack:2});
    expect(guard?.keywords.filter(k=>k!=='ETB')).toHaveLength(1);
    expect(guard?.keywords).not.toContain('FLYING');
    expect(p.board[2]).toMatchObject({tapped:true,activatedUsedThisTurn:true});
  });
});
