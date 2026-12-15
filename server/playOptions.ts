import { getResourceMeta } from '../src/data/colors';
import { findCardDef, getCardDef } from '../src/engine/cardRegistry';
import { timeId } from '../src/engine/grayTimeWave';
import { EMBER_EMPEROR, EMBER_SPIRIT, getEmberSpiritFuel } from '../src/engine/redEmber';
import {
  getMaxAffordableX,
  getMinimumX,
  MANA_COLOR_ORDER,
  withInstanceManaCost,
} from '../src/engine/mana';
import {
  getBoardMinions,
  getEffectiveCreatureStats,
  isBoardSlotAvailable,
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
    const baseCheck = canPlayCard(projected, 'player', card.instanceId);
    const validTargets = baseCheck.valid ? getValidTargetsForCard(projected, 'player', card.instanceId) : [];

    const freeSlots: number[] = [];
    if (baseCheck.valid && def.type === 'CREATURE') {
      for (let slot = 0; slot < MAX_CREATURE_SLOTS; slot += 1) {
        if (isBoardSlotAvailable(player, slot) && canPlayCard(projected, 'player', card.instanceId, undefined, slot).valid) {
          freeSlots.push(slot);
        }
      }
    }

    const item: ProjectedPlayableHandItem = {
      instanceId: card.instanceId,
      valid: baseCheck.valid && actingSeat === 'player',
      ...(baseCheck.reason ? { reason: baseCheck.reason } : {}),
      requiresTarget: baseCheck.requiresTarget,
      validTargets,
      freeSlots,
    };

    if (def.cleanseModes && def.cleanseModes.length > 0) {
      item.castModes = def.cleanseModes.map((m) => ({ status: m.status, amount: m.amount }));
    }

    if (effCost.hasX) {
      const minX = getMinimumX(effCost);
      let maxX = getMaxAffordableX(player.manaPool, effCost);
      if (def.maxManaX) {
        maxX = Math.min(def.maxManaX.cap, player.maxManaPool[def.maxManaX.color]);
      } else if (def.graveyardCardX) {
        maxX = player.graveyard.filter((c) => c.cardId === def.graveyardCardX).length;
      }
      item.hasX = true;
      item.minX = minX;
      item.maxX = Math.max(minX, maxX);
    }

    if (def.multiCreatureTargets) {
      item.multiTargetMin = def.multiCreatureTargets.min;
      item.multiTargetMax = def.multiCreatureTargets.max;
      item.multiTargetGroups = baseCheck.valid
        ? getMultiCreatureSelections(projected, 'player', card.instanceId).slice(0, 64)
        : [];
    }

    if (def.boardSlotPair) {
      item.boardSlotPairs = getBoardSlotPairOptions('player', def.boardSlotPair);
    }

    if (def.emberOverheat && def.emberOverheat > 0) {
      item.emberOverheatCost = def.emberOverheat;
      item.emberOverheatCanPayHp = player.hero.hp > def.emberOverheat;
      item.emberOverheatCanPayFlame = (player.resources.RED ?? 0) >= def.emberOverheat;
    }

    if (card.cardId === EMBER_SPIRIT) {
      const fuel = getEmberSpiritFuel(projected, 'player');
      if (fuel.length > 0) {
        item.emberGraveFuel = fuel.map((c) => ({ instanceId: c.instanceId, cardId: c.cardId }));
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
        valid: actingSeat === 'player' && emberCommandOptions.some((c) => c.valid),
        requiresTarget: false,
        validTargets: [],
        ...(paymentModes ? { paymentModes } : {}),
        emberCommandOptions,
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
    const validTargets = res.valid ? getValidAbilityTargets(projected, 'player', ability) : [];
    const abilityItem: ProjectedPlayableAbility = {
      sourceKind,
      instanceId,
      abilityId: ability.id,
      name: ability.name,
      description: ability.description,
      valid: res.valid && actingSeat === 'player',
      requiresTarget: res.requiresTarget,
      validTargets,
      ...(paymentModes ? { paymentModes } : {}),
    };

    if (ability.cost.hasX) {
      const minX = getMinimumX(ability.cost);
      const maxX = getMaxAffordableX(player.manaPool, ability.cost);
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
      valid: res.valid && actingSeat === 'player',
      requiresTarget: res.requiresTarget ?? meta.targetRequirement !== 'NONE',
      validTargets,
      cost: res.effectiveCost,
      usesLeft: Math.max(0, res.effectiveMaxUses - uses),
    };
  });

  const attackableMinionIds: string[] = [];
  if (projected.phase === 'PLAYING' && actingSeat === 'player' &&
      (projected.turnStep === 'MAIN_1' || projected.turnStep === 'DECLARE_ATTACKERS')) {
    for (const m of getBoardMinions(player)) {
      if (canAttackCreature(projected, 'player', m.instanceId).valid) {
        attackableMinionIds.push(m.instanceId);
      }
    }
  }

  const blockOptions: Record<string, string[]> = {};
  if (projected.phase === 'PLAYING' && projected.turnStep === 'DECLARE_BLOCKERS' && actingSeat === 'player') {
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
    actingSeat === 'player' &&
    projected.turnStep === 'MANA_PICK' &&
    !player.manaPickedThisTurn
      ? [...MANA_COLOR_ORDER]
      : [];

  return {
    actingSeat,
    playableHand,
    playableAbilities,
    usableResources,
    attackableMinionIds,
    blockOptions,
    manaPickColors,
    hasPlayableInstant: projected.phase === 'PLAYING' && hasPlayableInstant(projected, 'player'),
    effectiveBoardStats,
  };
}
