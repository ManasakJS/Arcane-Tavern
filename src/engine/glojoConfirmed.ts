import {findCardDef} from './cardRegistry';
import {getEffectiveCreatureStats} from './positioning';
import type {CardDefinition,CardInstance,GameState,MinionInstance} from './types';

export const LEVIATHAN_PIECES = [
  'dec11-blue-039', 'dec11-blue-040',
  'dec11-blue-041', 'dec12-blue-leviathan-fin',
] as const;
export const LEVIATHAN_COMBO = 'dec12-blue-leviathan-dance';

/** Consume exactly one of each piece in hand; no discard, death, or graveyard reward. */
export function combineLeviathanHand<T extends CardInstance[]>(hand: T, freshId: () => string): CardInstance[] {
  let current: CardInstance[] = hand;
  for (;;) {
    const indexes = LEVIATHAN_PIECES.map(id=>current.findIndex(card=>card.cardId===id));
    if (indexes.some(i=>i<0)) return current;
    const first=Math.min(...indexes), consumed=new Set(indexes);
    const replacement={cardId:LEVIATHAN_COMBO,instanceId:freshId()};
    current=current.flatMap((card,i)=>i===first?[replacement]:consumed.has(i)?[]:[card]);
  }
}

/** Change the existing creature in place. Keep damage taken and all non-form state. */
export function changeCreatureForm(minion: MinionInstance, from: CardDefinition, to: CardDefinition): boolean {
  if(from.type!=='CREATURE'||to.type!=='CREATURE'||minion.cardId!==from.id||from.id===to.id||to.health==null||to.attack==null) return false;
  const deltaAttack=to.attack-minion.baseAttack;
  const deltaHealth=to.health-minion.baseHealth;
  const previouslyAll=new Set(from.keywords);
  const current=new Set(minion.keywords);
  const newSet=new Set(to.keywords.filter(k=>!previouslyAll.has(k)||current.has(k)));
  minion.keywords=[...new Set([...newSet,...minion.keywords.filter(k=>!previouslyAll.has(k))])];
  minion.cardId=to.id;
  minion.baseAttack=to.attack;
  minion.baseHealth=to.health;
  if(!minion.edenStatsLocked){
    minion.attack+=deltaAttack;
    minion.maxHealth+=deltaHealth;
    minion.health+=deltaHealth;
  }
  return true;
}

export const ERESA_DAY='dec12-purple-eresa-day';
export const ERESA_NIGHT='dec12-purple-eresa-night';

export function syncEresaForms(state:GameState):boolean {
  const next=state.timeOfDay==='DAY' ? ERESA_DAY : ERESA_NIGHT;
  let changed=false;
  for(const owner of ['player','ai'] as const)for(const m of state.players[owner].board){
    if(!m||(m.cardId!==ERESA_DAY&&m.cardId!==ERESA_NIGHT)||m.cardId===next||getEffectiveCreatureStats(state,m).health<=0)continue;
    const from=findCardDef(m.cardId),to=findCardDef(next);
    if(from&&to)changed=changeCreatureForm(m,from,to)||changed;
  }
  return changed;
}

export const LEVIATHAN_ID='dec11-blue-038';
export const LEVIATHAN_CHOICES=[3,5,6,9,10,12] as const;
export function isLeviathanPair(mask:number):boolean {
  return (LEVIATHAN_CHOICES as readonly number[]).includes(mask);
}
export function pickLeviathanPair(hand:CardInstance[]):number {
  const held=new Set(hand.map(c=>c.cardId));
  const indexes=[0,1,2,3].sort((a,b)=>Number(held.has(LEVIATHAN_PIECES[a]!))-Number(held.has(LEVIATHAN_PIECES[b]!)));
  return (1<<indexes[0]!)|(1<<indexes[1]!);
}

export function leviathanQuota(source?: {diveState?:{level:'DEEP'|'ABYSSAL'}}){
 return source?.diveState?.level==='ABYSSAL'?4:source?.diveState?.level==='DEEP'?2:1;
}
export function canUseLeviathanMask(mask:number,source?: {diveState?:{level:'DEEP'|'ABYSSAL'}}){
 return Number.isInteger(mask)&&mask>0&&mask<=15&&[1,2,4,8].filter(n=>mask&n).length===leviathanQuota(source);
}
export function chooseLeviathanMask(hand:CardInstance[],source?:{diveState?:{level:'DEEP'|'ABYSSAL'}}){
 const held=new Set(hand.map(c=>c.cardId));
 const indexes=[0,1,2,3].sort((a,b)=>Number(held.has(LEVIATHAN_PIECES[a]!))-Number(held.has(LEVIATHAN_PIECES[b]!)));
 return indexes.slice(0,leviathanQuota(source)).reduce((mask,i)=>mask|(1<<i),0);
}
