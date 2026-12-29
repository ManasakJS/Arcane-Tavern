import { pveObjectiveCardDefs } from './pveObjectiveCatalog';
import {
  getHydratedCardCatalog,
  getInitialCardCatalog,
  hydrateCardCatalog,
  registerCatalogHydrator,
  type CardCatalogPayload,
  type RawCardDefinition,
  type RawDeckPreset,
} from './cardCatalogSource';
import type {
  ActivatedAbility,
  CardDefinition,
  CardEffect,
  DeckPreset,
  ManaColor,
  ManaCost,
} from './types';

export { getHydratedCardCatalog, hydrateCardCatalog, type CardCatalogPayload };

function isManaColor(color: string): color is ManaColor {
  return (
    color === 'YELLOW' ||
    color === 'WHITE' ||
    color === 'BLUE' ||
    color === 'BLACK' ||
    color === 'RED' ||
    color === 'GREEN' ||
    color === 'GRAY'
  );
}

function deriveColors(raw: RawCardDefinition): ManaColor[] {
  if (raw.colors && raw.colors.length > 0) {
    return [...raw.colors];
  }
  if (raw.manaCost?.colored) {
    const keys = (Object.keys(raw.manaCost.colored) as ManaColor[]).filter(
      (k) => (raw.manaCost?.colored[k] ?? 0) > 0,
    );
    if (keys.length > 0) return keys;
  }
  if (isManaColor(raw.color)) {
    return [raw.color];
  }
  return [];
}

function deriveManaCost(raw: RawCardDefinition, colors: ManaColor[]): ManaCost {
  const cost = raw.manaCost ?? { colored: {}, generic: Math.max(0, raw.cost ?? 0) };
  if (isManaColor(raw.color) && colors.length === 1) {
    const color = colors[0];
    const fixedCost = cost.generic + Object.values(cost.colored).reduce((sum, pips) => sum + pips, 0);
    return {
      colored: fixedCost > 0 ? { [color]: fixedCost } : {},
      generic: 0,
      ...(cost.hasX !== undefined ? { hasX: cost.hasX } : {}),
      ...(cost.hasX ? { xColor: color, minX: cost.minX ?? (cost.xColor ? 1 : 0), ...(cost.maxX!==undefined&&{maxX:cost.maxX}) } : {}),
    };
  }
  return { ...cost, colored: { ...cost.colored } };
}

function cloneEffect(effect: CardEffect): CardEffect {
  if (effect.type === 'DRAW_MATCHING_DECK') return {...effect,cardTypes:[...effect.cardTypes],...(effect.discount && {discount:{...effect.discount}})};
  if (effect.type === 'DRAW_CARDS' && effect.minMaxMana) return {...effect,minMaxMana:{...effect.minMaxMana}};
  if (effect.type === 'GAIN_RANDOM_SOURCE_KEYWORD') return {...effect,keywords:[...effect.keywords]};
  if (effect.type === 'SCHEDULE_TURN_EFFECTS') return {...effect,effects:effect.effects.map(cloneEffect)};
  if (effect.type === 'RANDOM_GENERATED_CARD') return {...effect,cardIds:[...effect.cardIds]};
  if (effect.type === 'RANDOM_GRAVE_RESOURCE') return {...effect,colors:[...effect.colors]};
  if (effect.type === 'DRAW_ONE_PER_CARD_TYPE') return {...effect,cardTypes:[...effect.cardTypes]};
  if (effect.type === 'DAMAGE'  && effect.adjacentIfStatus) return {...effect,adjacentIfStatus:{...effect.adjacentIfStatus}};
  if (effect.type === 'AFFECT_FILTERED_CREATURES') return { ...effect, filter: { ...effect.filter, ...(effect.filter.anyStatus ? { anyStatus:[...effect.filter.anyStatus] } : {}) }, action: { ...effect.action } };
  if (effect.type === 'DAMAGE' && effect.bonusIfTargetStatus) {
    return { ...effect, bonusIfTargetStatus: { ...effect.bonusIfTargetStatus } };
  }
  if ((effect.type === 'TEMP_BUFF_MINION' || effect.type === 'BUFF_ALL_FRIENDLY') && effect.grantKeywords) {
    return { ...effect, grantKeywords: [...effect.grantKeywords] };
  }
  if (effect.type === 'SACRIFICE_FRIENDLY_FOR') {
    return {
      ...effect,
      bonusEffects: effect.bonusEffects.map(cloneEffect),
    };
  }
  return { ...effect };
}

