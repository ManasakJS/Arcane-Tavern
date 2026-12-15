using System;
using System.Collections;
using System.Collections.Generic;
using ArcaneTavern.Arena;
using ArcaneTavern.Audio;
using ArcaneTavern.Net;
using ArcaneTavern.UI;
using ArcaneTavern.VFX;
using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.InputSystem;

namespace ArcaneTavern.Cards
{
    /// <summary>
    /// Authoritative remote match controller driving TempleArena.unity from Node.js WebSocket messages.
    /// Syncs all 14 board slots, Field shrines, curved hand, 6-step phases, 7 mana colors,
    /// 7 graveyard resources, combat links, choice modals, and real-time VFX.
    /// </summary>
    public class RemoteMatchController : MonoBehaviour
    {
        private enum PendingTargetMode
        {
            None,
            SpellOrCardTarget,
            AbilityTarget,
            ResourceTarget,
            SelectBlockerTarget
        }

        [Header("Core Systems")]
        [SerializeField] private ArcaneWsClient wsClient;
        [SerializeField] private Camera mainCamera;
        [SerializeField] private ArenaSlotView[] allSlots;
        [SerializeField] private ArenaDayNightController dayNightController;
        [SerializeField] private ArenaVFXManager vfxManager;
        [SerializeField] private TargetingArcView targetingArc;
        [SerializeField] private CombatLinksOverlay3D combatLinks;
        [SerializeField] private ArenaAudioManager audioManager;
        [SerializeField] private BoardDiegeticOverlay diegeticOverlay;
        [SerializeField] private HandControllerUI handUI;
        [SerializeField] private ExactMatchHUD matchHUD;
        [SerializeField] private QuickStartPanelUI quickStartUI;
        [SerializeField] private MatchChoiceModalsUI choiceModals;
        [SerializeField] private ArenaDayNightUI dayNightUI;
        [SerializeField] private LobbyScreenUI lobbyUI;
        [SerializeField] private LobbyCameraController lobbyCamera;
        [SerializeField] private FirebaseAuthService authService;

        [Header("3D Card & Shrine Materials")]
        [SerializeField] private Material cardFrameMat;
        [SerializeField] private Material cardArtMat;
        [SerializeField] private Material cardAuraMat;

        [Header("Board Zone Colliders")]
        [SerializeField] private Transform playerFieldShrine;
        [SerializeField] private Transform opponentFieldShrine;

        private readonly ArenaSlotView[] _playerSlots = new ArenaSlotView[7];
        private readonly ArenaSlotView[] _opponentSlots = new ArenaSlotView[7];
        private readonly Dictionary<string, BoardCard3DView> _boardById = new Dictionary<string, BoardCard3DView>();
        private readonly Dictionary<string, BoardCard3DView> _dyingViews = new Dictionary<string, BoardCard3DView>();

        private Transform _boardCardsRoot;
        private ServerCombatState _playbackCombatSnapshot;
        private Coroutine _combatPlaybackRoutine;
        private ServerCombatState _showcaseCombatOverride;
        private Renderer _plyFieldOverlay;
        private Renderer _oppFieldOverlay;
        private Material _plyFieldMat;
        private Material _oppFieldMat;

        private ServerGameState _state;
        private ProjectedPlayOptionsDto _playOptions;
        private string _opponentName = "คู่ต่อสู้ (AI)";
        private string _lastMulliganPromptedMatchId;
        private string _lastAutoPickedTurnKey;
        private string _lastAutoSkippedCombatTurnKey;
        private string _lastChoicePromptSignature;
        private string _lastGameOverMatchId;
        private int _lastOnlineCount;

        private const string PvpSessionTokenPrefKey = "arcane_pvp_session_token";

        private PendingTargetMode _targetMode = PendingTargetMode.None;
        private string _pendingCardInstanceId;
        private int? _pendingSummonSlotIndex;
        private string _pendingCastMode;
        private int? _pendingXValue;
        private object _pendingOverheat;
        private List<string> _pendingEmberGraveIds;
        private string _pendingTimeMode;
        private PlayableAbilityOptionDto _pendingAbility;
        private string _pendingPaymentMode;
        private string _pendingResourceColor;
        private List<TargetRefDto> _pendingValidTargets;
        private bool _isDraggingHandCard;
        private string _selectedBlockerId;

        private readonly List<MatchRecapEntry> _recapEntries = new List<MatchRecapEntry>();
        private readonly HashSet<string> _recapIds = new HashSet<string>();
        private string _pvpRewardBanner;
        private string _pendingPveNpcId;
        private int _pendingPveGlobalStage;
        private string _activePveNpcId;
        private int _activePveGlobalStage;
        private string _activeTutorialLessonId;
        private bool _tutorialCompleted;
        private bool _botTurnTimerEnabled = true;
        private LocalServerBootstrap _serverBootstrap;

        private BoardCard3DView _hoveredCard;
        private ArenaSlotView _hoveredSlot;
        private ServerCardInstance _hoveredHandCard;

        public ServerGameState CurrentState => _state;
        public ProjectedPlayOptionsDto CurrentPlayOptions => _playOptions;
        public ArcaneWsClient WsClient => wsClient;
        public int BoardCardCount => _boardById.Count;

        /// <summary>Extensible hook for external custom spell/summon/combat VFX prefabs.</summary>
        public event Action<GameEventDto, Vector3> OnMatchVfxEvent;

        public void Configure(
            ArcaneWsClient client,
            Camera cam,
            ArenaSlotView[] slots,
            ArenaDayNightController dayNight,
            ArenaVFXManager vfx,
            TargetingArcView arc,
            CombatLinksOverlay3D links,
            ArenaAudioManager audio,
            BoardDiegeticOverlay diegetic,
            HandControllerUI hand,
            ExactMatchHUD hud,
            QuickStartPanelUI quickStart,
            MatchChoiceModalsUI modals,
            Material frameMat,
            Material artMat,
            Material auraMat,
            Transform plyField,
            Transform oppField,
            ArenaDayNightUI dnUi = null,
            LobbyScreenUI lobby = null,
            LobbyCameraController lobbyCam = null)
        {
            wsClient = client;
            mainCamera = cam;
            allSlots = slots;
            dayNightController = dayNight;
            vfxManager = vfx;
            targetingArc = arc;
            combatLinks = links;
            audioManager = audio;
            diegeticOverlay = diegetic;
            handUI = hand;
            matchHUD = hud;
            quickStartUI = quickStart;
            choiceModals = modals;
            cardFrameMat = frameMat;
            cardArtMat = artMat;
            cardAuraMat = auraMat;
            playerFieldShrine = plyField;
            opponentFieldShrine = oppField;
            if (dnUi != null) dayNightUI = dnUi;
            if (lobby != null) lobbyUI = lobby;
            if (lobbyCam != null) lobbyCamera = lobbyCam;
        }

        private void Awake()
        {
            GameObject root = new GameObject("RemoteBoardCardsRoot");
            root.transform.SetParent(transform.parent != null ? transform.parent : transform, false);
            _boardCardsRoot = root.transform;

            IndexSlots();
            BuildFieldOverlays();

            // Deterministic runtime UI initialization & Z-order: Diegetic -> HUD -> Hand -> ChoiceModals -> QuickStart/Lobby
            if (_serverBootstrap == null)
                _serverBootstrap = FindAnyObjectByType<LocalServerBootstrap>(FindObjectsInactive.Include);
            if (authService == null)
                authService = FindAnyObjectByType<FirebaseAuthService>(FindObjectsInactive.Include) ?? gameObject.AddComponent<FirebaseAuthService>();
            if (wsClient != null)
                authService.ConfigureServerUrl(wsClient.HttpBaseUrl);

            diegeticOverlay?.EnsureBuilt();
            matchHUD?.EnsureBuilt();
            matchHUD?.ConfigureAudio(audioManager);
            if (handUI != null) handUI.transform.SetAsLastSibling();
            choiceModals?.EnsureBuilt();
            lobbyUI?.EnsureBuilt();
            quickStartUI?.EnsureBuilt();

            SubscribeAll();
            HandleAuthStateChanged();
            if (lobbyUI != null && wsClient != null)
                lobbyUI.SetServerModeVisuals(_serverBootstrap != null && _serverBootstrap.IsOnlineMode, wsClient.ServerUrl);
        }

        private void Start()
        {
            audioManager?.PlayBgm("lobby");
            lobbyCamera?.SetLobbyMode(true);
            dayNightUI?.SyncMatchTime("DAY", 0, false);

            if (lobbyUI != null)
            {
                lobbyUI.Show();
                quickStartUI?.Hide();
                if (wsClient != null && wsClient.IsConnected)
                    lobbyUI.SetConnectionStatus(true, "Connected", _lastOnlineCount);
            }
            else if (wsClient != null && wsClient.IsConnected)
            {
                quickStartUI?.SetConnectionStatus(true, "Connected");
            }
        }

        private void OnDestroy()
        {
            UnsubscribeAll();
            if (_plyFieldMat != null) Destroy(_plyFieldMat);
            if (_oppFieldMat != null) Destroy(_oppFieldMat);
        }

        private void IndexSlots()
        {
            if (allSlots == null) return;
            for (int i = 0; i < allSlots.Length; i++)
            {
                ArenaSlotView s = allSlots[i];
                if (s == null || s.SlotIndex < 0 || s.SlotIndex >= 7) continue;
                if (s.IsPlayerSide) _playerSlots[s.SlotIndex] = s;
                else _opponentSlots[s.SlotIndex] = s;
            }
        }

        private void BuildFieldOverlays()
        {
            _plyFieldOverlay = CreateFieldCardOverlay(playerFieldShrine, "PlayerFieldOverlay", out _plyFieldMat);
            _oppFieldOverlay = CreateFieldCardOverlay(opponentFieldShrine, "OpponentFieldOverlay", out _oppFieldMat);
        }

        private Renderer CreateFieldCardOverlay(Transform shrine, string name, out Material mat)
        {
            mat = null;
            if (shrine == null || cardArtMat == null) return null;
            GameObject quad = GameObject.CreatePrimitive(PrimitiveType.Quad);
            quad.name = name;
            Destroy(quad.GetComponent<Collider>());
            quad.transform.SetParent(shrine, false);
            quad.transform.position = new Vector3(shrine.position.x, 0.16f, shrine.position.z);
            quad.transform.rotation = Quaternion.Euler(90f, 0f, 0f);
            quad.transform.localScale = new Vector3(0.84f, 0.84f, 1f);
            Renderer r = quad.GetComponent<Renderer>();
            mat = new Material(cardArtMat);
            r.sharedMaterial = mat;
            quad.SetActive(false);
            return r;
        }

        private void SubscribeAll()
        {
            if (wsClient != null)
            {
                wsClient.OnConnected += HandleWsConnected;
                wsClient.OnDisconnected += HandleWsDisconnected;
                wsClient.OnWelcome += HandleWelcome;
                wsClient.OnLobbyStats += HandleLobbyStats;
                wsClient.OnRoomCreated += HandleRoomCreated;
                wsClient.OnQueueStatus += HandleQueueStatus;
                wsClient.OnMatchStart += HandleMatchStart;
                wsClient.OnStateUpdate += HandleStateUpdate;
                wsClient.OnTurnTimerSync += HandleTimerSync;
                wsClient.OnPlayOptionsResult += HandlePlayOptions;
                wsClient.OnMatchClosed += HandleMatchClosed;
                wsClient.OnEmoteReceived += HandleEmoteReceived;
                wsClient.OnPvpReward += HandlePvpReward;
                wsClient.OnMidasPvpGold += HandleMidasPvpGold;
                wsClient.OnOpponentDisconnected += HandleOpponentDisconnected;
                wsClient.OnOpponentReconnected += HandleOpponentReconnected;
                wsClient.OnTutorialStep += HandleTutorialStep;
                wsClient.OnServerError += HandleServerError;
            }

            if (lobbyUI != null)
            {
                lobbyUI.OnStartBotMatchDeck += StartBotMatchWithDeck;
                lobbyUI.OnJoinQueueDeck += HandleLobbyJoinQueueDeck;
                lobbyUI.OnCreateRoomDeck += HandleLobbyCreateRoomDeck;
                lobbyUI.OnJoinRoomDeck += HandleLobbyJoinRoomDeck;
                lobbyUI.OnStartPveStage += StartPveStageMatch;
                lobbyUI.OnStartCardPractice += StartCardPracticeMatch;
                lobbyUI.OnStartTutorial += StartGuidedTutorialMatch;
                lobbyUI.OnReconnectClicked += HandleReconnectClicked;
                lobbyUI.OnAutoPickDefaultChanged += HandleLobbyAutoPickChanged;
                lobbyUI.OnHighFxChanged += HandleLobbyHighFxChanged;
                lobbyUI.OnBotTurnTimerChanged += HandleLobbyBotTurnTimerChanged;
                lobbyUI.OnServerModeChanged += HandleLobbyServerModeChanged;
            }
            if (authService != null)
                authService.OnAuthStateChanged += HandleAuthStateChanged;

            if (quickStartUI != null)
            {
                quickStartUI.OnStartBotMatch += StartBotMatch;
                quickStartUI.OnJoinQueue += HandleLobbyJoinQueue;
                quickStartUI.OnCreateRoom += HandleLobbyCreateRoom;
                quickStartUI.OnJoinRoom += HandleLobbyJoinRoom;
                quickStartUI.OnReconnectClicked += HandleReconnectClicked;
            }

            if (matchHUD != null)
            {
                matchHUD.OnManaColorPicked += PickTurnMana;
                matchHUD.OnGraveyardResourceClicked += HandleGraveyardResourceClicked;
                matchHUD.OnPrimaryActionClicked += TriggerPrimaryAction;
                matchHUD.OnAttackAllClicked += TriggerAttackAll;
                matchHUD.OnQuickEndTurnClicked += () => wsClient?.SendAction(new { type = "END_TURN", playerId = "player" });
                matchHUD.OnOpponentHeroClicked += HandleOpponentHeroClicked;
                matchHUD.OnPlayerHeroClicked += HandlePlayerHeroClicked;
                matchHUD.OnConcedeClicked += () => wsClient?.SendAction(new { type = "CONCEDE", playerId = "player" });
                matchHUD.OnAudioMuteClicked += HandleAudioMuteClicked;
                matchHUD.OnEmoteSelected += HandleHudEmoteSelected;
                matchHUD.OnTutorialNextClicked += HandleTutorialNextClicked;
                matchHUD.OnTutorialExitClicked += HandleTutorialExitClicked;
            }

            if (diegeticOverlay != null)
                diegeticOverlay.OnGraveyardClicked += HandleDiegeticGraveyardClicked;

            if (handUI != null)
            {
                handUI.ServerCardClicked += HandleHandCardClicked;
                handUI.ServerCardHovered += HandleHandCardHovered;
                handUI.ServerCardDragStarted += HandleHandCardBeginDrag;
                handUI.ServerCardDragged += HandleHandCardDragged;
                handUI.ServerCardDragEnded += HandleHandCardEndDrag;
                handUI.SelectionCancelled += ClearTargetMode;
            }

            if (choiceModals != null)
            {
                choiceModals.OnMulliganConfirmed += (replaceIds) =>
                    wsClient?.SendAction(new { type = "CONFIRM_MULLIGAN", playerId = "player", replaceInstanceIds = replaceIds });
                choiceModals.OnBoardKeepConfirmed += (ids) =>
                    wsClient?.SendAction(new { type = "RESOLVE_BOARD_KEEP_CHOICE", playerId = "player", instanceIds = ids });
                choiceModals.OnDrawHandConfirmed += (primaryId, ids) =>
                    wsClient?.SendAction(new { type = "RESOLVE_DRAW_HAND_CHOICE", playerId = "player", instanceId = primaryId, instanceIds = ids });
                choiceModals.OnRematchClicked += () => wsClient?.SendRematchRequest();
                choiceModals.OnLeaveMatchClicked += () => wsClient?.SendLeaveMatch();
            }
        }

