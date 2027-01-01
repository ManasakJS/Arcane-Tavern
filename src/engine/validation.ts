import { tofuAbilityAvailable } from './tofuCampaign';
import { TOFU_POINT_COSTS,tofuPoints,isTofuCreatureDef } from './tofuCampaignRules';
import { hasMidasMine, MIDAS_CASTLE_ID, MIDAS_MINE_ID, midasCurrentCost } from './midasCampaignRules';
import {myrRequirement,myrTarget} from './millionYearCampaign';
import {MILLION_YEAR_AMBER_FEAST,millionYearAmberLimit} from './millionYear';
import {blueReserve, GBR_TOWER} from './gbrBlue';
import {GBR_XINGLING,xinglingModesUsed,XINGLING_MODE_COUNT} from './gbrBlueIds';
import {gbrRedPlayRequirement,gbrRedId,isMonoRed} from './redGbr';
import {BLOOD_CONTRACT} from './manorBloodContract';
import {blackV2DollCandidates,blackV2SwordCandidates,canBlackV2Deal,canBlackV2Spirit,manorChoiceCandidates} from './batchTwentyTwo';
import {APE_BLOW,LEECH_HATCHERY,batchTwentyTwoHand} from './batchTwentyTwo';
import {GIANT_PANSA,PANSA_GROVE,PANSA_SEED,canSummonPansa} from './pansaGrove';
import {ANIMAL_GRAVE,HEROIC_MONUMENT,allowedMonumentOptions} from './batchTwenty';
import {CARRION_RAT,GRAVE_MIASMA,PUPPETEER,harvestCastLimit,isUndeadOrDarkness,blackNecropolisCost} from './batchNineteen';
import {BLOODY_GRIN_ID,CANOPY_ID,canopyEnemies,canopyFieldLimit} from './batchEighteen';
import {isMonoGreenCreature,FLYING_FISH} from './batchSeventeen';
import {canUseLeviathanMask} from './glojoConfirmed';
import {fifteenGraveCandidates} from './batchFifteen';
import {citadelReserves} from './citadelOrders';
import {greenGraveCreatures} from './sporeCycle';
import { chooseFreeBoardSlot } from './effects';
import { batchNineGraveCards, batchNineHandCards, printedCost } from './batchNineChoices';
import {greatBladePayment} from './greatBlades';
import { getSoulHarvestProgress, soulHarvestThreshold } from './soulHarvest';
import {TIME_DRAGON,timeId} from './grayTimeWave';
import {EMBER_EMPEROR,EMBER_SPIRIT,emberAbilityFlame,emberId,getEmberSpiritFuel} from './redEmber';
import {edenHandCandidates,edenId} from './whiteEden';
import {FROST_QINGLING,FROST_AVATAR_RITUAL,hasFrostBladeInHand,getFrostAbilityCost,getFrostAvatarOptions} from './frostWave';
import { HYDRA_QUEEN_NIGHT, creatureSleepStacks, hasHydraName,hasHydraQueenAura,hydraAuraCandidates } from './greenHydraQueen';
import {isMidasRecruit,midasPlayableMana} from './midas';
import { hasMidasRedeploySpace, midasVillageCandidates, MIDAS_SUPPORT_IDS } from './midasSupport';
import {isGrayAfk} from './grayClockControl';
import {GRAY_TEMPO_POLICE_COST_MS} from './grayTempo';
import {GRAY_CORE,grayV2CardTimeCost} from './grayCore';
import {LEVIATHAN_ID} from './glojoConfirmed';
import { getWhiteZone } from './whiteTime';
import { isFrozen } from './types';
import { getResourceMeta } from '../data/colors';
import { findCardDefView as findCardDef, getCardDefView as getCardDef } from './cardRegistry';
import { canChooseForgeDrill } from './handBurn';
import { canAffordManaCost, getMinimumX, withInstanceManaCost, instanceManaCost } from './mana';
import {
  getBoardMinions,
  getEffectiveCreatureStats,
  getFreeBoardSlots,
  isBoardSlotAvailable,
  isBoardSlotOpen,
  chooseTitanLockSlot,
  getOctopusGrappleTarget,
  isFlankSlot,
  isCenterSlot,
} from './positioning';
import {
  MAX_CREATURE_SLOTS,
  type BoardSlotPair,
  type ActivatedAbility,
  type CardDefinition,
  type CardEffect,
  type CardRarity,
  type GameState,
  type Keyword,
  type ManaColor,
  type MinionInstance,
  type PlayerId,
  type TargetRef,
  type SelectedCreatureRef,
  type TargetRequirement,
} from './types';

export interface PlayCardValidationResult {
  valid: boolean;
  reason?: string;
  requiresTarget: boolean;
}

export interface ActionValidationResult {
  valid: boolean;
  reason?: string;
}

export interface ResourceUpgradeModifiers {
  costDiscount: number;
  bonusAmount: number;
  maxUsesBonus: number;
}

const RARITY_RANK: Record<CardRarity, number> = {
  COMMON: 0,
  RARE: 1,
  EPIC: 2,
  LEGENDARY: 3,
};

/**
 * Returns the opposing player ID.
 */
export function flameAppliesBurn(state: GameState, playerId: PlayerId): boolean {
  return !!state.players[playerId].flameUpgradedForMatch || state.players[playerId].board.some(creature =>
    creature !== null && creature.health > 0 && getEffectiveCreatureStats(state, creature).health > 0 &&
    findCardDef(creature.cardId)?.replacesFlameDamageWithBurn === true);
}

export function getOpponentId(playerId: PlayerId): PlayerId {
  return playerId === 'player' ? 'ai' : 'player';
}

/**
 * Returns the effective X mana cost after any Night crest X-cost discount.
 */
export function getEffectiveXCost(
  state: Pick<GameState, 'timeOfDay'> | undefined,
  cardDef: CardDefinition,
  xValue: number,
): number {
  const baseX = Math.max(0, xValue);
  if (state?.timeOfDay === 'NIGHT' && cardDef.nightBonus?.xDiscount) {
    return Math.max(0, baseX - cardDef.nightBonus.xDiscount);
  }
  return baseX;
}

/**
 * Returns true if the creature currently has the specified keyword (base, temporary,
 * or positional/Day/Night/Low-HP aura when `state` is supplied).
 * Treats HASTE and CHARGE as equivalent.
 */
export function hasKeyword(
  minion: MinionInstance,
  keyword: Keyword,
  state?: GameState,
): boolean {
  if(minion.myrSeal)return false;
  const keywords = state
    ? getEffectiveCreatureStats(state, minion).keywords
    : [...minion.keywords, ...minion.tempKeywords];

  if (keyword === 'HASTE' || keyword === 'CHARGE') {
    return keywords.includes('HASTE') || keywords.includes('CHARGE');
  }
  return keywords.includes(keyword);
}

/**
 * Checks whether two TargetRef values refer to the same entity.
 */
export function isSameTarget(a: TargetRef, b: TargetRef): boolean {
  if (a.kind !== b.kind) return false;
  if (a.kind === 'HERO' && b.kind === 'HERO') {
    return a.playerId === b.playerId;
  }
  if (a.kind === 'MINION' && b.kind === 'MINION') {
    return a.instanceId === b.instanceId;
  }
  return false;
}

/**
 * Checks whether a candidate target exists within a list of valid TargetRefs.
 */
export function isTargetInList(
  validTargets: readonly TargetRef[],
  target: TargetRef,
): boolean {
  return validTargets.some((candidate) => isSameTarget(candidate, target));
}

function findMinionByInstanceId(
  state: GameState,
  instanceId: string,
): MinionInstance | undefined {
  for (const pid of ['player', 'ai'] as const) {
    const found = state.players[pid].board.find((m) => m?.instanceId === instanceId);
    if (found) return found;
  }
  return undefined;
}

function checkDestroyCaps(
  state: GameState,
  effects: readonly CardEffect[],
  target: TargetRef,
): string | null {
  if (target.kind !== 'MINION') return null;

  const minion = findMinionByInstanceId(state, target.instanceId);
  if (!minion) return 'ไม่พบสิ่งมีชีวิตเป้าหมายบนสนาม';

  const targetDef = findCardDef(minion.cardId);
  const targetRarity: CardRarity = targetDef?.rarity ?? 'COMMON';
  const targetCost = midasCurrentCost(targetDef?.cost??0,minion);

  for (const eff of effects) {
    if(eff.type==='GRAY_V2'&&(eff.action==='VOID_TICKET'||eff.action==='FUTURE_EXILE')&&targetRarity==='LEGENDARY')return 'ไม่สามารถเลือกครีเชอร์ Legendary ได้';
    if (eff.type !== 'DESTROY_MINION') continue;
    if (eff.maxRarity !== undefined && RARITY_RANK[targetRarity] > RARITY_RANK[eff.maxRarity]) {
      return `ไม่สามารถทำลายการ์ดระดับ ${targetRarity} ได้ (จำกัดสูงสุด ${eff.maxRarity})`;
    }
    if (eff.maxCost !== undefined && targetCost > eff.maxCost) {
      return `ไม่สามารถทำลายยูนิตค่าร่าย ${targetCost} ได้ (จำกัดค่าร่ายสูงสุด ${eff.maxCost})`;
    }
  }

  return null;
}

export function getAdjacentMoveSlots(state: GameState, target: TargetRef, cardDef?: CardDefinition): number[] {
  if (target.kind !== 'MINION') return [];
  const owner = findMinionByInstanceId(state, target.instanceId)?.ownerId;
  if (!owner) return [];
  const board = state.players[owner].board;
  const from = board.findIndex(minion => minion?.instanceId === target.instanceId);
  if (from < 0) return [];
  const anywhere = cardDef?.effects.some(e => e.type === 'MOVE_CREATURE_ADJACENT' && e.anyEmptySlot);
  const edges = cardDef?.effects.some(e=>e.type==='MOVE_CREATURE_ADJACENT'&&e.edgeOnly);
  const destinations = edges ? Array.from({length:MAX_CREATURE_SLOTS},(_,i)=>i) : anywhere ? Array.from({ length: MAX_CREATURE_SLOTS }, (_, i) => i) : [from - 1, from + 1];
  const eligibleForSwap=cardDef?.effects.some(e=>e.type==='MOVE_CREATURE_ADJACENT'&&e.frostSwap) &&
    board.filter(c=>c && c.statuses.wet>=2).length>=2;
  const valid=destinations.filter(i => isBoardSlotAvailable(state.players[owner], i) ||
    (eligibleForSwap && i!==from && isBoardSlotOpen(state.players[owner], i) && (board[i]?.statuses.wet??0)>=2));
  return edges&&valid.length>1?[valid[0]!,valid[valid.length-1]!]:valid;
}

