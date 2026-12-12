import pvePlans from '../data/pve-npc-decks.json';
import plans from '../data/bot-preset-plans.json';
import { findCardDefView as findCardDef } from './cardRegistry';
import { getBoardMinions, getFreeBoardSlots } from './positioning';
import { canAffordManaCost, getMinimumX, withInstanceManaCost } from './mana';
import type { CardDefinition, CardEffect, GameState, MinionInstance } from './types';

type Style = 'wide'|'armor'|'heal'|'wet'|'grave'|'sacrifice'|'tempo'|'burn'|'ramp'|'guard'|'bleed'|'poison'|'manor';
interface PresetBotPlan {
  styles: ReadonlyArray<Style>;
  keyCards: readonly string[];
  roster: string;
}

const registry: Readonly<Record<string,PresetBotPlan>> = plans as Record<string,PresetBotPlan>;
const pveRegistry = new Map(pvePlans.map((npc) => ['pve-' + npc.id, {
  styles: npc.styles as Style[],
  keyCards: npc.keyCards,
  roster: npc.id,
} satisfies PresetBotPlan]));
export function getPresetBotPlan(id:string):PresetBotPlan|undefined {
  if(id.startsWith('pve-')) return pveRegistry.get(id);
  const key=id==='gray_chrono_deck'?'yg_chronomech':id;
  return Object.prototype.hasOwnProperty.call(registry,key)?registry[key]:undefined;
}

function applies(e: CardEffect, status:string):boolean {
  return e.type==='APPLY_STATUS'&&e.status===status;
}

/** Additional priorities only; the main scorer owns legality, survival, and lethal. */
export function presetPlayAdjustment(state:GameState,def:CardDefinition,instanceId:string):number {
  const own=state.players.ai, enemy=state.players.player;
  const plan=getPresetBotPlan(own.deckId);
  if(!plan)return 0;
  const has=(style:Style)=>plan.styles.includes(style);
  const allies=getBoardMinions(own), enemies=getBoardMinions(enemy);
  const space=getFreeBoardSlots(own).length;
  const primeWet=enemies.filter(m=>m.statuses.wet>=2).length;
  const blueSwords=own.graveyard.filter(c=>c.cardId==='dec12-blue-021').length;
  const fx=def.effects;
  const key=plan.keyCards.includes(def.id);
  const closeToDeath=own.hero.hp+own.hero.armor<=8;
  let bonus=key?1.5:0;
  const affordableOtherAlly=()=>space>0&&own.hand.some(c=>{
    if(c.instanceId===instanceId)return false;
    const printed=findCardDef(c.cardId);
    if(!printed||printed.type!=='CREATURE')return false;
    const current=withInstanceManaCost(printed,c,state,'ai');
    return canAffordManaCost(own.manaPool,current.manaCost,getMinimumX(current.manaCost));
  });

  // Spend wide buffs after developing more bodies, or now if a large team is already ready.
  if(fx.some(e=>e.type==='BUFF_ALL_FRIENDLY')){
    if(has('wide')&&allies.length===1&&affordableOtherAlly()&&!closeToDeath)return -24;
    bonus+=Math.min(12,Math.max(0,allies.length-1)*2.5);
  }
  // Preparation and payoff are not interchangeable.
  if(has('wet')){
    const snowMage=allies.some(m=>m.cardId==='dec11-blue-015');
    const wetSetup=fx.some(e=>applies(e,'wet')||e.type==='WATER_KNIFE_VOLLEY');
    const freeze=fx.some(e=>applies(e,'freeze'));
    if(wetSetup&&enemies.some(m=>presetWetTargetGain(state,m,1)>0))bonus+=snowMage?8:4;
    if(wetSetup&&enemies.length&&enemies.every(m=>presetWetTargetGain(state,m,1)<=0))bonus-=snowMage?10:3;
    if(freeze)bonus+=primeWet?Math.min(12,primeWet*4):enemy.hero.hp<8?0:-2;
    if(def.id==='dec11-blue-015'&&plan.styles.includes('sacrifice')) bonus+=primeWet?5:2;
    if(snowMage&&primeWet&&fx.some(e=>e.type==='SACRIFICE_FRIENDLY_FOR'))bonus+=11;
  }
  if(def.id==='dec12-blue-023'||def.id==='dec12-blue-022'){
    if(!enemies.length)return -50;
    const speed=fx.find(e=>e.type==='WATER_SWORD_SPEED');
    const available=speed?own.graveyard.filter(c=>c.cardId===speed.cardId||c.cardId===speed.knifeCardId).length:blueSwords;
    if(speed&&available<2&&!closeToDeath)return -23;
    bonus+=Math.min(9,available*1.5);
  }
  if(has('bleed')||has('poison')){
    const status=has('bleed')?'bleeding':'poison';
    const primed=enemies.filter(m=>m.statuses[status]>0).length;
    if(enemies.length&&fx.some(e=>applies(e,status)))bonus+=primed<enemies.length?4:1;
    if(fx.some(e=>e.type==='REDUCE_ATTACK'&&e.target==='BLEEDING_ENEMIES'))bonus+=primed?Math.min(9,primed*3):-19;
    if(def.id==='glo-clr-grn-03')bonus+=Math.min(9,primed*3);
  }
  if(has('grave')||has('sacrifice')){
    if(fx.some(e=>e.type==='SACRIFICE_FRIENDLY_FOR')){
      if(allies.length===1&&!closeToDeath&&!allies.some(m=>findCardDef(m.cardId)?.finalTrigger?.length))bonus-=12;
      else if(allies.some(m=>Boolean(findCardDef(m.cardId)?.finalTrigger?.length)))bonus+=4;
    }
    if(fx.some(e=>e.type==='FILL_BOARD_FROM_GRAVE_COST'))bonus+=space>=3?8:-20;
    if(fx.some(e=>e.type==='SKELETON_QUEEN_CALL')&&space>=3)bonus+=5;
  }
  if(has('manor')){
    if(def.id==='dec12-black-050'&&own.field?.cardId!=='dec12-black-051'&&
       !own.hand.some(c=>c.cardId==='dec12-black-051'))bonus+=6;
    if(def.id==='dec12-black-051'&&space>=2&&!closeToDeath)bonus+=7;
    if(def.id==='dec12-black-052')bonus+=space>=2?4:-10;
    if(def.id==='dec12-black-074'&&!allies.some(m=>m.cardId==='dec12-black-044'&&!m.tapped))bonus-=24;
  }
  if(has('ramp')&&state.roundNumber<=5&&fx.some(e=>e.type==='GAIN_COLOR_MANA'||e.type==='GAIN_MAX_MANA'||
    (e.type==='MODIFY_COLOR_MAX_MANA'&&e.amount>0)))bonus+=5;
  if((has('armor')||has('guard'))&&enemies.length>allies.length&&def.type==='CREATURE'&&
    (def.keywords.includes('WALL')||def.keywords.includes('REACH')))bonus+=3;
  if(has('tempo')&&def.type==='CREATURE'&&def.keywords.includes('HASTE')&&state.turnStep==='MAIN_1')bonus+=2.5;
  if(has('burn')&&fx.some(e=>applies(e,'burn'))&&enemies.some(m=>m.statuses.burn>0))bonus+=3;
  if(has('heal')&&own.hero.maxHp-own.hero.hp>=4&&fx.some(e=>e.type==='HEAL_HERO'))bonus+=4;
  return Math.max(-45,Math.min(16,bonus));
}

