import type {GrayTempoRule} from './grayTempo';
import type {GrayCoreRule} from './grayCore';

export type PlayerId = 'player' | 'ai';

export type AiDifficulty = 'normal' | 'hard' | 'master' | 'nightmare';

export type ManaColor =
  | 'YELLOW'
  | 'WHITE'
  | 'BLUE'
  | 'BLACK'
  | 'RED'
  | 'GREEN'
  | 'GRAY';

export type CardColor = ManaColor | 'COLORLESS' | 'MULTI';

export type CardType = 'CREATURE' | 'INSTANT' | 'SORCERY' | 'FIELD' | 'ALTAR';

/** Public back-row card; the enclosing PlayerState determines ownership. */
export interface AltarInstance extends CardInstance { harvestGreenDeathRemainder?:number; midasTurn?:number; midasUses?:number; remaining?: number; targetId?: string; oathBroken?: boolean;
  gbrRedSide?: PlayerId; gbrRedSlots?: number[]; gbrRedGoal?:number;
  gbrRedCommand?: Partial<Record<PlayerId,{remaining:number;played:number;ids:string[]}>>;
  gbrRedDrawIds?: string[];
}

export type TimeOfDay = 'DAY' | 'NIGHT';

export type FieldBiome =
  | 'STONE'
  | 'OCEAN'
  | 'VOLCANO'
  | 'FOREST'
  | 'CITADEL'
  | 'SANCTUARY'
  | 'NECROPOLIS'
  | 'CHRONOS';

export type ManaPool = Record<ManaColor, number>;

export interface ManaCost {
  maxX?: number;
  colored: Partial<Record<ManaColor, number>>;
  generic: number;
  hasX?: boolean;
  xColor?: ManaColor;
  minX?: number;
}

export type StatusKind =
  | 'poison'
  | 'bleeding'
  | 'laceration'
  | 'burn'
  | 'wet'
  | 'freeze'
  | 'sleep'
  | 'vulnerable'
  | 'weakened'
  | 'bloodMark'
  | 'spore'
  | 'moltenArmor';

export interface StatusEffects {
  poison: number;
  bleeding: number;
  laceration: number;
  burn: number;
  burnRemainingMs: number;
  burnTickAccumMs: number;
  wet: number;
  freeze: number;
  frostResistance?:number;
  moltenArmor: number;
  /** Innate ice is separate from temporary Freeze stacks and cannot expire or be cleansed. */
  innateFreeze?: true;
  prisonFreezeThroughTurn?:number;
  sleep: number;
  vulnerable: number;
  innateVulnerable?: true;
  weakened: number;
  bloodMark: number;
  spore: number;
  bleedingDamage?: number[];
  /** Parallel to bleedingDamage; only the forest spell marks its own stacks. */
  bleedingForestReclaim?: boolean[];
  wetTurns?: number[];
  freezeHasTriggered?: boolean;
  burnStacks?: BurnStack[];
  /** Number of the affected side’s turns left before Burn can be reapplied. */
  burnImmunityOwnerTurns?: number;
}

export function isFrozen(statuses: StatusEffects): boolean {
  return statuses.innateFreeze === true || statuses.freeze > 0 || statuses.prisonFreezeThroughTurn!==undefined;
}

export interface BurnStack {
  gbrSolarLock?:true; gbrRedCommandBurn?:true;
  sourcePlayerId: PlayerId;
  ticksLeft: number;
  ownElapsedMs: number;
  opposingElapsedMs: number;
  /** Still ticks at the usual rate, but does not expire from ticking. */
  permanent?: true;
  /** Separate from dispellable Burn sources; managed by the day/night cycle. */
  sunlight?: true;
}

export interface CombatWear {
  attackDelta: number;
  healthDelta: number;
  onAttack?: boolean;
  onBlock?: boolean;
}

export type Keyword =
  | 'PREDATOR'
  | 'HASTE'
  | 'FLYING'
  | 'REACH'
  | 'TRAMPLE'
  | 'FIRST_STRIKE'
  | 'VIGILANCE'
  | 'LIFELINK'
  | 'DEATHTOUCH'
  | 'ETB'
  | 'CHARGE'
  | 'WALL'
  | 'TITAN'
  | 'HEALING'
  | 'FINAL_TRIGGER'
  | 'UNTIRING'
  | 'UNTAPPABLE'
  | 'ARMOR_PIERCE'
  | 'INFLICT_BLEED'
  | 'INFLICT_POISON'
  | 'COMBO';

export type CardRarity = 'COMMON' | 'RARE' | 'EPIC' | 'LEGENDARY';

export type CardSet = 'STANDARD' | 'CAMPAIGN';

export type TargetRequirement =
  | 'NONE'
  | 'ANY'
  | 'ANY_MINION'
  | 'ENEMY'
  | 'ENEMY_MINION'
  | 'FRIENDLY_MINION'
  | 'FRIENDLY';

export type TargetRef =
  | { kind: 'HERO'; playerId: PlayerId }
  | { kind: 'MINION'; instanceId: string };

/** Additional restrictions for a card that selects one creature; all conditions must pass. */
export interface CreatureTargetFilter {
  /** A hero can remain eligible; these conditions apply only to creature targets. */
  allowHero?: true;
  maxCurrentHp?: number;
  atMostHalfHp?: true;
  minAttack?: number;
  lowestAttackOnSide?:true;
  damagedEnemyHeroLastTurn?:true;
  atMostOpposingHighestAttack?:true;
  requiredStatus?: StatusKind;
  minStatusStacks?: { status: StatusKind; amount: number };
  blockedAttacker?: true;
  requiredAnyStatuses?: StatusKind[];
  damaged?: true;
  noArmor?: true;
  tapped?: true;
  declaredAttacker?: true;
  tappedOrAttacking?: true;
  declaredBlocker?: true;
  requiredKeyword?: Keyword;
  flank?: true;
  center?: true;
  adjacentFriendly?: true;
  hasActivatedAbility?: true;
  maxPrintedCost?: number;
  exactPrintedCost?: number;
  requiredManaColor?: ManaColor;
  requiredCardId?: string;
  requiredNameIncludes?: string;
  requiredTribe?: 'ANIMAL'|'DINOSAUR';
  requiredRarity?: CardRarity;
  allowedRarities?: CardRarity[];
  nonToken?: true;
  notLegendary?: true;
}

export interface PositionRule {
  kind: 'FLANK' | 'CENTER' | 'ADJACENT_AURA';
  attackBonus?: number;
  healthBonus?: number;
  armorBonus?: number;
  grantKeywords?: Keyword[];
  description: string;
}

export type AbilityPaymentMode = 'CURRENT_MANA' | 'MAX_MANA';
export interface AbilityPaymentOption {
  mode: AbilityPaymentMode;
  color: ManaColor;
  amount: number;
  effects: CardEffect[];
}
export interface ActivatedAbility {
  excludesSource?: true;
  onlyAt?: TimeOfDay;
  ownerTurnCooldown?: number;
  excludedTargetCardId?: string;
  targetFilter?: CreatureTargetFilter;
  maxTargetRarity?: CardRarity;
  paymentOptions?: AbilityPaymentOption[];
  nightCost?: ManaCost;
  usesPerInstance?: number;
  /** Shared across copies of this Field ability for the turn. */
  fieldUsesPerTurn?: number;
  id: string;
  name: string;
  cost: ManaCost;
  corpsecraft?: number;
  heroHpCost?: number;
  graveResourceCost?: {color: ManaColor; amount: number};
  tapSelf?: boolean;
  oncePerTurn?: boolean;
  targetRequirement: TargetRequirement;
  effects: CardEffect[];
  description: string;
  descriptionEn?: string;
}

export interface FieldAura {
  kind:
    | 'FRIENDLY_HYDRA_TRAMPLE'
    | 'FRIENDLY_CREATURES_BUFF'
    | 'MANA_BONUS_ON_PICK'
    | 'END_OF_TURN_ARMOR'
    | 'END_OF_TURN_DAMAGE'
    | 'NIGHT_DRAIN_BONUS'
    | 'POISON_AMPLIFY'
    | 'BURN_AMPLIFY'
    | 'HEALING_BONUS';
  amount: number;
  attackBonus?: number;
  healthBonus?: number;
  targetColor?: ManaColor;
  description: string;
}

export type CoreWhiteOathKind = 'FLAG'|'SPEAR'|'JUSTICE'|'AURELIA'|'ARMY';
export type CoreWhitePactKind = "LIGHT"|"HEAL_ENEMY"|"MANA"|"BUFF_ENEMY"|"PEACEFUL_NEXT"|"PEACE_WARD"|"NO_COMBAT"|"WATCH_HIGH"|"NO_EXTRA_DRAW"|"CHURCH_OATH"|"NO_ENEMY_HERO_HP"|"VIRTUE_HEAL"|"VIRTUE_DRAW"|"VIRTUE_DAMAGE";
export interface CoreWhitePact {kind:CoreWhitePactKind;sourceId:string;cardId:string;throughTurn:number;progress:number;targetId?:string;targetIds?:string[];violatedIds?:string[];}
export interface CoreWhiteOath {kind:CoreWhiteOathKind;startedTurn:number;remaining:number;groupId?:string;lastCountedTurn?:number;}