function checkCreatureTargetFilter(
  state: GameState,
  minion: MinionInstance,
  filter: CardDefinition['creatureTargetFilter'],
): string | null {
  if (!filter) return null;
  if(filter.requiredTribe&&findCardDef(minion.cardId)?.tribe!==filter.requiredTribe)return 'เผ่าครีเชอร์ไม่ตรงเงื่อนไข';
  if(filter.allowedRarities&&!filter.allowedRarities.some(r=>r===findCardDef(minion.cardId)?.rarity))return 'ระดับการ์ดไม่ตรงเงื่อนไข';
  if (filter.requiredCardId && minion.cardId !== filter.requiredCardId) return 'เลือกได้เฉพาะครีเชอร์ที่ระบุ';
  if (filter.requiredNameIncludes || filter.requiredRarity) {
    const def = findCardDef(minion.cardId);
    if (filter.requiredNameIncludes && !def?.name.includes(filter.requiredNameIncludes)) return 'ชื่อการ์ดไม่ตรงเงื่อนไข';
    if (filter.requiredRarity && def?.rarity !== filter.requiredRarity) return 'ระดับการ์ดไม่ตรงเงื่อนไข';
  }
  const stats = getEffectiveCreatureStats(state, minion);
  if(filter.damagedEnemyHeroLastTurn){const h=state.players[minion.ownerId].coreWhiteLastHeroDamage;if(h?.turn!==state.turnNumber-1||!h.ids.includes(minion.instanceId))return "ต้องเป็นครีเชอร์ที่ทำความเสียหายแก่ฮีโร่เราในเทิร์นที่แล้ว";}
  if(filter.lowestAttackOnSide&&getBoardMinions(state.players[minion.ownerId]).some(m=>!m.diveState&&m.health>0&&getEffectiveCreatureStats(state,m).attack<stats.attack))return "ต้องเลือกครีเชอร์ ATK ต่ำสุด";
  if(filter.atMostOpposingHighestAttack&&!getBoardMinions(state.players[getOpponentId(minion.ownerId)]).some(m=>!m.diveState&&m.health>0&&getEffectiveCreatureStats(state,m).attack>=stats.attack))return "ATK เกินครีเชอร์ที่สูงที่สุดของเรา";
  if (filter.maxCurrentHp !== undefined && stats.health > filter.maxCurrentHp) {
    return `เป้าหมายต้องมี HP ปัจจุบันไม่เกิน ${filter.maxCurrentHp}`;
  }
  if (filter.minAttack !== undefined && stats.attack < filter.minAttack) {
    return `เป้าหมายต้องมี ATK ปัจจุบันตั้งแต่ ${filter.minAttack} ขึ้นไป`;
  }
  if (filter.requiredStatus && minion.statuses[filter.requiredStatus] <= 0) {
    return `เป้าหมายต้องติดสถานะ ${filter.requiredStatus}`;
  }
  if (filter.requiredAnyStatuses && !filter.requiredAnyStatuses.some(status => minion.statuses[status] > 0)) {
    return `เป้าหมายต้องติดอย่างน้อยหนึ่งสถานะ: ${filter.requiredAnyStatuses.join(', ')}`;
  }
  if (filter.atMostHalfHp && stats.health * 2 > stats.maxHealth) return 'เป้าหมายต้องมี HP ไม่เกินครึ่งหนึ่ง';
  if (filter.damaged && stats.health >= stats.maxHealth) return 'เป้าหมายต้องบาดเจ็บ';
  if (filter.noArmor && stats.armor > 0) return 'เป้าหมายต้องไม่มีเกราะ';
  if (filter.adjacentFriendly && !getBoardMinions(state.players[minion.ownerId]).some(other=>Math.abs(other.slotIndex-minion.slotIndex)===1)) {
    return 'เป้าหมายต้องมีครีเชอร์ร่วมฝั่งอยู่ติดกัน';
  }
  if (filter.hasActivatedAbility && !findCardDef(minion.cardId)?.activatedAbility) return 'เป้าหมายต้องมีความสามารถแบบกดใช้';
  if (filter.flank && !isFlankSlot(minion.slotIndex)) return 'เป้าหมายต้องอยู่ช่องริม';
  if (filter.center && !isCenterSlot(minion.slotIndex)) return 'เป้าหมายต้องอยู่ช่อง Center';
  if (filter.tappedOrAttacking && !minion.tapped && !(state.turnStep === 'COMBAT_TRICKS' && state.combat?.attackers.includes(minion.instanceId))) return 'เป้าหมายต้องเหนื่อยล้าหรือกำลังโจมตี';
  if (filter.tapped && !minion.tapped) return 'เป้าหมายต้องเหนื่อยล้า';
  if (filter.requiredKeyword && !stats.keywords.includes(filter.requiredKeyword)) {
    return `เป้าหมายต้องมี ${filter.requiredKeyword}`;
  }
  if (filter.declaredBlocker && (state.turnStep !== 'COMBAT_TRICKS'
    || !Object.values(state.combat?.blockers ?? {}).some(ids => ids.includes(minion.instanceId)))) {
    return 'เป้าหมายต้องเป็นตัวบล็อกที่ยืนยันแล้ว';
  }
  if (filter.maxPrintedCost !== undefined || filter.exactPrintedCost !== undefined || filter.nonToken || filter.requiredManaColor || filter.notLegendary) {
    const original = findCardDef(minion.cardId);
    if (!original) return 'ไม่พบข้อมูลเป้าหมาย';
    if (filter.maxPrintedCost !== undefined && original.cost > filter.maxPrintedCost) return 'เป้าหมายค่าร่ายสูงเกินกำหนด';
    if (filter.exactPrintedCost !== undefined && original.cost !== filter.exactPrintedCost) return 'ค่าร่ายบนการ์ดของเป้าหมายต้องเท่ากับที่ระบุ';
    if (filter.notLegendary && original.rarity === 'LEGENDARY') return 'เลือกครีเชอร์ระดับตำนานไม่ได้';
    if (filter.requiredManaColor && !(original.manaCost.colored[filter.requiredManaColor] ?? 0)) return 'ครีเชอร์ต้องมีมานาสีที่ระบุในค่าร่าย';
    if (filter.nonToken && !original.collectible) return 'เป้าหมายต้องไม่ใช่โทเคน';
  }
  if (filter.minStatusStacks && minion.statuses[filter.minStatusStacks.status] < filter.minStatusStacks.amount) {
    return 'เป้าหมายมีจำนวนสแต็กสถานะไม่ถึงที่กำหนด';
  }
  if (filter.blockedAttacker && (state.turnStep !== 'COMBAT_TRICKS' ||
    !state.combat?.blockers[minion.instanceId]?.length)) {
    return 'เป้าหมายต้องเป็นตัวโจมตีที่ถูกบล็อก';
  }
  if (filter.declaredAttacker && (state.turnStep !== 'COMBAT_TRICKS' ||
    !state.combat?.attackers.includes(minion.instanceId))) {
    return 'เป้าหมายต้องเป็นตัวที่ประกาศโจมตีแล้ว';
  }
  return null;
}

/**
 * Returns a human-readable Thai rejection reason if `target` cannot be targeted by
 * `reqOrCardDef` from `playerId`'s perspective, or `null` when the target is legal.
 */
export function getTargetRejectionReason(
  state: GameState,
  playerId: PlayerId,
  reqOrCardDef: TargetRequirement | CardDefinition,
  target: TargetRef,
): string | null {
  if(typeof reqOrCardDef!=='string'&&reqOrCardDef.id.startsWith('million-year-')){
    const error=myrTarget(state,reqOrCardDef.id,target);if(error)return error;
  }
  const req: TargetRequirement =
    typeof reqOrCardDef === 'string' ? reqOrCardDef : reqOrCardDef.targetRequirement;
  const cardDef: CardDefinition | undefined =
    typeof reqOrCardDef === 'string' ? undefined : reqOrCardDef;

  if(cardDef?.id==='midas-campaign-027'&&target.kind==='MINION'){
    const minion=findMinionByInstanceId(state,target.instanceId);
    if(minion&&(midasCurrentCost(getCardDef(minion.cardId).cost,minion))>cardDef.cost)return 'ค่าร่ายของเป้าหมายสูงกว่าการ์ดนี้';
  }
  if(cardDef?.id==='manor-v2-010'){
    const marks=target.kind==='HERO'?state.players[target.playerId].hero.statuses.bloodMark:findMinionByInstanceId(state,target.instanceId)?.statuses.bloodMark;
    if(!marks)return 'เลือกเป้าหมายที่มี Blood Mark';
  }
  if (req === 'NONE') {
    return 'การ์ดนี้ไม่ต้องการเป้าหมาย';
  }

  if (target.kind === 'HERO') {
    if ((cardDef?.creatureTargetFilter && !cardDef.creatureTargetFilter.allowHero) || req === 'ANY_MINION' || req === 'ENEMY_MINION' || req === 'FRIENDLY_MINION') {
      return 'เป้าหมายต้องเป็นสิ่งมีชีวิตบนสนามเท่านั้น';
    }
    if (req === 'FRIENDLY' && target.playerId !== playerId) return 'ต้องเลือกฮีโร่ฝ่ายตัวเองเท่านั้น';
    if (req === 'ENEMY' && target.playerId === playerId) {
      return 'ไม่สามารถเลือกฮีโร่ฝ่ายตัวเองเป็นเป้าหมายได้';
    }
    return null;
  }

  const minion = findMinionByInstanceId(state, target.instanceId);
  if (!minion||minion.diveState) {
    return 'เป้าหมายไม่อยู่บนผิวน้ำ';
  }

  if(cardDef?.id==='manor-v2-055'){
    const combat=state.combat;
    if(!combat||combat.defendingPlayer!==playerId||!combat.attackers.includes(minion.instanceId))return 'เลือกผู้โจมตีเท่านั้น';
    const current=getBoardMinions(state.players[combat.attackingPlayer]).filter(m=>combat.attackers.includes(m.instanceId));
    if(getEffectiveCreatureStats(state,minion).attack!==Math.max(...current.map(m=>getEffectiveCreatureStats(state,m).attack)))return 'เลือกผู้โจมตีที่ ATK สูงสุด';
  }
  if(cardDef?.id==='manor-v2-029'){const d=findCardDef(minion.cardId);if(!d||d.cost%2!==0||d.rarity==='LEGENDARY'||(d.rarity==='EPIC'&&!getBoardMinions(state.players[playerId]).some(m=>['dec13-purple-001','dec13-purple-002'].includes(m.cardId))))return 'เลือกศัตรูค่าร่ายเลขคู่ตามระดับแรริตี้';}
  if(cardDef?.id==='dec12-black-079'&&!['dec12-black-086','manor-v2-005'].includes(minion.cardId))return 'เลือกวาเลเรียนฝ่ายเรา';
  if(cardDef?.id==='dec13-purple-008'&&!['dec13-purple-001','dec13-purple-002'].includes(minion.cardId))return 'เลือกเอวานเจลีนฝ่ายเรา';
  if(cardDef?.id==='ccr-green-124'&&!isMonoGreenCreature(findCardDef(minion.cardId)))return 'ต้องเลือกครีเชอร์เขียวล้วน';
  if ((req === 'ENEMY' || req === 'ENEMY_MINION') && minion.ownerId === playerId) {
    return 'ต้องเลือกสิ่งมีชีวิตฝ่ายศัตรูเท่านั้น';
  }
  if(cardDef?.id==='w7-white-037'&&!['w7-white-033','w7-white-035','w7-white-038','w7-white-040'].includes(minion.cardId))return 'Choose a creature with Chime';
  if(cardDef?.id==='w7-white-029'&&(minion.w7Sin??0)<2)return 'Requires at least two Sin';
  if(cardDef?.id==='core-white-v2-126'&&minion.coreWhiteOath)return 'ครีเชอร์กำลังรักษาคำปฏิญาณอยู่';
  if ((cardDef?.id==='w7-white-016' ||cardDef?.id==='w7-white-019') && minion.w7Oath) return 'ครีเชอร์กำลังรักษาคำปฏิญาณอยู่';
  if (cardDef?.id === 'w7-white-001' && state.players[playerId].hero.hp < state.players[playerId].hero.maxHp)
    return 'ฟื้นฟูฮีโร่ก่อนเมื่อพลังชีวิตยังไม่เต็ม';
  if ((req === 'FRIENDLY_MINION' || req === 'FRIENDLY') && minion.ownerId !== playerId) {
    return 'ต้องเลือกสิ่งมีชีวิตฝ่ายตัวเองเท่านั้น';
  }

  if (cardDef) {
    if(cardDef.id==='gray-v2-116'){const last=state.turnNumber-(state.activePlayer===minion.ownerId?2:1);if(last<1||(minion.enteredBoardAtTurn??0)>=last||minion.grayV2CommandTurn===last)return 'เป้าหมายต้องไม่เพิ่งลงสนามและไม่ได้รับคำสั่งเทิร์นล่าสุด';}
    if(cardDef.id==='black-v2-116') {
      const rarity=findCardDef(minion.cardId)?.rarity;
      if(rarity!=='EPIC'&&(state.timeOfDay!=='NIGHT'||rarity!=='RARE'))return 'เลือกครีเชอร์ Epic (กลางคืน Rare ได้ด้วย)';
    }
    if(cardDef.id===emberId(22)&&minion.emberLastBreath)return 'ใช้การ์ดนี้กับครีเชอร์ตัวนี้แล้วในการต่อสู้ครั้งนี้';
    const filterReason = checkCreatureTargetFilter(state, minion, cardDef.creatureTargetFilter);
    if (filterReason) return filterReason;
    const roles = cardDef.multiCreatureTargets?.orderedRoles;
    if (roles && ![roles.primary, roles.optional].some((role) =>
        (role.side === 'FRIENDLY') === (minion.ownerId === playerId) &&
        checkCreatureTargetFilter(state, minion, role.filter) === null &&
        checkDestroyCaps(state, role.effects, target) === null)) {
      return 'เป้าหมายไม่ตรงเงื่อนไข';
    }
    const pair = cardDef.multiCreatureTargets?.opposingPair;
    const friendly = minion.ownerId === playerId;
    if(cardDef.id===emberId(17)&&friendly&&minion.createdToken)return 'ใช้โทเคนเป็นเครื่องสังเวยไม่ได้';
    const sideFilter = friendly ? pair?.friendlyFilter : pair?.enemyFilter;
    const sideEffects = friendly ? pair?.friendlyEffects : pair?.enemyEffects;
    const sideReason = checkCreatureTargetFilter(state, minion, sideFilter);
    if (sideReason) return sideReason;
    const capReason = checkDestroyCaps(state, [...cardDef.effects, ...(cardDef.multiCreatureTargets?.effects ?? []), ...(cardDef.multiCreatureTargets?.singleEffects ?? []), ...(sideEffects ?? [])], target);
    if (capReason) return capReason;
    if (cardDef.effects.some(e => e.type === 'MOVE_CREATURE_ADJACENT') &&
        getAdjacentMoveSlots(state, target, cardDef).length === 0) {
      return 'เป้าหมายต้องอยู่ติดช่องว่างฝั่งเดิม';
    }
  }

  return null;
}

/**
 * Computes all valid targets for a given TargetRequirement from the perspective of sourcePlayerId.
 */
export function getValidTargetsForRequirement(
  state: GameState,
  sourcePlayerId: PlayerId,
  req: TargetRequirement,
): TargetRef[] {
  if (req === 'NONE') {
    return [];
  }

  const friendly = state.players[sourcePlayerId];
  const opponentId = getOpponentId(sourcePlayerId);
  const enemy = state.players[opponentId];

  const friendlyMinionRefs: TargetRef[] = getBoardMinions(friendly).filter(m=>!m.diveState).map((m) => ({
    kind: 'MINION',
    instanceId: m.instanceId,
  }));
  const enemyMinionRefs: TargetRef[] = getBoardMinions(enemy).filter(m=>!m.diveState).map((m) => ({
    kind: 'MINION',
    instanceId: m.instanceId,
  }));

  switch (req) {
    case 'ANY':
      return [
        { kind: 'HERO', playerId: opponentId },
        ...enemyMinionRefs,
        { kind: 'HERO', playerId: sourcePlayerId },
        ...friendlyMinionRefs,
      ];
    case 'ANY_MINION':
      return [...enemyMinionRefs, ...friendlyMinionRefs];
    case 'ENEMY':
      return [{ kind: 'HERO', playerId: opponentId }, ...enemyMinionRefs];
    case 'ENEMY_MINION':
      return enemyMinionRefs;
    case 'FRIENDLY_MINION':
      return friendlyMinionRefs;
    case 'FRIENDLY':
      return [{kind:'HERO',playerId:sourcePlayerId}, ...friendlyMinionRefs];
  }
}

