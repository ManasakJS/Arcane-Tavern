import {prepareManorV2Practice} from '../manorV2Practice';
import { describe, expect, it } from 'vitest';
import { getAllCards, getCardDef } from '../cardRegistry';
import { createCardPractice } from '../cardPractice';
import { applyStatus, placeMinionInSlot, resolveDeaths } from '../effects';
import { FROST_AVATAR_RITUAL, getFrostAvatarOptions } from '../frostWave';
import { LEVIATHAN_ID } from '../glojoConfirmed';
import { timeId } from '../grayTimeWave';
import { MANA_COLOR_ORDER, getMinimumX, withInstanceManaCost } from '../mana';
import { getBoardMinions, getFreeBoardSlots } from '../positioning';
import { dispatchAction } from '../reducer';
import type { CardDefinition, CardInstance, GameState, MinionInstance } from '../types';
import {
  canActivateAbility,
  canPlayCard,
  getAdjacentMoveSlots,
  getBoardSlotPairOptions,
  getMultiCreatureSelections,
  getValidAbilityTargets,
  getValidTargetsForCard,
} from '../validation';

function addInst(cardId: string, state: GameState): CardInstance {
  return { cardId, instanceId: `audit_${state.nextInstanceNum++}` };
}

function buildRichAuditState(card: CardDefinition): GameState {
  const s = createCardPractice(card.id, 2026)!;
  const p = s.players.player;
  const ai = s.players.ai;

  // Ensure generous mana & resources for every card
  for (const c of MANA_COLOR_ORDER) {
    p.maxManaPool[c] = Math.max(40, card.manaCost.colored[c] ?? 0, p.maxManaPool[c]);
    p.manaPool[c] = p.maxManaPool[c];
    p.resources[c] = Math.max(20, p.resources[c]);
  }
  s.clock.remainingMs.player = Math.max(s.clock.remainingMs.player, 600_000);
  s.turnNumber = 4;

  // Ensure deck has enough cards (including combos, creatures, spells)
  while (p.deck.length < 15) {
    p.deck.push(addInst('dawn_squire', s), addInst('dec13-frost-004', s), addInst('dec13-frost-005', s));
  }
  while (ai.deck.length < 10) {
    ai.deck.push(addInst('dawn_squire', s));
  }

  // Ensure rich graveyard (collectibles, haste creatures, red creatures, hydras, blades, skeletons)
  const ensureGrave = (cid: string, minCount: number) => {
    const have = p.graveyard.filter(x => x.cardId === cid).length;
    for (let i = have; i < minCount; i++) p.graveyard.push(addInst(cid, s));
  };
  ensureGrave('dawn_squire', 4);
  const hasteCreature = getAllCards().find(c => !c.retired && c.type === 'CREATURE' && c.keywords.includes('HASTE'));
  if (hasteCreature) ensureGrave(hasteCreature.id, 6);
  const cost2Creature = getAllCards().find(c => !c.retired && c.type === 'CREATURE' && c.cost === 2);
  const vampLegend = getAllCards().find(c => !c.retired && c.type === 'CREATURE' && c.rarity === 'LEGENDARY' && c.name.includes('แวมไพร์'));
  ensureGrave('dec12-black-002', 6); // skeleton
  ensureGrave('dec11-blue-046', 4);
  ensureGrave('dec13-frost-021', 4);
  ensureGrave('dec11-grn-hydra-one-head', 4);

  // Add hand cards for cards that require discarding/training/gold/combos
  if (!p.hand.some(c => c.cardId === card.id)) p.hand.unshift(addInst(card.id, s));
  if (!p.hand.some(c => c.cardId === 'dawn_squire')) p.hand.push(addInst('dawn_squire', s));
  if (!p.hand.some(c => c.cardId === 'midas-campaign-aux-70')) p.hand.push(addInst('midas-campaign-aux-70', s));
  if (!p.hand.some(c => c.cardId === 'midas-campaign-aux-71')) p.hand.push(addInst('midas-campaign-aux-71', s));
  if (!p.hand.some(c => c.cardId === 'dec11-white-057')) p.hand.push(addInst('dec11-white-057', s));

  if(card.id==='ccr-green-124')placeMinionInSlot(s,'player',getCardDef('glo-grn-007'),'audit-breeding',0);

  // Ensure enemy board lead if required
  const minLead = card.minEnemyBoardLead ?? card.multiCreatureTargets?.minEnemyBoardLead ?? 0;
  if (minLead > 0) {
    for (let slot = 0; slot < 7 && getBoardMinions(ai).length - getBoardMinions(p).length < minLead; slot++) {
      if (!ai.board[slot]) {
        placeMinionInSlot(s, 'ai', getCardDef('dawn_squire'), `audit_lead_${s.nextInstanceNum++}`, slot);
      }
    }
  }

  // Ensure rich statuses/attributes on board creatures for targeted filters
  const applyCommonTags = (m: MinionInstance) => {
    m.summoningSickness = false;
    m.enteredBoardAtTurn = 1;
    m.maxHealth = Math.max(m.maxHealth, 6);
    m.health = Math.max(2, m.maxHealth - 2);
    m.statuses.wet = Math.max(m.statuses.wet, 2);
    m.statuses.burn = Math.max(m.statuses.burn, 1);
    if (!card.multiCreatureTargets?.coordinatedClash) {
      m.statuses.freeze = Math.max(m.statuses.freeze, 1);
      m.statuses.sleep = Math.max(m.statuses.sleep, 1);
    } else {
      m.statuses.freeze = 0;
      m.statuses.sleep = 0;
      m.tapped = false;
    }
    m.statuses.bleeding = Math.max(m.statuses.bleeding, 1);
    if (!m.statuses.bleedingDamage || m.statuses.bleedingDamage.length === 0) m.statuses.bleedingDamage = [1];
    m.statuses.poison = Math.max(m.statuses.poison, 1);
    m.statuses.vulnerable = Math.max(m.statuses.vulnerable, 1);
    m.statuses.weakened = card.multiCreatureTargets?.opposingPair ? 0 : Math.max(m.statuses.weakened, 1);
  };

  for (const m of getBoardMinions(ai)) {
    applyCommonTags(m);
  }
  for (const m of getBoardMinions(p)) {
    applyCommonTags(m);
  }

  // Ensure both sides have non-token collectible creatures for nonToken / opposingPair / coordinatedClash
  if (card.multiCreatureTargets) {
    const pSlot = getFreeBoardSlots(p)[0];
    if (pSlot !== undefined) {
      const m = placeMinionInSlot(s, 'player', getCardDef('dawn_squire'), `audit_mc_p_${s.nextInstanceNum++}`, pSlot);
      applyCommonTags(m);
      m.attack = Math.max(m.attack, 5);
    }
    const aiSlot = getFreeBoardSlots(ai)[0];
    if (aiSlot !== undefined) {
      const m = placeMinionInSlot(s, 'ai', getCardDef('dawn_squire'), `audit_mc_a_${s.nextInstanceNum++}`, aiSlot);
      applyCommonTags(m);
      m.attack = Math.max(m.attack, 8);
    }
  }

  // OnlyAt / NIGHT ETB
  if (card.effects.some(e => 'onlyAt' in e && e.onlyAt)) {
    const onlyAtEff = card.effects.find(e => 'onlyAt' in e && e.onlyAt) as { onlyAt?: 'DAY' | 'NIGHT' } | undefined;
    if (onlyAtEff?.onlyAt) s.timeOfDay = onlyAtEff.onlyAt;
  }
  if (card.effects.some(e => e.type === 'PURPLE_SIDE' && e.action === 'PAIN_SPELL')) {
    p.hero.hp = Math.min(p.hero.hp, 25);
  }

  // Filter-specific creature adjustments
  const f = card.creatureTargetFilter;
  if (f) {
    const targetSide = card.targetRequirement === 'FRIENDLY_MINION' ? p : ai;
    const sample = getBoardMinions(targetSide)[0];
    if (sample) {
      let activeSample = sample;
      if (f.exactPrintedCost === 2 && cost2Creature) {
        targetSide.board[sample.slotIndex] = null;
        activeSample = placeMinionInSlot(s, targetSide.id, cost2Creature, `audit_c2_${s.nextInstanceNum++}`, sample.slotIndex);
        applyCommonTags(activeSample);
      } else if ((f.requiredNameIncludes || f.requiredRarity) && vampLegend) {
        const matchCard = getAllCards().find(c =>
          !c.retired && c.type === 'CREATURE' &&
          (!f.requiredRarity || c.rarity === f.requiredRarity) &&
          (!f.requiredNameIncludes || c.name.includes(f.requiredNameIncludes))
        );
        if (matchCard) {
          targetSide.board[sample.slotIndex] = null;
          activeSample = placeMinionInSlot(s, targetSide.id, matchCard, `audit_f_${s.nextInstanceNum++}`, sample.slotIndex);
          applyCommonTags(activeSample);
        }
      } else if (f.hasActivatedAbility && !getCardDef(sample.cardId).activatedAbility) {
        const rep = getAllCards().find(c => !c.retired && c.type === 'CREATURE' && c.activatedAbility);
        if (rep) {
          targetSide.board[sample.slotIndex] = null;
          activeSample = placeMinionInSlot(s, targetSide.id, rep, `audit_ab_${s.nextInstanceNum++}`, sample.slotIndex);
          applyCommonTags(activeSample);
        }
      }
      if (f.maxCurrentHp !== undefined) activeSample.health = Math.min(activeSample.health, f.maxCurrentHp);
      if (f.minAttack !== undefined) activeSample.attack = Math.max(activeSample.attack, f.minAttack);
      if (f.tapped) activeSample.tapped = true;
      if (f.noArmor) activeSample.armor = 0;
      if (f.damaged) {
        activeSample.maxHealth = Math.max(activeSample.maxHealth, 5);
        activeSample.health = activeSample.maxHealth - 2;
      }
      if (f.requiredKeyword && !activeSample.keywords.includes(f.requiredKeyword)) {
        activeSample.keywords.push(f.requiredKeyword);
      }
      if (f.adjacentFriendly) {
        const adjSlot = activeSample.slotIndex > 0 ? activeSample.slotIndex - 1 : activeSample.slotIndex + 1;
        if (!targetSide.board[adjSlot]) {
          const adj = placeMinionInSlot(s, targetSide.id, getCardDef('dawn_squire'), `audit_adj_${s.nextInstanceNum++}`, adjSlot);
          applyCommonTags(adj);
        }
      }
      if (f.center && !targetSide.board[3]) {
        const ctr = placeMinionInSlot(s, targetSide.id, getCardDef('dawn_squire'), `audit_ctr_${s.nextInstanceNum++}`, 3);
        applyCommonTags(ctr);
      }
      if (f.requiredStatus) {
        applyStatus(s, 'player', { kind: 'MINION', instanceId: activeSample.instanceId }, f.requiredStatus, Math.max(1, f.minStatusStacks?.amount ?? 1), []);
      }
      if (f.minStatusStacks) {
        applyStatus(s, 'player', { kind: 'MINION', instanceId: activeSample.instanceId }, f.minStatusStacks.status, f.minStatusStacks.amount, []);
      }
      if (f.requiredAnyStatuses?.length) {
        applyStatus(s, 'player', { kind: 'MINION', instanceId: activeSample.instanceId }, f.requiredAnyStatuses[0], 1, []);
      }
    }
  }

  // Handle cards with specific play prerequisites
  if (card.requiresDayWithBoardAttack !== undefined) {
    s.timeOfDay = 'DAY';
    const m = getBoardMinions(p)[0] ?? placeMinionInSlot(s, 'player', getCardDef('dawn_squire'), `audit_atk_${s.nextInstanceNum++}`, 1);
    m.attack = Math.max(m.attack, card.requiresDayWithBoardAttack);
  }
  if (card.castWindow === 'COMBAT_TRICKS' || card.minEnemyAttackers !== undefined || f?.declaredBlocker || f?.blockedAttacker || f?.declaredAttacker) {
    s.turnStep = 'COMBAT_TRICKS';
    const aiAtk = getBoardMinions(ai)[0] ?? placeMinionInSlot(s, 'ai', getCardDef('dawn_squire'), `audit_eatk_${s.nextInstanceNum++}`, 1);
    const plyBlk = getBoardMinions(p)[0] ?? placeMinionInSlot(s, 'player', getCardDef('dawn_squire'), `audit_pblk_${s.nextInstanceNum++}`, 1);
    aiAtk.keywords.push('FLYING');
    plyBlk.keywords.push('REACH');
    if (card.targetRequirement === 'FRIENDLY_MINION' && (f?.blockedAttacker || f?.declaredAttacker)) {
      s.combat = {
        attackingPlayer: 'player',
        defendingPlayer: 'ai',
        attackers: [plyBlk.instanceId],
        blockers: { [plyBlk.instanceId]: [aiAtk.instanceId] },
        blockedSnapshot: { [plyBlk.instanceId]: true },
        priorityPlayer: 'player',
        tricksPassedBy: [],
      };
    } else {
      s.combat = {
        attackingPlayer: 'ai',
        defendingPlayer: 'player',
        attackers: [aiAtk.instanceId],
        blockers: { [aiAtk.instanceId]: [plyBlk.instanceId] },
        blockedSnapshot: { [aiAtk.instanceId]: true },
        priorityPlayer: 'player',
        tricksPassedBy: [],
      };
    }
  }
  if (card.effects.some(e => e.type === 'EXILE_HASTE_FROM_GRAVEYARD')) {
    ensureGrave('dec13-ember-001', 6);
  }
  if (card.effects.some(e => e.type === 'FILL_BOARD_FROM_GRAVE_COST')) {
    ensureGrave('dawn_squire', 8);
  }
  if (card.effects.some(e => e.type === 'RECYCLE_MANOR_MAID')) {
    const eff = card.effects.find(e => e.type === 'RECYCLE_MANOR_MAID')!;
    if (eff.type === 'RECYCLE_MANOR_MAID' && !getBoardMinions(p).some(m => m.cardId === eff.cardId)) {
      const slot = getFreeBoardSlots(p)[0];
      if (slot !== undefined) placeMinionInSlot(s, 'player', getCardDef(eff.cardId), `audit_maid_${s.nextInstanceNum++}`, slot);
    }
  }
  if (card.activatedAbility?.effects.some(e => e.type === 'GRAY_TEMPO' && e.action === 'GROUND')) {
    const enemy = getBoardMinions(ai)[0];
    if (enemy && !enemy.keywords.includes('FLYING')) enemy.keywords.push('FLYING');
  }
  if (card.activatedAbility?.effects.some(e => e.type === 'RED_EMBER' && e.action === 'SUNFORGE_TAP')) {
    const slot = getFreeBoardSlots(p)[0];
    if (slot !== undefined && !getBoardMinions(p).some(m => getCardDef(m.cardId).colors.includes('RED'))) {
      placeMinionInSlot(s, 'player', getCardDef('dec13-ember-001'), `audit_red_${s.nextInstanceNum++}`, slot);
    }
  }
  if (card.activatedAbility?.effects.some(e => e.type === 'WHITE_EDEN' && e.action === 'GRANT_HASTE')) {
    const slot = getFreeBoardSlots(p)[0];
    if (slot !== undefined && !getBoardMinions(p).some(m => getCardDef(m.cardId).name.includes('เต้าหู้'))) {
      placeMinionInSlot(s, 'player', getCardDef('dec11-white-057'), `audit_tofu_${s.nextInstanceNum++}`, slot);
    }
  }
  if (card.activatedAbility?.effects.some(e => e.type === 'HYDRA_QUEEN_SACRIFICE')) {
    const slot = getFreeBoardSlots(p)[0];
    if (slot !== undefined) {
      placeMinionInSlot(s, 'player', getCardDef('dawn_squire'), `audit_sac_${s.nextInstanceNum++}`, slot);
    }
  }
  if (card.activatedAbility?.effects.some(e => e.type === 'OCTOPUS_GRAPPLE')) {
    // Ensure opponent has an untapped lower-ATK creature in the same slot as our creature
    ai.board[2] = null;
    const opp = placeMinionInSlot(s, 'ai', getCardDef('dawn_squire'), `audit_oct_${s.nextInstanceNum++}`, 2);
    opp.attack = 1;
    opp.tapped = false;
  }
  if (card.id === 'dec13-midas-052') {
    // Needs two 0-cost friendly creatures on board
    const zeroCost = getAllCards().find(c => !c.retired && c.type === 'CREATURE' && c.cost === 0);
    if (zeroCost) {
      for (const zSlot of [1, 4]) {
        if (!p.board[zSlot]) placeMinionInSlot(s, 'player', zeroCost, `audit_z_${s.nextInstanceNum++}`, zSlot);
      }
    }
  }

  if(card.id==='w7-white-037'){
    p.board[0]=null;placeMinionInSlot(s,'player',getCardDef('w7-white-035'),'audit-chime',0);
  }
  if(card.id==='w7-white-030')for(const m of getBoardMinions(ai))m.w7Sin=3;
  if(card.id==='core-white-v2-127')ai.coreWhiteLastHeroDamage={turn:s.turnNumber-1,ids:getBoardMinions(ai).map(m=>m.instanceId)};
  if(card.id==='core-white-v2-128')ai.coreWhiteLastAttackers={turn:s.turnNumber-1,ids:getBoardMinions(ai).map(m=>m.instanceId)};
  prepareManorV2Practice(s,card);
  return s;
}

