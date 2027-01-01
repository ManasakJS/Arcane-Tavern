/** Public point counter and dynamic creature bonuses. Kept out of the reducer import graph. */
import type { CardDefinition, PlayerState, Keyword } from './types';
export const TOFU_POT_ID = 'tofu-campaign-010';
export const TOFU_KITCHEN_ID = 'tofu-campaign-009';
export const TOFU_CHEF_ID = 'tofu-campaign-007';
const LEGACY_ROWS: Readonly<Record<number,string>> = {
  44:'dec13-eden-001',49:'dec13-eden-003',54:'dec13-eden-013',
  71:'dec11-white-057',77:'dec11-white-060',86:'dec13-eden-022',
  87:'dec13-eden-019',88:'dec13-eden-018',89:'dec13-eden-023',
  90:'dec13-eden-020',91:'dec13-eden-021',92:'dec13-eden-024',
};
export const tofuCardId = (row:number):string => LEGACY_ROWS[row]??'tofu-campaign-'+String(row).padStart(3,'0');
export const isTofuCreatureDef = (def:CardDefinition|undefined) => !!def&&def.type==='CREATURE'&&def.name.includes('เต้าหู้');
export const isHeavenlyKitchenCreature = (def:CardDefinition|undefined) => !!def&&def.type==='CREATURE'&&def.name.includes('ครัวสวรรค์');
export const hasTofuPot = (p:PlayerState):boolean => p.altars?.some(a=>a?.cardId===TOFU_POT_ID)===true;
export const clampTofuPoints = (n:number) => Number.isFinite(n)?Math.max(0,Math.min(120,Math.floor(n))):0;
export const tofuPoints = (p:PlayerState):number => hasTofuPot(p)?clampTofuPoints(p.tofuRestPoints??0):0;
export function changeTofuPoints(p:PlayerState,delta:number):boolean {
  if(!hasTofuPot(p))return false;
  const old=tofuPoints(p);
  if(delta<0&&old < -delta) return false;
  p.tofuRestPoints=clampTofuPoints(old+delta);
  return true;
}
export const TOFU_POINT_COSTS:Readonly<Record<number,number>>={8:60,11:60,28:20,29:20,30:10,51:10,52:30,80:10,82:10,83:10,84:10};
/** The shared +1/+1 or +1/+2 aura does not stack at higher thresholds. */
export function tofuCreatureBonus(p:PlayerState,def:CardDefinition|undefined):{attack:number;health:number;keywords:Keyword[]} {
  const points=tofuPoints(p);
  if(!isTofuCreatureDef(def))return {attack:0,health:0,keywords:[]};
  let attack=points>=20?1:0,health=points>=40?2:points>=20?1:0;
  let keywords:Keyword[]=[];
  if(def?.tofuScaling){
    const bonus=Math.floor(points/def.tofuScaling.interval)*def.tofuScaling.multiplier;
    attack+=bonus;health+=bonus;
  }
  if(points>=80 && def?.tofuCampaignRow===44){health+=2;keywords.push('INFLICT_BLEED');}
  if(points>=80 && def?.tofuCampaignRow===47)keywords.push('REACH');
  if(points>=100){
    if(def?.tofuCampaignRow===71)health++;
    else if(def?.tofuCampaignRow===72)keywords.push('HASTE');
    else if(def?.tofuCampaignRow===73)keywords.push('FIRST_STRIKE');
    else if(def?.tofuCampaignRow===74)keywords.push('FLYING');
    else if(def?.tofuCampaignRow===75)keywords.push('ARMOR_PIERCE');
  }
  return {attack,health,keywords};
}
