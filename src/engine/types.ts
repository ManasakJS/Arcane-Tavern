export type PlayerId = 'player' | 'ai';

export type AiDifficulty = 'normal' | 'hard';

export type HeroClass = 'MAGE' | 'WARRIOR' | 'PRIEST';

export type CardClass = 'NEUTRAL' | HeroClass;

export type CardRarity = 'COMMON' | 'RARE' | 'LEGENDARY';

export type CardType = 'MINION' | 'SPELL';

export type Keyword = 'TAUNT' | 'CHARGE' | 'BATTLECRY';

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

export type CardEffect =
  | { type: 'DAMAGE'; amount: number }
  | { type: 'HEAL_HERO'; amount: number }
  | { type: 'HEAL_TARGET'; amount: number }
  | { type: 'GAIN_ARMOR'; amount: number }
  | { type: 'BUFF_MINION'; attack: number; health: number }
  | { type: 'BUFF_ALL_FRIENDLY'; attack: number; health: number }
  | { type: 'DRAW_CARDS'; count: number }
  | { type: 'SUMMON_TOKEN'; tokenCardId: string; count: number }
  | { type: 'AOE_ENEMY_MINIONS'; amount: number }
  | { type: 'AOE_ALL_ENEMIES'; amount: number }
  | { type: 'GAIN_TEMP_MANA'; amount: number };

export type ArtTheme =
  | 'fire'
  | 'frost'
  | 'arcane'
  | 'nature'
  | 'iron'
  | 'holy'
  | 'shadow'
  | 'gold';

export interface ArtMeta {
  theme: ArtTheme;
  emblem: string;
  accentColor: string;
  bgGradient: string;
}

export interface HeroPowerDefinition {
  id: string;
  name: string;
  nameEn: string;
  cost: number;
  description: string;
  targetRequirement: TargetRequirement;
  effectType: 'DAMAGE' | 'ARMOR' | 'HEAL';
  amount: number;
  vfxElement: 'fire' | 'iron' | 'holy' | 'lightning';
}

export interface HeroClassDefinition {
  id: HeroClass;
  name: string;
  nameEn: string;
  aiTitle: string;
  subtitle: string;
  themeColor: string;
  frameGradient: string;
  accentColor: string;
  starterDeckId: string;
  heroPower: HeroPowerDefinition;
}

export interface CardDefinition {
  id: string;
  name: string;
  nameEn: string;
  cost: number;
  type: CardType;
  cardClass: CardClass;
  rarity?: CardRarity;
  attack?: number;
  health?: number;
  keywords: Keyword[];
  targetRequirement: TargetRequirement;
  effects: CardEffect[];
  description: string;
  collectible: boolean;
  art: ArtMeta;
}

export type DeckArchetype = 'AGGRO' | 'CONTROL' | 'MIDRANGE';

export interface DeckPreset {
  id: string;
  name: string;
  nameEn: string;
  heroClass: HeroClass;
  archetype: DeckArchetype;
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
  attack: number;
  health: number;
  maxHealth: number;
  baseAttack: number;
  baseHealth: number;
  keywords: Keyword[];
  canAttack: boolean;
  summoningSickness: boolean;
  attacksThisTurn: number;
}

export interface HeroState {
  playerId: PlayerId;
  heroClass: HeroClass;
  hp: number;
  maxHp: number;
  armor: number;
  heroPowerUsed: boolean;
}

export interface PlayerState {
  id: PlayerId;
  hero: HeroState;
  mana: number;
  maxMana: number;
  tempMana: number;
  deck: CardInstance[];
  hand: CardInstance[];
  board: MinionInstance[];
  fatigueCounter: number;
  mulliganDone: boolean;
  deckId: string;
}

export type GamePhase = 'MULLIGAN' | 'PLAYING' | 'GAME_OVER';

export type MatchResult = 'PLAYER_WIN' | 'AI_WIN' | 'DRAW' | null;

export type EndReason = 'HP_ZERO' | 'CONCEDE';

export interface MatchStats {
  turnsPlayed: number;
  cardsPlayed: Record<PlayerId, number>;
  damageDealt: Record<PlayerId, number>;
  minionsDestroyed: Record<PlayerId, number>;
  heroPowerUses: Record<PlayerId, number>;
}

export interface GameState {
  matchId: string;
  phase: GamePhase;
  activePlayer: PlayerId;
  firstPlayer: PlayerId;
  turnNumber: number;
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
  playerHeroClass?: HeroClass;
  aiHeroClass?: HeroClass;
  aiDifficulty: AiDifficulty;
  seed?: number;
}

export type GameAction =
  | { type: 'CONFIRM_MULLIGAN'; playerId: PlayerId; replaceInstanceIds: string[] }
  | {
      type: 'PLAY_CARD';
      playerId: PlayerId;
      instanceId: string;
      target?: TargetRef;
      boardIndex?: number;
    }
  | {
      type: 'ATTACK';
      playerId: PlayerId;
      attackerInstanceId: string;
      target: TargetRef;
    }
  | { type: 'USE_HERO_POWER'; playerId: PlayerId; target?: TargetRef }
  | { type: 'END_TURN'; playerId: PlayerId }
  | { type: 'CONCEDE'; playerId: PlayerId };

export const STARTING_HERO_HP = 30;
export const HERO_POWER_COST = 2;
export const HERO_POWER_DAMAGE = 1;
export const MAX_MANA_CAP = 10;
export const MAX_BOARD_SIZE = 7;
export const MAX_HAND_SIZE = 10;
