import type { CardInstance, PlayerState } from './types';
import { MIDAS_QUEEN_ID } from './midasCampaignRules';

/** X pays down with yellow mana; Y is the independent 0–40 card-effect band. */
export interface QueenCostBands { x:number;y:number;paid:number;delta:number }
type CostCard=Pick<CardInstance,'coloredManaDiscount'|'grayV2CostShift'|'midasCoatingCost'|'monumentYellowDiscount'> & {instanceId?:string};
export function queenCostDelta(card:CostCard):number{
  return (card.midasCoatingCost??0)+(card.grayV2CostShift??0)-(card.coloredManaDiscount?.YELLOW??0)-(card.monumentYellowDiscount??0);
}
export function advanceQueenBands(bands:QueenCostBands,paid:number,delta:number):QueenCostBands{
  let x=Math.max(0,bands.x-Math.max(0,paid-bands.paid)),y=bands.y;
  const change=delta-bands.delta;
  if(change<0)y=Math.max(0,y+change);
  else if(change>0){const fill=Math.min(40-y,change);y+=fill;x+=change-fill;}
  return {x,y,paid,delta};
}
export function queenBands(card:CostCard,owner?:PlayerState):QueenCostBands{
  const paid=Math.max(0,owner?.midasYellowManaPaid??0);
  const old=card.instanceId&&owner?.midasQueenCostBands?.[card.instanceId];
  return advanceQueenBands(old||{x:120,y:40,paid:0,delta:0},paid,queenCostDelta(card));
}
/** Checkpoint only live Queen instances. Getter is pure for validation and both UI clients. */
export function checkpointQueenBands(owner:PlayerState):void{
  const cards=[...owner.hand,...owner.deck,...owner.graveyard];
  for(const c of cards)if(c.cardId===MIDAS_QUEEN_ID){
    owner.midasQueenCostBands??={};
    owner.midasQueenCostBands[c.instanceId]=queenBands(c,owner);
  }
}