        private void UnsubscribeAll()
        {
            if (wsClient != null)
            {
                wsClient.OnConnected -= HandleWsConnected;
                wsClient.OnDisconnected -= HandleWsDisconnected;
                wsClient.OnWelcome -= HandleWelcome;
                wsClient.OnLobbyStats -= HandleLobbyStats;
                wsClient.OnRoomCreated -= HandleRoomCreated;
                wsClient.OnQueueStatus -= HandleQueueStatus;
                wsClient.OnMatchStart -= HandleMatchStart;
                wsClient.OnStateUpdate -= HandleStateUpdate;
                wsClient.OnTurnTimerSync -= HandleTimerSync;
                wsClient.OnPlayOptionsResult -= HandlePlayOptions;
                wsClient.OnMatchClosed -= HandleMatchClosed;
                wsClient.OnEmoteReceived -= HandleEmoteReceived;
                wsClient.OnPvpReward -= HandlePvpReward;
                wsClient.OnMidasPvpGold -= HandleMidasPvpGold;
                wsClient.OnOpponentDisconnected -= HandleOpponentDisconnected;
                wsClient.OnOpponentReconnected -= HandleOpponentReconnected;
                wsClient.OnTutorialStep -= HandleTutorialStep;
                wsClient.OnServerError -= HandleServerError;
            }
            if (matchHUD != null)
            {
                matchHUD.OnEmoteSelected -= HandleHudEmoteSelected;
                matchHUD.OnTutorialNextClicked -= HandleTutorialNextClicked;
                matchHUD.OnTutorialExitClicked -= HandleTutorialExitClicked;
            }
            if (lobbyUI != null)
            {
                lobbyUI.OnStartBotMatchDeck -= StartBotMatchWithDeck;
                lobbyUI.OnJoinQueueDeck -= HandleLobbyJoinQueueDeck;
                lobbyUI.OnCreateRoomDeck -= HandleLobbyCreateRoomDeck;
                lobbyUI.OnJoinRoomDeck -= HandleLobbyJoinRoomDeck;
                lobbyUI.OnStartPveStage -= StartPveStageMatch;
                lobbyUI.OnStartCardPractice -= StartCardPracticeMatch;
                lobbyUI.OnStartTutorial -= StartGuidedTutorialMatch;
                lobbyUI.OnReconnectClicked -= HandleReconnectClicked;
                lobbyUI.OnAutoPickDefaultChanged -= HandleLobbyAutoPickChanged;
                lobbyUI.OnHighFxChanged -= HandleLobbyHighFxChanged;
                lobbyUI.OnBotTurnTimerChanged -= HandleLobbyBotTurnTimerChanged;
                lobbyUI.OnServerModeChanged -= HandleLobbyServerModeChanged;
            }
            if (authService != null)
                authService.OnAuthStateChanged -= HandleAuthStateChanged;
            if (quickStartUI != null)
            {
                quickStartUI.OnStartBotMatch -= StartBotMatch;
                quickStartUI.OnJoinQueue -= HandleLobbyJoinQueue;
                quickStartUI.OnCreateRoom -= HandleLobbyCreateRoom;
                quickStartUI.OnJoinRoom -= HandleLobbyJoinRoom;
                quickStartUI.OnReconnectClicked -= HandleReconnectClicked;
            }
            if (diegeticOverlay != null)
                diegeticOverlay.OnGraveyardClicked -= HandleDiegeticGraveyardClicked;
            if (handUI != null)
            {
                handUI.ServerCardClicked -= HandleHandCardClicked;
                handUI.ServerCardHovered -= HandleHandCardHovered;
                handUI.ServerCardDragStarted -= HandleHandCardBeginDrag;
                handUI.ServerCardDragged -= HandleHandCardDragged;
                handUI.ServerCardDragEnded -= HandleHandCardEndDrag;
                handUI.SelectionCancelled -= ClearTargetMode;
            }
        }

        private void HandleHudEmoteSelected(string text) => wsClient?.SendEmote(text);

        private void HandleEmoteReceived(ServerEnvelopeBase env)
        {
            if (env == null || string.IsNullOrEmpty(env.text)) return;
            matchHUD?.ShowEmoteBubble(env.from == "opponent", env.text);
        }

        private void HandlePvpReward(ServerEnvelopeBase env)
        {
            if (env == null) return;
            string streakNote = env.streak > 1 ? $" • ชนะต่อเนื่อง x{env.streak}" : "";
            string timeNote = env.timeBonus > 0 ? $" (+โบนัสเวลา {env.timeBonus})" : "";
            _pvpRewardBanner = $"★ รางวัล PvP: +{env.amount} ทอง{timeNote}{streakNote}";
            matchHUD?.ShowToast(_pvpRewardBanner, new Color(1f, 0.84f, 0.28f, 1f), 4.5f);
        }

        private void HandleMidasPvpGold(ServerEnvelopeBase env)
        {
            if (env == null) return;
            string msg = $"✦ สมบัติไมดาส PvP: +{env.amount} ทอง";
            _pvpRewardBanner = string.IsNullOrEmpty(_pvpRewardBanner) ? msg : $"{_pvpRewardBanner}  |  {msg}";
            matchHUD?.ShowToast(msg, new Color(1f, 0.90f, 0.42f, 1f), 4.5f);
        }

        private void HandleOpponentDisconnected(ServerEnvelopeBase env)
        {
            int sec = env?.graceSeconds ?? 45;
            matchHUD?.ShowToast($"⚠ คู่ต่อสู้หลุดการเชื่อมต่อ (รอเชื่อมต่อใหม่ {sec} วินาที)", new Color(1f, 0.56f, 0.28f, 1f), 5f);
        }

        private void HandleOpponentReconnected(ServerEnvelopeBase env)
        {
            string who = string.IsNullOrEmpty(env?.opponentName) ? _opponentName : env.opponentName;
            matchHUD?.ShowToast($"★ {who} เชื่อมต่อกลับเข้าสู่แมตช์แล้ว", new Color(0.42f, 0.96f, 0.62f, 1f), 3.5f);
        }

        private void HandleLobbyJoinQueue(string deckId) => wsClient?.SendQueueJoin(CurrentPlayerName, deckId);
        private void HandleLobbyCreateRoom(string deckId) => wsClient?.SendRoomCreate(CurrentPlayerName, deckId);
        private void HandleLobbyJoinRoom(string code, string deckId) => wsClient?.SendRoomJoin(code, CurrentPlayerName, deckId);
        private void HandleLobbyJoinQueueDeck(OnlineDeckSubmissionDto deck) => wsClient?.SendQueueJoin(CurrentPlayerName, deck);
        private void HandleLobbyCreateRoomDeck(OnlineDeckSubmissionDto deck) => wsClient?.SendRoomCreate(CurrentPlayerName, deck);
        private void HandleLobbyJoinRoomDeck(string code, OnlineDeckSubmissionDto deck) => wsClient?.SendRoomJoin(code, CurrentPlayerName, deck);
        private void HandleReconnectClicked() => wsClient?.Connect();
        private void HandleLobbyAutoPickChanged(bool enabled) => matchHUD?.SetAutoPickMana(enabled);
        private void HandleLobbyHighFxChanged(bool enabled) => matchHUD?.SetHighFx(enabled);
        private void HandleLobbyBotTurnTimerChanged(bool enabled) => _botTurnTimerEnabled = enabled;

        private void HandleLobbyServerModeChanged(bool useOnline)
        {
            if (_serverBootstrap == null)
                _serverBootstrap = FindAnyObjectByType<LocalServerBootstrap>(FindObjectsInactive.Include);
            _serverBootstrap?.SwitchServerMode(useOnline);
            if (wsClient != null)
            {
                authService?.ConfigureServerUrl(wsClient.HttpBaseUrl);
                lobbyUI?.SetServerModeVisuals(useOnline, wsClient.ServerUrl);
                lobbyUI?.SetConnectionStatus(false, useOnline ? "กำลังเชื่อมต่อ Render..." : "กำลังเริ่ม Server ในเครื่อง...", 0);
            }
        }

        private void HandleAuthStateChanged()
        {
            if (authService != null && wsClient != null)
                wsClient.SetAuthSession(authService.EffectiveDisplayName, authService.EffectivePlayerId, authService.IdToken);
            lobbyUI?.RefreshAccountVisuals();
        }

        private void HandleWsConnected()
        {
            lobbyUI?.SetConnectionStatus(true, "Connected", _lastOnlineCount);
            quickStartUI?.SetConnectionStatus(true, "Connected");
        }

        private void HandleWsDisconnected(string msg)
        {
            lobbyUI?.SetConnectionStatus(false, $"หลุดการเชื่อมต่อ: {msg}", 0);
            quickStartUI?.SetConnectionStatus(false, $"หลุดการเชื่อมต่อ: {msg}");
        }

        private void HandleWelcome(ServerEnvelopeBase env)
        {
            if (env == null) return;
            _lastOnlineCount = env.onlineCount;
            lobbyUI?.SetConnectionStatus(true, "Connected", _lastOnlineCount);

            if (_state == null && PlayerPrefs.HasKey(PvpSessionTokenPrefKey))
            {
                string savedToken = PlayerPrefs.GetString(PvpSessionTokenPrefKey, string.Empty);
                if (!string.IsNullOrEmpty(savedToken))
                    wsClient?.SendReconnect(savedToken);
            }
        }

        private void HandleLobbyStats(ServerEnvelopeBase env)
        {
            if (env == null) return;
            _lastOnlineCount = env.onlineCount;
            lobbyUI?.SetConnectionStatus(true, "Connected", _lastOnlineCount);
        }

        private void HandleRoomCreated(ServerEnvelopeBase env)
        {
            string msg = $"สร้างห้องสำเร็จ! รหัสห้อง: {env.roomCode} (รอคู่ต่อสู้เข้าห้อง...)";
            lobbyUI?.SetPvpStatus(msg);
            quickStartUI?.SetPvpStatus(msg);
        }

        private void HandleQueueStatus(ServerEnvelopeBase env)
        {
            _lastOnlineCount = env.onlineCount;
            lobbyUI?.SetConnectionStatus(true, "Connected", _lastOnlineCount);
            string msg = env.inQueue ? $"กำลังจับคู่... คิว #{env.position} (ออนไลน์ {env.onlineCount})" : "";
            lobbyUI?.SetPvpStatus(msg);
            quickStartUI?.SetPvpStatus(msg);
        }

        private void HandleServerError(string code, string message)
        {
            Debug.LogWarning($"[ArcaneServer] {code}: {message}");
            if (code == "INVALID_SESSION" || code == "MATCH_NOT_FOUND" || code == "RECONNECT_FAILED")
                PlayerPrefs.DeleteKey(PvpSessionTokenPrefKey);
            lobbyUI?.SetPvpStatus($"{code}: {message}");
            quickStartUI?.SetPvpStatus($"{code}: {message}");
            vfxManager?.SpawnFloatingText(new Vector3(0f, 0.8f, 0f), message, new Color(1f, 0.42f, 0.36f, 1f));
        }

        private void HandleAudioMuteClicked()
        {
            if (audioManager == null) return;
            bool muted = audioManager.ToggleMute();
            matchHUD?.SetAudioMuted(muted);
        }

        private void HandleDiegeticGraveyardClicked(bool isPlayer)
        {
            if (_state?.players == null || choiceModals == null) return;
            string key = isPlayer ? "player" : "ai";
            if (_state.players.TryGetValue(key, out ServerPlayerState ps))
                choiceModals.ShowGraveyard(isPlayer ? "สุสานของคุณ" : "สุสานคู่ต่อสู้", ps.graveyard);
        }

        private void HandleMatchClosed(ServerEnvelopeBase env)
        {
            PlayerPrefs.DeleteKey(PvpSessionTokenPrefKey);
            _state = null;
            _playOptions = null;
            _lastAutoSkippedCombatTurnKey = null;
            _recapEntries.Clear();
            _recapIds.Clear();
            _pvpRewardBanner = null;
            _activePveNpcId = null;
            _activePveGlobalStage = 0;
            _pendingPveNpcId = null;
            _pendingPveGlobalStage = 0;
            _activeTutorialLessonId = null;
            _tutorialCompleted = false;
            ClearAllBoardCards();
            ClearTargetMode();
            handUI?.ClearHand();
            choiceModals?.Hide();
            matchHUD?.HideTutorialOverlay();
            matchHUD?.SetVisible(false);
            diegeticOverlay?.SetVisible(false);
            dayNightUI?.SyncMatchTime("DAY", 0, false);
            lobbyCamera?.SetLobbyMode(true);
            audioManager?.PlayBgm("lobby");
            if (lobbyUI != null)
            {
                lobbyUI.Show();
                lobbyUI.RefreshPveCampaign();
                lobbyUI.SetPvpStatus($"ออกจากแมตช์ ({env.reason})");
                quickStartUI?.Hide();
            }
            else
            {
                quickStartUI?.Show();
                quickStartUI?.SetPvpStatus($"ออกจากแมตช์ ({env.reason})");
            }
        }

        private void HandleMatchStart(ServerEnvelopeBase env)
        {
            if (env?.state != null && string.IsNullOrEmpty(env.state.aiDifficulty) && !string.IsNullOrEmpty(env.sessionToken))
            {
                PlayerPrefs.SetString(PvpSessionTokenPrefKey, env.sessionToken);
                PlayerPrefs.Save();
            }
            else
            {
                PlayerPrefs.DeleteKey(PvpSessionTokenPrefKey);
            }

            _recapEntries.Clear();
            _recapIds.Clear();
            _pvpRewardBanner = null;
            _activeTutorialLessonId = null;
            _tutorialCompleted = false;
            matchHUD?.HideTutorialOverlay();

            bool isPveMatch = env?.state != null && (env.state.pveObjective != null || (env.state.pveNpcStage ?? 0) > 0);
            _activePveNpcId = isPveMatch ? _pendingPveNpcId : null;
            _activePveGlobalStage = isPveMatch
                ? ((env.state.pveNpcStage ?? 0) > 0 ? env.state.pveNpcStage.Value : _pendingPveGlobalStage)
                : 0;
            _pendingPveNpcId = null;
            _pendingPveGlobalStage = 0;

            _opponentName = string.IsNullOrEmpty(env.opponentName) ? "คู่ต่อสู้" : env.opponentName;
            _lastMulliganPromptedMatchId = null;
            _lastAutoPickedTurnKey = null;
            _lastAutoSkippedCombatTurnKey = null;
            _lastChoicePromptSignature = null;
            _lastGameOverMatchId = null;
            _recapEntries.Clear();
            _recapIds.Clear();
            _pvpRewardBanner = null;
            ClearAllBoardCards();
            ClearTargetMode();
            lobbyUI?.Hide();
            quickStartUI?.Hide();
            lobbyCamera?.SetLobbyMode(false);
            matchHUD?.ClearLog();
            ApplyServerState(env.state, env.events);
        }

