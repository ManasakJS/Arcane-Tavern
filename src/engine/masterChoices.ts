import {tofuDefaultChoice} from './tofuCampaign';
import { findCardDefView as findCardDef } from './cardRegistry';
import { getBoardMinions, getEffectiveCreatureStats } from './positioning';
import { isWhiteCoreModeChoice, isWhiteCorePrivateChoice } from './whiteCoreChoices';
import { isBatchTwentyTwoHand } from './batchTwentyTwo';
import { isGbrRedHandChoice } from './redGbr';
import { getTotalAvailableMana } from './mana';
import { getCardComboInfo, MIDAS_LETTER_STACK_IDS } from './comboRecipes';
import { deckOrderCards, orderKind } from './refreshChoices';
import { resolveChoiceViaFairSim } from './aiSimEval';
import type { CardInstance, GameAction, GameState, ManaColor } from './types';

/**
 * Evaluates how valuable a card instance is to keep in hand or fetch for the AI.
 * Generalized across all decks & custom cards (no deckId hardcoding).
 */
export function masterCardKeepValue(state: GameState, card: CardInstance): number {
  const def = findCardDef(card.cardId);
  if (!def) return 0;
  const own = state.players.ai;
  const opp = state.players.player;
  const oppBoard = getBoardMinions(opp);
  const availMana = getTotalAvailableMana(own);
  const maxMana = Object.values(own.maxManaPool).reduce((s, n) => s + Math.max(0, n ?? 0), 0);

  let value = 0;
  // Affordability now or next turn
  const costGap = Math.max(0, def.cost - Math.max(availMana, maxMana + 1));
  value += Math.min(8, def.cost * 1.1) - costGap * 2.4;

  if (def.type === 'CREATURE') {
    const atk = def.attack ?? 0;
    const hp = def.health ?? 0;
    value += atk * 0.9 + hp * 0.65 + (def.baseArmor ?? 0) * 0.5;
    if (def.keywords.includes('FLYING')) value += 2.8;
    if (def.keywords.includes('REACH') && oppBoard.some((m) => getEffectiveCreatureStats(state, m).keywords.includes('FLYING'))) {
      value += 2.6;
    }
    if (def.keywords.includes('LIFELINK') && own.hero.hp <= 22) value += 2.4;
    if (def.keywords.includes('VIGILANCE') || def.keywords.includes('FIRST_STRIKE') || def.keywords.includes('DEATHTOUCH')) {
      value += 1.4;
    }
    if (def.whiteDamageCrest) value += 1.8;
    if (def.finalTrigger?.length) value += 1.5;
    if (def.activatedAbility) value += 1.6;
  } else if (def.type === 'INSTANT' || def.type === 'SORCERY') {
    const hasSweep = def.effects.some(
      (e) =>
        e.type === 'AOE_ENEMY_MINIONS' ||
        e.type === 'AOE_ALL_ENEMIES' ||
        (e.type === 'AFFECT_FILTERED_CREATURES' && e.scope !== 'FRIENDLY'),
    );
    const hasRemoval = def.effects.some(
      (e) => e.type === 'DESTROY_MINION' || e.type === 'DAMAGE' || e.type === 'X_DAMAGE' || e.type === 'BOUNCE_MINION',
    );
    const hasDraw = def.effects.some((e) => e.type === 'DRAW_CARDS');
    if (hasSweep) value += oppBoard.length >= 2 ? 6.5 : 2.5;
    if (hasRemoval) value += oppBoard.length >= 1 ? 4.2 : 1.8;
    if (hasDraw) value += own.hand.length <= 3 ? 4.0 : 2.0;
    if (def.type === 'INSTANT') value += 0.9;
  } else if (def.type === 'ALTAR') {
    const occupied=own.altars?.filter(Boolean).length??0;
    value += occupied>=3 ? -4 : 3.2;
  } else if (def.type === 'FIELD') {
    value += own.field ? 0.5 : def.rarity === 'LEGENDARY' || def.rarity === 'EPIC' ? 4.8 : 3.2;
  }

  // Value ramp cards highly while still climbing toward high-cost Win-Conditions
  const isRamp =
    def.effects.some(
      (e) =>
        (e.type === 'MODIFY_COLOR_MAX_MANA' && e.amount > 0) ||
        e.type === 'GAIN_MAX_MANA' ||
        e.type === 'GAIN_COLOR_MANA' ||
        e.type === 'BLUE_CAP',
    ) ||
    def.id === 'gbr-v2-red-036' ||
    def.id === 'dec13-midas-017' ||
    def.id === 'million-year-026';
  if (isRamp && maxMana < 14) {
    value += 3.8;
  }

  // Hand-combo partner protection: preserve active Frost/Leviathan/Midas combo pieces when partner is in hand
  const combo = getCardComboInfo(card.cardId);
  if (combo) {
    if (combo.kind === 'COMBINE' && combo.role === 'INGREDIENT') {
      const hasPartner = combo.partners.some((partner) =>
        own.hand.some((c) => c.instanceId !== card.instanceId && c.cardId === partner.id),
      );
      if (hasPartner) value += 5.5;
    } else if (combo.kind === 'STACK') {
      const hasOtherLetter = own.hand.some(
        (c) =>
          c.instanceId !== card.instanceId &&
          (MIDAS_LETTER_STACK_IDS as readonly string[]).includes(c.cardId),
      );
      if (hasOtherLetter) value += 4.5;
    }
  }

  if (def.rarity === 'LEGENDARY') value += 2.0;
  else if (def.rarity === 'EPIC') value += 1.0;

  return value;
}

