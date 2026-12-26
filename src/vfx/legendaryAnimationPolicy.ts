import {findCardDefView} from '@/engine/cardRegistry';
import type {GameEvent} from '@/engine/events';
import {isGrokCreatureCutscene} from './cardCutscenes';

/** Client-only presentation preference. Never use this in the rules engine or server. */
export function isLegendaryAnimationCard(cardId?:string):boolean {
  return !!cardId&&(isGrokCreatureCutscene(cardId)||findCardDefView(cardId)?.rarity==='LEGENDARY');
}
export function allowLegendaryAnimation(disabled:boolean|undefined,cardId?:string):boolean {
  return !disabled||!isLegendaryAnimationCard(cardId);
}
// A generated-only Legendary creature is a token, not a full cinematic entry.
// Use the actual summon event so a genuine alternate-form transformation or
// summon of a collectible Legendary is not mistaken for a generated token.
export function isGeneratedLegendaryCreature(cardId:string):boolean {
  const card=findCardDefView(cardId);
  return card?.type==='CREATURE'&&card.rarity==='LEGENDARY'&&!card.collectible;
}
export function isLegendaryTokenSummon(event:GameEvent):boolean {
  return event.type==='MINION_SUMMONED'&&event.isToken&&isGeneratedLegendaryCreature(event.cardId);
}
export function allowLegendaryEvent(disabled:boolean|undefined,event:GameEvent):boolean {
  if(isLegendaryTokenSummon(event))return false;
  if(!disabled)return true;
  if(event.type==='TIME_DRAGON_AWAKENED'||event.type==='MONUMENT_VFX')return false;
  return allowLegendaryAnimation(disabled,'cardId' in event?event.cardId:undefined);
}
/** Keep normal hit, death, summon and resource pacing. Only remove special cinematic waits. */
export function legendaryAnimationDelay(disabled:boolean|undefined,event:GameEvent,duration:number):number {
  if(allowLegendaryEvent(disabled,event))return duration;
  switch(event.type){
    case 'SPELL_CAST':case 'FIELD_PLAYED':case 'ABILITY_ACTIVATED':
      return Math.min(duration,240);
    case 'SCHEDULED_SPELL_IMPACT':case 'FROSTWATER_SWORD_STRUCK':case 'INFERNAL_PILLAR_ERUPTED':
    case 'MILLION_YEAR_RESOLVED':case 'MONUMENT_VFX':case 'MIDAS_CASTLE_RESOLVED':case 'KING_MANA_RESOLVED':
    case 'RESTLESS_DEAD_RESOLVED':case 'BLOOD_ARMY_RESOLVED':case 'SKELETON_SWORD_RESOLVED':case 'VAMPIRE_MANOR_RESOLVED':
    case 'NECROPOLIS_ZONE_TRANSFER':case 'SKELETON_ARMY_RESOLVED':case 'MADNESS_INFUSION_RESOLVED':
    case 'FATE_SUN_RESOLVED':case 'SUN_DICE_ROLLED':case 'TIME_DRAGON_AWAKENED':
      return 0;
    default:return duration;
  }
}
