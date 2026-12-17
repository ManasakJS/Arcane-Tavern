using System;
using System.Collections.Generic;
using Newtonsoft.Json;

namespace ArcaneTavern.Net
{
    public class AssignBlockerActionDto
    {
        public string type = "ASSIGN_BLOCKER";
        public string playerId = "player";
        public string blockerInstanceId;
        [JsonProperty(NullValueHandling = NullValueHandling.Include)]
        public string attackerInstanceId;
    }

    public class OnlineDeckSubmissionDto
    {
        public string deckId;
        public string deckName;
        public List<string> cardIds;
        public List<string> colors;
    }

    public class BurnStackDto
    {
        public string sourcePlayerId;
        public int ticksLeft;
        public float ownElapsedMs;
        public float opposingElapsedMs;
        public bool permanent;
        public bool sunlight;
    }

    public class StatusEffectsDto
    {
        public int poison;
        public int bleeding;
        public int laceration;
        public int burn;
        public float burnRemainingMs;
        public float burnTickAccumMs;
        public int wet;
        public int freeze;
        public bool innateFreeze;
        public int sleep;
        public int vulnerable;
        public bool innateVulnerable;
        public int weakened;
        public List<BurnStackDto> burnStacks;
    }

    public class CombatWearDto
    {
        public int attackDelta;
        public int healthDelta;
    }

    public class ServerCardInstance
    {
        public string instanceId;
        public string cardId;
        public string ownerId;
        public int? timeReturnX;
        public int? expiresAtTurn;
        public int? midasGauntletBonus;
        public bool storedBlueMana;
        public int? frostFreeCastTurn;
        public Dictionary<string, int> coloredManaDiscount;
    }

    public class ServerMinionInstance
    {
        public int? titanLockedSlot;
        public string instanceId;
        public string cardId;
        public string ownerId;
        public int slotIndex;
        public int attack;
        public int health;
        public int maxHealth;
        public int baseAttack;
        public int baseHealth;
        public int armor;
        public List<string> keywords = new List<string>();
        public List<string> tempKeywords = new List<string>();
        public StatusEffectsDto statuses = new StatusEffectsDto();
        public bool tapped;
        public bool summoningSickness;
        public bool activatedUsedThisTurn;
        public CombatWearDto combatWear;
        public int? souls;
        public bool edenStatsLocked;
        public int? whiteDomeCharges;
        public bool timeDragonAwake;
        public int? emberPactThroughTurn;
    }

    public class ServerFieldInstance
    {
        public string instanceId;
        public string cardId;
        public string ownerId;
        public string biome;
        public bool tapped;
        public bool activatedUsedThisTurn;
    }

    public class ServerHeroState
    {
        public string playerId;
        public string color;
        public List<string> colors = new List<string>();
        public int hp;
        public int maxHp;
        public int armor;
        public StatusEffectsDto statuses = new StatusEffectsDto();
    }

    public class ServerPlayerState
    {
        public string id;
        public ServerHeroState hero;
        public Dictionary<string, int> manaPool = new Dictionary<string, int>();
        public Dictionary<string, int> maxManaPool = new Dictionary<string, int>();
        public bool manaPickedThisTurn;
        public List<ServerCardInstance> deck = new List<ServerCardInstance>();
        public List<ServerCardInstance> hand = new List<ServerCardInstance>();
        public List<ServerMinionInstance> board = new List<ServerMinionInstance>();
        public ServerFieldInstance field;
        public List<ServerCardInstance> graveyard = new List<ServerCardInstance>();
        public Dictionary<string, int> resources = new Dictionary<string, int>();
        public Dictionary<string, int> resourceUsesThisTurn = new Dictionary<string, int>();
        public List<string> deckColors = new List<string>();
        public bool mulliganDone;
        public string deckId;
    }

    public class ServerCombatState
    {
        public string attackingPlayer;
        public string defendingPlayer;
        public List<string> attackers = new List<string>();
        public Dictionary<string, List<string>> blockers = new Dictionary<string, List<string>>();
        public string priorityPlayer;
        public List<string> tricksPassedBy = new List<string>();
    }

    public class ServerMatchClockState
    {
        public Dictionary<string, double> remainingMs = new Dictionary<string, double>();
        public double turnRemainingMs;
        public string activeClockPlayer;
    }

    public class ServerMatchStats
    {
        public int turnsPlayed;
        public Dictionary<string, int> cardsPlayed = new Dictionary<string, int>();
        public Dictionary<string, int> damageDealt = new Dictionary<string, int>();
        public Dictionary<string, int> minionsDestroyed = new Dictionary<string, int>();
    }

    public class PendingBoardKeepChoiceDto
    {
        public string playerId;
        public string sourceInstanceId;
        public string outcome;
        public int limit;
        public bool exact;
        public bool midasSecondMove;
        public string casterCardId;
        public List<string> eligibleInstanceIds = new List<string>();
    }