export type CardEffect =
  | { type: 'W7_CLERIC_HEAL' }
  | { type: 'W7_PREVENT_DAMAGE'; amount: number }
  | {type:'W7_TEARS'}
  | {type:'W7_LAST_MOMENT'; heal:number}
  | {type:'W7_SECOND_DAWN'}
  | {type:'W7_DAWN_BUFF'}
  | {type:'W7_RETURN_ONCE'; maxCost:number}
  | {type:'W7_OATH'; reward:16|19}
  | {type:'WHITE_CORE_OATH'}
  | {type:'WHITE_CORE_MAX_HP';amount:number}
  | {type:'W7_SHIELD_OF_PROMISE'}
  | {type:'W7_RING';amount:number}
  | {type:'W7_SIN';amount:number;allEnemies?:boolean;attackingBonus?:boolean}
  | {type:'W7_JUDGMENT';outcome:'MAGISTRATE'|'FAITH'|'CONFESSION'|'MERCY'|'DAMAGE'|'RECKONING'|'AZRAEL'}
  | { type:'ROYAL_RAISE'; command:boolean }
  | { type: "FROST_WAVE"; action: import("./frostWave").FrostAction; mode?: import("./frostWave").FrostMode; count?: number; repeat?: boolean; damage?: number; wet?: number; discount?: boolean }
  | { type: 'PURPLE_SIDE'; action: 'FIRE_SKELETONS' | 'DARKNESS' | 'PAIN_SPELL' | 'RISK_HEALING' | 'BLOODY_GRIN' }
  | {type:'MIDAS'; action:import('./midas').MidasEffect}
  | {type:'MIDAS_CAMPAIGN';card:number;stage:'CAST'|'START'|'ACTIVATE'|'FINAL'}
  | {type:'TOFU_CAMPAIGN';row:number;stage:'CAST'|'ACTIVATE'|'START'}
  | { type: 'QUEEN_YELLOW_BLESSING' }
  | { type: 'EXCALIBUR_CHOICE' }
  | { type: 'MIDAS_REDEPLOY' | 'MIDAS_REACH_VOLLEY' | 'MIDAS_SKY_SHOTS' | 'MIDAS_VILLAGE_EXILE' | 'MIDAS_CIVILIANS' }
  | { type: 'MIDAS_TEMP_YELLOW'; amount: number }
  | { type: 'MIDAS_RAID'; turns: number; count: 'GLOBAL' | 'OWNER' }
  | { type: 'GREAT_TIME_CHAOS' }
  | { type: 'RESTORE_EXILE_TIMELINE' }
  | { type: 'WHITE_TREAT_BURN' }
  | {type:'WHITE_CORE_PACT';kind:CoreWhitePactKind}
  | {type:'WHITE_CORE_HEAL_DRAW'}
  | {type:'WHITE_CORE_ATTACK_SENTENCE'}
  | {type:'WHITE_CORE_MODE';mode:'VIRTUE'|'OFFER'}
  | {type:'WHITE_CORE_PRIVATE';mode:import('./whiteCoreChoices').WhiteCorePrivateChoice}
  | {type:'WHITE_CORE_FINAL_JUDGMENT'}
  | {type:'WHITE_CORE_RETRIBUTION';mode:'HERO_DAMAGE'|'ATTACKERS'|'AT_MOST_HIGHEST'}
  | { type: 'WHITE_CORE_SUPPORT'; mode:'MASS_HEAL'|'TEACHINGS'|'CHAPTER_HEAL'|'FIELD_HEAL'|'CATHEDRAL_SEARCH'|'PRIEST_TRIAL'|'COUNCIL' }
  | { type: 'WHITE_UPGRADE_LIGHT'; amount:number }
  | { type: 'WHITE_ALTARS' }
  | { type: 'WHITE_SLOT_ZONE'; zone:'HEAL'|'DAYLIGHT'|'BOUNDARY' }
  | { type: 'WHITE_REFLECTION' }
  | { type: 'WHITE_INFRIMARY' }
  | { type: 'WHITE_COVENANT' }
  | { type: 'WHITE_GROUND_FLIERS' }
  | { type: 'WHITE_DESTROY_SOURCE' }
  | { type: 'WHITE_RELEASE_DOME' }
  | { type: 'WHITE_AURELIA' }
  | { type: 'WHITE_BUTTERFLY_HEAL' }
  | { type: 'WHITE_BOTTOM_GENERATED'; cardId: string; count: number }
  | { type: 'WHITE_HEAL_ENEMY_HERO'; amount: number }
  | { type: 'WHITE_GRANT_KEYWORD'; keyword: Keyword }
  | { type: 'WHITE_BOTTOM_CREATURE_HEAL' }
  | { type: 'WHITE_OATH_WARD' }
  | { type: 'WHITE_RESTORE_CREATURE' }
  | { type: 'WHITE_DISCOUNT_LEGENDARIES' }
  | { type:'EDEN_COOK_FUEL' }
  | {type:'GRAY_V2';action:import('./grayV2').GrayV2Action}
  | {type:'GRAY_TIME_WAVE';action:import('./grayTimeWave').TimeAction}
  | {type:'RED_EMBER';action:import('./redEmber').EmberAction}
  | { type: 'WHITE_EDEN'; action: import('./whiteEden').EdenAction }
  | { type: 'WHITE_SEVEN_BELLS' }
  | { type: 'WHITE_COUNCIL_PULSE'; amount: number }
  | { type: 'ERESA_DAY_AURA' }
  | { type: 'LEVIATHAN_PICK_PAIR' }
  | { type: 'LEVIATHAN_TAIL' }
  | { type: 'LEVIATHAN_DANCE' }
  | { type: 'LEVIATHAN_FREEZE_SLOTS'; slots: number[] }
  | { type: 'WHITE_HEAL_FROM_DECEASED_ATK' }
  | { type: 'WHITE_DRAW_MONO'; maxCost: number }
  | { type: 'MODIFY_COLOR_MAX_MANA'; color: ManaColor; amount: number; requireFullReduction?: true; refillGain?: true }
  | { type: 'REMOVE_ENEMY_KEYWORD_THIS_TURN'; keyword: Keyword }
  | { type: 'BUFF_FRIENDLY_BLOCKERS_THIS_TURN'; health: number }
  | { type: 'BUFF_SOURCE'; attack: number; health: number }
  | { type: 'SCHEDULE_TURN_EFFECTS'; turns: number; effects: CardEffect[]; onceOn?: 'NEXT_OWNER_TURN' | 'AFTER_GLOBAL_TURNS'; repeatOnOwnerTurns?: true; replaceSameCard?: true }
  | { type: 'SCHOOL_BLADE'; mode:'WATER'|'ICE'|'DUAL' }
  | { type: 'YELLOW_REINFORCEMENT'; mode:'WAR'|'FORT' }
  | { type:'REFRESH_CHOICE'; mode: import('./refreshChoices').RefreshOutcome | 'SCOUT_RANDOM' }
  | { type:'MARK_ENEMY_DECK' }
  | { type:'BLUE_CAP'; amount:number }
  | { type:'HAUNTED_PASSAGE' }
  | { type:'SALVAGE_NOW' | 'SALVAGE_ENTER_DEEP' }
  | { type:'BATCH_SEVENTEEN';mode:import('./batchSeventeen').SeventeenMode }
  | { type: 'YELLOW_CHOICE'; mode:'TRIBUTE'|'RESERVE'|'LOCK' }
  | { type: 'WATER_RATION' | 'WATER_RATION_DRINK' | 'GRANT_PREDATOR' | 'FORCE_PREDATOR' }
  | { type: 'GREEN_V2'; mode:'BLEED_ALL'|'BLEED_TAPPED'|'REMOVE_FLYING'|'GREAT_WOLF_HUNT'|'HEDGEHOG_HAVEN'|'NATURAL_SELECTION'; enhanced?:true }
  | { type: 'BUFF_ALL_FRIENDLY_PER_SUPPLEMENTAL_COST'; units:number }
  | { type: 'SPORE_CAST'; mode:'WITHER'|'HEART'|'BLOOM'; enhanced?:true }
  | { type: 'INFECTION_EXILE' | 'OCEAN_DIVE_CHOICE' | 'SEABED_MILL' | 'RAINSTORM_TICK' }
  | { type: 'REVERSE_RAIN_TICK' }
  | { type: 'ARCANE_ARCHMAGE_TIDE' }
  | { type: 'ARCANE_SPHERE_DAMAGE' }
  | { type: 'MANA_SLINGSHOT' }
  | { type: 'STORE_BLUE_MANA' }
  | { type: 'REFRESH_BLUE_MANA'; amount: number }
  | { type: 'RANDOM_GENERATED_CARD'; cardIds: string[] }
  | { type: 'COLLAPSE_ENEMY_WET_FREEZE' }
  | { type: 'RANDOM_GRAVE_RESOURCE'; colors: ManaColor[]; amount: number }
  | { type: 'WET_OR_DAMAGE' }
  | { type: 'THORNSEED_RAIN' | 'CANOPY_THORNS' }
  | { type: 'SEASONAL_FRUIT'; stage: 1 | 2 | 3 }
  | { type: 'RANDOM_HEAL_HERO'; minimum: number; maximum: number }
  | { type: 'DRAW_ONE_PER_CARD_TYPE'; cardTypes: CardType[] }
  | { type: 'GAIN_X_GRAVE_RESOURCE'; color: ManaColor }
  | { type: 'DAMAGE'; amount: number; bonusIfTargetStatus?: { status: StatusKind; amount: number }; adjacentIfStatus?: {status: StatusKind; amount: number} }
  | { type: 'REMOVE_ENEMY_RESOURCE'; color: ManaColor; amount: number; flamePer?: number }
  | { type: 'EXILE_SELECTED_DRAW' }
  | { type: 'SEARING_CENTER_BURN' }
  | { type: 'EXILE_HASTE_FROM_GRAVEYARD'; count: number; draw: number }
  | { type: 'RANDOM_SPLIT_DAMAGE_BOTH_SIDES'; count: number }
  | { type: 'RANDOM_ENEMY_CHARACTER_DAMAGE'; count: number; amount: number }
  | { type: 'BURN_OWN_GRAVEYARD' }
  | { type: 'SCHEDULE_METEOR'; turns: number; amount: number }
  | { type: 'GBR_BLUE'; mode: import('./gbrBlue').GbrBlueMode }
  | { type: 'RANDOM_ENEMY_CREATURE_STATUS'; status: StatusKind; amount: number }
  | { type: 'GRANT_FRONT_DAMAGE_FINAL'; amount: number }
  | { type: 'HEAL_HERO'; amount: number }
  | { type: 'HEAL_HERO_PER_GRAVE_COPY'; base: number; perCopy: number }
  | { type: 'GAIN_RANDOM_SOURCE_KEYWORD'; keywords: readonly Keyword[] }
  | { type: 'SCHEDULE_BLOOD_RAIN' }
  | { type: 'EVANGELINE'; action: import('./purpleEvangeline').EvangelineEffect }
  | { type: 'GRANT_PERMANENT_BLEED_BUFF'; attack: number; health: number }
  | { type: 'HEAL_HERO_IF_TARGET_SURVIVES'; amount: number }
  | { type: 'MARK_GRAVE_RESOURCE_DENIAL' }
  | { type: 'MARK_DARK_CHAINS' }
  | { type: 'SIN_JUDGE' }
  | { type: 'SKELETON_QUEEN_CALL'; cardId: string }
  | { type: 'SHUFFLE_RANDOM_NAMED_CARDS'; nameIncludes: string; count: number }
  | { type: 'PREVENT_NEXT_HEAL'; amount: number }
  | { type: 'BUFF_CREATURES_IN_HAND'; attack: number; health?: number }
  | { type: 'DRAW_RANDOM_FIELD' }
  | { type: 'SHUFFLE_GENERATED_CARDS'; cardId: string; count: number; greenDiscount?: number }
  | { type: 'SUMMON_LION_ROSTER' }
  | { type: 'SUMMON_GREEN_STAMPEDE' }
  | { type: 'HEAL_HERO_PER_SUPPLEMENTAL_COST'; units: number }
  | { type: 'SERPENT_CONSTRICT'; amount: number }
  | { type: 'BUFF_FRIENDLY_WALL_HP'; amount: number }
  | { type: 'HEAL_ALL_FRIENDLY_CREATURES'; amount: number }
  | { type: 'ARMOR_PER_FULL_HEALTH_ALLY'; armor: number }
  | { type: 'BUFF_CENTER_HP'; normal: number; center: number }
  | { type: 'HERO_ARMOR_OR_WALL_HP'; amount: number }
  | { type: 'BUFF_WALL_FORMATION'; normal: number; adjacent: number }
  | { type: 'FORBID_COMBAT' }
  | { type: 'WEAKEN_HIGH_ATTACK_THIS_TURN'; minAttack: number }
  | { type: 'RANDOM_GROUNDED_ENEMY_DAMAGE'; amount: number }
  | { type: 'DESTROY_WALLS_AND_DAMAGE_PER_TAPPED'; damagePerTapped: number }
  | { type: 'PAY_SCRAP_FOR_ARMOR_AND_SORCERY'; cost: number; armor: number }
  | { type: 'OCTOPUS_GRAPPLE' }
  | { type: 'LOCK_CENTER_SLOTS'; upcomingTurns: number; freezeOccupants?:true }
  | { type: 'HYDRA_GRAVE_DAMAGE'; mode: 'SPLIT' | 'BOARD' | 'BLEED' }
  | { type: 'BONE_BANK' | 'SWAP_TWO_HEALTH' | 'GUARD_NEXT_SLEEP' }
  | { type: 'BATCH_NINE_HAND'; mode:'BURY_SOUL'|'BLUE_REPRICE' }
  | { type: 'FOREST_RECLAIM_BLEEDING'; count: number; damagePerStack: number }
  | { type: 'TRIGGER_OR_APPLY_BOARD_BLEEDING'; multiplier: number; count: number; damagePerStack: number }
  | { type: 'QUILL_BURST' }
  | { type: 'RANDOM_COMMON_CREATURES_TO_GRAVE'; min: number; max: number }
  | { type: 'MARK_END_TURN_DEATH' }
  | { type: 'ADD_GENERATED_CARD_TO_GRAVEYARD'; cardId: string; count: number }
  | { type: 'DAMAGE_OPPOSING_HERO'; amount: number }
  | { type: 'DRAW_HIGHEST_CREATURE_BOTH_SIDES' }
  | { type: 'FETCH_OR_GENERATE_DISCOUNTED_CREATURE'; deckCardId: string; generatedCardId: string; color: ManaColor }
  | { type: 'HEAL_TARGET'; amount: number; creatureBonus?: number; dayBonus?: number; maxHpIfFriendlyDied?: number }
  | { type: 'DRAIN_TARGET'; amount: number; onlyAt?: TimeOfDay }
  | { type: 'EXILE_BOARD_BY_COST'; maxCost: number }
  | { type: 'EXILE_NON_LEGENDARY_BOARD' }
  | { type: 'STEAL_NON_LEGENDARY_GRAVE_CARDS'; count: number }
  | { type: 'STRIP_BOARD_ARMOR' }
  | { type: 'DENY_ENEMY_DEATH_RESOURCES' }
  | { type: 'FIND_DECK_CARD'; nameIncludes?: string; cardType?: CardType; rarity?: CardRarity; maxCost?: number; chance?: number }
  | { type: 'SKELETON_ARMY_FROM_GRAVE'; cardId: string; attack: number; health: number }
  | { type: 'FILL_BOARD_FROM_GRAVE_COST'; cardId: string; count: number; attack: number; health: number }
  | { type: 'ARMOR_PER_NAMED_DEATH'; nameIncludes: string }
  | { type: 'NIGHT_SKELETON_WAVE'; cardId: string; count: number }
  | { type: 'BOARD_DAMAGE_HEAL_PER_KILLED'; amount: number; heal: number; nightHeal: number; nightDamage?: number }
  | { type: 'DESTROY_BOARD_BY_COST'; maxCost: number }
  | { type: 'ADD_HAND_CARD_IF_SOURCE'; cardId: string }
  | { type: 'RECYCLE_NAMED_BUFF'; cardId: string; attack: number; health: number }
  | { type: 'CLUMSY_DRAW' }
  | { type: 'GENERATE_RANDOM_NAMED_CARD'; nameIncludes: string; excludedCardIds?: readonly string[] }
  | { type: 'PANSA_GROVE' }
  | { type: 'BLACK_MANOR_V2'; mode: 'MANOR_CREATE_MAIDS' | 'MANOR_ORDER' | 'MANOR_PREPARE_ROYALS' | 'MANOR_PRIVATE_DINNER' | 'MANOR_CALL_DECK' | 'MANOR_CLOSE_GATES' | 'MANOR_CHEF_ORDER' | 'MANOR_CHEF_SPECIAL' | 'MANOR_EVA_DISCOUNT_1' | 'MANOR_WEDDING_PHOTO' | 'MANOR_EVEN_REMOVAL' | 'MANOR_GUEST_WAIT' | 'MANOR_NO_GUESTS' | 'MANOR_MAID_FETCH' | 'MANOR_ENTRANCE' | 'MANOR_MAID_PRIDE' | 'MANOR_BUTLER_DECK' | 'MANOR_BUTLER_ATTACK' | 'MANOR_OFFER_VAL' | 'MANOR_OFFER_EVA' | 'MANOR_CLUMSY_HAND' | 'MANOR_HEAD_MAID_MOBILIZE' | 'MANOR_HEAD_MAID_SEARCH' | 'MANOR_EVA_DISCOUNT_2' | 'MANOR_VAL_TAX_2' | 'MANOR_ARMOR_DISCOUNT_2' | 'MANOR_VAL_ARMOR' | 'MANOR_DRESS_BUFF_1' | 'MANOR_DRESS_DISCOUNT_1' | 'MANOR_EVA_DRESS' | 'MANOR_EVA_CLOTHES' | 'MANOR_VAL_DISCOUNT_1' | 'MANOR_VAL_DISCOUNT_2' | 'MANOR_EVA_TAX_1' | 'MANOR_EVA_TAX_2' | 'MANOR_EVEN_REWARD' | 'MANOR_ODD_REWARD' | 'MANOR_BLOODWING' | 'MANOR_TREASURY' | 'MANOR_INTRUDERS' | 'MANOR_MARK_THREE' | 'SPIRIT_BLIND' | 'GRAVE_DEAL' | 'GRAVE_WARD' | 'MARK_ENEMIES' | 'DAY_SELF_DAMAGE' | 'VAMPIRE_FEAST' | 'SOUL_MANA' | 'ZOMBIE_EXPERIMENT' | 'VAMPIRE_PETS' | 'END_SELF_HP' | 'HEAL_DEPARTED_ATTACK' | 'GUARD_RITUAL' | 'MAD_PATIENTS' | 'PATIENT_ROLL' | 'MADNESS_INFUSION' | 'BLOOD_ARMY' | 'RESTLESS_DEAD' | 'NECROPOLIS_BUFF' | 'NECROPOLIS_CALL' | 'FORGOTTEN_RECYCLE' | 'VAMPIRE_SEARCH' | 'CORPSE_DOLL' | 'SKELETON_SWORD' }
  | { type: 'BATCH_TWENTY_TWO'; mode: 'APE_BLOW' | 'LEECH_BREED' }
  | { type: 'ROUND_TWENTY'; mode: 'MOBILIZE' | 'DECREE' | 'ANIMAL_GRAVE' | 'THORN_WRATH' | 'BEAST_WRATH' }
  | { type: 'GRAVE_OFFERING' | 'CARRION_RAT' }
  | { type: 'BONE_DIGESTION'; cardId: string }
  | { type: 'MANOR_HOUSEKEEPER' }
  | { type: 'BOTTOM_GENERATED'; cardId: string; count: number }
  | { type: 'ARM_GRAVEYARD_FOG' }
  | { type: 'PROUD_MANOR_MAIDS'; cardId: string }
  | { type: 'RECYCLE_MANOR_MAID'; cardId: string; allowHand?: true; chance?: number; surpriseCardId?: string; surpriseCount?: number; surpriseDraw?: number }
  | { type: 'LAZY_MANOR_MAIDS'; cardId: string }
  | { type: 'WATER_SWORD_SPEED'; cardId: string; knifeCardId: string; count: number }
  | { type: 'SWORD_GRAVE_DISARM'; cardId: string; count: number }
  | { type: 'WATER_KNIFE_VOLLEY'; wet: number; count?: number; alwaysWet?: true }
  | { type: 'SUMMON_WITH_OVERFLOW_ATTACK'; cardId: string; count: number }
  | { type: 'DEBUFF_BLOCKED_ATTACKER'; attack: number }
  | { type: 'RANDOM_BLOOD_VIAL'; maxAmount: number; alwaysSelf?: true }
  | { type: 'MARK_OPPONENT_HERO'; amount:number }
  | { type: 'HEAL_COMBAT_SURVIVOR' }
  | { type: 'GREAT_BLADE_FUEL'; mode:import('./greatBlades').GreatBladeMode }
  | { type: 'UNTAP_MINION' }
  | { type: 'COUNTERSTROKE_BLOCKERS' }
  | { type: 'SCENT_COST_TO_THIRD' }
  | { type: 'BURY_HAND_CREATURE' }
  | { type: 'REDUCE_TARGET_HEALTH'; amount:number }
  | { type: 'TRIGGER_WET_FREEZE_TARGET'; requireBoth?: true }
  | { type: 'ADD_WILD_FOOD'; count: number }
  | { type: 'SHUFFLE_GREEN_GATHERING' }
  | { type: 'DISCOUNT_RANDOM_HAND_COLOR'; color:ManaColor; count:number; amount:number }
  | { type: 'RETURN_NAMED_GRAVE_TO_HAND'; cardId:string; count:number }
  | { type: 'TAX_OWN_GRAVE_CREATURES'; amount:number }
  | { type: 'UNTAP_CHOSEN_FIELD' }
  | { type: 'SHUFFLE_RANDOM_FOODS'; perGraveCardId: string }
  | { type: 'SHUFFLE_GENERATED_INTO_DECK'; cardId: string; count: number }
  | {
      type: 'REDUCE_ATTACK';
      amount: number;
      nightAmount?: number;
      duration: 'COMBAT' | 'TURN' | 'NEXT_OWNER_TURN' | 'UNTIL_CASTER_START' | 'FOUR_TURNS';
      target?: 'ALL_ENEMY_MINIONS' | 'BOTH_FLANKS' | 'TARGET_AND_ALLIED_NEIGHBORS' | 'BOTH_ROWS' | 'HIGHEST_ATTACK_ENEMIES' | 'ENEMY_CENTER_AND_FLANKS' | 'ENEMY_FLANKS' | 'BLOCKED_ENEMY_ATTACKERS' | 'BLEEDING_ENEMIES';
      replaceSameCard?: true;
      perDeclaredFriendlyAttacker?: true;
    }
  | { type: 'TIMED_KEYWORD'; keyword: Keyword; operation: 'GRANT' | 'REMOVE'; duration: 'NEXT_OWNER_TURN' | 'UNTIL_CASTER_TURN' | 'TWO_GLOBAL_TURNS' }
  | { type: 'COMBAT_ARMOR_WITH_ZERO_ATTACK'; amount: number }
  | { type: 'COMBAT_HEALTH_BUFF'; amount: number; flankHeal?: number }
  | { type: 'TIMED_CREATURE_ARMOR'; amount: number; duration: 'TURN' | 'UNTIL_CASTER_TURN'; atCasterTurnEnd?: true }
  | { type: 'ARMOR_HERO_IF_TARGET_KEYWORD'; keyword: Keyword; amount: number }
  | { type: 'BUFF_MINION'; attack: number; health: number }
  | {
      type: 'TEMP_BUFF_MINION';
      attack: number;
      health: number;
      grantKeywords?: Keyword[];
      scaleByFriendlyBoard?: true;
    }
  | {
      type: 'BUFF_ALL_FRIENDLY';
      attack: number;
      health: number;
      temporary?: boolean;
      grantKeywords?: Keyword[];
      includeEnemies?: true;
      expireGrantedHealth?: true;
    }
  | { type: 'DRAW_MATCHING_DECK'; count: number; maxCost: number; cardTypes: CardType[]; color?: ManaColor; random?: true; discount?: {color:ManaColor; amount:number} }
  | { type: 'DRAW_CARDS'; count: number; fromBottom?: true; minMaxMana?: { color: ManaColor; amount: number }; minGraveResource?: { color: ManaColor; amount: number } }
  | { type: 'DRAW_CARDS_WITH_RED_EXPIRY'; count: number; turns: number }
  | { type: 'DRAW_AND_MARK_BORROWED_EMBER'; count: number }
  | { type: 'TRAIN_MARKED_HAND_CREATURE' }
  | { type: 'DRAW_THEN_CHOOSE_HAND_CARD'; count: number; destination: DrawHandDestination; drawnOnly?:true }
  | { type: 'SCHEDULE_DRAW_CARDS'; count: number; turns: number }
  | { type: 'ADD_GENERATED_CARD_TO_HAND'; cardId: string; count?: number }
  | { type: 'COOK_RANDOM_MEAT'; rawCardId: string; excellentCardId: string }
  | { type: 'TRANSFORM_MEAT_IN_HAND'; intoCardId: string }
  | { type: 'SUMMON_TOKEN'; tokenCardId: string; count: number; scaleByFriendlyBoard?: true; ifAnyCreatureDiedThisTurn?: true; resolveEntryEffects?: true; useSummonedCardWear?: true; buffSameCardIfNoSlot?: true; plusPerOwnGraveCopy?: true }
  | { type: 'AOE_ENEMY_MINIONS'; amount: number }
  | { type: 'RANDOM_ENEMY_CREATURE_DAMAGE'; amount: number; count: number; requiredStatus?: StatusKind }
  | {
      type: 'AFFECT_FILTERED_CREATURES';
      scope: 'FRIENDLY' | 'ENEMY' | 'BOTH';
      filter: { maxAttack?: number; notLegendary?: true; maxCurrentHp?: number; minCurrentHp?: number; status?: StatusKind; minStatusStacks?: number; anyStatus?: StatusKind[]; centerOrFlank?: true; flank?: true; center?: true; keyword?: Keyword };
      action: { kind: 'DAMAGE'; amount: number; flamePerKilled?: number } | { kind: 'STATUS'; status: StatusKind; amount: number } | { kind: 'DESTROY'; resolveTogether?: true } | { kind: 'BOUNCE' };
    }
  | { type: 'AOE_ALL_ENEMIES'; amount: number }
  | { type: 'GAIN_TEMP_MANA'; amount: number }
  | { type: 'GAIN_MAX_MANA'; amount: number }
  | { type: 'TAP_MINION' }
  | { type: 'HOLD_CREATURE_TIME' }
  | { type: 'GRANT_POISON' }
  | { type: 'RALLY_ALLIES'; health: number }
  | { type: 'SHUFFLE_CREATURE_ECHOES'; count: number }
  | { type: 'TAKE_NAMED_CARDS'; cardId: string; count: number; fromDeck?: true; fallbackDrawCount?: number }
  | { type: 'FLANKS_STRIKE_ADJACENT' }
  | { type: 'SCHEDULE_ECHO_CREATURE' }
  | { type: 'MARK_ALLY_DEATH_SUMMON'; tokenCardId: string; limit: number }
  | { type: 'TAP_ALL_ENEMIES' }
  | { type: 'BOUNCE_MINION'; ownerDraws?: number; permanentColoredDiscount?: number }
  | { type: 'PUT_CREATURE_UNDER_DECK' }
  | { type: 'BOTH_CHOOSE_SURVIVORS'; limit: number; outcome: 'DESTROY' | 'BOUNCE' | 'PHASE' | 'BOUNCE_HIGHEST' | 'BOUNCE_NONLEGENDARY' | 'DAMAGE_UNSELECTED' | 'WHITE_REDUCE_UNSELECTED' | 'BOTTOM_SELECTED' | 'BOTTOM_ORDER'; opponentMustMaximize?: true; casterMustMaximize?: true; damage?: number }
  | { type: 'MOVE_CREATURE_ADJACENT'; armor: number; edgeOnly?: true; anyEmptySlot?: true; frostSwap?: true }
  | { type: 'DESTROY_MINION'; maxRarity?: CardRarity; maxCost?: number }
  | { type: 'GAIN_ARMOR'; target: 'SELF_HERO' | 'OPPONENT_HERO' | 'TARGET' | 'BOTH_HEROES'; amount: number; ifTargetKeyword?: Keyword; bonusIfFriendlyDeath?: number; onlyWithEmptyFriendlyBoard?: true; bonusPerDeclaredFriendlyBlocker?: number }
  | { type: 'REMOVE_CREATURE_ARMOR'; amount: number }
  | { type: 'GAIN_GRAVEYARD_RESOURCE'; color: ManaColor; amount: number }
  | { type:'MILLION_YEAR_AMBER_CONSUME'; count:number }
  | { type:'MILLION_YEAR_TARGET_DAMAGE'; amount:number; turns?:number; targetId?:string }
  | { type:'MYR';num:number;mode:string }
  | { type: 'MILLION_YEAR'; mode:'SAICHANIA_DEATH'|'DRAW_EXILE'|'DRAW_BOTTOM'|'ANKYLOSAURUS_ETB'|'ANKYLOSAURUS_DEATH'|'THERIZINOSAURUS_ETB'|'ARGENTINOSAURUS_ETB'|'PACHYCEPHALOSAURUS_ETB'|'ALLOSAURUS_CLASH'|'DEVOUR_MARK' }
  | { type: 'UPGRADE_FLAME_FOR_MATCH' }
  | { type: 'UPGRADE_FERTILIZER_FOR_MATCH' }
  | { type: 'HYDRA_QUEEN_SACRIFICE' }
  | { type: 'APPLY_STATUS'; status: StatusKind; amount: number; onlyAt?: TimeOfDay; survivingTargetOnly?: true; onBlockedAttacker?: true; applyToSource?: true }
  | { type: 'APPLY_STATUS_BY_TARGET_STATE'; ifStatus: StatusKind; present: StatusKind; absent: StatusKind; amount: number }
  | { type: 'REMOVE_CREATURE_STATUS'; status: StatusKind; amount: number | 'ALL'; healIfRemoved?: number; allowHero?: true }
  | { type: 'GAIN_COLOR_MANA'; color: ManaColor | 'PRIMARY'; amount: number; permanent?: boolean; refreshUntilTurnEnd?: true; temporaryUntilTurnEnd?: true }
  | { type: 'X_BUFF_SELF'; attackPerX: number; healthPerX: number; temporary?: boolean }
  | { type: 'X_DAMAGE'; multiplier: number }
  | { type: 'X_GAIN_ARMOR'; multiplier: number }
  | { type: 'X_DRAW'; divisor?: number }
  | { type: 'SACRIFICE_FRIENDLY_FOR'; bonusEffects: CardEffect[] }
  | { type: 'SET_TIME_OF_DAY'; timeOfDay: TimeOfDay; force?: true; resetCycle?: true }
  | { type: 'INCREASE_MAX_HP'; amount: number }
  | { type: 'EVOLVE_CREATURE'; intoCardId: string; recipient?: 'TARGET' | 'SELF' }
  | { type: 'SWAP_ATK_HP' }
  | {
      type: 'MANA_CONVERSION';
      color: ManaColor | 'ANY' | 'PRIMARY';
      maxSacrifice: number;
      damagePerMana: number;
    }
  | { type: 'PAY_HP'; amount: number; strictCost?: true }
  | { type: 'SELF_DAMAGE'; amount: number; piercing?: true }
  | { type:'GRAY_MODE_CHOICE' }
  | ({ type:'GRAY_CORE' } & GrayCoreRule)
  | {type:'GRAY_TRAIN_SUMMON'}
  | {type:'GRAY_DRAGON_CLAW'|'GRAY_DRAGON_BREATH'}
  | {type:'GRAY_TEMPO';action:GrayTempoRule}
  | {type:'GRAY_DRAGON_EYES'}
  | {type:'GRAY_CLOCK_CONTROL';action:'ADVANCE_DELAYED'|'AFK'}
  | { type: 'SPEND_CLOCK_BUFF'; seconds: number; attack: number; health: number }
  | { type: 'PHASE_TARGET_UNTIL_OWNER_TURN'; returnAt?: 'END' }
  | { type: 'PHASE_OUT_RETURN'; turns: number; bonusAttack: number; bonusHealth: number }
  | { type: 'GAIN_CLOCK_TIME'; seconds: number }
  | { type: 'GAIN_CLOCK_IF_BEHIND_ONCE'; seconds: number }
  | { type: 'CAP_COMBAT_ATTACK_UNTIL_CASTER_START'; attackCap: number }
  | { type: 'TIME_FOR_MANA'; seconds: number; manaAmount: number; color?: ManaColor | 'PRIMARY' };

