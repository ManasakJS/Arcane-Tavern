import { allocEventId, allocInstanceId, checkClockExpiration, emitClockUpdated, gainArmor, healTarget, syncActiveClockPlayer } from './effects';
import type { GameEvent } from './events';
import { spendGrayCardTime } from './grayCore';
import { recordManorBloodLoss } from './manorBloodContract';
import { MATCH_CLOCK_MS, TURN_GUIDELINE_MS, type GameState, type PendingBoardKeepChoice, type PlayerId } from './types';
import { getOpponentId } from './validation';

export const GRAY_V2_HOURGLASS = 'gray-v2-156';
export const GRAY_V2_TREATY = 'dec12-gray-032';
export const GRAY_V2_CHRONOS = 'dec12-gray-031';
export type GrayV2HourglassMode = 'gray-hourglass-life' | 'gray-hourglass-time';
export type GrayV2ContractSnapshot = Readonly<Record<PlayerId, Readonly<{ hp:number; clockMs:number }>>>;
const MODES: readonly GrayV2HourglassMode[] = ['gray-hourglass-life','gray-hourglass-time'];
const isMode = (mode:string): mode is GrayV2HourglassMode => MODES.includes(mode as GrayV2HourglassMode);

/** Snapshot before neither option has been resolved. Immutable until both ballots are sealed. */
export function snapshotGrayV2Hourglass(state:GameState):GrayV2ContractSnapshot {
  return {
    player: { hp:state.players.player.hero.hp, clockMs:state.clock.remainingMs.player },
    ai: { hp:state.players.ai.hero.hp, clockMs:state.clock.remainingMs.ai },
  };
}

export function resolveGrayV2Treaty(state:GameState,caster:PlayerId,mode:string,events:GameEvent[]):void {
  const opponent=getOpponentId(caster);
  if(mode==='gray-treaty-self-clock') {
    healTarget(state,caster,GRAY_V2_TREATY,{kind:'HERO',playerId:opponent},12,events);
    state.clock.remainingMs[caster] += 300_000;
  } else if (mode==='gray-treaty-enemy-clock') {
    const {hero}=state.players[caster];
    state.clock.remainingMs[opponent] += 300_000;
    if(hero.hp>=hero.maxHp) gainArmor(state,caster,{kind:'HERO',playerId:caster},24,events);
    else healTarget(state,caster,GRAY_V2_TREATY,{kind:'HERO',playerId:caster},24,events);
  } else if(mode==='gray-treaty-refuse') {
    // A generated-only card is placed in hand, not summoned. Its normal 18 Gray mana cost remains.
    state.players[caster].hand.push({instanceId:allocInstanceId(state),cardId:GRAY_V2_CHRONOS});
  } else throw new Error('Invalid Chronos treaty option');
  events.push({id:allocEventId(state),type:'GRAY_V2_CONTRACT_RESOLVED',playerId:caster,cardId:GRAY_V2_TREATY,choices:[mode]});
  emitClockUpdated(state,events);
}

/** Returns false until both secret commitments have been collected. No benefit or choice event is emitted early. */
export function resolveGrayV2Hourglass(state:GameState,pending:PendingBoardKeepChoice,mode:string,events:GameEvent[]):boolean {
  if(!isMode(mode) || !pending.grayV2ContractSnapshot) throw new Error('Invalid Cosmic Hourglass choice');
  const caster=pending.casterId, opponent=getOpponentId(caster);
  const snapshot=pending.grayV2ContractSnapshot;
  const first=pending.casterKept?.[0];
  if(first===undefined) {
    if(pending.playerId!==caster) throw new Error('Invalid first Cosmic Hourglass chooser');
    // Existing server projection removes casterKept, and no effects are applied until the other ballot.
    state.pendingBoardKeepChoice={...pending,playerId:opponent,casterKept:[mode]};
    state.clock.turnRemainingMs=TURN_GUIDELINE_MS;
    syncActiveClockPlayer(state);
    return false;
  }
  if(pending.playerId!==opponent || !isMode(first)) throw new Error('Invalid second Cosmic Hourglass chooser');
  const choices:Record<PlayerId,GrayV2HourglassMode>={ [caster]:first,[opponent]:mode } as Record<PlayerId,GrayV2HourglassMode>;
  const seats=[caster,opponent] as const;
  // First calculate each player's own costs and resets from one snapshot. Clock costs are whole seconds,
  // rounded down, and debited from the actual remaining bank; real time spent choosing is not returned.
  for(const side of seats) {
    const hero=state.players[side].hero, before=snapshot[side];
    if(choices[side]==='gray-hourglass-life') {
      spendGrayCardTime(state,side,Math.floor(before.clockMs/2000)*1000,events);
      hero.maxHp=Math.max(hero.maxHp,40);
      hero.hp=40;
      recordManorBloodLoss(state,side,Math.max(0,before.hp-40),events);
    } else {
      const lost=Math.floor(before.hp/2);
      hero.hp=before.hp-lost;
      recordManorBloodLoss(state,side,lost,events);
      state.clock.remainingMs[side]=MATCH_CLOCK_MS;
    }
    events.push({id:allocEventId(state),type:'HERO_HP_RESET',playerId:side,hp:hero.hp,maxHp:hero.maxHp});
  }
  // Then apply both cross-player benefits. No earlier incoming benefit can change a half-loss calculation.
  for(const side of seats) {
    const target=getOpponentId(side);
    if(choices[side]==='gray-hourglass-life') state.clock.remainingMs[target]+=360_000;
    else healTarget(state,side,GRAY_V2_HOURGLASS,{kind:'HERO',playerId:target},15,events);
  }
  events.push({id:allocEventId(state),type:'GRAY_V2_CONTRACT_RESOLVED',playerId:caster,cardId:GRAY_V2_HOURGLASS,choices:[first,mode]});
  checkClockExpiration(state,events);
  return true;
}

/** Bot scoring never inspects the already sealed first choice. */
export function pickGrayV2HourglassMode(state:GameState,chooser:PlayerId):GrayV2HourglassMode {
  const hp=state.players[chooser].hero.hp, time=state.clock.remainingMs[chooser];
  // Both modes are legal; prefer time when the bank is low, life when HP is in danger.
  return hp<=12 || (time>480_000&&hp<33) ? 'gray-hourglass-life' : 'gray-hourglass-time';
}
