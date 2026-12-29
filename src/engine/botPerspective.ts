import type {GameAction,GameState,TargetRef,PlayerId,MinionInstance,StatusEffects,CardInstance,PendingBoardKeepChoice} from './types';

const flip=(p:PlayerId):PlayerId=>p==='ai'?'player':'ai';
const flipPair=<T>(x:Record<PlayerId,T>):Record<PlayerId,T>=>({player:x.ai,ai:x.player});
const card=(c:CardInstance):CardInstance=>({...c,graveyardOriginalOwnerId:c.graveyardOriginalOwnerId&&flip(c.graveyardOriginalOwnerId)});
const choice=(c:PendingBoardKeepChoice):PendingBoardKeepChoice=>({...c,
  playerId:flip(c.playerId),casterId:flip(c.casterId),
  privateCards:c.privateCards?.map(card),midasPaidCard:c.midasPaidCard&&card(c.midasPaidCard),
  myr:c.myr&&{...c.myr,owner:flip(c.myr.owner)},
  grayV2ContractSnapshot:c.grayV2ContractSnapshot&&flipPair(c.grayV2ContractSnapshot)});
const status=(s:StatusEffects):StatusEffects=>({...s,burnStacks:s.burnStacks?.map(b=>({...b,sourcePlayerId:flip(b.sourcePlayerId)}))});
const minion=(m:MinionInstance):MinionInstance=>({...m,ownerId:flip(m.ownerId),statuses:status(m.statuses),
  darkChainsCasters:m.darkChainsCasters?.map(flip),
  myrHurt:m.myrHurt&&{player:m.myrHurt.ai,ai:m.myrHurt.player},
  graveClaimedBy:m.graveClaimedBy&&flip(m.graveClaimedBy),
  millionYearDevourMarks:m.millionYearDevourMarks?.map(a=>({...a,casterId:flip(a.casterId)})),
  sporeHeartOwners:m.sporeHeartOwners?.map(flip),sporeBloomOwners:m.sporeBloomOwners?.map(flip),
  manorGuestWaitUntil:m.manorGuestWaitUntil&&{...m.manorGuestWaitUntil,owner:flip(m.manorGuestWaitUntil.owner)},
  pendingEndTurnArmor:m.pendingEndTurnArmor?.map(a=>({...a,ownerId:flip(a.ownerId)}))});
export function mirror(s:GameState):GameState {
  const old=s.combat;
  const actor=(id:PlayerId)=>{
    const p=s.players[flip(id)];
    return {...p,id,hero:{...p.hero,playerId:id,statuses:status(p.hero.statuses)},board:p.board.map(m=>m&&minion(m)),
      deck:p.deck.map(card),hand:p.hand.map(card),graveyard:p.graveyard.map(card),exiledCards:p.exiledCards?.map(card),
      altars:p.altars?.map(a=>a&&{...a,...card(a),gbrRedSide:a.gbrRedSide&&flip(a.gbrRedSide),
        gbrRedSlots:a.gbrRedSlots&&[...a.gbrRedSlots],gbrRedDrawIds:a.gbrRedDrawIds&&[...a.gbrRedDrawIds],
        gbrRedCommand:a.gbrRedCommand&&Object.fromEntries(Object.entries(a.gbrRedCommand).map(([side,q])=>[flip(side as PlayerId),{...q,ids:[...q.ids]}]))}),
      field:p.field&&{...p.field,ownerId:id},grayV2OutsideFields:p.grayV2OutsideFields?.map(f=>({...f,ownerId:id})),
      myrJobs:p.myrJobs?.map(j=>({...j,side:j.side&&flip(j.side)})),
      grayV2Deliveries:p.grayV2Deliveries?.map(j=>({...j,card:card(j.card)})),
      grayV2Boxes:p.grayV2Boxes?.map(j=>({...j,card:card(j.card)})),
      grayV2Luggage:p.grayV2Luggage?.map(j=>({...j,card:card(j.card)})),
      phasedOut:p.phasedOut.map(x=>({...x,minion:minion(x.minion)})),
      whiteZones:p.whiteZones?.map(x=>({...x,caster:flip(x.caster)})),
      scheduledGrayCore:p.scheduledGrayCore?.map(job=>({...job,observedOwner:flip(job.observedOwner)}))};
  };
  return {...s,activePlayer:flip(s.activePlayer),firstPlayer:flip(s.firstPlayer),
    winner:s.winner==='PLAYER_WIN'?'AI_WIN':s.winner==='AI_WIN'?'PLAYER_WIN':s.winner,
    gbrRedSolarOwner:s.gbrRedSolarOwner&&flip(s.gbrRedSolarOwner),
    salvageChests:s.salvageChests?.map(c=>({...c,ownerId:flip(c.ownerId),source:c.source&&card(c.source)})),
    abyssalStrikes:s.abyssalStrikes?.map(c=>({...c,side:flip(c.side)})),
    myrQueue:s.myrQueue?.map(c=>({...c,owner:flip(c.owner)})),
    w7QueuedChoices:s.w7QueuedChoices?.map(choice),
    lastFieldPlayedBy:s.lastFieldPlayedBy?flip(s.lastFieldPlayedBy):null,
    players:{player:actor('player'),ai:actor('ai')},
    combat:old&&{...old,attackingPlayer:flip(old.attackingPlayer),defendingPlayer:flip(old.defendingPlayer),
      priorityPlayer:flip(old.priorityPlayer),tricksPassedBy:old.tricksPassedBy.map(flip)},
    pendingDrawHandChoice:s.pendingDrawHandChoice&&{...s.pendingDrawHandChoice,playerId:flip(s.pendingDrawHandChoice.playerId)},
    pendingBoardKeepChoice:s.pendingBoardKeepChoice&&choice(s.pendingBoardKeepChoice),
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