export type ArtTheme =
  | 'fire'
  | 'frost'
  | 'arcane'
  | 'nature'
  | 'iron'
  | 'holy'
  | 'shadow'
  | 'gold'
  | 'divine'
  | 'temporal';

export interface ArtMeta {
  theme: ArtTheme;
  emblem: string;
  accentColor: string;
  bgGradient: string;
}

export interface ColorIdentityDefinition {
  id: ManaColor;
  name: string;
  nameEn: string;
  aiTitle: string;
  subtitle: string;
  themeColor: string;
  frameGradient: string;
  accentColor: string;
  starterDeckId: string;
  emblem: string;
}

export interface DayBonus {
  attackBonus?: number;
  healthBonus?: number;
  grantKeywords?: Keyword[];
  armorOnEnter?: number;
  description: string;
}

export interface NightBonus {
  attackBonus?: number;
  healthBonus?: number;
  grantKeywords?: Keyword[];
  drainBonus?: number;
  xDiscount?: number;
  description: string;
}

export interface LowHpBonus {
  threshold: number;
  attackBonus?: number;
  healthBonus?: number;
  grantKeywords?: Keyword[];
  description: string;
}

export interface ResourceUpgrade {
  color: ManaColor;
  bonusAmount?: number;
  costDiscount?: number;
  maxUsesBonus?: number;
  description: string;
}