/** Wet reaches its payoff at two stacks in Snow Mage lines. Spread additional
 * applications to a new creature once one is primed; prioritize crossing the
 * threshold rather than adding cosmetic stacks to an already frozen creature.
 */
export function presetWetTargetGain(state:GameState, target:MinionInstance, stacks:number):number {
  const plan=getPresetBotPlan(state.players.ai.deckId);
  if (!plan?.styles.includes('wet')) return 0;
  if (target.statuses.freeze>0 || target.statuses.innateFreeze) return -1;
  const current=target.statuses.wet;
  if (current>=2) return 0;
  return current+stacks>=2?2:1;
}

/** Actual sacrifice payoff, not just low ATK/HP. Only public enemy statuses are considered. */
export function presetSacrificeBonus(state:GameState,minion:MinionInstance):number {
  const plan=getPresetBotPlan(state.players.ai.deckId);
  if(!plan?.styles.includes('sacrifice'))return 0;
  const enemy=getBoardMinions(state.players.player);
  if(minion.cardId==='dec11-blue-015'&&plan.styles.includes('wet')){
    const ready=enemy.filter(m=>m.statuses.wet>=2&&!m.statuses.freeze).length;
    return ready?Math.min(24,12+ready*4):-13;
  }
  if(minion.cardId==='dec12-black-053'&&plan.styles.includes('heal'))return 5;
  if((minion.cardId==='dec12-black-012'||minion.cardId==='dec12-black-027')&&
    plan.styles.includes('grave')&&getFreeBoardSlots(state.players.ai).length>=1)return 5;
  return 0;
}