    public class PendingDrawHandChoiceDto
    {
        public string playerId;
        public string destination;
        public string sourceInstanceId;
    }

    public class PveObjectiveStateDto
    {
        public string id;
        public string kind;
        public string label;
        public string description;
        public int goal;
        public int progress;
        public int elapsedAiTurns;
        public int? deadline;
        public string status; // ACTIVE | WON | LOST
        public string resultDetail;
        public string protectedId;
        public string targetId;
    }

    public class ServerGameState
    {
        public string matchId;
        public string phase; // MULLIGAN | PLAYING | GAME_OVER
        public string turnStep; // MANA_PICK | MAIN_1 | DECLARE_ATTACKERS | DECLARE_BLOCKERS | COMBAT_TRICKS | MAIN_2
        public ServerCombatState combat;
        public string activePlayer;
        public string firstPlayer;
        public int turnNumber;
        public int roundNumber;
        public string timeOfDay; // DAY | NIGHT
        public int dayNightTurnsElapsed;
        public int dayNightShiftCooldownRounds;
        public ServerMatchClockState clock;
        public string winner; // PLAYER_WIN | AI_WIN | DRAW | null
        public string endReason;
        public Dictionary<string, ServerPlayerState> players = new Dictionary<string, ServerPlayerState>();
        public ServerMatchStats stats;
        public string aiDifficulty;
        public PveObjectiveStateDto pveObjective;
        public int? pveNpcStage;
        public PendingBoardKeepChoiceDto pendingBoardKeepChoice;
        public PendingDrawHandChoiceDto pendingDrawHandChoice;
    }

    public class TargetRefDto
    {
        public string kind; // HERO | MINION
        public string playerId;
        public string instanceId;
    }

    public class BoardSlotPairDto
    {
        public string side;
        public int startIndex;
    }

    public class CastModeOptionDto
    {
        public string status;
        public object amount;
    }

    public class ProjectedEffectiveStatsDto
    {
        public int attack;
        public int health;
        public int armor;
        public List<string> keywords = new List<string>();
    }

    public class EmberFuelCardDto
    {
        public string instanceId;
        public string cardId;
    }

    public class EmberCommandOptionDto
    {
        public int value;
        public string label;
        public bool valid;
    }

    public class PlayableHandOptionDto
    {
        public string instanceId;
        public bool valid;
        public string reason;
        public int? effectiveCost;
        public bool requiresTarget;
        public List<TargetRefDto> validTargets = new List<TargetRefDto>();
        public List<int> freeSlots = new List<int>();
        public List<CastModeOptionDto> castModes;
        public bool hasX;
        public int minX;
        public int maxX;
        public int multiTargetMin;
        public int multiTargetMax;
        public List<List<TargetRefDto>> multiTargetGroups;
        public List<BoardSlotPairDto> boardSlotPairs;
        public int emberOverheatCost;
        public bool emberOverheatCanPayHp;
        public bool emberOverheatCanPayFlame;
        public List<EmberFuelCardDto> emberGraveFuel;
        public string timeCastMode;
        public int timeCastMin;
        public int timeCastMax;
        public List<int> frostAvatarOptions;
        public Dictionary<string, List<int>> moveTargetSlots;
        public bool isFrostSwap;
        public bool xMustUseAll;
        public bool multiTargetAllowEmpty;
        public bool multiTargetOrdered;
        public bool multiTargetGroupsTruncated;
        public int emberGraveFuelMinRequired;
    }

    public class AbilityPaymentOptionDto
    {
        public string mode;
        public string labelTh;
        public string labelEn;
        public bool valid;
    }

    public class LeviathanOptionDto
    {
        public int bit;
        public string cardId;
        public string nameTh;
        public string nameEn;
    }

    public class AureliaCrestOptionDto
    {
        public int bit;
        public bool isRestore;
        public string labelTh;
        public string labelEn;
        public bool valid;
    }

    public class PlayableAbilityOptionDto
    {
        public string sourceKind; // MINION | FIELD
        public string instanceId;
        public string abilityId;
        public string name;
        public string description;
        public bool valid;
        public bool requiresTarget;
        public List<TargetRefDto> validTargets = new List<TargetRefDto>();
        public List<string> paymentModes;
        public List<AbilityPaymentOptionDto> paymentOptions;
        public bool hasX;
        public int minX;
        public int maxX;
        public List<EmberCommandOptionDto> emberCommandOptions;
        public List<LeviathanOptionDto> leviathanOptions;
        public List<AureliaCrestOptionDto> aureliaOptions;
        public List<int> aureliaValidMasks;
    }

    public class UsableResourceOptionDto
    {
        public string color;
        public bool valid;
        public bool requiresTarget;
        public List<TargetRefDto> validTargets = new List<TargetRefDto>();
        public int cost;
        public int usesLeft;
    }