export interface CreatureDeathReaction {
  trigger: 'FRIENDLY_DEATH' | 'ENEMY_COMBAT_DEATH' | 'ANY_DEATH';
  requiredManaColor?: ManaColor;
  usesPerInstance?: number;
  usesPerTurn: number;
  action:
    | { type: 'PERMANENT_SELF_BUFF'; attack: number; health: number }
    | { type: 'SUMMON_TOKEN'; tokenCardId: string };
}

export type SelectedCreatureRef = Extract<TargetRef, { kind: 'MINION' }>;
export type PerCreatureEffect =
  | Extract<CardEffect, { type: 'DAMAGE' | 'HEAL_TARGET' | 'APPLY_STATUS' |
        'REMOVE_CREATURE_STATUS' | 'HEAL_HERO_IF_TARGET_SURVIVES' | 'BUFF_MINION' | 'TEMP_BUFF_MINION' | 'COMBAT_HEALTH_BUFF' | 'UNTAP_MINION' | 'BOUNCE_MINION' | 'DESTROY_MINION' | 'EDEN_COOK_FUEL' | 'PHASE_TARGET_UNTIL_OWNER_TURN' | 'W7_OATH' | 'W7_JUDGMENT' | 'WHITE_CORE_OATH' }>
  | (Extract<CardEffect, { type: 'REDUCE_ATTACK' }> & { target?: never })
  | (Extract<CardEffect, { type: 'GAIN_ARMOR' }> & { target: 'TARGET' });

export interface OpposingCreaturePair {
  friendlyFilter?: CreatureTargetFilter;
  enemyFilter?: CreatureTargetFilter;
  sacrificeFriendly?: true;
  duel?: true;
  friendlyEffects?: PerCreatureEffect[];
  enemyEffects?: PerCreatureEffect[];
}