/**
 * Computes all valid targets for a card in the player's hand, enforcing Hard Removal
 * caps (`maxRarity` / `maxCost`) on `DESTROY_MINION`.
 */
export function getValidTargetsForCard(
  state: GameState,
  playerId: PlayerId,
  instanceId: string,
): TargetRef[] {
  const player = state.players[playerId];
  const card = player.hand.find((c) => c.instanceId === instanceId);
  if (!card) {
    return [];
  }
  const printed = getCardDef(card.cardId);
  const cardDef=printed.id==='midas-campaign-027'?instanceManaCost(printed,card,state,playerId):printed;
  const maxFriendly = cardDef.multiCreatureTargets?.maxFriendlyBoardSize;
  if (maxFriendly !== undefined && getBoardMinions(player).length > maxFriendly) return [];
  const minimumAttackers=cardDef.multiCreatureTargets?.minEnemyAttackersForSelection;
  if (minimumAttackers!==undefined && (!state.combat || state.combat.attackingPlayer===playerId || state.combat.attackers.length<minimumAttackers)) return [];
  const lead = cardDef.multiCreatureTargets?.minEnemyBoardLead;
  if (lead !== undefined && getBoardMinions(state.players[getOpponentId(playerId)]).length-getBoardMinions(player).length < lead) return [];
  const baseTargets = getValidTargetsForRequirement(
    state,
    playerId,
    cardDef.targetRequirement,
  );
  return baseTargets.filter(
    (t) => (cardDef.tofuCampaignRow!==33||t.kind==='HERO')&&(![53,81].includes(cardDef.tofuCampaignRow??0)||t.kind==='MINION'&&!findMinionByInstanceId(state,t.instanceId)?.tapped) && (cardDef.id!=="w7-white-037"||(t.kind==="MINION"&&["w7-white-033","w7-white-035","w7-white-038","w7-white-040"].includes(findMinionByInstanceId(state,t.instanceId)?.cardId??""))) && getTargetRejectionReason(state, playerId, cardDef, t) === null && (cardDef.id!=="w7-white-029"||(t.kind==="MINION"&&(findMinionByInstanceId(state,t.instanceId)?.w7Sin??0)>=2)),
  );
}

/**
 * Validates whether a card in hand can currently be played:
 * - CREATURE, SORCERY, FIELD: controller's MAIN_1 or MAIN_2 only (never MANA_PICK).
 * - INSTANT: controller's MAIN_1 / MAIN_2 OR during COMBAT_TRICKS when player has priority.
 * - Targeted ETB creature with 0 valid targets is still playable as a vanilla body.
 * - FIELD cards replace any existing active Field slot (never blocked by full slot).
 * - Hard removal caps (`maxRarity`/`maxCost`) & Day/Night cooldown are enforced.
 */
function matchesSelectedCreatureRole(
  state: GameState, playerId: PlayerId,
  role: NonNullable<NonNullable<CardDefinition['multiCreatureTargets']>['orderedRoles']>['primary'],
  target: SelectedCreatureRef,
): boolean {
  const minion = findMinionByInstanceId(state, target.instanceId);
  return !!minion &&
    (role.side === 'FRIENDLY') === (minion.ownerId === playerId) &&
    checkCreatureTargetFilter(state, minion, role.filter) === null &&
    checkDestroyCaps(state, role.effects, target) === null;
}

/** Validates a complete selection against the current authoritative board. */
export function isValidMultiCreatureSelection(
  state: GameState, playerId: PlayerId, instanceId: string,
  selection: unknown,
): selection is SelectedCreatureRef[] {
  const handCard = state.players[playerId].hand.find((card) => card.instanceId === instanceId);
  const rule = handCard && getCardDef(handCard.cardId).multiCreatureTargets;
  if (!rule || !Array.isArray(selection) || selection.length < rule.min ||
      selection.length > Math.min(MAX_CREATURE_SLOTS, rule.max)) return false;
  const legal = getValidTargetsForCard(state, playerId, instanceId);
  if(handCard.cardId==='w7-white-029'&&(state.players[playerId].w7?.faith??0)<selection.length*2)return false;
  if(handCard.cardId===EMBER_EMPEROR&&selection.length!==Math.min(2,legal.length))return false;
  const distinct = new Set<string>();
  for (const candidate of selection) {
    if (!candidate || candidate.kind !== 'MINION' || typeof candidate.instanceId !== 'string' ||
        !isTargetInList(legal, candidate) || distinct.has(candidate.instanceId)) return false;
    distinct.add(candidate.instanceId);
  }
  const roles = rule.orderedRoles;
  if (roles &&
      (selection.length < 1 || selection.length > 2 ||
        !matchesSelectedCreatureRole(state, playerId, roles.primary, selection[0]) ||
        (selection.length === 2 && !matchesSelectedCreatureRole(state, playerId, roles.optional, selection[1])))) {
    return false;
  }
  const chosen = selection.map((target) => findMinionByInstanceId(state, target.instanceId)!);
  if (rule.maxPerSide !== undefined &&
      (['player', 'ai'] as const).some(side => chosen.filter(minion => minion.ownerId === side).length > rule.maxPerSide!)) return false;
  if (rule.coordinatedClash && (chosen.filter(minion => minion.ownerId !== playerId).length !== 1 ||
      chosen.some(minion => minion.ownerId === playerId && (minion.tapped || minion.summoningSickness
        || creatureSleepStacks(minion) > 0 || (state.timeOfDay==='DAY'&&findCardDef(minion.cardId)?.sleepsDuringDay) || isFrozen(minion.statuses) || hasKeyword(minion,'WALL',state))))) return false;
  if (rule.opposingPair &&
      (chosen.length !== 2 || chosen.filter((minion) => minion.ownerId === playerId).length !== 1)) return false;
  if ((rule.adjacent || rule.sameRow) && chosen.some((minion) => minion.ownerId !== chosen[0].ownerId)) return false;
  if (rule.adjacent && chosen.length > 1) {
    const slots = chosen.map((minion) => minion.slotIndex).sort((a, b) => a - b);
    if (slots.some((slot, i) => i > 0 && slot !== slots[i - 1] + 1)) return false;
  }
  return true;
}

/** Enumerates legal bounded groups in deterministic order, largest first. */
export function getMultiCreatureSelections(
  state: GameState, playerId: PlayerId, instanceId: string,
): SelectedCreatureRef[][] {
  const handCard = state.players[playerId].hand.find((card) => card.instanceId === instanceId);
  const rule = handCard && getCardDef(handCard.cardId).multiCreatureTargets;
  if (!rule) return [];
  const candidates = getValidTargetsForCard(state, playerId, instanceId)
    .filter((target): target is SelectedCreatureRef => target.kind === 'MINION');
  const groups: SelectedCreatureRef[][] = [];
  if (rule.orderedRoles) {
    // Preserve assignment rather than sorting by slot: choosing A then B is a
    // different cast from choosing B then A when both match the first role.
    for (const primary of candidates) {
      for (const optional of candidates) {
        const group = [primary, optional];
        if (isValidMultiCreatureSelection(state, playerId, instanceId, group)) groups.push(group);
      }
    }
    for (const primary of candidates) {
      if (isValidMultiCreatureSelection(state, playerId, instanceId, [primary])) groups.push([primary]);
    }
    return groups;
  }
  const collect = (size: number, start: number, chosen: SelectedCreatureRef[]) => {
    if (chosen.length === size) {
      if (isValidMultiCreatureSelection(state, playerId, instanceId, chosen)) groups.push(chosen);
      return;
    }
    for (let i = start; i <= candidates.length - (size - chosen.length); i++) {
      collect(size, i + 1, [...chosen, candidates[i]]);
    }
  };
  for (let size = Math.min(rule.max, MAX_CREATURE_SLOTS, candidates.length); size >= rule.min; size--) {
    collect(size, 0, []);
  }
  return groups;
}

export function getBoardSlotPairOptions(playerId: PlayerId, rule: NonNullable<CardDefinition['boardSlotPair']>, state?: GameState): BoardSlotPair[] {
  if (rule.scope === 'DECK_COST_LABEL') return Array.from({length:13},(_,startIndex)=>({side:playerId,startIndex,mode:'DECK_COST'}));
  if (rule.scope === 'TAPPED_FIELD') return ([playerId,getOpponentId(playerId)] as const).flatMap(side =>
    state?.players[side].field?.tapped ? [{side,startIndex:0}] : []);
  if (rule.scope==='FRIENDLY_SINGLE'||rule.scope==='ANY_SINGLE') {
    const rows=rule.scope==='FRIENDLY_SINGLE'?[playerId]:[playerId,getOpponentId(playerId)];
    return rows.flatMap(side=>Array.from({length:MAX_CREATURE_SLOTS},(_,startIndex)=>({side,startIndex})));
  }
  if (rule.scope === 'ENEMY_CENTER_OR_FLANK') {
    return [0, Math.floor(MAX_CREATURE_SLOTS / 2), MAX_CREATURE_SLOTS - 1]
      .map(startIndex => ({ side: getOpponentId(playerId), startIndex }));
  }
  if (rule.scope === 'BOTH_OUTSIDE') {
    return [{ side: 'BOTH', startIndex: 0 }, { side: 'BOTH', startIndex: MAX_CREATURE_SLOTS - 2 }];
  }
  const rows: PlayerId[] = rule.scope === 'ENEMY_ROW' ? [getOpponentId(playerId)] : [playerId, getOpponentId(playerId)];
  return rows.flatMap((side) => Array.from({ length: MAX_CREATURE_SLOTS - 1 }, (_, startIndex) => ({ side, startIndex })));
}

export function getBoardSlotPairTargets(state: GameState, pair: BoardSlotPair, rule?: CardDefinition['boardSlotPair']): SelectedCreatureRef[] {
  if (rule?.scope === 'TAPPED_FIELD' || rule?.scope === 'DECK_COST_LABEL') return [];
  const rows: PlayerId[] = pair.side === 'BOTH' ? ['player', 'ai'] : [pair.side];
  return rows.flatMap((side) =>
    state.players[side].board.slice(pair.startIndex, pair.startIndex + (rule?.scope === 'ENEMY_CENTER_OR_FLANK' || rule?.scope.endsWith('_SINGLE') ? 1 : 2))
      .flatMap((minion) => minion ? [{ kind: 'MINION' as const, instanceId: minion.instanceId }] : []),
  );
}

export function canCastSoulHarvest(state: GameState, playerId: PlayerId, instanceId: string, slotIndex?: number) {
  const player = state.players[playerId];
  const card = player.graveyard.find(entry => entry.instanceId === instanceId);
  if (!card || card.soulHarvestSpent || (card.soulHarvestRecasts??0)>=harvestCastLimit(card.cardId) || (card.graveyardOriginalOwnerId ?? playerId) !== playerId) return false;
  const def = findCardDef(card.cardId);
  if(def?.id===GIANT_PANSA)return canPlayCard({...state,players:{...state.players,[playerId]:
    {...player,hand:[...player.hand,card]}}},playerId,card.instanceId,undefined,slotIndex).valid;
  if(def?.corpsecraftRecast){
    if(slotIndex!==undefined||!getFreeBoardSlots(player).length||fifteenGraveCandidates(state,playerId,'CORPSE_RECAST',card.instanceId)
      .reduce((n,c)=>n+(findCardDef(c.cardId)?.cost??0),0)<def.corpsecraftRecast)return false;
    return canPlayCard({...state,players:{...state.players,[playerId]:{...player,hand:[...player.hand,card]}}},playerId,instanceId).valid;
  }
  if(def?.soulHarvestEffectOnly) return slotIndex===undefined&&state.phase==='PLAYING'&&state.activePlayer===playerId&&
    !state.pendingBoardKeepChoice&&!state.pendingDrawHandChoice&&!isGrayAfk(state,playerId)&&['MAIN_1','MAIN_2'].includes(state.turnStep)&&
    getSoulHarvestProgress(card,soulHarvestThreshold(findCardDef))?.ready===true&&getFreeBoardSlots(player).length>0;
  if(def?.id===PUPPETEER) return slotIndex===undefined&&state.phase==='PLAYING'&&state.activePlayer===playerId&&
    !state.pendingBoardKeepChoice&&!state.pendingDrawHandChoice&&!isGrayAfk(state,playerId)&&['MAIN_1','MAIN_2'].includes(state.turnStep)&&
    getSoulHarvestProgress(card,soulHarvestThreshold(findCardDef))?.ready===true&&player.resources.BLACK>=3&&getFreeBoardSlots(player).length>0;
  if (!def || !getSoulHarvestProgress(card, soulHarvestThreshold(findCardDef))?.ready ||
      (def.type !== 'CREATURE' && def.type !== 'SORCERY' && def.id!==GRAVE_MIASMA) || def.targetRequirement !== 'NONE' ||
      def.manaCost.hasX || def.multiCreatureTargets || def.boardSlotPair) return false;
  if (slotIndex !== undefined &&
      (!Number.isInteger(slotIndex) || def.type !== 'CREATURE' || player.board[slotIndex] !== null)) return false;
  return canPlayCard({...state, players:{...state.players, [playerId]:{...player,
    hand:[...player.hand,{instanceId,cardId:card.cardId,soulHarvestSpent:true}],
  }}}, playerId, instanceId, undefined, slotIndex).valid;
}

