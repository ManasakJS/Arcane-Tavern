import {findCardDef} from './cardRegistry';
import {changeCreatureForm} from './glojoConfirmed';
import {getEffectiveCreatureStats} from './positioning';
import {shuffleWithRng} from './rng';
import {recordPermanentExile} from './grayTimeline';
import {allocEventId,addCardToGraveyard,bounceCreature,exileCreature,findMinionOnBoard,removeCreatureFromCombatTracking} from './effects';
import type {GameEvent} from './events';
import type {CardInstance,GameState,PlayerId,PlayerState} from './types';

export const EVANGELINE='dec13-purple-001';
export const EVANGELINE_DAY='dec13-purple-002';
export const VALERIAN_DAY='manor-v2-005';
const MAID='dec12-black-044', EVA_MAID='dec13-purple-003', VALERIAN='dec12-black-086';
export const isEvangeline=(id:string)=>id===EVANGELINE||id===EVANGELINE_DAY;
export const isValerian=(id:string)=>id===VALERIAN||id===VALERIAN_DAY;
export const toVampireBase=(id:string)=>id===EVANGELINE_DAY?EVANGELINE:id===VALERIAN_DAY?VALERIAN:id;
const evaPresent=(p:PlayerState)=>[...p.hand,...p.deck,...p.graveyard,...p.board].some(c=>c&&isEvangeline(c.cardId));
const hasValerian=(p:PlayerState)=>[...p.hand,...p.deck,...p.graveyard,...p.board].some(c=>c&&isValerian(c.cardId));

export function syncEvangelineForms(state:GameState):boolean {
  let changed=false;
  for(const p of Object.values(state.players)) for(const m of p.board) {
    if(!m||(!isEvangeline(m.cardId)&&!isValerian(m.cardId))||getEffectiveCreatureStats(state,m).health<=0)continue;
    const targetId=isValerian(m.cardId)?(state.timeOfDay==='DAY'?VALERIAN_DAY:VALERIAN):(state.timeOfDay==='DAY'?EVANGELINE_DAY:EVANGELINE);
    if(m.cardId===targetId)continue;
    const from=findCardDef(m.cardId), to=findCardDef(targetId);
    if(from&&to)changed=changeCreatureForm(m,from,to)||changed;
  }
  return changed;
}
export function ageEvangelineCosts(p:PlayerState):void {
  if(p.evangelineCostTurns?.length) p.evangelineCostTurns=p.evangelineCostTurns.map(t=>t-1).filter(t=>t>0);
}
const multiply=(p:PlayerState)=>{if(!p.valerianMaidRetired&&evaPresent(p)) (p.evangelineCostTurns??=[]).push(10);};

type Action='HEAD_MAID'|'MAID_MEETING'|'REDUCE_EVA'|'VALERIAN_MEETING'|'VALERIAN_CEMETERY'|'VALERIAN_COFFIN'|'RETIRE_MAID';
export type EvangelineEffect=Action;
const removeOne=(zone:CardInstance[],id:string)=>{
  const index=zone.findIndex(c=>c.cardId===id);
  return index<0?undefined:zone.splice(index,1)[0];
};
const graveRemoval=(s:GameState,owner:PlayerId,cards:CardInstance[],events:GameEvent[])=>{
  if(cards.length)events.push({id:allocEventId(s),type:'GRAVEYARD_UPDATED',playerId:owner,
    count:s.players[owner].graveyard.length,removedCardIds:cards.map(x=>x.cardId)});
};
export function resolveEvangelineEffect(s:GameState,owner:PlayerId,action:Action,events:GameEvent[]):void {
  const p=s.players[owner];
  const touchDeck=()=>{p.hiddenZoneEpoch=(p.hiddenZoneEpoch??0)+1;};
  const shuffleDeck=()=>{const shuffled=shuffleWithRng(p.deck,s.rngState);p.deck=shuffled.items;s.rngState=shuffled.nextState;touchDeck();};
  if(action==='REDUCE_EVA'){if(!p.valerianMaidRetired)p.evangelineMaidDiscount=(p.evangelineMaidDiscount??0)+1;return;}
  if(action==='HEAD_MAID'){
    const removed:CardInstance[]=[];
    for(let i=0;i<2;i++){
      const deck=removeOne(p.deck,EVA_MAID);
      if(deck){p.hand.push(deck);touchDeck();continue;}
      const grave=removeOne(p.graveyard,EVA_MAID);
      if(grave){removed.push(grave);p.hand.push({...grave,handHealthBonus:(grave.handHealthBonus??0)+2});}
    }
    graveRemoval(s,owner,removed,events);
    return;
  }
  if(action==='MAID_MEETING'||action==='RETIRE_MAID'){
    if(action==='RETIRE_MAID'&&!hasValerian(p))return;
    const srcZones=[p.hand,p.deck,p.graveyard];
    srcZones.forEach((zone,i)=>{
      const cards:CardInstance[]=[];
      for(let n=0;n<(action==='MAID_MEETING'?4:Infinity);n++){
        const next=removeOne(zone,MAID);if(!next)break;cards.push(next);
      }
      for(const c of cards)recordPermanentExile(s,owner,c);
      if(i===1&&cards.length)touchDeck();
      if(i===2)graveRemoval(s,owner,cards,events);
    });
    if(action==='RETIRE_MAID'){
      for(const m of [...p.board])if(m?.cardId===MAID)exileCreature(s,m.instanceId,events);
      p.valerianMaidRetired=true;
      delete p.evangelineCostTurns;
      delete p.evangelineMaidDiscount;
    }
    return;
  }
  if(action==='VALERIAN_MEETING'){
    const maid=removeOne(p.hand,MAID);
    if(maid){p.deck.push(maid);shuffleDeck();}
    const val=removeOne(p.deck,VALERIAN);
    if(val){touchDeck();p.hand.push(val);}
  }else if(action==='VALERIAN_CEMETERY'){
    const maid=removeOne(p.deck,MAID);
    if(maid){touchDeck();addCardToGraveyard(s,owner,maid,events,false);}
    const val=removeOne(p.graveyard,VALERIAN);
    if(val){graveRemoval(s,owner,[val],events);p.deck.push(val);shuffleDeck();}
  }else if(action==='VALERIAN_COFFIN'){
    const maid=p.board.find(m=>m?.cardId===MAID);
    if(maid)bounceCreature(s,maid.instanceId,events);
    const val=p.board.find(m=>m?.cardId===VALERIAN);
    if(val){
      const found=findMinionOnBoard(s,val.instanceId);
      if(found){
        p.board[found.index]=null;
        removeCreatureFromCombatTracking(s,val.instanceId);
        p.deck.push({cardId:VALERIAN,instanceId:val.instanceId,
          ...(val.fixedManaPip&&{fixedManaPip:val.fixedManaPip}),
          coloredManaDiscount:{...val.coloredManaDiscount,BLACK:(val.coloredManaDiscount?.BLACK??0)-10}});
        shuffleDeck();
        events.push({id:allocEventId(s),type:'CREATURE_LEFT_BOARD',ownerId:owner,
          instanceId:val.instanceId,cardId:val.cardId,destination:'DECK_SHUFFLE'});
      }
    }
  }
  multiply(p);
}