export interface CreatureSelectionRole {
  side: 'FRIENDLY' | 'ENEMY';
  filter?: CreatureTargetFilter;
  effects: PerCreatureEffect[];
}

export type OrderedCreatureSelection = [primary: SelectedCreatureRef, optional?: SelectedCreatureRef];

export interface MultiCreatureTargets {
  damageEnemyFromHalfFriendlyHp?: true;
  min: number;
  max: number;
  adjacent?: true;
  sameRow?: true;
  maxFriendlyBoardSize?: number;
  minEnemyBoardLead?: number;
  minEnemyAttackersForSelection?: number;
  maxPerSide?: number;
  afterResolution?:
    | { type:'OWNER_DRAWS_IF_RETURNED'; minReturned:number; count:number }
    | { type:'GAIN_ARMOR_PER_RETURNED'; amount:number }
    | { type:'DISCOUNT_EXISTING_HAND_PER_RETURNED'; amount:number; color: ManaColor }
    | { type:'GAIN_SCRAP_PER_DESTROYED'; amount:number }
    | { type:'SELF_DAMAGE_PER_DESTROYED'; amount:number };

  afterEffects?: CardEffect[];
  /** Exactly one creature controlled by the caster and one by the opponent. */
  opposingPair?: OpposingCreaturePair;
  /** For ordered choices wire targets are [required primary, optional secondary], with no holes. */
  sacrificeFirstForHalfBaseStats?: true;
  sacrificeAllSelected?: true;
  adjacentBonusArmor?: number;
  coordinatedClash?: true;
  orderedRoles?: { primary: CreatureSelectionRole; optional: CreatureSelectionRole };
  /** Ordinary card.effects are executed once; only effects here repeat for each chosen creature. */
  effects: PerCreatureEffect[];
  /** Replaces effects when exactly one creature was chosen. */
  singleEffects?: PerCreatureEffect[];
}

export type BoardSlotPair = { side: PlayerId | 'BOTH'; startIndex: number; mode?: 'DECK_COST' };

export interface BoardSlotPairRule {
  scope: 'DECK_COST_LABEL' | 'TAPPED_FIELD' | 'EITHER_ROW' | 'ENEMY_ROW' | 'BOTH_OUTSIDE' | 'ENEMY_CENTER_OR_FLANK' | 'FRIENDLY_SINGLE' | 'ANY_SINGLE';
  effects: PerCreatureEffect[];
  ownerOrdersBelowDeckMinAttack?: number;
}

export interface CardDefinition {
  grayV2AfkReward?:import('./grayV2').GrayAfkReward;
  whiteCoreOath?:CoreWhiteOathKind;
  w7OathCast?: {kind:import('./w7Mechanics').W7OathKind;reward:11|12|15|20};
  w7CastModes?: {id:string;labelTh:string;labelEn:string;effects:CardEffect[];minSinBefore:number}[];
  w7MiracleCost?: number;
  w7MiracleEffects?: CardEffect[];
  /** Number of subsequent friendly graveyard deaths required for Soul Harvest. */
  soulHarvestThreshold?: number;
  corpsecraftRecast?:number;
  salvageSpell?:true;
  diveOptions?:import('./salvage').DiveLevel[];
  /** Optional substitute for the card effects when cast with Soul Harvest. */
  soulHarvestEffects?: CardEffect[];
  soulHarvestEffectOnly?: true;
  infectionThreshold?: number;
  predator?: {limit:number;mode:'DINOSAUR'|'BEAR'|'WOLF'|'WASP'|'CROCODILE'|'TIGER'|'CAVE_BEAR'|'VULTURE'|'SPIDER'|'STEGOSAURUS'|'CARNOTAURUS'};
  /** Food is a subtype, not a spell timing/type. */
  food?: true;
  foodRandomExcluded?:true;
  tribe?: 'ANIMAL' | 'DINOSAUR';
  infectionEffects?: CardEffect[];
  emberOverheat?:number;
  emberMoltenArmor?:number;
  emberDesperation?:number;
  edenTofuScaling?: number;
  tofuCampaignRow?:number;
  tofuScaling?:{interval:number;multiplier:number};
  edenNightSleep?: true;
  onlyPlayableAt?: TimeOfDay;
  graveyardOnly?: true;
  whiteHeroHpBelow?: number;
  whiteLightAdjacentAtNight?: true;
  whiteCannotGainAttack?: true;
  whiteFlyIfAllyInjured?: true;
  whiteRemiel?: true;
  whiteGlassDome?: true;
  whiteAurelia?: true;
  whiteGroundedAtNight?: true;
  whiteGuardianAura?: 'LEFT' | 'RIGHT' | 'CENTER';
  midasSupplementalXMax?:number;
  midasRequirement?:string;
  midasWallReachCombatBonus?: true;
  midasHalfFlyingDamage?: true;
  noDefaultTokenCombatWear?: true;
  whiteDamageCrest?: 'FLYING' | 'WALL' | 'REACH_TO_FLYING' | 'NIGHT_FLYING';
  whiteGraveSelfBuffCap?: number;
  historyExileDiscount?: true;
  historyBlueDiscount?: 'OWN_BLUE_SPENT' | 'CREATURE_FREEZE_APPLICATIONS';
  maxManaX?: { color: ManaColor; cap: number };
  graveyardCardX?: string;
  storeBlueManaOnFirstCast?: true;
  waterDropWetField?: true;
  requiresAvailableMana?: { color: ManaColor; amount: number };
  xMustUseAllOf?: ManaColor;
  onEffectBounceSummonTokenId?: string;
  id: string;
  name: string;
  nameEn: string;
  cost: number;
  manaCost: ManaCost;
  color: CardColor;
  colors: ManaColor[];
  type: CardType;
  rarity?: CardRarity;
  cardSet?: CardSet;
  creatureTargetFilter?: CreatureTargetFilter;
  castWindow?: 'COMBAT_TRICKS';
  opponentTurnOnly?:true;
  alsoCombatTricks?: true;
  minEnemyAttackers?: number;
  minEnemyBoardLead?: number;
  cleanseModes?: readonly { status: StatusKind; amount: number | 'ALL' }[];
  multiCreatureTargets?: MultiCreatureTargets;
  boardSlotPair?: BoardSlotPairRule;
  requiresDayWithBoardAttack?: number;
  attack?: number;
  health?: number;
  baseArmor?: number;
  keywords: Keyword[];
  targetRequirement: TargetRequirement;
  effects: CardEffect[];
  description: string;
  descriptionEn?: string;
  collectible: boolean;
  retired?: true;
  art: ArtMeta;
  combatWear?: CombatWear;
  onDamageStatuses?: Partial<Record<StatusKind, number>>;
  positionRule?: PositionRule;
  grantFlankVeteran?: true;
  coBlockHealth?: number;
  sleepsDuringDay?: true;
  bloodDrainAtNight?: true;
  bloodDrain?: true;
  nightBlackDiscount?: number;
  selfTargetWhenNoFriendly?: true;
  endTurnBloodMark?: true;
  harvestGreenDeaths?: true;
  dayBonus?: DayBonus;
  nightBonus?: NightBonus;
  activatedAbility?: ActivatedAbility;
  secondaryActivatedAbility?: ActivatedAbility;
  fieldBiome?: FieldBiome;
  fieldAura?: FieldAura;
  finalTrigger?: CardEffect[];
  /** On death, replace this creature in its slot without moving it to the graveyard. */
  deathTransformCardId?: string;
  resourceOnTokenDeath?: true;
  diesInDaylight?: true;
  /** Exile instead of entering a graveyard when the creature’s Final Trigger is not suppressed. */
  finalTriggerExilesSelf?: true;
  summonsOnAnyCreatureDeath?: string;
  selfBurnOnEnter?: { stacks: number; permanent?: true };
  cannotBlock?: true;
  startsWithInnateFreeze?: true;
  startsWithInnateVulnerable?: true;
  namedCreatureManaDiscount?: { nameIncludes: string; color: ManaColor };
  burnImmune?: true;
  poisonImmune?: true;
  /** Rejects effects that would increase this creature's ATK or maximum HP. */
  cannotGainStats?: true;
  cannotGainAttack?: true;
  replacesFlameDamageWithBurn?: true;
  damagedAttackBonus?: number;
  creatureDeathReaction?: CreatureDeathReaction;
  ownerTurnStartEffects?: CardEffect[];
  ownerTurnEndEffects?: CardEffect[];
  onAttackSummonTokenCardId?: string;
  etbCenterOnly?: true;
  adjacentBlockBuff?: { attack: number; health: number };
  groupAttackBuff?: { minimum: number; attack: number; health: number };
  interceptHeroAttack?: number;
  attackBuffAgainstTapped?: number;
  attackBuffIfEnemyTapped?: { attack: number; health: number };
  globalFriendlyAura?: { attack: number; health: number };
  directionalFriendlyAura?: { left: { attack: number; health: number }; right: { attack: number; health: number } };
  poisonOnFlyingDamage?: number;
  autoCastOnDraw?: true;
  startOfGameContract?:true;
  namedFriendlyAura?: ({ cardId: string } | { nameIncludes: string }) & { attack: number; health: number; tribe?: 'ANIMAL' | 'DINOSAUR' };
  selfClockCostMs?: number;
  graveResourceCost?: {color: ManaColor; amount: number; spendUpTo?: number; spendMultipleOf?: number};
  lowHpBonus?: LowHpBonus;
  resourceUpgrade?: ResourceUpgrade;
}

export interface DeckPreset {
  id: string;
  name: string;
  nameEn: string;
  color: CardColor;
  colors: ManaColor[];
  isCustom?: boolean;
  description: string;
  descriptionEn?: string;
  accentColor: string;
  cardIds: string[];
}

export interface CardInstance {

  myrEgg?:import('./millionYearEggRules').DinosaurEgg;myrHatch?:string;
  gbrRedExpiryTurn?:number; gbrRedExpiryDamage?:number; gbrRedCommandMark?:boolean; gbrRedExpiryExile?:boolean;
  pansaGrowth?: number;
  monumentYellowDiscount?: number;
  fruitTurnsInStage?: number;
  diveBonusUsed?:true;
  hiddenDeckBloodMarks?: number;
  infection?: number;
  reservedWaterHeal?: number;
  soulHarvestSouls?: number;
  soulHarvestRecasts?: number;
  potBuriedWithoutCast?: boolean;
  /** Soul Harvest has already used the final life of this physical card. */
  soulHarvestSpent?: true;
  timeFlower?:{color:ManaColor;amount:number};
  timeReturnX?:number;
  createdToken?:true;
  edenDoubleThroughTurn?: number;
  frostFreeCastTurn?: number;
  midasGauntletBonus?: number;
  midasStatueCost?:number;
  midasCoatingCost?:number;
  midasTradeChance?: number;
  /** Original owner when Fog redirected this publicly known card to another graveyard. */
  graveyardOriginalOwnerId?: PlayerId;
  coreWhiteGenericCost?:number;
  fixedManaPip?: ManaColor | 'GENERIC';
  storedBlueMana?: true;
  gbrXinglingMask?:number;
  gbrXinglingUsedTurn?:number;
  temporaryBlueManaDiscount?: number;
  activatedUseCount?: number;
  grayV2CostShift?:number;
  grayV2LuckWins?:number;
  grayV2LuckFailures?:number;
  grayV2CatScent?:true;
  grayV2AfkUses?:number;
  grayV2BrideMask?:number;
  instanceId: string;
  cardId: string;
  /** Owner-only hand metadata; global turn number includes both players. */
  expiresAtTurn?: number;
  handAttackBonus?: number;
  handHealthBonus?: number;
  handHealthPenalty?: number;
  /** Owner-only mark deadlines on the actual-turn clock. */
  borrowedEmberExpiresAtMs?: number;
  forgeDrillExpiresAtMs?: number;
  coloredManaDiscount?: Readonly<Partial<Record<ManaColor | 'GENERIC', number>>>;
}