/**
 * Smart, strictly public-info resolver for board/private/mode choices where Hard previously
 * fell back to `.slice(0, 1)` (White Core V2 Virtue/Offer/Tutor/Spirit, GBR Red, Batch 22).
 * Returns null if the choice should defer to standard AI choice handlers.
 */
export function resolveMasterBoardKeepChoice(state: GameState): GameAction | null {
  const p = state.pendingBoardKeepChoice;
  if (!p || p.playerId !== 'ai') return null;
  if(p.tofuPick)return {type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'ai',instanceIds:tofuDefaultChoice(state,'ai',p)};

  const own = state.players.ai;
  const opp = state.players.player;

  // The masked simulation cannot use unrevealed deck identities. DECK_SPLIT
  // requires different card types, so rank the actual revealed candidates.
  if(p.outcome==='DECK_SPLIT'||p.outcome==='DECK_SEVEN'){
    const cards=deckOrderCards(p.privateCards??[],p.outcome)
      .sort((a,b)=>masterCardKeepValue(state,b)-masterCardKeepValue(state,a));
    const picks=p.outcome==='DECK_SEVEN'?cards.slice(0,p.limit):[cards.find(c=>orderKind(c)==='CREATURE'),cards.find(c=>orderKind(c)==='SPELL')];
    return {type:'RESOLVE_BOARD_KEEP_CHOICE',playerId:'ai',instanceIds:picks.flatMap(c=>c?[c.instanceId]:[])};
  }
  if (isWhiteCoreModeChoice(p.outcome)) {
    const eligible = p.eligibleInstanceIds ?? [];
    if (!eligible.length) return { type: 'RESOLVE_BOARD_KEEP_CHOICE', playerId: 'ai', instanceIds: [] };

    if (p.outcome === 'WHITE_VIRTUE_MODE') {
      // Opponent (caster) must fulfill the chosen Virtue against us.
      // Pick the hardest quest for them to complete!
      const ownMissingHp = Math.max(0, own.hero.maxHp - own.hero.hp);
      const oppBoardPower = getBoardMinions(opp).reduce(
        (sum, m) => sum + Math.max(0, getEffectiveCreatureStats(state, m).attack),
        0,
      );
      // If we are near full HP, healing 12 ACTUAL HP to us is nearly impossible!
      if (ownMissingHp < 10 && eligible.includes('white-virtue-heal')) {
        return { type: 'RESOLVE_BOARD_KEEP_CHOICE', playerId: 'ai', instanceIds: ['white-virtue-heal'] };
      }
      // If opponent has strong board pressure, force them to stop hitting our hero HP!
      if (oppBoardPower >= 6 && eligible.includes('white-virtue-damage')) {
        return { type: 'RESOLVE_BOARD_KEEP_CHOICE', playerId: 'ai', instanceIds: ['white-virtue-damage'] };
      }
      if (eligible.includes('white-virtue-draw')) {
        return { type: 'RESOLVE_BOARD_KEEP_CHOICE', playerId: 'ai', instanceIds: ['white-virtue-draw'] };
      }
      return { type: 'RESOLVE_BOARD_KEEP_CHOICE', playerId: 'ai', instanceIds: [eligible[0]] };
    }

    if (p.outcome === 'WHITE_OFFER_REPLY') {
      // Accept card-draw offers when hand is low or we have weak non-Legendary cards to trade away.
      const nonLegendaries = own.hand.filter((c) => findCardDef(c.cardId)?.rarity !== 'LEGENDARY');
      const accept =
        own.hand.length <= 4 ||
        (own.hand.length <= 6 && nonLegendaries.length >= 2 && opp.hand.length >= own.hand.length);
      const preferred = accept ? 'white-accept' : 'white-reject';
      const picked = eligible.includes(preferred) ? preferred : eligible[0];
      return { type: 'RESOLVE_BOARD_KEEP_CHOICE', playerId: 'ai', instanceIds: [picked] };
    }

    if (p.outcome === 'WHITE_OFFER_COLOR') {
      // Pick the mana color that discounts the most cards currently in our hand.
      let bestId = eligible[0];
      let bestGain = -1;
      for (const id of eligible) {
        const color = id.replace(/^white-color-/, '') as ManaColor;
        let gain = 0;
        for (const c of own.hand) {
          const def = findCardDef(c.cardId);
          if (!def) continue;
          const colored = def.manaCost.colored[color] ?? 0;
          if (colored > 0) gain += Math.min(2, colored) + (def.cost <= 6 ? 1 : 0.4);
        }
        if (gain > bestGain) {
          bestGain = gain;
          bestId = id;
        }
      }
      return { type: 'RESOLVE_BOARD_KEEP_CHOICE', playerId: 'ai', instanceIds: [bestId] };
    }
  }

  if (isWhiteCorePrivateChoice(p.outcome) || isBatchTwentyTwoHand(p.outcome) || isGbrRedHandChoice(p.outcome)) {
    const candidates = p.privateCards ?? [];
    if (!candidates.length) {
      return { type: 'RESOLVE_BOARD_KEEP_CHOICE', playerId: 'ai', instanceIds: [] };
    }
    const wantWorst =
      p.outcome === 'WHITE_REPLACE' ||
      p.outcome === 'WHITE_GIVE_DRAW' ||
      p.outcome === 'WHITE_OFFER_DISCARD' ||
      p.outcome === 'WHITE_OFFER_GIVE' ||
      p.outcome === 'GBR_RED_HAND_EXILE' || p.outcome === 'GBR_RED_DISCARD_BUFF' ||
      p.outcome === 'GBR_RED_VALKARIAN_HAND';

    if (p.outcome === 'WHITE_SPIRIT') {
      // Spirit becomes 0 ATK Wall that dies after first block -> maximize HP + Armor + defensive keywords
      const sorted = [...candidates].sort((a, b) => {
        const da = findCardDef(a.cardId);
        const db = findCardDef(b.cardId);
        const sa = (da?.health ?? 0) + (da?.baseArmor ?? 0) + (da?.keywords.includes('FLYING') || da?.keywords.includes('REACH') ? 4 : 0);
        const sb = (db?.health ?? 0) + (db?.baseArmor ?? 0) + (db?.keywords.includes('FLYING') || db?.keywords.includes('REACH') ? 4 : 0);
        return sb - sa;
      });
      return {
        type: 'RESOLVE_BOARD_KEEP_CHOICE',
        playerId: 'ai',
        instanceIds: sorted.slice(0, p.limit).map((c) => c.instanceId),
      };
    }

    const ranked = [...candidates].sort((a, b) => {
      const va = masterCardKeepValue(state, a);
      const vb = masterCardKeepValue(state, b);
      return wantWorst ? va - vb : vb - va;
    });
    return {
      type: 'RESOLVE_BOARD_KEEP_CHOICE',
      playerId: 'ai',
      instanceIds: ranked.slice(0, p.outcome==='GBR_RED_VALKARIAN_HAND'
        ? Math.max(1,Math.min(p.limit,ranked.filter(c=>masterCardKeepValue(state,c)<=3).length))
        : p.limit).map((c) => c.instanceId),
    };
  }

  // Fair reducer-simulation fallback for ALL modern expansion choices
  // (Million Year, Manor V2, Black V2, Gray V2, GBR Blue/Green, W7, Excalibur, etc.)
  const simChoice = resolveChoiceViaFairSim(state);
  if (simChoice) return simChoice;

  return null;
}

