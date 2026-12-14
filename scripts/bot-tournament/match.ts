import {mirror,unmirror} from '../../src/engine/botPerspective';
import {performance} from 'node:perf_hooks';
import {computeAiMulligan,computeNextAiAction,createMatch,dispatchAction,type GameAction,type GameState,type PlayerId} from '../../src/engine';
import type {BotReplayProfile} from '../../src/engine/botReplayProfile';
import type {CandidateGame,MatchPair,MatchScenario} from './rules';

type Policy=(s:GameState)=>GameAction|null;
export const incumbent:Policy=s=>computeNextAiAction(s,'hard');
export const fromProfile=(profile:BotReplayProfile):Policy=>s=>computeNextAiAction(s,'hard',profile);

function run(scenario:MatchScenario,seat:PlayerId,candidate:Policy,reference:Policy):CandidateGame {
  let state=createMatch({playerDeckId:scenario.playerDeckId,aiDeckId:scenario.aiDeckId,seed:scenario.seed,aiDifficulty:'hard'}).state;
  const candidateMs:number[]=[],referenceMs:number[]=[];
  let actions=0;
  try{
    for(const playerId of ['player','ai'] as const){
      state=dispatchAction(state,{type:'CONFIRM_MULLIGAN',playerId,replaceInstanceIds:computeAiMulligan(state,playerId)}).state;
    }
    while(state.phase==='PLAYING'&&actions<2000){
      const active=state.pendingBoardKeepChoice?.playerId??state.pendingDrawHandChoice?.playerId??
        (state.turnStep==='DECLARE_BLOCKERS'?state.combat?.defendingPlayer:
         state.turnStep==='COMBAT_TRICKS'?state.combat?.priorityPlayer:state.activePlayer);
      if(!active)break;
      const view=active==='ai'?state:mirror(state);
      const start=performance.now();
      const choice=(active===seat?candidate:reference)(view);
      (active===seat?candidateMs:referenceMs).push(performance.now()-start);
      if(!choice)break;
      const after=dispatchAction(state,active==='ai'?choice:unmirror(choice)).state;
      if(after===state)break;
      state=after; actions++;
    }
  }catch{ /* The bracket rejects a profile with any illegal/stalled match. */ }
  const result=state.winner==='DRAW'?'DRAW':!state.winner?'BLOCKED':
    state.winner===(seat==='ai'?'AI_WIN':'PLAYER_WIN')?'WIN':'LOSS';
  return {result,actions,candidateMs,referenceMs};
}

export function playPaired(scenario:MatchScenario,candidate:Policy,reference:Policy=incumbent):MatchPair {
  return [run(scenario,'player',candidate,reference),run(scenario,'ai',candidate,reference)];
}

