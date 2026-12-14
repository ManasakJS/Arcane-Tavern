import type {GameAction,GameState,TargetRef,PlayerId,MinionInstance,StatusEffects} from './types';

const flip=(p:PlayerId):PlayerId=>p==='ai'?'player':'ai';
const flipPair=<T>(x:Record<PlayerId,T>):Record<PlayerId,T>=>({player:x.ai,ai:x.player});
const status=(s:StatusEffects):StatusEffects=>({...s,burnStacks:s.burnStacks?.map(b=>({...b,sourcePlayerId:flip(b.sourcePlayerId)}))});
const minion=(m:MinionInstance):MinionInstance=>({...m,ownerId:flip(m.ownerId),statuses:status(m.statuses),
  darkChainsCasters:m.darkChainsCasters?.map(flip),
  pendingEndTurnArmor:m.pendingEndTurnArmor?.map(a=>({...a,ownerId:flip(a.ownerId)}))});
export function mirror(s:GameState):GameState {
  const old=s.combat;
  const actor=(id:PlayerId)=>{
    const p=s.players[flip(id)];
    return {...p,id,hero:{...p.hero,playerId:id,statuses:status(p.hero.statuses)},board:p.board.map(m=>m&&minion(m)),
      field:p.field&&{...p.field,ownerId:id},phasedOut:p.phasedOut.map(x=>({...x,minion:minion(x.minion)})),
      whiteZones:p.whiteZones?.map(x=>({...x,caster:flip(x.caster)})),
      scheduledGrayCore:p.scheduledGrayCore?.map(job=>({...job,observedOwner:flip(job.observedOwner)}))};
  };
  return {...s,activePlayer:flip(s.activePlayer),firstPlayer:flip(s.firstPlayer),
    lastFieldPlayedBy:s.lastFieldPlayedBy?flip(s.lastFieldPlayedBy):null,
    players:{player:actor('player'),ai:actor('ai')},
    combat:old&&{...old,attackingPlayer:flip(old.attackingPlayer),defendingPlayer:flip(old.defendingPlayer),
      priorityPlayer:flip(old.priorityPlayer),tricksPassedBy:old.tricksPassedBy.map(flip)},
    pendingDrawHandChoice:s.pendingDrawHandChoice&&{...s.pendingDrawHandChoice,playerId:flip(s.pendingDrawHandChoice.playerId)},
    pendingBoardKeepChoice:s.pendingBoardKeepChoice&&{...s.pendingBoardKeepChoice,
      playerId:flip(s.pendingBoardKeepChoice.playerId),casterId:flip(s.pendingBoardKeepChoice.casterId)},
    clock:{...s.clock,activeClockPlayer:s.clock.activeClockPlayer?flip(s.clock.activeClockPlayer):null,
      remainingMs:flipPair(s.clock.remainingMs),ownerTurnElapsedMs:s.clock.ownerTurnElapsedMs&&flipPair(s.clock.ownerTurnElapsedMs)},
    whiteCovenants:s.whiteCovenants?.map(c=>({...c,caster:flip(c.caster)})),
    searingCenterAuras:s.searingCenterAuras?.map(c=>({...c,sourcePlayerId:flip(c.sourcePlayerId)})),
    stats:{...s.stats,damageDealt:flipPair(s.stats.damageDealt),
      minionsDestroyed:flipPair(s.stats.minionsDestroyed),cardsPlayed:flipPair(s.stats.cardsPlayed)}};
}
function target(t:TargetRef|undefined):TargetRef|undefined {
  return t?.kind==='HERO'?{...t,playerId:flip(t.playerId)}:t;
}
export function unmirror(a:GameAction):GameAction {
  if(a.type==='TICK_CLOCK')return a;
  if(a.type==='PLAY_CARD')return {...a,playerId:'player',target:target(a.target),
    boardSlotPair:a.boardSlotPair&&{...a.boardSlotPair,side:a.boardSlotPair.side==='BOTH'?'BOTH':flip(a.boardSlotPair.side)}};
  if(a.type==='ACTIVATE_ABILITY'||a.type==='USE_GRAVEYARD_RESOURCE')return {...a,playerId:'player',target:target(a.target)};
  return {...a,playerId:'player'};
}
