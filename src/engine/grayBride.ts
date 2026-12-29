import { getCardDef } from './cardRegistry';
import { allocEventId, allocInstanceId, bounceCreature, buffCreature, emitClockUpdated,
  findMinionOnBoard, gainArmor, healTarget, phaseCreature, placeAltar, resolveDeaths,
  checkHeroDeath, setCreatureTapped, syncActiveClockPlayer } from './effects';
import { handleEnterCombat, handleConfirmAttackers, handleConfirmBlockers, resolveCombatDamage } from './combat';
import type { GameEvent } from './events';
import { resolveGrayV2 } from './grayV2';
import { getBoardMinions } from './positioning';
import { nextInt } from './rng';
import type { GameAction, GameState, PlayerId } from './types';
import { canAttackCreature, canBlockAttacker, getOpponentId } from './validation';
import { edenBlocksCard } from './whiteEden';
import { recordPermanentExile } from './grayTimeline';

export const GRAY_BRIDE_ID = 'dec12-gray-058';
const BOUQUET = 'gray-v2-141';
const BRIDE_WORK = 'gray-v2-142';

function pick(draft: GameState, length: number) {
  const {value,nextState}=nextInt(draft.rngState,length);
  draft.rngState=nextState;
  return value;
}

function take<T>(draft: GameState, pool: T[]): T | undefined {
  return pool.length ? pool.splice(pick(draft,pool.length),1)[0] : undefined;
}

/** Existing activity recorder retained for old snapshots; the new Bride consumes the
 * shared AFK classification, rather than inferring solely from the End Turn button. */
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
    default:return;
  }
  after.players[action.playerId].grayBrideActedAtTurn=before.turnNumber;
}

/** An effect-driven random extra combat. Only legal attackers and blockers are chosen;
 * normal combat triggers, keyword rules and damage are preserved and no new player
 * decision is introduced during the already-ending turn. */
function brideRandomCombat(draft: GameState, owner: PlayerId, events: GameEvent[]): void {
  if(draft.phase!=='PLAYING' || draft.activePlayer!==owner ||
    draft.pendingBoardKeepChoice || draft.pendingDrawHandChoice || draft.combat) return;
  const previousStep = draft.turnStep;
  const previousGuideline = draft.clock.turnRemainingMs;
  draft.turnStep = 'MAIN_1'; // Effect can be earned from an idle Main 2 as well.
  const candidates = getBoardMinions(draft.players[owner]).filter(m => m.health>0 && canAttackCreature(draft,owner,m.instanceId).valid);
  const attacker = take(draft,candidates);
  if(!attacker){draft.turnStep=previousStep;return;}
  const opponent = getOpponentId(owner);

  const entered = handleEnterCombat(draft,{type:'ENTER_COMBAT',playerId:owner});
  const declared = handleConfirmAttackers(entered.state,{type:'CONFIRM_ATTACKERS',playerId:owner,attackerInstanceIds:[attacker.instanceId]});
  events.push(...entered.events,...declared.events);
  let next = declared.state;
  if(next.phase==='PLAYING' && next.turnStep==='DECLARE_BLOCKERS' && next.combat){
    const activeAttacker = findMinionOnBoard(next,attacker.instanceId)?.minion;
    if(activeAttacker){
      const blockers = getBoardMinions(next.players[opponent]).filter(m=>m.health>0&&canBlockAttacker(m,activeAttacker,next));
      const blocker = take(next,blockers);
      const blocked = handleConfirmBlockers(next,{type:'CONFIRM_BLOCKERS',playerId:opponent,
        assignments:{[attacker.instanceId]:blocker?[blocker.instanceId]:[]}});
      next=blocked.state;events.push(...blocked.events);
    }
  }
  if(next.phase==='PLAYING' && next.combat)resolveCombatDamage(next,events);
  // The automatic combat does not refill the acting seat's remaining time guideline.
  if(next.phase==='PLAYING'){
    next.turnStep=previousStep;
    next.clock.turnRemainingMs=previousGuideline;
    next.combat=null;
    syncActiveClockPlayer(next);
    emitClockUpdated(next,events);
  }
  Object.assign(draft,next);
}

