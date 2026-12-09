export type PlayerId = 'player' | 'ai';

export type AiDifficulty = 'normal' | 'hard';

export type ManaColor =
  | 'YELLOW'
  | 'WHITE'
  | 'BLUE'
  | 'BLACK'
  | 'RED'
  | 'GREEN'
  | 'GRAY';

export type CardColor = ManaColor | 'COLORLESS' | 'MULTI';

export type CardType = 'CREATURE' | 'INSTANT' | 'SORCERY' | 'FIELD';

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
  colored: Partial<Record<ManaColor, number>>;
  generic: number;
  hasX?: boolean;
}

export type StatusKind =
  | 'poison'
  | 'bleeding'
  | 'laceration'
  | 'burn'
  | 'wet'
  | 'freeze'
  | 'sleep';

export interface StatusEffects {
  poison: number;
  bleeding: number;
  laceration: number;
  burn: number;
  burnRemainingMs: number;
  burnTickAccumMs: number;
  wet: number;
  freeze: number;
  sleep: number;
}

export interface CombatWear {
  attackDelta: number;
  healthDelta: number;
  onAttack?: boolean;
  onBlock?: boolean;
}

export type Keyword =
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
  | 'HEALING'
  | 'FINAL_TRIGGER'
  | 'UNTIRING';

export type CardRarity = 'COMMON' | 'RARE' | 'EPIC' | 'LEGENDARY';

export type TargetRequirement =
  | 'NONE'
  | 'ANY'
  | 'ANY_MINION'
  | 'ENEMY'
  | 'ENEMY_MINION'
  | 'FRIENDLY_MINION';

export type TargetRef =
  | { kind: 'HERO'; playerId: PlayerId }
  | { kind: 'MINION'; instanceId: string };

export interface PositionRule {
  kind: 'FLANK' | 'CENTER' | 'ADJACENT_AURA';
  attackBonus?: number;
  healthBonus?: number;
  armorBonus?: number;
  grantKeywords?: Keyword[];
  description: string;
}

export interface ActivatedAbility {
  id: string;
  name: string;
  cost: ManaCost;
  tapSelf?: boolean;
  oncePerTurn?: boolean;
  targetRequirement: TargetRequirement;
  effects: CardEffect[];
  description: string;
}

