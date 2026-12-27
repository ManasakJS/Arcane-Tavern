import {isGbrRedHandChoice} from '../src/engine/redGbr';
import {isGrayV2AutoTurn,grayV2TimelineOptions,grayV2TimelineLabels} from '../src/engine/grayV2Timeline';
import {isWhiteCoreModeChoice,whiteCoreModeOptions,whiteCoreModeLabel,isWhiteCorePrivateChoice,whiteCoreChoiceLabels} from '../src/engine/whiteCoreChoices';
import {isBatchTwentyTwoHand,leechModeLabels} from '../src/engine/batchTwentyTwo';
import {pansaModeLabels} from '../src/engine/pansaGrove';
import {isFifteenRend} from '../src/engine/batchFifteen';
import {deckOrderCards,isDeckOrder,scoutModes} from '../src/engine/refreshChoices';
import {CITADEL_SLOT_PREFIX,citadelSealSlots} from '../src/engine/citadelOrders';
import {batchNineGraveCards,batchNineHandCards,isBatchNineGrave,isBatchNineHand} from '../src/engine/batchNineChoices';
import { getResourceMeta } from '../src/data/colors';
import { findCardDef, getCardDef } from '../src/engine/cardRegistry';
import { endTurnDiscardCandidates, endTurnDiscardCount, getEndTurnHandLimit } from '../src/engine/endTurnHandLimit';
import { FROST_AVATAR_RITUAL, FROST_ICE_KNIFE, getFrostAvatarOptions } from '../src/engine/frostWave';
import { LEVIATHAN_ID, LEVIATHAN_PIECES } from '../src/engine/glojoConfirmed';
import { GRAY_SLOT_PREFIX, grayFreeReturnSlots } from '../src/engine/grayCore';
import { grayDragonEyeCandidates, grayDragonEyesBounds } from '../src/engine/grayDragonEyes';
import { grayModeOptions } from '../src/engine/grayModeChoice';
import { timeId } from '../src/engine/grayTimeWave';
import { canChooseForgeDrill, getHandBurnSeconds } from '../src/engine/handBurn';
import { isMidasHandChoice, midasHandCandidates } from '../src/engine/midas';
import { EXCALIBUR_WAVE } from '../src/engine/midasQueen';
import { MIDAS_REDEPLOY_SLOT, midasRedeployDestinations } from '../src/engine/midasSupport';
import { EMBER_EMPEROR, EMBER_SPIRIT, getEmberSpiritFuel } from '../src/engine/redEmber';
import {
  getBoardKeepChoiceBounds,
  getBoardKeepChoiceCandidates,
  getHydraGraveChoiceCandidates,getW7GraveChoiceCandidates,
} from '../src/engine/reducer';
import { edenHandBounds, edenHandCandidates, isEdenHandChoice } from '../src/engine/whiteEden';
import {
  getMaxAffordableX,
  getMinimumX,
  MANA_COLOR_ORDER,
  withInstanceManaCost,
} from '../src/engine/mana';
import {
  getBoardMinions,
  getEffectiveCreatureStats,
} from '../src/engine/positioning';
import {
  MAX_CREATURE_SLOTS,
  type GameState,
  type ManaColor,
  type PlayerId,
} from '../src/engine/types';
import {
  canActivateAbility,
  canAttackCreature,
  canPlayCard,
  canUseGraveyardResource,
  getAdjacentMoveSlots,
  getBoardSlotPairOptions,
  getMultiCreatureSelections,
  getValidAbilityTargets,
  getValidBlockTargets,
  getValidGraveyardResourceTargets,
  getValidTargetsForCard,
  hasPlayableInstant,
} from '../src/engine/validation';
import { projectStateForSeat } from './projection';
import type {
  ProjectedAbilityPaymentOption,
  ProjectedAureliaCrestOption,
  ProjectedBoardKeepChoiceSpec,
  ProjectedChoiceCardItem,
  ProjectedChoiceModeOption,
  ProjectedChoiceSlotOption,
  ProjectedDrawHandChoiceSpec,
  ProjectedEffectiveStats,
  ProjectedPlayableAbility,
  ProjectedPlayableHandItem,
  ProjectedPlayOptions,
  ProjectedUsableResource,
} from './protocol';

function getActingSeat(state: GameState): PlayerId {
  if (state.pendingBoardKeepChoice) return state.pendingBoardKeepChoice.playerId;
  if (state.pendingDrawHandChoice) return state.pendingDrawHandChoice.playerId;
  if (state.turnStep === 'DECLARE_BLOCKERS' && state.combat) {
    return state.combat.defendingPlayer;
  }
  if (state.turnStep === 'COMBAT_TRICKS' && state.combat) {
    return state.combat.priorityPlayer;
  }
  return state.activePlayer;
}

/**
 * Computes seat-projected legal plays, targets, abilities, graveyard resources, attackers, blockers,
 * and effective board stats from the real TypeScript validation rules without exposing hidden zones.
 */
