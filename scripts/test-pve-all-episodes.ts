import { computeAiMulligan, computeNextAiAction } from '../src/engine/ai';
import { dispatchAction } from '../src/engine/reducer';
import { getCardDef } from '../src/engine/cardRegistry';
import { canPlayCard, getValidTargetsForCard } from '../src/engine/validation';
import { createPveNpcMatch, PVE_NPC_MATCHES } from '../src/engine/pveNpcMatches';
import type { GameAction, GameState, PlayerId, TargetRef } from '../src/engine/types';
function swapPlayerId(id: PlayerId): PlayerId {
  return id === 'player' ? 'ai' : 'player';
}

function swapTarget(target: TargetRef): TargetRef {
  return target.kind === 'HERO'
    ? { kind: 'HERO', playerId: swapPlayerId(target.playerId) }
    : target;
}

/**
 * Mirrors GameState (including board slots, relics, and active combat state) so `player` sits in the `ai` slot,
 * letting `computeNextAiAction` drive both seats in full MTG v2 AI-vs-AI simulations.
 */
function mirrorStateForPlayerAi(state: GameState): GameState {
  const mirroredCombat = state.combat
    ? {
        ...state.combat,
        attackingPlayer: swapPlayerId(state.combat.attackingPlayer),
        defendingPlayer: swapPlayerId(state.combat.defendingPlayer),
        priorityPlayer: swapPlayerId(state.combat.priorityPlayer),
        tricksPassedBy: state.combat.tricksPassedBy.map(swapPlayerId),
      }
    : null;

  return {
    ...state,
    pveObjective:undefined,
    pveNpcStage:undefined,
    combat: mirroredCombat,
    activePlayer: swapPlayerId(state.activePlayer),
    firstPlayer: swapPlayerId(state.firstPlayer),
    pendingDrawHandChoice: state.pendingDrawHandChoice && {
      ...state.pendingDrawHandChoice,
      playerId: swapPlayerId(state.pendingDrawHandChoice.playerId),
    },
    pendingBoardKeepChoice: state.pendingBoardKeepChoice && {
      ...state.pendingBoardKeepChoice,
      playerId: swapPlayerId(state.pendingBoardKeepChoice.playerId),
      casterId: swapPlayerId(state.pendingBoardKeepChoice.casterId),
    },
    players: {
      player: {
        ...state.players.ai,
        id: 'player',
        hero: { ...state.players.ai.hero, playerId: 'player' },
        board: state.players.ai.board.map((m) => (m ? { ...m, ownerId: 'player' } : null)),
        field: state.players.ai.field ? { ...state.players.ai.field, ownerId: 'player' } : null,
      },
      ai: {
        ...state.players.player,
        id: 'ai',
        hero: { ...state.players.player.hero, playerId: 'ai' },
        board: state.players.player.board.map((m) => (m ? { ...m, ownerId: 'ai' } : null)),
        field: state.players.player.field ? { ...state.players.player.field, ownerId: 'ai' } : null,
      },
    },
  };
}

function unmirrorAction(action: GameAction): GameAction {
  switch (action.type) {
    case 'PICK_TURN_MANA':
    case 'RESOLVE_BOARD_KEEP_CHOICE':
    case 'RESOLVE_DRAW_HAND_CHOICE':
      return { ...action, playerId: 'player' };
    case 'PLAY_CARD':
      return {
        ...action,
        playerId: 'player',
        target: action.target ? swapTarget(action.target) : undefined,
        boardSlotPair: action.boardSlotPair ? {
          ...action.boardSlotPair,
          side: action.boardSlotPair.side === 'BOTH' ? 'BOTH' : swapPlayerId(action.boardSlotPair.side),
        } : undefined,
      };
    case 'ACTIVATE_ABILITY':
      return {
        ...action,
        playerId: 'player',
        target: action.target ? swapTarget(action.target) : undefined,
      };
    case 'USE_GRAVEYARD_RESOURCE':
      return {
        ...action,
        playerId: 'player',
        target: action.target ? swapTarget(action.target) : undefined,
      };
    case 'TICK_CLOCK':
      return action;
    case 'ENTER_COMBAT':
      return { type: 'ENTER_COMBAT', playerId: 'player' };
    case 'TOGGLE_ATTACKER':
      return { ...action, playerId: 'player' };
    case 'CONFIRM_ATTACKERS':
      return { ...action, playerId: 'player' };
    case 'ASSIGN_BLOCKER':
      return { ...action, playerId: 'player' };
    case 'CONFIRM_BLOCKERS':
      return { ...action, playerId: 'player' };
    case 'PASS_COMBAT_TRICKS':
      return { type: 'PASS_COMBAT_TRICKS', playerId: 'player' };
    case 'END_TURN':
      return { type: 'END_TURN', playerId: 'player' };
    case 'CONCEDE':
      return { type: 'CONCEDE', playerId: 'player' };
    case 'CONFIRM_MULLIGAN':
      return { ...action, playerId: 'player' };
  }
}


