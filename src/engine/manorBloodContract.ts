import {gbrRedHeroHpLoss} from './redGbr';
import type {GameEvent} from './events';
import type {GameState,PlayerId} from './types';
export const BLOOD_CONTRACT='manor-v2-009';
/** A public turn-stamped counter: no stored fraction or trigger count carries into another global turn. */
export function recordManorBloodLoss(s:GameState,side:PlayerId,actualLoss:number,events:GameEvent[]){
 gbrRedHeroHpLoss(s,side,actualLoss,events);
 const p=s.players[side];
 if(!p.manorBloodContract||actualLoss<=0)return;
 if(p.manorBloodLossTurn!==s.turnNumber){p.manorBloodLossTurn=s.turnNumber;p.manorBloodGainTriggers=0;p.manorBloodLossRemainder=0;}
 const used=p.manorBloodGainTriggers??0;if(used>=2)return;
 const total=(p.manorBloodLossRemainder??0)+actualLoss;
 const triggers=Math.min(2-used,Math.floor(total/4));
 p.manorBloodGainTriggers=used+triggers;
 p.manorBloodLossRemainder=p.manorBloodGainTriggers>=2?0:total%4;
 if(triggers){const amount=2*triggers;p.resources.BLACK+=amount;events.push({id:'e'+s.nextEventNum++,type:'RESOURCE_GAINED',playerId:side,color:'BLACK',amount,newTotal:p.resources.BLACK,sourceCardId:BLOOD_CONTRACT});}
}
