import { tofuCreatureBonus } from './tofuCampaignRules';
import { isMidasWorker, hasMidasMine, midasRebelEffects } from './midasCampaignRules';
import { queenCreatureBonus } from './midasQueen';
import {MILLION_YEAR_RAPTOR,millionYearRaptorPairAttack} from './millionYear';
import {gbrRedId} from './redGbr';
import {emberId,emberInferno} from './redEmber';
import { MIDAS_QUEEN_ID } from './midasQueen';
import { findCardDefView as findCardDef } from './cardRegistry';
import { getDayNightCrestBonus } from './status';
import {
  MAX_CREATURE_SLOTS,
  type FieldInstance,
  type GameState,
  type Keyword,
  type MinionInstance,
  type PlayerState,
  type StatusEffects,
} from './types';

export interface EffectiveCreatureStats {
  attack: number;
  health: number;
  maxHealth: number;
  armor: number;
  keywords: Keyword[];
  statuses: StatusEffects;
}

/**
 * Returns all non-null creatures currently occupying board slots for `player`.
 */
export function getBoardMinions(player: PlayerState): MinionInstance[] {
  return player.board.filter((m): m is MinionInstance => m !== null);
}

/**
 * Returns the indices (0..6) of empty creature slots on `player.board`.
 */
export function getFreeBoardSlots(player: PlayerState): number[] {
  const free: number[] = [];
  for (let i = 0; i < MAX_CREATURE_SLOTS; i++) {
    if (isBoardSlotAvailable(player, i)) {
      free.push(i);
    }
  }
  return free;
}

export function isTitanSlotLocked(player: PlayerState, slotIndex: number): boolean {
  return player.board.some(m => m?.titanLockedSlot === slotIndex);
}

export function isBoardSlotOpen(player: PlayerState, slotIndex: number): boolean {
  return Number.isInteger(slotIndex) && slotIndex >= 0 && slotIndex < MAX_CREATURE_SLOTS &&
    !player.salvageSlots?.includes(slotIndex) && player.titanReservedSlot !== slotIndex && !isTitanSlotLocked(player, slotIndex) && player.slotLockedThroughTurn?.[slotIndex]===undefined &&
    !(isCenterSlot(slotIndex) && (player.centerLockedThroughTurn !== undefined));
}

export function isBoardSlotAvailable(player: PlayerState, slotIndex: number): boolean {
  return isBoardSlotOpen(player, slotIndex) && player.board[slotIndex] == null;
}

/** For a full board, reserve a slot without killing a second occupant. */
export function chooseTitanLockSlot(player: PlayerState, playedSlot: number): number | undefined {
  const edgeFirst = [0, 6, 1, 5, 2, 4, 3];
  const available = edgeFirst.filter(i => i !== playedSlot && isBoardSlotOpen(player, i));
  return available.find(i => player.board[i] === null) ?? available[0];
}

export function getOctopusGrappleTarget(state: GameState, source: MinionInstance): MinionInstance | undefined {
  const opponent = source.ownerId === 'player' ? 'ai' : 'player';
  const target = state.players[opponent].board[source.slotIndex];
  if (!target) return undefined;
  const stats = getEffectiveCreatureStats(state, target);
  if (stats.health <= 0 || stats.keywords.includes('UNTAPPABLE')) return undefined;
  return stats.attack < getEffectiveCreatureStats(state, source).attack
    ? target : undefined;
}

/**
 * Returns the active FieldInstance for `player` (1 slot per player), or null if empty.
 */
export function getActiveField(player: PlayerState): FieldInstance | null {
  return player.field ?? null;
}

/**
 * Returns true if `slotIndex` is one of the two outer flank slots (0 or 6).
 */
export function isFlankSlot(slotIndex: number): boolean {
  return slotIndex === 0 || slotIndex === MAX_CREATURE_SLOTS - 1;
}

/**
 * Returns true if `slotIndex` is the center slot (3) of the 7-slot lane.
 */
export function isCenterSlot(slotIndex: number): boolean {
  return slotIndex === 3;
}

/**
 * Returns up to 2 non-null creatures immediately adjacent (slotIndex - 1 and slotIndex + 1).
 */
export function getAdjacentMinions(
  board: readonly (MinionInstance | null)[],
  slotIndex: number,
): MinionInstance[] {
  const adjacent: MinionInstance[] = [];
  if (slotIndex - 1 >= 0) {
    const left = board[slotIndex - 1];
    if (left) adjacent.push(left);
  }
  if (slotIndex + 1 < board.length) {
    const right = board[slotIndex + 1];
    if (right) adjacent.push(right);
  }
  return adjacent;
}