export type DrawHandDestination = 'DISCARD' | 'BOTTOM' | 'BURY_CREATURE';

export interface PendingBoardKeepChoice {
  myr?:import('./millionYearCampaign').Prompt;
  grayV2ContractSnapshot?: import('./grayV2Contracts').GrayV2ContractSnapshot;
  grayV2GachaPaid?:number;
  grayV2WheelTarget?:string;
  gbrRedTargetId?:string;
  pansaMask?: number;
  apeTargetId?: string;
  blackV2TargetId?: string;
  blackV2AttackerIds?: readonly string[];
  casterId: PlayerId;
  playerId: PlayerId;
  sourceInstanceId: string;
  limit: number;
  outcome: 'GRAY_V2_TIMELINE_SETUP'|'GRAY_V2_SLOT'|'GRAY_V2_GRAVE'|'GRAY_V2_OWL'|'GRAY_V2_PICK'|'GRAY_V2_ORDER'|'GRAY_V2_TARGET'|'W7_BUFF' | 'W7_RETURN' | 'DESTROY' | 'BOUNCE' | 'PHASE' | 'BOUNCE_HIGHEST' | 'BOUNCE_NONLEGENDARY' | 'DAMAGE_UNSELECTED' | 'WHITE_REDUCE_UNSELECTED' | 'WHITE_BOUNDARY_SLOT' | 'BOTTOM_SELECTED' | 'BOTTOM_ORDER' | 'EXILE_SELECTED_DRAW' | 'ERESA_HP_BUFF' | 'GRAY_PHASE_SLOT' | 'GRAY_MODE_CHOICE' | 'MIDAS_REDEPLOY_PAIR' | 'MIDAS_REDEPLOY_SLOT' | 'MIDAS_VILLAGE_EXILE' | 'EXCALIBUR_CHOICE' | 'MIDAS_COMMAND' | 'HYDRA_GRAVE' | 'CORPSECRAFT' | 'BONE_BANK' | 'INFECTION_GRAVE' | 'CITADEL_TRIBUTE' | 'CITADEL_FORT' | 'CITADEL_RESERVE' | 'CITADEL_LOCK' | 'SWAP_TWO_HEALTH' | 'GBR_RED_HAND_EXILE'|'GBR_RED_DISCARD_BUFF'|'GBR_RED_VALKARIAN_HAND'| import('./refreshChoices').RefreshOutcome | import('./whiteCoreChoices').WhiteCorePrivateChoice | import('./whiteCoreChoices').WhiteCoreModeChoice;
  whiteOffer?:{kind:number;firstAccept?:boolean;secondAccept?:boolean;stage?:number};
  w7Untap?: true;
  graveCost?: number;
  corpsecraftAbilityId?: string;
  privateCards?: CardInstance[];
  tofuPick?:import('./tofuCampaign').TofuPick;
  midasPick?:import('./midasCampaign').MidasPick;
  midasPaidCost?:number;
  midasStep?:number;
  midasTargetId?:string;
  midasMoveIds?: [string, string];
  midasSecondMove?: true;
  opponentMustMaximize?: true;
  casterMustMaximize?: true;
  damage?: number;
  eligibleInstanceIds?: string[];
  casterCardId?: string;
  midasPaidCard?: CardInstance;
  midasSpentMana?: Partial<ManaPool>;
  midasCrownPaid?: readonly MidasCrownGrant[];
  /** Server-only until both decisions resolve. Empty array also marks a submitted choice. */
  casterKept?: string[];
}

export interface PendingDrawHandChoice {
  playerId: PlayerId;
  destination: DrawHandDestination | 'FORGE_DRILL' | 'HOUSEKEEPER_BOTTOM' | 'GRAY_DRAGON_EYES' | 'END_TURN_DISCARD' | 'MIDAS_APPLICATION' | 'MIDAS_CASTLE' | 'BURY_SOUL' | 'BLUE_REPRICE' | import('./whiteEden').EdenHandChoice;
  /** Restricted to drawn cards; authoritative, removed for opposing seats. */
  eligibleInstanceIds?: readonly string[];
  /** Identifies the cast or ending turn, not any private hand cards. */
  sourceInstanceId: string;
}

export interface ScheduledDraw {
  /** Global turn number on which the delayed draw resolves. */
  dueTurn: number;
  count: number;
}

export interface MinionInstance {
  tofuThresholdAwarded?:true;
  /** Permanent instance-only Yellow cost increase from gold coating. */
  midasCoatingCost?:number;
  myrRevivalHp?:true;
  myrSeal?:{hp:number;attempts:number};myrRest?:boolean;myrStrike?:boolean;myrEndureUses?:number;
  myrHurt?:Partial<Record<PlayerId,number>>;myrChase?:{turn:number;count:number};myrReturnTraits?:Keyword[];myrEraBuff?:{throughTurn:number;attack:number;health:number};

  myrEgg?:import('./millionYearEggRules').DinosaurEgg;myrHatch?:string;
  gbrRedWillBreakTurn?:number; gbrRedWillBreakAmount?:number;
  gbrRedValkarianDiscarded?:number; gbrRedThresholdBuff?:boolean; gbrRedPositionBuff?:boolean; gbrRedNoFieldTurns?:number; gbrRedAfterburnDone?:boolean; gbrRedInfernoDone?:boolean;
  w7ChimePermanent3?: boolean;
  w7ChimePermanent7?: boolean;
  w7LastChime3Cycle?: number;
  w7Sin?: number;
  w7ConfessorTurn?: number;
  w7AngelDeathTurn?: number;
  w7AngelJudgmentTurn?: number;
  w7Oath?: import('./w7Mechanics').W7Oath;
  coreWhiteOath?: CoreWhiteOath;
  coreWhiteZeroThroughTurn?:number;
  coreWhitePriestDueTurn?:number;
  coreWhiteSpiritOriginalId?:string;
  coreWhiteNoAttackThroughTurn?:number;
  coreWhiteJudgmentAttackTurn?:number;
  coreWhiteOathHealing?:number;
  coreWhiteCommanderTurn?:number;
  coreWhiteCommanderUsed?:number;
  w7DamageWard?: number;
  w7Burden?: {protectorId:string;remaining:number};
  w7OathReactionTurn?: number;
  w7PreventDamage?: number;
  w7LastMomentHeal?: number;
  w7BlessingTurn?: number;
  w7SeraphFaithTurn?: number;
  w7SeraphSpendTurn?: number;
  graveClaimedBy?: PlayerId;
  natureFinalLife?: true;
  diveState?:import('./salvage').DiveState;
  diveFrostShot?:true;
  diveBonusUsed?:true;
  lastDiveChoiceTurn?:number;
  leviathanDiveUsed?:true;
  schoolBladeWater?: true;
  schoolBladeIce?: true;
  greenFlyingRemoved?: true;
  millionYearDevourMarks?: readonly {casterId:PlayerId;sourceId:string}[];
  millionYearRaptorSeed?: number;
  millionYearRaptorEggTurns?: number;
  millionYearAnkylosaurus?: 'WALL'|'BLEED';
  predatorUses?: number;
  predatorFrenzy?: 'READY'|'SPENT';
  sporeHeartOwners?: PlayerId[];
  sporeBloomOwners?: PlayerId[];
  guardNextCycleSleep?: true;
  soulHarvestSpent?: true;
  /** An additional slot that this Titan reserves while on the board. */
  titanLockedSlot?: number;
  souls?:number;
  royalExile?:boolean;
  royalReturns?:number;
  timePhase?:import('./grayTimeWave').TimePhase;
  timePhaseWait?:number;
  timeDragonAwake?:boolean;
  timeDragonAttemptTurn?:number;
  timeDragonAttemptCount?:number;
  timeDragonFailedAttempts?:number;
  timeHeirAt?:number;
  timeHeirArmed?:boolean;
  timeHeirAttemptTurn?:number;
  timeHideReturns?:number;
  timeFrogDone?:boolean;
  timeSleeper?:boolean;
  timeSleeperBuffs?:number;
  timeGateCatDone?:boolean;
  createdToken?:true;
  emberOverheatBurnTurn?:number;
  emberMoltenTurn?:number;
  emberWolfTurn?:number;
  emberWolfAttack?:boolean;
  emberAfterburnAt?:number;
  emberHarvest?:{turn:number;count:number};
  emberLastBreath?:boolean;
  emberLastBreathAttack?:number;
  emberPactThroughTurn?:number;
  edenAureliaSurrenderTurn?: number;
  edenAttackLoweredFrom?: number;
  edenStatsLocked?: true;
  purplePainBuffs?: number;
  purpleGrinDeathTurn?: number;
  purpleGrinBuffTurn?: number;
  flankVeteranGranted?: true;
  midasRaidKillSource?: string;
  /** Number of this creature owner’s untap steps to skip. */
  skipUntapOwnerTurns?: number;
  enteredBoardAtTurn?:number;
  grayV2AfkUses?:number;
  grayV2BrideMask?:number;
  grayV2LuckWins?:number;
  grayV2LuckFailures?:number;
  grayV2CatScent?:true;
  grayV2CommandTurn?:number;
  grayV2PhaseStartedTurn?:number;
  grayV2PhaseActual?:number;
  grayV2SevenReset?:true;
  grayV2Alarm?:{turns:number;castTurn:number};
  grayV2ReturnReward?:'MONKEY'|'INSPECTOR';
  grayV2BlanketLayers?:number[];
  /** Global turn at which this surviving train part matures. */
  grayTrainDueTurn?:number;
  grayTempoExpiresAtTurn?:number;
  grayPermanentGrounded?:true;
  coreWhiteGenericCost?:number;
  fixedManaPip?:CardInstance['fixedManaPip'];
  grayClockReactions?:number;
  grayKeywordRemoval?:readonly {throughTurn:number;keyword:Keyword}[];
  grayHealthLayers?:readonly {throughTurn:number;amount:number}[];
  grantedFrontDamageFinal?: number;
  instanceId: string;
  cardId: string;
  coloredManaDiscount?: CardInstance['coloredManaDiscount'];
  ownerId: PlayerId;
  slotIndex: number;
  attack: number;
  health: number;
  maxHealth: number;
  baseAttack: number;
  baseHealth: number;
  armor: number;
  keywords: Keyword[];
  combatHealthBonus?: number;
  counterstrokeAttack?: number;
  survivedCombatHpDamage?: true;
  cannotFightThroughTurn?: number;
  weakenedThisTurn?: number;
  heldTime?: {timeOfDay:TimeOfDay; throughTurn:number};
  allyDeathSummons?: {sourceId:string;cardId:string;limit:number;sourceCardId?:string}[];
  denyGraveResourceThroughTurn?: number;
  denyDeathResources?: true;
  proudMaidCasts?: number;
  expireGrantedHealth?: number;
  darkChainsCasters?: readonly PlayerId[];
  nextHealPrevention?: { amount: number; throughTurn: number };
  pendingEndTurnArmor?: readonly { atTurn: number; ownerId: PlayerId; amount: number }[];
  timedArmor?: readonly { throughTurn: number; amount: number; expiresAfterCombat?: true }[];
  poisonGrantOwnerTurns?: number;
  timedKeywords?: readonly { throughTurn: number; keyword: Keyword; operation: 'GRANT' | 'REMOVE' }[];
  tempAttackBonus: number;
  turnAttackReduction?: { turnNumber: number; amount: number };
  whiteDomeCharges?: number;
  whiteAureliaMask?: number;
  whiteGroundedThroughTurn?: number;
  whiteGroundedBuffThroughTurn?: number;
  whiteWard?: { throughTurn: number };
  whiteDamageCrestActivated?: true;
  timedAttackReductions?: readonly { throughTurn: number; amount: number; replacementKey?: string }[];
  tempHealthBonus: number;
  tempKeywords: Keyword[];
  statuses: StatusEffects;
  tapped: boolean;
  summoningSickness: boolean;
  activatedUsedThisTurn: boolean;
  gbrBlueBank?: number;
  gbrXinglingMask?: number;
  gbrXinglingUsedTurn?: number;
  frostAbilityTurn?: number;
  frostAbilityUses?: number;
  frostDualEdgeTurn?: number;
  frostDualEdgeStacks?: number;
  activatedUseCount?: number;
  manorGuestWaitUntil?:{owner:PlayerId;afterTurn:number};
  manorDayCraftTurn?:number;
  manorDayCraftCount?:number;
  /** Replaced, never mutated, when the creature reacts during a global turn. */
  totalDeathReactions?: number;
  lastDeathReaction?: Readonly<{ turnNumber: number; count: number }>;
  combatWear?: CombatWear;
  midasBonusRefund?: number;
  midasStrikeSources?: string[];
  midasStatueCost?:number;
  midasWeakenedPermanent?:true;
  midasSuppressStatueReward?:true;
}

