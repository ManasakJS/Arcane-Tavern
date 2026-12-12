import {getEffectiveCreatureStats} from './positioning';
import type {GameState,MinionInstance} from './types';

export const SKELETON_KING_ID='dec12-black-032';
const oldForms=new Set([SKELETON_KING_ID,'dec12-black-3201','dec12-black-3202']);
type Stats={attack:number;health:number;maxHealth:number};

// A snapshot belongs only to the current mutable engine draft, never to the
// persisted/projected state. Later overkill hits cannot overwrite the first.
const lethalSnapshots=new WeakMap<MinionInstance,Stats>();

export function skeletonStatsBeforeChange(s:GameState,m:MinionInstance):Stats|undefined {
  if(!oldForms.has(m.cardId)) return;
  const {attack,health,maxHealth}=getEffectiveCreatureStats(s,m);
  if(health<=0)return;
  lethalSnapshots.delete(m);
  return {attack,health,maxHealth};
}

export function rememberSkeletonLethalChange(s:GameState,m:MinionInstance,before?:Stats):void {
  if(before && getEffectiveCreatureStats(s,m).health<=0 && !lethalSnapshots.has(m))
    lethalSnapshots.set(m,before);
}

export function skeletonRebirth(s:GameState,m:MinionInstance):Stats|undefined {
  if(!oldForms.has(m.cardId))return;
  const current=getEffectiveCreatureStats(s,m);
  const before=current.health>0?current:lethalSnapshots.get(m);
  if(!before||before.attack<4||before.health<=4)return;
  return {attack:before.attack-4,health:before.health-4,maxHealth:before.maxHealth};
}