        private void HandleStateUpdate(ServerEnvelopeBase env)
        {
            ApplyServerState(env.state, env.events);
        }

        private void HandleTimerSync(ServerEnvelopeBase env)
        {
            matchHUD?.SyncTimerOnly(env.clock);
        }

        private void HandlePlayOptions(ServerEnvelopeBase env)
        {
            _playOptions = env.options;
            if (_state != null)
            {
                RefreshLegalityOverlays();
                TryAutoSkipEmptyCombat();
            }
        }

        public void StartDefaultBotMatch() => StartBotMatch("white_deck", "red_deck", "hard");

        public void SetAutoPickMana(bool enabled) => matchHUD?.SetAutoPickMana(enabled);

        public void PickDefaultWhiteMana() => PickTurnMana("WHITE");

        public void QuickEndTurn() => wsClient?.SendAction(new { type = "END_TURN", playerId = "player" });

        public void DeclareFirstAttackerForShowcase()
        {
            if (_state == null || _state.phase != "PLAYING") return;
            if (_state.turnStep == "MAIN_1")
            {
                wsClient?.SendAction(new { type = "ENTER_COMBAT", playerId = "player" });
                return;
            }
            if (_state.turnStep == "DECLARE_ATTACKERS" && _playOptions?.attackableMinionIds != null && _playOptions.attackableMinionIds.Count > 0)
            {
                string id = _playOptions.attackableMinionIds[0];
                wsClient?.SendAction(new { type = "TOGGLE_ATTACKER", playerId = "player", instanceId = id });
            }
        }

        public bool PlayFirstPlayableCardForShowcase()
        {
            if (_state == null || _playOptions?.playableHand == null || !_state.players.TryGetValue("player", out ServerPlayerState ply))
                return false;

            for (int i = 0; i < _playOptions.playableHand.Count; i++)
            {
                PlayableHandOptionDto opt = _playOptions.playableHand[i];
                if (!opt.valid || opt.hasX || opt.castModes != null || opt.multiTargetGroups != null || opt.boardSlotPairs != null)
                    continue;

                if (opt.freeSlots != null && opt.freeSlots.Count > 0)
                {
                    SendPlayCard(opt.instanceId, slotIndex: opt.freeSlots[0]);
                    return true;
                }
                if (!opt.requiresTarget)
                {
                    SendPlayCard(opt.instanceId);
                    return true;
                }
            }
            return false;
        }

        private string CurrentPlayerName => authService != null ? authService.EffectiveDisplayName : "Player";

        public void StartBotMatch(string deckId, string aiDeckId, string diff) =>
            wsClient?.SendBotMatchStart(CurrentPlayerName, deckId, aiDeckId, diff, _botTurnTimerEnabled);

        public void StartBotMatchWithDeck(OnlineDeckSubmissionDto deck, string aiDeckId, string diff) =>
            wsClient?.SendBotMatchStart(CurrentPlayerName, deck, aiDeckId, diff, _botTurnTimerEnabled);

        public void StartPveStageMatch(string npcId, OnlineDeckSubmissionDto deck = null)
        {
            if (string.IsNullOrEmpty(npcId)) return;
            PveStageData stage = PveCampaignCatalog.GetStage(npcId);
            _pendingPveNpcId = npcId;
            _pendingPveGlobalStage = stage != null ? stage.globalStage : 0;
            wsClient?.SendPveMatchStart(CurrentPlayerName, npcId, deck ?? new OnlineDeckSubmissionDto { deckId = "white_deck" });
        }

        public void StartCardPracticeMatch(string cardId)
        {
            if (string.IsNullOrEmpty(cardId)) return;
            _pendingPveNpcId = null;
            _pendingPveGlobalStage = 0;
            wsClient?.SendCardPracticeStart(CurrentPlayerName, cardId);
        }

        public void StartGuidedTutorialMatch()
        {
            _pendingPveNpcId = null;
            _pendingPveGlobalStage = 0;
            wsClient?.SendTutorialStart(CurrentPlayerName);
        }

        private void HandleTutorialStep(ServerEnvelopeBase env)
        {
            if (env == null) return;
            _activeTutorialLessonId = env.lessonId;
            _tutorialCompleted = env.completed;
            matchHUD?.ShowTutorialStep(env);
        }

        private void HandleTutorialNextClicked()
        {
            if (_tutorialCompleted)
                wsClient?.SendLeaveMatch();
            else if (!string.IsNullOrEmpty(_activeTutorialLessonId))
                wsClient?.SendTutorialAdvance(_activeTutorialLessonId);
        }

        private void HandleTutorialExitClicked()
        {
            wsClient?.SendLeaveMatch();
        }

        public void ConfirmMulliganKeepAll()
        {
            choiceModals?.Hide();
            wsClient?.SendAction(new { type = "CONFIRM_MULLIGAN", playerId = "player", replaceInstanceIds = new List<string>() });
        }

        public void PickTurnMana(string color)
        {
            if (_state == null || _state.phase != "PLAYING" || _state.turnStep != "MANA_PICK") return;
            wsClient?.SendAction(new { type = "PICK_TURN_MANA", playerId = "player", color });
        }

        public void TriggerPrimaryAction()
        {
            if (_state == null || _state.phase != "PLAYING") return;
            ClearTargetMode();
            switch (_state.turnStep)
            {
                case "MAIN_1":
                    if (_playOptions?.attackableMinionIds == null || _playOptions.attackableMinionIds.Count == 0)
                        wsClient?.SendAction(new { type = "END_TURN", playerId = "player" });
                    else
                        wsClient?.SendAction(new { type = "ENTER_COMBAT", playerId = "player" });
                    break;
                case "DECLARE_ATTACKERS":
                    wsClient?.SendAction(new { type = "CONFIRM_ATTACKERS", playerId = "player" });
                    break;
                case "DECLARE_BLOCKERS":
                    wsClient?.SendAction(new { type = "CONFIRM_BLOCKERS", playerId = "player" });
                    break;
                case "COMBAT_TRICKS":
                    wsClient?.SendAction(new { type = "PASS_COMBAT_TRICKS", playerId = "player" });
                    break;
                case "MAIN_2":
                    wsClient?.SendAction(new { type = "END_TURN", playerId = "player" });
                    break;
            }
        }

        private void TryAutoSkipEmptyCombat()
        {
            if (_state == null || _playOptions == null) return;
            if (_state.phase != "PLAYING" || _state.activePlayer != "player" || _state.turnStep != "DECLARE_ATTACKERS") return;
            if (_state.pendingBoardKeepChoice != null || _state.pendingDrawHandChoice != null) return;
            if (_playOptions.actingSeat != "player") return;

            bool hasAttackable = _playOptions.attackableMinionIds != null && _playOptions.attackableMinionIds.Count > 0;
            bool hasDeclaredAttackers = _state.combat?.attackers != null && _state.combat.attackers.Count > 0;
            if (hasAttackable || hasDeclaredAttackers) return;

            string key = $"{_state.matchId}_{_state.turnNumber}";
            if (_lastAutoSkippedCombatTurnKey == key) return;
            _lastAutoSkippedCombatTurnKey = key;

            wsClient?.SendAction(new
            {
                type = "CONFIRM_ATTACKERS",
                playerId = "player",
                attackerInstanceIds = new List<string>()
            });
        }

        private void TriggerAttackAll()
        {
            if (_state == null || _playOptions?.attackableMinionIds == null || _playOptions.attackableMinionIds.Count == 0) return;
            ClearTargetMode();
            if (_state.turnStep == "MAIN_1")
                wsClient?.SendAction(new { type = "ENTER_COMBAT", playerId = "player" });
            wsClient?.SendAction(new
            {
                type = "CONFIRM_ATTACKERS",
                playerId = "player",
                attackerInstanceIds = _playOptions.attackableMinionIds
            });
        }

        private void ApplyServerState(ServerGameState nextState, List<GameEventDto> events)
        {
            if (nextState == null) return;

            if (_combatPlaybackRoutine != null)
            {
                StopCoroutine(_combatPlaybackRoutine);
                _combatPlaybackRoutine = null;
                _playbackCombatSnapshot = null;
                FlushPendingDyingViews();
            }
            _showcaseCombatOverride = null;

            ServerCombatState prevCombat = _state?.combat;
            _state = nextState;

            if (dayNightController != null)
                dayNightController.SetNightMode(nextState.timeOfDay == "NIGHT");

            dayNightUI?.SyncMatchTime(nextState.timeOfDay, nextState.dayNightTurnsElapsed, nextState.phase == "PLAYING");

            if (nextState.phase == "PLAYING")
                audioManager?.PlayBgm(nextState.timeOfDay == "NIGHT" ? "night" : "day");

            diegeticOverlay?.SyncState(nextState);

            bool hasStrikes = false;
            bool hasCombatSequence = false;
            if (events != null)
            {
                for (int i = 0; i < events.Count; i++)
                {
                    string t = events[i]?.type;
                    if (t == "COMBAT_STRIKE") hasStrikes = true;
                    if (t == "COMBAT_STRIKE" || t == "DAMAGE_DEALT" || t == "STATUS_TRIGGERED" || t == "MINION_DIED" || t == "POISON_LETHAL")
                        hasCombatSequence = true;
                }
            }

            List<string> removedIds = ReconcileBoard(nextState, deferDeaths: true, skipStatSync: hasStrikes);
            if (removedIds.Count > 0) hasCombatSequence = true;

            ReconcileFields(nextState);

            if (nextState.phase == "MULLIGAN")
            {
                handUI?.ClearHand();
                if (_lastMulliganPromptedMatchId != nextState.matchId &&
                    nextState.players.TryGetValue("player", out ServerPlayerState ply) && !ply.mulliganDone)
                {
                    _lastMulliganPromptedMatchId = nextState.matchId;
                    choiceModals?.ShowMulligan(ply.hand);
                }
            }
            else
            {
                if (choiceModals != null && choiceModals.ActiveModalKind == "MULLIGAN")
                    choiceModals.Hide();
            }

            if (events != null && events.Count > 0)
            {
                CollectRecapEntries(nextState, events);
                TriggerOpponentCardReveal(events);
                ReplayImmediateEventVfx(events);
                matchHUD?.AppendActionLogLines(events);
            }

            if (hasCombatSequence)
            {
                _combatPlaybackRoutine = StartCoroutine(CoPlayCombatSequence(events, prevCombat, removedIds));
            }
            else
            {
                RefreshLegalityOverlays();
            }

            CheckMandatoryModalsAndAutoPick(nextState);
        }

        private void RefreshLegalityOverlays()
        {
            if (_state == null) return;

            if (_state.phase != "MULLIGAN" && _state.players.TryGetValue("player", out ServerPlayerState ply))
            {
                var handCardIds = new Dictionary<string, string>();
                if (ply.hand != null)
                {
                    for (int i = 0; i < ply.hand.Count; i++)
                    {
                        var hc = ply.hand[i];
                        if (hc != null && !string.IsNullOrEmpty(hc.instanceId))
                            handCardIds[hc.instanceId] = hc.cardId;
                    }
                }

                var playableIds = new HashSet<string>();
                var arrowDragIds = new HashSet<string>();
                if (_playOptions?.playableHand != null)
                {
                    for (int i = 0; i < _playOptions.playableHand.Count; i++)
                    {
                        var opt = _playOptions.playableHand[i];
                        if (!opt.valid) continue;
                        playableIds.Add(opt.instanceId);

                        handCardIds.TryGetValue(opt.instanceId, out string cid);
                        EngineCardDefinition def = StreamingCardCatalog.GetCard(cid);
                        if (opt.requiresTarget || (def != null && def.IsCreature))
                            arrowDragIds.Add(opt.instanceId);
                    }
                }
                handUI?.SyncServerHand(ply.hand, playableIds, _pendingCardInstanceId);
                handUI?.SetArrowDragIds(arrowDragIds);
            }

            // Sync stats & combat highlights onto 3D board cards
            var attackableSet = new HashSet<string>(_playOptions?.attackableMinionIds ?? new List<string>());
            var combatForBadges = _showcaseCombatOverride ?? _playbackCombatSnapshot ?? _state.combat;
            var declaredAtk = new HashSet<string>(combatForBadges?.attackers ?? new List<string>());
            var declaredBlk = new HashSet<string>();
            var pairNumberById = new Dictionary<string, int>();
            var pairIsAttackerById = new Dictionary<string, bool>();

            if (combatForBadges?.attackers != null)
            {
                for (int a = 0; a < combatForBadges.attackers.Count; a++)
                {
                    string attId = combatForBadges.attackers[a];
                    int pairIdx = a + 1;
                    pairNumberById[attId] = pairIdx;
                    pairIsAttackerById[attId] = true;

                    if (combatForBadges.blockers != null && combatForBadges.blockers.TryGetValue(attId, out var blkList) && blkList != null)
                    {
                        for (int b = 0; b < blkList.Count; b++)
                        {
                            string blkId = blkList[b];
                            declaredBlk.Add(blkId);
                            pairNumberById[blkId] = pairIdx;
                            pairIsAttackerById[blkId] = false;
                        }
                    }
                }
            }

            var blockableSet = new HashSet<string>();
            if (_state.turnStep == "DECLARE_BLOCKERS" && _playOptions?.blockOptions != null)
            {
                foreach (string blkId in _playOptions.blockOptions.Keys)
                    blockableSet.Add(blkId);
            }

            var validAbilityIds = new HashSet<string>();
            if (_playOptions?.playableAbilities != null)
            {
                for (int i = 0; i < _playOptions.playableAbilities.Count; i++)
                {
                    var ab = _playOptions.playableAbilities[i];
                    if (ab != null && ab.valid && !string.IsNullOrEmpty(ab.instanceId))
                        validAbilityIds.Add(ab.instanceId);
                }
            }

            bool isPlayerCombatCheck = _state.phase == "PLAYING" && _state.activePlayer == "player" &&
                                       (_state.turnStep == "DECLARE_ATTACKERS" || _state.turnStep == "MAIN_1");

            foreach (var kv in _boardById)
            {
                BoardCard3DView card = kv.Value;
                if (card == null || card.ServerMinion == null) continue;
                ProjectedEffectiveStatsDto eff = null;
                _playOptions?.effectiveBoardStats?.TryGetValue(kv.Key, out eff);
                card.SyncFromServer(card.ServerMinion, eff);

                bool canAtk = attackableSet.Contains(kv.Key);
                bool isDeclAtk = declaredAtk.Contains(kv.Key);
                bool canBlk = blockableSet.Contains(kv.Key);
                bool isDeclBlk = declaredBlk.Contains(kv.Key);
                bool hasHaste = card.ServerMinion.keywords != null && card.ServerMinion.keywords.Contains("HASTE");
                bool isAsleep = (card.ServerMinion.statuses?.sleep ?? 0) > 0;
                bool showZzz = card.ServerMinion.summoningSickness && !hasHaste && !isAsleep;
                bool dimInactive = card.IsPlayerOwner && isPlayerCombatCheck && !canAtk && !isDeclAtk &&
                                   (_state.turnStep == "DECLARE_ATTACKERS" || card.ServerMinion.tapped);

                card.SetCombatFlags(canAtk, isDeclAtk, isDeclBlk, canBlk, dimInactive, showZzz);
                card.SetHasValidAbility(validAbilityIds.Contains(kv.Key));

                if (pairNumberById.TryGetValue(kv.Key, out int pNum))
                    card.SetCombatPairBadge(pNum, CombatLinksOverlay3D.GetPairColor(pNum), pairIsAttackerById[kv.Key]);
                else
                    card.SetCombatPairBadge(0, Color.clear, false);
            }

            matchHUD?.SyncState(_state, _playOptions, _opponentName);
        }