export interface FieldInstance {
  grayV2OutsideSource?:string;
  forgottenDeaths?: number;
  grayV2RestAfks?:number;
  grayV2MallPoints?:number;
  grayV2BankSeconds?:number;
  gbrBlueReserve?:number;
  gbrRedPatternTurn?:number; gbrRedPatternMask?:number; gbrRedStoredBurn?:number;
  heroicPoints?: number;
  canopyInfection?: number;
  necropolisDeaths?:number;
  harvestGreenDeathRemainder?: number;
  timeBankSeconds?:number;
  edenGardenStoredHealing?: number;
  frostMaxManaBonus?: number;
  ownerTurnAbilityCooldown?: number;
  instanceId: string;
  cardId: string;
  ownerId: PlayerId;
  biome: FieldBiome;
  tapped: boolean;
  activatedUsedThisTurn: boolean;
  activatedUseCount?: number;
}

export interface PhasedOutMinion {
  tofuReturnTurn?:number;
  grayV2Outside?:true;
  grayV2OutsideSource?:string;
  grayDragonReturnTurn?:number;
  grayPugAway?: true;
  grayTempoDueTurn?:number;
  grayTempoSecret?:boolean;
  chooseGraySlot?:true;
  grantOnReturn?:Keyword;
  retryIfBoardFull?: true;
  exileIfBoardFull?: true;
  returnAt?: 'END';
  minion: MinionInstance;
  turnsRemaining: number;
  bonusAttack: number;
  bonusHealth: number;
}

export interface HeroState {
  /** Public starting contract indicator. */
  manorBloodContract?: true;
  playerId: PlayerId;
  color: ManaColor;
  colors: ManaColor[];
  hp: number;
  maxHp: number;
  armor: number;
  statuses: StatusEffects;
}

export interface MidasCrownGrant {
  readonly id:string;
  readonly remaining:number;
  readonly eligibleIds:readonly string[];
}

export interface PlayerState {
  altars?: (AltarInstance | null)[];
  myrDiscount?:true;myrAmber?:{last:number;green:number;time:number;level:number;started:boolean};
  myrJobs?:import('./millionYearCampaign').Job[];
  coreWhitePacts?:CoreWhitePact[];
  coreWhiteLastHeroDamage?:{turn:number;ids:string[]};
  coreWhiteLastAttackers?:{turn:number;ids:string[]};
  coreWhiteCardDamage?:number;
  coreWhiteFriendlyHeal?:number;
  coreWhiteWardThroughTurn?:number;
  gbrRedFlameUpgrade?:boolean; gbrRedFlameBonus?:number; gbrRedClosingFlames?:number; gbrRedRaySlots?:Record<number,true>; gbrRedMarkedSlots?:number[]; gbrRedMarkedTurns?:number; gbrRedCommandExpires?:number; gbrRedCommandPlayed?:number;
  /** Opt-in public counters for the experimental W7 Campaign set. */
  w7?: import('./w7Mechanics').W7State;
  imperialDiscounts?: readonly number[];
  doubleNextHeroArmor?: true;
  kingReturns?:Record<string,number>;
  returningKings?:Array<{instanceId:string;slot:number;souls:number;token?:true}>;
  timeJobs?:import('./grayTimeWave').TimeJob[];
  timeManaSpent?:Partial<ManaPool>;
  timeTempMana?:Partial<ManaPool>;
  timeBellTarget?:number;
  timeClockStartedAt?:number;
  timeCasts?:number;
  timeMainPhaseKey?:string;
  timeTurnBusy?:boolean;
  timeAfkThisTurn?:boolean;
  timeTwoCoinTurn?:number;
  emberFirstCreatureTurn?:number;
  emberFirstSpellTurn?:number;
  emberQueenBonusTurn?:number;
  emberMeltdownTurn?:number;
  emberForgedIds?:string[];
  edenTofuBanned?: true;
  edenTemporaryMana?: Partial<ManaPool>;
  blackManaNextTurn?: number;
  /** A ward prevents a grave-to-grave transfer unless its size exceeds the limit. */
  blackGraveWard?: number;
  manorBloodContract?: true;
  manorValerianCostDelta?:number;
  manorEvangelineCostDelta?:number;
  manorArmorDiscount?:number;
  manorDressDiscount?:number;
  manorDressBuff?:number;
  manorEvangelineStatBonus?:number;
  manorBloodLossTurn?: number;
  manorBloodLossRemainder?: number;
  manorBloodGainTriggers?: number;
  blackMadnessInfusions?: { sourceId:string; stage:number }[];
  purplePainHealThroughTurn?: number;
  /** DOOM activations shared by all instances owned by this player for the match. */
  doomActivations?: number;
  midasCrownGrants?: readonly MidasCrownGrant[];
  /** Campaign counters are authoritative, publicly observable game state. */
  tofuRestPoints?:number;
  tofuCookJob?:import('./tofuCampaign').TofuCookJob;
  tofuCookDueTurn?:number;
  tofuCookReport?:import('./tofuCampaign').TofuCookReport;
  tofuRestedIds?:readonly string[];
  tofuAwardedIds?:readonly string[];
  tofuPendingPan?:number;
  midasCampaignDeck?:true;
  midasYellowManaPaid?:number;
  midasQueenCostBands?:Record<string,import('./midasQueenCost').QueenCostBands>;
  /** Distinct Gold Crate instances actually cast, for authoritative PvP settlement. */
  midasCastCrateIds?:readonly string[];
  midasCastLargeGoldIds?:readonly string[];
  midasKingCost?:number;
  midasGoldHandIds?:readonly string[];
  midasRebel?:number;
  midasMoltenGold?:number;
  midasCastleBurn?:number;
  midasCastleDestroyed?:true;
  midasInnerMinePoints?:number;
  midasResourceArmorBonus?:number;
  midasResourceExtraUses?:number;
  midasNoAttackThrough?:number;
  midasLettersAdded?: number;
  midasScrapDiscount?: number;
  midasRewardsSeen?: readonly string[];
  midasTempMana?: Partial<ManaPool>;
  /** Persistent +ATK/+HP from Queen Aetheria for the owner’s mono-Yellow creatures. */
  queenYellowCreatureBonus?: number;
  midasRaidOwnerTurns?: number;
  midasRaidThroughTurn?: number;
  /** Authority-only cards in permanent exile that can reenter a deck. */
  exiledCards?: CardInstance[];
  /** Global turn stamp of the owner’s last deliberate play for AFK Bride. */
  grayBrideActedAtTurn?:number;
  grayV2ActedAtTurn?:number;
  grayV2AutoTurn?:number;
  grayV2Timeline?:{powers: import('./grayV2Timeline').GrayV2TimelinePower[];fired:number};
  grayV2DisturbJobs?:import('./grayV2FutureCost').GrayV2DisturbJob[];
  grayV2LastOwnTurnWasAfk?:boolean;
  grayV2SheepBeds?:number[];
  grayV2OutsideFields?:FieldInstance[];
  grayV2BankDamageJobs?:{targetId:string;dueTurn:number}[];
  grayV2OrderGroups?:string[][];
  grayV2Deliveries?:{card:CardInstance;dueTurn:number;cardId:string}[];
  grayV2Boxes?:{card:CardInstance;pairId:string;sourceId:string}[];
  grayV2ExileJobs?:{targetId:string;attackTurn:number;dueTurn:number}[];
  grayV2WheelJobs?:{targetId:string;dueTurn:number}[];
  grayV2Luggage?:{card:CardInstance;dueTurn:number}[];
  /** Temporarily displaced hand cards; authoritative state only, not permanent exile. */
  grayV2BouquetHeld?:{card:CardInstance;sourceId:string;remainingOwnerStarts:number;lastCountedTurn:number}[];
  grayV2BrideAfkTurnsRemaining?:number;
  grayV2OwlPending?:number;
  grayV2NormalDrawPending?:true;
  grayV2SlotJobs?:{slot:number;dueTurn:number;cardId:string}[];
  grayV2ClockJobs?:{seconds:number;dueTurn:number}[];
  grayV2AfkJobs?:{kind:"BLAST"|"ARMOR";remaining:number;sourceInstanceId:string}[];
  scheduledGrayDragonClaws?:readonly {dueTurn:number;sourceId:string}[];
  scheduledGrayManaTurns?:readonly number[];
  /** Public remaining own turns until AFK lifts (including the cast turn). */
  grayAfkOwnerTurnsRemaining?:number;
  grayCoinManaThisTurn?:number;
  grayArmyReturnPending?:true;
  scheduledGrayCore?: {turns:number;observedOwner:PlayerId;sourceCardId:string;sourceInstanceId:string;resolve:'GROUND_FLIERS'|'SUMMON_PASSENGERS'}[];
  fieldAbilityUsesThisTurn?: Readonly<Record<string,number>>;
  graveyardFogWaiting?: true;
  graveyardFogActive?: true;
  whiteResourceHealBonus?: number;
  whiteZones?: ReadonlyArray<{zone:'HEAL'|'DAYLIGHT'|'BOUNDARY'; slot:number; caster:PlayerId; throughTurn:number; cardId:string}>;
  whiteReflectionThroughTurn?: number;
  whiteInfirmaryOwnerEnds?: number;
  blueManaSpent?: number;
  frostStoneReward?: { turn: number; spentBefore: number; temporary: number; rewards: number };
  flaskBlueThisTurn?: number;
  centerLockedThroughTurn?: number;
  slotLockedThroughTurn?: Partial<Record<number,number>>;
  blueManaCapBonus?:number;
  salvageSlots?:number[];
  salvageUsedTurn?:number;
  scentedHounds?:number;
  /** Set only while resolving a Titan's overwritten creature's death. */
  titanReservedSlot?: number;
  evangelineCostTurns?: number[];
  evangelineMaidDiscount?: number;
  valerianMaidRetired?: true;
  purpleBloodRain?: { sourceInstanceId: string; damageStartsRemaining: number }[];
  predatorNaturalTurn?: number;
  hedgehogHavenThroughTurn?: number;
  waterRations?: {turns:number;heal:number}[];
  gbrCargoReturned?:true;
  scheduledBlueEffects?: { turns: number; sourceInstanceId: string; cardId: string; effects: CardEffect[]; dueTurn?: number; ownerOnly?: boolean }[];
  pendingCreatureEchoes?: string[];
  allyDeathSummonUsage?: Record<string,{turnNumber:number;count:number}>;
  id: PlayerId;
  hero: HeroState;
  manaPool: ManaPool;
  maxManaPool: ManaPool;
  tappedLands: ManaPool;
  manaPickedThisTurn: boolean;
  deck: CardInstance[];
  hand: CardInstance[];
  board: (MinionInstance | null)[];
  field: FieldInstance | null;
  graveyard: CardInstance[];
  resources: ManaPool;
  resourceUsesThisTurn: ManaPool;
  /** Syrren unlock; belongs to the player and lasts until this match ends. */
  flameUpgradedForMatch?: true;
  fertilizerUpgradedForMatch?: true;
  flameHeroTargetedThisTurn?: true;
  pendingMeteors?: { dueTurn: number; amount: number; cardId: string; sourceInstanceId: string }[];
  phasedOut: PhasedOutMinion[];
  scheduledDraws?: ScheduledDraw[];
  /** Advanced for a private move from hand to deck; PvP discards old tracking aliases. */
  hiddenZoneEpoch?: number;
  timeExtensionsUsed: number;
  oncePerMatchEffectsUsed?: string[];
  combatAttackCap?: number;
  lastCreatureDeathTurn?: number;
  deckColors: ManaColor[];
  fatigueCounter: number;
  mulliganDone: boolean;
  deckId: string;
}

