import { findCardDef } from './cardRegistry';
import { allocInstanceId, exileCreature, placeMinionInSlot } from './effects';
import type { GameEvent } from './events';
import { getBoardMinions, getEffectiveCreatureStats, isBoardSlotAvailable, isCenterSlot } from './positioning';
import type { GameState, PlayerId } from './types';

const id=(row:number)=>'dec12-gray-'+String(row).padStart(3,'0');
const trainingTurns=12;
const slotParts=[37,38,38,39,38,38,40].map(id);
const conversions:ReadonlyMap<string,string>=new Map([[37,41],[38,42],[39,43],[40,44]].map(([part,giant])=>[id(part),id(giant)]));

export function getGrayTrainDueTurn(cardId:string, currentTurn:number):number|undefined {
  return conversions.has(cardId) ? currentTurn+trainingTurns : undefined;
}

/** The seven fixed designations are intentional; blocked slots do not consume alternate space. */
export function summonGrayTrain(draft:GameState, owner:PlayerId, events:GameEvent[]):void {
  const p=draft.players[owner];
  for(const [slot,cardId] of slotParts.entries()){
    if(!isBoardSlotAvailable(p,slot))continue;
    const part=findCardDef(cardId);
    if(part)placeMinionInSlot(draft,owner,part,allocInstanceId(draft),slot,{isToken:true},events);
  }
}

/** Global turn boundaries count both sides. Exile the original and create a fresh token in its lane. */
export function advanceGrayTrain(draft:GameState,events:GameEvent[]):void {
  for(const owner of ['player','ai'] as const){
    const p=draft.players[owner];
    for(const part of getBoardMinions(p)){
      if(part.grayTrainDueTurn===undefined||part.grayTrainDueTurn>draft.turnNumber||getEffectiveCreatureStats(draft,part).health<=0)continue;
      const giantId=conversions.get(part.cardId);
      if(!giantId)continue;
      const giant=findCardDef(giantId);
      const slot=part.slotIndex;
      // A live part already owns this slot; a currently locked Center must not lose it.
      if(!giant || (isCenterSlot(slot)&&p.centerLockedThroughTurn!==undefined))continue;
      exileCreature(draft,part.instanceId,events);
      placeMinionInSlot(draft,owner,giant,allocInstanceId(draft),slot,{isToken:true},events);
    }
  }
}
