import {getCardDef} from './cardRegistry';
import {placeMinionInSlot} from './effects';
import type {CardDefinition,GameState} from './types';

/** Seed legal conditions for the actual reducer, not a shortcut around card costs. */
export function prepareManorV2Practice(s:GameState,card:CardDefinition){
 const id=card.id,p=s.players.player,e=s.players.ai;
 const inst=(cardId:string)=>({cardId,instanceId:'v2-practice-'+s.nextInstanceNum++});
 const place=(side:'player'|'ai',cardId:string,slot:number)=>{
   const c=inst(cardId),m=placeMinionInSlot(s,side,getCardDef(cardId),c.instanceId,slot);
   m.summoningSickness=false;return m;
 };
 if(id==='black-v2-116'){s.timeOfDay='DAY';place('player','black-v2-105',0);}
 if(id==='black-v2-157'){p.graveyard.push(inst('ccr-black-018'),inst('dec12-black-043'));p.board[2]=null;}
 if(id==='black-v2-129')p.hand.push(inst('dec12-black-043'),inst('ccr-black-018'));
 if(id==='black-v2-152')p.graveyard.push(inst('dec12-black-002'),inst('ccr-black-018'));
 if(id==='black-v2-126')for(let i=0;i<5;i++)e.graveyard.push(inst('ccr-black-018'));
 if(id==='black-v2-118')p.deck.unshift(inst('ccr-black-022'),inst('ccr-black-063'));
 if(id==='manor-v2-028'||id==='dec12-black-079'){s.timeOfDay='DAY';place('player','manor-v2-005',0);}
 if(id==='dec13-purple-008'){s.timeOfDay='DAY';place('player','dec13-purple-002',0);}
 if(id==='manor-v2-029')place('ai','dec12-black-043',0);
 if(id==='manor-v2-039'||id==='manor-v2-055')p.field={...inst('dec12-black-051'),ownerId:'player',biome:'STONE',tapped:false,activatedUsedThisTurn:false};
 if(id==='manor-v2-050')place('player','dec12-black-044',0);
 if(id==='dec12-black-075')p.hand.push(inst('dec12-black-044'));
 if(id==='manor-v2-038')p.graveyard.push(inst('glo-yel-001'),inst('glo-yel-001'),inst('glo-yel-001'));
 if(id==='manor-v2-010'){p.manorBloodContract=true;p.hero.manorBloodContract=true;p.resources.BLACK=5;p.manaPool.BLACK=Math.max(p.manaPool.BLACK,5);e.hero.statuses.bloodMark=3;}
 if(id==='manor-v2-032')p.deck.unshift(inst('dec12-black-044'));
 if(id==='manor-v2-020'||id==='manor-v2-021')p.graveyard.push(inst('ccr-black-018'),inst('ccr-black-042'));
 if(id==='black-v2-128'||id==='manor-v2-055'){
   if(id==='black-v2-128')p.graveyard.push(inst('ccr-black-042'),inst('ccr-black-035'));
   const attackers=Array.from({length:4},(_,i)=>place('ai','ccr-black-018',i));
   for(const m of attackers)m.tapped=true;
   s.activePlayer='ai';s.turnStep='COMBAT_TRICKS';
   s.combat={attackingPlayer:'ai',defendingPlayer:'player',attackers:attackers.map(m=>m.instanceId),blockers:{},blockedSnapshot:{},priorityPlayer:'player',tricksPassedBy:[]};
 }
 if(id==='manor-v2-022')p.manaPool.BLACK=Math.max(p.manaPool.BLACK,15);
 if(id==='dec12-black-081')p.manaPool.BLACK=Math.max(p.manaPool.BLACK,5);
 if(card.id==='manor-v2-009'&&card.startOfGameContract){p.manorBloodContract=true;p.hero.manorBloodContract=true;p.resources.BLACK=4;}
}