        private void CheckMandatoryModalsAndAutoPick(ServerGameState s)
        {
            if (s.phase == "GAME_OVER" && _lastGameOverMatchId != s.matchId)
            {
                _lastGameOverMatchId = s.matchId;
                PlayerPrefs.DeleteKey(PvpSessionTokenPrefKey);
                if (_activePveGlobalStage > 0 && s.winner == "PLAYER_WIN" && (s.pveObjective == null || s.pveObjective.status == "WON"))
                {
                    var pveRes = PveCampaignCatalog.RecordStageVictory(_activePveGlobalStage);
                    if (pveRes.advanced)
                    {
                        _pvpRewardBanner = pveRes.goldAwarded > 0
                            ? $"★ ผ่านด่านเนื้อเรื่องที่ {_activePveGlobalStage}/70! (+{pveRes.goldAwarded} ทองโบนัสจบบท)"
                            : $"★ ผ่านด่านเนื้อเรื่องที่ {_activePveGlobalStage}/70! (ปลดล็อกด่านถัดไป)";
                    }
                    else
                    {
                        _pvpRewardBanner = $"★ ชนะด่านเนื้อเรื่องที่ {_activePveGlobalStage}/70 (เล่นซ้ำ)";
                    }
                    lobbyUI?.RefreshPveCampaign();
                }
                MatchRecapSummary recap = MatchChoiceModalsUI.BuildMatchRecapSummary(_recapEntries);
                choiceModals?.ShowGameOver(s, recap, _pvpRewardBanner);
                return;
            }

            if (s.pendingBoardKeepChoice != null && s.pendingBoardKeepChoice.playerId == "player")
            {
                string sig = $"BK_{s.matchId}_{s.turnNumber}_{s.pendingBoardKeepChoice.sourceInstanceId}_{s.pendingBoardKeepChoice.outcome}";
                if (_lastChoicePromptSignature != sig)
                {
                    _lastChoicePromptSignature = sig;
                    choiceModals?.ShowBoardKeepChoice(s.pendingBoardKeepChoice, s);
                }
                return;
            }

            if (s.pendingDrawHandChoice != null && s.pendingDrawHandChoice.playerId == "player")
            {
                string sig = $"DH_{s.matchId}_{s.turnNumber}_{s.pendingDrawHandChoice.sourceInstanceId}_{s.pendingDrawHandChoice.destination}";
                if (_lastChoicePromptSignature != sig && s.players.TryGetValue("player", out ServerPlayerState ply))
                {
                    _lastChoicePromptSignature = sig;
                    choiceModals?.ShowDrawHandChoice(s.pendingDrawHandChoice, ply.hand);
                }
                return;
            }

            if (choiceModals != null && (choiceModals.ActiveModalKind == "BOARD_KEEP" || choiceModals.ActiveModalKind == "DRAW_HAND"))
                choiceModals.Hide();

            if (matchHUD != null && matchHUD.AutoPickMana && s.phase == "PLAYING" &&
                s.turnStep == "MANA_PICK" && s.activePlayer == "player" &&
                s.players.TryGetValue("player", out ServerPlayerState p) && !p.manaPickedThisTurn)
            {
                string key = $"{s.matchId}_{s.turnNumber}";
                if (_lastAutoPickedTurnKey != key)
                {
                    _lastAutoPickedTurnKey = key;
                    string color = (p.deckColors != null && p.deckColors.Count > 0)
                        ? p.deckColors[0]
                        : (p.hero?.color ?? "WHITE");
                    PickTurnMana(color);
                }
            }
        }

        private List<string> ReconcileBoard(ServerGameState state, bool deferDeaths, bool skipStatSync)
        {
            var alive = new HashSet<string>();

            void SyncSide(List<ServerMinionInstance> boardList, ArenaSlotView[] slots)
            {
                if (boardList == null) return;
                for (int i = 0; i < boardList.Count && i < 7; i++)
                {
                    ServerMinionInstance m = boardList[i];
                    if (m == null || slots[i] == null) continue;
                    alive.Add(m.instanceId);

                    if (_boardById.TryGetValue(m.instanceId, out BoardCard3DView existing) && existing != null)
                    {
                        existing.MoveRestPosition(slots[i].transform.position);
                        if (!skipStatSync)
                        {
                            ProjectedEffectiveStatsDto eff = null;
                            _playOptions?.effectiveBoardStats?.TryGetValue(m.instanceId, out eff);
                            existing.SyncFromServer(m, eff);
                        }
                    }
                    else
                    {
                        BoardCard3DView created = BoardCard3DView.CreateFromServer(
                            m, slots[i].transform.position, _boardCardsRoot, cardFrameMat, cardArtMat, cardAuraMat);
                        created.PlaySummonDrop();
                        _boardById[m.instanceId] = created;
                    }
                }
            }

            if (state.players.TryGetValue("player", out ServerPlayerState ply)) SyncSide(ply.board, _playerSlots);
            if (state.players.TryGetValue("ai", out ServerPlayerState ai)) SyncSide(ai.board, _opponentSlots);

            var removed = new List<string>();
            foreach (var kv in _boardById)
            {
                if (!alive.Contains(kv.Key))
                    removed.Add(kv.Key);
            }

            for (int i = 0; i < removed.Count; i++)
            {
                string deadId = removed[i];
                if (_boardById.TryGetValue(deadId, out BoardCard3DView deadView) && deadView != null)
                {
                    if (deferDeaths)
                    {
                        Collider col = deadView.GetComponent<Collider>();
                        if (col != null) col.enabled = false;
                        _dyingViews[deadId] = deadView;
                    }
                    else
                    {
                        Destroy(deadView.gameObject);
                    }
                }
                _boardById.Remove(deadId);
            }

            return removed;
        }

        private void SyncAllLiveServerMinionRefs()
        {
            if (_state?.players == null) return;
            void UpdateSide(List<ServerMinionInstance> boardList)
            {
                if (boardList == null) return;
                for (int i = 0; i < boardList.Count; i++)
                {
                    ServerMinionInstance m = boardList[i];
                    if (m != null && _boardById.TryGetValue(m.instanceId, out var view) && view != null)
                    {
                        ProjectedEffectiveStatsDto eff = null;
                        _playOptions?.effectiveBoardStats?.TryGetValue(m.instanceId, out eff);
                        view.SyncFromServer(m, eff);
                    }
                }
            }
            if (_state.players.TryGetValue("player", out var ply)) UpdateSide(ply.board);
            if (_state.players.TryGetValue("ai", out var ai)) UpdateSide(ai.board);
        }

        private void FlushPendingDyingViews()
        {
            if (_dyingViews.Count == 0) return;
            var ids = new List<string>(_dyingViews.Keys);
            for (int i = 0; i < ids.Count; i++)
            {
                string id = ids[i];
                if (_dyingViews.TryGetValue(id, out var view) && view != null && !view.IsDying)
                {
                    string capturedId = id;
                    Vector3 pos = view.RestPosition;
                    string cardId = view.CardId;
                    view.PlayLethalDeathSequence(
                        () => vfxManager?.PlayCardDestroyVFX(pos, Color.white),
                        () => _dyingViews.Remove(capturedId));
                }
            }
            SyncAllLiveServerMinionRefs();
        }

        private void ReconcileFields(ServerGameState state)
        {
            ApplyFieldOverlay(_plyFieldOverlay, _plyFieldMat, state.players.TryGetValue("player", out var ply) ? ply.field : null);
            ApplyFieldOverlay(_oppFieldOverlay, _oppFieldMat, state.players.TryGetValue("ai", out var ai) ? ai.field : null);
        }

        private static void ApplyFieldOverlay(Renderer rend, Material mat, ServerFieldInstance field)
        {
            if (rend == null || mat == null) return;
            if (field == null) { rend.gameObject.SetActive(false); return; }
            Texture2D tex = StreamingCardCatalog.GetCardArtTexture(field.cardId);
            if (tex != null)
            {
                mat.SetTexture("_BaseMap", tex);
                mat.SetColor("_BaseColor", Color.white);
            }
            rend.gameObject.SetActive(true);
        }

        private void ReplayImmediateEventVfx(List<GameEventDto> events)
        {
            if (events == null || vfxManager == null || (matchHUD != null && !matchHUD.HighFx)) return;

            for (int i = 0; i < events.Count; i++)
            {
                GameEventDto ev = events[i];
                if (ev == null) continue;

                switch (ev.type)
                {
                    case "MINION_SUMMONED":
                    {
                        Vector3 pos = GetSlotPosition(ev.ownerId ?? ev.playerId, ev.slotIndex);
                        EngineCardDefinition def = StreamingCardCatalog.GetCard(ev.cardId);
                        Color col = def != null ? def.GetAccentColor() : Color.cyan;
                        bool isLeg = def != null && def.IsLegendary;
                        vfxManager.PlaySummonVFX(pos, col, isLeg);
                        audioManager?.PlaySfx("play");
                        audioManager?.PlayCardVoiceIfAvailable("summon", ev.cardId);
                        OnMatchVfxEvent?.Invoke(ev, pos);
                        break;
                    }
                    case "SPELL_CAST":
                    {
                        Vector3 pos = ResolveTargetPosition(ev.target, ev.targetId, ev.playerId);
                        EngineCardDefinition def = StreamingCardCatalog.GetCard(ev.cardId);
                        audioManager?.PlayColorCast(def != null ? def.color : "COLORLESS");
                        audioManager?.PlayCardVoiceIfAvailable("cast", ev.cardId);
                        OnMatchVfxEvent?.Invoke(ev, pos);
                        break;
                    }
                    case "TURN_MANA_PICKED":
                        audioManager?.PlaySfx("mana");
                        break;
                    case "ATTACK_DECLARED":
                    case "ATTACKERS_CONFIRMED":
                        audioManager?.PlaySfx("turn");
                        break;
                    case "BLOCKERS_CONFIRMED":
                        audioManager?.PlaySfx("play");
                        break;
                    case "HEAL_APPLIED":
                    case "HEALING_DONE":
                    {
                        Vector3 pos = ResolveTargetPosition(ev.target, ev.targetId, ev.playerId);
                        vfxManager.PlayHealBuffVFX(pos);
                        vfxManager.SpawnFloatingText(pos + Vector3.up * 0.55f, $"+{ev.amount}", new Color(0.34f, 0.98f, 0.56f, 1f));
                        audioManager?.PlaySfx("heal");
                        break;
                    }
                    case "STATUS_APPLIED":
                    {
                        Vector3 pos = ResolveTargetPosition(ev.target, ev.targetId, ev.sourcePlayerId ?? ev.playerId);
                        GetStatusPopupStyle(ev.status, ev.amount, out string lbl, out Color col);
                        vfxManager.SpawnFloatingText(pos + Vector3.up * 0.64f, lbl, col);
                        break;
                    }
                    case "STATUS_EVOLVED":
                    {
                        Vector3 pos = ResolveTargetPosition(ev.target, ev.targetId, ev.playerId);
                        string lbl = ev.toStatus == "combustion" ? "▲ ระเบิดเพลิง!" : "✕ ฉีกขาด!";
                        Color col = ev.toStatus == "combustion" ? new Color(1f, 0.55f, 0.16f, 1f) : new Color(1f, 0.28f, 0.42f, 1f);
                        vfxManager.SpawnFloatingText(pos + Vector3.up * 0.72f, lbl, col);
                        break;
                    }
                    case "MINION_BUFFED":
                    {
                        Vector3 pos = ResolveTargetPosition(ev.target, ev.targetInstanceId ?? ev.targetId, ev.playerId);
                        vfxManager.PlayHealBuffVFX(pos);
                        break;
                    }
                    case "GAME_OVER":
                        audioManager?.PlaySfx(ev.winner == "PLAYER_WIN" ? "victory" : "defeat");
                        break;
                }
            }
        }

