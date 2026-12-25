import type {CardDefinition, CombatWear, GameState, MinionInstance, PlayerId, PlayerState} from './types';

export const MIDAS_QUEEN_ID = 'dec13-midas-036';
export const EXCALIBUR_ID = 'dec13-midas-037';
export const EXCALIBUR_WAVE = 'excalibur-wave';

/** The blessing belongs to the caster, so it persists across zones and after she leaves play. */
export function isQueenYellowCreature(def: CardDefinition | undefined): boolean {
  return !!def && def.type === 'CREATURE' && def.color === 'YELLOW' &&
    def.colors.length === 1 && def.colors[0] === 'YELLOW' && def.manaCost.generic === 0;
}

export function queenCreatureBonus(player: PlayerState, def: CardDefinition | undefined): number {
  return isQueenYellowCreature(def) && !def?.cannotGainStats ? player.queenYellowCreatureBonus ?? 0 : 0;
}

export function getActiveCombatWear(state: GameState, minion: MinionInstance): CombatWear | undefined {
  const hasQueen = state.players[minion.ownerId].board.some(m => m?.cardId === MIDAS_QUEEN_ID && !m.myrSeal);
  return hasQueen ? undefined : minion.combatWear;
}

export function isQueenDamageReduced(minion: MinionInstance): boolean {
  return minion.cardId === MIDAS_QUEEN_ID && !minion.myrSeal;
}

export function offerExcaliburChoice(state: GameState, caster: PlayerId, source: string): void {
  state.pendingBoardKeepChoice = {
    casterId:caster, playerId:caster, sourceInstanceId:source, casterCardId:EXCALIBUR_ID,
    limit:1, outcome:'EXCALIBUR_CHOICE', casterMustMaximize:true,
  };
}