export function resolveGrayBrideEndTurn(draft: GameState, ownerId: PlayerId, events: GameEvent[]): void {
  if (draft.phase!=='PLAYING' || !draft.players[ownerId].grayV2LastOwnTurnWasAfk) return;
  const friendly=()=>getBoardMinions(draft.players[ownerId]);
  const brides=friendly().filter(m=>m.cardId===GRAY_BRIDE_ID && m.health>0);
  for(const original of brides){
    if(draft.phase!=='PLAYING' || !findMinionOnBoard(draft,original.instanceId))continue;
    draft.clock.remainingMs[ownerId]+=30_000;
    emitClockUpdated(draft,events);
    const count=2+pick(draft,4);
    const selected:number[]=[];
    let mask=original.grayV2BrideMask??0;
    for(let i=0;i<count;i++){
      if(mask===127)mask=0;
      const pool=[1,2,3,4,5,6,7].filter(n=>(mask&(1<<(n-1)))===0&&!selected.includes(n));
      const mode=take(draft,pool);
      if(mode===undefined)break;
      selected.push(mode);
      mask|=1<<(mode-1);
    }
    // Persist the preselected results through a bounce or phase mid-resolution.
    original.grayV2BrideMask=mask===127?0:mask;
    for(const mode of selected){
      if(draft.phase!=='PLAYING')break;
      switch(mode){
        case 1:
          for(const m of friendly())buffCreature(draft,m,0,4,false,undefined,events);
          break;
        case 2: {
          const candidates=friendly().filter(m=>m.instanceId!==original.instanceId &&
            m.health>0 && m.diveState?.level!=='ABYSSAL');
          const targets=1+pick(draft,4);
          for(let i=0;i<targets&&candidates.length;i++){
            const m=take(draft,candidates)!;
            const turns=1+pick(draft,4);
            phaseCreature(draft,m.instanceId,events,{turns,retryIfBoardFull:true});
            const entry=draft.players[ownerId].phasedOut.find(e=>e.minion.instanceId===m.instanceId);
            if(entry)entry.grayTempoDueTurn=draft.turnNumber+turns;
          }
          break;
        }
        case 3:
          for(const m of friendly())if(!m.keywords.includes('FLYING'))m.keywords.push('FLYING');
          brideRandomCombat(draft,ownerId,events);
          break;
        case 4:
          for(const m of friendly()){
            if(m.tapped)continue;
            setCreatureTapped(draft,ownerId,m,true,events);
            if(!m.tapped)continue; // Untappable etc. do not give rewards.
            const amount=3+pick(draft,2);
            const hero={kind:'HERO',playerId:ownerId} as const;
            healTarget(draft,ownerId,GRAY_BRIDE_ID,hero,amount,events);
            gainArmor(draft,ownerId,hero,amount,events);
          }
          resolveDeaths(draft,events);checkHeroDeath(draft,events);
          break;
        case 5:{
          const current=findMinionOnBoard(draft,original.instanceId)?.minion;
          if(!current)break;
          const attack=current.attack-current.baseAttack-current.tempAttackBonus;
          const health=current.maxHealth-current.baseHealth-current.tempHealthBonus;
          bounceCreature(draft,current.instanceId,events);
          const card=draft.players[ownerId].hand.find(c=>c.instanceId===current.instanceId);
          if(card){card.handAttackBonus=attack+4;card.handHealthBonus=health+4;}
          break;
        }
        case 6:{
          // Bouquet is its own generated-only spell; the original Great Time Chaos is untouched.
          const p=draft.players[ownerId];
          if(p.altars?.every(a=>a!==null))break;
          const instanceId=allocInstanceId(draft);
          if(!placeAltar(p,{instanceId,cardId:BOUQUET,createdToken:true}))break;
          events.push({id:allocEventId(draft),type:'SPELL_CAST',playerId:ownerId,instanceId,cardId:BOUQUET});
          resolveGrayV2(draft,ownerId,getCardDef(BOUQUET),instanceId,undefined,'BOUQUET',events);
          break;
        }
        case 7:{
          const p=draft.players[ownerId],card={instanceId:allocInstanceId(draft),cardId:BRIDE_WORK,createdToken:true as const};
          if(edenBlocksCard(draft,ownerId,card.cardId)){recordPermanentExile(draft,ownerId,card);break;}
          p.hand.push(card);
          events.push({id:allocEventId(draft),type:'CARD_DRAWN',playerId:ownerId,instanceId:card.instanceId,
            cardId:card.cardId,handCount:p.hand.length,deckRemaining:p.deck.length});
          break;
        }
      }
    }
  }
}