export function canPlayCard(
  state: GameState,
  playerId: PlayerId,
  instanceId: string,
  xValue?: number,
  slotIndex?: number,
  emberGraveIds?:readonly string[],
): PlayCardValidationResult {
  if (isGrayAfk(state, playerId)) return {valid:false,reason:'AFK: only ending your turn is allowed',requiresTarget:false};
  if (state.phase !== 'PLAYING') {
    return { valid: false, reason: 'Match is not in PLAYING phase', requiresTarget: false };
  }

  if (state.pendingDrawHandChoice || state.pendingBoardKeepChoice) {
    return { valid: false, reason: 'A draw hand choice must be resolved first', requiresTarget: false };
  }

  const player = state.players[playerId];
  const card = player.hand.find((c) => c.instanceId === instanceId);
  if (!card) {
    return { valid: false, reason: 'Card not found in hand', requiresTarget: false };
  }

  const tofuRow=getCardDef(card.cardId).tofuCampaignRow;
  if(tofuRow!==undefined&&tofuPoints(player)<(TOFU_POINT_COSTS[tofuRow]??0))return {valid:false,reason:'แต้มเต้าหู้พักผ่อนไม่เพียงพอ',requiresTarget:false};
  if(tofuRow===10&&player.altars?.some(a=>a?.cardId===card.cardId))return {valid:false,reason:"มีหม้อยักษ์อยู่แล้ว",requiresTarget:false};
  if(tofuRow!==undefined&&[35,36,37,38,64,65,66,67,68].includes(tofuRow))return {valid:false,reason:"ใช้เป็นวัตถุดิบ Cook เท่านั้น",requiresTarget:false};
  if(tofuRow===11&&tofuPoints(player)!==120)return {valid:false,reason:'ต้องมีแต้มเต้าหู้ 120',requiresTarget:false};
  if(tofuRow===55&&!player.board.some(m=>m&&isTofuCreatureDef(findCardDef(m.cardId))&&!m.diveState))return {valid:false,reason:'ต้องมีเต้าหู้บนสนาม',requiresTarget:false};
  if(tofuRow===58&&player.graveyard.filter(c=>findCardDef(c.cardId)?.food&&!findCardDef(c.cardId)?.foodRandomExcluded).length<2)return {valid:false,reason:'ต้องมี Food ในสุสานอย่างน้อย 2 ใบ',requiresTarget:false};
  if(tofuRow===63&&!player.board.some(m=>m&&!m.diveState))return {valid:false,reason:'ต้องมีครีเชอร์ฝ่ายเรา',requiresTarget:false};
  const gbrRequirement=gbrRedPlayRequirement(state,playerId,getCardDef(card.cardId));
  if(gbrRequirement)return {valid:false,reason:gbrRequirement,requiresTarget:false};
  if(card.cardId === 'dec12-purple-eresa-night' || card.cardId === 'dec13-purple-002' || card.cardId==='manor-v2-005'|| card.cardId === HYDRA_QUEEN_NIGHT) {
    return {valid:false,reason:'การ์ดต้นแบบยังไม่เปิดให้ร่าย',requiresTarget:false};
  }
  const fuel=card.cardId===EMBER_SPIRIT?getEmberSpiritFuel(state,playerId):[];
  if(emberGraveIds!==undefined&&(!Array.isArray(emberGraveIds)||emberGraveIds.length>5||
      new Set(emberGraveIds).size!==emberGraveIds.length||emberGraveIds.some(id=>!fuel.some(c=>c.instanceId===id))))
    return {valid:false,reason:'เลือกครีเชอร์สีแดงในสุสานตนเองสูงสุด 5 ใบ',requiresTarget:false};
  if(getCardDef(card.cardId).effects.some(e=>e.type==='INFECTION_EXILE') &&
    (greenGraveCreatures(state,playerId).length<8 || !player.hand.some(c=>c.instanceId!==instanceId&&findCardDef(c.cardId)?.infectionThreshold)))
    return {valid:false,reason:'ต้องมีครีเชอร์เขียวล้วน 8 ใบในสุสาน และการ์ด Infection ในมือ',requiresTarget:false};
  if(card.cardId==='gbr-v2-green-122'&&!player.deck.some(c=>{const d=findCardDef(c.cardId);return d?.type==='CREATURE'&&d.rarity!=='LEGENDARY';}))return {valid:false,reason:'ต้องมีครีเชอร์ที่ไม่ใช่ Legendary ในเด็ค',requiresTarget:false};
  if(getCardDef(card.cardId).effects.some(e=>e.type==='YELLOW_CHOICE'&&e.mode==='RESERVE')&&citadelReserves(state,playerId).length<2)
    return {valid:false,reason:'ต้องมีครีเชอร์ฝ่ายเราที่ Tap อย่างน้อย 2 ตัว',requiresTarget:false};
  if(getCardDef(card.cardId).effects.some(e=>e.type==='MIDAS_REDEPLOY') &&
    (getBoardMinions(player).length<2 || getFreeBoardSlots(player).length<1))
    return {valid:false,reason:'ต้องมีครีเชอร์ฝ่ายเรา 2 ตัวและช่องว่างอย่างน้อย 1 ช่อง',requiresTarget:false};
  const mode=getCardDef(card.cardId).effects.find(e=>e.type==='BATCH_NINE_HAND');
  if(mode?.type==='BATCH_NINE_HAND' && !batchNineHandCards(state,playerId,mode.mode,instanceId).length)
    return {valid:false,reason:'ไม่มีการ์ดในมือที่ตรงเงื่อนไข',requiresTarget:false};
  if(getCardDef(card.cardId).effects.some(e=>e.type==='BONE_BANK') && !batchNineGraveCards(state,playerId,'BONE_BANK').length)
    return {valid:false,reason:'ต้องมีการ์ดโครงกระดูกในสุสาน',requiresTarget:false};
  if(card.cardId===MILLION_YEAR_AMBER_FEAST&&!millionYearAmberLimit(player))
    return {valid:false,reason:'ต้องมีอำพันดึกดําบรรพ์ในสุสาน',requiresTarget:false};
  const cardDef = withInstanceManaCost(getCardDef(card.cardId), card, state, playerId,
    emberGraveIds?.length??Math.min(fuel.length,5));
  if(cardDef.id.startsWith('million-year-')){
    const reason=myrRequirement(state,playerId,cardDef.id);if(reason)return {valid:false,reason,requiresTarget:false};
  }
  if(cardDef.id==='manor-v2-055'&&(player.field?.cardId!=='dec12-black-051'||state.turnStep!=='COMBAT_TRICKS'||state.combat?.defendingPlayer!==playerId||state.combat.attackers.length<4))return {valid:false,reason:'ต้องมีคฤหาสน์และผู้โจมตีศัตรูอย่างน้อยสี่ตัว',requiresTarget:true};
  if(cardDef.id==='manor-v2-038'&&(!manorChoiceCandidates(state,playerId,'MANOR_CREATE_MAIDS').length||!getFreeBoardSlots(player).length))return {valid:false,reason:'ต้องมีมนุษย์ในสุสานและช่องว่าง',requiresTarget:false};
  if(cardDef.id==='manor-v2-010'&&!player.manorBloodContract)return {valid:false,reason:'ต้องใช้เลือดจากสัญญาเลือด',requiresTarget:true};
  if(cardDef.id==='manor-v2-032'&&!manorChoiceCandidates(state,playerId,'MANOR_CALL_DECK').length)return {valid:false,reason:'ต้องมีการ์ดคฤหาสน์ในเด็ค',requiresTarget:false};
  if(cardDef.id==='manor-v2-028'&&!getBoardMinions(player).some(m=>['dec12-black-086','manor-v2-005','dec13-purple-001','dec13-purple-002'].includes(m.cardId)))return {valid:false,reason:'ต้องมีวาเลเรียนหรือเอวานเจลีนบนสนาม',requiresTarget:false};
  if(cardDef.id==='manor-v2-039'&&player.field?.cardId!=='dec12-black-051')return {valid:false,reason:'ต้องมี Field คฤหาสน์แวมไพร์',requiresTarget:true};
  if(cardDef.id==='manor-v2-050'&&!getBoardMinions(player).some(m=>m.cardId==='dec12-black-044')&&!player.hand.some(c=>c.cardId==='dec12-black-044'))return {valid:false,reason:'ต้องมีคนรับใช้สาวฝั่งเรา',requiresTarget:false};
  if(cardDef.id==='manor-v2-015'&&getBoardMinions(player).some(m=>m.cardId===cardDef.id))return {valid:false,reason:'มีแวมไพร์อาวุโสแล้ว',requiresTarget:false};
  if(cardDef.id==='dec12-black-075'&&!manorChoiceCandidates(state,playerId,'MANOR_CLUMSY_HAND').length)return {valid:false,reason:'ต้องมีครีเชอร์คฤหาสน์แวมไพร์ในมือ',requiresTarget:false};
  if(cardDef.id==='dec13-midas-034'&&!hasMidasMine(player))return {valid:false,reason:'Midas Crown requires Gold Mine',requiresTarget:false};
  if(cardDef.id==='midas-campaign-012'&&(player.midasMoltenGold??0)<12)return {valid:false,reason:'ต้องมีทองหลอมเหลวอย่างน้อย 12',requiresTarget:false};
  if(cardDef.midasRequirement?.includes('ปราสาท')&&player.field?.cardId!==MIDAS_CASTLE_ID)return {valid:false,reason:'ต้องมีปราสาทไมดาส',requiresTarget:false};
  if(cardDef.midasRequirement?.includes('เหมืองแร่ทองคำ')&&!hasMidasMine(player))return {valid:false,reason:'ต้องมีเหมืองแร่ทองคำ',requiresTarget:false};
  if(cardDef.midasRequirement?.includes('เด็คตั้งต้น')&&!player.midasCampaignDeck)return {valid:false,reason:'ต้องมีไมดาสในเด็คตั้งต้น',requiresTarget:false};
  if(cardDef.id==='midas-campaign-014'&&(!getFreeBoardSlots(player).length||player.resources.YELLOW<1))return {valid:false,reason:'ต้องมีช่องว่างและทรัพยากรเหลืองอย่างน้อย 1',requiresTarget:false};
  if(cardDef.id==='midas-campaign-033'&&(player.midasRebel??0)<4)return {valid:false,reason:'ต้องมี Rebel อย่างน้อย 4',requiresTarget:false};
  if(cardDef.type==='ALTAR'&&cardDef.id!=='dec13-midas-034'&&player.altars?.every(a=>a!==null)) return {valid:false,reason:'Altar is full',requiresTarget:false};
  if(cardDef.id==='million-year-token-amber-prison'||cardDef.id==='million-year-004'||cardDef.id==='ccr-blue-141')return {valid:false,reason:'การ์ดนี้ทำงานอัตโนมัติ',requiresTarget:false};
  if((cardDef.id===BLOOD_CONTRACT||cardDef.id==='gray-v2-155'||cardDef.id===MIDAS_MINE_ID)&&cardDef.startOfGameContract)return {valid:false,reason:'สัญญาเปิดเผยตอนเริ่มเกมเท่านั้น',requiresTarget:false};
  const hpCost=cardDef.effects.reduce((sum,e)=>sum+(e.type==='PAY_HP'&&e.strictCost?e.amount:0),0);
  if(hpCost>0&&player.hero.hp<=hpCost)
    return {valid:false,reason:'ต้องเหลือ HP อย่างน้อย 1 หลังจ่าย',requiresTarget:false};
  if(cardDef.id==='black-v2-128'&&!canBlackV2Spirit(state,playerId))return {valid:false,reason:'ต้องมีผู้โจมตีฝ่ายตรงข้ามและการ์ด Soul Harvest ในสุสานเรา อย่างละ 2',requiresTarget:false};
  if(cardDef.id==='black-v2-126'&&!canBlackV2Deal(state,playerId))return {valid:false,reason:'ต้องมีการ์ดไม่ใช่ Legendary ในสุสานคู่แข่งอย่างน้อย 4 ใบ, HP มากกว่า 8 และสุสานไม่ติดกำแพง',requiresTarget:false};
  if(cardDef.id==='black-v2-129'&&blackV2DollCandidates(state,playerId).length<2)return {valid:false,reason:'ต้องมีครีเชอร์ในมือ 2 ใบ',requiresTarget:false};
  if(cardDef.id==='black-v2-152'&&!blackV2SwordCandidates(state,playerId).length)return {valid:false,reason:'ต้องมีครีเชอร์โครงกระดูกในสุสาน',requiresTarget:false};
  if(cardDef.id==='black-v2-121'&&player.hero.hp<=2*(MAX_CREATURE_SLOTS-getFreeBoardSlots(player).length))
    return {valid:false,reason:'HP ไม่พอสละสำหรับช่องที่ขาด',requiresTarget:false};
  if(cardDef.id==='black-v2-155'&&(player.hero.hp<=14||!getFreeBoardSlots(player).length))
    return {valid:false,reason:'ต้องมี HP มากกว่า 14 และช่องว่าง',requiresTarget:false};
  if(cardDef.id==='black-v2-157'&&(!getFreeBoardSlots(player).length||!player.graveyard.some(c=>{
    const def=findCardDef(c.cardId);
    return def?.type==='CREATURE'&&def.collectible&&!def.retired&&def.rarity!=='LEGENDARY'&&!c.createdToken&&(c.graveyardOriginalOwnerId??playerId)===playerId;
  })))return {valid:false,reason:'ต้องมีครีเชอร์ที่ชุบได้และช่องว่าง',requiresTarget:false};
  if(cardDef.id==='ccr-black-037'&&player.hero.hp<=4)
    return {valid:false,reason:'ต้องมี HP มากกว่า 4 เพื่อเรียกโกเล็ม',requiresTarget:false};
  if(cardDef.id===APE_BLOW&&!batchTwentyTwoHand(state,playerId,APE_BLOW).length)
    return {valid:false,reason:'ต้องมีสัตว์ค่าร่ายตั้งแต่ 8 ขึ้นไปในมือ',requiresTarget:false};
  if(cardDef.id===LEECH_HATCHERY&&batchTwentyTwoHand(state,playerId,LEECH_HATCHERY).length<2)
    return {valid:false,reason:'ต้องมีครีเชอร์เผ่าแวมไพร์อย่างน้อย 2 ใบในมือ',requiresTarget:false};
  if(cardDef.id===PANSA_SEED)return {valid:false,reason:'Giant Tree Seed grows in your graveyard',requiresTarget:false};
  if(cardDef.id===PANSA_GROVE&&!canSummonPansa(state,playerId))return {valid:false,reason:'An open slot for Giant Pansa is required',requiresTarget:false};
  if(cardDef.id===ANIMAL_GRAVE&&greenGraveCreatures(state,playerId).length<8)return {valid:false,reason:'At least 8 mono-Green creatures are required in your graveyard',requiresTarget:false};
  if(cardDef.id===CARRION_RAT&&!batchNineGraveCards(state,playerId,'CARRION_RAT').length)return {valid:false,reason:'No eligible creature in your graveyard',requiresTarget:false};
  if(cardDef.id===BLOODY_GRIN_ID&&player.hero.hp<=6)return {valid:false,reason:'ต้องมี HP มากกว่า 6 เพื่อจ่าย',requiresTarget:false};
  if(cardDef.id===emberId(16)&&player.hero.hp<=4)return {valid:false,reason:'ต้องมี HP มากกว่า 4 เพื่อจ่าย',requiresTarget:false};

  if(cardDef.id==='gray-v2-124'&&!getFreeBoardSlots(player).length)return {valid:false,reason:'ต้องมีช่องว่างสำหรับเรียกครีเชอร์',requiresTarget:false};
  if(cardDef.id==='gray-v2-122'&&getFreeBoardSlots(state.players[getOpponentId(playerId)]).length<2)return {valid:false,reason:'ต้องมีช่องว่างฝั่งศัตรูอย่างน้อย 2 ช่อง',requiresTarget:false};
  if(cardDef.id==='gray-v2-154'&&(state.clock.remainingMs[playerId]<1000||(xValue!==undefined&&xValue!==0&&(xValue<1||xValue>360||xValue*1000>state.clock.remainingMs[playerId]))))return {valid:false,reason:'เดิมพันได้ 1–360 วินาทีและไม่เกินเวลาที่เหลือ',requiresTarget:false};
  if(cardDef.id==='gray-v2-120'&&player.graveyard.length<4)return {valid:false,reason:'ต้องมีการ์ดในสุสาน 4 ใบ',requiresTarget:false};
  if(cardDef.id===timeId(18)&&player.timeTwoCoinTurn===state.turnNumber)return {valid:false,reason:'ใช้เหรียญสองด้านได้เทิร์นละครั้ง',requiresTarget:false};
  if (cardDef.onlyPlayableAt && state.timeOfDay !== cardDef.onlyPlayableAt) {
    return {valid:false, reason:cardDef.onlyPlayableAt === 'DAY' ? 'ร่ายได้เฉพาะกลางวัน' : 'ร่ายได้เฉพาะกลางคืน', requiresTarget:false};
  }
  if(cardDef.id===edenId(9)&&edenHandCandidates(state,playerId,'EDEN_POT').length<4)
    return {valid:false,reason:'ต้องมีการ์ดชื่อเต้าหู้ในมืออย่างน้อย 4 ใบ',requiresTarget:false};
  if(cardDef.id==='dec13-midas-012'&&!player.field)
    return {valid:false,reason:'ต้องมี Field ฝั่งเรา',requiresTarget:false};
  if(cardDef.id==='dec13-midas-015'&&player.hand.filter(c=>c.instanceId!==instanceId&&isMidasRecruit(c)).length<2)
    return {valid:false,reason:'ต้องมีครีเชอร์ค่าร่ายไม่เกิน 3 จำนวน 2 ใบในมือ',requiresTarget:false};
  if (cardDef.id === MIDAS_SUPPORT_IDS.redeploy && !hasMidasRedeploySpace(state,playerId)) {
    return {valid:false,reason:'ต้องมีครีเชอร์ฝ่ายเรา 2 ตัวและช่องว่าง',requiresTarget:false};
  }
  if(cardDef.id===GRAY_CORE.center && !isBoardSlotAvailable(player,3))
    return {valid:false,reason:'ช่อง Center ต้องว่างและลงครีเชอร์ได้',requiresTarget:false};
  if((cardDef.id.startsWith('dec12-gray-')||cardDef.id.startsWith('gray-v2-')) && grayV2CardTimeCost(state,playerId,cardDef.selfClockCostMs??0)>state.clock.remainingMs[playerId])
    return {valid:false,reason:'เวลาแข่งขันไม่พอจ่าย',requiresTarget:false};

  const greatBlade=cardDef.effects.find(e=>e.type==='GREAT_BLADE_FUEL');
  if (greatBlade && !greatBladePayment(player.hand,greatBlade.mode))
    return {valid:false,reason:'มีดบนมือไม่ครบตามเงื่อนไข',requiresTarget:false};
  if (cardDef.effects.some(e=>e.type==='BURY_HAND_CREATURE') && !player.hand.some(c=>c.instanceId!==instanceId&&findCardDef(c.cardId)?.type==='CREATURE'))
    return {valid:false,reason:'ต้องมีครีเชอร์บนมือเพื่อส่งลงสุสาน',requiresTarget:false};
  if (cardDef.boardSlotPair?.scope === 'TAPPED_FIELD' && !getBoardSlotPairOptions(playerId,cardDef.boardSlotPair,state).length)
    return {valid:false,reason:'ไม่มี Field ที่ Tap อยู่',requiresTarget:false};
  if (cardDef.requiresAvailableMana && player.manaPool[cardDef.requiresAvailableMana.color] < cardDef.requiresAvailableMana.amount) {
    return { valid:false, reason:'Not enough available mana', requiresTarget:false };
  }
  if (cardDef.effects.some(effect => effect.type === 'MODIFY_COLOR_MAX_MANA' &&
      effect.requireFullReduction && player.maxManaPool[effect.color] < -effect.amount)) {
    return { valid:false, reason:'Max Mana ไม่พอสำหรับทำลาย', requiresTarget:false };
  }
  const graveCost = cardDef.effects.find(effect=>effect.type==='FILL_BOARD_FROM_GRAVE_COST');
  if (graveCost?.type==='FILL_BOARD_FROM_GRAVE_COST' &&
      player.graveyard.filter(entry=>entry.cardId!==graveCost.cardId).length<graveCost.count) {
    return {valid:false,reason:'การ์ดที่ไม่ใช่โครงกระดูกสุสานในสุสานไม่พอ',requiresTarget:false};
  }
  const recycleMaid=cardDef.effects.find(effect=>effect.type==='RECYCLE_MANOR_MAID');
  if (recycleMaid && !player.board.some(m=>m?.cardId===recycleMaid.cardId) &&
      !(recycleMaid.allowHand && player.hand.some(c=>c.cardId===recycleMaid.cardId))) {
    return {valid:false,reason:'ไม่มีคนรับใช้สาวคฤหาสน์แวมไพร์ในโซนที่ใช้ได้',requiresTarget:false};
  }
  const swordCost = cardDef.effects.find(effect=>effect.type==='SWORD_GRAVE_DISARM');
  if (swordCost?.type==='SWORD_GRAVE_DISARM' && player.graveyard.filter(c=>c.cardId===swordCost.cardId).length<swordCost.count) {
    return {valid:false,reason:'ต้องมีดาบน้ำบินในสุสานครบ 8 ใบ',requiresTarget:false};
  }
  const sacrifice = cardDef.effects.find(effect=>effect.type==='EXILE_HASTE_FROM_GRAVEYARD');
  if(sacrifice?.type==='EXILE_HASTE_FROM_GRAVEYARD' && player.graveyard.filter(entry=>{
    const d=findCardDef(entry.cardId);return d?.type==='CREATURE' && d.keywords.includes('HASTE');
  }).length<sacrifice.count) return {valid:false,reason:'ต้องมีครีเชอร์ Haste ในสุสานเพียงพอ',requiresTarget:false};
  if (cardDef.effects.some(effect => effect.type === 'TRAIN_MARKED_HAND_CREATURE') &&
      !player.hand.some(canChooseForgeDrill)) {
    return { valid: false, reason: 'Choose a Creature in your current hand', requiresTarget: false };
  }
  const validTargets = getValidTargetsForRequirement(
    state,
    playerId,
    cardDef.targetRequirement,
  ).filter((t) => getTargetRejectionReason(state, playerId, cardDef, t) === null);

  const inactiveTimedEtb = cardDef.type === 'CREATURE' && cardDef.effects.length > 0
    && cardDef.effects.every(effect => effect.type === 'DRAIN_TARGET' && effect.onlyAt && effect.onlyAt !== state.timeOfDay);
  const requiresTarget =
    inactiveTimedEtb ? false : cardDef.multiCreatureTargets ? true : cardDef.targetRequirement === 'NONE'
      ? false
      : cardDef.type === 'CREATURE'
        ? validTargets.length > 0
        : true;

  const isControllerMainStep =
    state.activePlayer === playerId &&
    (state.turnStep === 'MAIN_1' || state.turnStep === 'MAIN_2');

  const isInstantPriorityWindow =
    (cardDef.type === 'INSTANT' || cardDef.alsoCombatTricks === true) &&
    state.turnStep === 'COMBAT_TRICKS' &&
    state.combat !== null &&
    state.combat.priorityPlayer === playerId;

  if (cardDef.requiresDayWithBoardAttack !== undefined &&
      (state.timeOfDay !== 'DAY' || !Object.values(state.players).some(side =>
        getBoardMinions(side).some(m => getEffectiveCreatureStats(state,m).attack >= cardDef.requiresDayWithBoardAttack!)))) {
    return {valid:false,reason:'ต้องเป็นกลางวันและมีครีเชอร์ ATK ถึงเกณฑ์บนสนาม',requiresTarget};
  }

  if (cardDef.storeBlueManaOnFirstCast && !isControllerMainStep) {
    return {valid:false,reason:'Water Flask can only be cast during your Main Phase',requiresTarget};
  }
  if(cardDef.id==='ccr-black-091'&&!(isControllerMainStep&&state.turnStep==='MAIN_1')){
    return {valid:false,reason:'ใช้ได้เฉพาะ Main Phase แรก',requiresTarget};
  }
  if(cardDef.id==='ccr-blue-140'&&fifteenGraveCandidates(state,playerId,'REND_TWIN').length<14){
    return {valid:false,reason:'ต้องมีมีดวารีหรือเหมันต์รวม 14 ใบในสุสาน',requiresTarget};
  }
  if(cardDef.opponentTurnOnly && state.activePlayer===playerId)return {valid:false,reason:'ร่ายได้เฉพาะเทิร์นคู่แข่ง',requiresTarget};
  if (cardDef.castWindow === 'COMBAT_TRICKS' && !isInstantPriorityWindow) {
    return { valid: false, reason: 'Card requires Combat Tricks priority', requiresTarget };
  }

  if (!isControllerMainStep && !isInstantPriorityWindow) {
    return {
      valid: false,
      reason:
        cardDef.type === 'INSTANT'
          ? 'Cannot cast Instant without priority'
          : 'Creatures, Sorceries, and Fields can only be played in Main Phase',
      requiresTarget,
    };
  }

  if (cardDef.minEnemyAttackers !== undefined &&
      (!state.combat || state.combat.attackingPlayer === playerId ||
       state.combat.attackers.length < cardDef.minEnemyAttackers)) {
    return { valid: false, reason: 'Not enough declared enemy attackers', requiresTarget };
  }
  if (cardDef.effects.some(e=>e.type==='PURPLE_SIDE'&&e.action==='PAIN_SPELL') && player.hero.hp>30) {
    return {valid:false,reason:'ฮีโร่ต้องมี HP ไม่เกิน 30',requiresTarget};
  }
  if (cardDef.effects.some(e=>e.type==='PURPLE_SIDE'&&e.action==='RISK_HEALING') && player.hero.hp>15) {
    return {valid:false,reason:'ฮีโร่ต้องมี HP ไม่เกิน 15',requiresTarget};
  }
  if (cardDef.whiteHeroHpBelow !== undefined && player.hero.hp >= cardDef.whiteHeroHpBelow) {
    return {valid:false,reason:`ฮีโร่ต้องมี HP ต่ำกว่า ${cardDef.whiteHeroHpBelow}`,requiresTarget};
  }
  const minimumBoardLead=cardDef.minEnemyBoardLead ?? cardDef.multiCreatureTargets?.minEnemyBoardLead;
  if (minimumBoardLead !== undefined && getBoardMinions(state.players[getOpponentId(playerId)]).length-getBoardMinions(player).length < minimumBoardLead) {
    return {valid:false,reason:'Opponent must have enough more creatures',requiresTarget};
  }
  if (cardDef.multiCreatureTargets &&
      getMultiCreatureSelections(state, playerId, instanceId).length === 0) {
    return { valid: false, reason: 'No valid creature target group', requiresTarget };
  }

  const minX = getMinimumX(cardDef.manaCost);
  // Omitting X is a UI/priority preflight. A submitted cast must satisfy the printed minimum.
  const playableMana={...midasPlayableMana(player,instanceId)};
  playableMana.BLUE+=blueReserve(state,playerId,cardDef);
  const chosenX = cardDef.xMustUseAllOf ? Math.min(40,playableMana[cardDef.xMustUseAllOf]) : xValue ?? minX;
  if (!Number.isInteger(chosenX) || chosenX < 0) {
    return { valid: false, reason: 'Invalid X value', requiresTarget };
  }
  if(cardDef.id==='manor-v2-022'&&![7,8,15].includes(chosenX)||(cardDef.id==='dec12-black-081'||cardDef.id==='manor-v2-010')&&![4,5].includes(chosenX))return {valid:false,reason:'เลือกค่าร่ายตามเมนู',requiresTarget};
  if(cardDef.manaCost.maxX!==undefined&&chosenX>cardDef.manaCost.maxX)
    return {valid:false,reason:`Choose an X of at most ${cardDef.manaCost.maxX}`,requiresTarget};
  if (chosenX < minX) {
    return { valid: false, reason: `Choose an X of at least ${minX}`, requiresTarget };
  }

  if(cardDef.id==='manor-v2-010'&&player.resources.BLACK<chosenX)return {valid:false,reason:'เลือดไม่เพียงพอ',requiresTarget};
  if (cardDef.graveResourceCost && player.resources[cardDef.graveResourceCost.color] < cardDef.graveResourceCost.amount) {
    return {valid:false,reason:'Not enough graveyard resources',requiresTarget};
  }
  const effectiveX = getEffectiveXCost(state, cardDef, chosenX);
  if(cardDef.id===FROST_AVATAR_RITUAL){
    const choices=getFrostAvatarOptions(state,playerId);
    if(!choices.length||(xValue!==undefined&&!choices.includes(chosenX)))
      return {valid:false,reason:'ต้องมีช่องว่าง มานาฟ้าสูงสุดอย่างน้อย 4 และหยดน้ำอย่างน้อย 1',requiresTarget};
  }
  if (cardDef.maxManaX && effectiveX > Math.min(cardDef.maxManaX.cap,player.maxManaPool[cardDef.maxManaX.color])) {
    return {valid:false,reason:'Insufficient maximum mana for chosen X',requiresTarget};
  }
  if (cardDef.graveyardCardX && chosenX > player.graveyard.filter(c=>c.cardId===cardDef.graveyardCardX).length) {
    return {valid:false,reason:'โครงกระดูกสุสานของฝ่ายเราไม่พอ',requiresTarget};
  }
  if (!canAffordManaCost(playableMana, cardDef.manaCost, cardDef.maxManaX || cardDef.graveyardCardX || cardDef.id===FROST_AVATAR_RITUAL ? 0 : effectiveX)) {
    return { valid: false, reason: 'Not enough mana', requiresTarget };
  }

  if (
    cardDef.type !== 'CREATURE' &&
    cardDef.effects.some((e) => e.type === 'SET_TIME_OF_DAY' && !e.force) &&
    state.dayNightShiftCooldownRounds > 0
  ) {
    return {
      valid: false,
      reason: `ยังไม่สามารถเปลี่ยนช่วงเวลากลางวัน/กลางคืนได้ (คูลดาวน์อีก ${state.dayNightShiftCooldownRounds} รอบ)`,
      requiresTarget,
    };
  }

  if (cardDef.type === 'CREATURE') {
    const titan = cardDef.keywords.includes('TITAN');
    const legalSlot = (slot: number) => titan
      ? isBoardSlotOpen(player, slot) && chooseTitanLockSlot(player, slot) !== undefined
      : isBoardSlotAvailable(player, slot);
    if (!Array.from({length: MAX_CREATURE_SLOTS}, (_, i) => i).some(legalSlot)) {
      return { valid: false, reason: 'Board is full', requiresTarget };
    }
    if (slotIndex !== undefined) {
      if (
        !Number.isInteger(slotIndex) ||
        slotIndex < 0 ||
        slotIndex >= MAX_CREATURE_SLOTS
      ) {
        return { valid: false, reason: 'Invalid creature slot index', requiresTarget };
      }
      if (!legalSlot(slotIndex)) {
        return { valid: false, reason: 'Creature slot is occupied or locked', requiresTarget };
      }
    }
  }

  if (
    !cardDef.multiCreatureTargets && cardDef.type !== 'CREATURE' &&
    cardDef.targetRequirement !== 'NONE' &&
    validTargets.length === 0
  ) {
    return { valid: false, reason: 'No valid targets for spell', requiresTarget: true };
  }

  return { valid: true, requiresTarget };
}

