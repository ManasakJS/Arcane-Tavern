import { chooseFreeBoardSlot, phaseCreature, putPhasedCreatureBack } from './effects';
import type { GameEvent } from './events';
import { getBoardMinions } from './positioning';
import { nextInt } from './rng';
import { createEmptyStatuses } from './status';
import type { GameState, MinionInstance, PhasedOutMinion, PlayerId } from './types';

export const GRAY_V2_HEIR_ID = 'dec13-time-011';

/** Record the owner's actual chess-clock balance once, not the elapsed turn guideline. */
export function initializeGrayV2Heir(draft: GameState, minion: MinionInstance): void {
  if (minion.cardId !== GRAY_V2_HEIR_ID || minion.timeHeirAt !== undefined) return;
  minion.timeHeirAt = draft.clock.remainingMs[minion.ownerId];
  // The summon itself is not a coin toss. Clock must first move above this point.
  minion.timeHeirArmed = false;
}

function pristineHeir(m: MinionInstance, slotIndex: number): MinionInstance {
  return {
    instanceId: m.instanceId,
    cardId: m.cardId,
    ownerId: m.ownerId,
    slotIndex,
    attack: 5,
    health: 5,
    maxHealth: 5,
    baseAttack: 5,
    baseHealth: 5,
    armor: 0,
    keywords: [],
    tempAttackBonus: 0,
    tempHealthBonus: 0,
    tempKeywords: [],
    statuses: createEmptyStatuses(),
    tapped: false,
    summoningSickness: false,
    activatedUsedThisTurn: false,
    timeHeirAt: m.timeHeirAt,
    timeHeirArmed: false,
    ...(m.createdToken ? {createdToken: true} : {}),
  };
}

/** Every actual return, including a separate card's forced recall, resets the
 * same physical Heir. Mutate in place so callers that retained the minion reference
 * continue to observe the board instance. No returned phase bonus/keyword survives. */
export function resetGrayV2HeirOnReturn(draft: GameState, entry: PhasedOutMinion): void {
  const m=entry.minion;
  if(m.cardId!==GRAY_V2_HEIR_ID)return;
  initializeGrayV2Heir(draft,m);
  if(m.timeHeirArmed===undefined){m.timeHeirAt=draft.clock.remainingMs[m.ownerId];m.timeHeirArmed=false;}
  const fresh=pristineHeir(m,m.slotIndex);
  fresh.timeHeirArmed=draft.clock.remainingMs[m.ownerId]>fresh.timeHeirAt!;
  for(const key of Object.keys(m) as (keyof MinionInstance)[])delete (m as Partial<MinionInstance>)[key];
  Object.assign(m,fresh);
  entry.bonusAttack=0;entry.bonusHealth=0;delete entry.grantOnReturn;
}

/** One 50% roll on each downward crossing of the recorded owner clock in an owner turn.
 * Repeated clock events at the same balance cannot roll again; gaining time above the
 * marker re-arms a future crossing. A blocked return remains isolated until a later hit.
 */
export function settleGrayV2HeirClock(draft: GameState, events: GameEvent[]): void {
  if (draft.phase !== 'PLAYING' || draft.winner ||
      draft.clock.remainingMs.player <= 0 || draft.clock.remainingMs.ai <= 0) return;
  for (const owner of ['player', 'ai'] as const satisfies readonly PlayerId[]) {
    const player = draft.players[owner];
    const board = getBoardMinions(player).filter(m => m.cardId === GRAY_V2_HEIR_ID && m.health > 0);
    const isolated = player.phasedOut.filter(entry =>
      entry.minion.cardId === GRAY_V2_HEIR_ID && entry.minion.timePhase === 'HEIR');
    const snapshot = [...board.map(minion => ({minion, entry: undefined})),
      ...isolated.map(entry => ({minion: entry.minion, entry}))];
    for (const {minion, entry} of snapshot) {
      initializeGrayV2Heir(draft,minion);
      // Older serialized matches lacked the latch; initialise in place rather than
      // treating an old elapsed-turn value as an immediate trigger.
      if (minion.timeHeirArmed === undefined) {
        minion.timeHeirAt = draft.clock.remainingMs[owner];
        minion.timeHeirArmed = false;
      }
      const now = draft.clock.remainingMs[owner];
      if (now > minion.timeHeirAt!) { minion.timeHeirArmed = true; continue; }
      if (!minion.timeHeirArmed) continue;
      minion.timeHeirArmed = false;
      if (draft.activePlayer !== owner) continue;
      const roll = nextInt(draft.rngState, 2);
      draft.rngState = roll.nextState;
      if (roll.value !== 0) continue;
      if (entry) {
        // Full field: keep the Heir in its own phase zone, with no phantom reset/event.
        const slot = chooseFreeBoardSlot(player, minion.slotIndex);
        if (slot === undefined) continue;
        player.phasedOut = player.phasedOut.filter(p => p !== entry);
        putPhasedCreatureBack(draft, owner, entry, slot, events);
      } else {
        phaseCreature(draft,minion.instanceId,events,{turns:1,retryIfBoardFull:true});
        // The normal owner-boundary phase return must never return this isolated Heir.
        const shifted = player.phasedOut.find(p => p.minion.instanceId === minion.instanceId);
        if (shifted) shifted.minion.timePhase = 'HEIR';
      }
    }
  }
}