/**
 * General, deck-agnostic mulligan for Master AI (works on custom decks and all presets).
 * Keeps a smooth early curve (cost 1-3 creatures + at most one cheap interaction) and
 * ships clunky 5+ cost bricks or redundant duplicates.
 */
export function masterMulligan(state: GameState, playerId: 'player' | 'ai'): string[] {
  const player = state.players[playerId];
  const opening = player.hand.map((card) => ({ card, def: findCardDef(card.cardId) }));
  const cheapCreatures = opening.filter(({ def }) => def?.type === 'CREATURE' && def.cost <= 3);
  const hasTurn12Body = opening.some(({ def }) => def?.type === 'CREATURE' && def.cost <= 2);

  const keepIds = new Set<string>();
  const keptCardIds = new Set<string>();

  // 1) Always keep up to two cost 1-3 creatures (prefer distinct early curve)
  for (const { card, def } of [...cheapCreatures].sort((a, b) => (a.def?.cost ?? 9) - (b.def?.cost ?? 9))) {
    if (!def) continue;
    if (keepIds.size < 2 || (!keptCardIds.has(card.cardId) && def.cost <= 2)) {
      keepIds.add(card.instanceId);
      keptCardIds.add(card.cardId);
    }
  }

  // 2) Keep up to two cheap ramp / draw / removal spells (prioritizing early mana ramp so
  //    Competitive Constructed decks reach 12-24+ mana Win-Conditions reliably without bricking)
  const isCheapRamp = (def: NonNullable<ReturnType<typeof findCardDef>>): boolean =>
    def.cost <= 4 &&
    (def.effects.some(
      (e) =>
        (e.type === 'MODIFY_COLOR_MAX_MANA' && e.amount > 0) ||
        e.type === 'GAIN_MAX_MANA' ||
        e.type === 'GAIN_COLOR_MANA' ||
        e.type === 'BLUE_CAP',
    ) ||
      def.id === 'gbr-v2-red-036' ||
      def.id === 'dec13-midas-017' ||
      def.id === 'core-white-v2-033' ||
      def.id === 'core-white-v2-034' ||
      def.id === 'core-white-v2-083');

  const earlyRamp = opening
    .filter(({ card, def }) => !keepIds.has(card.instanceId) && def && isCheapRamp(def))
    .sort((a, b) => (a.def?.cost ?? 9) - (b.def?.cost ?? 9));
  for (const r of earlyRamp.slice(0, 2)) {
    if (keepIds.size < 3 || r.def!.cost <= 3) {
      keepIds.add(r.card.instanceId);
      keptCardIds.add(r.card.cardId);
    }
  }

  const utility = opening
    .filter(({ card, def }) => !keepIds.has(card.instanceId) && def && def.type !== 'CREATURE' && def.cost <= 3)
    .sort((a, b) => (a.def?.cost ?? 9) - (b.def?.cost ?? 9));
  if (utility.length > 0 && keepIds.size < 3 && (hasTurn12Body || (utility[0].def?.cost ?? 9) <= 2)) {
    keepIds.add(utility[0].card.instanceId);
  }

  // 3) If we have a solid turn 1-2 body + 3-drop (or early ramp), keeping one strong 4-drop creature
  //    or 5-mana engine Field sets up a crisp curve; always ship 6+ cost finishers back!
  if ((hasTurn12Body || earlyRamp.length > 0) && keepIds.size >= 2) {
    const curvePayoff = opening.find(
      ({ card, def }) =>
        !keepIds.has(card.instanceId) &&
        def &&
        ((def.type === 'CREATURE' && def.cost === 4) ||
          (def.type === 'FIELD' && def.cost <= 5 && (def.rarity === 'EPIC' || def.rarity === 'LEGENDARY'))),
    );
    if (curvePayoff) keepIds.add(curvePayoff.card.instanceId);
  }

  return opening.filter(({ card }) => !keepIds.has(card.instanceId)).map(({ card }) => card.instanceId);
}