/**
 * Validates whether a creature or Field card on the board can activate its ActivatedAbility.
 */
export function getValidAbilityTargets(state:GameState, playerId:PlayerId, ability:ActivatedAbility, sourceInstanceId?:string):TargetRef[] {
  const sacrificesNonHydra=ability.effects.some(effect=>effect.type==='HYDRA_QUEEN_SACRIFICE');
  const boneDigester=ability.effects.some(e=>e.type==='BONE_DIGESTION');
  const tofu=ability.effects.some(e=>e.type==='WHITE_EDEN'&&e.action==='GRANT_HASTE');
  const forge=ability.effects.some(e=>e.type==='RED_EMBER'&&e.action==='SUNFORGE_TAP');
  const police=ability.effects.some(effect=>effect.type==='GRAY_TEMPO'&&effect.action==='GROUND');
  return getValidTargetsForRequirement(state,playerId,ability.targetRequirement).filter(target =>
    (ability.id!=='w7-azrael-judgment'||target.kind==='MINION'&&(findMinionByInstanceId(state,target.instanceId)?.w7Sin??0)>0)&&
    (!ability.excludesSource || target.kind !== 'MINION' || target.instanceId !== sourceInstanceId) &&
    (!sacrificesNonHydra || (target.kind==='MINION' && (() => {
      const victim=findMinionByInstanceId(state,target.instanceId);
      const def=victim&&findCardDef(victim.cardId);
      return !!def&&!hasHydraName(def.name,def.nameEn);
    })())) &&
    (!boneDigester||target.kind==='MINION'&&!isUndeadOrDarkness(findMinionByInstanceId(state,target.instanceId)?.cardId??''))&&
    (!tofu||target.kind==='MINION'&&findCardDef(findMinionByInstanceId(state,target.instanceId)?.cardId??'')?.name.includes('เต้าหู้')===true)&&
    (!forge||target.kind==='MINION'&&(()=>{const m=findMinionByInstanceId(state,target.instanceId);return !!m&&!state.players[playerId].emberForgedIds?.includes(m.instanceId)&&findCardDef(m.cardId)?.colors.includes('RED')===true;})())&&
    (!police||target.kind==='MINION'&&hasKeyword(findMinionByInstanceId(state,target.instanceId)!,'FLYING',state))&&
    (!ability.targetFilter || target.kind === 'MINION' && (() => {
      const minion=findMinionByInstanceId(state,target.instanceId);
      return !!minion && checkCreatureTargetFilter(state,minion,ability.targetFilter) === null;
    })()) &&
    checkDestroyCaps(state,ability.effects,target) === null &&
    (!ability.maxTargetRarity || (target.kind==='MINION' &&
      RARITY_RANK[findCardDef(findMinionByInstanceId(state,target.instanceId)?.cardId ?? '')?.rarity ?? 'LEGENDARY']<=RARITY_RANK[ability.maxTargetRarity])) &&
    (!ability.excludedTargetCardId || target.kind !== 'MINION' ||
      findMinionByInstanceId(state,target.instanceId)?.cardId !== ability.excludedTargetCardId));
}

