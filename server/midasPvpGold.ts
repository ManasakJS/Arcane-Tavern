import { MIDAS_GOLD_CRATE_ID } from '../src/engine/midasCampaignRules';
import type {GameState, PlayerId} from '../src/engine/types';

const TREASURES = new Set(['032','033','034','035'].map(id=>'dec13-midas-'+id));
const MIN_COMPLETED_TURNS = 4;

type Seat = {playerId:string; authenticated:boolean};

/** Authoritative end-of-match calculation. Only eligible authenticated human play grants bonus. */
export function midasPvpRewards(state:GameState,seats:Readonly<Record<PlayerId,Seat>>):[{treasures:number;crates:number;castCrates?:number;castleDestroyed:boolean},{treasures:number;crates:number;castCrates?:number;castleDestroyed:boolean}] {
  const eligible = state.phase==='GAME_OVER' && state.endReason==='HP_ZERO' && !state.pveObjective &&
    seats.player.authenticated&&seats.ai.authenticated&&seats.player.playerId!==seats.ai.playerId &&
    state.stats.turnsPlayed>=MIN_COMPLETED_TURNS && !!state.stats.cardsPlayed.player&&!!state.stats.cardsPlayed.ai;
  const winner=state.winner==='PLAYER_WIN'?'player':state.winner==='AI_WIN'?'ai':undefined;
  const allCastIds=new Set(Object.values(state.players).flatMap(p=>p.midasCastCrateIds??[]));
  const info=(side:PlayerId)=>{
    const castIds=new Set(state.players[side].midasCastCrateIds??[]);
    const castAward=castIds.size*(side===winner?2:1)+(side===winner?new Set(state.players[side].midasCastLargeGoldIds??[]).size:0);
    return ({
    treasures:eligible&&side===winner?state.players[side].hand.filter(c=>TREASURES.has(c.cardId)).length:0,
    crates:eligible&&side===winner?state.players[side].hand.filter(c=>c.cardId===MIDAS_GOLD_CRATE_ID&&!allCastIds.has(c.instanceId)).length:0,
    ...(eligible&&castAward?{castCrates:castAward}:{}),
    castleDestroyed:state.players[side].midasCastleDestroyed===true
  });};
  return [info('player'),info('ai')];
}