        private IEnumerator CoPlayCombatSequence(
            List<GameEventDto> events,
            ServerCombatState prevCombat,
            List<string> removedIds)
        {
            _playbackCombatSnapshot = prevCombat;

            var strikes = new List<GameEventDto>();
            var damages = new List<GameEventDto>();
            var statusTicks = new List<GameEventDto>();
            var matchedDamageIndices = new HashSet<int>();
            var deathEventsById = new Dictionary<string, GameEventDto>();

            if (events != null)
            {
                for (int i = 0; i < events.Count; i++)
                {
                    GameEventDto ev = events[i];
                    if (ev == null) continue;
                    if (ev.type == "COMBAT_STRIKE") strikes.Add(ev);
                    else if (ev.type == "DAMAGE_DEALT") damages.Add(ev);
                    else if (ev.type == "STATUS_TRIGGERED") statusTicks.Add(ev);
                    else if ((ev.type == "MINION_DIED" || ev.type == "POISON_LETHAL") && !string.IsNullOrEmpty(ev.instanceId))
                        deathEventsById[ev.instanceId] = ev;
                }
            }

            // 1. Sequential Combat Strikes so both players see who hits whom & damage numbers
            for (int s = 0; s < strikes.Count; s++)
            {
                GameEventDto strike = strikes[s];
                string attackerId = strike.attackerInstanceId ?? strike.attackerId;
                TryGetAnyBoardView(attackerId, out BoardCard3DView attackerView);

                string targetMinionId = strike.target?.kind == "MINION" ? strike.target.instanceId : (strike.targetInstanceId ?? strike.targetId);
                TryGetAnyBoardView(targetMinionId, out BoardCard3DView targetView);
                Vector3 targetPos = ResolveTargetPosition(strike.target, targetMinionId, strike.target?.playerId);

                // Match corresponding DAMAGE_DEALT for exact remainingHp
                int dealtDmg = strike.amount;
                int remHp = -1;
                for (int d = 0; d < damages.Count; d++)
                {
                    if (matchedDamageIndices.Contains(d)) continue;
                    GameEventDto dmgEv = damages[d];
                    if (dmgEv.sourceInstanceId == attackerId && IsSameTarget(dmgEv.target, strike.target))
                    {
                        matchedDamageIndices.Add(d);
                        dealtDmg = dmgEv.amount > 0 ? dmgEv.amount : dealtDmg;
                        remHp = dmgEv.remainingHp;
                        break;
                    }
                }

                if (strike.step == "FIRST_STRIKE" && attackerView != null)
                    vfxManager?.SpawnFloatingText(attackerView.RestPosition + Vector3.up * 0.78f, "⚡ ตีก่อน!", new Color(1f, 0.86f, 0.26f, 1f));
                if (strike.isTrampleOverflow)
                    vfxManager?.SpawnFloatingText(targetPos + Vector3.up * 0.82f, "» ทะลุ!", new Color(1f, 0.54f, 0.20f, 1f));

                bool impactDone = false;
                void OnImpact()
                {
                    if (impactDone) return;
                    impactDone = true;
                    Color slashCol = strike.step == "FIRST_STRIKE"
                        ? new Color(1.0f, 0.78f, 0.22f, 1f)
                        : new Color(1.0f, 0.34f, 0.24f, 1f);
                    vfxManager?.PlayCombatImpactVFX(targetPos, slashCol);
                    vfxManager?.SpawnFloatingText(targetPos + Vector3.up * 0.56f, $"-{dealtDmg}", new Color(1f, 0.30f, 0.24f, 1f));
                    audioManager?.PlayColorStrike("RED");
                    if (targetView != null)
                    {
                        targetView.PlayHitShake();
                        if (remHp >= 0) targetView.ApplyVisualDamagePreview(remHp);
                    }
                    OnMatchVfxEvent?.Invoke(strike, targetPos);
                }

                if (attackerView != null && attackerView.gameObject.activeInHierarchy)
                {
                    attackerView.PlayAttackLunge(targetPos, OnImpact);
                    yield return new WaitForSeconds(0.32f);
                }
                else
                {
                    OnImpact();
                    yield return new WaitForSeconds(0.22f);
                }
            }

            // 2. Any non-strike damage events (spells, thorns, etc.) & Status damage ticks (Burn/Bleed)
            bool playedExtraImpact = false;
            for (int d = 0; d < damages.Count; d++)
            {
                if (matchedDamageIndices.Contains(d)) continue;
                GameEventDto dmgEv = damages[d];
                int dmgVal = dmgEv.amount > 0 ? dmgEv.amount : dmgEv.damage;
                string tMinionId = dmgEv.target?.kind == "MINION" ? dmgEv.target.instanceId : (dmgEv.targetInstanceId ?? dmgEv.targetId);
                TryGetAnyBoardView(tMinionId, out BoardCard3DView victim);
                Vector3 pos = ResolveTargetPosition(dmgEv.target, tMinionId, dmgEv.playerId);

                vfxManager?.PlayCombatImpactVFX(pos, new Color(1f, 0.38f, 0.24f, 1f));
                vfxManager?.SpawnFloatingText(pos + Vector3.up * 0.58f, $"-{dmgVal}", new Color(1f, 0.32f, 0.26f, 1f));
                audioManager?.PlayColorStrike("RED");
                if (victim != null)
                {
                    victim.PlayHitShake();
                    victim.ApplyVisualDamagePreview(dmgEv.remainingHp);
                }
                playedExtraImpact = true;
            }

            for (int t = 0; t < statusTicks.Count; t++)
            {
                GameEventDto stEv = statusTicks[t];
                string tMinionId = stEv.target?.kind == "MINION" ? stEv.target.instanceId : stEv.targetId;
                TryGetAnyBoardView(tMinionId, out BoardCard3DView victim);
                Vector3 pos = ResolveTargetPosition(stEv.target, tMinionId, stEv.playerId);
                Color stCol = stEv.status == "burn" ? new Color(1f, 0.56f, 0.16f, 1f) : new Color(0.96f, 0.22f, 0.28f, 1f);
                vfxManager?.SpawnFloatingText(pos + Vector3.up * 0.62f, $"-{stEv.amount} ({stEv.status})", stCol);
                if (victim != null)
                {
                    victim.PlayHitShake();
                    victim.ApplyVisualDamagePreview(stEv.remainingHp);
                }
                playedExtraImpact = true;
            }

            if (playedExtraImpact)
                yield return new WaitForSeconds(0.24f);

            // Sync surviving board stats now that combat hits landed
            SyncAllLiveServerMinionRefs();

            // 3. Visible Hit-Stop & Non-Instant Lethal Death Pacing
            bool anyDeaths = (removedIds != null && removedIds.Count > 0) || _dyingViews.Count > 0;
            if (anyDeaths)
            {
                if (strikes.Count > 0 || playedExtraImpact)
                    yield return new WaitForSeconds(0.20f);

                _playbackCombatSnapshot = null;

                var dyingKeys = new List<string>(_dyingViews.Keys);
                for (int i = 0; i < dyingKeys.Count; i++)
                {
                    string id = dyingKeys[i];
                    if (!_dyingViews.TryGetValue(id, out BoardCard3DView deadView) || deadView == null)
                    {
                        _dyingViews.Remove(id);
                        continue;
                    }
                    if (deadView.IsDying) continue;

                    string capturedId = id;
                    Vector3 pos = deadView.RestPosition;
                    string cardId = deadView.CardId;
                    EngineCardDefinition def = StreamingCardCatalog.GetCard(cardId);
                    Color shatterCol = def != null ? def.GetAccentColor() : Color.white;

                    if (deathEventsById.TryGetValue(capturedId, out var dEv) && dEv.type == "POISON_LETHAL")
                        vfxManager?.SpawnFloatingText(pos + Vector3.up * 0.72f, "☠ พิษสังหาร!", new Color(0.36f, 1f, 0.44f, 1f));

                    deadView.PlayLethalDeathSequence(
                        () =>
                        {
                            vfxManager?.PlayCardDestroyVFX(pos, shatterCol);
                            audioManager?.PlayCardVoiceIfAvailable("final", cardId);
                        },
                        () => _dyingViews.Remove(capturedId));
                }
            }
            else
            {
                _playbackCombatSnapshot = null;
            }

            RefreshLegalityOverlays();
            _combatPlaybackRoutine = null;
        }

        private bool TryGetAnyBoardView(string instanceId, out BoardCard3DView view)
        {
            if (!string.IsNullOrEmpty(instanceId))
            {
                if (_boardById.TryGetValue(instanceId, out view) && view != null) return true;
                if (_dyingViews.TryGetValue(instanceId, out view) && view != null) return true;
            }
            view = null;
            return false;
        }

        private static bool IsSameTarget(TargetRefDto a, TargetRefDto b)
        {
            if (a == null || b == null || a.kind != b.kind) return false;
            return a.kind == "HERO" ? a.playerId == b.playerId : a.instanceId == b.instanceId;
        }

        private static void GetStatusPopupStyle(string status, int amount, out string label, out Color color)
        {
            switch (status)
            {
                case "freeze":
                    label = "❄ แช่แข็ง!"; color = new Color(0.46f, 0.92f, 1f, 1f); return;
                case "sleep":
                    label = "Zzz หลับ!"; color = new Color(0.76f, 0.58f, 1f, 1f); return;
                case "bleeding":
                    label = $"♦ เลือดไหล +{amount}"; color = new Color(1f, 0.34f, 0.38f, 1f); return;
                case "laceration":
                    label = $"✕ ฉีกขาด +{amount}"; color = new Color(1f, 0.24f, 0.52f, 1f); return;
                case "burn":
                    label = $"▲ เผา +{amount}"; color = new Color(1f, 0.62f, 0.16f, 1f); return;
                case "poison":
                    label = $"☠ พิษ +{amount}"; color = new Color(0.42f, 1f, 0.48f, 1f); return;
                case "wet":
                    label = $"~ เปียก +{amount}"; color = new Color(0.36f, 0.80f, 1f, 1f); return;
                case "vulnerable":
                    label = "! เปราะบาง"; color = new Color(1f, 0.86f, 0.32f, 1f); return;
                case "weakened":
                    label = $"▼ อ่อนแรง +{amount}"; color = new Color(0.78f, 0.84f, 0.94f, 1f); return;
                default:
                    label = $"{status} +{amount}"; color = Color.white; return;
            }
        }

        private Vector3 GetSlotPosition(string ownerId, int slotIndex)
        {
            if (slotIndex >= 0 && slotIndex < 7)
            {
                ArenaSlotView slot = ownerId == "ai" ? _opponentSlots[slotIndex] : _playerSlots[slotIndex];
                if (slot != null) return slot.transform.position;
            }
            return ownerId == "ai" ? new Vector3(0f, 0.2f, 1.25f) : new Vector3(0f, 0.2f, -1.25f);
        }

        private Vector3 ResolveTargetPosition(TargetRefDto target, string targetId, string fallbackPlayerId)
        {
            if (TryGetAnyBoardView(targetId, out var bv))
                return bv.RestPosition;
            if (target != null)
            {
                if (target.kind == "MINION" && TryGetAnyBoardView(target.instanceId, out var view))
                    return view.RestPosition;
                if (target.kind == "HERO")
                    return target.playerId == "ai" ? new Vector3(0f, 0.45f, 4.15f) : new Vector3(0f, 0.45f, -4.15f);
            }
            return fallbackPlayerId == "ai" ? new Vector3(0f, 0.45f, 4.15f) : new Vector3(0f, 0.45f, -4.15f);
        }

        private void Update()
        {
            if (combatLinks != null)
            {
                var activeCombat = _showcaseCombatOverride ?? _playbackCombatSnapshot ?? _state?.combat;
                combatLinks.SyncCombat(
                    activeCombat,
                    _boardById,
                    new Vector3(0f, 0.45f, 3.85f),
                    new Vector3(0f, 0.45f, -3.85f),
                    _dyingViews);
            }

            if (_state == null || _state.phase != "PLAYING" || mainCamera == null)
            {
                targetingArc?.Hide();
                return;
            }

            Mouse mouse = Mouse.current;
            if (mouse == null) return;
            Vector2 mousePos = mouse.position.ReadValue();

            if (mouse.rightButton.wasPressedThisFrame && _targetMode != PendingTargetMode.None)
            {
                ClearTargetMode();
                return;
            }

            UpdateBoardHover(mousePos);
            UpdateTargetingArcVisual(mousePos);

            if (choiceModals != null && choiceModals.IsOpen) return;

            bool overUi = EventSystem.current != null && EventSystem.current.IsPointerOverGameObject();
            if (!_isDraggingHandCard && !overUi)
            {
                if (mouse.leftButton.wasPressedThisFrame) HandleBoardLeftClick();
                else if (mouse.rightButton.wasPressedThisFrame) HandleBoardRightClick();
            }
        }

        private void UpdateBoardHover(Vector2 mousePos)
        {
            BoardCard3DView nextCard = null;
            ArenaSlotView nextSlot = null;

            bool overUi = EventSystem.current != null && EventSystem.current.IsPointerOverGameObject();
            if (!overUi || _isDraggingHandCard)
            {
                Ray ray = mainCamera.ScreenPointToRay(mousePos);
                if (Physics.Raycast(ray, out RaycastHit hit, 120f))
                {
                    nextCard = hit.collider.GetComponentInParent<BoardCard3DView>();
                    nextSlot = hit.collider.GetComponentInParent<ArenaSlotView>();
                }
            }

            if (_hoveredCard != nextCard)
            {
                if (_hoveredCard != null) _hoveredCard.SetHover(false);
                _hoveredCard = nextCard;
                if (_hoveredCard != null)
                {
                    _hoveredCard.SetHover(true);
                    ProjectedEffectiveStatsDto eff = null;
                    _playOptions?.effectiveBoardStats?.TryGetValue(_hoveredCard.InstanceId, out eff);
                    matchHUD?.ShowHoverPreview(_hoveredCard.CardId, _hoveredCard.ServerMinion, eff);
                }
                else if (_hoveredHandCard == null)
                {
                    matchHUD?.HideHoverPreview();
                }
            }

            if (_hoveredSlot != nextSlot)
            {
                if (_hoveredSlot != null) _hoveredSlot.SetHovered(false);
                _hoveredSlot = nextSlot;
                if (_hoveredSlot != null) _hoveredSlot.SetHovered(true);
            }
        }

        private void UpdateTargetingArcVisual(Vector2 mousePos)
        {
            if (targetingArc == null) return;
            if (_targetMode == PendingTargetMode.None) { targetingArc.Hide(); return; }

            Vector3 startWorld = new Vector3(0f, 0.25f, -3.5f);
            if (_targetMode == PendingTargetMode.SelectBlockerTarget && !string.IsNullOrEmpty(_selectedBlockerId) &&
                _boardById.TryGetValue(_selectedBlockerId, out var blocker) && blocker != null)
            {
                startWorld = blocker.RestPosition;
            }
            else if (_targetMode == PendingTargetMode.AbilityTarget && _pendingAbility != null)
            {
                if (_boardById.TryGetValue(_pendingAbility.instanceId, out var abSource) && abSource != null)
                    startWorld = abSource.RestPosition;
                else if (_pendingAbility.sourceKind == "FIELD" && playerFieldShrine != null)
                    startWorld = playerFieldShrine.position;
            }
            else if (_targetMode == PendingTargetMode.SpellOrCardTarget)
            {
                if (_pendingSummonSlotIndex.HasValue &&
                    _pendingSummonSlotIndex.Value >= 0 &&
                    _pendingSummonSlotIndex.Value < _playerSlots.Length &&
                    _playerSlots[_pendingSummonSlotIndex.Value] != null)
                {
                    startWorld = _playerSlots[_pendingSummonSlotIndex.Value].transform.position;
                }
                else if (handUI != null && !string.IsNullOrEmpty(_pendingCardInstanceId) &&
                         handUI.TryGetCardTopScreenPosition(_pendingCardInstanceId, out Vector2 topSp))
                {
                    startWorld = ScreenPointToBoardPoint(topSp);
                }
            }

            EngineCardDefinition pendingDef = _targetMode == PendingTargetMode.SpellOrCardTarget && !string.IsNullOrEmpty(_pendingCardInstanceId)
                ? StreamingCardCatalog.GetCard(FindHandCardId(_pendingCardInstanceId))
                : null;
            bool selectingSummonSlot = _targetMode == PendingTargetMode.SpellOrCardTarget &&
                                       !_pendingSummonSlotIndex.HasValue &&
                                       pendingDef != null && pendingDef.IsCreature;

            Vector3 endWorld = ScreenPointToBoardPoint(mousePos);
            bool lockedOnTarget = false;

            if (!selectingSummonSlot && matchHUD != null && _pendingValidTargets != null)
            {
                if (matchHUD.IsScreenPointOverOpponentHero(mousePos))
                {
                    TargetRefDto hr = new TargetRefDto { kind = "HERO", playerId = "ai" };
                    if (IsValidTargetInList(hr, _pendingValidTargets))
                    {
                        lockedOnTarget = true;
                        endWorld = ResolveTargetPosition(hr, null, "ai");
                    }
                }
                else if (matchHUD.IsScreenPointOverPlayerHero(mousePos))
                {
                    TargetRefDto hr = new TargetRefDto { kind = "HERO", playerId = "player" };
                    if (IsValidTargetInList(hr, _pendingValidTargets))
                    {
                        lockedOnTarget = true;
                        endWorld = ResolveTargetPosition(hr, null, "player");
                    }
                }
            }

            if (!lockedOnTarget && _hoveredCard != null)
            {
                endWorld = _hoveredCard.RestPosition;
                if (_targetMode == PendingTargetMode.SelectBlockerTarget)
                {
                    lockedOnTarget = !_hoveredCard.IsPlayerOwner &&
                                     !string.IsNullOrEmpty(_selectedBlockerId) &&
                                     _playOptions?.blockOptions != null &&
                                     _playOptions.blockOptions.TryGetValue(_selectedBlockerId, out var attackers) &&
                                     attackers != null && attackers.Contains(_hoveredCard.InstanceId);
                }
                else if (!selectingSummonSlot)
                {
                    TargetRefDto tr = new TargetRefDto { kind = "MINION", instanceId = _hoveredCard.InstanceId };
                    lockedOnTarget = IsValidTargetInList(tr, _pendingValidTargets);
                }
            }
            else if (!lockedOnTarget && _hoveredSlot != null)
            {
                endWorld = _hoveredSlot.transform.position;
                if (selectingSummonSlot && _hoveredSlot.IsPlayerSide)
                {
                    PlayableHandOptionDto opt = FindPlayOption(_pendingCardInstanceId);
                    lockedOnTarget = opt != null && opt.freeSlots != null && opt.freeSlots.Contains(_hoveredSlot.SlotIndex);
                }
            }

            Color col = _targetMode == PendingTargetMode.SelectBlockerTarget
                ? new Color(0.28f, 0.86f, 1f, 1f)
                : new Color(1f, 0.80f, 0.24f, 1f);
            targetingArc.ShowArc(startWorld, endWorld, col, lockedOnTarget);
        }