const cookOnly=(c:CardDefinition)=>[35,36,37,38,64,65,66,67,68].includes(c.tofuCampaignRow??0);

describe('Full 1,115-Card Runtime & Structural Audit', () => {
  const allCards = getAllCards().filter(c => !c.retired);

  it('covers all active cards (870+ active out of 1,115 total) and passes structural wiring invariants for every single card', () => {
    expect(getAllCards().length).toBeGreaterThanOrEqual(1100);
    expect(allCards.length).toBeGreaterThanOrEqual(850);
    const errors: string[] = [];

    for (const c of allCards) {
      if (c.type === 'CREATURE') {
        if ((c.effects.length > 0 || c.multiCreatureTargets !== undefined) && !c.keywords.includes('ETB')) {
          errors.push(`${c.id} (${c.name}): CREATURE has effects/multiCreatureTargets without ETB keyword`);
        }
        if (c.targetRequirement !== 'NONE' && !c.keywords.includes('ETB')) {
          errors.push(`${c.id} (${c.name}): CREATURE has targetRequirement=${c.targetRequirement} without ETB keyword`);
        }
        if ((c.finalTrigger?.length ?? 0) > 0 && !c.keywords.includes('FINAL_TRIGGER')) {
          errors.push(`${c.id} (${c.name}): CREATURE has finalTrigger without FINAL_TRIGGER keyword`);
        }
      } else if (c.type === 'SORCERY' || c.type === 'INSTANT') {
        if (['midas-campaign-aux-70','midas-campaign-aux-72'].includes(c.id)) {
          expect(c.collectible).toBe(false);expect(c.effects).toEqual([]); // Hand-only gold holding/combo payoffs.
        } else if(cookOnly(c)){
          expect(c.food).toBe(true);expect(c.effects).toEqual([]); // Ingredients resolve only through Cook.
        } else if (c.id === 'gray-v2-thanks') {
          expect(c.collectible).toBe(false); expect(c.cost).toBe(40); expect(c.effects).toEqual([]);
        } else if (!c.graveyardOnly && !c.startOfGameContract && c.effects.length === 0 && !c.multiCreatureTargets && !c.boardSlotPair && !c.cleanseModes && !c.w7CastModes?.some(m=>m.effects.length>0)) {
          errors.push(`${c.id} (${c.name}): spell has no effects/multiCreatureTargets/boardSlotPair/cleanseModes`);
        }
      }

      if (c.activatedAbility?.paymentOptions) {
        if (c.activatedAbility.paymentOptions.length === 0) {
          errors.push(`${c.id}: empty paymentOptions`);
        }
        for (const po of c.activatedAbility.paymentOptions) {
          if (po.mode !== 'CURRENT_MANA' && po.mode !== 'MAX_MANA') {
            errors.push(`${c.id}: invalid paymentOption mode ${String(po.mode)}`);
          }
        }
      }
    }

    expect(errors).toEqual([]);
  });

  const TRANSFORM_ONLY_CARDS = new Set(['dec12-purple-eresa-night', 'dec13-purple-002','manor-v2-005', 'dec13-green-016']);

  it('executes PLAY_CARD via dispatchAction cleanly for every playable non-retired card', () => {
    const failures: string[] = [];

    for (const card of allCards) {
      if (card.graveyardOnly || card.startOfGameContract || TRANSFORM_ONLY_CARDS.has(card.id)) continue;
      if(cookOnly(card)){const state=createCardPractice(card.id,2026)!;const ingredient=state.players.player.hand.find(c=>c.cardId===card.id)!;expect(canPlayCard(state,'player',ingredient.instanceId).valid).toBe(false);continue;}
      if(card.id==='million-year-token-amber-prison'){
        const state=buildRichAuditState(card),display=state.players.player.hand.find(c=>c.cardId===card.id);
        // This definition is a status display, not a spell; actual prison application
        // is covered through 011 in Million Year Collection practice tests.
        if(display)expect(canPlayCard(state,'player',display.instanceId).valid).toBe(false);
        continue;
      }
      const s = buildRichAuditState(card);
      if (card.boardSlotPair?.scope==='TAPPED_FIELD') s.players.player.field={cardId:'dec13-frost-002',instanceId:'audit-tapped-field',ownerId:'player',biome:'STONE',tapped:true,activatedUsedThisTurn:false};
      const handCard = s.players.player.hand.find(c => c.cardId === card.id)!;
      expect(handCard?.cardId).toBe(card.id);

      const effDef = withInstanceManaCost(card, handCard, s, 'player');
      let xValue: number | undefined;
      if (effDef.manaCost.hasX) {
        if (card.id === FROST_AVATAR_RITUAL) {
          xValue = getFrostAvatarOptions(s, 'player')[0] ?? 1;
        } else if (card.xMustUseAllOf) {
          xValue = Math.min(40, s.players.player.manaPool[card.xMustUseAllOf]);
        } else {
          xValue = Math.max(1, getMinimumX(effDef.manaCost));
        }
      } else if (card.id === 'gray-v2-154') {
        xValue = 30; // time wager in seconds, not X mana
      } else if (card.id === timeId(2)) {
        xValue = 2;
      } else if (card.id === timeId(10)) {
        xValue = 5;
      }

      let timeMode: 'HEADS' | 'TAILS' | 'UNDER' | 'OVER' | undefined;
      if (card.id === timeId(2) || card.id === 'gray-v2-154') timeMode = 'HEADS';
      if (card.id === timeId(12)) timeMode = 'UNDER';

      const castMode = card.w7OathCast?"w7-oath":card.w7CastModes?.[0]?.id??card.cleanseModes?.[0]?.status;
      const slotIndex = card.type === 'CREATURE' ? getFreeBoardSlots(s.players.player)[0] : undefined;

      const check = canPlayCard(s, 'player', handCard.instanceId, xValue, slotIndex);
      if (!check.valid) {
        failures.push(`${card.id} (${card.name}): canPlayCard invalid: ${check.reason}`);
        continue;
      }

      let target = check.requiresTarget && !card.multiCreatureTargets
        ? getValidTargetsForCard(s, 'player', handCard.instanceId)[0]
        : undefined;
      let resolvedSlot = slotIndex;

      if (target && card.effects.some(e => e.type === 'MOVE_CREATURE_ADJACENT')) {
        const moveSlots = getAdjacentMoveSlots(s, target, card);
        if (moveSlots.length === 0) {
          failures.push(`${card.id} (${card.name}): MOVE_CREATURE_ADJACENT has no destination slots`);
          continue;
        }
        resolvedSlot = moveSlots[0];
      }

      const targets = card.multiCreatureTargets
        ? getMultiCreatureSelections(s, 'player', handCard.instanceId)[0]
        : undefined;
      const boardSlotPair = card.boardSlotPair
        ? getBoardSlotPairOptions('player', card.boardSlotPair, s)[0]
        : undefined;

      try {
        const res = dispatchAction(s, {
          type: 'PLAY_CARD',
          playerId: 'player',
          instanceId: handCard.instanceId,
          slotIndex: resolvedSlot,
          target,
          targets,
          boardSlotPair,
          xValue,
          castMode,
          timeMode,
          ...(card.emberOverheat ? { overheat: true } : {}),
        });
        expect(res.state).toBeDefined();
        if (card.type === 'CREATURE' && card.keywords.includes('ETB')) {
          const fired = res.events.some(e => e.type === 'BATTLECRY_TRIGGERED' && e.cardId === card.id);
          if (!fired && !card.etbCenterOnly) {
            failures.push(`${card.id} (${card.name}): CREATURE with ETB did not emit BATTLECRY_TRIGGERED`);
          }
        }
      } catch (err) {
        failures.push(`${card.id} (${card.name}): dispatchAction(PLAY_CARD) threw: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    expect(failures).toEqual([]);
  });

  it('executes ACTIVATE_ABILITY via dispatchAction cleanly for every card with an activatedAbility', () => {
    const abilityCards = allCards.filter(c => Boolean(c.activatedAbility));
    const failures: string[] = [];

    for (const card of abilityCards) {
      const s = buildRichAuditState(card);
      const ab = card.activatedAbility!;
      const p = s.players.player;

      let sourceKind: 'MINION' | 'FIELD' = 'MINION';
      let sourceId: string;
      if (card.type === 'FIELD') {
        sourceKind = 'FIELD';
        sourceId = `audit_field_${s.nextInstanceNum++}`;
        if(card.id==='midas-campaign-028')p.midasInnerMinePoints=50;
        p.field = {
          instanceId: sourceId,
          cardId: card.id,
          ownerId: 'player',
          biome: card.fieldBiome ?? 'STONE',
          tapped: false,
          ...(card.id==='ccr-yellow-129' && {heroicPoints:8}),
          activatedUsedThisTurn: false,
        };
      } else {
        const freeSlot = getFreeBoardSlots(p)[0] ?? 2;
        p.board[freeSlot] = null;
        const placed = placeMinionInSlot(s, 'player', card, `audit_src_${s.nextInstanceNum++}`, freeSlot);
        placed.summoningSickness = false;
        placed.enteredBoardAtTurn = 1;
        placed.souls = 6;
        if(card.id==='dec11-blue-035') placed.gbrBlueBank=12;
        placed.statuses.sleep = 0;
        placed.statuses.freeze = 0;
        sourceId = placed.instanceId;
        if (ab.effects.some(e => e.type === 'OCTOPUS_GRAPPLE')) {
          s.players.ai.board[placed.slotIndex] = null;
          const opp = placeMinionInSlot(s, 'ai', getCardDef('dawn_squire'), `audit_oct_op_${s.nextInstanceNum++}`, placed.slotIndex);
          opp.attack = 1;
          opp.tapped = false;
        }
      }

      if(card.id==='gbr-v2-red-136') {
        p.board[0]=null;
        placeMinionInSlot(s,'player',getCardDef('gbr-v2-red-013'),`audit_solar_target_${s.nextInstanceNum++}`,0);
      }
      const paymentMode = ab.paymentOptions?.[0]?.mode;
      let xValue: number | undefined;
      if (card.id === LEVIATHAN_ID) xValue = 1;
      else if (card.whiteAurelia) xValue = 1;
      else if (card.id === 'dec13-ember-014'||card.id==='w7-white-030') xValue = 1;
      else if (ab.cost.hasX) xValue = Math.max(1, getMinimumX(ab.cost));

      const check = canActivateAbility(s, 'player', sourceKind, sourceId, ab.id, xValue ?? 0, paymentMode);
      if (!check.valid) {
        failures.push(`${card.id} (${card.name}): canActivateAbility invalid: ${check.reason}`);
        continue;
      }

      const target = check.requiresTarget ? getValidAbilityTargets(s, 'player', ab)[0] : undefined;
      if (check.requiresTarget && !target) {
        failures.push(`${card.id} (${card.name}): ability requiresTarget but has 0 valid targets`);
        continue;
      }

      try {
        const res = dispatchAction(s, {
          type: 'ACTIVATE_ABILITY',
          playerId: 'player',
          sourceKind,
          instanceId: sourceId,
          abilityId: ab.id,
          ...(xValue !== undefined ? { xValue } : {}),
          paymentMode,
          target,
        });
        expect(res.state).toBeDefined();
      } catch (err) {
        failures.push(`${card.id} (${card.name}): ACTIVATE_ABILITY threw: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    expect(failures).toEqual([]);
  });

  it('triggers FINAL_TRIGGER cleanly on death for every creature with finalTrigger', () => {
    const finalCards = allCards.filter(c => c.type === 'CREATURE' && (c.finalTrigger?.length ?? 0) > 0);
    const failures: string[] = [];

    for (const card of finalCards) {
      const s = buildRichAuditState(card);
      const p = s.players.player;
      const freeSlot = getFreeBoardSlots(p)[0] ?? 2;
      p.board[freeSlot] = null;
      const placed = placeMinionInSlot(s, 'player', card, `audit_ft_${s.nextInstanceNum++}`, freeSlot);
      if (card.id === 'dec13-frost-017') p.maxManaPool.BLUE = 12;

      const events: Parameters<typeof resolveDeaths>[1] = [];
      try {
        resolveDeaths(s, events, new Set([placed.instanceId]));
        if (!card.deathTransformCardId && !events.some(e => e.type === 'FINAL_TRIGGER_FIRED' && e.sourceInstanceId === placed.instanceId)) {
          failures.push(`${card.id} (${card.name}): resolveDeaths did not emit FINAL_TRIGGER_FIRED`);
        }
      } catch (err) {
        failures.push(`${card.id} (${card.name}): resolveDeaths threw: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    expect(failures).toEqual([]);
  });
});