export function computeProjectedPlayOptions(
  authoritativeState: GameState,
  seat: PlayerId,
): ProjectedPlayOptions {
  const projected = projectStateForSeat(authoritativeState, seat);
  const actingSeat = getActingSeat(projected);
  const canControl = actingSeat==='player'&&!isGrayV2AutoTurn(projected,'player');
  const player = projected.players.player;

  const effectiveBoardStats: Record<string, ProjectedEffectiveStats> = {};
  for (const side of ['player', 'ai'] as const) {
    for (const minion of projected.players[side].board) {
      if (!minion) continue;
      const eff = getEffectiveCreatureStats(projected, minion);
      effectiveBoardStats[minion.instanceId] = {
        attack: eff.attack,
        health: eff.health,
        armor: eff.armor,
        keywords: [...eff.keywords],
      };
    }
  }

  const playableHand: ProjectedPlayableHandItem[] = [];
  for (const card of player.hand) {
    const def = getCardDef(card.cardId);
    const effCost = withInstanceManaCost(def, card, projected, 'player').manaCost;
    const effectiveCost = MANA_COLOR_ORDER.reduce(
      (sum, color) => sum + Math.max(0, effCost.colored[color] ?? 0),
      Math.max(0, effCost.generic),
    );
    const baseCheck = canPlayCard(projected, 'player', card.instanceId);
    const validTargets = baseCheck.valid ? getValidTargetsForCard(projected, 'player', card.instanceId) : [];

    const freeSlots: number[] = [];
    if (baseCheck.valid && def.type === 'CREATURE') {
      for (let slot = 0; slot < MAX_CREATURE_SLOTS; slot += 1) {
        if (canPlayCard(projected, 'player', card.instanceId, undefined, slot).valid) {
          freeSlots.push(slot);
        }
      }
    }

    const item: ProjectedPlayableHandItem = {
      instanceId: card.instanceId,
      valid: baseCheck.valid && canControl,
      ...(baseCheck.reason ? { reason: baseCheck.reason } : {}),
      effectiveCost,
      requiresTarget: baseCheck.requiresTarget,
      validTargets,
      freeSlots,
    };

    if (def.cleanseModes && def.cleanseModes.length > 0) {
      item.castModes = def.cleanseModes.map((m) => ({ status: m.status, amount: m.amount }));
    }

    if (card.cardId === FROST_AVATAR_RITUAL) {
      const avatarOpts = baseCheck.valid ? getFrostAvatarOptions(projected, 'player') : [];
      item.frostAvatarOptions = avatarOpts;
      item.hasX = true;
      item.minX = avatarOpts[0] ?? 1;
      item.maxX = avatarOpts[avatarOpts.length - 1] ?? 1;
    } else if (effCost.hasX) {
      const minX = getMinimumX(effCost);
      let maxX = getMaxAffordableX(player.manaPool, effCost);
      if(def.id==='manor-v2-010')maxX=Math.min(maxX,player.resources.BLACK);
      if (def.xMustUseAllOf) {
        const allX = Math.min(40, player.manaPool[def.xMustUseAllOf] ?? 0);
        item.hasX = true;
        item.xMustUseAll = true;
        item.minX = allX;
        item.maxX = allX;
      } else {
        if (def.maxManaX) {
          maxX = Math.min(def.maxManaX.cap, player.maxManaPool[def.maxManaX.color]);
        } else if (def.graveyardCardX) {
          maxX = player.graveyard.filter((c) => c.cardId === def.graveyardCardX).length;
        } else if (projected.timeOfDay === 'NIGHT' && def.nightBonus?.xDiscount) {
          maxX += Math.max(0, def.nightBonus.xDiscount);
        }
        item.hasX = true;
        item.minX = minX;
        item.maxX = Math.max(minX, maxX);
      }
    }

    if (baseCheck.valid && def.effects.some((e) => e.type === 'MOVE_CREATURE_ADJACENT')) {
      const moveTargetSlots: Record<string, number[]> = {};
      for (const vt of validTargets) {
        if (vt.kind === 'MINION') {
          const slots = getAdjacentMoveSlots(projected, vt, def);
          if (slots.length > 0) moveTargetSlots[vt.instanceId] = slots;
        }
      }
      if (Object.keys(moveTargetSlots).length > 0) {
        item.moveTargetSlots = moveTargetSlots;
        if (def.effects.some((e) => e.type === 'MOVE_CREATURE_ADJACENT' && e.frostSwap)) {
          item.isFrostSwap = true;
        }
      }
    }

    if (def.multiCreatureTargets) {
      item.multiTargetMin = def.multiCreatureTargets.min;
      item.multiTargetMax = def.multiCreatureTargets.max;
      item.multiTargetAllowEmpty = def.multiCreatureTargets.min === 0;
      item.multiTargetOrdered = Boolean(def.multiCreatureTargets.orderedRoles);
      const allGroups = baseCheck.valid ? getMultiCreatureSelections(projected, 'player', card.instanceId) : [];
      if (allGroups.length > 256) {
        item.multiTargetGroupsTruncated = true;
      }
      item.multiTargetGroups = allGroups.slice(0, 256);
    }

    if (def.boardSlotPair) {
      item.boardSlotPairs = getBoardSlotPairOptions('player', def.boardSlotPair, projected);
    }

    if (def.emberOverheat && def.emberOverheat > 0 && !card.soulHarvestSpent) {
      const canPayHp = player.hero.hp > def.emberOverheat;
      const canPayFlame = def.id!=='gbr-v2-red-073' && (player.resources.RED ?? 0) >= def.emberOverheat;
      if (canPayHp || canPayFlame) {
        item.emberOverheatCost = def.emberOverheat;
        item.emberOverheatCanPayHp = canPayHp;
        item.emberOverheatCanPayFlame = canPayFlame;
      }
    }

    if (card.cardId === EMBER_SPIRIT) {
      const fuel = getEmberSpiritFuel(projected, 'player');
      if (fuel.length > 0) {
        item.emberGraveFuel = fuel.map((c) => ({ instanceId: c.instanceId, cardId: c.cardId }));
        let minRequired = 0;
        const limit = Math.min(5, fuel.length);
        for (let k = 0; k <= limit; k += 1) {
          const pick = fuel.slice(0, k).map((c) => c.instanceId);
          if (canPlayCard(projected, 'player', card.instanceId, undefined, undefined, pick).valid) {
            minRequired = k;
            break;
          }
          if (k === limit) minRequired = limit;
        }
        item.emberGraveFuelMinRequired = minRequired;
      }
    }

    if (card.cardId === timeId(12)) {
      item.timeCastMode = 'WATCHER';
    } else if (card.cardId === timeId(2)) {
      item.timeCastMode = 'COIN';
      item.timeCastMin = 1;
      item.timeCastMax = 10;
    } else if (card.cardId === timeId(10)) {
      item.timeCastMode = 'PLEDGE';
      item.timeCastMin = 5;
      item.timeCastMax = 10;
    } else if (card.cardId === timeId(13) && card.timeReturnX === undefined) {
      item.timeCastMode = 'TRAVEL';
      item.timeCastMin = 1;
      item.timeCastMax = Math.max(1, player.maxManaPool.GRAY ?? 0);
    }

    playableHand.push(item);
  }

  const playableAbilities: ProjectedPlayableAbility[] = [];
  const checkAbilitySource = (sourceKind: 'MINION' | 'FIELD', instanceId: string, cardId: string): void => {
    const def = findCardDef(cardId);
    if(def?.secondaryActivatedAbility){
      const secondary=def.secondaryActivatedAbility;
      const res=canActivateAbility(projected,'player',sourceKind,instanceId,secondary.id);
      playableAbilities.push({sourceKind,instanceId,abilityId:secondary.id,name:secondary.name,description:secondary.description,valid:res.valid&&canControl,requiresTarget:res.requiresTarget,validTargets:[]});
    }
    const ability = def?.activatedAbility;
    if (!ability) return;

    const paymentModes = ability.paymentOptions?.map((p) => p.mode);

    if (cardId === EMBER_EMPEROR) {
      const cmdDefs: ReadonlyArray<{ value: number; label: string }> = [
        { value: 1, label: 'คำสั่ง 1: ครีเจอร์ฝั่งเราทั้งหมด +3/+1 เทิร์นนี้' },
        { value: 2, label: 'คำสั่ง 2: สร้างความเสียหาย 4 หน่วยให้ฮีโร่ศัตรู' },
        { value: 3, label: 'คำสั่ง 3: อัญเชิญอัศวินเกราะแมกมา (ไม่ติด ETB)' },
      ];
      const emberCommandOptions = cmdDefs.map((cmd) => ({
        value: cmd.value,
        label: cmd.label,
        valid: canActivateAbility(
          projected,
          'player',
          sourceKind,
          instanceId,
          ability.id,
          cmd.value,
          paymentModes?.[0],
        ).valid,
      }));
      playableAbilities.push({
        sourceKind,
        instanceId,
        abilityId: ability.id,
        name: ability.name,
        description: ability.description,
        valid: canControl && emberCommandOptions.some((c) => c.valid),
        requiresTarget: false,
        validTargets: [],
        ...(paymentModes ? { paymentModes } : {}),
        emberCommandOptions,
      });
      return;
    }

    if (ability.paymentOptions && ability.paymentOptions.length > 0) {
      const paymentOptions: ProjectedAbilityPaymentOption[] = ability.paymentOptions.map((opt) => {
        const optValid = canActivateAbility(
          projected,
          'player',
          sourceKind,
          instanceId,
          ability.id,
          0,
          opt.mode,
        ).valid;
        const gen = opt.effects.find((e) => e.type === 'ADD_GENERATED_CARD_TO_HAND');
        const cnt = gen && 'count' in gen ? gen.count : 0;
        const bladeTh = gen && 'cardId' in gen && gen.cardId === FROST_ICE_KNIFE
          ? `รับมีดน้ำแข็งบิน ${cnt} ใบ`
          : `รับมีดน้ำบิน ${cnt} ใบ`;
        const bladeEn = gen && 'cardId' in gen && gen.cardId === FROST_ICE_KNIFE
          ? `Create ${cnt} Flying Frost Knives`
          : `Create ${cnt} Water Blades`;
        const labelTh = opt.mode === 'MAX_MANA'
          ? `ลดมานาฟ้าสูงสุด ${opt.amount} หน่วย • ${bladeTh}`
          : `จ่ายมานาฟ้า ${opt.amount} หน่วย • ${bladeTh}`;
        const labelEn = opt.mode === 'MAX_MANA'
          ? `Lose ${opt.amount} maximum blue mana • ${bladeEn}`
          : `Spend ${opt.amount} blue mana • ${bladeEn}`;
        return { mode: opt.mode, labelTh, labelEn, valid: optValid };
      });

      const anyValid = paymentOptions.some((o) => o.valid);
      const validTargets = anyValid ? getValidAbilityTargets(projected, 'player', ability, instanceId) : [];
      playableAbilities.push({
        sourceKind,
        instanceId,
        abilityId: ability.id,
        name: ability.name,
        description: ability.description,
        valid: anyValid && canControl,
        requiresTarget: ability.targetRequirement !== 'NONE',
        validTargets,
        ...(paymentModes ? { paymentModes } : {}),
        paymentOptions,
      });
      return;
    }

    if (cardId === LEVIATHAN_ID) {
      const baseRes = canActivateAbility(projected, 'player', sourceKind, instanceId, ability.id, 0);
      const leviathanOptions = LEVIATHAN_PIECES.map((pieceId, idx) => {
        const pieceDef = getCardDef(pieceId);
        return {
          bit: 1 << idx,
          cardId: pieceId,
          nameTh: pieceDef.name,
          nameEn: pieceDef.nameEn ?? pieceDef.name,
        };
      });
      playableAbilities.push({
        sourceKind,
        instanceId,
        abilityId: ability.id,
        name: ability.name,
        description: ability.description,
        valid: baseRes.valid && canControl,
        requiresTarget: false,
        validTargets: [],
        leviathanOptions,
      });
      return;
    }

    if (def.whiteAurelia) {
      const minion = getBoardMinions(player).find((m) => m.instanceId === instanceId);
      const mask = minion?.whiteAureliaMask ?? 0;
      const aureliaValidMasks = [1, 2, 3, 4, 5, 6, 7].filter(
        (m) => canActivateAbility(projected, 'player', sourceKind, instanceId, ability.id, m).valid,
      );
      const crestSpecs: ReadonlyArray<{ bit: number; crest: string; bonus: string }> = [
        { bit: 1, crest: 'Flying', bonus: '+6/+6' },
        { bit: 2, crest: 'Vigilance', bonus: 'Reach · Armor Pierce · First Strike' },
        { bit: 4, crest: 'Lifelink', bonus: 'Trample · Untiring' },
      ];
      const aureliaOptions: ProjectedAureliaCrestOption[] = crestSpecs.map((spec) => {
        const isRestore = Boolean(mask & spec.bit);
        return {
          bit: spec.bit,
          isRestore,
          labelTh: `${isRestore ? 'คืน (Tap)' : 'แลก'} ${spec.crest} · ${spec.bonus}`,
          labelEn: `${isRestore ? 'Restore (Tap)' : 'Swap'} ${spec.crest} · ${spec.bonus}`,
          valid: aureliaValidMasks.some((m) => (m & spec.bit) !== 0),
        };
      });
      playableAbilities.push({
        sourceKind,
        instanceId,
        abilityId: ability.id,
        name: ability.name,
        description: ability.description,
        valid: canControl && aureliaValidMasks.length > 0,
        requiresTarget: false,
        validTargets: [],
        aureliaOptions,
        aureliaValidMasks,
      });
      return;
    }

    const res = canActivateAbility(
      projected,
      'player',
      sourceKind,
      instanceId,
      ability.id,
      undefined,
      paymentModes?.[0],
    );
    const validTargets = res.valid ? getValidAbilityTargets(projected, 'player', ability, instanceId) : [];
    const abilityItem: ProjectedPlayableAbility = {
      sourceKind,
      instanceId,
      abilityId: ability.id,
      name: ability.name,
      description: ability.description,
      valid: res.valid && canControl,
      requiresTarget: res.requiresTarget,
      validTargets,
      ...(paymentModes ? { paymentModes } : {}),
    };

    if (ability.cost.hasX) {
      const minX = getMinimumX(ability.cost);
      let maxX = getMaxAffordableX(player.manaPool, ability.cost);
      if (projected.timeOfDay === 'NIGHT' && def.nightBonus?.xDiscount) {
        maxX += Math.max(0, def.nightBonus.xDiscount);
      }
      abilityItem.hasX = true;
      abilityItem.minX = minX;
      abilityItem.maxX = Math.max(minX, maxX);
    }

    playableAbilities.push(abilityItem);
  };

  for (const m of getBoardMinions(player)) {
    checkAbilitySource('MINION', m.instanceId, m.cardId);
  }
  if (player.field) {
    checkAbilitySource('FIELD', player.field.instanceId, player.field.cardId);
  }

  const usableResources: ProjectedUsableResource[] = MANA_COLOR_ORDER.map((color) => {
    const res = canUseGraveyardResource(projected, 'player', color);
    const uses = player.resourceUsesThisTurn[color] ?? 0;
    const validTargets = res.valid && res.requiresTarget
      ? getValidGraveyardResourceTargets(projected, 'player', color)
      : [];
    const meta = getResourceMeta(color);
    return {
      color,
      valid: res.valid && canControl,
      requiresTarget: res.requiresTarget ?? meta.targetRequirement !== 'NONE',
      validTargets,
      cost: res.effectiveCost,
      usesLeft: Math.max(0, res.effectiveMaxUses - uses),
    };
  });

  const attackableMinionIds: string[] = [];
  if (projected.phase === 'PLAYING' && canControl &&
      (projected.turnStep === 'MAIN_1' || projected.turnStep === 'DECLARE_ATTACKERS')) {
    for (const m of getBoardMinions(player)) {
      if (canAttackCreature(projected, 'player', m.instanceId).valid) {
        attackableMinionIds.push(m.instanceId);
      }
    }
  }

  const blockOptions: Record<string, string[]> = {};
  if (projected.phase === 'PLAYING' && projected.turnStep === 'DECLARE_BLOCKERS' && canControl) {
    for (const m of getBoardMinions(player)) {
      const targets = getValidBlockTargets(projected, m.instanceId);
      if (targets.length > 0) {
        blockOptions[m.instanceId] = targets
          .filter((t): t is { kind: 'MINION'; instanceId: string } => t.kind === 'MINION')
          .map((t) => t.instanceId);
      }
    }
  }

  const manaPickColors: ManaColor[] =
    projected.phase === 'PLAYING' &&
    canControl &&
    projected.turnStep === 'MANA_PICK' &&
    !player.manaPickedThisTurn
      ? [...MANA_COLOR_ORDER]
      : [];

  const boardKeepChoice = canControl?buildBoardKeepChoiceSpec(projected):undefined;
  const drawHandChoice = canControl?buildDrawHandChoiceSpec(projected, authoritativeState, seat):undefined;

  return {
    actingSeat,
    playableHand,
    playableAbilities,
    usableResources,
    attackableMinionIds,
    blockOptions,
    manaPickColors,
    hasPlayableInstant: !isGrayV2AutoTurn(projected,'player') && projected.phase === 'PLAYING' && hasPlayableInstant(projected, 'player'),
    effectiveBoardStats,
    ...(boardKeepChoice ? { boardKeepChoice } : {}),
    ...(drawHandChoice ? { drawHandChoice } : {}),
  };
}