function cloneActivatedAbility(ability: ActivatedAbility): ActivatedAbility {
  return {
    ...ability,
    ...(ability.targetFilter && {targetFilter:{...ability.targetFilter}}),
    ...(ability.paymentOptions && {paymentOptions:ability.paymentOptions.map(option=>({...option,effects:option.effects.map(cloneEffect)}))}),
    ...(ability.nightCost && {nightCost:{...ability.nightCost,colored:{...ability.nightCost.colored}}}),
    ...(ability.graveResourceCost && {graveResourceCost:{...ability.graveResourceCost}}),
    cost: {
      colored: { ...ability.cost.colored },
      generic: ability.cost.generic,
      ...(ability.cost.hasX !== undefined ? { hasX: ability.cost.hasX } : {}),
      ...(ability.cost.xColor!==undefined&&{xColor:ability.cost.xColor}),
      ...(ability.cost.minX!==undefined&&{minX:ability.cost.minX}),
      ...(ability.cost.maxX!==undefined&&{maxX:ability.cost.maxX}),
    },
    effects: ability.effects.map(cloneEffect),
  };
}

function cloneCreatureFilter(filter: CardDefinition['creatureTargetFilter']) {
  return filter && {
    ...filter,
    ...(filter.minStatusStacks && {minStatusStacks:{...filter.minStatusStacks}}),
    ...(filter.requiredAnyStatuses ? { requiredAnyStatuses: [...filter.requiredAnyStatuses] } : {}),
  };
}