        private Vector3 ScreenPointToBoardPoint(Vector2 screenPos)
        {
            Ray ray = mainCamera.ScreenPointToRay(screenPos);
            Plane p = new Plane(Vector3.up, new Vector3(0f, 0.05f, 0f));
            return p.Raycast(ray, out float enter) ? ray.GetPoint(enter) : Vector3.zero;
        }

        private void HandleHandCardHovered(ServerCardInstance card, bool entered)
        {
            if (entered && card != null)
            {
                _hoveredHandCard = card;
                matchHUD?.ShowHoverPreview(card.cardId);
            }
            else if (!entered && _hoveredHandCard == card)
            {
                _hoveredHandCard = null;
                if (_hoveredCard == null) matchHUD?.HideHoverPreview();
            }
        }

        private void HandleHandCardClicked(ServerCardInstance card)
        {
            if (card == null) return;
            if (_pendingCardInstanceId == card.instanceId && _targetMode == PendingTargetMode.SpellOrCardTarget)
            {
                ClearTargetMode();
                return;
            }
            BeginHandCardFlow(card, false, Vector2.zero);
        }

        private void HandleHandCardBeginDrag(ServerCardInstance card, Vector2 screenPos)
        {
            if (card == null) return;
            _isDraggingHandCard = true;
            BeginHandCardFlow(card, true, screenPos);
        }

        private void HandleHandCardDragged(ServerCardInstance card, Vector2 screenPos)
        {
            UpdateBoardHover(screenPos);
        }

        private void HandleHandCardEndDrag(ServerCardInstance card, Vector2 screenPos)
        {
            _isDraggingHandCard = false;
            if (card == null || _state == null) { ClearTargetMode(); return; }
            PlayableHandOptionDto opt = FindPlayOption(card.instanceId);
            if (opt == null || !opt.valid) { ClearTargetMode(); return; }

            bool hasModalFlow = (opt.emberGraveFuel != null && opt.emberGraveFuel.Count > 0) ||
                                opt.emberOverheatCost > 0 ||
                                !string.IsNullOrEmpty(opt.timeCastMode) ||
                                (opt.castModes != null && opt.castModes.Count > 0) ||
                                opt.hasX ||
                                (opt.multiTargetGroups != null && opt.multiTargetGroups.Count > 0) ||
                                (opt.boardSlotPairs != null && opt.boardSlotPairs.Count > 0);
            if (hasModalFlow)
            {
                if (screenPos.y > Screen.height * 0.25f)
                {
                    BeginHandCardFlow(card, false, screenPos);
                    return;
                }
                ClearTargetMode();
                return;
            }

            EngineCardDefinition def = StreamingCardCatalog.GetCard(card.cardId);
            string title = def != null ? (string.IsNullOrEmpty(def.name) ? def.nameEn : def.name) : card.cardId;

            if (def != null && def.IsCreature)
            {
                int chosenSlot = -1;
                if (_hoveredSlot != null && _hoveredSlot.IsPlayerSide && opt.freeSlots != null && opt.freeSlots.Contains(_hoveredSlot.SlotIndex))
                    chosenSlot = _hoveredSlot.SlotIndex;
                else if (screenPos.y > Screen.height * 0.25f && opt.freeSlots != null && opt.freeSlots.Count > 0)
                    chosenSlot = opt.freeSlots[0];

                if (chosenSlot >= 0)
                {
                    if (opt.requiresTarget && opt.validTargets != null && opt.validTargets.Count > 0)
                    {
                        _pendingCardInstanceId = card.instanceId;
                        EnterCreatureEtbTargetMode(chosenSlot, title, opt.validTargets);
                        return;
                    }
                    SendPlayCard(card.instanceId, slotIndex: chosenSlot);
                    return;
                }
            }
            else if (def != null && def.IsField && screenPos.y > Screen.height * 0.25f)
            {
                SendPlayCard(card.instanceId);
                return;
            }
            else if (opt.requiresTarget)
            {
                if (matchHUD != null)
                {
                    if (matchHUD.IsScreenPointOverOpponentHero(screenPos))
                    {
                        TargetRefDto hr = new TargetRefDto { kind = "HERO", playerId = "ai" };
                        if (IsValidTargetInList(hr, opt.validTargets)) { SendPlayCard(card.instanceId, target: hr); return; }
                    }
                    if (matchHUD.IsScreenPointOverPlayerHero(screenPos))
                    {
                        TargetRefDto hr = new TargetRefDto { kind = "HERO", playerId = "player" };
                        if (IsValidTargetInList(hr, opt.validTargets)) { SendPlayCard(card.instanceId, target: hr); return; }
                    }
                }
                if (_hoveredCard != null)
                {
                    TargetRefDto tr = new TargetRefDto { kind = "MINION", instanceId = _hoveredCard.InstanceId };
                    if (IsValidTargetInList(tr, opt.validTargets))
                    {
                        SendPlayCard(card.instanceId, target: tr);
                        return;
                    }
                }
            }
            else if (screenPos.y > Screen.height * 0.25f)
            {
                SendPlayCard(card.instanceId);
                return;
            }

            ClearTargetMode();
        }

        private void BeginHandCardFlow(ServerCardInstance card, bool fromDrag, Vector2 screenPos)
        {
            PlayableHandOptionDto opt = FindPlayOption(card.instanceId);
            if (opt == null || !opt.valid)
            {
                string msg = string.IsNullOrEmpty(opt?.reason) ? "ยังไม่สามารถเล่นการ์ดใบนี้ได้" : opt.reason;
                vfxManager?.SpawnFloatingText(new Vector3(0f, 0.6f, -3.2f), msg, new Color(1f, 0.42f, 0.36f, 1f));
                return;
            }

            ClearTargetMode();
            _pendingCardInstanceId = card.instanceId;
            EngineCardDefinition def = StreamingCardCatalog.GetCard(card.cardId);
            string title = def != null ? (string.IsNullOrEmpty(def.name) ? def.nameEn : def.name) : card.cardId;

            if (opt.emberGraveFuel != null && opt.emberGraveFuel.Count > 0)
            {
                if (fromDrag) return;
                choiceModals?.ShowEmberGraveExile(title, opt.emberGraveFuel,
                    ids =>
                    {
                        _pendingEmberGraveIds = ids != null && ids.Count > 0 ? ids : null;
                        ContinueAfterEmberFuel(card, opt, title);
                    },
                    ClearTargetMode);
                return;
            }

            ContinueAfterEmberFuel(card, opt, title, fromDrag);
        }

        private void ContinueAfterEmberFuel(ServerCardInstance card, PlayableHandOptionDto opt, string title, bool fromDrag = false)
        {
            if (opt.emberOverheatCost > 0)
            {
                if (fromDrag) return;
                choiceModals?.ShowEmberOverheat(title, opt.emberOverheatCost, opt.emberOverheatCanPayHp, opt.emberOverheatCanPayFlame,
                    overheatChoice =>
                    {
                        _pendingOverheat = overheatChoice;
                        ContinueAfterEmberOverheat(card, opt, title);
                    },
                    ClearTargetMode);
                return;
            }

            ContinueAfterEmberOverheat(card, opt, title, fromDrag);
        }

        private void ContinueAfterEmberOverheat(ServerCardInstance card, PlayableHandOptionDto opt, string title, bool fromDrag = false)
        {
            if (!string.IsNullOrEmpty(opt.timeCastMode))
            {
                if (fromDrag) return;
                choiceModals?.ShowTimeCastPicker(title, opt.timeCastMode, opt.timeCastMin, opt.timeCastMax,
                    (timeMode, xVal) =>
                    {
                        _pendingTimeMode = timeMode;
                        if (xVal.HasValue) _pendingXValue = xVal;
                        ContinueAfterTimeCast(card, opt, fromDrag: false);
                    },
                    ClearTargetMode);
                return;
            }

            ContinueAfterTimeCast(card, opt, fromDrag);
        }

        private void ContinueAfterTimeCast(ServerCardInstance card, PlayableHandOptionDto opt, bool fromDrag)
        {
            EngineCardDefinition def = StreamingCardCatalog.GetCard(card.cardId);
            string title = def != null ? (string.IsNullOrEmpty(def.name) ? def.nameEn : def.name) : card.cardId;

            if (opt.castModes != null && opt.castModes.Count > 0)
            {
                if (fromDrag) return;
                choiceModals?.ShowCastModes(title, opt.castModes,
                    mode => { _pendingCastMode = mode; ContinueHandCardAfterModals(card, opt, false); },
                    ClearTargetMode);
                return;
            }

            if (opt.hasX)
            {
                if (fromDrag) return;
                choiceModals?.ShowXCost(title, opt.minX, opt.maxX,
                    x => { _pendingXValue = x; ContinueHandCardAfterModals(card, opt, false); },
                    ClearTargetMode);
                return;
            }

            ContinueHandCardAfterModals(card, opt, fromDrag);
        }

        private void ContinueHandCardAfterModals(ServerCardInstance card, PlayableHandOptionDto opt, bool fromDrag)
        {
            EngineCardDefinition def = StreamingCardCatalog.GetCard(card.cardId);
            string title = def != null ? (string.IsNullOrEmpty(def.name) ? def.nameEn : def.name) : card.cardId;

            if (opt.multiTargetGroups != null && opt.multiTargetGroups.Count > 0)
            {
                if (fromDrag) return;
                choiceModals?.ShowMultiTarget(title, _state, opt,
                    targets => SendPlayCard(card.instanceId, castMode: _pendingCastMode, xVal: _pendingXValue, targets: targets),
                    ClearTargetMode);
                return;
            }

            if (opt.boardSlotPairs != null && opt.boardSlotPairs.Count > 0)
            {
                if (fromDrag) return;
                choiceModals?.ShowBoardSlotPairs(title, opt.boardSlotPairs,
                    pair => SendPlayCard(card.instanceId, castMode: _pendingCastMode, xVal: _pendingXValue, boardSlotPair: pair),
                    ClearTargetMode);
                return;
            }

            if (def != null && def.IsCreature)
            {
                if (opt.freeSlots != null && opt.freeSlots.Count > 0)
                {
                    _targetMode = PendingTargetMode.SpellOrCardTarget;
                    _pendingSummonSlotIndex = null;
                    _pendingValidTargets = opt.validTargets;
                    for (int i = 0; i < opt.freeSlots.Count; i++)
                    {
                        int slot = opt.freeSlots[i];
                        if (_playerSlots[slot] != null) _playerSlots[slot].SetTargetHighlight(SlotHighlightMode.ValidSummon);
                    }
                    handUI?.RefreshServerPlayableStates(GetPlayableIdSet(), _pendingCardInstanceId);
                    matchHUD?.SetPrompt($"เลือกช่องฝ่ายคุณเพื่ออัญเชิญ {title}");
                }
                return;
            }

            if (opt.requiresTarget)
            {
                _targetMode = PendingTargetMode.SpellOrCardTarget;
                _pendingValidTargets = opt.validTargets;
                HighlightTargets(opt.validTargets);
                handUI?.RefreshServerPlayableStates(GetPlayableIdSet(), _pendingCardInstanceId);
                matchHUD?.SetPrompt($"เลือกเป้าหมายสำหรับ {title} (คลิกขวาเพื่อยกเลิก)");
                return;
            }

            SendPlayCard(card.instanceId, castMode: _pendingCastMode, xVal: _pendingXValue);
        }

        private void EnterCreatureEtbTargetMode(int slot, string title, List<TargetRefDto> validTargets)
        {
            for (int i = 0; i < 7; i++)
            {
                if (_playerSlots[i] != null) _playerSlots[i].SetTargetHighlight(SlotHighlightMode.None);
            }
            _pendingSummonSlotIndex = slot;
            _targetMode = PendingTargetMode.SpellOrCardTarget;
            _pendingValidTargets = validTargets;
            HighlightTargets(validTargets);
            handUI?.RefreshServerPlayableStates(GetPlayableIdSet(), _pendingCardInstanceId);
            matchHUD?.SetPrompt($"เลือกเป้าหมาย ETB สำหรับ {title} (คลิกขวาเพื่อยกเลิก)");
        }