function buildBoardKeepChoiceSpec(projected: GameState): ProjectedBoardKeepChoiceSpec | undefined {
  const pending = projected.pendingBoardKeepChoice;
  if (!pending || pending.playerId !== 'player') return undefined;

  const { min, max } = getBoardKeepChoiceBounds(projected, 'player');
  const outcome = pending.outcome;
  const hydra = outcome === 'HYDRA_GRAVE';
  const w7Return=outcome==='W7_RETURN',w7Buff=outcome==='W7_BUFF';
  const gray = outcome === 'GRAY_PHASE_SLOT';
  const midasSlot = outcome === 'MIDAS_REDEPLOY_SLOT';
  const midasPair = outcome === 'MIDAS_REDEPLOY_PAIR';
  const village = outcome === 'MIDAS_VILLAGE_EXILE';
  const seal=outcome==='CITADEL_LOCK';
  const slots = outcome === 'WHITE_BOUNDARY_SLOT' || gray || midasSlot || seal;
  const eresa = outcome === 'ERESA_HP_BUFF';
  const hatchMode=outcome==='LEECH_BREED_MODE',handChoice=isWhiteCorePrivateChoice(outcome)||isBatchTwentyTwoHand(outcome)||isGbrRedHandChoice(outcome);
  const pansaMode=outcome==='PANSA_MODE';
  const timelineSetup=outcome==='GRAY_V2_TIMELINE_SETUP';
  const modeChoice = timelineSetup||isWhiteCoreModeChoice(outcome)||outcome === 'GRAY_MODE_CHOICE'||pansaMode||hatchMode;
  const excalibur = outcome === 'EXCALIBUR_CHOICE';
  const ignissaUpkeep = modeChoice && pending.casterCardId === 'dec13-ember-012';

  const titleTh = outcome==='GBR_RED_VALKARIAN_HAND'?'เลือกทิ้งการ์ดบนมือ 4 ใบ':timelineSetup?'เลือกพลังสำหรับ '+grayV2TimelineLabels[projected.players.player.grayV2Timeline?.powers.length??0]:isWhiteCoreModeChoice(outcome)?whiteCoreModeLabel(outcome,pending.whiteOffer).th:isWhiteCorePrivateChoice(outcome)?whiteCoreChoiceLabels[outcome].th:outcome==='MANOR_MARK_THREE'?(pending.casterCardId==='ccr-black-022'?'ETB คนรับใช้แวมไพร์: เลือกศัตรู 1 ตัว':'เลือกครีเชอร์ศัตรูสูงสุด 3 ตัว'):outcome==='SPIRIT_BLIND_ATTACKERS'?'เลือกผู้โจมตีศัตรู 2 ตัว':w7Return?'เลือกครีเชอร์สีขาวจากสุสาน':w7Buff?'เลือกครีเชอร์ที่จะได้รับพร':hatchMode?'เลือกวิธีรับปลิงแวมไพร์':handChoice?(outcome==='MANOR_CREATE_MAIDS'?'เลือกมนุษย์จากสุสานสูงสุด 3 ใบ':outcome==='MANOR_CALL_DECK'?'เลือกการ์ดคฤหาสน์แวมไพร์จากเด็ค 1 ใบ':outcome==='MANOR_BUTLER_DECK'?'เลือกครีเชอร์คฤหาสน์จากเด็คสูงสุด 2':outcome==='MANOR_CLUMSY_HAND'?'เลือกครีเชอร์คฤหาสน์จากมือ 1 ใบ':outcome==='MANOR_OFFER_VAL'?'เลือกการ์ดค่าร่ายเลขคี่จากสุสานสูงสุด 5':outcome==='MANOR_OFFER_EVA'?'เลือกการ์ดค่าร่ายเลขคู่จากสุสานสูงสุด 5':outcome==='SPIRIT_BLIND_GRAVE'?'เลือก Soul Harvest 2 ใบในสุสาน':outcome==='GRAVE_DEAL_ACCEPT'?'เลือกการ์ด 4 ใบจากสุสานคู่แข่ง':outcome==='CORPSE_DOLL_HAND'?'เลือกครีเชอร์ในมือ 2 ใบ':outcome==='VAMPIRE_SEARCH_DECK'?'เลือกแวมไพร์จากเด็คสูงสุด 2 ใบ':outcome==='SKELETON_SWORD_GRAVE'?'เลือกครีเชอร์โครงกระดูกจากสุสาน':outcome==='APE_BLOW_HAND'?'เลือกสัตว์ค่าร่าย 8 ขึ้นไปจากมือ':'เลือกแวมไพร์ในมือ 2 ใบ'):outcome==='ABYSSAL_STRIKE'?'เลือกเป้าหมายบนผิวน้ำ':outcome==='BONE_ARMOR'?'เลือกโครงกระดูกสุสาน':isFifteenRend(outcome)?'เลือกมีดจากสุสาน':outcome==='CORPSE_RECAST'?'จ่าย Corpsecraft เพื่อร่ายซ้ำ':isDeckOrder(outcome)?'เลือกจากการ์ดบนสุด':outcome==='SCOUT_MODE'?'เลือกสิ่งที่จะลาดตระเวน':outcome==='SCOUT_RESULT'?'ข้อมูลการลาดตระเวน':outcome==='NATURE'?'เลือกครีเชอร์ Nature':outcome==='GOLEM'?'จ่ายการ์ดเพื่อเรียกโกเล็ม':outcome==='GRAVE_MARK'?'เลือกครีเชอร์ศัตรู':outcome==='CITADEL_TRIBUTE'?'เลือกวีรชนจากสุสาน':outcome==='CITADEL_FORT'?'ให้ทหารกองหนุน +1/+1':outcome==='CITADEL_RESERVE'?'เลือกผู้ป้องกันเหนื่อยล้า 2 ตัว':seal?'เลือกช่องว่างฝ่ายตรงข้าม':outcome==='INFECTION_GRAVE'?'เลือกครีเชอร์เขียวล้วน 8 ใบจากสุสาน':outcome==='CORPSECRAFT'?'เลือกการ์ดจ่าย Corpsecraft':outcome==='BONE_BANK'?'ธนาคารกระดูก: เลือก 1–3 ใบ':outcome==='SWAP_TWO_HEALTH'?'เลือกครีเชอร์สองตัวเพื่อสลับ HP':hydra ? 'เลือกการ์ดไฮดร้าในสุสาน'
    : outcome === 'MIDAS_COMMAND' ? 'เลือกครีเชอร์สึกหรอ 0–5 ตัว'
    : excalibur ? 'เลือกผลของ Excalibur'
    : midasPair ? 'เลือกครีเชอร์ฝ่ายเรา 2 ตัว'
    : midasSlot ? 'เลือกช่องว่างที่จะย้ายไป'
    : village ? 'เลือกครีเชอร์ค่าร่าย 0 ฝั่งเราสองตัว'
    : ignissaUpkeep ? 'เพลิงนิรันดร์: เลือกค่าเลี้ยงดู'
    : modeChoice ? 'เลือกผลของการ์ด'
    : gray ? 'เลือกช่องให้ครีเชอร์กลับลงสนาม'
    : eresa ? 'เลือกครีเชอร์ฝ่ายเราให้ได้รับ +0/+4'
    : slots ? 'เลือกช่องเขตแดนฝั่งเรา'
    : outcome === 'WHITE_REDUCE_UNSELECTED' ? 'เลือกครีเชอร์ที่ไม่ถูกลด ATK'
    : outcome === 'BOTTOM_ORDER' ? 'เรียงการ์ดใต้เด็ค'
    : outcome === 'BOTTOM_SELECTED' ? 'เลือกครีเชอร์ส่งใต้เด็ค'
    : (outcome === 'BOUNCE_HIGHEST' || outcome === 'BOUNCE_NONLEGENDARY') ? 'เลือกครีเชอร์กลับขึ้นมือ'
    : outcome === 'EXILE_SELECTED_DRAW' ? 'เลือกครีเชอร์ที่จะนำออกจากเกม'
    : outcome === 'DAMAGE_UNSELECTED' ? 'เลือกครีเชอร์ที่จะกันดาเมจ'
    : 'เลือกครีเชอร์ที่จะเก็บไว้';

  const titleEn = outcome==='GBR_RED_VALKARIAN_HAND'?'Discard exactly four cards from hand':timelineSetup?'Assign power to '+grayV2TimelineLabels[projected.players.player.grayV2Timeline?.powers.length??0]:isWhiteCoreModeChoice(outcome)?whiteCoreModeLabel(outcome,pending.whiteOffer).en:isWhiteCorePrivateChoice(outcome)?whiteCoreChoiceLabels[outcome].en:outcome==='MANOR_MARK_THREE'?(pending.casterCardId==='ccr-black-022'?'Vampire Attendant ETB: choose one enemy creature':'Choose up to 3 enemy creatures'):outcome==='SPIRIT_BLIND_ATTACKERS'?'Choose two enemy attackers':w7Return?'Choose a White creature from your graveyard':w7Buff?'Choose creatures to bless':hatchMode?'Choose how to hatch Vampire Leeches':handChoice?(outcome==='MANOR_CREATE_MAIDS'?'Choose up to three Humans from graveyard':outcome==='MANOR_CALL_DECK'?'Choose one Vampire Manor card from deck':outcome==='MANOR_BUTLER_DECK'?'Choose up to two Manor creatures from deck':outcome==='MANOR_CLUMSY_HAND'?'Choose one Manor creature in hand':outcome==='MANOR_OFFER_VAL'?'Choose up to five odd-cost grave cards':outcome==='MANOR_OFFER_EVA'?'Choose up to five even-cost grave cards':outcome==='SPIRIT_BLIND_GRAVE'?'Choose two Soul Harvest cards in graveyard':outcome==='GRAVE_DEAL_ACCEPT'?'Choose four cards from enemy graveyard':outcome==='CORPSE_DOLL_HAND'?'Choose two creatures in hand':outcome==='VAMPIRE_SEARCH_DECK'?'Choose up to two Vampires from deck':outcome==='SKELETON_SWORD_GRAVE'?'Choose Skeleton creatures from graveyard':outcome==='APE_BLOW_HAND'?'Choose an Animal costing 8 or more':'Choose 2 Vampires in hand'):outcome==='ABYSSAL_STRIKE'?'Choose a surfaced enemy':outcome==='BONE_ARMOR'?'Choose Grave Skeletons':isFifteenRend(outcome)?'Choose knives from the graveyard':outcome==='CORPSE_RECAST'?'Choose Corpsecraft payment to recast':isDeckOrder(outcome)?'Choose from your top cards':outcome==='SCOUT_MODE'?'Choose what to scout':outcome==='SCOUT_RESULT'?'Scout report':outcome==='NATURE'?'Choose a Nature creature':outcome==='GOLEM'?'Choose payment for the Golem':outcome==='GRAVE_MARK'?'Mark an enemy creature':outcome==='CITADEL_TRIBUTE'?'Choose fallen creatures':outcome==='CITADEL_FORT'?'Upgrade new Soldiers':outcome==='CITADEL_RESERVE'?'Choose two tapped defenders':seal?'Choose empty enemy slots':outcome==='INFECTION_GRAVE'?'Choose eight mono-Green creatures from the graveyard':outcome==='CORPSECRAFT'?'Choose Corpsecraft payment':outcome==='BONE_BANK'?'Bank of Bones: choose one to three':outcome==='SWAP_TWO_HEALTH'?'Choose two creatures to swap HP':hydra ? 'Choose Hydra cards from your graveyard'
    : outcome === 'MIDAS_COMMAND' ? 'Choose 0–5 creatures with Wear'
    : excalibur ? 'Choose the effect of Excalibur'
    : midasPair ? 'Choose two friendly creatures'
    : midasSlot ? 'Choose an empty destination'
    : village ? 'Choose two friendly zero-cost creatures'
    : ignissaUpkeep ? 'Eternal Flame: choose upkeep'
    : modeChoice ? 'Choose an effect'
    : gray ? 'Choose where your phased creature returns'
    : eresa ? 'Choose a friendly creature to receive +0/+4'
    : slots ? 'Choose your sanctuary slot'
    : outcome === 'WHITE_REDUCE_UNSELECTED' ? 'Choose a creature to keep its ATK'
    : outcome === 'BOTTOM_ORDER' ? 'Order cards at the bottom of your deck'
    : outcome === 'BOTTOM_SELECTED' ? 'Choose a creature to put under your deck'
    : (outcome === 'BOUNCE_HIGHEST' || outcome === 'BOUNCE_NONLEGENDARY') ? 'Choose a creature to return to your hand'
    : outcome === 'EXILE_SELECTED_DRAW' ? 'Choose creatures to exile'
    : outcome === 'DAMAGE_UNSELECTED' ? 'Choose a creature to protect'
    : 'Choose creatures to keep';

  const descriptionTh = outcome==='GBR_RED_VALKARIAN_HAND'?'ทิ้งการ์ดที่เลือก 4 ใบลงสุสาน เพิ่ม HP ถาวรตามค่าร่ายเดิมรวม':timelineSetup?'ใช้แต่ละพลังได้ครั้งเดียว เลือกเฉพาะที่ยังไม่ได้จับคู่':isWhiteCoreModeChoice(outcome)?whiteCoreModeLabel(outcome,pending.whiteOffer).detailTh:isWhiteCorePrivateChoice(outcome)?whiteCoreChoiceLabels[outcome].detailTh:outcome==='MANOR_MARK_THREE'?'มอบ Blood Mark 1 ต่อตัว':outcome==='SPIRIT_BLIND_ATTACKERS'?'ยกเลิกการโจมตีหลังจ่าย Soul Harvest 2 ใบ':w7Return?'คืนลงสนาม HP 1 ติด Tap ไม่มี ETB และออกจากเกมเมื่อออกสนาม':w7Buff?'ครีเชอร์ที่เลือก +1/+1 ถาวร':hatchMode?'เรียกลงสนามได้เท่าที่มีช่องว่าง':handChoice?(outcome==='MANOR_CREATE_MAIDS'?'นำออกจากเกมและเรียกเมดตามจำนวน':outcome==='MANOR_CALL_DECK'?'นำใบที่เลือกขึ้นมือแล้วสับเด็ค':outcome==='MANOR_BUTLER_DECK'?'รับขึ้นมือ +0/+2 แล้วสับเด็ค':outcome==='MANOR_CLUMSY_HAND'?'สับกลับเด็คแล้วจั่วตามเงื่อนไข':outcome==='MANOR_OFFER_VAL'?'นำออกจากเกม ลดค่าร่ายวาเลเรียนใบละ 2':outcome==='MANOR_OFFER_EVA'?'นำออกจากเกม ลดค่าร่ายเอวานเจลีนใบละ 2':outcome==='SPIRIT_BLIND_GRAVE'?'นำ 2 ใบออกจากเกม':outcome==='GRAVE_DEAL_ACCEPT'?'ย้าย 4 ใบ สละ HP 8 ฟื้น HP คู่แข่ง 8':outcome==='CORPSE_DOLL_HAND'?'ทิ้งทั้งสองใบเพื่อสร้างตุ๊กตาซากศพ':outcome==='VAMPIRE_SEARCH_DECK'?'ค่าร่ายรวมไม่เกิน 8':outcome==='SKELETON_SWORD_GRAVE'?'นำใบที่เลือกออกจากเกม ทำดาเมจเท่าจำนวนใบ':outcome==='APE_BLOW_HAND'?'ทิ้งใบที่เลือกและทำดาเมจเท่ากับ ATK':'สับทั้ง 2 ใบกลับเข้าเด็ค'):isFifteenRend(outcome)?'นำมีดที่เลือกออกจากเกม':outcome==='CORPSE_RECAST'?'สละค่าร่ายรวมอย่างน้อย 8 และจ่ายค่าร่ายปกติ':outcome==='CITADEL_TRIBUTE'?'รับเกราะตามค่าร่ายรวม':outcome==='CITADEL_FORT'?'จ่ายอะไหล่ 2 ต่อตัว':outcome==='CITADEL_RESERVE'?'เรียกพลโล่หนัก 2 ตัวแทน':seal?'ล็อกจนต้นเทิร์นถัดไปของเรา':outcome==='INFECTION_GRAVE'?'นำออกจากเกม แล้วสุ่มเพิ่ม Infection ทีละ 1 รวม 8 ครั้ง':outcome==='CORPSECRAFT'?`เลือกค่าร่ายรวมอย่างน้อย ${pending.graveCost} หรือล้างตัวเลือกเพื่อยกเลิก`:outcome==='BONE_BANK'?'เลือกครบ 3 ใบ รับทรัพยากรม่วง 4':outcome==='SWAP_TWO_HEALTH'?'เลือกได้ทั้งสองฝั่ง ยกเว้น Legendary':hydra ? 'นำเฉพาะใบที่เลือกออกจากเกม ไม่ทำดาเมจใส่ฮีโร่'
    : outcome === 'MIDAS_COMMAND' ? 'เลือก 0 ตัวเพื่อรับจดหมาย หรือแลกตัวที่เลือกเป็นนักขุดเหมือง'
    : excalibur ? 'กวาดศัตรูที่ไม่ใช่ Legendary หรือเลือก Legendary ศัตรู 1 ตัว'
    : midasPair ? 'เลือกตามลำดับที่จะย้าย'
    : midasSlot ? `ครีเชอร์ตัวที่ ${pending.midasSecondMove ? 2 : 1}`
    : village ? 'ครีเชอร์ที่เลือกจะถูกนำออกจากเกม ไม่ลงสุสาน'
    : ignissaUpkeep ? 'จ่าย Flame 2 หรือให้ฮีโร่เราติด Burn 1 สแต็ก'
    : modeChoice ? 'เลือกหนึ่งผลตามข้อความการ์ด'
    : eresa ? 'เอเรซามอบ +0/+4 ให้ครีเชอร์ที่เลือก 1 ตัว'
    : slots ? 'เลือกช่องบนสนามฝ่ายเรา'
    : outcome === 'WHITE_REDUCE_UNSELECTED' ? 'ครีเชอร์ที่ไม่ถูกเลือกจะเสีย ATK 4 จนจบเทิร์น'
    : outcome === 'BOTTOM_ORDER' ? 'คลิกตามลำดับที่ต้องการจั่วเจอ (ใบแรกอยู่ด้านบนของกลุ่มที่ส่งใต้เด็ค)'
    : outcome === 'BOTTOM_SELECTED' ? 'เลือกครีเชอร์ ATK ตั้งแต่ 4 ขึ้นไป'
    : outcome === 'BOUNCE_NONLEGENDARY' ? 'เลือกครีเชอร์ของคุณที่ไม่ใช่โทเคนหรือระดับตำนาน'
    : outcome === 'BOUNCE_HIGHEST' ? 'เลือกจากครีเชอร์ที่ไม่ใช่โทเคนและมี ATK สูงที่สุด'
    : outcome === 'EXILE_SELECTED_DRAW' ? 'เลือกครีเชอร์ฝ่ายเรา 1–4 ตัวเพื่อนำออกจากเกม รับ Flame 6 หน่วย กระตุ้น Final Trigger แล้วจั่ว 3 ใบ'
    : outcome === 'DAMAGE_UNSELECTED' ? `หลังทั้งสองฝั่งเลือกแล้ว ครีเชอร์ตัวอื่นจะรับดาเมจ ${pending.damage ?? 0} หน่วย`
    : outcome === 'DESTROY' ? 'เมื่อทั้งสองฝั่งเลือกแล้ว ครีเชอร์ที่ไม่ได้เลือกจะถูกทำลายพร้อมกัน'
    : outcome === 'PHASE' ? 'ครีเชอร์ที่ไม่ได้เลือกจะออกจากสนามชั่วคราว แล้วคืนเมื่อเริ่มเทิร์นถัดไปของเจ้าของ'
    : 'เมื่อทั้งสองฝั่งเลือกแล้ว ครีเชอร์ที่ไม่ได้เลือกจะกลับมือเจ้าของพร้อมกัน';

  const descriptionEn = outcome==='GBR_RED_VALKARIAN_HAND'?'Discard four selected cards to the graveyard. Gain permanent HP equal to their total printed cost.':timelineSetup?'Each power triggers only once; choose an unassigned one.':isWhiteCoreModeChoice(outcome)?whiteCoreModeLabel(outcome,pending.whiteOffer).detailEn:isWhiteCorePrivateChoice(outcome)?whiteCoreChoiceLabels[outcome].detailEn:outcome==='MANOR_MARK_THREE'?'Give Blood Mark 1 to each':outcome==='SPIRIT_BLIND_ATTACKERS'?'Cancel attacks after exiling two Soul Harvest cards':w7Return?'Return tapped with 1 HP, without ETB; exile upon leaving':w7Buff?'Selected creatures gain permanent +1/+1':hatchMode?'Summon only as many as there are open slots.':handChoice?(outcome==='MANOR_CREATE_MAIDS'?'Exile chosen Humans and summon one Maid each':outcome==='MANOR_CALL_DECK'?'Add chosen card to hand and shuffle':outcome==='MANOR_BUTLER_DECK'?'Add to hand with +0/+2, then shuffle':outcome==='MANOR_CLUMSY_HAND'?'Shuffle it back and draw the specified cards':outcome==='MANOR_OFFER_VAL'?'Exile to reduce Valerian’s cost by 2 each':outcome==='MANOR_OFFER_EVA'?'Exile to reduce Evangeline’s cost by 2 each':outcome==='SPIRIT_BLIND_GRAVE'?'Exile two cards':outcome==='GRAVE_DEAL_ACCEPT'?'Transfer four cards, pay 8 HP and heal opponent 8':outcome==='CORPSE_DOLL_HAND'?'Discard both to create the Corpse Doll':outcome==='VAMPIRE_SEARCH_DECK'?'Combined printed cost at most 8':outcome==='SKELETON_SWORD_GRAVE'?'Exile selected cards and deal damage equal to their count':outcome==='APE_BLOW_HAND'?'Discard it and deal damage equal to its ATK.':'Shuffle both cards into your deck.'):isFifteenRend(outcome)?'Exile the chosen knives':outcome==='CORPSE_RECAST'?'Exile at least eight printed mana and pay the normal spell cost':outcome==='CITADEL_TRIBUTE'?'Gain armor equal to the combined printed cost':outcome==='CITADEL_FORT'?'Spend two Scrap per creature':outcome==='CITADEL_RESERVE'?'Summon two untapped Heavy Shieldbearers':seal?'Lock until your next turn begins':outcome==='INFECTION_GRAVE'?'Exile the chosen cards, then randomly add one Infection eight times':outcome==='CORPSECRAFT'?`Choose a printed cost total of at least ${pending.graveCost}, or leave empty to cancel`:outcome==='BONE_BANK'?'Choose three for four Corpses':outcome==='SWAP_TWO_HEALTH'?'Choose from either side, excluding Legendary':hydra ? 'Only the chosen cards are exiled. Hero targets are not affected.'
    : outcome === 'MIDAS_COMMAND' ? 'Choose zero for a Letter, or trade chosen creatures for Miners.'
    : excalibur ? 'Destroy all non-Legendary enemies or choose one enemy Legendary.'
    : midasPair ? 'Choose in the order they should move.'
    : midasSlot ? `Creature ${pending.midasSecondMove ? 2 : 1}`
    : village ? 'Exile both creatures without sending them to a graveyard.'
    : ignissaUpkeep ? 'Pay 2 Flame or apply one Burn stack to your hero.'
    : modeChoice ? 'Choose one of the listed outcomes.'
    : eresa ? 'Eresa gives +0/+4 to the single selected creature.'
    : slots ? 'Choose a board slot on your side.'
    : outcome === 'WHITE_REDUCE_UNSELECTED' ? 'Unselected creatures lose 4 ATK this turn.'
    : outcome === 'BOTTOM_ORDER' ? 'Select in the order you want to draw them (first comes first).'
    : outcome === 'BOTTOM_SELECTED' ? 'Choose a creature with at least 4 ATK.'
    : outcome === 'BOUNCE_NONLEGENDARY' ? 'Choose one of your non-token, non-Legendary creatures.'
    : outcome === 'BOUNCE_HIGHEST' ? 'Choose among your highest-ATK non-token creatures.'
    : outcome === 'EXILE_SELECTED_DRAW' ? 'Exile 1–4 friendly creatures, gain 6 Flame, trigger Final Triggers, then draw 3.'
    : outcome === 'DAMAGE_UNSELECTED' ? `After both sides choose, all other creatures take ${pending.damage ?? 0} damage.`
    : outcome === 'DESTROY' ? 'After both sides choose, all unselected creatures are destroyed together.'
    : outcome === 'PHASE' ? 'Unselected creatures phase out together and return at the start of their owners’ next turns.'
    : 'After both sides choose, all unselected creatures return to their owners’ hands together.';

  const modeOptions: ProjectedChoiceModeOption[] = [];
  if(outcome==='SCOUT_MODE')modeOptions.push({id:scoutModes[0],labelTh:'ค่าร่ายต่ำสุด',labelEn:'Cheapest'},{id:scoutModes[1],labelTh:'ค่าร่ายสูงสุด',labelEn:'Most expensive'});
  if (excalibur) {
    modeOptions.push({
      id: EXCALIBUR_WAVE,
      labelTh: 'ทำลายศัตรูที่ไม่ใช่ Legendary ทั้งหมด',
      labelEn: 'Destroy all non-Legendary enemies',
    });
  }
  if (modeChoice) {
    for (const opt of timelineSetup?grayV2TimelineOptions.filter(o=>pending.eligibleInstanceIds?.includes(o.id)):isWhiteCoreModeChoice(outcome)?whiteCoreModeOptions(outcome,pending.eligibleInstanceIds??[]):hatchMode?leechModeLabels():pansaMode?pansaModeLabels(pending.pansaMask??0,pending.eligibleInstanceIds??[]):grayModeOptions(pending.casterCardId).filter(o=>pending.eligibleInstanceIds?.includes(o.id)??true)) {
      modeOptions.push({ id: opt.id, labelTh: opt.th, labelEn: opt.en });
    }
  }

  const slotOptions: ProjectedChoiceSlotOption[] = [];
  if (slots) {
    const selectable = seal ? citadelSealSlots(projected,'player') : gray
      ? grayFreeReturnSlots(projected, 'player')
      : midasSlot
        ? midasRedeployDestinations(projected, 'player')
        : projected.players.player.board.map((_, i) => i);
    const slotPrefix = seal ? CITADEL_SLOT_PREFIX : gray ? GRAY_SLOT_PREFIX : midasSlot ? MIDAS_REDEPLOY_SLOT : 'white-slot-';
    projected.players[seal?'ai':'player'].board.forEach((m, i) => {
      const def = m ? findCardDef(m.cardId) : undefined;
      slotOptions.push({
        id: `${slotPrefix}${i}`,
        slotIndex: i,
        selectable: selectable.includes(i),
        ...(m ? { occupantCardId: m.cardId, occupantName: def?.name ?? def?.nameEn ?? m.cardId } : {}),
      });
    });
  }

  const cardCandidates: ProjectedChoiceCardItem[] = [];
  if(handChoice||isDeckOrder(outcome)||outcome==='SCOUT_RESULT'){
    deckOrderCards(pending.privateCards??[],outcome).forEach((c,index)=>cardCandidates.push({instanceId:c.instanceId,cardId:c.cardId,tag:'#'+(index+1)}));
  }else if (w7Return || hydra || isBatchNineGrave(outcome)) {
    const hydraCards = w7Return?getW7GraveChoiceCandidates(projected,'player'):hydra?getHydraGraveChoiceCandidates(projected,'player'):batchNineGraveCards(projected,'player',outcome);
    hydraCards.forEach((c, idx) => {
      cardCandidates.push({
        instanceId: c.instanceId,
        cardId: c.cardId,
        tag: `#${idx + 1}`,
      });
    });
  } else if (!slots && !modeChoice) {
    const candidates = getBoardKeepChoiceCandidates(projected, 'player');
    for (const m of candidates) {
      const stats = getEffectiveCreatureStats(projected, m);
      cardCandidates.push({
        instanceId: m.instanceId,
        cardId: m.cardId,
        slotIndex: m.slotIndex,
        attack: stats.attack,
        health: stats.health,
        maxHealth: stats.maxHealth,
        armor: stats.armor,
        tag: `#${m.slotIndex + 1}`,
      });
    }
  }

  return {
    sourceInstanceId: pending.sourceInstanceId,
    outcome,
    titleTh,
    titleEn,
    descriptionTh,
    descriptionEn,
    min,
    max,
    singleSelect: excalibur || modeChoice || (slots&&!seal),
    orderedSelection: outcome === 'BOTTOM_ORDER' || midasPair,
    ...(pending.midasSecondMove ? { midasSecondMove: true } : {}),
    modeOptions,
    slotOptions,
    cardCandidates,
  };
}