import {royalTargets} from './skeletonKing';

export function canActivateAbility(
  state: GameState,
  playerId: PlayerId,
  sourceKind: 'MINION' | 'FIELD',
  instanceId: string,
  abilityId: string,
  xValue = 0,
  paymentMode?: import('./types').AbilityPaymentMode,
): PlayCardValidationResult {
  if (isGrayAfk(state, playerId)) return {valid:false,reason:'AFK: only ending your turn is allowed',requiresTarget:false};
  if (state.phase !== 'PLAYING') {
    return { valid: false, reason: 'Match is not in PLAYING phase', requiresTarget: false };
  }
  if (state.activePlayer !== playerId) {
    return { valid: false, reason: 'Not your turn', requiresTarget: false };
  }
  if (state.turnStep !== 'MAIN_1' && state.turnStep !== 'MAIN_2') {
    return {
      valid: false,
      reason: 'Abilities can only be activated during Main Phase',
      requiresTarget: false,
    };
  }

  const player = state.players[playerId];
  const minionSource =
    sourceKind === 'MINION'
      ? player.board.find((m) => m?.instanceId === instanceId) ?? undefined
      : undefined;
  const fieldSource =
    sourceKind === 'FIELD' && player.field?.instanceId === instanceId
      ? player.field
      : undefined;
  const source = minionSource ?? fieldSource;

  if (!source) {
    return { valid: false, reason: 'Ability source not found on board', requiresTarget: false };
  }

  if(minionSource?.myrSeal)return {valid:false,reason:'เป้าหมายถูกผนึก',requiresTarget:false};
  if(abilityId?.startsWith('myr-')){
    const reason=myrRequirement(state,playerId,abilityId);if(reason)return {valid:false,reason,requiresTarget:false};
  }
  if(minionSource?.diveState&&(minionSource.cardId!==LEVIATHAN_ID||minionSource.diveState.dueAfter!==undefined||minionSource.leviathanDiveUsed))return {valid:false,reason:'ครีเชอร์อยู่ใต้น้ำ',requiresTarget:false};
  const cardDef = findCardDef(source.cardId);
  if(cardDef?.tofuCampaignRow&&!tofuAbilityAvailable(state,playerId,cardDef.tofuCampaignRow))return {valid:false,reason:"วัตถุดิบหรือทรัพยากรไม่เพียงพอ หรือกำลัง Cook",requiresTarget:false};
  const ability = [cardDef?.activatedAbility,cardDef?.secondaryActivatedAbility].find(a=>a?.id===abilityId);
  if (!cardDef || !ability || ability.id !== abilityId) {
    return { valid: false, reason: 'Activated ability not found on card', requiresTarget: false };
  }

  if(cardDef.id==='gray-v2-090'&&(state.turnStep!=='MAIN_1'||player.grayV2ActedAtTurn===state.turnNumber))return {valid:false,reason:'ต้องพักผ่อนก่อนเริ่มเล่นในเทิร์นนี้',requiresTarget:false};
  if(cardDef.id==='gray-v2-125'&&(ability.id==='gray-v2-125-roll'?state.clock.remainingMs[playerId]<5000:((fieldSource?.grayV2MallPoints??0)<6)))return {valid:false,reason:'เวลา หรือแต้มในห้างไม่พอ',requiresTarget:false};
  if(cardDef.id===gbrRedId(124)&&(minionSource?.gbrRedValkarianDiscarded??0)>=4)return {valid:false,reason:'วัลคาเรียนทิ้งการ์ดครบ 4 ใบแล้ว',requiresTarget:false};
  if(cardDef.id===gbrRedId(124)&&!player.hand.length)return {valid:false,reason:'ต้องมีการ์ดบนมืออย่างน้อย 1 ใบเพื่อทิ้ง',requiresTarget:false};
  if(cardDef.id===gbrRedId(136)&&!getBoardMinions(player).some(m=>m.health>0&&isMonoRed(findCardDef(m.cardId))))return {valid:false,reason:'Requires a Red creature',requiresTarget:false};
  if((cardDef.id===timeId(5)||cardDef.id===TIME_DRAGON||cardDef.id==='dec12-gray-011')&&state.clock.remainingMs[playerId]<(cardDef.id==='dec12-gray-011'?45000:20000))return {valid:false,reason:'เวลาแข่งขันไม่พอจ่าย',requiresTarget:false};
  if(cardDef.id===TIME_DRAGON&&(minionSource?.timeDragonAwake||minionSource?.timeDragonAttemptTurn===state.turnNumber&&(minionSource.timeDragonAttemptCount??0)>=3))return {valid:false,reason:'มังกรตื่นแล้วหรือพยายามครบ 3 ครั้งในเทิร์นนี้',requiresTarget:false};
  if(ability.id==='royal-command'){
    if((minionSource?.souls??0)<2)return {valid:false,reason:'ต้องมีอย่างน้อย 2 Soul',requiresTarget:false};
    if(!royalTargets(state,playerId,true).length)return {valid:false,reason:'ต้องมีช่องว่างและครีเชอร์ในสุสานค่าร่ายไม่เกิน 5',requiresTarget:false};
  }
  if(ability.id==='manor-chef-order'&&player.scheduledBlueEffects?.some(e=>e.cardId==='dec12-black-047'&&e.sourceInstanceId===instanceId))return {valid:false,reason:'พ่อครัวกำลังทำอาหาร',requiresTarget:false};
  if(ability.id==='manor-eva-craft'&&minionSource?.manorDayCraftTurn===state.turnNumber&&(minionSource.manorDayCraftCount??0)>=2)return {valid:false,reason:'Corpsecraft ใช้ครบสองครั้งต่อเทิร์น',requiresTarget:false};
  if(ability.corpsecraft && (chooseFreeBoardSlot(player)===undefined ||
      batchNineGraveCards(state,playerId,'CORPSECRAFT').reduce((sum,c)=>sum+printedCost(c),0)<ability.corpsecraft)) {
    return {valid:false,reason:'Corpsecraft ต้องมีช่องว่างและค่าร่ายรวมในสุสานถึงขั้นต่ำ',requiresTarget:false};
  }
  if(ability.heroHpCost && player.hero.hp<=ability.heroHpCost)
    return {valid:false,reason:'HP ฮีโร่ไม่พอจ่าย',requiresTarget:false};
  if (ability.onlyAt && state.timeOfDay !== ability.onlyAt) {
    return {valid:false, reason:ability.onlyAt === 'DAY' ? 'ใช้ความสามารถได้เฉพาะกลางวัน' : 'ใช้ความสามารถได้เฉพาะกลางคืน', requiresTarget:false};
  }
  if(cardDef.id===FROST_QINGLING) {
    if(minionSource?.frostAbilityTurn===state.turnNumber&&(minionSource.frostAbilityUses??0)>=2)
      return {valid:false,reason:'ใช้ความสามารถครบ 2 ครั้งแล้ว',requiresTarget:false};
    if(!hasFrostBladeInHand(state,playerId))
      return {valid:false,reason:'ต้องมีมีดน้ำบิน มีดน้ำแข็งบิน หรือดาบน้ำบินในมือ',requiresTarget:false};
    if(xValue!==0)return {valid:false,reason:'ความสามารถนี้ทิ้งคมดาบที่เข้าเงื่อนไขทั้งหมด โดยไม่ต้องเลือกจำนวน',requiresTarget:false};
  }
  if(ability.id==='midas-campaign-3-activate'&&!player.hand.some(c=>{const d=findCardDef(c.cardId);const cost=d?withInstanceManaCost(d,c,state,playerId).cost:0;return c.cardId==='midas-campaign-aux-70'||c.cardId==='midas-campaign-aux-71'||c.cardId==='midas-campaign-aux-72'||(d?.colors.length===1&&d.colors[0]==='YELLOW'&&cost>0&&cost<=(player.midasMoltenGold??0));}))return {valid:false,reason:'ไม่มีทองหรือการ์ดที่เคลือบได้',requiresTarget:false};
  if(ability.id==='midas-campaign-6-activate'&&!player.hand.some(c=>c.cardId==='midas-campaign-aux-71'))return {valid:false,reason:'ต้องมีทองคำใหญ่ 1 ใบ',requiresTarget:false};
  if(ability.id==='midas-campaign-8-activate'&&!player.hand.some(c=>c.cardId==='midas-campaign-aux-70'||c.cardId==='midas-campaign-aux-71'||c.cardId==='midas-campaign-aux-72'))return {valid:false,reason:'ต้องมีทองคำเล็ก ทองคำใหญ่ หรือลังทองคำ',requiresTarget:false};
  if(ability.id==='midas-campaign-21-activate'&&player.hand.filter(c=>c.cardId==='midas-campaign-aux-70').length<2)return {valid:false,reason:'ต้องมีทองคำเล็ก 2 ใบ',requiresTarget:false};
  if(ability.id==='midas-campaign-28-activate'&&((player.resources.YELLOW??0)<2||(player.midasInnerMinePoints??0)<2))return {valid:false,reason:'ทรัพยากรหรือแต้มทองไม่พอ',requiresTarget:false};
  if(ability.id==='midas-castle-miners' &&!player.hand.some(c=>c.cardId==='dec13-midas-009'||c.cardId==='dec13-midas-010'))
    return {valid:false,reason:'ต้องมีก้อนทองในมือเพื่อจ่าย',requiresTarget:false};
  if (cardDef.id === MIDAS_SUPPORT_IDS.village && midasVillageCandidates(state, playerId).length < 2) {
    return {valid:false,reason:'ต้องมีครีเชอร์ค่าร่าย 0 บนสนามฝ่ายเรา 2 ตัว',requiresTarget:false};
  }
  const validTargets = getValidAbilityTargets(state,playerId,ability,instanceId);
  const requiresTarget = ability.targetRequirement !== 'NONE';

  const mask=minionSource?.whiteAureliaMask??0;
  const restoring=cardDef.whiteAurelia&&xValue>0&&(xValue&mask)!==0;
  const taps=ability.tapSelf||restoring;
  if(cardDef.whiteAurelia&&minionSource){
    const canSurrender=mask!==7&&minionSource.edenAureliaSurrenderTurn!==state.turnNumber;
    const canRestore=mask!==0&&!minionSource.tapped&&!minionSource.summoningSickness&&!isFrozen(minionSource.statuses)&&!getWhiteZone(state,minionSource,'BOUNDARY');
    if(xValue===0&&!canSurrender&&!canRestore || xValue>0&&(restoring?((xValue&mask)!==xValue||!canRestore):!canSurrender))
      return {valid:false,reason:'เลือกสละหรือคืนพรทีละแบบ ตามเงื่อนไขการใช้ในเทิร์นนี้',requiresTarget:false};
  }
  if (taps && minionSource && isFrozen(minionSource.statuses)) {
    return {
      valid: false,
      reason: 'สิ่งมีชีวิตถูกแช่แข็ง (Freeze) ไม่สามารถใช้ความสามารถได้',
      requiresTarget,
    };
  }

  if (fieldSource?.cardId===HEROIC_MONUMENT && !allowedMonumentOptions(state,playerId).length)
    return {valid:false,reason:'No Heroism option is available',requiresTarget};
  if (fieldSource?.cardId===CANOPY_ID && !canopyEnemies(state.players[playerId==='player'?'ai':'player']).length)
    return {valid:false,reason:'ไม่มีครีเชอร์ศัตรูบนผิวน้ำ',requiresTarget};

  if (fieldSource?.ownerTurnAbilityCooldown) {
    return {valid:false,reason:'Field ability is cooling down on its owner’s turns',requiresTarget};
  }
  if (cardDef.id==='dec12-black-033' && (player.doomActivations??0)>=2) {
    return {valid:false,reason:'DOOM ใช้ครบ 2 ครั้งต่อผู้เล่นในเกมนี้แล้ว',requiresTarget};
  }
  if(cardDef.id==='aqua_shifter'&&minionSource?.frostAbilityTurn===state.turnNumber&&(minionSource.frostAbilityUses??0)>=2)return {valid:false,reason:'Used twice this turn',requiresTarget};
  if(cardDef.id==='dec11-blue-035'&&state.timeOfDay!=='NIGHT'&&(minionSource?.gbrBlueBank??0)<12)return {valid:false,reason:'Requires 12 stored Blue mana',requiresTarget};
  if(cardDef.id===GBR_TOWER&&(player.manaPool.BLUE<1||(fieldSource?.gbrBlueReserve??0)>=10 || !Number.isInteger(xValue)||xValue<0||xValue>(10-(fieldSource?.gbrBlueReserve??0))))return {valid:false,reason:'Tower reserve is full or X too high',requiresTarget};
  if (ability.usesPerInstance !== undefined && (source.activatedUseCount ?? 0) >= ability.usesPerInstance) {
    return { valid:false, reason:'Ability has reached its per-card limit', requiresTarget };
  }
  if (fieldSource && ability.fieldUsesPerTurn !== undefined &&
      (player.fieldAbilityUsesThisTurn?.[ability.id] ?? 0) >= canopyFieldLimit(fieldSource,ability.fieldUsesPerTurn)) {
    return {valid:false,reason:'ใช้ความสามารถ Field ครบจำนวนครั้งของเทิร์นนี้แล้ว',requiresTarget};
  }
  if(cardDef.id===GBR_XINGLING&&minionSource&&(minionSource.gbrXinglingUsedTurn===state.turnNumber||xinglingModesUsed(minionSource.gbrXinglingMask)>=XINGLING_MODE_COUNT))
    return {valid:false,reason:'ซิงหลิงใช้ความสามารถครบแล้วหรือใช้ไปแล้วในเทิร์นนี้',requiresTarget};
  if (ability.oncePerTurn && source.activatedUsedThisTurn) {
    return {
      valid: false,
      reason: 'Ability already activated this turn',
      requiresTarget,
    };
  }

  if (taps && minionSource && hasKeyword(minionSource, 'UNTAPPABLE', state)) {
    return { valid:false, reason:'ต้องทำให้ครีเชอร์เหนื่อยเพื่อจ่ายค่าความสามารถ', requiresTarget };
  }

  if (minionSource && (!cardDef.whiteAurelia||taps) && getWhiteZone(state,minionSource,'BOUNDARY')) return {valid:false,reason:'เขตแดนแห่งแสง: ใช้ Tap ไม่ได้',requiresTarget};
  if (taps && source.tapped) {
    return { valid: false, reason: 'Source is tapped', requiresTarget };
  }

  if (
    minionSource &&
    taps &&
    minionSource.summoningSickness &&
    !hasKeyword(minionSource, 'HASTE', state)
  ) {
    return {
      valid: false,
      reason: 'Creature has summoning sickness',
      requiresTarget,
    };
  }

  if (
    ability.effects.some((e) => e.type === 'SET_TIME_OF_DAY' && !e.force) &&
    state.dayNightShiftCooldownRounds > 0
  ) {
    return {
      valid: false,
      reason: `ยังไม่สามารถเปลี่ยนช่วงเวลากลางวัน/กลางคืนได้ (คูลดาวน์อีก ${state.dayNightShiftCooldownRounds} รอบ)`,
      requiresTarget,
    };
  }

  if (cardDef.id===LEVIATHAN_ID&&xValue!==0&&!canUseLeviathanMask(xValue,minionSource))return {valid:false,reason:'Choose exactly two different spells',requiresTarget};
  if (!Number.isInteger(xValue) || xValue < 0 || (cardDef.whiteAurelia && xValue>7)) {
    return { valid: false, reason: 'Invalid X value', requiresTarget };
  }

  const luck=ability.effects.find(e=>e.type==='GRAY_V2'&&(e.action==='DICE_CAT'||e.action==='TICKET_LUCK'));
  if(luck&&luck.type==='GRAY_V2'){
    if(state.clock.remainingMs[playerId]<10000)return {valid:false,reason:'เวลาแข่งขันไม่พอจ่าย',requiresTarget};
    if((minionSource?.grayV2LuckWins??0)>=(luck.action==='DICE_CAT'?1:2))return {valid:false,reason:'ใช้สำเร็จครบจำนวนแล้ว',requiresTarget};
  }
  if(ability.effects.some(e=>e.type==='GRAY_TEMPO'&&e.action==='GROUND')&&state.clock.remainingMs[playerId]<GRAY_TEMPO_POLICE_COST_MS)
    return {valid:false,reason:'เวลาแข่งขันไม่พอจ่าย',requiresTarget};

  if(cardDef.id.startsWith('dec12-gray-') && ability.effects.some(e=>e.type==='SPEND_CLOCK_BUFF'&&e.seconds*1000>state.clock.remainingMs[playerId]))
    return {valid:false,reason:'เวลาแข่งขันไม่พอจ่าย',requiresTarget};

  if(cardDef.id===emberId(2)&&player.hero.hp<=2)return {valid:false,reason:'ต้องมี HP มากกว่า 2 เพื่อจ่าย',requiresTarget};
  if(cardDef.id===EMBER_EMPEROR&&(minionSource?.enteredBoardAtTurn===state.turnNumber||!Number.isInteger(xValue)||xValue<0||xValue>3||
      (xValue===3&&getFreeBoardSlots(player).length===0)))return {valid:false,reason:'ยังใช้คำบัญชานี้ไม่ได้',requiresTarget};
  if(cardDef.id==='black-v2-079'&&!getFreeBoardSlots(player).length&&!ability.effects.some(e=>e.type==='SUMMON_TOKEN'&&e.tokenCardId==='dec12-black-002'))return {valid:false,reason:'ต้องมีช่องว่าง',requiresTarget};
  if(cardDef.id==='black-v2-156'&&player.graveyard.filter(c=>{
    const d=findCardDef(c.cardId);return d?.collectible&&!d.retired&&d.rarity!=='LEGENDARY'&&!c.createdToken&&(c.graveyardOriginalOwnerId??playerId)===playerId;
  }).length<1)return {valid:false,reason:'ต้องมีการ์ดในสุสานที่ใช้ได้อย่างน้อย 1 ใบ',requiresTarget};
  if (ability.graveResourceCost && player.resources[ability.graveResourceCost.color] < (cardDef.id==='black-v2-125'?blackNecropolisCost(source.activatedUseCount):emberAbilityFlame(state,playerId,cardDef.id,ability.graveResourceCost.amount))) {
    return {valid:false, reason:'Not enough graveyard resources', requiresTarget};
  }
  if (ability.effects.some(e=>e.type==='RANDOM_GROUNDED_ENEMY_DAMAGE') &&
      !getBoardMinions(state.players[getOpponentId(playerId)]).some(m=>!hasKeyword(m,'FLYING',state))) {
    return {valid:false,reason:'No grounded enemy creature',requiresTarget};
  }
  if (ability.effects.some(effect => effect.type === 'OCTOPUS_GRAPPLE') &&
      (!minionSource || !getOctopusGrappleTarget(state, minionSource))) {
    return { valid: false, reason: 'ตรงข้ามต้องมีครีเชอร์ศัตรูที่ ATK ต่ำกว่าและทำให้เหนื่อยล้าได้', requiresTarget };
  }
  if (paymentMode !== undefined && !ability.paymentOptions?.some(option=>option.mode===paymentMode)) {
    return { valid:false, reason:'Invalid activation payment option', requiresTarget };
  }
  if (ability.paymentOptions) {
    const legal = ability.paymentOptions.some(option =>
      (paymentMode === undefined || paymentMode === option.mode) &&
      (option.mode === 'MAX_MANA' ? player.maxManaPool : midasPlayableMana(player))[option.color] >= option.amount);
    if (!legal) return {valid:false,reason:'Not enough mana for this activation',requiresTarget};
  }
  const effectiveX = cardDef.id===GBR_TOWER?xValue:getEffectiveXCost(state, cardDef, cardDef.id===LEVIATHAN_ID?0:xValue);
  if (!canAffordManaCost(midasPlayableMana(player), getFrostAbilityCost(ability,source) || (state.timeOfDay === 'NIGHT' && ability.nightCost) || ability.cost, effectiveX)) {
    return { valid: false, reason: 'Not enough mana', requiresTarget };
  }

  if (requiresTarget && validTargets.length === 0) {
    return { valid: false, reason: 'No valid targets for ability', requiresTarget };
  }

  return { valid: true, requiresTarget };
}