function cloneCardDef(raw: RawCardDefinition): CardDefinition {
  const colors = deriveColors(raw);
  const manaCost = deriveManaCost(raw, colors);

  return {
    ...raw,
    ...(raw.maxManaX && {maxManaX:{...raw.maxManaX}}),
    ...(raw.requiresAvailableMana && {requiresAvailableMana:{...raw.requiresAvailableMana}}),
    colors,
    manaCost,
    keywords: [...raw.keywords],
    effects: raw.effects.map(cloneEffect),
    ...(raw.infectionEffects && {infectionEffects:raw.infectionEffects.map(cloneEffect)}),
    ...(raw.soulHarvestEffects && {soulHarvestEffects:raw.soulHarvestEffects.map(cloneEffect)}),
    ...(raw.w7CastModes&&{w7CastModes:raw.w7CastModes.map(mode=>({...mode,effects:mode.effects.map(cloneEffect)}))}),
    ...(raw.w7MiracleEffects && {w7MiracleEffects:raw.w7MiracleEffects.map(cloneEffect)}),
    ...(raw.graveResourceCost && { graveResourceCost: { ...raw.graveResourceCost } }),
    ...(raw.cleanseModes && { cleanseModes: raw.cleanseModes.map(mode => ({ ...mode })) }),
    ...(raw.creatureDeathReaction && { creatureDeathReaction: {
      ...raw.creatureDeathReaction,
      action: { ...raw.creatureDeathReaction.action },
    } }),
    ...(raw.namedFriendlyAura && { namedFriendlyAura: { ...raw.namedFriendlyAura } }),
    ...(raw.ownerTurnStartEffects && { ownerTurnStartEffects: raw.ownerTurnStartEffects.map(cloneEffect) }),
    ...(raw.ownerTurnEndEffects && { ownerTurnEndEffects: raw.ownerTurnEndEffects.map(cloneEffect) }),
    art: { ...raw.art },
    ...(raw.boardSlotPair ? { boardSlotPair: {
      ...raw.boardSlotPair,
      effects: raw.boardSlotPair.effects.map(cloneEffect) as typeof raw.boardSlotPair.effects,
    } } : {}),
    ...(raw.multiCreatureTargets ? {
      multiCreatureTargets: {
        ...raw.multiCreatureTargets,
        ...(raw.multiCreatureTargets.orderedRoles ? {
          orderedRoles: {
            primary: {
              ...raw.multiCreatureTargets.orderedRoles.primary,
              filter: cloneCreatureFilter(raw.multiCreatureTargets.orderedRoles.primary.filter),
              effects: raw.multiCreatureTargets.orderedRoles.primary.effects.map(cloneEffect) as typeof raw.multiCreatureTargets.effects,
            },
            optional: {
              ...raw.multiCreatureTargets.orderedRoles.optional,
              filter: cloneCreatureFilter(raw.multiCreatureTargets.orderedRoles.optional.filter),
              effects: raw.multiCreatureTargets.orderedRoles.optional.effects.map(cloneEffect) as typeof raw.multiCreatureTargets.effects,
            },
          },
        } : {}),
        ...(raw.multiCreatureTargets.opposingPair ? {
          opposingPair: {
            ...raw.multiCreatureTargets.opposingPair,
            friendlyFilter: cloneCreatureFilter(raw.multiCreatureTargets.opposingPair.friendlyFilter),
            enemyFilter: cloneCreatureFilter(raw.multiCreatureTargets.opposingPair.enemyFilter),
            friendlyEffects: raw.multiCreatureTargets.opposingPair.friendlyEffects?.map(cloneEffect) as typeof raw.multiCreatureTargets.effects | undefined,
            enemyEffects: raw.multiCreatureTargets.opposingPair.enemyEffects?.map(cloneEffect) as typeof raw.multiCreatureTargets.effects | undefined,
          },
        } : {}),
        // cloneEffect preserves the discriminant and scope of each entry.
        ...(raw.multiCreatureTargets.afterResolution ? { afterResolution: {...raw.multiCreatureTargets.afterResolution} } : {}),
      ...(raw.multiCreatureTargets.afterEffects ? { afterEffects: raw.multiCreatureTargets.afterEffects.map(cloneEffect) } : {}),
      effects: raw.multiCreatureTargets.effects.map(cloneEffect) as typeof raw.multiCreatureTargets.effects,
        ...(raw.multiCreatureTargets.singleEffects ? {
          singleEffects: raw.multiCreatureTargets.singleEffects.map(cloneEffect) as typeof raw.multiCreatureTargets.effects,
        } : {}),
      },
    } : {}),
    ...(raw.creatureTargetFilter ? { creatureTargetFilter: cloneCreatureFilter(raw.creatureTargetFilter) } : {}),
    ...(raw.combatWear ? { combatWear: { ...raw.combatWear } } : {}),
    ...(raw.onDamageStatuses
      ? { onDamageStatuses: { ...raw.onDamageStatuses } }
      : {}),
    ...(raw.positionRule
      ? {
          positionRule: {
            ...raw.positionRule,
            ...(raw.positionRule.grantKeywords
              ? { grantKeywords: [...raw.positionRule.grantKeywords] }
              : {}),
          },
        }
      : {}),
    ...(raw.dayBonus
      ? {
          dayBonus: {
            ...raw.dayBonus,
            ...(raw.dayBonus.grantKeywords
              ? { grantKeywords: [...raw.dayBonus.grantKeywords] }
              : {}),
          },
        }
      : {}),
    ...(raw.nightBonus
      ? {
          nightBonus: {
            ...raw.nightBonus,
            ...(raw.nightBonus.grantKeywords
              ? { grantKeywords: [...raw.nightBonus.grantKeywords] }
              : {}),
          },
        }
      : {}),
    ...(raw.secondaryActivatedAbility ? {secondaryActivatedAbility:cloneActivatedAbility(raw.secondaryActivatedAbility)} : {}),
    ...(raw.activatedAbility
      ? { activatedAbility: cloneActivatedAbility(raw.activatedAbility) }
      : {}),
    ...(raw.fieldBiome !== undefined ? { fieldBiome: raw.fieldBiome } : {}),
    ...(raw.fieldAura ? { fieldAura: { ...raw.fieldAura } } : {}),
    ...(raw.finalTrigger
      ? { finalTrigger: raw.finalTrigger.map(cloneEffect) }
      : {}),
    ...(raw.selfClockCostMs !== undefined
      ? { selfClockCostMs: raw.selfClockCostMs }
      : {}),
    ...(raw.lowHpBonus
      ? {
          lowHpBonus: {
            ...raw.lowHpBonus,
            ...(raw.lowHpBonus.grantKeywords
              ? { grantKeywords: [...raw.lowHpBonus.grantKeywords] }
              : {}),
          },
        }
      : {}),
    ...(raw.resourceUpgrade
      ? { resourceUpgrade: { ...raw.resourceUpgrade } }
      : {}),
  };
}

function cloneDeckPreset(raw: RawDeckPreset): DeckPreset {
  const colors: ManaColor[] =
    raw.colors && raw.colors.length > 0
      ? [...raw.colors]
      : isManaColor(raw.color)
        ? [raw.color]
        : ['YELLOW'];

  return {
    ...raw,
    colors,
    cardIds: [...raw.cardIds],
  };
}

let allCardsList: CardDefinition[] = [];
let allDecksList: DeckPreset[] = [];
const cardMap = new Map<string, CardDefinition>();
const deckMap = new Map<string, DeckPreset>();

// Hot engine paths only inspect definitions. Keep one lazy, deeply immutable
// copy per ID and leave the established clone-returning APIs unchanged.
const immutableCardViews = new Map<string, Readonly<CardDefinition>>();

