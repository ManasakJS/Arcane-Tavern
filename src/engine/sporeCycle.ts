import {manaCapFor} from './mana';
import {findCardDef,getRandomCollectibleCards} from './cardRegistry';
import {allocInstanceId,emitManaUpdated} from './effects';
import {nextInt,shuffleWithRng} from './rng';
import {type CardInstance,type GameState,type PlayerId} from './types';
import type {GameEvent} from './events';

export const SPORE_HEART_ID='ccr-green-113';
export const SPORE_BLOOM_ID='ccr-green-117';
export const BLOOD_SAPLING_ID='ccr-green-129';

export function greenGraveCreatures(state:GameState,side:PlayerId) {
  return state.players[side].graveyard.filter(c=>{
    const d=findCardDef(c.cardId);
    return d?.type==='CREATURE' && d.colors.length===1 && d.colors[0]==='GREEN' &&
      d.manaCost.generic===0;
  });
}

export function addInfection(hand:CardInstance[],amount:number) {
  for(const card of hand){
    const cap=findCardDef(card.cardId)?.infectionThreshold;
    if(cap)card.infection=Math.min(cap,(card.infection??0)+amount);
  }
}

/** Randomized tie-breaking among subsets with maximum cardinality <= 3 and cost <= 2. */
export function pickSeabedMill(state:GameState,deck:CardInstance[]) {
  const cost=(c:CardInstance)=>findCardDef(c.cardId)?.cost??Infinity;
  const budgetPool=deck.filter(c=>cost(c)<=2);
  const shuffle=shuffleWithRng(budgetPool,state.rngState);state.rngState=shuffle.nextState;
  const pool=shuffle.items;
  const minimum=(rows:CardInstance[],n:number)=>rows.length<n?Infinity:rows.map(cost).sort((a,b)=>a-b).slice(0,n).reduce((a,b)=>a+b,0);
  let count=3;
  while(count>0&&minimum(pool,count)>2)count--;
  let budget=2;
  const chosen:CardInstance[]=[];
  for(let i=0;i<pool.length&&count>0;i++){
    const card=pool[i]!;
    const n=cost(card);
    if(n+minimum(pool.slice(i+1),count-1)>budget)continue;
    chosen.push(card);budget-=n;count--;
  }
  return chosen;
}

export function settleOceanDive(state:GameState,side:PlayerId,mode:string,events:GameEvent[]) {
  if(mode==='ocean-risk'){
    const chance=nextInt(state.rngState,100);state.rngState=chance.nextState;
    if(chance.value>=5)return;
    const cards=getRandomCollectibleCards().filter(c=>c.rarity==='RARE'&&c.color==='WHITE'&&!c.retired);
    const shuffled=shuffleWithRng(cards,state.rngState);state.rngState=shuffled.nextState;
    state.players[side].hand.push(...shuffled.items.slice(0,2).map(c=>({instanceId:allocInstanceId(state),cardId:c.id})));
  }
  const p=state.players[side];
  p.maxManaPool.BLUE=Math.min(manaCapFor(p,'BLUE'),p.maxManaPool.BLUE+1);
  emitManaUpdated(state,side,events);
}