export type GamePhase = 'MULLIGAN' | 'PLAYING' | 'GAME_OVER';

export type TurnStep =
  | 'MANA_PICK'
  | 'MAIN_1'
  | 'DECLARE_ATTACKERS'
  | 'DECLARE_BLOCKERS'
  | 'COMBAT_TRICKS'
  | 'MAIN_2';

export interface CombatState {
  myrAdaptation?:Record<string,{attack:number;health:number;keywords:Keyword[]}>;
  attackingPlayer: PlayerId;
  defendingPlayer: PlayerId;
  attackers: string[];
  blockers: Record<string, string[]>;
  blockedSnapshot: Record<string, boolean>;
  attackReductions?: Record<string, number>;
  zeroAttackIds?: string[];
  heroRedirectUsedIds?: string[];
  whiteReflectedIds?: string[];
  priorityPlayer: PlayerId;
  tricksPassedBy: PlayerId[];
}

export interface MatchClockState {
  remainingMs: Record<PlayerId, number>;
  /** Real seconds spent in each player's actual turns, independent of temporary priority and price effects. */
  ownerTurnElapsedMs?: Record<PlayerId, number>;
  turnRemainingMs: number;
  activeClockPlayer: PlayerId | null;
}

export type MatchResult = 'PLAYER_WIN' | 'AI_WIN' | 'DRAW' | null;

export type EndReason = 'HP_ZERO' | 'CONCEDE' | 'CLOCK_EXPIRED' | 'PVE_OBJECTIVE';

export interface MatchStats {
  turnsPlayed: number;
  cardsPlayed: Record<PlayerId, number>;
  damageDealt: Record<PlayerId, number>;
  minionsDestroyed: Record<PlayerId, number>;
}

export interface PveObjectiveState {
  id:string;
  kind:'duel'|'escort'|'survive'|'defeat'|'hold';
  label:string;
  description:string;
  goal:number;
  progress:number;
  elapsedAiTurns:number;
  status:'ACTIVE'|'WON'|'LOST';
  protectedId?:string;
  protectedIds?:readonly string[];
  targetId?:string;
  deadline?:number;
  resultDetail?:string;
}

export interface GameState {
  myrQueue?:import('./millionYearCampaign').Prompt[];myrBusy?:boolean;myrSuppressPredators?:boolean;
  coreWhiteLastHealTurn?:number;
  gbrRedSolarOwner?:PlayerId; gbrRedSolarWallUntil?:number;
  purpleDarknessRestore?: { timeOfDay: TimeOfDay; atTurn: number };
  /** Only initialized by the local PvE Episode match constructor. */
  pveObjective?: PveObjectiveState;
  /** Public count; includes all permanent exiles, even after those cards return. */
  permanentExileCount?: number;
  creatureFreezeApplications?: number;
  /** Continuous Merida field freeze until this global turn ends. */
  gbrBlueFreezeFieldThroughTurn?:number;
  recentCreatureDeaths?: {turn: number; cardIds: string[]};
  matchId: string;
  phase: GamePhase;
  turnStep: TurnStep;
  combat: CombatState | null;
  activePlayer: PlayerId;
  firstPlayer: PlayerId;
  turnNumber: number;
  roundNumber: number;
  timeOfDay: TimeOfDay;
  dayNightTurnsElapsed: number;
  dayNightShiftCooldownRounds: number;
  lastFieldPlayedBy: PlayerId | null;
  clock: MatchClockState;
  winner: MatchResult;
  endReason: EndReason | null;
  players: Record<PlayerId, PlayerState>;
  rngState: number;
  nextInstanceNum: number;
  nextEventNum: number;
  salvageChests?:import('./salvage').SalvageChest[];
  abyssalStrikes?:Array<{side:PlayerId;source:string}>;
  stats: MatchStats;
  aiDifficulty: AiDifficulty;
  /** PvE-only search budget; never set by standard or online matches. */
  pveNpcStage?: number;
  pendingDrawHandChoice?: PendingDrawHandChoice;
  pendingBoardKeepChoice?: PendingBoardKeepChoice;
  w7QueuedChoices?: PendingBoardKeepChoice[];
  whiteCovenants?: ReadonlyArray<{caster:PlayerId; cardId:string; throughTurn:number}>;
  searingCenterAuras?: {sourcePlayerId: PlayerId; throughTurn: number; seenInstanceIds: string[]}[];
}

export interface MatchConfig {
  playerDeckId: string;
  aiDeckId: string;
  playerDeckCardIds?: string[];
  aiDeckCardIds?: string[];
  playerColor?: ManaColor;
  aiColor?: ManaColor;
  playerColors?: ManaColor[];
  aiColors?: ManaColor[];
  aiDifficulty: AiDifficulty;
  seed?: number;
}

export type GameAction =
  | {type:'CAST_SALVAGE';playerId:PlayerId;instanceId:string;slot:number;amount:number}
  | {type:'RECOVER_SALVAGE';playerId:PlayerId;chestId:string;instanceIds:string[]}
  | {type:'SET_DIVE';playerId:PlayerId;instanceId:string;level?:import('./salvage').DiveLevel;targetInstanceId?:string}
  | { type: 'CONFIRM_MULLIGAN'; playerId: PlayerId; replaceInstanceIds: string[] }
  | { type: 'PICK_TURN_MANA'; playerId: PlayerId; color: ManaColor }
  | { type: 'CAST_SOUL_HARVEST'; playerId: PlayerId; instanceId: string; slotIndex?: number }
  | {
      type: 'PLAY_CARD';
      timeMode?:import('./grayTimeWave').TimeMode;
      overheat?:boolean|'FLAME';
      emberGraveIds?:string[];
      castMode?: string;
      playerId: PlayerId;
      instanceId: string;
      target?: TargetRef;
      targets?: SelectedCreatureRef[];
      boardSlotPair?: BoardSlotPair;
      boardIndex?: number;
      slotIndex?: number;
      xValue?: number;
    }
  | {
      type: 'ACTIVATE_ABILITY';
      paymentMode?: AbilityPaymentMode;
      playerId: PlayerId;
      sourceKind: 'MINION' | 'FIELD';
      instanceId: string;
      abilityId: string;
      xValue?: number;
      target?: TargetRef;
    }
  | {
      type: 'USE_GRAVEYARD_RESOURCE';
      playerId: PlayerId;
      color: ManaColor;
      target?: TargetRef;
    }
  | { type: 'RESOLVE_BOARD_KEEP_CHOICE'; playerId: PlayerId; instanceIds: string[] }
  | { type: 'RESOLVE_DRAW_HAND_CHOICE'; playerId: PlayerId; instanceId: string; instanceIds?: string[] }
  | { type: 'TICK_CLOCK'; deltaMs: number }
  | { type: 'ENTER_COMBAT'; playerId: PlayerId }
  | { type: 'TOGGLE_ATTACKER'; playerId: PlayerId; instanceId: string }
  | { type: 'CONFIRM_ATTACKERS'; playerId: PlayerId; attackerInstanceIds?: string[] }
  | {
      type: 'ASSIGN_BLOCKER';
      playerId: PlayerId;
      blockerInstanceId: string;
      attackerInstanceId: string | null;
    }
  | {
      type: 'CONFIRM_BLOCKERS';
      playerId: PlayerId;
      assignments?: Record<string, string[]>;
    }
  | { type: 'PASS_COMBAT_TRICKS'; playerId: PlayerId }
  | { type: 'END_TURN'; playerId: PlayerId }
  | { type: 'CONCEDE'; playerId: PlayerId };

export const STARTING_HERO_HP = 40;
export const MAX_MANA_PER_COLOR = 40;
export const MAX_CREATURE_SLOTS = 7;
export const MAX_BOARD_SIZE = 7;
export const MAX_FIELD_SLOTS = 1;
export const MAX_TOTAL_SLOTS = 8;
export const DECK_SIZE = 40;
/** Cards kept after cleanup, not a restriction on draws or cards gained during play. */
export const END_TURN_HAND_LIMIT = 10;
export const DAY_NIGHT_CYCLE_TURNS = 10;
export const DAY_NIGHT_SHIFT_COOLDOWN_ROUNDS = 2;
export const WET_OWNER_TURNS = 2;
export const MATCH_CLOCK_MS = 900_000;
export const TURN_GUIDELINE_MS = 90_000;
export const BURN_TICK_INTERVAL_MS = 10_000;
export const BURN_TARGET_TURN_INTERVAL_MS = 15_000;
export const BURN_DURATION_MS = 30_000;
export const BURN_COMBUSTION_STACKS = 4;
export const BURN_COMBUSTION_BONUS = 2;
export const BURN_IMMUNITY_OWNER_TURNS = 5;
export const BURN_MAX_TICKS = 3;
export const BURN_COMBUSTION_DAMAGE = BURN_COMBUSTION_STACKS * BURN_MAX_TICKS + BURN_COMBUSTION_BONUS;
export const MAX_TIME_EXTENSIONS_PER_MATCH = 3;