function populateCardCatalog(payload: CardCatalogPayload): void {
  const nextCards = payload.cards.map((card) => cloneCardDef(card));
  const generatedEchoes: CardDefinition[] = [];
  if (nextCards.some((card) => card.id === 'glo-grn-025')) {
    generatedEchoes.push(
      ...nextCards
        .filter((card) => card.type === 'CREATURE' && !card.graveyardOnly)
        .map((card) => ({
          id: 'glo-echo-' + card.id,
          name: card.name,
          nameEn: card.nameEn,
          type: 'CREATURE' as const,
          rarity: card.rarity,
          color: card.color,
          colors: [...card.colors],
          cost: 0,
          manaCost: { colored: {}, generic: 0 },
          attack: card.attack,
          health: card.health,
          baseArmor: 0,
          effects: [],
          keywords: [],
          collectible: false,
          targetRequirement: 'NONE' as const,
          art: card.art,
          description: 'โทเคนสะท้อนกาล: คัดลอกชื่อและค่าสถานะพื้นฐาน แต่ไม่มีความสามารถ',
        })),
    );
  }
  const nextDecks = payload.decks.map(cloneDeckPreset);

  allCardsList = nextCards;
  allDecksList = nextDecks;
  cardMap.clear();
  immutableCardViews.clear();
  for (const card of [...nextCards, ...generatedEchoes, ...pveObjectiveCardDefs]) {
    cardMap.set(card.id, card);
  }
  deckMap.clear();
  for (const deck of nextDecks) {
    deckMap.set(deck.id, deck);
  }
}

for (const objCard of pveObjectiveCardDefs) {
  cardMap.set(objCard.id, objCard);
}
const initialCatalog = getInitialCardCatalog();
if (initialCatalog) {
  populateCardCatalog(initialCatalog);
}
registerCatalogHydrator(populateCardCatalog);

/**
 * Looks up a card definition by ID and throws if it does not exist.
 */
export function getCardDef(cardId: string): CardDefinition {
  const card = cardMap.get(cardId);
  if (!card) {
    throw new Error(`Card definition not found: "${cardId}"`);
  }
  return cloneCardDef(card);
}

/**
 * Looks up a card definition by ID, returning undefined if not found.
 */
export function findCardDef(cardId: string): CardDefinition | undefined {
  const card = cardMap.get(cardId);
  return card ? cloneCardDef(card) : undefined;
}

function cloneAndFreeze<T>(value:T):T {
  if (Array.isArray(value)) return Object.freeze(value.map(cloneAndFreeze)) as T;
  if (value!==null && typeof value==='object') {
    return Object.freeze(Object.fromEntries(Object.entries(value).map(
      ([key,child])=>[key,cloneAndFreeze(child)],
    ))) as T;
  }
  return value;
}

export function findCardDefView(cardId:string):Readonly<CardDefinition>|undefined {
  const cached=immutableCardViews.get(cardId);
  if(cached)return cached;
  const definition=cardMap.get(cardId);
  if(!definition)return;
  // Normalize exactly like the public getCardDef, once rather than for every
  // score/target/aura lookup. A separate graph isolates legacy caller clones.
  const view=cloneAndFreeze(cloneCardDef(definition));
  immutableCardViews.set(cardId,view);
  return view;
}

export function getCardDefView(cardId:string):Readonly<CardDefinition> {
  const view=findCardDefView(cardId);
  if(!view)throw new Error(`Card definition not found: "${cardId}"`);
  return view;
}

/**
 * Returns all card definitions (including tokens).
 */
export function getAllCards(): CardDefinition[] {
  return allCardsList.map(cloneCardDef);
}

/**
 * Returns only collectible card definitions available for deckbuilding.
 */
export function getCollectibleCards(): CardDefinition[] {
  return allCardsList.filter((card) => card.collectible && !card.retired).map(cloneCardDef);
}

/** Campaign cards are deck-legal in every mode; general random pools still exclude them. */
export function isGeneralPoolCard(card: Pick<CardDefinition, 'collectible' | 'retired' | 'cardSet'>): boolean {
  return card.collectible && !card.retired && card.cardSet !== 'CAMPAIGN';
}

export function getRandomCollectibleCards(): CardDefinition[] {
  return allCardsList.filter(isGeneralPoolCard).map(cloneCardDef);
}

/**
 * Looks up a deck preset by ID and throws if it does not exist.
 */
export function getDeckPreset(deckId: string): DeckPreset {
  // The old Y/Gray starter shares its color pair with the Chronomech guild.
  // Resolve existing submissions without listing a duplicate preset in the lobby.
  const resolvedId = deckId === 'gray_chrono_deck' ? 'yg_chronomech' : deckId;
  const deck = deckMap.get(resolvedId);
  if (!deck) {
    throw new Error(`Deck preset not found: "${deckId}"`);
  }
  return cloneDeckPreset(deck);
}

/**
 * Returns all predefined deck presets.
 */
export function getAllDecks(): DeckPreset[] {
  return allDecksList.map(cloneDeckPreset);
}
