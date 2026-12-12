import { allocEventId, bounceCreature, buffCreature, exileCreature, findMinionOnBoard, setCreatureTapped } from './effects';
import type { GameEvent } from './events';
import { resolveGreatTimeChaos } from './grayChaos';
import { getBoardMinions } from './positioning';
import { nextInt } from './rng';
import type { GameAction, GameState, PlayerId } from './types';

export const GRAY_BRIDE_ID = 'dec12-gray-058';
const CHAOS_ID = 'dec12-gray-059';

function pick(draft: GameState, length: number) {
  const {value,nextState}=nextInt(draft.rngState,length);
  draft.rngState=nextState;
  return value;
}

/** Only successful actions by the active owner count. Mana selection, automatic
 * draws, phase controls, empty combat requests and letting priority pass are
 * housekeeping, not plays. Timeout defaults never call this recorder. */
export function noteGrayBrideTurnActivity(
  before: GameState, after: GameState, action: GameAction, events: GameEvent[],
): void {
  if (before===after || before.phase!=='PLAYING' || before.turnNumber!==after.turnNumber ||
      !('playerId' in action) || before.activePlayer!==action.playerId) return;
  switch (action.type) {
    case 'PLAY_CARD':
    case 'ACTIVATE_ABILITY':
    case 'USE_GRAVEYARD_RESOURCE':
    case 'RESOLVE_DRAW_HAND_CHOICE':
      break;
    case 'RESOLVE_BOARD_KEEP_CHOICE':
      if (action.instanceIds.length===0) return;
      break;
    case 'CONFIRM_ATTACKERS':
      if(!events.some(e=>e.type==='ATTACKERS_CONFIRMED' && e.attackingPlayer===action.playerId && e.attackerInstanceIds.length>0)) return;
      break;
    default: return;
  }
  after.players[action.playerId].grayBrideActedAtTurn=before.turnNumber;
}

export function resolveGrayBrideEndTurn(draft: GameState, ownerId: PlayerId, events: GameEvent[]) {
  const player=draft.players[ownerId];
  if (player.grayBrideActedAtTurn===draft.turnNumber) return;
  const friendly=()=>getBoardMinions(player);
  const brides=friendly().filter(m=>m.cardId===GRAY_BRIDE_ID && m.health>0);
  for (const bride of brides) {
    if(!findMinionOnBoard(draft,bride.instanceId)) continue;
    const modes=[1,2,3,4,5,6];
    // Pick both before resolving either: secondary target RNG must not alter mode odds.
    const first=modes.splice(pick(draft,modes.length),1)[0]!;
    const second=modes[pick(draft,modes.length)]!;
    for (const mode of [first,second]) switch (mode) {
      case 1:
        for(const m of friendly()) buffCreature(draft,m,0,4,false,undefined,events);
        break;
      case 2: {
        const pool=friendly().filter(m=>m.instanceId!==bride.instanceId);
        for(let n=0;n<4&&pool.length;n++){
          const [target]=pool.splice(pick(draft,pool.length),1);
          exileCreature(draft,target!.instanceId,events);
        }
        break;
      }
      case 3:
        for(const m of friendly()){
          if(!m.keywords.includes('FLYING'))m.keywords.push('FLYING');
          if(!m.keywords.includes('HASTE'))m.keywords.push('HASTE');
        }
        break;
      case 4:
        for(const m of friendly()) setCreatureTapped(draft,ownerId,m,true,events);
        break;
      case 5: {
        const current=findMinionOnBoard(draft,bride.instanceId)?.minion;
        if(!current) break;
        const attack=current.attack-current.baseAttack-current.tempAttackBonus;
        const health=current.maxHealth-current.baseHealth-current.tempHealthBonus;
        bounceCreature(draft,current.instanceId,events);
        const card=player.hand.find(c=>c.instanceId===current.instanceId);
        if(card){card.handAttackBonus=attack+4;card.handHealthBonus=health+4;}
        break;
      }
      case 6:
        // Free effect-cast: no hand, payment, priority change or play counter.
        events.push({id:allocEventId(draft),type:'SPELL_CAST',playerId:ownerId,
          instanceId:bride.instanceId,cardId:CHAOS_ID});
        resolveGreatTimeChaos(draft,events);
        break;
    }
  }
}
