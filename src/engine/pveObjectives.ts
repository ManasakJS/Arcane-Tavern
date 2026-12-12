import { getCardDef } from './cardRegistry';
import { allocEventId, allocInstanceId, placeMinionInSlot } from './effects';
import type { GameEvent } from './events';
import { getPveObjectiveSpec } from './pveObjectiveCatalog';
import type { GameState, PlayerId, PveObjectiveState } from './types';

export { getPveObjectiveSpec } from './pveObjectiveCatalog';

type Transition={state:GameState;events:GameEvent[]};
const spawnSlots = [3,1,5] as const;
const INCOMPLETE = 'ชนะ NPC แล้ว แต่ภารกิจยังไม่ครบ จึงยังไม่ผ่าน Episode';

export function installPveObjective(state:GameState,id:string,events:GameEvent[]):void {
  const spec=getPveObjectiveSpec(id);
  if(!spec)throw new Error(`No objective for PvE episode ${id}`);
  const {kind,label,description,goal,deadline}=spec;
  const objective:PveObjectiveState={id,kind,label,description,goal,progress:0,elapsedAiTurns:0,status:'ACTIVE',...(deadline!==undefined&&{deadline})};
  if(spec.unit){
    const owner:PlayerId=kind==='defeat'?'ai':'player';
    const ids=spawnSlots.slice(0,spec.unit.count??1).map((slot)=>{
      const instanceId=allocInstanceId(state);
      placeMinionInSlot(state,owner,getCardDef(spec.unit!.cardId),instanceId,slot,{isToken:true},events);
      return instanceId;
    });
    if(kind==='defeat')objective.targetId=ids[0];
    else {
      objective.protectedId=ids[0];
      objective.protectedIds=ids;
    }
  }
  if(spec.startsWithEnemy){
    placeMinionInSlot(state,'ai',getCardDef(spec.startsWithEnemy),allocInstanceId(state),3,{isToken:true},events);
  }
  if(spec.meteor){
    state.players.ai.pendingMeteors=[{
      dueTurn:spec.meteor,amount:10,cardId:'meteor_cataclysm',sourceInstanceId:`pve-meteor-${id}`,
    }];
  }
  state.pveObjective=objective;
}

function loseObjective(out:Transition, objective:PveObjectiveState, detail:string):void {
  const {state,events}=out;
  const winner='AI_WIN';
  state.pveObjective={...objective,status:'LOST',resultDetail:detail};
  state.phase='GAME_OVER';
  state.winner=winner;
  state.endReason='PVE_OBJECTIVE';
  delete state.pendingDrawHandChoice;
  delete state.pendingBoardKeepChoice;
  state.combat=null;
  state.clock.activeClockPlayer=null;
  // Objective failures are terminal, but objective success alone never is.
  const oldEnd=events.findIndex(event=>event.type==='GAME_OVER');
  if(oldEnd!==-1)events.splice(oldEnd,1);
  events.push({id:allocEventId(state),type:'GAME_OVER',winner,reason:'PVE_OBJECTIVE',turnNumber:state.turnNumber});
}

export function advancePveObjective(before:GameState,out:Transition):Transition {
  const old=before.pveObjective;
  if(!old||old.status!=='ACTIVE'||out.state===before)return out;
  const {state,events}=out;
  const spec=getPveObjectiveSpec(old.id);
  if(!spec)return out;

  const hasTurnStart=(activePlayer:PlayerId)=>
    before.phase==='PLAYING'&&before.activePlayer!==activePlayer&&events.some(e=>e.type==='TURN_STARTED'&&e.activePlayer===activePlayer);
  const aiDone=hasTurnStart('player');
  const humanDone=hasTurnStart('ai');
  const objective:PveObjectiveState={...old,elapsedAiTurns:old.elapsedAiTurns+(aiDone?1:0)};

  if(state.phase==='GAME_OVER'&&state.winner!=='PLAYER_WIN'){
    state.pveObjective={...objective,status:'LOST'};
    return out;
  }

  const duelWon=state.phase==='GAME_OVER'&&state.winner==='PLAYER_WIN';
  const loseOrIncomplete=(detail:string)=>{
    if(duelWon) state.pveObjective={...objective,status:'LOST',resultDetail:INCOMPLETE};
    else loseObjective(out,objective,detail);
    return out;
  };
  if(state.phase!=='PLAYING'&&!duelWon)return out;

  // Progress latches when the quest goal is met, but stays ACTIVE until
  // the normal rules declare a winner. No quest auto-wins a match.
  if(objective.progress<objective.goal&&spec.kind==='escort'){
    const protectedStay=old.protectedIds?.every(id=>state.players.player.board.some(m=>m?.instanceId===id))??false;
    if(!protectedStay)return loseOrIncomplete('ยูนิตที่ต้องคุ้มกันออกจากสนาม');
  }
  if(objective.progress<objective.goal) {
    switch(spec.kind){
      case 'survive':
      case 'escort':
        objective.progress=Math.min(objective.goal,objective.elapsedAiTurns);
        break;
      case 'defeat': {
        const id=objective.targetId;
        const enemies=state.players.ai;
        const stillPresent=enemies.board.some(m=>m?.instanceId===id)||
          enemies.phasedOut.some(entry=>entry.minion.instanceId===id)||
          enemies.hand.some(card=>card.instanceId===id)||enemies.deck.some(card=>card.instanceId===id);
        if(id&&!stillPresent)objective.progress=1;
        else if(objective.deadline&&objective.elapsedAiTurns>=objective.deadline){
          return loseOrIncomplete('เป้าหมายยังอยู่บนสนามเมื่อหมดเวลาภารกิจ');
        }
        break;
      }
      case 'hold':
        if(spec.blocks){
          const flankIds=new Set([before.players.player.board[0]?.instanceId,before.players.player.board[6]?.instanceId]);
          objective.progress+=events.filter(e=>e.type==='BLOCKERS_CONFIRMED'&&e.defendingPlayer==='player'&&
            Object.values(e.blockers).some(ids=>ids.some(id=>flankIds.has(id)))).length;
        }else if(humanDone&&spec.slots?.every(lane=>lane.some(i=>!!state.players.player.board[i])))objective.progress++;
        break;
      case 'duel': break;
    }
  }
  objective.progress=Math.min(objective.progress,objective.goal);
  if(duelWon){
    const clear=spec.kind==='duel'||objective.progress>=objective.goal;
    state.pveObjective={...objective,status:clear?'WON':'LOST',
      ...(clear?{progress:objective.goal}:{resultDetail:INCOMPLETE})};
  }else if(objective.progress!==old.progress||objective.elapsedAiTurns!==old.elapsedAiTurns)state.pveObjective=objective;
  return out;
}