        private void HandleBoardLeftClick()
        {
            if (_state == null) return;

            // Check graveyard tray / field shrine hits first
            Ray ray = mainCamera.ScreenPointToRay(Mouse.current.position.ReadValue());
            if (Physics.Raycast(ray, out RaycastHit hit, 120f))
            {
                string hitName = hit.collider.gameObject.name;
                if (hitName == "PlayerGraveyardTray" && _state.players.TryGetValue("player", out var pg))
                {
                    choiceModals?.ShowGraveyard("สุสานฝ่ายคุณ", pg.graveyard);
                    return;
                }
                if (hitName == "OpponentGraveyardTray" && _state.players.TryGetValue("ai", out var ag))
                {
                    choiceModals?.ShowGraveyard("สุสานคู่ต่อสู้", ag.graveyard);
                    return;
                }
                if (hitName == "PlayerFieldShrine")
                {
                    TryActivateFirstValidAbility("FIELD");
                    return;
                }
            }

            // Resolving target mode
            if (_targetMode == PendingTargetMode.SpellOrCardTarget)
            {
                EngineCardDefinition def = StreamingCardCatalog.GetCard(FindHandCardId(_pendingCardInstanceId));
                if (!_pendingSummonSlotIndex.HasValue && def != null && def.IsCreature && _hoveredSlot != null && _hoveredSlot.IsPlayerSide)
                {
                    PlayableHandOptionDto opt = FindPlayOption(_pendingCardInstanceId);
                    if (opt != null && opt.freeSlots != null && opt.freeSlots.Contains(_hoveredSlot.SlotIndex))
                    {
                        if (opt.requiresTarget && opt.validTargets != null && opt.validTargets.Count > 0)
                        {
                            string title = string.IsNullOrEmpty(def.name) ? def.nameEn : def.name;
                            EnterCreatureEtbTargetMode(_hoveredSlot.SlotIndex, title, opt.validTargets);
                            return;
                        }
                        SendPlayCard(_pendingCardInstanceId, slotIndex: _hoveredSlot.SlotIndex, castMode: _pendingCastMode, xVal: _pendingXValue);
                        return;
                    }
                }
                if (_hoveredCard != null)
                {
                    TargetRefDto tr = new TargetRefDto { kind = "MINION", instanceId = _hoveredCard.InstanceId };
                    if (IsValidTargetInList(tr, _pendingValidTargets))
                    {
                        SendPlayCard(_pendingCardInstanceId, slotIndex: _pendingSummonSlotIndex, target: tr, castMode: _pendingCastMode, xVal: _pendingXValue);
                        return;
                    }
                }
                ClearTargetMode();
                return;
            }

            if (_targetMode == PendingTargetMode.AbilityTarget && _pendingAbility != null && _hoveredCard != null)
            {
                TargetRefDto tr = new TargetRefDto { kind = "MINION", instanceId = _hoveredCard.InstanceId };
                if (IsValidTargetInList(tr, _pendingValidTargets))
                {
                    SendActivateAbility(_pendingAbility, _pendingPaymentMode, _pendingXValue, tr);
                    return;
                }
                ClearTargetMode();
                return;
            }

            if (_targetMode == PendingTargetMode.ResourceTarget && !string.IsNullOrEmpty(_pendingResourceColor) && _hoveredCard != null)
            {
                TargetRefDto tr = new TargetRefDto { kind = "MINION", instanceId = _hoveredCard.InstanceId };
                if (IsValidTargetInList(tr, _pendingValidTargets))
                {
                    wsClient?.SendAction(new
                    {
                        type = "USE_GRAVEYARD_RESOURCE",
                        playerId = "player",
                        color = _pendingResourceColor,
                        target = tr
                    });
                }
                ClearTargetMode();
                return;
            }

            if (_targetMode == PendingTargetMode.SelectBlockerTarget && !string.IsNullOrEmpty(_selectedBlockerId))
            {
                if (_hoveredCard != null && !_hoveredCard.IsPlayerOwner &&
                    _playOptions?.blockOptions != null &&
                    _playOptions.blockOptions.TryGetValue(_selectedBlockerId, out var attackers) &&
                    attackers.Contains(_hoveredCard.InstanceId))
                {
                    wsClient?.SendAction(new
                    {
                        type = "ASSIGN_BLOCKER",
                        playerId = "player",
                        blockerInstanceId = _selectedBlockerId,
                        attackerInstanceId = _hoveredCard.InstanceId
                    });
                }
                else if (_hoveredCard != null && _hoveredCard.InstanceId == _selectedBlockerId)
                {
                    wsClient?.SendAction(new
                    {
                        type = "ASSIGN_BLOCKER",
                        playerId = "player",
                        blockerInstanceId = _selectedBlockerId,
                        attackerInstanceId = (string)null
                    });
                }
                ClearTargetMode();
                return;
            }

            // Combat interactions on board creatures
            if (_hoveredCard != null && _hoveredCard.IsPlayerOwner)
            {
                if (_state.turnStep == "DECLARE_ATTACKERS" && _state.activePlayer == "player")
                {
                    wsClient?.SendAction(new { type = "TOGGLE_ATTACKER", playerId = "player", instanceId = _hoveredCard.InstanceId });
                    return;
                }
                if (_state.turnStep == "DECLARE_BLOCKERS" && _state.combat?.defendingPlayer == "player")
                {
                    if (_playOptions?.blockOptions != null && _playOptions.blockOptions.TryGetValue(_hoveredCard.InstanceId, out var validAtk))
                    {
                        ClearTargetMode();
                        _selectedBlockerId = _hoveredCard.InstanceId;
                        _targetMode = PendingTargetMode.SelectBlockerTarget;
                        _hoveredCard.SetSelected(true);
                        for (int i = 0; i < validAtk.Count; i++)
                        {
                            if (_boardById.TryGetValue(validAtk[i], out var av) && av != null)
                                av.SetTargetHighlight(true, false);
                        }
                        matchHUD?.SetPrompt("คลิกมอนสเตอร์ที่กำลังโจมตีเพื่อเข้าสกัดกั้น (หรือคลิกตัวเดิมซ้ำเพื่อยกเลิก)");
                    }
                    return;
                }
                if ((_state.turnStep == "MAIN_1" || _state.turnStep == "MAIN_2") && _state.activePlayer == "player")
                {
                    TryActivateValidAbilityForInstance(_hoveredCard.InstanceId);
                    return;
                }
            }
        }

        private void HandleBoardRightClick()
        {
            if (_hoveredCard == null || !_hoveredCard.IsPlayerOwner) return;
            TryActivateValidAbilityForInstance(_hoveredCard.InstanceId);
        }

        private void TryActivateValidAbilityForInstance(string instanceId)
        {
            if (string.IsNullOrEmpty(instanceId) || _playOptions?.playableAbilities == null) return;
            for (int i = 0; i < _playOptions.playableAbilities.Count; i++)
            {
                var ab = _playOptions.playableAbilities[i];
                if (ab.instanceId == instanceId && ab.valid)
                {
                    TriggerAbilityOption(ab);
                    return;
                }
            }
        }

        private void TryActivateFirstValidAbility(string sourceKind)
        {
            if (_playOptions?.playableAbilities == null) return;
            for (int i = 0; i < _playOptions.playableAbilities.Count; i++)
            {
                var ab = _playOptions.playableAbilities[i];
                if (ab.sourceKind == sourceKind && ab.valid)
                {
                    TriggerAbilityOption(ab);
                    return;
                }
            }
        }

        private void TriggerAbilityOption(PlayableAbilityOptionDto ab)
        {
            if (ab == null || !ab.valid) return;
            ClearTargetMode();
            _pendingAbility = ab;

            string title = string.IsNullOrEmpty(ab.name) ? "สกิลการ์ด" : ab.name;
            if (ab.paymentModes != null && ab.paymentModes.Count > 1)
            {
                choiceModals?.ShowPaymentModes(
                    title,
                    ab.paymentModes,
                    mode =>
                    {
                        _pendingPaymentMode = mode;
                        ContinueAbilityAfterPayment(ab);
                    },
                    ClearTargetMode);
                return;
            }

            _pendingPaymentMode = (ab.paymentModes != null && ab.paymentModes.Count == 1) ? ab.paymentModes[0] : null;
            ContinueAbilityAfterPayment(ab);
        }

        private void ContinueAbilityAfterPayment(PlayableAbilityOptionDto ab)
        {
            string title = string.IsNullOrEmpty(ab.name) ? "สกิลการ์ด" : ab.name;
            if (ab.hasX)
            {
                choiceModals?.ShowXCost(
                    title,
                    ab.minX,
                    ab.maxX,
                    x =>
                    {
                        _pendingXValue = x;
                        ContinueAbilityAfterXCost(ab);
                    },
                    ClearTargetMode);
                return;
            }

            if (ab.emberCommandOptions != null && ab.emberCommandOptions.Count > 0)
            {
                choiceModals?.ShowEmberCommand(
                    title,
                    ab.emberCommandOptions,
                    cmd => SendActivateAbility(ab, _pendingPaymentMode, cmd, null),
                    ClearTargetMode);
                return;
            }

            ContinueAbilityAfterXCost(ab);
        }

        private void ContinueAbilityAfterXCost(PlayableAbilityOptionDto ab)
        {
            if (ab.requiresTarget && ab.validTargets != null && ab.validTargets.Count > 0)
            {
                _targetMode = PendingTargetMode.AbilityTarget;
                _pendingAbility = ab;
                _pendingValidTargets = ab.validTargets;
                HighlightTargets(ab.validTargets);
                matchHUD?.SetPrompt($"เลือกเป้าหมายสำหรับสกิล {ab.name} (คลิกขวาเพื่อยกเลิก)");
                return;
            }

            SendActivateAbility(ab, _pendingPaymentMode, _pendingXValue, null);
        }

        private void SendActivateAbility(
            PlayableAbilityOptionDto ab,
            string paymentMode,
            int? xVal,
            TargetRefDto target)
        {
            if (ab == null) return;
            wsClient?.SendAction(new
            {
                type = "ACTIVATE_ABILITY",
                playerId = "player",
                sourceKind = ab.sourceKind,
                instanceId = ab.instanceId,
                abilityId = ab.abilityId,
                paymentMode,
                xValue = xVal,
                target
            });
            ClearTargetMode();
        }

        private void HandleGraveyardResourceClicked(string color)
        {
            if (_playOptions?.usableResources == null) return;
            UsableResourceOptionDto opt = null;
            for (int i = 0; i < _playOptions.usableResources.Count; i++)
            {
                if (_playOptions.usableResources[i].color == color) { opt = _playOptions.usableResources[i]; break; }
            }
            if (opt == null || !opt.valid) return;

            ClearTargetMode();
            if (opt.requiresTarget)
            {
                _targetMode = PendingTargetMode.ResourceTarget;
                _pendingResourceColor = color;
                _pendingValidTargets = opt.validTargets;
                HighlightTargets(opt.validTargets);
                matchHUD?.SetPrompt($"เลือกเป้าหมายสำหรับทรัพยากรสุสานสี {color}");
                return;
            }

            wsClient?.SendAction(new { type = "USE_GRAVEYARD_RESOURCE", playerId = "player", color });
        }

        private void HandleOpponentHeroClicked()
        {
            TargetRefDto hr = new TargetRefDto { kind = "HERO", playerId = "ai" };
            ResolveHeroClick(hr);
        }

        private void HandlePlayerHeroClicked()
        {
            TargetRefDto hr = new TargetRefDto { kind = "HERO", playerId = "player" };
            ResolveHeroClick(hr);
        }

        private void ResolveHeroClick(TargetRefDto hr)
        {
            if (_targetMode == PendingTargetMode.SpellOrCardTarget && IsValidTargetInList(hr, _pendingValidTargets))
            {
                SendPlayCard(_pendingCardInstanceId, slotIndex: _pendingSummonSlotIndex, target: hr, castMode: _pendingCastMode, xVal: _pendingXValue);
            }
            else if (_targetMode == PendingTargetMode.AbilityTarget && _pendingAbility != null && IsValidTargetInList(hr, _pendingValidTargets))
            {
                SendActivateAbility(_pendingAbility, _pendingPaymentMode, _pendingXValue, hr);
            }
            else if (_targetMode == PendingTargetMode.ResourceTarget && IsValidTargetInList(hr, _pendingValidTargets))
            {
                wsClient?.SendAction(new { type = "USE_GRAVEYARD_RESOURCE", playerId = "player", color = _pendingResourceColor, target = hr });
                ClearTargetMode();
            }
        }

        private void SendPlayCard(
            string instanceId,
            int? slotIndex = null,
            TargetRefDto target = null,
            string castMode = null,
            int? xVal = null,
            List<TargetRefDto> targets = null,
            BoardSlotPairDto boardSlotPair = null)
        {
            wsClient?.SendAction(new
            {
                type = "PLAY_CARD",
                playerId = "player",
                instanceId,
                slotIndex,
                target,
                castMode,
                xValue = xVal,
                targets,
                boardSlotPair,
                overheat = _pendingOverheat,
                emberGraveIds = _pendingEmberGraveIds,
                timeMode = _pendingTimeMode
            });
            ClearTargetMode();
        }

        private void HighlightTargets(List<TargetRefDto> validTargets)
        {
            bool hlOppHero = false, hlPlyHero = false;
            if (validTargets != null)
            {
                for (int i = 0; i < validTargets.Count; i++)
                {
                    TargetRefDto t = validTargets[i];
                    if (t.kind == "HERO")
                    {
                        if (t.playerId == "ai") hlOppHero = true;
                        else if (t.playerId == "player") hlPlyHero = true;
                    }
                    else if (t.kind == "MINION" && !string.IsNullOrEmpty(t.instanceId) &&
                             _boardById.TryGetValue(t.instanceId, out var view) && view != null)
                    {
                        view.SetTargetHighlight(!view.IsPlayerOwner, view.IsPlayerOwner);
                    }
                }
            }
            matchHUD?.SetHeroTargetHighlights(hlOppHero, hlPlyHero);
        }

        public void ClearTargetMode()
        {
            _targetMode = PendingTargetMode.None;
            _pendingCardInstanceId = null;
            _pendingSummonSlotIndex = null;
            _pendingCastMode = null;
            _pendingXValue = null;
            _pendingOverheat = null;
            _pendingEmberGraveIds = null;
            _pendingTimeMode = null;
            _pendingAbility = null;
            _pendingPaymentMode = null;
            _pendingResourceColor = null;
            _pendingValidTargets = null;
            _selectedBlockerId = null;

            targetingArc?.Hide();
            matchHUD?.SetHeroTargetHighlights(false, false);
            matchHUD?.SetPrompt(null);

            for (int i = 0; i < 7; i++)
            {
                if (_playerSlots[i] != null) _playerSlots[i].SetTargetHighlight(SlotHighlightMode.None);
                if (_opponentSlots[i] != null) _opponentSlots[i].SetTargetHighlight(SlotHighlightMode.None);
            }

            foreach (var kv in _boardById)
            {
                if (kv.Value != null)
                {
                    kv.Value.SetSelected(false);
                    kv.Value.SetTargetHighlight(false, false);
                }
            }

            if (_state != null && _state.phase != "MULLIGAN")
                handUI?.RefreshServerPlayableStates(GetPlayableIdSet(), null);
        }

        private PlayableHandOptionDto FindPlayOption(string instanceId)
        {
            if (_playOptions?.playableHand == null) return null;
            for (int i = 0; i < _playOptions.playableHand.Count; i++)
            {
                if (_playOptions.playableHand[i].instanceId == instanceId) return _playOptions.playableHand[i];
            }
            return null;
        }

        private HashSet<string> GetPlayableIdSet()
        {
            var set = new HashSet<string>();
            if (_playOptions?.playableHand != null)
            {
                for (int i = 0; i < _playOptions.playableHand.Count; i++)
                {
                    if (_playOptions.playableHand[i].valid) set.Add(_playOptions.playableHand[i].instanceId);
                }
            }
            return set;
        }

        private string FindHandCardId(string instanceId)
        {
            if (_state?.players != null && _state.players.TryGetValue("player", out var ply) && ply.hand != null)
            {
                for (int i = 0; i < ply.hand.Count; i++)
                {
                    if (ply.hand[i].instanceId == instanceId) return ply.hand[i].cardId;
                }
            }
            return null;
        }

        private static bool IsValidTargetInList(TargetRefDto target, List<TargetRefDto> list)
        {
            if (target == null || list == null) return false;
            for (int i = 0; i < list.Count; i++)
            {
                var item = list[i];
                if (item.kind != target.kind) continue;
                if (item.kind == "HERO" && item.playerId == target.playerId) return true;
                if (item.kind == "MINION" && item.instanceId == target.instanceId) return true;
            }
            return false;
        }

        private void ClearAllBoardCards()
        {
            if (_combatPlaybackRoutine != null)
            {
                StopCoroutine(_combatPlaybackRoutine);
                _combatPlaybackRoutine = null;
            }
            _playbackCombatSnapshot = null;
            _showcaseCombatOverride = null;

            foreach (var kv in _boardById)
            {
                if (kv.Value != null) Destroy(kv.Value.gameObject);
            }
            _boardById.Clear();

            foreach (var kv in _dyingViews)
            {
                if (kv.Value != null) Destroy(kv.Value.gameObject);
            }
            _dyingViews.Clear();

            if (_plyFieldOverlay != null) _plyFieldOverlay.gameObject.SetActive(false);
            if (_oppFieldOverlay != null) _oppFieldOverlay.gameObject.SetActive(false);
        }

