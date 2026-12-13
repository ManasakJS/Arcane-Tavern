import { findCardDefView } from './cardRegistry';
import type { GameState, MinionInstance, PlayerId } from './types';

export const MIDAS_RAID_ID='dec13-midas-049';

export function armMidasRaid(draft:GameState, owner:PlayerId, turns:number, count:'GLOBAL'|'OWNER') {
  const player=draft.players[owner];
  if (count==='OWNER') player.midasRaidOwnerTurns=Math.max(player.midasRaidOwnerTurns??0,turns);
  else player.midasRaidThroughTurn=Math.max(player.midasRaidThroughTurn??0,draft.turnNumber+turns-1);
}

export function hasMidasRaid(state:GameState, owner:PlayerId) {
  const p=state.players[owner];
  return (p.midasRaidOwnerTurns??0)>0 || (p.midasRaidThroughTurn??-1)>=state.turnNumber;
}

export function finishMidasRaidTurn(draft:GameState, owner:PlayerId) {
  const p=draft.players[owner];
  if (p.midasRaidOwnerTurns && --p.midasRaidOwnerTurns===0) delete p.midasRaidOwnerTurns;
}

/** Only the printed Yellow color pattern qualifies, independent of what mana was actually paid. */
export function markMidasRaidKill(draft:GameState, owner:PlayerId, cardId:string | undefined, victim:MinionInstance) {
  if (!cardId || victim.ownerId===owner || victim.midasRaidKillSource || !hasMidasRaid(draft,owner)) return;
  const card=findCardDefView(cardId);
  if (!card || !card.colors.includes('YELLOW')) return;
  const yellow=card.manaCost.colored.YELLOW??0;
  if (card.colors.length!==1 && card.colors.some(c=>c!=='YELLOW' && (card.manaCost.colored[c]??0)>=yellow)) return;
  victim.midasRaidKillSource=cardId;
}