function buildDrawHandChoiceSpec(
  projected: GameState,
  authoritativeState: GameState,
  seat: PlayerId,
): ProjectedDrawHandChoiceSpec | undefined {
  const pending = projected.pendingDrawHandChoice;
  if (!pending || pending.playerId !== 'player') return undefined;

  const destination = pending.destination;
  const dragon = destination === 'GRAY_DRAGON_EYES';
  const endDiscard = destination === 'END_TURN_DISCARD';
  const midas = isMidasHandChoice(destination);
  const castle = destination === 'MIDAS_CASTLE';
  const midasCards = midas ? midasHandCandidates(projected, 'player') : [];
  const eden = isEdenHandChoice(destination) ? destination : undefined;
  const bounds = eden ? edenHandBounds(projected, 'player', eden) : undefined;
  const multiSelect = dragon || endDiscard || midas || !!eden;
  const authPlayer = authoritativeState.players[seat];
  const wanted = bounds ? bounds.max
    : dragon ? grayDragonEyesBounds(authPlayer)
    : endDiscard ? endTurnDiscardCount(projected, 'player')
    : midas ? (castle ? midasCards.length : Math.min(2, midasCards.length))
    : 1;
  const min = bounds ? bounds.min : castle ? Math.min(1, wanted) : wanted;
  const max = wanted;

  const discard = destination === 'DISCARD';
  const bury = destination === 'BURY_CREATURE';
  const housekeeper = destination === 'HOUSEKEEPER_BOTTOM';
  const train = destination === 'FORGE_DRILL';

  const titleTh = destination==='BURY_SOUL'?'เลือกการ์ด Soul Harvest ที่จะฝัง':destination==='BLUE_REPRICE'?'เลือกการ์ดฟ้าที่จะลดค่าร่าย':dragon ? 'ดวงตามังกรเวลา'
    : endDiscard ? 'ทิ้งการ์ดก่อนจบเทิร์น'
    : midas ? (castle ? 'เลือกก้อนทอง' : 'เลือกครีเชอร์ที่จะทิ้ง')
    : eden === 'EDEN_POT' ? 'เลือกเต้าหู้ใส่หม้อ'
    : eden === 'EDEN_DOUBLE' ? 'เลือกเมนูเต้าหู้ที่จะทำงานสองครั้ง'
    : eden === 'EDEN_DISCARD' ? 'เลือกการ์ดที่จะทิ้ง'
    : housekeeper ? 'แม่บ้านจัดการ์ดบนเด็ค'
    : bury ? 'เลือกครีเชอร์ที่จะฝัง'
    : train ? 'เลือกครีเชอร์บนมือเพื่อฝึกศึก'
    : discard ? 'เลือกการ์ดที่จะทิ้ง'
    : 'เลือกการ์ดที่จะวางใต้เด็ค';

  const titleEn = destination==='BURY_SOUL'?'Choose a Soul Harvest card to bury':destination==='BLUE_REPRICE'?'Choose a blue card to discount':dragon ? 'Eyes of the Time Dragon'
    : endDiscard ? 'End of turn: discard cards'
    : midas ? (castle ? 'Choose gold nuggets' : 'Choose Creatures to discard')
    : eden === 'EDEN_POT' ? 'Choose tofu for the pot'
    : eden === 'EDEN_DOUBLE' ? 'Choose a tofu dish to double'
    : eden === 'EDEN_DISCARD' ? 'Choose cards to discard'
    : housekeeper ? 'Housekeeper: Arrange the deck'
    : bury ? 'Choose a creature to bury'
    : train ? 'Choose a Creature in hand to train'
    : discard ? 'Choose a card to discard'
    : 'Choose a card to put on the bottom of your deck';

  const descriptionTh = destination==='BURY_SOUL'?'ฝังใบที่เลือกและสุ่มย้ายจากสุสานคู่ต่อสู้สูงสุด 3 ใบ':destination==='BLUE_REPRICE'?'ลดค่าร่ายฟ้า 3 และเพิ่มค่าร่ายฟ้า 3 ให้การ์ดสุ่มใบอื่น':dragon ? `เลือก ${wanted} ใบขึ้นมือ ใบที่เหลือจะอยู่ตามลำดับเดิม`
    : endDiscard ? `เลือกทิ้ง ${wanted} ใบ ให้เหลือ ${getEndTurnHandLimit(projected, 'player')} ใบในมือ`
    : midas ? (castle ? 'เลือกก้อนเล็ก 10% หรือก้อนใหญ่ 50% ต่อใบ' : 'เลือกครีเชอร์ค่าร่ายไม่เกิน 3 ให้ครบสองใบ')
    : bounds ? `เลือก ${bounds.min === bounds.max ? bounds.max : `${bounds.min}–${bounds.max}`} ใบ`
    : housekeeper ? 'เลือก 1 ใบวางใต้เด็ค จาก 2 ใบที่เหลือ ใบค่าร่ายต่ำกว่าจะอยู่บนสุด'
    : bury ? 'ส่งครีเชอร์ที่เลือกและโครงกระดูกสุสานอีก 3 ใบลงสุสาน'
    : train ? 'ครีเชอร์ที่เลือกได้ +2 ATK และเสีย 1 HP ตอนลงสนาม ต้องเล่นภายใน 90 วินาทีของเทิร์นคุณ'
    : discard ? 'เลือกการ์ด 1 ใบจากมือทั้งหมด การ์ดสะสมที่ทิ้งจะลงสุสาน'
    : pending.eligibleInstanceIds?'เลือกการ์ดหนึ่งในใบที่จั่วจากเวทนี้ไปวางใต้เด็ค':'เลือกการ์ด 1 ใบจากมือทั้งหมดเพื่อวางใต้เด็ค การ์ดจะไม่เข้าสุสาน';

  const descriptionEn = destination==='BURY_SOUL'?'Bury one card and move up to three from the opposing graveyard.':destination==='BLUE_REPRICE'?'Remove 3 blue cost; another random card gains 3 blue cost.':dragon ? `Choose ${wanted} to keep. The others stay in order.`
    : endDiscard ? `Discard ${wanted} cards to keep ${getEndTurnHandLimit(projected, 'player')} in hand.`
    : midas ? (castle ? 'Small nuggets add 10%; large ones add 50% each.' : 'Choose two creatures costing 3 or less.')
    : bounds ? `Choose ${bounds.min === bounds.max ? bounds.max : `${bounds.min}–${bounds.max}`} cards`
    : housekeeper ? 'Choose one card to put on the bottom. The cheaper of the remaining two goes on top.'
    : bury ? 'Send that creature and three Graveyard Skeletons to your graveyard.'
    : train ? 'The chosen Creature enters with +2 ATK and −1 HP. Play it within 90 seconds of your own turns.'
    : discard ? 'Choose a card from your entire hand. A discarded collectible card goes to the graveyard.'
    : pending.eligibleInstanceIds?'Choose one of the cards drawn by this spell to place under your deck.':'Choose one card from your entire hand to place at the bottom of your deck.';

  const sourceCards = dragon ? grayDragonEyeCandidates(authoritativeState, seat)
    : midas ? midasCards
    : eden ? edenHandCandidates(projected, 'player', eden)
    : endDiscard ? endTurnDiscardCandidates(projected, 'player')
    : isBatchNineHand(destination)?batchNineHandCards(projected,'player',destination)
    : housekeeper ? authPlayer.deck.slice(0, 3)
    : projected.players.player.hand.filter((card) => (!pending.eligibleInstanceIds||pending.eligibleInstanceIds.includes(card.instanceId))&&(!train || canChooseForgeDrill(card)) && (!bury || findCardDef(card.cardId)?.type==='CREATURE'));

  const cardCandidates: ProjectedChoiceCardItem[] = sourceCards.map((entry) => {
    const burnSeconds = getHandBurnSeconds(projected, 'player', entry);
    return {
      instanceId: entry.instanceId,
      cardId: entry.cardId,
      ...(burnSeconds !== undefined ? { tag: `🔥 ${burnSeconds}วิ` } : {}),
    };
  });

  return {
    sourceInstanceId: pending.sourceInstanceId,
    destination,
    titleTh,
    titleEn,
    descriptionTh,
    descriptionEn,
    min,
    max,
    multiSelect,
    cardCandidates,
  };
}
