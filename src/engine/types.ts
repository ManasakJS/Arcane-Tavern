export type PlayerId = 'player' | 'ai';

export type AiDifficulty = 'normal' | 'hard';

export type ManaColor = 'WHITE' | 'BLUE' | 'BLACK' | 'RED' | 'GREEN';

export type CardColor = ManaColor | 'COLORLESS';

export type CardType = 'CREATURE' | 'INSTANT' | 'SORCERY';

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
  | 'CHARGE';

export type CardRarity = 'COMMON' | 'RARE' | 'LEGENDARY';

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
  | { type: 'DESTROY_MINION' };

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

export interface CardDefinition {
  id: string;
  name: string;
  nameEn: string;
  cost: number;
  color: CardColor;
  type: CardType;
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

export interface DeckPreset {
  id: string;
  name: string;
  nameEn: string;
  color: ManaColor;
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
  tempAttackBonus: number;
  tempHealthBonus: number;
  tempKeywords: Keyword[];
  tapped: boolean;
  summoningSickness: boolean;
}

export interface HeroState {
  playerId: PlayerId;
  color: ManaColor;
  hp: number;
  maxHp: number;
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

export type TurnStep =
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

export type MatchResult = 'PLAYER_WIN' | 'AI_WIN' | 'DRAW' | null;

export type EndReason = 'HP_ZERO' | 'CONCEDE';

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
  playerColor?: ManaColor;
  aiColor?: ManaColor;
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

export const STARTING_HERO_HP = 20;
export const MAX_MANA_CAP = 10;
export const MAX_BOARD_SIZE = 7;
export const MAX_HAND_SIZE = 10;