        /// <summary>Visual E2E helper: showcases 3D statuses, Flying hover, keywords & multi-pair blocker links.</summary>
        public void ApplyPhase46Showcase(bool showCombatPairs)
        {
            var plyCards = new List<BoardCard3DView>();
            var oppCards = new List<BoardCard3DView>();
            foreach (var kv in _boardById)
            {
                if (kv.Value == null || kv.Value.ServerMinion == null) continue;
                if (kv.Value.IsPlayerOwner) plyCards.Add(kv.Value);
                else oppCards.Add(kv.Value);
            }

            // Spawn synthetic visual preview cards only if current board has fewer than 3 creatures per side
            void EnsureVisualCount(List<BoardCard3DView> list, ArenaSlotView[] slots, string ownerId, int[] targetSlots, string[] sampleCardIds)
            {
                for (int i = 0; i < targetSlots.Length && list.Count < 3; i++)
                {
                    int slotIdx = targetSlots[i];
                    if (slots[slotIdx] == null) continue;
                    bool occupied = false;
                    for (int c = 0; c < list.Count; c++)
                        if (list[c].SlotIndex == slotIdx) { occupied = true; break; }
                    if (occupied) continue;

                    string instId = $"showcase_{ownerId}_{slotIdx}";
                    if (_boardById.ContainsKey(instId)) continue;
                    var dummy = new ServerMinionInstance
                    {
                        instanceId = instId,
                        cardId = sampleCardIds[i % sampleCardIds.Length],
                        ownerId = ownerId,
                        slotIndex = slotIdx,
                        attack = 4 + i,
                        health = 5 + i,
                        maxHealth = 6 + i,
                        baseAttack = 4,
                        baseHealth = 5,
                        armor = i == 0 ? 2 : 0,
                        statuses = new StatusEffectsDto(),
                        keywords = new List<string>()
                    };
                    var view = BoardCard3DView.CreateFromServer(dummy, slots[slotIdx].transform.position, _boardCardsRoot, cardFrameMat, cardArtMat, cardAuraMat);
                    _boardById[instId] = view;
                    list.Add(view);
                }
            }

            var realCreatures = new List<string>();
            var seenCards = new HashSet<string>();
            var decks = StreamingCardCatalog.GetDecks();
            for (int d = 0; d < decks.Count && realCreatures.Count < 8; d++)
            {
                var deck = decks[d];
                if (deck?.cardIds == null) continue;
                for (int ci = 0; ci < deck.cardIds.Count && realCreatures.Count < 8; ci++)
                {
                    string cid = deck.cardIds[ci];
                    if (string.IsNullOrEmpty(cid) || !seenCards.Add(cid)) continue;
                    var def = StreamingCardCatalog.GetCard(cid);
                    if (def != null && def.IsCreature)
                        realCreatures.Add(def.id);
                }
            }
            string PickCard(int i, string fallback) => realCreatures.Count > 0 ? realCreatures[i % realCreatures.Count] : fallback;

            EnsureVisualCount(plyCards, _playerSlots, "player", new[] { 1, 3, 5 },
                new[] { PickCard(0, "white_guardian"), PickCard(1, "blue_sky_drake"), PickCard(2, "red_blade") });
            EnsureVisualCount(oppCards, _opponentSlots, "ai", new[] { 1, 3, 5 },
                new[] { PickCard(3, "blue_frost_mage"), PickCard(4, "red_dragon"), PickCard(5, "black_reaper") });

            // Inject varied statuses & keywords across visible cards
            for (int i = 0; i < plyCards.Count; i++)
            {
                var m = plyCards[i].ServerMinion;
                m.statuses = new StatusEffectsDto();
                m.keywords = new List<string>();
                if (i == 0) { m.keywords.Add("FLYING"); m.keywords.Add("FIRST_STRIKE"); m.statuses.wet = 2; }
                else if (i == 1) { m.keywords.Add("TRAMPLE"); m.keywords.Add("LIFELINK"); m.statuses.bleeding = 3; m.statuses.burn = 2; }
                else { m.keywords.Add("REACH"); m.keywords.Add("VIGILANCE"); m.statuses.poison = 2; m.statuses.vulnerable = 1; }
                plyCards[i].SyncFromServer(m, null);
            }

            for (int i = 0; i < oppCards.Count; i++)
            {
                var m = oppCards[i].ServerMinion;
                m.statuses = new StatusEffectsDto();
                m.keywords = new List<string>();
                if (i == 0) { m.statuses.freeze = 2; m.keywords.Add("WALL"); }
                else if (i == 1) { m.statuses.sleep = 1; m.keywords.Add("FLYING"); }
                else { m.statuses.bleeding = 2; m.statuses.weakened = 1; m.keywords.Add("DEATHTOUCH"); }
                oppCards[i].SyncFromServer(m, null);
            }

            if (showCombatPairs && plyCards.Count >= 3 && oppCards.Count >= 2)
            {
                _showcaseCombatOverride = new ServerCombatState
                {
                    attackingPlayer = "player",
                    defendingPlayer = "ai",
                    attackers = new List<string> { plyCards[0].InstanceId, plyCards[1].InstanceId, plyCards[2].InstanceId },
                    blockers = new Dictionary<string, List<string>>
                    {
                        { plyCards[0].InstanceId, new List<string> { oppCards[0].InstanceId } },
                        { plyCards[1].InstanceId, new List<string> { oppCards[1].InstanceId } },
                    }
                };
            }
            else
            {
                _showcaseCombatOverride = null;
            }

            RefreshLegalityOverlays();
        }

        /// <summary>Visual E2E helper: triggers a visible attack lunge, damage text, and lethal death sequence.</summary>
        public void TriggerPhase46ClashShowcase()
        {
            BoardCard3DView attacker = null;
            BoardCard3DView victim = null;
            foreach (var kv in _boardById)
            {
                if (kv.Value == null || kv.Value.IsDying) continue;
                if (attacker == null && kv.Value.IsPlayerOwner && kv.Value.SlotIndex == 3) attacker = kv.Value;
                if (victim == null && !kv.Value.IsPlayerOwner && kv.Value.SlotIndex == 3) victim = kv.Value;
            }
            if (attacker == null || victim == null)
            {
                foreach (var kv in _boardById)
                {
                    if (kv.Value == null || kv.Value.IsDying) continue;
                    if (attacker == null && kv.Value.IsPlayerOwner) attacker = kv.Value;
                    if (victim == null && !kv.Value.IsPlayerOwner) victim = kv.Value;
                }
            }
            if (attacker == null || victim == null) return;

            Vector3 targetPos = victim.RestPosition;
            string victimId = victim.InstanceId;
            _boardById.Remove(victimId);
            _dyingViews[victimId] = victim;

            attacker.PlayAttackLunge(targetPos, () =>
            {
                vfxManager?.PlayCombatImpactVFX(targetPos, new Color(1f, 0.32f, 0.24f, 1f));
                vfxManager?.SpawnFloatingText(targetPos + Vector3.up * 0.62f, "-6", new Color(1f, 0.28f, 0.22f, 1f));
                victim.PlayLethalDeathSequence(
                    () => vfxManager?.PlayCardDestroyVFX(targetPos, Color.red),
                    () => _dyingViews.Remove(victimId));
            });
        }

        /// <summary>Visual E2E helper: brings up LobbyScreenUI, scenic LobbyCameraController, and idle Day/Night dial.</summary>
        public void EnsureLobbyShowcaseHelper() => EnsureLobbyShowcaseHelper("home");

        /// <summary>Visual E2E helper: opens a specific LobbyScreenUI tab with scenic camera.</summary>
        public void EnsureLobbyShowcaseHelper(string tab)
        {
            lobbyUI?.EnsureBuilt();
            lobbyUI?.Show();
            if (!string.IsNullOrEmpty(tab))
                lobbyUI?.SetActiveTab(tab);
            quickStartUI?.Hide();
            lobbyCamera?.SetLobbyMode(true, true);
            dayNightUI?.SyncMatchTime("DAY", 0, false);
        }

        /// <summary>Visual E2E helper: showcases Phase 5 Day/Night dial, Ability badge, Auto-Skip HUD, and 3D board parity.</summary>
        public void ApplyPhase5Showcase()
        {
            lobbyUI?.Hide();
            quickStartUI?.Hide();
            lobbyCamera?.SetLobbyMode(false, true);

            ApplyPhase46Showcase(false);

            bool markedAbility = false;
            foreach (var kv in _boardById)
            {
                if (kv.Value != null && kv.Value.IsPlayerOwner)
                {
                    kv.Value.SetHasValidAbility(!markedAbility);
                    markedAbility = true;
                }
            }

            if (_state != null)
            {
                dayNightUI?.SyncMatchTime(_state.timeOfDay, _state.dayNightTurnsElapsed, _state.phase == "PLAYING");
                matchHUD?.SyncState(_state, _playOptions, _opponentName);
            }
            else
            {
                dayNightUI?.SyncMatchTime("DAY", 5, true);
            }
        }

        private void CollectRecapEntries(ServerGameState s, List<GameEventDto> events)
        {
            if (s == null || events == null) return;
            int turn = s.turnNumber;

            void AddRecap(MatchRecapEntry entry)
            {
                if (entry == null || string.IsNullOrEmpty(entry.id) || !_recapIds.Add(entry.id)) return;
                _recapEntries.Add(entry);
                if (_recapEntries.Count > 2400) _recapEntries.RemoveAt(0);
            }

            string KnownCard(string cid) =>
                !string.IsNullOrEmpty(cid) && cid != "hidden_card" && StreamingCardCatalog.GetCard(cid) != null ? cid : null;

            for (int i = 0; i < events.Count; i++)
            {
                GameEventDto ev = events[i];
                if (ev == null) continue;
                if (ev.type == "TURN_STARTED" && ev.turnNumber > 0)
                {
                    turn = ev.turnNumber;
                    continue;
                }

                string eid = string.IsNullOrEmpty(ev.id) ? $"ev_{i}_{turn}_{_recapEntries.Count}" : ev.id;
                if (ev.type == "DAMAGE_DEALT" || ev.type == "HEALING_DONE" || ev.type == "HEAL_APPLIED")
                {
                    bool isDmg = ev.type == "DAMAGE_DEALT";
                    int rawAmt = ev.amount > 0 ? ev.amount : ev.damage;
                    if (rawAmt <= 0) continue;

                    string sourceSide = !string.IsNullOrEmpty(ev.sourcePlayerId) ? ev.sourcePlayerId : (ev.playerId ?? "player");
                    string heroSide = ev.target?.kind == "HERO" ? ev.target.playerId : null;
                    string targetOwner = ev.target?.kind == "HERO"
                        ? ev.target.playerId
                        : (ev.target?.kind == "MINION" && _boardById.TryGetValue(ev.target.instanceId ?? "", out var tv) && tv != null
                            ? (tv.IsPlayerOwner ? "player" : "ai")
                            : null);

                    string cid = KnownCard(ev.sourceCardId ?? ev.cardId);
                    string attributed = isDmg && targetOwner == sourceSide ? null : cid;
                    int amount = isDmg ? Math.Max(0, rawAmt + Math.Min(0, ev.remainingHp)) : rawAmt;
                    if (amount <= 0) continue;

                    AddRecap(new MatchRecapEntry
                    {
                        id = eid,
                        turn = turn,
                        kind = isDmg ? "damage" : "heal",
                        side = sourceSide,
                        heroSide = heroSide,
                        amount = amount,
                        cardId = attributed
                    });
                }
                else if (ev.type == "MINION_DIED" || ev.type == "CREATURE_BOUNCED" || ev.type == "CREATURE_LEFT_BOARD")
                {
                    AddRecap(new MatchRecapEntry
                    {
                        id = eid,
                        turn = turn,
                        kind = "removal",
                        side = !string.IsNullOrEmpty(ev.ownerId) ? ev.ownerId : (ev.playerId ?? "ai"),
                        amount = 1,
                        cardId = KnownCard(ev.cardId)
                    });
                }
                else if (ev.type == "FATIGUE_DAMAGE" || (ev.type == "STATUS_TRIGGERED" && ev.target?.kind == "HERO"))
                {
                    string heroSide = ev.type == "FATIGUE_DAMAGE" ? ev.playerId : ev.target?.playerId;
                    int amount = Math.Max(0, ev.amount + Math.Min(0, ev.remainingHp));
                    if (!string.IsNullOrEmpty(heroSide) && amount > 0)
                    {
                        AddRecap(new MatchRecapEntry
                        {
                            id = eid,
                            turn = turn,
                            kind = "damage",
                            side = ev.playerId ?? heroSide,
                            heroSide = heroSide,
                            amount = amount
                        });
                    }
                }
            }
        }

        private void TriggerOpponentCardReveal(List<GameEventDto> events)
        {
            if (matchHUD == null || events == null) return;
            for (int i = 0; i < events.Count; i++)
            {
                GameEventDto ev = events[i];
                if (ev == null || string.IsNullOrEmpty(ev.cardId) || ev.cardId == "hidden_card") continue;
                bool isOpp = ev.playerId == "ai" || ev.ownerId == "ai";
                if (!isOpp) continue;

                if (ev.type == "SPELL_CAST")
                    matchHUD.ShowOpponentCardReveal(ev.cardId, "คู่ต่อสู้ร่ายเวท");
                else if (ev.type == "MINION_SUMMONED")
                    matchHUD.ShowOpponentCardReveal(ev.cardId, "คู่ต่อสู้อัญเชิญ");
                else if (ev.type == "FIELD_PLAYED")
                    matchHUD.ShowOpponentCardReveal(ev.cardId, "คู่ต่อสู้เปิดสนาม");
            }
        }

        /// <summary>Wave A E2E helper: triggers Emote bubble + Opponent Card Reveal preview.</summary>
        public void ShowcaseWaveAEmoteAndReveal(string cardId = "dec13-ember-015", string emoteText = "เล่นได้ดีมาก")
        {
            matchHUD?.ShowEmoteBubble(true, emoteText, 6f);
            matchHUD?.ShowEmoteBubble(false, "สวัสดี!", 6f);
            matchHUD?.ShowOpponentCardReveal(cardId, "คู่ต่อสู้ร่ายเวท", 6f);
            matchHUD?.ShowToast("★ สมบัติไมดาส PvP: +120 ทอง • ชนะต่อเนื่อง x2", new Color(1f, 0.86f, 0.30f, 1f), 6f);
        }

        /// <summary>Wave A E2E helper: opens Ember Overheat or Time Cast Picker modal.</summary>
        public void ShowcaseWaveAModal(bool timePicker = false)
        {
            choiceModals?.EnsureBuilt();
            if (timePicker)
                choiceModals?.ShowTimeCastPicker("เหรียญกาลเวลา (Coin of Time)", "COIN", 1, 10, (_, __) => { }, () => { });
            else
                choiceModals?.ShowEmberOverheat("เปลวเพลิงกลืนนครา", 3, true, true, _ => { }, () => { });
        }

        /// <summary>Wave A E2E helper: opens Game Over Turning Points recap modal.</summary>
        public void ShowcaseWaveATurningPointsRecap()
        {
            choiceModals?.EnsureBuilt();
            var sampleEntries = new List<MatchRecapEntry>
            {
                new MatchRecapEntry { id = "r1", turn = 4, kind = "damage", side = "player", heroSide = "ai", amount = 8, cardId = "dawn_squire" },
                new MatchRecapEntry { id = "r2", turn = 4, kind = "removal", side = "ai", amount = 2 },
                new MatchRecapEntry { id = "r3", turn = 7, kind = "heal", side = "player", heroSide = "player", amount = 6, cardId = "aegis_bastion_guard" },
                new MatchRecapEntry { id = "r4", turn = 9, kind = "damage", side = "ai", heroSide = "player", amount = 7, cardId = "obsidian_titan" },
            };
            var dummyState = _state ?? new ServerGameState { winner = "PLAYER_WIN", endReason = "HP_ZERO", turnNumber = 9, stats = new ServerMatchStats { turnsPlayed = 9 } };
            MatchRecapSummary summary = MatchChoiceModalsUI.BuildMatchRecapSummary(sampleEntries);
            choiceModals?.ShowGameOver(dummyState, summary, "★ รางวัล PvP: +150 ทอง (+โบนัสเวลา 20) • ชนะต่อเนื่อง x3");
        }
    }
}