/**
 * Computes a creature's effective stats by combining:
 * - Current instance stats & temporary buffs
 * - Its own Flank / Center position rule
 * - Adjacent friendly ADJACENT_AURA creatures
 * - Friendly named-card creature auras
 * - Friendly FRIENDLY_CREATURES_BUFF Field aura
 * - Active Day / Night crest bonuses & Low-HP bonuses
 * - Enforces Vigilance as FLANK-only (slot 0 or 6)
 */
export function getEffectiveCreatureStats(
  state: GameState,
  minion: MinionInstance,
): EffectiveCreatureStats {
  const owner = state.players[minion.ownerId];
  const cardDef = findCardDef(minion.cardId);
  const enabled = !minion.myrSeal;

  let attackBonus = minion.diveState?.level!=='ABYSSAL'&&state.players[minion.ownerId==='player'?'ai':'player'].hedgehogHavenThroughTurn===state.turnNumber ? -minion.statuses.bleeding : 0;
  const divePressure=getBoardMinions(state.players[minion.ownerId==='player'?'ai':'player']).filter(m=>m.diveState?.target===minion.instanceId).reduce((sum,m)=>sum+(m.diveState?.pressure??3),0);
  let healthBonus = 0;
  if(minion.cardId==='dec12-black-002'&&enabled)for(const p of Object.values(state.players))if(p.field?.cardId==='black-v2-125'){attackBonus++;healthBonus+=1+Math.min(3,Math.floor((p.field.necropolisDeaths??0)/6));}
  const tofuAura=tofuCreatureBonus(owner,cardDef);
  attackBonus+=tofuAura.attack;healthBonus+=tofuAura.health;
  const midasAura=queenCreatureBonus(owner,cardDef);
  attackBonus+=midasAura;healthBonus+=midasAura;
  if(isMidasWorker(minion.cardId)&&hasMidasMine(owner)){
    attackBonus-=midasRebelEffects(owner.midasRebel??0).attackPenalty;
    if(minion.cardId==='midas-campaign-040'){const amount=Math.floor((owner.midasRebel??0)/2);attackBonus+=amount;healthBonus+=amount;}
  }
  if(owner.field?.cardId==='black-v2-156'&&cardDef?.cost===0){
    const count=owner.board.filter(m=>m&&m.health>0&&findCardDef(m.cardId)?.cost===0).length;
    attackBonus+=count;healthBonus+=count;
  }
  let armorBonus = 0;
  const keywordSet = new Set<Keyword>([...minion.keywords, ...minion.tempKeywords,...(enabled?tofuAura.keywords:[])]);
  const adaptation=state.combat?.myrAdaptation?.[minion.instanceId];
  if(adaptation&&!minion.myrSeal){
    attackBonus+=adaptation.attack;
    healthBonus+=adaptation.health;
    for(const keyword of adaptation.keywords)keywordSet.add(keyword);
  }
  if (enabled && minion.cardId==='w7-white-013' && owner.board.some(m=>m?.w7Oath&&!m.diveState&&!m.myrSeal)) healthBonus++;
  if(minion.w7Oath)healthBonus+=owner.board.filter(m=>m?.cardId==='w7-white-020'&&m.instanceId!==minion.instanceId&&!m.diveState&&!m.myrSeal).length;
  if (minion.counterstrokeAttack !== undefined && state.combat) keywordSet.add('FIRST_STRIKE');

  if(enabled&&minion.cardId==='dec13-time-021'){
    if(isFlankSlot(minion.slotIndex)){keywordSet.add('REACH');keywordSet.add('FLYING');}
    else if(isCenterSlot(minion.slotIndex))keywordSet.add('WALL');
    else{attackBonus+=3;healthBonus+=3;}
  }
  // 1. Self position rule (FLANK / CENTER)
  if (enabled && cardDef?.positionRule) {
    const rule = cardDef.positionRule;
    const matchesSelf =
      (rule.kind === 'FLANK' && isFlankSlot(minion.slotIndex)) ||
      (rule.kind === 'CENTER' && isCenterSlot(minion.slotIndex));
    if (matchesSelf) {
      attackBonus += rule.attackBonus ?? 0;
      healthBonus += rule.healthBonus ?? 0;
      armorBonus += rule.armorBonus ?? 0;
      for (const kw of rule.grantKeywords ?? []) {
        keywordSet.add(kw);
      }
    }
  }

  // 2. Adjacent friendly ADJACENT_AURA rules
  const adjacent = getAdjacentMinions(owner.board, minion.slotIndex).filter(m=>!m.diveState&&!m.myrSeal);
  for (const neighbor of adjacent) {
    const neighborDef = findCardDef(neighbor.cardId);
    const direction = neighbor.slotIndex > minion.slotIndex ? 'left' : 'right';
    const guardian = neighborDef?.whiteGuardianAura;
    if (state.activePlayer !== minion.ownerId && guardian) {
      if (guardian==='CENTER' && isCenterSlot(neighbor.slotIndex)) healthBonus += 3;
      if ((guardian==='LEFT' && neighbor.slotIndex===0 && direction==='right') ||
          (guardian==='RIGHT' && neighbor.slotIndex===MAX_CREATURE_SLOTS-1 && direction==='left')) {
        attackBonus++; healthBonus += 2;
      }
    }
    const rule = neighborDef?.positionRule;
    if (rule?.kind === 'ADJACENT_AURA') {
      attackBonus += rule.attackBonus ?? 0;
      healthBonus += rule.healthBonus ?? 0;
      armorBonus += rule.armorBonus ?? 0;
      for (const kw of rule.grantKeywords ?? []) {
        keywordSet.add(kw);
      }
    }
  }

  // Only creatures currently in play grant this aura. Matching uses a
  // stable catalog ID, never the text of a localized display name.
  for (const ally of owner.board) {
    if (!ally||ally.diveState||ally.myrSeal) continue;
    const definition = findCardDef(ally.cardId);
    const relativeAura = ally.slotIndex === minion.slotIndex ? undefined
      : definition?.directionalFriendlyAura?.[minion.slotIndex < ally.slotIndex ? 'left' : 'right'];
    if (relativeAura) {
      attackBonus += relativeAura.attack;
      healthBonus += relativeAura.health;
    }
    const aura = definition?.namedFriendlyAura;
    const global = definition?.globalFriendlyAura;
    if (global) {
      attackBonus += global.attack;
      healthBonus += global.health;
    }
    if (aura && (!aura.tribe || cardDef?.tribe === aura.tribe) && ('cardId' in aura
      ? aura.cardId === minion.cardId : cardDef?.name.includes(aura.nameIncludes))) {
      attackBonus += aura.attack;
      healthBonus += aura.health;
    }
  }

  // Provisional scope: each other live allied hatchling, independent stable pair draw.
  if(!minion.myrSeal&&minion.cardId===MILLION_YEAR_RAPTOR&&minion.millionYearRaptorSeed!==undefined&&!minion.diveState){
    for(const partner of owner.board){
      if(!partner||partner.cardId!==MILLION_YEAR_RAPTOR||partner.instanceId===minion.instanceId||partner.diveState||partner.myrSeal||partner.millionYearRaptorSeed===undefined)continue;
      if(millionYearRaptorPairAttack(minion.millionYearRaptorSeed,partner.millionYearRaptorSeed))attackBonus++;
      else healthBonus++;
    }
  }

  // 3. Friendly Field aura buffs
  const activeField = getActiveField(owner);
  if (activeField) {
    const fieldDef = findCardDef(activeField.cardId);
    const aura = fieldDef?.fieldAura;
    if (aura?.kind === 'FRIENDLY_HYDRA_TRAMPLE' && cardDef && /ไฮดร[า้]/u.test(cardDef.name)) {
      keywordSet.add('TRAMPLE');
    }
    if (aura?.kind === 'FRIENDLY_CREATURES_BUFF') {
      const colorMatches =
        !aura.targetColor || Boolean(cardDef?.colors.includes(aura.targetColor));
      if (colorMatches) {
        attackBonus += aura.attackBonus ?? aura.amount ?? 0;
        healthBonus += aura.healthBonus ?? 0;
      }
    }
  }

  // 4. Day / Night crest bonus
  const dayNight = enabled?getDayNightCrestBonus(state, minion):{attackBonus:0,healthBonus:0,grantKeywords:[]};
  attackBonus += dayNight.attackBonus;
  healthBonus += dayNight.healthBonus;
  for (const kw of dayNight.grantKeywords) {
    keywordSet.add(kw);
  }

  // 5. Low-HP bonus (Black risk-reward creatures)
  if (enabled && cardDef?.lowHpBonus && owner.hero.hp <= cardDef.lowHpBonus.threshold) {
    attackBonus += cardDef.lowHpBonus.attackBonus ?? 0;
    healthBonus += cardDef.lowHpBonus.healthBonus ?? 0;
    for (const kw of cardDef.lowHpBonus.grantKeywords ?? []) {
      keywordSet.add(kw);
    }
  }

  if (enabled && minion.cardId==='dec13-purple-018') {
    if(owner.hero.hp<=20)attackBonus+=7;
    if(owner.hero.hp<=15) {
      keywordSet.add('REACH');
      keywordSet.add('LIFELINK');
    }
  }

  if (minion.grantedFrontDamageFinal) keywordSet.add('FINAL_TRIGGER');
  if (minion.poisonGrantOwnerTurns) keywordSet.add('INFLICT_POISON');

  if(minion.cardId==='gbr-v2-blue-154'&&owner.board.some(m=>m?.cardId==='gbr-v2-blue-151'&&!m.myrSeal&&m.health>0))keywordSet.delete('WALL');
  let removeTimedFlying = false;
  for (const modifier of minion.timedKeywords ?? []) {
    if (modifier.throughTurn < state.turnNumber) continue;
    if (modifier.keyword === 'FLYING') removeTimedFlying = modifier.operation === 'REMOVE';
    if (modifier.operation === 'GRANT') keywordSet.add(modifier.keyword);
    else keywordSet.delete(modifier.keyword);
  }

  if (enabled && cardDef?.whiteFlyIfAllyInjured && owner.board.some(m=>m && m.instanceId!==minion.instanceId && m.health>0 && m.health<m.maxHealth))
    keywordSet.add('FLYING');
  const groundedByBargain=(minion.whiteGroundedThroughTurn??-1)>=state.turnNumber;
  if ((minion.whiteGroundedBuffThroughTurn??-1)>=state.turnNumber) {attackBonus+=2;healthBonus+=2;}
  if (enabled && cardDef?.whiteAurelia) {
    const mask=minion.whiteAureliaMask??0;
    keywordSet.clear();
    if(!(mask&1)&&!groundedByBargain)keywordSet.add('FLYING');
    if(mask&2) for(const k of ['REACH','ARMOR_PIERCE','FIRST_STRIKE'] as const)keywordSet.add(k);
    else keywordSet.add('VIGILANCE');
    if(mask&4) {keywordSet.add('TRAMPLE');keywordSet.add('UNTIRING');}
    else keywordSet.add('LIFELINK');
  }
  const crestTime=minion.heldTime && minion.heldTime.throughTurn>=state.turnNumber
    ? minion.heldTime.timeOfDay : state.timeOfDay;
  if (cardDef?.whiteGroundedAtNight && crestTime === 'NIGHT') keywordSet.delete('FLYING');
  if (minion.whiteDamageCrestActivated && cardDef?.whiteDamageCrest) {
    if (cardDef.whiteDamageCrest === 'WALL') keywordSet.add('WALL');
    else {
      if (cardDef.whiteDamageCrest === 'REACH_TO_FLYING') keywordSet.delete('REACH');
      keywordSet.add('FLYING');
    }
  }
  if (groundedByBargain || minion.grayPermanentGrounded || removeTimedFlying) keywordSet.delete('FLYING');
  if (enabled && cardDef?.edenTofuScaling !== undefined) {
    const count = owner.graveyard.filter(card=>card.cardId==="dec11-white-057").length;
    const cap=cardDef.edenTofuScaling;
    attackBonus += Math.min(count,minion.cardId==="dec13-eden-016" ? cap : Math.max(0,cap-(cardDef.attack??0)));
    healthBonus += Math.min(count,minion.cardId==="dec13-eden-016" ? cap : Math.max(0,cap-(cardDef.health??0)));
    if(minion.cardId==="dec13-eden-001" && owner.board.some(m=>m?.cardId==="dec13-eden-002"&&!m.myrSeal))healthBonus++;
  }
  if (enabled && cardDef?.whiteGraveSelfBuffCap !== undefined) {
    const count = owner.graveyard.filter(card=>card.cardId===minion.cardId).length;
    attackBonus += Math.min(count,Math.max(0,cardDef.whiteGraveSelfBuffCap-minion.attack));
    healthBonus += Math.min(count,Math.max(0,cardDef.whiteGraveSelfBuffCap-minion.maxHealth));
  }
  for(const removal of minion.grayKeywordRemoval??[])if(removal.throughTurn>=state.turnNumber)keywordSet.delete(removal.keyword);

  // 6. Vigilance is strictly FLANK-only (slots 0 and 6)
  if (!isFlankSlot(minion.slotIndex) && minion.cardId !== MIDAS_QUEEN_ID) {
    keywordSet.delete('VIGILANCE');
  }

  const turnReduction = minion.turnAttackReduction?.turnNumber === state.turnNumber
    ? minion.turnAttackReduction.amount : 0;
  const enemyAsrael=getBoardMinions(state.players[minion.ownerId==='player'?'ai':'player']).some(
    m=>m.cardId==='core-white-v2-152'&&!m.myrSeal&&!m.diveState&&m.health>0);
  const asraelReduction=enemyAsrael?({COMMON:1,RARE:2,EPIC:3,LEGENDARY:4}[cardDef?.rarity??'COMMON']):0;
  const combatReduction = state.combat?.attackReductions?.[minion.instanceId] ?? 0;

  const timedReduction = minion.timedAttackReductions?.reduce(
    (sum, reduction) => reduction.throughTurn >= state.turnNumber ? sum + reduction.amount : sum,
    0,
  ) ?? 0;

  if (enabled && minion.health < minion.maxHealth) attackBonus += cardDef?.damagedAttackBonus ?? 0;
  if (minion.edenStatsLocked || cardDef?.cannotGainStats) {
    attackBonus = Math.min(0, attackBonus);
    healthBonus = Math.min(0, healthBonus);
  }
  if(cardDef?.colors.includes('RED')&&cardDef.cost>=6&&owner.field?.cardId===emberId(24))attackBonus+=owner.hero.hp<=15?3:2;
  if(enabled&&minion.cardId===emberId(13)&&owner.hero.hp<=8)attackBonus+=3;
  if(enabled&&minion.cardId===gbrRedId(97)){if(isCenterSlot(minion.slotIndex)){keywordSet.add('HASTE');keywordSet.add('ARMOR_PIERCE');}if(isFlankSlot(minion.slotIndex)){keywordSet.add('WALL');keywordSet.add('REACH');}}
  if(enabled&&minion.cardId===emberId(7)&&emberInferno(state,minion.ownerId))keywordSet.add('HASTE');
  if(enabled&&state.combat?.attackers.includes(minion.instanceId)){
    if(minion.cardId===emberId(5)&&minion.emberWolfAttack)attackBonus+=2;
    if(minion.emberLastBreath){attackBonus+=minion.emberLastBreathAttack??3;keywordSet.add('TRAMPLE');keywordSet.add('ARMOR_PIERCE');}
  }
  if(enabled&&minion.cardId===emberId(1)&&minion.armor>0&&Object.values(state.combat?.blockers??{}).some(list=>list.includes(minion.instanceId)))attackBonus+=2;
  if(minion.greenFlyingRemoved)keywordSet.delete('FLYING');
  const baseWithBonus=minion.attack+attackBonus+(enabled?(minion.souls??0):0);
  const effectiveAttack = Math.max(0, ((cardDef?.whiteCannotGainAttack||cardDef?.cannotGainAttack)?Math.min(baseWithBonus,minion.baseAttack):baseWithBonus) - turnReduction - combatReduction - asraelReduction - timedReduction);
  const weakened = minion.midasWeakenedPermanent||minion.weakenedThisTurn === state.turnNumber ? Math.max(1,minion.statuses.weakened) : minion.statuses.weakened;
  // Pressure is capped at application, not on later damage; actual damage can be lethal.
  healthBonus-=divePressure;
  const attackAfterStatuses=(minion.coreWhiteZeroThroughTurn??-1)>=state.turnNumber || (minion.whiteWard?.throughTurn ?? -1) >= state.turnNumber || state.combat?.zeroAttackIds?.includes(minion.instanceId) ? 0
      : weakened > 0 && effectiveAttack > 0 ? Math.max(1, Math.floor(effectiveAttack / 2)) : effectiveAttack;
  // Break Their Will snapshots current, already-modified ATK; subtract afterwards
  // so Weakened does not halve the reduction twice and expiry never mutates base ATK.
  const willBreak=minion.gbrRedWillBreakTurn===state.turnNumber?(minion.gbrRedWillBreakAmount??0):0;
  return {
    attack: Math.max(0,attackAfterStatuses-willBreak),
    health: minion.health + healthBonus,
    maxHealth: Math.max(1, minion.maxHealth + healthBonus),
    armor: Math.max(0, minion.armor + armorBonus),
    keywords: minion.myrSeal?[]:[...keywordSet],
    statuses: { ...minion.statuses, weakened },
  };
}