    public class ChoiceModeOptionDto
    {
        public string id;
        public string labelTh;
        public string labelEn;
    }

    public class ChoiceSlotOptionDto
    {
        public string id;
        public int slotIndex;
        public bool selectable;
        public string occupantCardId;
        public string occupantName;
    }

    public class ChoiceCardItemDto
    {
        public string instanceId;
        public string cardId;
        public int? slotIndex;
        public int? attack;
        public int? health;
        public int? maxHealth;
        public int? armor;
        public string tag;
    }

    public class BoardKeepChoiceSpecDto
    {
        public string sourceInstanceId;
        public string outcome;
        public string titleTh;
        public string titleEn;
        public string descriptionTh;
        public string descriptionEn;
        public int min;
        public int max;
        public bool singleSelect;
        public bool orderedSelection;
        public bool midasSecondMove;
        public List<ChoiceModeOptionDto> modeOptions = new List<ChoiceModeOptionDto>();
        public List<ChoiceSlotOptionDto> slotOptions = new List<ChoiceSlotOptionDto>();
        public List<ChoiceCardItemDto> cardCandidates = new List<ChoiceCardItemDto>();
    }

    public class DrawHandChoiceSpecDto
    {
        public string sourceInstanceId;
        public string destination;
        public string titleTh;
        public string titleEn;
        public string descriptionTh;
        public string descriptionEn;
        public int min;
        public int max;
        public bool multiSelect;
        public List<ChoiceCardItemDto> cardCandidates = new List<ChoiceCardItemDto>();
    }

    public class ProjectedPlayOptionsDto
    {
        public string actingSeat;
        public List<PlayableHandOptionDto> playableHand = new List<PlayableHandOptionDto>();
        public List<PlayableAbilityOptionDto> playableAbilities = new List<PlayableAbilityOptionDto>();
        public List<UsableResourceOptionDto> usableResources = new List<UsableResourceOptionDto>();
        public List<string> attackableMinionIds = new List<string>();
        public Dictionary<string, List<string>> blockOptions = new Dictionary<string, List<string>>();
        public List<string> manaPickColors = new List<string>();
        public bool hasPlayableInstant;
        public Dictionary<string, ProjectedEffectiveStatsDto> effectiveBoardStats = new Dictionary<string, ProjectedEffectiveStatsDto>();
        public BoardKeepChoiceSpecDto boardKeepChoice;
        public DrawHandChoiceSpecDto drawHandChoice;
    }

    public sealed class TemporalChaosTargetDto
    {
        public string ownerId;
        public string zone;
        public string instanceId;
    }

    public class GameEventDto
    {
        public string id;
        public string type;
        public string playerId;
        public string ownerId;
        public string sourcePlayerId;
        public string sourceId;
        public string sourceInstanceId;
        public string sourceCardId;
        public string targetId;
        public string targetInstanceId;
        public string attackerId;
        public string attackerInstanceId;
        public string blockerId;
        public string defendingPlayer;
        public string instanceId;
        public string cardId;
        public string color;
        public string biome;
        public string to;
        public string from;
        public string winner;
        public string step;
        public string status;
        public string fromStatus;
        public string toStatus;
        public bool isTrampleOverflow;
        public int amount;
        public int damage;
        public int armorAbsorbed;
        public int manaSpent;
        public int remainingHp;
        public int newHp;
        public int totalStacks;
        public int slotIndex;
        public int turnNumber;
        public TargetRefDto target;
        public List<TargetRefDto> targets;
        public string destination;
        public Dictionary<string, List<string>> blockers;
        public List<string> attackerInstanceIds;
        public List<string> grantedKeywords;
        public List<string> removedCardIds;
        public List<List<TemporalChaosTargetDto>> waves;
        public int? hp;
        public Dictionary<string, int> returned;
        public int turns;
        public string sourceSpellId;
        public string abilityId;
    }

    public class ServerEnvelopeBase
    {
        public string type;
        public string clientId;
        public int onlineCount;
        public int queueCount;
        public int activeMatches;
        public bool inQueue;
        public int position;
        public string roomCode;
        public string sessionToken;
        public string matchId;
        public string seat;
        public string opponentName;
        public ServerGameState state;
        public List<GameEventDto> events;
        public float turnSecondsLeft;
        public float turnDurationSeconds;
        public ServerMatchClockState clock;
        public string requestId;
        public ProjectedPlayOptionsDto options;
        public string reason;
        public string code;
        public string message;
        public bool selfRequested;
        public bool opponentRequested;
        public string from;
        public string text;
        public int amount;
        public int streak;
        public int timeBonus;
        public int graceSeconds;
        public int stepIndex;
        public int totalSteps;
        public string lessonId;
        public string control;
        public string title;
        public string titleEn;
        public string detail;
        public string detailEn;
        public string buttonLabel;
        public string buttonLabelEn;
        public bool completed;
    }
}
