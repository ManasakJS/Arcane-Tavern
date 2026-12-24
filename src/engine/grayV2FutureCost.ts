// Pure price calculation shared by authoritative and projected UI state.
import type {CardDefinition,GameState,PlayerId,ManaColor} from './types';

export type GrayV2DisturbJob={sourceId:string;remaining:number;dueTurn?:number;seed?:number};
const opposite=(p:PlayerId):PlayerId=>p==='player'?'ai':'player';

export function activeGrayV2DisturbJobs(state:GameState,owner:PlayerId):GrayV2DisturbJob[]{
 if(state.activePlayer!==owner)return [];
 return (state.players[opposite(owner)].grayV2DisturbJobs??[]).filter(j=>j.remaining>0&&j.dueTurn===state.turnNumber);
}

/** Derive a stable color per card and armed job. Never advance the authoritative RNG
 * on a price preview; the armed seed remains fixed until the taxed play resolves. */
function chooseColor(seed:number,instanceId:string,printed:readonly ManaColor[]):ManaColor|undefined{
 if(!printed.length)return undefined;
 let h=seed>>>0;
 for(let i=0;i<instanceId.length;i++){h=Math.imul(h^instanceId.charCodeAt(i),16777619)>>>0;}
 return printed[h%printed.length];
}
export function priceGrayV2Disturb(price:CardDefinition,printed:CardDefinition,state:GameState,owner:PlayerId,instanceId:string):CardDefinition{
 const jobs=activeGrayV2DisturbJobs(state,owner);
 if(!jobs.length)return price;
 const pips={...price.manaCost.colored};let generic=price.manaCost.generic;
 const colors=[...new Set(printed.colors)];
 for(const j of jobs){
   const color=chooseColor(j.seed??0,instanceId,colors);
   if(color)pips[color]=(pips[color]??0)+2;else generic+=2;
 }
 return {...price,cost:price.cost+2*jobs.length,manaCost:{...price.manaCost,colored:pips,generic}};
}
