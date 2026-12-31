import pvePlans from '../data/pve-npc-decks.json';
import plans from '../data/bot-preset-plans.json';
import { findCardDefView as findCardDef } from './cardRegistry';
import { FROST_BLADE_IDS, FROST_COMBO_PARTS } from './frostWave';
import { canAttackCreature } from './validation';
import { getEffectiveCreatureStats, getBoardMinions, getFreeBoardSlots } from './positioning';
import { spendManaAutoTap, canAffordManaCost, getMinimumX, withInstanceManaCost } from './mana';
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

const SYMMETRIC_WIPE_IDS = new Set([
  'dec13-purple-017', // หลุมดำ
  'core-white-v2-157', // กวาดล้างบาปแห่งวิหารศักดิ์สิทธิ์
  'dec12-gray-052', // ลมหายใจมังกรกาลเวลา
  'gray-v2-149', // พาออกนอกกระแสเวลา
  'gbr-v2-red-109', // การหลอมละลายครั้งสุดท้าย
]);

const ENEMY_SWEEPER_IDS = new Set([
  'core-white-v2-128', // วันสิ้นสุดแห่งผู้รุกราน
  'glo-pdf-yel-barrage', // แนวกองกำลังเครื่องยิงหิน
  'gbr-v2-red-132', // เสาเพลิงโลกันต์ 14 ต้น
]);

const BOARD_FLOOD_WINCON_IDS = new Set([
  'ccr-yellow-126', // พระราชโองการระดมพล
  'dec13-green-014', // ราชันราชสีห์
  'gbr-v2-red-112', // กองทัพแห่งบัลลังก์หลอมเหลว
  'black-v2-157', // สัมภเวสีคืนชีพ
  'dec12-black-036', // กองทัพโครงกระดูก
  'ccr-green-116', // ราชันอสูรคำราม
]);

/**
 * Deck-agnostic Constructed Win-Condition piloting discipline (strictly public info + own hand).
 * Guides Ramp priority, Engine Field deployment, Board Wipe restraint, and Finisher timing
 * across all 76 upgraded presets, PvE Campaign decks, and Custom Decks.
 */
function winConditionPlayAdjustment(
  state: GameState,
  def: CardDefinition,
  allies: MinionInstance[],
  enemies: MinionInstance[],
  space: number,
  closeToDeath: boolean,
): number {
  const own = state.players.ai;
  const totalMaxMana = Object.values(own.maxManaPool).reduce((s, n) => s + Math.max(0, n ?? 0), 0);
  let adj = 0;

  // 1) Mana Ramp priority while climbing toward high-cost Win-Conditions
  const rampEffect = def.effects.find(
    (e) =>
      (e.type === 'MODIFY_COLOR_MAX_MANA' && e.amount > 0) ||
      e.type === 'GAIN_MAX_MANA' ||
      e.type === 'GAIN_COLOR_MANA' ||
      e.type === 'BLUE_CAP',
  );
  if (
    !closeToDeath &&
    totalMaxMana < 16 &&
    (rampEffect ||
      def.id === 'gbr-v2-red-036' ||
      def.id === 'dec13-midas-017' ||
      def.id === 'million-year-026')
  ) {
    if (def.id === 'dec11-blue-019' || def.id === 'dec13-midas-048') adj += 10;
    else if (def.id === 'ccr-blue-138' || def.id === 'ccr-blue-128' || def.id === 'dec11-blue-018') adj += 8;
    else adj += state.roundNumber <= 6 ? 6 : 3;
  }

  // 2) Engine Field priority (and protect active Legendary Fields from being downgraded!)
  if (def.type === 'FIELD' && def.id !== 'gbr-v2-red-136') {
    const activeFieldDef = own.field ? findCardDef(own.field.cardId) : undefined;
    if (!own.field && !closeToDeath && (def.rarity === 'LEGENDARY' || def.rarity === 'EPIC')) {
      adj += def.rarity === 'LEGENDARY' ? 7 : 5;
    } else if (activeFieldDef?.rarity === 'LEGENDARY' && def.rarity !== 'LEGENDARY') {
      adj -= 24;
    }
  }

  // 3) Board Wipe & Sweeper restraint (never waste wipes on empty/winning boards)
  if (SYMMETRIC_WIPE_IDS.has(def.id)) {
    if (enemies.length === 0) return -45;
    const enemyPower = enemies.reduce((s, m) => s + Math.max(0, getEffectiveCreatureStats(state, m).attack), 0);
    const allyPower = allies.reduce((s, m) => s + Math.max(0, getEffectiveCreatureStats(state, m).attack), 0);
    if (allies.length >= enemies.length + 2 && allyPower > enemyPower + 4 && !closeToDeath) {
      return -45;
    }
    if (enemies.length >= 2 && (enemies.length > allies.length || enemyPower > allyPower + 3)) {
      adj += 10;
    }
  } else if (ENEMY_SWEEPER_IDS.has(def.id)) {
    if (enemies.length === 0) return -45;
    if (enemies.length >= 2) adj += 9;
  }

  // 4) Signature Win-Con timing
  if (def.id === 'dec11-white-052') adj += 24; // Eden Edict (HP < 15: heal 30 + -6 cost all White!)
  if (def.id === 'dec11-blue-058') {
    // Half-Mass Strike: deadly with high-HP Iceberg Titan / Tortoise / Archmage
    const maxAllyHp = allies.reduce((best, m) => Math.max(best, getEffectiveCreatureStats(state, m).health), 0);
    if (!enemies.length) return -45;
    if (maxAllyHp >= 12) adj += 12;
    else if (maxAllyHp < 6 && !closeToDeath) adj -= 18;
  }
  if (def.id === 'dec13-eden-017') {
    // Farewell Tofu: wait until enough Tofu accumulated to gain meaningful Max HP
    const tofuCount =
      allies.filter((m) => findCardDef(m.cardId)?.name.includes('เต้าหู้')).length +
      own.graveyard.filter((c) => findCardDef(c.cardId)?.name.includes('เต้าหู้')).length +
      own.hand.filter((c) => findCardDef(c.cardId)?.name.includes('เต้าหู้')).length;
    if (tofuCount < 3 && !closeToDeath) return -28;
    if (tofuCount >= 5) adj += 10;
  }
  if (BOARD_FLOOD_WINCON_IDS.has(def.id)) {
    if (space >= 3) adj += 10;
    else if (space === 0 && def.id !== 'ccr-yellow-126') adj -= 18;
  }

  return adj;
}