export interface FieldAura {
  kind:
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

export type CardEffect =
  | { type: 'DAMAGE'; amount: number }
  | { type: 'HEAL_HERO'; amount: number }
  | { type: 'HEAL_TARGET'; amount: number }
  | { type: 'DRAIN_TARGET'; amount: number }
  | { type: 'BUFF_MINION'; attack: number; health: number }
  | {
      type: 'TEMP_BUFF_MINION';
      attack: number;
      health: number;
      grantKeywords?: Keyword[];
    }
  | {
      type: 'BUFF_ALL_FRIENDLY';
      attack: number;
      health: number;
      temporary?: boolean;
    }
  | { type: 'DRAW_CARDS'; count: number }
  | { type: 'SUMMON_TOKEN'; tokenCardId: string; count: number }
  | { type: 'AOE_ENEMY_MINIONS'; amount: number }
  | { type: 'AOE_ALL_ENEMIES'; amount: number }
  | { type: 'GAIN_TEMP_MANA'; amount: number }
  | { type: 'GAIN_MAX_MANA'; amount: number }
  | { type: 'TAP_MINION' }
  | { type: 'TAP_ALL_ENEMIES' }
  | { type: 'BOUNCE_MINION' }
  | { type: 'DESTROY_MINION'; maxRarity?: CardRarity; maxCost?: number }
  | { type: 'GAIN_ARMOR'; target: 'SELF_HERO' | 'TARGET'; amount: number }
  | { type: 'APPLY_STATUS'; status: StatusKind; amount: number }
  | { type: 'GAIN_COLOR_MANA'; color: ManaColor | 'PRIMARY'; amount: number; permanent?: boolean }
  | { type: 'X_BUFF_SELF'; attackPerX: number; healthPerX: number; temporary?: boolean }
  | { type: 'X_DAMAGE'; multiplier: number }
  | { type: 'X_GAIN_ARMOR'; multiplier: number }
  | { type: 'X_DRAW'; divisor?: number }
  | { type: 'SACRIFICE_FRIENDLY_FOR'; bonusEffects: CardEffect[] }
  | { type: 'SET_TIME_OF_DAY'; timeOfDay: TimeOfDay }
  | { type: 'INCREASE_MAX_HP'; amount: number }
  | { type: 'SWAP_ATK_HP' }
  | {
      type: 'MANA_CONVERSION';
      color: ManaColor | 'ANY' | 'PRIMARY';
      maxSacrifice: number;
      damagePerMana: number;
    }
  | { type: 'PAY_HP'; amount: number }
  | { type: 'SPEND_CLOCK_BUFF'; seconds: number; attack: number; health: number }
  | { type: 'PHASE_OUT_RETURN'; turns: number; bonusAttack: number; bonusHealth: number }
  | { type: 'GAIN_CLOCK_TIME'; seconds: number }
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

export interface CardDefinition {
  id: string;
  name: string;
  nameEn: string;
  cost: number;
  manaCost: ManaCost;
  color: CardColor;
  colors: ManaColor[];
  type: CardType;
  rarity?: CardRarity;
  attack?: number;
  health?: number;
  baseArmor?: number;
  keywords: Keyword[];
  targetRequirement: TargetRequirement;
  effects: CardEffect[];
  description: string;
  collectible: boolean;
  art: ArtMeta;
  combatWear?: CombatWear;
  onDamageStatuses?: Partial<Record<StatusKind, number>>;
  positionRule?: PositionRule;
  dayBonus?: DayBonus;
  nightBonus?: NightBonus;
  activatedAbility?: ActivatedAbility;
  fieldBiome?: FieldBiome;
  fieldAura?: FieldAura;
  finalTrigger?: CardEffect[];
  selfClockCostMs?: number;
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
  accentColor: string;
  cardIds: string[];
}

export interface CardInstance {
  instanceId: string;
  cardId: string;
}

export interface MinionInstance {
  instanceId: string;
  cardId: string;
  ownerId: PlayerId;
  slotIndex: number;
  attack: number;
  health: number;
  maxHealth: number;
  baseAttack: number;
  baseHealth: number;
  armor: number;
  keywords: Keyword[];
  tempAttackBonus: number;
  tempHealthBonus: number;
  tempKeywords: Keyword[];
  statuses: StatusEffects;
  tapped: boolean;
  summoningSickness: boolean;
  activatedUsedThisTurn: boolean;
  combatWear?: CombatWear;
}

export interface FieldInstance {
  instanceId: string;
  cardId: string;
  ownerId: PlayerId;
  biome: FieldBiome;
  tapped: boolean;
  activatedUsedThisTurn: boolean;
}

export interface PhasedOutMinion {
  minion: MinionInstance;
  turnsRemaining: number;
  bonusAttack: number;
  bonusHealth: number;
}

export interface HeroState {
  playerId: PlayerId;
  color: ManaColor;
  colors: ManaColor[];
  hp: number;
  maxHp: number;
  armor: number;
  statuses: StatusEffects;
}

export interface PlayerState {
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
  phasedOut: PhasedOutMinion[];
  timeExtensionsUsed: number;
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
  attackingPlayer: PlayerId;
  defendingPlayer: PlayerId;
  attackers: string[];
  blockers: Record<string, string[]>;
  blockedSnapshot: Record<string, boolean>;
  priorityPlayer: PlayerId;
  tricksPassedBy: PlayerId[];
}

export interface MatchClockState {
  remainingMs: Record<PlayerId, number>;
  turnRemainingMs: number;
  activeClockPlayer: PlayerId | null;
}

export type MatchResult = 'PLAYER_WIN' | 'AI_WIN' | 'DRAW' | null;

export type EndReason = 'HP_ZERO' | 'CONCEDE' | 'CLOCK_EXPIRED';

export interface MatchStats {
  turnsPlayed: number;
  cardsPlayed: Record<PlayerId, number>;
  damageDealt: Record<PlayerId, number>;
  minionsDestroyed: Record<PlayerId, number>;
}

export interface GameState {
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
  stats: MatchStats;
  aiDifficulty: AiDifficulty;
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
  | { type: 'CONFIRM_MULLIGAN'; playerId: PlayerId; replaceInstanceIds: string[] }
  | { type: 'PICK_TURN_MANA'; playerId: PlayerId; color: ManaColor }
  | {
      type: 'PLAY_CARD';
      playerId: PlayerId;
      instanceId: string;
      target?: TargetRef;
      boardIndex?: number;
      slotIndex?: number;
      xValue?: number;
    }
  | {
      type: 'ACTIVATE_ABILITY';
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

export const STARTING_HERO_HP = 30;
export const MAX_MANA_PER_COLOR = 40;
export const MAX_CREATURE_SLOTS = 7;
export const MAX_BOARD_SIZE = 7;
export const MAX_FIELD_SLOTS = 1;
export const MAX_TOTAL_SLOTS = 8;
export const DECK_SIZE = 30;
export const MAX_HAND_SIZE = 10;
export const DAY_NIGHT_CYCLE_TURNS = 10;
export const DAY_NIGHT_SHIFT_COOLDOWN_ROUNDS = 2;
export const MATCH_CLOCK_MS = 900_000;
export const TURN_GUIDELINE_MS = 90_000;
export const BURN_TICK_INTERVAL_MS = 10_000;
export const BURN_DURATION_MS = 30_000;
export const BURN_COMBUSTION_STACKS = 3;
export const BURN_COMBUSTION_DAMAGE = 3;
export const MAX_TIME_EXTENSIONS_PER_MATCH = 3;