/**
 * Computes active `resourceUpgrade` bonuses from a player's board creatures and Field card.
 */
export function getResourceUpgradeModifiers(
  state: GameState,
  playerId: PlayerId,
  color: ManaColor,
): ResourceUpgradeModifiers {
  const player = state.players[playerId];
  let costDiscount = 0;
  let bonusAmount = color==='WHITE' ? player.whiteResourceHealBonus??0 : 0;
  let maxUsesBonus = 0;
  if(color==='YELLOW'){bonusAmount+=player.midasResourceArmorBonus??0;costDiscount-=Math.floor((player.midasResourceArmorBonus??0)/2);maxUsesBonus+=player.midasResourceExtraUses??0;}

  for (const m of getBoardMinions(player)) {
    const def = findCardDef(m.cardId);
    if (def?.resourceUpgrade?.color === color) {
      costDiscount += def.resourceUpgrade.costDiscount ?? 0;
      bonusAmount += def.resourceUpgrade.bonusAmount ?? 0;
      maxUsesBonus += def.resourceUpgrade.maxUsesBonus ?? 0;
    }
  }

  if (player.field) {
    const fieldDef = findCardDef(player.field.cardId);
    if (fieldDef?.resourceUpgrade?.color === color) {
      costDiscount += fieldDef.resourceUpgrade.costDiscount ?? 0;
      bonusAmount += fieldDef.resourceUpgrade.bonusAmount ?? 0;
      maxUsesBonus += fieldDef.resourceUpgrade.maxUsesBonus ?? 0;
    }
  }

  return { costDiscount, bonusAmount, maxUsesBonus };
}