function objectiveChoice(state:GameState):GameAction|undefined {
  const targetId=state.pveObjective?.kind==='defeat'?state.pveObjective.targetId:undefined;
  if(!targetId||state.activePlayer!=='player'&&!state.combat)return;
  const initial=state.players.ai.board.find(c=>c?.instanceId===targetId);
  if(!initial)return;
  let best:{action:GameAction; gain:number}|undefined;
  for(const c of state.players.player.hand){
    const def=getCardDef(c.cardId);
    if(def.type==='CREATURE'||def.type==='FIELD'||def.manaCost.hasX||!canPlayCard(state,'player',c.instanceId).valid)continue;
    const target=getValidTargetsForCard(state,'player',c.instanceId).find(x=>x.kind==='MINION'&&x.instanceId===targetId);
    if(!target)continue;
    if(!def.effects.some(e=>['DAMAGE','DRAIN_TARGET','DESTROY_MINION','EXILE_MINION'].includes(e.type)))continue;
    const action:GameAction={type:'PLAY_CARD',playerId:'player',instanceId:c.instanceId,target};
    try {
      const after=dispatchAction(state,action).state;
      const remaining=after.players.ai.board.find(x=>x?.instanceId===targetId);
      const gain=after.winner==='PLAYER_WIN'?1000:remaining?initial.health-remaining.health:0;
      if(gain>0&&(!best||gain>best.gain))best={action,gain};
    } catch { /* only the authoritative reducer can confirm a trial action */ }
  }
  return best?.action;
}
const result:Array<{id:string; winner:string | null; cleared:boolean; steps:number; reason:string | null; error?:string}>=[];
const from=Number(process.argv[2]??1), to=Number(process.argv[3]??70);
const seedBump=Number(process.argv[4]??0);
const deckId=process.argv[5]??'white_deck';
const filter=new Set((process.argv[6]??'').split(',').filter(Boolean));
for(const npc of PVE_NPC_MATCHES.slice(from-1,to).filter(npc=>!filter.size||filter.has(npc.id))){
 let state=createPveNpcMatch(npc.id, {playerDeckId:deckId,seed:401+npc.stage+npc.chapter*17+seedBump})!.state;
 let steps=0;
 try {
  for(const side of ['player','ai'] as const){
   const replaceInstanceIds=computeAiMulligan(state,side);
   state=dispatchAction(state,{type:'CONFIRM_MULLIGAN',playerId:side,replaceInstanceIds}).state;
  }
  while(state.phase==='PLAYING' && steps<1800){
   steps++;
   const p=computeNextAiAction(state,npc.difficulty);
   if(p){state=dispatchAction(state,p).state;continue}
   const task=objectiveChoice(state);
   if(task){state=dispatchAction(state,task).state;continue;}
   const mirror=computeNextAiAction(mirrorStateForPlayerAi(state),'hard');
   if(!mirror)throw new Error('No legal bot choice at '+state.turnStep+' or pending step');
   state=dispatchAction(state,unmirrorAction(mirror)).state;
  }
  if(state.phase!=='GAME_OVER')throw new Error('No terminal result within '+steps+' actions');
  result.push({id:npc.id,winner:state.winner,cleared:state.winner==='PLAYER_WIN'&&state.pveObjective?.status==='WON',reason:state.endReason,steps});
 }catch(e){result.push({id:npc.id,winner:state.winner,cleared:false,reason:state.endReason,steps,error:String(e)});}
 console.log(JSON.stringify(result.at(-1)));
}
if(result.some(x=>x.error))process.exitCode=1;