/** Additional priorities only; the main scorer owns legality, survival, and lethal. */
export function presetPlayAdjustment(state:GameState,def:CardDefinition,instanceId:string):number {
  const own=state.players.ai, enemy=state.players.player;
  const allies=getBoardMinions(own), enemies=getBoardMinions(enemy);
  const space=getFreeBoardSlots(own).length;
  const closeToDeath=own.hero.hp+own.hero.armor<=8;
  const winConAdj = winConditionPlayAdjustment(state, def, allies, enemies, space, closeToDeath);
  const plan=getPresetBotPlan(own.deckId);
  if(!plan)return Math.max(-45, Math.min(24, winConAdj));
  const has=(style:Style)=>plan.styles.includes(style);
  const primeWet=enemies.filter(m=>m.statuses.wet>=2).length;
  const blueSwords=own.graveyard.filter(c=>c.cardId==='dec12-blue-021').length;
  const fx=def.effects;
  const key=plan.keyCards.includes(def.id);
  const combo=comboBonus(state,def,allies,enemies,space);
  if(combo<=-100)return combo;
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
  if(def.id==='dec12-blue-022'){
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
  return Math.max(-45,Math.min(24,bonus+winConAdj))+combo;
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
  switch(state.players.ai.deckId){
    case 'variant_white_black_legacy':
      if(minion.cardId==='dec11-white-062'&&state.players.ai.hand.some(c=>c.cardId==='dec11-white-063'))return 25;
      if(minion.cardId==='dec13-eden-036')return 18;
      break;
    case 'variant_black_green_wake':
      if(minion.cardId==='glo-grn-020')return -18;
      if(minion.cardId==='ex-multi-012')return 22;
      if(minion.cardId==='glo-grn-016')return 8;
      break;
    case 'variant_black_red_brand':
      if(minion.cardId==='shadow_reaper'&&enemy.length>=2)return 24;
      if(minion.cardId==='red-rework-fire-scorpion'&&enemy.length)return 12;
      break;
  }
  if(minion.cardId==='dec11-blue-015'&&plan.styles.includes('wet')){
    const ready=enemy.filter(m=>m.statuses.wet>=2&&!m.statuses.freeze).length;
    return ready?Math.min(24,12+ready*4):-13;
  }
  if(minion.cardId==='dec12-black-053'&&plan.styles.includes('heal'))return 5;
  if((minion.cardId==='dec12-black-012'||minion.cardId==='dec12-black-027')&&
    plan.styles.includes('grave')&&getFreeBoardSlots(state.players.ai).length>=1)return 5;
  return 0;
}

// Prefer a setup only when its payoff can still be paid for this turn.
// Never inspect the deck order or opponents' hands.
function comboBonus(s:GameState, card:CardDefinition, allies:MinionInstance[], enemies:MinionInstance[], space:number){
  const p=s.players.ai, foe=s.players.player, id=card.id;
  const holds=(...ids:string[])=>p.hand.some(c=>ids.includes(c.cardId));
  const out=(...ids:string[])=>allies.some(m=>ids.includes(m.cardId));
  const follow=(...ids:string[])=>{
    if(!holds(...ids)||!canAffordManaCost(p.manaPool,card.manaCost,0))return false;
    const left=spendManaAutoTap(p.manaPool,p.tappedLands,card.manaCost,0,p.deckColors).manaPool;
    return p.hand.some(c=>{
      if(!ids.includes(c.cardId))return false;
      const base=findCardDef(c.cardId);
      if(!base||base.type==='CREATURE'&&space<=Number(card.type==='CREATURE'))return false;
      const cost=withInstanceManaCost(base,c,s,'ai').manaCost;
      return canAffordManaCost(left,cost,getMinimumX(cost));
    });
  };
  const ready=()=>allies.filter(m=>canAttackCreature(s,'ai',m.instanceId).valid);
  const sacrifice=card.effects.some(e=>e.type==='SACRIFICE_FRIENDLY_FOR');
  const burned=enemies.some(m=>m.statuses.burn>0);
  const urgent=p.hero.hp+p.hero.armor<=8;
  switch(id){
    case 'dec13-ember-018': {
      const damage=(burn:number,armor:number,cap:number)=>Math.max(0,Math.min(cap,burn*2)-armor);
      const self=damage(p.hero.statuses.burn,p.hero.armor,4);
      const hit=damage(foe.hero.statuses.burn,foe.hero.armor,4);
      if(self>=p.hero.hp)return -100;
      if(hit>=foe.hero.hp)return 80;
      const swing=(ms:MinionInstance[])=>ms.reduce((v,m)=>{
        const stats=getEffectiveCreatureStats(s,m), n=damage(m.statuses.burn,stats.armor,6);
        return v+Math.min(n,stats.health)+(n>=stats.health?stats.attack:0);
      },0);
      const net=hit-self+swing(enemies)-swing(allies);
      return net<=0||(!urgent&&net<4&&hit===0)?-100:Math.min(18,net);
    }
    case 'dec13-ember-015':
      if(!enemies.length)return -100;
      return !burned&&follow('dec13-ember-009','dec13-ember-018')?35:enemies.length*2;
    case 'dec13-ember-009': return burned?12:!urgent&&follow('dec13-ember-015','red-rework-flame-wizard','dec13-ember-001')?-34:0;
    case 'ccr-blue-084': {
      const n=p.hand.filter(c=>c.cardId==='dec11-blue-046'||c.cardId==='dec13-frost-021').length;
      return !n||!enemies.length?-100:n>=3&&allies.length===0?15:0;
    }
    case 'dec13-frost-013': {
      const n=p.hand.filter(c=>c.cardId==='dec11-blue-046'||c.cardId==='dec13-frost-021').length;
      return !n||!enemies.length?-100:n>=3?22:urgent?0:-12;
    }
    case 'dec13-frost-023':
      return !enemies.length||!p.graveyard.some(c=>FROST_BLADE_IDS.some(b=>b===c.cardId))?-100:10;
    case 'dec13-frost-010':
    case 'dec13-frost-018':return enemies.length?6:-100;
    case 'dec13-frost-009':
    case 'dec13-frost-008':return p.hand.some(c=>FROST_COMBO_PARTS.has(c.cardId))?18:4;
    case 'dec13-frost-004':
    case 'dec13-frost-005':
      return !urgent&&follow('dec13-frost-009','dec13-frost-008')?-28:holds('dec13-frost-013')?10:0;
    case 'dec11-white-063':
      return p.graveyard.some(c=>c.cardId==='dec11-white-064')&&
        (p.hero.hp<p.hero.maxHp||allies.some(m=>m.health<m.maxHealth))?9:-100;
    case 'dec13-eden-038':return out('dec11-white-058')?14:-100;
    case 'dec13-midas-053':
      if(space===0||p.graveyard.filter(c=>['dec13-midas-050','dec13-midas-051'].includes(c.cardId)).length>2)return -100;
      return space>=3?12:0;
    case 'dec13-midas-040':return space===0?-100:space>=2&&holds('dec13-midas-045')?14:space>=3?8:0;
    case 'dec13-midas-045':
      return enemies.length&&follow('dec13-midas-040')&&space>=2&&!urgent?-22:0;
    case 'dec13-purple-021':
      if(p.hero.hp<=6||s.turnStep!=='MAIN_1'||!ready().length)return -100;
      return ready().length>=2?15:0;
    case 'dec13-purple-028':if(p.hero.hp<=5)return -100;break;
    case 'dec13-purple-033':if(p.hero.hp<=8)return -100;break;
    case 'glo-grn-021':
      if([p,foe].some(x=>x.lastCreatureDeathTurn===s.turnNumber))return space>=3?14:0;
      return !urgent&&allies.length&&follow('blood_ritual','ex-black-010')?-32:0;
    case 'dec13-green-020':if(!enemies.length)return -100;break;
  }
  switch(p.deckId){
    case 'variant_yellow_muster':
      if(id==='dec13-midas-052'&&(holds('dec13-midas-053')||allies.filter(m=>findCardDef(m.cardId)?.cost===0).length>=2))return 15;
      break;
    case 'variant_white_dispatch':
      if(id==='dec11-white-059'&&holds('dec13-eden-038')&&space>=2)return 18;
      break;
    case 'variant_blue_fusion':
      if(id==='dec13-frost-020'&&enemies.length&&holds('dec13-frost-023'))return 12;
      break;
    case 'variant_black_pulse':
      if(id==='dec13-purple-023'&&holds('dec13-purple-021','dec13-purple-028','dec13-purple-033'))return 17;
      if(id==='dec13-purple-018'&&p.hero.hp<15)return 14;
      break;
    case 'variant_red_ignition':
    case 'variant_black_red_brand':
      if(!burned&&enemies.length&&['red-rework-flame-wizard','dec13-ember-001'].includes(id)&&
        follow('ex-multi-021','ex-red-023','dec13-ember-009'))return 26;
      if(burned&&['ex-multi-021','ex-red-023'].includes(id))return 14;
      if(sacrifice&&out('red-rework-fire-scorpion','shadow_reaper')&&enemies.length>=2)return 13;
      break;
    case 'variant_green_pack':
      if(id==='dec13-green-023')return 6*allies.filter(m=>findCardDef(m.cardId)?.name.includes('หมาป่า')).length;
      if(id==='timber_wolf_alpha'&&space>=2)return 9;
      if(id==='glo-grn-024')return s.turnStep==='MAIN_1'&&ready().length?3*allies.length:-100;
      break;
    case 'variant_gray_seconds':
      if(id==='dec12-gray-035'&&holds('hourglass_acolyte','time_investment','dec12-gray-001','dec12-gray-034'))return 20;
      if(id==='dec13-time-009'&&out('dec13-time-005','dec12-gray-002'))return 10;
      break;
    case 'variant_yellow_green_canopy':
      if(id==='dec13-midas-006'||id==='dec13-green-003')return 6;
      break;
    case 'variant_white_black_legacy':
      if(sacrifice&&out('dec13-eden-036','dec11-white-062'))return 14;
      if(id==='dec13-eden-036'&&holds('blood_ritual','ex-multi-006'))return 11;
      break;
    case 'variant_black_green_wake':
      if(id==='glo-grn-020'&&follow('blood_ritual','ex-black-010')&&allies.length)return 21;
      if(sacrifice&&out('ex-multi-012','glo-grn-016'))return holds('glo-grn-021')?21:11;
      break;
    case 'variant_yellow_red_charge':
      if(id==='ex-multi-025')return s.turnStep==='MAIN_1'&&ready().length>=2?19:0;
      if(['glo-yel-018','ex-red-013'].includes(id)&&ready().length>=2)return 14;
      break;
    case 'variant_blue_green_stings':
      if(id==='dec13-green-019')return enemies.some(m=>m.statuses.freeze)?15:6;
      if(id==='dec13-green-003'&&holds('dec13-green-019'))return 12;
      break;
    case 'variant_white_gray_sky':
      if(id==='time_investment'&&ready().some(m=>getEffectiveCreatureStats(s,m).keywords.includes('FLYING')))return 17;
      break;
  }
  return 0;
}