export function waterDropAppliesWet(state: GameState, playerId: PlayerId): boolean {
  const field = state.players[playerId].field;
  return !!field && findCardDef(field.cardId)?.waterDropWetField === true;
}

/** Targets the active resource action is allowed to hit in this match. */
export function getValidGraveyardResourceTargets(
  state: GameState,
  playerId: PlayerId,
  color: ManaColor,
): TargetRef[] {
  if (color==='GREEN' && hasHydraQueenAura(state,playerId)) return [];
  const targets = getValidTargetsForRequirement(state, playerId,
    color==='BLACK'&&state.players[playerId].manorBloodContract?'ENEMY':color === 'BLUE' && waterDropAppliesWet(state,playerId) ? 'ENEMY_MINION' : getResourceMeta(color).targetRequirement);
  if (color === 'RED' && ((state.players[playerId].flameUpgradedForMatch&&!(state.players[playerId].gbrRedFlameBonus??0)) || !state.players[playerId].flameHeroTargetedThisTurn)) {
    const opponent: TargetRef = { kind: 'HERO', playerId: getOpponentId(playerId) };
    return [opponent, ...targets.filter((target) => target.kind === 'MINION')];
  }
  return targets;
}

/**
 * Validates whether `playerId` can activate a Graveyard Resource of `color`.
 */
export function canUseGraveyardResource(
  state: GameState,
  playerId: PlayerId,
  color: ManaColor,
): PlayCardValidationResult & {
  effectiveCost: number;
  effectiveMaxUses: number;
  bonusAmount: number;
} {
  const meta = getResourceMeta(color);
  const mods = getResourceUpgradeModifiers(state, playerId, color);
  const wetReplacement = color === 'BLUE' && waterDropAppliesWet(state,playerId);
  const hydraReplacement = color==='GREEN' && !!hasHydraQueenAura(state,playerId);
  const bloodReplacement=color==='BLACK'&&state.players[playerId].manorBloodContract;
  const effectiveCost = bloodReplacement?2:hydraReplacement ? 2 : wetReplacement ? 1 : Math.max(1, meta.cost - mods.costDiscount);
  const effectiveMaxUses = bloodReplacement?2:color === 'RED'
    ? ((state.players[playerId].flameUpgradedForMatch||state.players[playerId].gbrRedFlameUpgrade) ? 3 : 2)+(state.players[playerId].gbrRedFlameBonus??0)
    : hydraReplacement ? 3 : wetReplacement ? 2 : meta.maxUsesPerTurn + mods.maxUsesBonus;
  const requiresTarget = Boolean(bloodReplacement)||(!hydraReplacement && meta.targetRequirement !== 'NONE');
  if (isGrayAfk(state, playerId)) {
    return {valid:false,reason:'AFK: only ending your turn is allowed',requiresTarget,effectiveCost,effectiveMaxUses,bonusAmount:0};
  }

  if (state.phase !== 'PLAYING') {
    return {
      valid: false,
      reason: 'Match is not in PLAYING phase',
      requiresTarget,
      effectiveCost,
      effectiveMaxUses,
      bonusAmount: mods.bonusAmount,
    };
  }
  if (state.activePlayer !== playerId) {
    return {
      valid: false,
      reason: 'Not your turn',
      requiresTarget,
      effectiveCost,
      effectiveMaxUses,
      bonusAmount: mods.bonusAmount,
    };
  }
  if (state.turnStep !== 'MAIN_1' && state.turnStep !== 'MAIN_2') {
    return {
      valid: false,
      reason: 'Resources can only be used during Main Phase',
      requiresTarget,
      effectiveCost,
      effectiveMaxUses,
      bonusAmount: mods.bonusAmount,
    };
  }

  const player = state.players[playerId];
  if(hydraReplacement && !getFreeBoardSlots(player).length && !hydraAuraCandidates(state,playerId).length) {
    return {valid:false,reason:'No free creature slot',requiresTarget,effectiveCost,effectiveMaxUses,bonusAmount:0};
  }
  const uses = player.resourceUsesThisTurn[color] ?? 0;
  if (uses >= effectiveMaxUses) {
    return {
      valid: false,
      reason: `ใช้ทรัพยากร ${meta.name} ครบจำนวนต่อเทิร์นแล้ว`,
      requiresTarget,
      effectiveCost,
      effectiveMaxUses,
      bonusAmount: mods.bonusAmount,
    };
  }

  const available = player.resources[color] ?? 0;
  if (available < effectiveCost) {
    return {
      valid: false,
      reason: `ทรัพยากร ${meta.name} ไม่เพียงพอ (ต้องการ ${effectiveCost})`,
      requiresTarget,
      effectiveCost,
      effectiveMaxUses,
      bonusAmount: mods.bonusAmount,
    };
  }

  if (requiresTarget) {
    const validTargets = getValidGraveyardResourceTargets(state, playerId, color);
    if (validTargets.length === 0) {
      return {
        valid: false,
        reason: 'ไม่มีเป้าหมายที่ถูกต้องสำหรับทรัพยากรนี้',
        requiresTarget,
        effectiveCost,
        effectiveMaxUses,
        bonusAmount: mods.bonusAmount,
      };
    }
  }

  return {
    valid: true,
    requiresTarget,
    effectiveCost,
    effectiveMaxUses,
    bonusAmount: mods.bonusAmount,
  };
}

/**
 * Returns true if the player has at least one playable INSTANT in hand right now.
 */
export function hasPlayableInstant(state: GameState, playerId: PlayerId): boolean {
  if (state.phase !== 'PLAYING') {
    return false;
  }

  // When assigning combat priority, evaluate the prospective holder's legal plays
  // rather than the player who happens to have priority on the current snapshot.
  const targetState: GameState = state.combat &&
    (state.turnStep === 'DECLARE_BLOCKERS' || state.turnStep === 'COMBAT_TRICKS')
    ? { ...state, turnStep: 'COMBAT_TRICKS', combat: { ...state.combat, priorityPlayer: playerId } }
    : state;
  return state.players[playerId].hand.some(card =>
    findCardDef(card.cardId)?.type === 'INSTANT' &&
    canPlayCard(targetState, playerId, card.instanceId).valid,
  );
}

/**
 * Validates whether a creature on the active player's board can declare an attack
 * (during MAIN_1 to enter combat, or during DECLARE_ATTACKERS).
 */
export function canAttackCreature(
  state: GameState,
  playerId: PlayerId,
  instanceId: string,
): ActionValidationResult {
  if (isGrayAfk(state, playerId)) return {valid:false,reason:'AFK: only ending your turn is allowed'};
  if (state.phase !== 'PLAYING') {
    return { valid: false, reason: 'Match is not in PLAYING phase' };
  }
  if (state.activePlayer !== playerId) {
    return { valid: false, reason: 'Not your turn' };
  }
  if (state.turnStep !== 'MAIN_1' && state.turnStep !== 'DECLARE_ATTACKERS') {
    return { valid: false, reason: 'Can only attack during Main 1 or Declare Attackers step' };
  }

  const minion = getBoardMinions(state.players[playerId]).find(
    (m) => m.instanceId === instanceId,
  );
  if (!minion||minion.diveState) {
    return { valid: false, reason: 'Creature not found on board' };
  }
  if((state.players[playerId].midasNoAttackThrough??-1)>=state.turnNumber)return {valid:false,reason:'หยุดงานประท้วง: โจมตีไม่ได้'};
  if (getWhiteZone(state,minion,'BOUNDARY')) return {valid:false,reason:'เขตแดนแห่งแสง: โจมตีไม่ได้'};
  if ((minion.cannotFightThroughTurn ?? -1) >= state.turnNumber) return {valid:false,reason:'คำสั่งห้าม: โจมตีหรือบล็อกไม่ได้'};
  if(minion.myrSeal)return {valid:false,reason:'ถูกผนึกหรือตรึงไว้'};
  if (hasKeyword(minion, 'WALL', state)) {
    return {
      valid: false,
      reason: 'ยูนิตที่มีคีย์เวิร์ดกำแพง (Wall) ไม่สามารถโจมตีได้',
    };
  }
  if (isFrozen(minion.statuses)) {
    return {
      valid: false,
      reason: 'ยูนิตถูกแช่แข็ง (Freeze) ไม่สามารถโจมตีได้',
    };
  }
  if (creatureSleepStacks(minion) > 0 || state.timeOfDay==='DAY' && findCardDef(minion.cardId)?.sleepsDuringDay) {
    return {
      valid: false,
      reason: 'ยูนิตกำลังหลับ (Sleep) จากการเปลี่ยนกลางวัน/กลางคืน ไม่สามารถโจมตีได้',
    };
  }
  if (minion.tapped) {
    return { valid: false, reason: 'Tapped creature cannot attack' };
  }
  if (minion.summoningSickness && !hasKeyword(minion, 'HASTE', state)) {
    return { valid: false, reason: 'Creature has summoning sickness' };
  }

  return { valid: true };
}

/**
 * Returns true if `blocker` can legally block `attacker` under Flying/Reach/Tapped/Freeze rules.
 * Note: WALL and Sleep creatures CAN still block!
 */
export function canBlockAttacker(
  blocker: MinionInstance,
  attacker: MinionInstance,
  state?: GameState,
): boolean {
  if (state && isGrayAfk(state, blocker.ownerId)) return false;
  if (state?.players[blocker.ownerId].coreWhitePacts?.some(p=>p.kind==='BUFF_ENEMY'&&p.targetId===attacker.instanceId&&p.throughTurn>=state.turnNumber))return false;
  if(blocker.myrSeal)return false;
  if ((blocker.diveState && !(blocker.cardId===FLYING_FISH&&blocker.diveState.level==='ABYSSAL'&&hasKeyword(attacker,'FLYING',state))) || findCardDef(blocker.cardId)?.cannotBlock ||
      blocker.tapped || isFrozen(blocker.statuses) ||
      (state !== undefined && (blocker.cannotFightThroughTurn ?? -1) >= state.turnNumber)) {
    return false;
  }
  if(blocker.cardId===FLYING_FISH&&blocker.diveState?.level==='ABYSSAL')return true;
  if (hasKeyword(attacker, 'FLYING', state)) {
    return hasKeyword(blocker, 'FLYING', state) || hasKeyword(blocker, 'REACH', state);
  }
  return true;
}

/**
 * Returns all attackers in `state.combat.attackers` that `blockerInstanceId` can legally block.
 */
export function getValidBlockTargets(
  state: GameState,
  blockerInstanceId: string,
): TargetRef[] {
  if (state.phase !== 'PLAYING' || state.turnStep !== 'DECLARE_BLOCKERS' || !state.combat) {
    return [];
  }

  const defender = state.players[state.combat.defendingPlayer];
  const attackerPlayer = state.players[state.combat.attackingPlayer];
  const blocker = getBoardMinions(defender).find(
    (m) => m.instanceId === blockerInstanceId,
  );
  if (!blocker || blocker.tapped || isFrozen(blocker.statuses)) {
    return [];
  }

  const targets: TargetRef[] = [];
  const combat = state.combat;
  const titanAtLimit = hasKeyword(blocker,'TITAN',state) &&
    Object.values(combat.blockers).filter(ids => ids.includes(blocker.instanceId)).length >= 2;
  for (const attackerId of combat.attackers) {
    if (titanAtLimit && !combat.blockers[attackerId]?.includes(blocker.instanceId)) continue;
    const attacker = getBoardMinions(attackerPlayer).find(
      (m) => m.instanceId === attackerId,
    );
    if (attacker && canBlockAttacker(blocker, attacker, state)) {
      targets.push({ kind: 'MINION', instanceId: attacker.instanceId });
    }
  }
  return targets;
}
