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
using UnityEngine.Rendering;
using UnityEngine.UI;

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
            MoveDestinationSlot,
            CreatureSlotAfterTargets,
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
        private Renderer _plyFieldAuraRenderer;
        private Material _plyFieldAuraMat;
        private Renderer _plyFieldRimRenderer;
        private Material _plyFieldRimMat;
        private Texture2D _fieldRimTex;
        private Light _plyFieldReadyLight;
        private ParticleSystem _plyFieldReadyParticles;
        private GameObject _plyFieldReadyPillGo;
        private Image _plyFieldReadyPillBg;
        private Outline _plyFieldReadyPillRim;
        private MaterialPropertyBlock _fieldPropBlock;
        private bool _hasValidPlayerFieldAbility;
        private Color _plyFieldAccentColor = new Color(1.0f, 0.82f, 0.30f, 1f);

        private ServerGameState _state;
        private ProjectedPlayOptionsDto _playOptions;
        private string _opponentName = "คู่ต่อสู้ (AI)";
        private string _lastMulliganPromptedMatchId;
        private string _lastAutoPickedTurnKey;
        private string _lastAutoSkippedCombatTurnKey;
        private string _lastChoicePromptSignature;
        private string _lastGameOverMatchId;
        private int _lastOnlineCount;

        private struct QueuedServerPacket
        {
            public bool IsStateUpdate;
            public ServerEnvelopeBase Envelope;
        }

        private const string PvpSessionTokenPrefKey = "arcane_pvp_session_token";
        private const float DayNightPostCombatPauseSeconds = 0.90f;
        private const float DayNightIdlePauseSeconds = 0.55f;
        private const float DayNightPostSettleSeconds = 0.40f;
        private const float DayNightMaxWaitSeconds = 6.0f;
        private const float QueuedStateReplayGapSeconds = 0.58f;
        private const float RecentCombatWindowSeconds = 1.4f;
        private const float PlaybackWatchdogTimeoutSeconds = 18.0f;

        private string _activeMatchSessionToken;
        private Coroutine _autoReconnectRoutine;
        private float _playbackLockStartedRealtime = -1f;

        private readonly Queue<QueuedServerPacket> _queuedServerPackets = new Queue<QueuedServerPacket>();
        private readonly HashSet<string> _deferredSummonIds = new HashSet<string>();
        private readonly List<string> _pendingPhaseSleepTargetIds = new List<string>();
        private Coroutine _packetDrainRoutine;
        private Coroutine _clumsyDiscardRoutine;
        private string _appliedMatchTimeOfDay;
        private Coroutine _dayNightTransitionRoutine;
        private bool _hasPendingDayNightTransition;
        private bool _isHoldingForDayNightTransition;
        private bool _isReplayingQueuedPackets;
        private string _pendingTimeOfDay;
        private int _pendingDayNightTurnsElapsed;
        private bool _pendingInLiveMatch;
        private float _lastCombatEndRealtime = -10f;

        private bool IsGameplayPausedForDayNight => _isHoldingForDayNightTransition || _hasPendingDayNightTransition;

        private PendingTargetMode _targetMode = PendingTargetMode.None;
        private string _pendingCardInstanceId;
        private int? _pendingSummonSlotIndex;
        private string _pendingCastMode;
        private int? _pendingXValue;
        private object _pendingOverheat;
        private List<string> _pendingEmberGraveIds;
        private string _pendingTimeMode;
        private List<TargetRefDto> _pendingMultiTargets;
        private TargetRefDto _pendingMoveTarget;
        private List<int> _pendingMoveValidSlots;
        private bool _pendingMoveIsFrostSwap;
        private PlayableAbilityOptionDto _pendingAbility;
        private string _pendingPaymentMode;
        private string _pendingResourceColor;
        private List<TargetRefDto> _pendingValidTargets;
        private bool _isDraggingHandCard;
        private bool _isDraggingBlocker;
        private Vector2 _blockerPressScreenPos;
        private string _selectedBlockerId;
        private bool _isHoveringPlayerField;
        private bool _isHoveringOpponentField;
        private readonly RaycastHit[] _raycastHits = new RaycastHit[16];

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
            matchHUD?.BindBattleHand(handUI);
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
            if (gameObject.GetComponent<AssetHotPatchManager>() == null)
                gameObject.AddComponent<AssetHotPatchManager>();
            if (_serverBootstrap == null)
                _serverBootstrap = FindAnyObjectByType<LocalServerBootstrap>(FindObjectsInactive.Include);
            if (authService == null)
                authService = FindAnyObjectByType<FirebaseAuthService>(FindObjectsInactive.Include) ?? gameObject.AddComponent<FirebaseAuthService>();
            if (wsClient != null)
                authService.ConfigureServerUrl(wsClient.HttpBaseUrl);

            diegeticOverlay?.EnsureBuilt();
            // The HUD's hand reference is transient and must be restored on scene load.
            matchHUD?.BindBattleHand(handUI);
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
            if (_plyFieldAuraMat != null) Destroy(_plyFieldAuraMat);
            if (_plyFieldRimMat != null) Destroy(_plyFieldRimMat);
            if (_fieldRimTex != null) Destroy(_fieldRimTex);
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
            BuildPlayerFieldReadyGlowRig(playerFieldShrine);
        }

        private void BuildPlayerFieldReadyGlowRig(Transform shrine)
        {
            if (shrine == null) return;
            BoxCollider shrineCol = shrine.GetComponent<BoxCollider>();
            if (shrineCol == null) shrineCol = shrine.gameObject.AddComponent<BoxCollider>();
            shrineCol.center = new Vector3(0f, 0.12f, 0.12f);
            shrineCol.size = new Vector3(1.38f, 0.36f, 1.48f);

            _fieldPropBlock = new MaterialPropertyBlock();
            _fieldRimTex = CreateFieldRimGlowTexture();

            Vector3 center = shrine.position;

            // 1. Soft under-glow aura quad around pedestal
            GameObject auraGo = GameObject.CreatePrimitive(PrimitiveType.Quad);
            auraGo.name = "PlayerFieldAuraQuad";
            Destroy(auraGo.GetComponent<Collider>());
            auraGo.transform.SetParent(shrine, false);
            auraGo.transform.position = new Vector3(center.x, 0.152f, center.z);
            auraGo.transform.rotation = Quaternion.Euler(90f, 0f, 0f);
            auraGo.transform.localScale = new Vector3(1.24f, 1.24f, 1f);
            _plyFieldAuraRenderer = auraGo.GetComponent<Renderer>();
            _plyFieldAuraRenderer.shadowCastingMode = ShadowCastingMode.Off;
            _plyFieldAuraRenderer.receiveShadows = false;
            if (cardAuraMat != null)
            {
                _plyFieldAuraMat = new Material(cardAuraMat);
                _plyFieldAuraMat.renderQueue = (int)RenderQueue.Transparent - 2;
            }
            else
            {
                _plyFieldAuraMat = CreateTransparentAdditiveUnlitMaterial(null, (int)RenderQueue.Transparent - 2);
            }
            _plyFieldAuraRenderer.sharedMaterial = _plyFieldAuraMat;
            auraGo.SetActive(false);

            // 2. Hollow luminous border rim around the Field card art
            GameObject rimGo = GameObject.CreatePrimitive(PrimitiveType.Quad);
            rimGo.name = "PlayerFieldRimQuad";
            Destroy(rimGo.GetComponent<Collider>());
            rimGo.transform.SetParent(shrine, false);
            rimGo.transform.position = new Vector3(center.x, 0.166f, center.z);
            rimGo.transform.rotation = Quaternion.Euler(90f, 0f, 0f);
            rimGo.transform.localScale = new Vector3(0.96f, 0.96f, 1f);
            _plyFieldRimRenderer = rimGo.GetComponent<Renderer>();
            _plyFieldRimRenderer.shadowCastingMode = ShadowCastingMode.Off;
            _plyFieldRimRenderer.receiveShadows = false;
            _plyFieldRimMat = CreateTransparentAdditiveUnlitMaterial(_fieldRimTex, (int)RenderQueue.Transparent + 2);
            _plyFieldRimRenderer.sharedMaterial = _plyFieldRimMat;
            rimGo.SetActive(false);

            // 3. Dedicated warm arcane PointLight illuminating the shrine when activatable
            GameObject lightGo = new GameObject("PlayerFieldReadyLight");
            lightGo.transform.SetParent(shrine, false);
            lightGo.transform.position = new Vector3(center.x, 0.62f, center.z);
            _plyFieldReadyLight = lightGo.AddComponent<Light>();
            _plyFieldReadyLight.type = LightType.Point;
            _plyFieldReadyLight.range = 2.4f;
            _plyFieldReadyLight.intensity = 0f;
            _plyFieldReadyLight.shadows = LightShadows.None;
            _plyFieldReadyLight.enabled = false;

            // 4. Gentle rising arcane sparkles
            GameObject psGo = new GameObject("PlayerFieldReadyParticles");
            psGo.transform.SetParent(shrine, false);
            psGo.transform.position = new Vector3(center.x, 0.18f, center.z);
            _plyFieldReadyParticles = psGo.AddComponent<ParticleSystem>();
            _plyFieldReadyParticles.Stop(true, ParticleSystemStopBehavior.StopEmittingAndClear);
            var main = _plyFieldReadyParticles.main;
            main.playOnAwake = false;
            main.loop = true;
            main.duration = 2.0f;
            main.startLifetime = 1.15f;
            main.startSpeed = 0.28f;
            main.startSize = 0.08f;
            main.maxParticles = 32;
            main.simulationSpace = ParticleSystemSimulationSpace.World;
            var emission = _plyFieldReadyParticles.emission;
            emission.rateOverTime = 14f;
            var shape = _plyFieldReadyParticles.shape;
            shape.shapeType = ParticleSystemShapeType.Box;
            shape.scale = new Vector3(0.88f, 0.05f, 0.88f);
            var vel = _plyFieldReadyParticles.velocityOverLifetime;
            vel.enabled = true;
            vel.y = 0.25f;
            var psRend = psGo.GetComponent<ParticleSystemRenderer>();
            if (psRend != null && cardAuraMat != null)
            {
                psRend.sharedMaterial = cardAuraMat;
                psRend.shadowCastingMode = ShadowCastingMode.Off;
                psRend.receiveShadows = false;
            }
            _plyFieldReadyParticles.Stop(true, ParticleSystemStopBehavior.StopEmittingAndClear);

            // 5. Crisp WorldSpace "⚡ ใช้ฟิลด์" indicator pill above the shrine
            GameObject pillCanvasGo = new GameObject("PlayerFieldReadyPill");
            pillCanvasGo.transform.SetParent(shrine, false);
            pillCanvasGo.transform.position = new Vector3(center.x, 0.19f, center.z + 0.44f);
            pillCanvasGo.transform.rotation = Quaternion.Euler(90f, 0f, 0f);
            pillCanvasGo.transform.localScale = Vector3.one * 0.0045f;
            Canvas pillCanvas = pillCanvasGo.AddComponent<Canvas>();
            pillCanvas.renderMode = RenderMode.WorldSpace;
            pillCanvas.sortingOrder = 4;
            RectTransform cRect = pillCanvasGo.GetComponent<RectTransform>();
            cRect.sizeDelta = new Vector2(124f, 32f);

            GameObject pillBgGo = new GameObject("PillBg");
            pillBgGo.transform.SetParent(cRect, false);
            RectTransform pillRect = pillBgGo.AddComponent<RectTransform>();
            pillRect.anchorMin = new Vector2(0.5f, 0.5f);
            pillRect.anchorMax = new Vector2(0.5f, 0.5f);
            pillRect.sizeDelta = new Vector2(114f, 26f);
            _plyFieldReadyPillBg = pillBgGo.AddComponent<Image>();
            _plyFieldReadyPillBg.sprite = FantasyUiArt.PillSprite;
            _plyFieldReadyPillBg.type = Image.Type.Sliced;
            _plyFieldReadyPillBg.color = new Color(0.24f, 0.14f, 0.42f, 0.96f);
            _plyFieldReadyPillBg.raycastTarget = false;
            _plyFieldReadyPillRim = pillBgGo.AddComponent<Outline>();
            _plyFieldReadyPillRim.effectColor = new Color(1.0f, 0.86f, 0.30f, 1f);
            _plyFieldReadyPillRim.effectDistance = new Vector2(1.4f, -1.4f);

            GameObject pillLblGo = new GameObject("Label");
            pillLblGo.transform.SetParent(pillRect, false);
            RectTransform lblRect = pillLblGo.AddComponent<RectTransform>();
            lblRect.anchorMin = Vector2.zero;
            lblRect.anchorMax = Vector2.one;
            lblRect.offsetMin = Vector2.zero;
            lblRect.offsetMax = Vector2.zero;
            Text lbl = pillLblGo.AddComponent<Text>();
            lbl.font = ArenaFontProvider.GetFont();
            lbl.fontSize = 13;
            lbl.fontStyle = FontStyle.Bold;
            lbl.alignment = TextAnchor.MiddleCenter;
            lbl.color = new Color(1.0f, 0.95f, 0.70f, 1f);
            lbl.text = "⚡ ใช้ฟิลด์";
            lbl.raycastTarget = false;

            _plyFieldReadyPillGo = pillCanvasGo;
            _plyFieldReadyPillGo.SetActive(false);
        }

        private static Material CreateTransparentAdditiveUnlitMaterial(Texture2D tex, int renderQueue)
        {
            Shader shader = Shader.Find("Universal Render Pipeline/Unlit");
            if (shader == null) shader = Shader.Find("Sprites/Default");
            Material mat = new Material(shader);
            if (tex != null && mat.HasProperty("_BaseMap")) mat.SetTexture("_BaseMap", tex);
            if (mat.HasProperty("_BaseColor")) mat.SetColor("_BaseColor", Color.white);
            if (mat.HasProperty("_Surface")) mat.SetFloat("_Surface", 1f);
            mat.SetOverrideTag("RenderType", "Transparent");
            if (mat.HasProperty("_SrcBlend")) mat.SetInt("_SrcBlend", (int)BlendMode.SrcAlpha);
            if (mat.HasProperty("_DstBlend")) mat.SetInt("_DstBlend", (int)BlendMode.One);
            if (mat.HasProperty("_ZWrite")) mat.SetInt("_ZWrite", 0);
            mat.EnableKeyword("_SURFACE_TYPE_TRANSPARENT");
            mat.renderQueue = renderQueue;
            return mat;
        }

        private static Texture2D CreateFieldRimGlowTexture()
        {
            const int size = 128;
            var tex = new Texture2D(size, size, TextureFormat.RGBA32, false)
            {
                name = "PlayerFieldRimGlow",
                wrapMode = TextureWrapMode.Clamp,
                hideFlags = HideFlags.HideAndDontSave
            };
            var pixels = new Color32[size * size];
            for (int y = 0; y < size; y++)
            {
                float ny = Mathf.Abs((y / (float)(size - 1)) * 2f - 1f);
                for (int x = 0; x < size; x++)
                {
                    float nx = Mathf.Abs((x / (float)(size - 1)) * 2f - 1f);
                    float edge = Mathf.Max(nx, ny);
                    float ring = Mathf.Clamp01((edge - 0.72f) / 0.18f) * Mathf.Clamp01((1.0f - edge) / 0.08f);
                    float softOuter = Mathf.Clamp01((edge - 0.62f) / 0.28f) * (1f - Mathf.SmoothStep(0.90f, 1.0f, edge)) * 0.65f;
                    float alpha = Mathf.Clamp01(Mathf.Max(ring, softOuter));
                    pixels[y * size + x] = new Color(1f, 1f, 1f, alpha);
                }
            }
            tex.SetPixels32(pixels);
            tex.Apply(false, true);
            return tex;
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
            {
                authService.OnAuthStateChanged += HandleAuthStateChanged;
                authService.OnCloudDecksSynced += HandleCloudDecksSynced;
            }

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
                matchHUD.OnResyncClicked += TriggerManualResync;
                matchHUD.OnReconnectNowClicked += TriggerReconnectNow;
                matchHUD.OnReturnToLobbyClicked += ReturnToLobbyFromDisconnect;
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
                {
                    if (ids != null)
                        wsClient?.SendAction(new { type = "RESOLVE_DRAW_HAND_CHOICE", playerId = "player", instanceId = primaryId, instanceIds = ids });
                    else
                        wsClient?.SendAction(new { type = "RESOLVE_DRAW_HAND_CHOICE", playerId = "player", instanceId = primaryId });
                };
                choiceModals.OnModalCardHovered += HandleModalCardHovered;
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
                matchHUD.OnResyncClicked -= TriggerManualResync;
                matchHUD.OnReconnectNowClicked -= TriggerReconnectNow;
                matchHUD.OnReturnToLobbyClicked -= ReturnToLobbyFromDisconnect;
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
            {
                authService.OnAuthStateChanged -= HandleAuthStateChanged;
                authService.OnCloudDecksSynced -= HandleCloudDecksSynced;
            }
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
            if (choiceModals != null)
            {
                choiceModals.OnModalCardHovered -= HandleModalCardHovered;
            }
        }

        private void HandleModalCardHovered(string cardId, bool entered)
        {
            if (entered && !string.IsNullOrEmpty(cardId))
            {
                matchHUD?.ShowHoverPreview(cardId);
            }
            else if (!entered && _hoveredCard == null && _hoveredHandCard == null && !_isHoveringPlayerField && !_isHoveringOpponentField)
            {
                matchHUD?.HideHoverPreview();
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
        private void HandleReconnectClicked()
        {
            if (_serverBootstrap != null) _serverBootstrap.EnsureLocalServerForReconnect();
            else wsClient?.Connect();
        }
        private void HandleLobbyAutoPickChanged(bool enabled) => matchHUD?.SetAutoPickMana(enabled);
        private void HandleLobbyHighFxChanged(bool enabled) => matchHUD?.SetHighFx(enabled);
        private void HandleLobbyBotTurnTimerChanged(bool enabled) => _botTurnTimerEnabled = enabled;

        private void HandleLobbyServerModeChanged(bool useOnline)
        {
            if (_serverBootstrap == null)
                _serverBootstrap = FindAnyObjectByType<LocalServerBootstrap>(FindObjectsInactive.Include);
            if (_serverBootstrap == null || (_state != null && _state.phase != "GAME_OVER")) return;
            if (_serverBootstrap.IsOnlineMode == useOnline && wsClient != null && wsClient.IsConnected) return;
            _serverBootstrap.SwitchServerMode(useOnline);
            if (wsClient != null)
            {
                authService?.ConfigureServerUrl(wsClient.HttpBaseUrl);
                lobbyUI?.SetServerModeVisuals(useOnline, wsClient.ServerUrl);
                lobbyUI?.SetConnectionStatus(false, useOnline ? "กำลังเชื่อมต่อออนไลน์..." : "กำลังเริ่มเกมออฟไลน์...", 0);
            }
        }

        private void HandleAuthStateChanged()
        {
            if (authService != null && wsClient != null)
                wsClient.SetAuthSession(authService.EffectiveDisplayName, authService.EffectivePlayerId, authService.IdToken);
            lobbyUI?.RefreshAccountVisuals();
        }

        private void HandleCloudDecksSynced()
        {
            lobbyUI?.ReloadAllDecksAndRefresh();
        }

        private void HandleWsConnected()
        {
            lobbyUI?.SetConnectionStatus(true, "Connected", _lastOnlineCount);
            quickStartUI?.SetConnectionStatus(true, "Connected");
        }

        private void HandleWsDisconnected(string msg)
        {
            if (_serverBootstrap != null && _serverBootstrap.IsOnlineMode && _state == null)
            {
                HandleLobbyServerModeChanged(false);
                lobbyUI?.SetConnectionStatus(false, "ออนไลน์ยังไม่พร้อม กำลังเข้าโหมดออฟไลน์", 0);
                return;
            }
            lobbyUI?.SetConnectionStatus(false, $"หลุดการเชื่อมต่อ: {msg}", 0);
            quickStartUI?.SetConnectionStatus(false, $"หลุดการเชื่อมต่อ: {msg}");

            if (_state != null && _state.phase != "GAME_OVER")
            {
                if (matchHUD != null)
                {
                    matchHUD.SetConnectionBanner(true, "⚠ ขาดการเชื่อมต่อ — กำลังเชื่อมต่อใหม่...", false);
                    RefreshLegalityOverlays();
                }
                if (_autoReconnectRoutine == null)
                    _autoReconnectRoutine = StartCoroutine(CoAutoReconnectInMatch());
            }
        }

        private void HandleWelcome(ServerEnvelopeBase env)
        {
            if (env == null) return;
            _lastOnlineCount = env.onlineCount;
            lobbyUI?.SetConnectionStatus(true, "Connected", _lastOnlineCount);

            if (_state != null && _state.phase != "GAME_OVER" && !string.IsNullOrEmpty(_activeMatchSessionToken))
            {
                wsClient?.SendReconnect(_activeMatchSessionToken);
                return;
            }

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
            matchHUD?.ShowToast($"⚠ {message}", new Color(1f, 0.42f, 0.36f, 1f), 3.6f);
            vfxManager?.SpawnFloatingText(new Vector3(0f, 0.8f, 0f), message, new Color(1f, 0.42f, 0.36f, 1f));
            if (_state != null && (_state.pendingDrawHandChoice != null || _state.pendingBoardKeepChoice != null))
            {
                _lastChoicePromptSignature = null;
                CheckMandatoryModalsAndAutoPick(_state, fromPlayOptions: true);
            }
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

        private void ResetDayNightTransitionState()
        {
            if (_dayNightTransitionRoutine != null)
            {
                StopCoroutine(_dayNightTransitionRoutine);
                _dayNightTransitionRoutine = null;
            }
            if (_clumsyDiscardRoutine != null)
            {
                StopCoroutine(_clumsyDiscardRoutine);
                _clumsyDiscardRoutine = null;
            }
            if (handUI != null) handUI.InteractionLocked = false;
            diegeticOverlay?.SetPlayerGraveyardCountOverride(null);
            if (_packetDrainRoutine != null)
            {
                StopCoroutine(_packetDrainRoutine);
                _packetDrainRoutine = null;
            }
            _queuedServerPackets.Clear();
            ClearAllSuppressedSleepVisuals();
            matchHUD?.ClearHeroVitalsOverrides();
            _isDraggingHandCard = false;
            _isDraggingBlocker = false;
            _hasPendingDayNightTransition = false;
            _isHoldingForDayNightTransition = false;
            _isReplayingQueuedPackets = false;
            _pendingTimeOfDay = null;
            _pendingDayNightTurnsElapsed = 0;
            _pendingInLiveMatch = false;
            _appliedMatchTimeOfDay = null;
            _lastCombatEndRealtime = -10f;
        }

        private void HandleMatchClosed(ServerEnvelopeBase env)
        {
            PlayerPrefs.DeleteKey(PvpSessionTokenPrefKey);
            _activeMatchSessionToken = null;
            if (_autoReconnectRoutine != null)
            {
                StopCoroutine(_autoReconnectRoutine);
                _autoReconnectRoutine = null;
            }
            matchHUD?.SetConnectionBanner(false, null, false);
            _state = null;
            _playOptions = null;
            _lastAutoSkippedCombatTurnKey = null;
            _hasValidPlayerFieldAbility = false;
            _isHoveringPlayerField = false;
            _isHoveringOpponentField = false;
            SetFieldReadyGlowActive(false);
            diegeticOverlay?.SetGraveyardReadyGlow(false);
            ResetDayNightTransitionState();
            _recapEntries.Clear();
            _recapIds.Clear();
            _pvpRewardBanner = null;
            _activePveNpcId = null;
            _activePveGlobalStage = 0;
            _pendingPveNpcId = null;
            _pendingPveGlobalStage = 0;
            _activeTutorialLessonId = null;
            _tutorialCompleted = false;
            _isDraggingHandCard = false;
            ClearAllBoardCards();
            ClearTargetMode();
            handUI?.ClearHand();
            choiceModals?.Hide();
            matchHUD?.HideTutorialOverlay();
            matchHUD?.SetVisible(false);
            vfxManager?.ClearEntrances();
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
            if (env == null) return;
            bool isResync = _state != null && env.state != null && _state.matchId == env.state.matchId;

            if (!string.IsNullOrEmpty(env.sessionToken))
                _activeMatchSessionToken = env.sessionToken;

            if (_autoReconnectRoutine != null)
            {
                StopCoroutine(_autoReconnectRoutine);
                _autoReconnectRoutine = null;
            }
            matchHUD?.SetConnectionBanner(false, null, false);

            if (env.state != null && string.IsNullOrEmpty(env.state.aiDifficulty) && !string.IsNullOrEmpty(env.sessionToken))
            {
                PlayerPrefs.SetString(PvpSessionTokenPrefKey, env.sessionToken);
                PlayerPrefs.Save();
            }
            else if (env.state != null && !string.IsNullOrEmpty(env.state.aiDifficulty))
            {
                PlayerPrefs.DeleteKey(PvpSessionTokenPrefKey);
            }

            if (!isResync)
            {
                _recapEntries.Clear();
                _recapIds.Clear();
                _pvpRewardBanner = null;
                _activeTutorialLessonId = null;
                _tutorialCompleted = false;
                matchHUD?.HideTutorialOverlay();

                bool isPveMatch = env.state != null && (env.state.pveObjective != null || (env.state.pveNpcStage ?? 0) > 0);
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
                matchHUD?.ClearLog();
            }
            else
            {
                _lastChoicePromptSignature = null;
                choiceModals?.Hide();
            }

            ResetDayNightTransitionState();
            _isDraggingHandCard = false;
            ClearAllBoardCards();
            ClearTargetMode();
            lobbyUI?.Hide();
            quickStartUI?.Hide();
            lobbyCamera?.SetLobbyMode(false);
            ApplyServerState(env.state, env.events, env.options);
            if (isResync)
                matchHUD?.ShowToast("★ รีซิงก์สถานะสำเร็จแล้ว", new Color(0.42f, 0.96f, 0.62f, 1f), 2.5f);
        }

        private void HandleStateUpdate(ServerEnvelopeBase env)
        {
            if (env?.state == null) return;

            if (_isHoldingForDayNightTransition ||
                _isReplayingQueuedPackets ||
                _queuedServerPackets.Count > 0 ||
                _combatPlaybackRoutine != null ||
                _clumsyDiscardRoutine != null)
            {
                _queuedServerPackets.Enqueue(new QueuedServerPacket { IsStateUpdate = true, Envelope = env });
                return;
            }

            ApplyServerState(env.state, env.events, env.options);
        }

        private void HandleTimerSync(ServerEnvelopeBase env)
        {
            matchHUD?.SyncTimerOnly(env.clock);
        }

        private void HandlePlayOptions(ServerEnvelopeBase env)
        {
            if (_isHoldingForDayNightTransition ||
                _isReplayingQueuedPackets ||
                _queuedServerPackets.Count > 0 ||
                _combatPlaybackRoutine != null ||
                _clumsyDiscardRoutine != null)
            {
                _queuedServerPackets.Enqueue(new QueuedServerPacket { IsStateUpdate = false, Envelope = env });
                return;
            }

            _playOptions = env.options;
            if (_state != null && !IsGameplayPausedForDayNight)
            {
                RefreshLegalityOverlays();
                TryAutoSkipEmptyCombat();
                CheckMandatoryModalsAndAutoPick(_state, fromPlayOptions: true);
            }
        }

        public void StartDefaultBotMatch() => StartBotMatch("white_deck", "red_deck", "hard");

        public void SetAutoPickMana(bool enabled) => matchHUD?.SetAutoPickMana(enabled);

        public void PickDefaultWhiteMana() => PickTurnMana("WHITE");

        public void QuickEndTurn()
        {
            if (IsGameplayPausedForDayNight) return;
            wsClient?.SendAction(new { type = "END_TURN", playerId = "player" });
        }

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
            if (IsGameplayPausedForDayNight) return;
            if (_state == null || _state.phase != "PLAYING" || _state.turnStep != "MANA_PICK") return;
            wsClient?.SendAction(new { type = "PICK_TURN_MANA", playerId = "player", color });
        }

        public void TriggerPrimaryAction()
        {
            if (IsGameplayPausedForDayNight) return;
            if (_state == null || _state.phase != "PLAYING") return;
            ClearTargetMode();
            switch (_state.turnStep)
            {
                case "MAIN_1":
                    if (_state.activePlayer != "player" || _playOptions?.actingSeat != "player" ||
                        _state.pendingBoardKeepChoice != null || _state.pendingDrawHandChoice != null) break;
                    if (_playOptions.attackableMinionIds == null || _playOptions.attackableMinionIds.Count == 0)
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
            if (IsGameplayPausedForDayNight) return;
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
            if (IsGameplayPausedForDayNight) return;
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

        private void ApplyServerState(ServerGameState nextState, List<GameEventDto> events, ProjectedPlayOptionsDto options = null)
        {
            if (nextState == null) return;
            _playOptions = options; // A previous state never decides which cards this state can play.

            if (_combatPlaybackRoutine != null)
            {
                StopCoroutine(_combatPlaybackRoutine);
                _combatPlaybackRoutine = null;
                _playbackCombatSnapshot = null;
                _lastCombatEndRealtime = Time.realtimeSinceStartup;
                FlushPendingDyingViews();
            }
            _showcaseCombatOverride = null;

            bool hasPrevVitals = _state?.players != null &&
                                 _state.players.TryGetValue("player", out var prevPlyState) &&
                                 _state.players.TryGetValue("ai", out var prevAiState);
            int prevPlyHp = hasPrevVitals && _state.players["player"]?.hero != null ? _state.players["player"].hero.hp : 0;
            int prevPlyArmor = hasPrevVitals && _state.players["player"]?.hero != null ? _state.players["player"].hero.armor : 0;
            int prevOppHp = hasPrevVitals && _state.players["ai"]?.hero != null ? _state.players["ai"].hero.hp : 0;
            int prevOppArmor = hasPrevVitals && _state.players["ai"]?.hero != null ? _state.players["ai"].hero.armor : 0;

            // This spell adds cards directly rather than creating CARD_DRAWN events.
            // Only diff the visible local hand, never inspect the other player's hand.
            bool[] codexVolumes = null;
            if (events != null && events.Exists(e => e?.type == "SPELL_CAST" &&
                e.cardId == ArcaneCodexSignature.CardId && e.playerId == "player") &&
                _state?.players != null && _state.players.TryGetValue("player", out var priorCodexPlayer) &&
                nextState.players != null && nextState.players.TryGetValue("player", out var updatedCodexPlayer))
            {
                codexVolumes = ArcaneCodexSignature.NewLocalVolumes(priorCodexPlayer?.hand, updatedCodexPlayer?.hand);
            }
            Dictionary<string, int> priorDomeCharges = null;
            if (vfxManager != null && (matchHUD == null || matchHUD.HighFx) &&
                _state?.matchId == nextState.matchId && events != null &&
                events.Exists(e => e != null && e.amount > 0 && (e.type is "HEALING_DONE" or "HEAL_APPLIED")))
            {
                foreach (var view in _boardById.Values)
                {
                    if (!view || view.CardId != CathedralGlassSignature.CardId || view.ServerMinion == null) continue;
                    priorDomeCharges ??= new Dictionary<string, int>();
                    priorDomeCharges[view.ServerMinion.instanceId] = view.ServerMinion.whiteDomeCharges ?? 0;
                }
            }
            ServerCombatState prevCombat = _state?.combat;
            _state = nextState;
            RefreshTitanSlotLocks(nextState);

            bool isFirstMatchState = string.IsNullOrEmpty(_appliedMatchTimeOfDay);
            bool timeChanged = !isFirstMatchState && !string.Equals(_appliedMatchTimeOfDay, nextState.timeOfDay, StringComparison.OrdinalIgnoreCase);
            bool inMatchSession = nextState.phase == "PLAYING" || nextState.phase == "MULLIGAN";
            bool serverIsNight = string.Equals(nextState.timeOfDay, "NIGHT", StringComparison.OrdinalIgnoreCase);

            if (isFirstMatchState)
            {
                _appliedMatchTimeOfDay = nextState.timeOfDay;
                if (dayNightController != null)
                {
                    dayNightController.ApplyImmediate(serverIsNight ? 1f : 0f);
                    dayNightController.SetCycleProgress(nextState.dayNightTurnsElapsed / 10f, immediate: true);
                }

                dayNightUI?.SyncMatchTime(nextState.timeOfDay, nextState.dayNightTurnsElapsed, inMatchSession);

                if (nextState.phase == "PLAYING")
                    audioManager?.PlayBgm(serverIsNight ? "night" : "day");
            }
            else if (timeChanged)
            {
                _appliedMatchTimeOfDay = nextState.timeOfDay;
                if (nextState.phase == "PLAYING")
                {
                    if (_dayNightTransitionRoutine != null)
                    {
                        StopCoroutine(_dayNightTransitionRoutine);
                        _dayNightTransitionRoutine = null;
                    }
                    _hasPendingDayNightTransition = true;
                    _isHoldingForDayNightTransition = true;
                    _pendingTimeOfDay = nextState.timeOfDay;
                    _pendingDayNightTurnsElapsed = nextState.dayNightTurnsElapsed;
                    _pendingInLiveMatch = true;
                    ClearTargetMode();
                }
                else
                {
                    if (dayNightController != null)
                    {
                        dayNightController.SetNightMode(serverIsNight, 0f);
                        dayNightController.SetCycleProgress(nextState.dayNightTurnsElapsed / 10f, immediate: false);
                    }
                    dayNightUI?.SyncMatchTime(nextState.timeOfDay, nextState.dayNightTurnsElapsed, inMatchSession);
                }
            }
            else
            {
                if (_hasPendingDayNightTransition)
                {
                    _pendingDayNightTurnsElapsed = nextState.dayNightTurnsElapsed;
                    _pendingInLiveMatch = nextState.phase == "PLAYING";
                }
                else
                {
                    if (dayNightController != null)
                    {
                        if (dayNightController.IsNight != serverIsNight)
                            dayNightController.SetNightMode(serverIsNight, 0f);
                        dayNightController.SetCycleProgress(nextState.dayNightTurnsElapsed / 10f, immediate: false);
                    }
                    dayNightUI?.SyncMatchTime(nextState.timeOfDay, nextState.dayNightTurnsElapsed, inMatchSession);
                    if (nextState.phase == "PLAYING")
                        audioManager?.PlayBgm(serverIsNight ? "night" : "day");
                }
            }

            bool hasStrikes = false;
            bool hasCombatSequence = false;
            bool sawDeathOrFinal = false;
            var finalTriggerEvents = new List<GameEventDto>();
            var deferredSummonEvents = new List<GameEventDto>();
            var deferredSummonIds = new HashSet<string>();

            if (events != null)
            {
                for (int i = 0; i < events.Count; i++)
                {
                    GameEventDto ev = events[i];
                    string t = ev?.type;
                    if (t == "COMBAT_STRIKE") hasStrikes = true;
                    if (t == "COMBAT_STRIKE" || t == "DAMAGE_DEALT" || t == "STATUS_TRIGGERED" || t == "MINION_DIED" || t == "POISON_LETHAL" || t == "FINAL_TRIGGER_FIRED")
                        hasCombatSequence = true;
                    if (t == "MINION_DIED" || t == "POISON_LETHAL" || t == "FINAL_TRIGGER_FIRED")
                        sawDeathOrFinal = true;
                    if (t == "FINAL_TRIGGER_FIRED")
                        finalTriggerEvents.Add(ev);
                    if (t == "MINION_SUMMONED" && sawDeathOrFinal && !string.IsNullOrEmpty(ev.instanceId))
                    {
                        deferredSummonIds.Add(ev.instanceId);
                        deferredSummonEvents.Add(ev);
                    }
                }
            }

            HashSet<string> alreadyAsleepIds = null;
            bool deferSleepForPhase = timeChanged && nextState.phase == "PLAYING";
            if (deferSleepForPhase)
            {
                alreadyAsleepIds = new HashSet<string>();
                foreach (var kv in _boardById)
                {
                    if (kv.Value != null && (kv.Value.ServerMinion?.statuses?.sleep ?? 0) > 0)
                        alreadyAsleepIds.Add(kv.Key);
                }
            }

            List<string> removedIds = ReconcileBoard(nextState, deferDeaths: true, skipStatSync: hasStrikes, deferredSpawnIds: deferredSummonIds);
            if (removedIds.Count > 0) hasCombatSequence = true;

            if (removedIds.Count == 0)
                diegeticOverlay?.SyncState(nextState);

            if (deferSleepForPhase)
            {
                _pendingPhaseSleepTargetIds.Clear();
                var sleepTargetSet = new HashSet<string>();
                if (events != null)
                {
                    for (int i = 0; i < events.Count; i++)
                    {
                        var ev = events[i];
                        if (ev != null &&
                            ev.type == "STATUS_APPLIED" &&
                            string.Equals(ev.status, "sleep", StringComparison.OrdinalIgnoreCase) &&
                            ev.target?.kind == "MINION" &&
                            !string.IsNullOrEmpty(ev.target.instanceId))
                        {
                            sleepTargetSet.Add(ev.target.instanceId);
                        }
                    }
                }
                foreach (var kv in _boardById)
                {
                    if (kv.Value != null &&
                        (kv.Value.ServerMinion?.statuses?.sleep ?? 0) > 0 &&
                        (alreadyAsleepIds == null || !alreadyAsleepIds.Contains(kv.Key)))
                    {
                        sleepTargetSet.Add(kv.Key);
                    }
                }
                foreach (string sid in sleepTargetSet)
                {
                    if (_boardById.TryGetValue(sid, out var sv) && sv != null)
                    {
                        sv.SetSuppressSleepVisual(true);
                        _pendingPhaseSleepTargetIds.Add(sid);
                    }
                }
                _pendingPhaseSleepTargetIds.Sort((a, b) =>
                {
                    float ax = _boardById.TryGetValue(a, out var va) && va != null ? va.RestPosition.x : 0f;
                    float bx = _boardById.TryGetValue(b, out var vb) && vb != null ? vb.RestPosition.x : 0f;
                    return ax.CompareTo(bx);
                });
            }

            ReconcileFields(nextState);

            if (_targetMode == PendingTargetMode.SelectBlockerTarget &&
                (nextState.turnStep != "DECLARE_BLOCKERS" ||
                 nextState.combat?.defendingPlayer != "player" ||
                 string.IsNullOrEmpty(_selectedBlockerId) ||
                 !_boardById.ContainsKey(_selectedBlockerId)))
            {
                ClearTargetMode();
            }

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
                if (priorDomeCharges != null)
                    foreach (var saved in priorDomeCharges)
                    {
                        if (!_boardById.TryGetValue(saved.Key, out var view) || !view || view.ServerMinion == null ||
                            view.CardId != CathedralGlassSignature.CardId) continue;
                        CathedralGlassSignature.Charge(vfxManager.transform, view.RestPosition,
                            (view.ServerMinion.whiteDomeCharges ?? 0) - saved.Value);
                    }
                CollectRecapEntries(nextState, events);
                TriggerOpponentCardReveal(events);
                ReplayImmediateEventVfx(events, deferredSummonIds, deferSleepVfx: deferSleepForPhase, deferCombatReactionVfx: hasCombatSequence, codexVolumes: codexVolumes);
                matchHUD?.AppendActionLogLines(events);
            }

            var clumsyDiscardedCards = new List<ServerCardInstance>();
            if (events != null && nextState.phase == "PLAYING" &&
                nextState.players != null && nextState.players.TryGetValue("player", out ServerPlayerState plyForDraw))
            {
                var handIdSet = new HashSet<string>();
                if (plyForDraw.hand != null)
                {
                    for (int h = 0; h < plyForDraw.hand.Count; h++)
                        if (plyForDraw.hand[h] != null && !string.IsNullOrEmpty(plyForDraw.hand[h].instanceId))
                            handIdSet.Add(plyForDraw.hand[h].instanceId);
                }
                for (int i = 0; i < events.Count; i++)
                {
                    GameEventDto ev = events[i];
                    if (ev != null &&
                        ev.type == "CARD_DRAWN" &&
                        ev.playerId == "player" &&
                        !string.IsNullOrEmpty(ev.instanceId) &&
                        !string.IsNullOrEmpty(ev.cardId) &&
                        ev.cardId != "hidden_card" &&
                        !handIdSet.Contains(ev.instanceId))
                    {
                        clumsyDiscardedCards.Add(new ServerCardInstance
                        {
                            instanceId = ev.instanceId,
                            cardId = ev.cardId
                        });
                    }
                }
            }

            if (hasCombatSequence)
            {
                if (hasPrevVitals)
                {
                    matchHUD?.SetHeroVitalsOverride(true, prevPlyHp, prevPlyArmor);
                    matchHUD?.SetHeroVitalsOverride(false, prevOppHp, prevOppArmor);
                }
                _combatPlaybackRoutine = StartCoroutine(CoPlayCombatSequence(
                    events, prevCombat, removedIds, finalTriggerEvents, deferredSummonEvents, deferredSummonIds,
                    deferSleepForPhase, hasPrevVitals, prevPlyHp, prevPlyArmor, prevOppHp, prevOppArmor));
            }
            else if (clumsyDiscardedCards.Count > 0 && handUI != null)
            {
                int finalGyCount = nextState.players.TryGetValue("player", out ServerPlayerState plyGy) && plyGy.graveyard != null
                    ? plyGy.graveyard.Count
                    : clumsyDiscardedCards.Count;
                _clumsyDiscardRoutine = StartCoroutine(CoPlayClumsyDrawThenDiscardSequence(clumsyDiscardedCards, finalGyCount));
            }
            else
            {
                if (_hasPendingDayNightTransition && _dayNightTransitionRoutine == null)
                {
                    float pause = (Time.realtimeSinceStartup - _lastCombatEndRealtime) <= RecentCombatWindowSeconds
                        ? DayNightPostCombatPauseSeconds
                        : DayNightIdlePauseSeconds;
                    _dayNightTransitionRoutine = StartCoroutine(CoPlayDayNightTransitionAndResume(pause));
                }
                RefreshLegalityOverlays();
            }

            if (!IsGameplayPausedForDayNight && _combatPlaybackRoutine == null && _clumsyDiscardRoutine == null)
            {
                if (options != null) TryAutoSkipEmptyCombat();
                CheckMandatoryModalsAndAutoPick(nextState, fromPlayOptions: options != null);
            }
        }

        private void RefreshLegalityOverlays()
        {
            if (_state == null) return;

            if (_clumsyDiscardRoutine == null && _state.phase != "MULLIGAN" && _state.players.TryGetValue("player", out ServerPlayerState ply))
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

                var handAvailability = new Dictionary<string, HandCardAvailability>();
                var arrowDragIds = new HashSet<string>();
                var effectiveCostById = new Dictionary<string, int>();
                if (_playOptions?.playableHand != null)
                {
                    for (int i = 0; i < _playOptions.playableHand.Count; i++)
                    {
                        var opt = _playOptions.playableHand[i];
                        if (opt == null || string.IsNullOrEmpty(opt.instanceId)) continue;
                        if (opt.effectiveCost.HasValue)
                            effectiveCostById[opt.instanceId] = opt.effectiveCost.Value;

                        var availability = HandCardUI.ClassifyServerAvailability(opt, IsGameplayPausedForDayNight);
                        handAvailability[opt.instanceId] = availability;
                        if (availability != HandCardAvailability.Ready) continue;

                        handCardIds.TryGetValue(opt.instanceId, out string cid);
                        EngineCardDefinition def = StreamingCardCatalog.GetCard(cid);
                        if (opt.requiresTarget || (def != null && def.IsCreature))
                            arrowDragIds.Add(opt.instanceId);
                    }
                }
                if (handUI != null && diegeticOverlay != null &&
                    diegeticOverlay.TryGetPlayerDeckLocalPosition(handUI.FanContainer, out Vector2 deckLocalPos))
                {
                    handUI.SetDeckSpawnLocalPosition(deckLocalPos);
                }
                handUI?.SyncServerHand(ply.hand, handAvailability, _pendingCardInstanceId, effectiveCostById);
                handUI?.SetArrowDragIds(arrowDragIds);
            }

            // Sync stats & combat highlights onto 3D board cards
            var attackableSet = !IsGameplayPausedForDayNight
                ? new HashSet<string>(_playOptions?.attackableMinionIds ?? new List<string>())
                : new HashSet<string>();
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
            if (!IsGameplayPausedForDayNight && _state.turnStep == "DECLARE_BLOCKERS" && _playOptions?.blockOptions != null)
            {
                foreach (string blkId in _playOptions.blockOptions.Keys)
                    blockableSet.Add(blkId);
            }

            bool hasValidFieldAb = false;
            bool hasValidGraveyardAb = false;
            var validAbilityIds = new HashSet<string>();
            if (!IsGameplayPausedForDayNight && _playOptions?.playableAbilities != null)
            {
                for (int i = 0; i < _playOptions.playableAbilities.Count; i++)
                {
                    var ab = _playOptions.playableAbilities[i];
                    if (ab == null || !ab.valid) continue;
                    if (!string.IsNullOrEmpty(ab.instanceId))
                        validAbilityIds.Add(ab.instanceId);
                    if (ab.sourceKind == "FIELD")
                        hasValidFieldAb = true;
                    else if (ab.sourceKind == "GRAVEYARD")
                        hasValidGraveyardAb = true;
                }
            }

            bool showGraveyardReadyGlow = !IsGameplayPausedForDayNight &&
                                          hasValidGraveyardAb &&
                                          _state.phase == "PLAYING";
            diegeticOverlay?.SetGraveyardReadyGlow(showGraveyardReadyGlow);

            _hasValidPlayerFieldAbility = !IsGameplayPausedForDayNight &&
                                          hasValidFieldAb &&
                                          _state.phase == "PLAYING" &&
                                          _state.players != null &&
                                          _state.players.TryGetValue("player", out var playerFieldState) &&
                                          playerFieldState.field != null;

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

            // Combat Lethal Preview (LoR-style Oracle Eye) during combat declaration / tricks
            bool showCombatPreview = _state.phase == "PLAYING" &&
                                     _combatPlaybackRoutine == null &&
                                     (_state.turnStep == "DECLARE_ATTACKERS" ||
                                      _state.turnStep == "DECLARE_BLOCKERS" ||
                                      _state.turnStep == "COMBAT_TRICKS");
            if (showCombatPreview)
            {
                CombatPreviewResult preview = CombatPreviewCalculator.ComputePreview(_state, _playOptions);
                foreach (var kv in _boardById)
                {
                    if (kv.Value != null)
                        kv.Value.SetLethalPreview(preview.LethalMinionIds.Contains(kv.Key));
                }
                int curPlyHp = _state.players != null && _state.players.TryGetValue("player", out var ps) && ps?.hero != null ? ps.hero.hp : 0;
                int curOppHp = _state.players != null && _state.players.TryGetValue("ai", out var os) && os?.hero != null ? os.hero.hp : 0;
                matchHUD?.SetCombatHeroDamagePreview(preview.PredictedPlayerHeroDamage, preview.PredictedOpponentHeroDamage, curPlyHp, curOppHp);
            }
            else
            {
                foreach (var kv in _boardById)
                {
                    if (kv.Value != null) kv.Value.SetLethalPreview(false);
                }
                matchHUD?.SetCombatHeroDamagePreview(0, 0, 0, 0);
            }

            bool isConnected = wsClient == null || wsClient.IsConnected;
            bool interactionBlocked = !isConnected || IsGameplayPausedForDayNight || _combatPlaybackRoutine != null || _clumsyDiscardRoutine != null;
            string blockedLabel = !isConnected
                ? "ขาดการเชื่อมต่อ..."
                : (IsGameplayPausedForDayNight ? "กำลังเปลี่ยนช่วงเวลา..." : ((_combatPlaybackRoutine != null || _clumsyDiscardRoutine != null) ? "กำลังแสดงผล..." : null));
            matchHUD?.SyncState(_state, _playOptions, _opponentName, interactionBlocked, blockedLabel);
        }

        private void CheckMandatoryModalsAndAutoPick(ServerGameState s, bool fromPlayOptions = false)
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
                var bkSpec = _playOptions?.boardKeepChoice;
                bool specMatches = bkSpec != null &&
                    bkSpec.sourceInstanceId == s.pendingBoardKeepChoice.sourceInstanceId &&
                    bkSpec.outcome == s.pendingBoardKeepChoice.outcome &&
                    bkSpec.midasSecondMove == s.pendingBoardKeepChoice.midasSecondMove;
                if (!specMatches)
                {
                    if (!fromPlayOptions || bkSpec != null)
                        return;
                    bkSpec = null;
                }
                int candCount = bkSpec != null
                    ? (bkSpec.modeOptions?.Count ?? 0) + (bkSpec.slotOptions?.Count ?? 0) + (bkSpec.cardCandidates?.Count ?? 0)
                    : 0;
                string prefix = bkSpec != null ? "BK" : "BK_LEGACY";
                string sig = $"{prefix}_{s.matchId}_{s.turnNumber}_{s.pendingBoardKeepChoice.sourceInstanceId}_{s.pendingBoardKeepChoice.outcome}_{s.pendingBoardKeepChoice.midasSecondMove}_{candCount}";
                if (_lastChoicePromptSignature != sig)
                {
                    _lastChoicePromptSignature = sig;
                    choiceModals?.ShowBoardKeepChoice(s.pendingBoardKeepChoice, s, bkSpec);
                }
                return;
            }

            if (s.pendingDrawHandChoice != null && s.pendingDrawHandChoice.playerId == "player")
            {
                var dhSpec = _playOptions?.drawHandChoice;
                bool specMatches = dhSpec != null &&
                    dhSpec.sourceInstanceId == s.pendingDrawHandChoice.sourceInstanceId &&
                    dhSpec.destination == s.pendingDrawHandChoice.destination;
                if (!specMatches)
                {
                    if (!fromPlayOptions || dhSpec != null)
                        return;
                    dhSpec = null;
                }
                string prefix = dhSpec != null ? "DH" : "DH_LEGACY";
                string sig = $"{prefix}_{s.matchId}_{s.turnNumber}_{s.pendingDrawHandChoice.sourceInstanceId}_{s.pendingDrawHandChoice.destination}_{dhSpec?.cardCandidates?.Count ?? 0}";
                if (_lastChoicePromptSignature != sig && s.players.TryGetValue("player", out ServerPlayerState ply))
                {
                    _lastChoicePromptSignature = sig;
                    choiceModals?.ShowDrawHandChoice(s.pendingDrawHandChoice, ply.hand, dhSpec);
                }
                return;
            }

            if (choiceModals != null && (choiceModals.ActiveModalKind == "BOARD_KEEP" || choiceModals.ActiveModalKind == "DRAW_HAND"))
            {
                _lastChoicePromptSignature = null;
                choiceModals.Hide();
            }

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

        private List<string> ReconcileBoard(
            ServerGameState state,
            bool deferDeaths,
            bool skipStatSync,
            HashSet<string> deferredSpawnIds = null)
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
                        _boardById[m.instanceId] = created;
                        if (deferredSpawnIds != null && deferredSpawnIds.Contains(m.instanceId))
                        {
                            _deferredSummonIds.Add(m.instanceId);
                            created.gameObject.SetActive(false);
                        }
                        else
                        {
                            created.PlaySummonDrop();
                        }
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

        private void RevealAllDeferredSummonViews()
        {
            if (_deferredSummonIds.Count == 0) return;
            foreach (string id in _deferredSummonIds)
            {
                if (_boardById.TryGetValue(id, out var view) && view != null && !view.gameObject.activeSelf)
                {
                    view.gameObject.SetActive(true);
                    view.PlaySummonDrop();
                }
            }
            _deferredSummonIds.Clear();
        }

        private void ClearAllSuppressedSleepVisuals()
        {
            _pendingPhaseSleepTargetIds.Clear();
            foreach (var kv in _boardById)
            {
                if (kv.Value != null)
                    kv.Value.SetSuppressSleepVisual(false);
            }
        }

        private void FlushPendingDyingViews()
        {
            matchHUD?.ClearHeroVitalsOverrides();
            RevealAllDeferredSummonViews();
            if (_state != null)
                diegeticOverlay?.SyncState(_state);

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
            ServerFieldInstance plyField = state.players.TryGetValue("player", out var ply) ? ply.field : null;
            ServerFieldInstance oppField = state.players.TryGetValue("ai", out var ai) ? ai.field : null;

            ApplyFieldOverlay(_plyFieldOverlay, _plyFieldMat, plyField);
            ApplyFieldOverlay(_oppFieldOverlay, _oppFieldMat, oppField);

            if (plyField != null)
            {
                EngineCardDefinition def = StreamingCardCatalog.GetCard(plyField.cardId);
                Color rawAccent = def != null ? def.GetAccentColor() : new Color(1.0f, 0.82f, 0.30f, 1f);
                _plyFieldAccentColor = Color.Lerp(rawAccent, new Color(1.0f, 0.84f, 0.32f, 1f), 0.35f);
            }
            else
            {
                _hasValidPlayerFieldAbility = false;
                SetFieldReadyGlowActive(false);
            }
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

        private static bool IsCombatReactionEventType(string type) =>
            type == "HEAL_APPLIED" ||
            type == "HEALING_DONE" ||
            type == "STATUS_APPLIED" ||
            type == "STATUS_EVOLVED" ||
            type == "MINION_BUFFED" ||
            type == "ARMOR_GAINED" ||
            type == "ARMOR_REMOVED" ||
            type == "HERO_HP_RESET";

        private void ApplyHeroVitalsDamage(
            string heroPlayerId,
            int hpDmg,
            int armorAbsorbed,
            int explicitRemainingHp,
            bool trackHeroVitals,
            ref int plyHp,
            ref int plyArmor,
            ref int oppHp,
            ref int oppArmor)
        {
            if (!trackHeroVitals) return;
            if (heroPlayerId == "player")
            {
                plyArmor = Mathf.Max(0, plyArmor - Mathf.Max(0, armorAbsorbed));
                plyHp = explicitRemainingHp >= 0 ? explicitRemainingHp : Mathf.Max(0, plyHp - Mathf.Max(0, hpDmg));
                matchHUD?.SetHeroVitalsOverride(true, plyHp, plyArmor);
                if (hpDmg > 0) matchHUD?.TriggerHeroHitFlash(hpDmg);
            }
            else if (heroPlayerId == "ai")
            {
                oppArmor = Mathf.Max(0, oppArmor - Mathf.Max(0, armorAbsorbed));
                oppHp = explicitRemainingHp >= 0 ? explicitRemainingHp : Mathf.Max(0, oppHp - Mathf.Max(0, hpDmg));
                matchHUD?.SetHeroVitalsOverride(false, oppHp, oppArmor);
            }
        }

        private void ClassifyTargetRow(TargetRefDto target, string targetId, string fallbackPlayerId, out bool isOpp, out bool isPly)
        {
            isOpp = false;
            isPly = false;
            if (target != null && !string.IsNullOrEmpty(target.playerId))
            {
                if (target.playerId == "ai") { isOpp = true; return; }
                if (target.playerId == "player") { isPly = true; return; }
            }
            string id = target?.kind == "MINION" ? target.instanceId : targetId;
            if (!string.IsNullOrEmpty(id) && TryGetAnyBoardView(id, out BoardCard3DView view) && view != null)
            {
                if (view.RestPosition.z >= 0f) isOpp = true;
                else isPly = true;
                return;
            }
            Vector3 pos = ResolveTargetPosition(target, id, fallbackPlayerId);
            if (pos.z >= 0f) isOpp = true;
            else isPly = true;
        }

        private static string GetEventTargetKey(GameEventDto ev)
        {
            if (ev == null) return string.Empty;
            if (ev.target != null)
            {
                if (ev.target.kind == "MINION" && !string.IsNullOrEmpty(ev.target.instanceId))
                    return "M:" + ev.target.instanceId;
                if (ev.target.kind == "HERO" && !string.IsNullOrEmpty(ev.target.playerId))
                    return "H:" + ev.target.playerId;
            }
            string id = ev.targetInstanceId ?? ev.targetId;
            return string.IsNullOrEmpty(id) ? string.Empty : "M:" + id;
        }

        private static bool IsBlueFrostEventBatch(List<GameEventDto> events)
        {
            if (events == null) return false;
            for (int i = 0; i < events.Count; i++)
            {
                GameEventDto ev = events[i];
                if (ev == null || string.IsNullOrEmpty(ev.cardId)) continue;
                if (ev.type == "SPELL_CAST" || ev.type == "CARD_PLAYED" || ev.type == "ABILITY_ACTIVATED" || ev.type == "MINION_SUMMONED")
                {
                    EngineCardDefinition def = StreamingCardCatalog.GetCard(ev.cardId);
                    if (def != null && string.Equals(def.color, "BLUE", StringComparison.OrdinalIgnoreCase))
                        return true;
                    if (ev.cardId.IndexOf("frost", StringComparison.OrdinalIgnoreCase) >= 0 ||
                        ev.cardId.IndexOf("ice", StringComparison.OrdinalIgnoreCase) >= 0)
                        return true;
                }
            }
            return false;
        }

        private void PlayCombatReactionEvent(
            GameEventDto ev,
            bool deferSleepVfx,
            bool trackHeroVitals,
            ref int plyHp,
            ref int plyArmor,
            ref int oppHp,
            ref int oppArmor,
            bool suppressSingleFreezeVfx = false,
            HashSet<string> damagedTargetKeys = null)
        {
            if (ev == null) return;
            bool fxEnabled = vfxManager != null && (matchHUD == null || matchHUD.HighFx);

            switch (ev.type)
            {
                case "HEAL_APPLIED":
                case "HEALING_DONE":
                {
                    if (trackHeroVitals && ev.target?.kind == "HERO")
                    {
                        if (ev.target.playerId == "player")
                        {
                            plyHp = ev.newHp > 0 ? ev.newHp : plyHp + Mathf.Max(0, ev.amount);
                            matchHUD?.SetHeroVitalsOverride(true, plyHp, plyArmor);
                        }
                        else if (ev.target.playerId == "ai")
                        {
                            oppHp = ev.newHp > 0 ? ev.newHp : oppHp + Mathf.Max(0, ev.amount);
                            matchHUD?.SetHeroVitalsOverride(false, oppHp, oppArmor);
                        }
                    }
                    if (fxEnabled)
                    {
                        Vector3 pos = ResolveTargetPosition(ev.target, ev.targetId, ev.playerId);
                        vfxManager.PlayHealBuffVFX(pos);
                        vfxManager.SpawnFloatingText(pos + Vector3.up * 0.55f, $"+{ev.amount}", new Color(0.34f, 0.98f, 0.56f, 1f));
                        audioManager?.PlaySfx("heal");
                    }
                    break;
                }
                case "HERO_HP_RESET":
                {
                    if (trackHeroVitals)
                    {
                        if (ev.playerId == "player")
                        {
                            plyHp = Mathf.Max(0, ev.newHp);
                            matchHUD?.SetHeroVitalsOverride(true, plyHp, plyArmor);
                        }
                        else if (ev.playerId == "ai")
                        {
                            oppHp = Mathf.Max(0, ev.newHp);
                            matchHUD?.SetHeroVitalsOverride(false, oppHp, oppArmor);
                        }
                    }
                    break;
                }
                case "ARMOR_GAINED":
                case "ARMOR_REMOVED":
                {
                    if (trackHeroVitals && ev.target?.kind == "HERO")
                    {
                        int delta = ev.type == "ARMOR_GAINED" ? Mathf.Max(0, ev.amount) : -Mathf.Max(0, ev.amount);
                        if (ev.target.playerId == "player")
                        {
                            plyArmor = Mathf.Max(0, plyArmor + delta);
                            matchHUD?.SetHeroVitalsOverride(true, plyHp, plyArmor);
                        }
                        else if (ev.target.playerId == "ai")
                        {
                            oppArmor = Mathf.Max(0, oppArmor + delta);
                            matchHUD?.SetHeroVitalsOverride(false, oppHp, oppArmor);
                        }
                    }
                    break;
                }
                case "STATUS_APPLIED":
                {
                    if (deferSleepVfx && string.Equals(ev.status, "sleep", StringComparison.OrdinalIgnoreCase))
                        break;
                    if (fxEnabled)
                    {
                        Vector3 pos = ResolveTargetPosition(ev.target, ev.targetId, ev.sourcePlayerId ?? ev.playerId);
                        GetStatusPopupStyle(ev.status, ev.amount, out string lbl, out Color col);
                        vfxManager.SpawnFloatingText(pos + Vector3.up * 0.64f, lbl, col);
                        if (!suppressSingleFreezeVfx && string.Equals(ev.status, "freeze", StringComparison.OrdinalIgnoreCase))
                        {
                            string tKey = GetEventTargetKey(ev);
                            bool alsoDamaged = damagedTargetKeys != null && !string.IsNullOrEmpty(tKey) && damagedTargetKeys.Contains(tKey);
                            vfxManager.PlayFreezeSingleVFX(pos, dealsDamage: alsoDamaged);
                            audioManager?.PlayColorStrike("BLUE");
                        }
                    }
                    break;
                }
                case "STATUS_EVOLVED":
                {
                    if (fxEnabled)
                    {
                        Vector3 pos = ResolveTargetPosition(ev.target, ev.targetId, ev.playerId);
                        string lbl = ev.toStatus == "combustion" ? "▲ ระเบิดเพลิง!" : "✕ ฉีกขาด!";
                        Color col = ev.toStatus == "combustion" ? new Color(1f, 0.55f, 0.16f, 1f) : new Color(1f, 0.28f, 0.42f, 1f);
                        vfxManager.SpawnFloatingText(pos + Vector3.up * 0.72f, lbl, col);
                    }
                    break;
                }
                case "MINION_BUFFED":
                {
                    if (fxEnabled)
                    {
                        Vector3 pos = ResolveTargetPosition(ev.target, ev.targetInstanceId ?? ev.targetId, ev.playerId);
                        vfxManager.PlayHealBuffVFX(pos);
                    }
                    break;
                }
            }
        }

        private void PlaySpellEffects(List<GameEventDto> events, int index)
        {
            var cast = events[index];
            if (string.IsNullOrEmpty(cast.cardId)) return;
            if (cast.type == "SPELL_CAST" && cast.cardId == TemporalRailwaySignature.CardId)
            {
                bool opposing = cast.playerId == "ai";
                var arrivals = TemporalRailwaySignature.Read(events, index, (id, slot) =>
                    _boardById.TryGetValue(id, out var carView) && carView &&
                    carView.IsPlayerOwner != opposing && carView.ServerMinion?.slotIndex == slot
                        ? (Vector3?)carView.RestPosition : null);
                TemporalRailwaySignature.Play(vfxManager.transform,
                    GetSlotPosition(cast.playerId, 0), GetSlotPosition(cast.playerId, 6), opposing, arrivals);
                return;
            }
            if (cast.type == "FIELD_PLAYED" && cast.cardId == VampireEstateSignature.CardId)
            {
                bool opposing = cast.playerId == "ai";
                var shrine = opposing ? opponentFieldShrine : playerFieldShrine;
                if (VampireEstateSignature.Play(vfxManager.transform,
                    shrine ? shrine.position : Vector3.forward * (opposing ? 1.9f : -1.9f), opposing)) return;
            }
            if (cast.type == "SPELL_CAST" && cast.cardId == FrostWaterHarmonySignature.CardId)
            {
                bool opposing = cast.playerId == "ai";
                var moves = FrostWaterHarmonySignature.Collect(events, index, id =>
                    TryGetAnyBoardView(id, out var view) && view.IsPlayerOwner == opposing
                        ? (Vector3?)view.RestPosition : null,
                    owner => ResolveTargetPosition(new TargetRefDto { kind = "HERO", playerId = owner }, null, cast.playerId));
                var tray = GameObject.Find(opposing ? "OpponentGraveyardTray" : "PlayerGraveyardTray");
                var grave = tray ? tray.transform.position :
                    (!opposing && diegeticOverlay != null ? diegeticOverlay.PlayerGraveyardWorldPosition
                        : new Vector3(4.88f, 0.24f, opposing ? 2.84f : -2.84f));
                FrostWaterHarmonySignature.Play(vfxManager.transform, grave, opposing, moves);
                return;
            }
            if (cast.type == "SPELL_CAST" && cast.cardId == WinterSpeedSignature.CardId)
            {
                bool opposing = cast.playerId == "ai";
                var volley = WinterSpeedSignature.Collect(events, index, id =>
                    TryGetAnyBoardView(id, out var view) && view.IsPlayerOwner == opposing
                        ? (Vector3?)view.RestPosition : null);
                var tray = GameObject.Find(opposing ? "OpponentGraveyardTray" : "PlayerGraveyardTray");
                var grave = tray ? tray.transform.position :
                    (!opposing && diegeticOverlay != null ? diegeticOverlay.PlayerGraveyardWorldPosition
                        : new Vector3(4.88f, 0.24f, opposing ? 2.84f : -2.84f));
                WinterSpeedSignature.Play(vfxManager.transform, grave, opposing, volley);
                return;
            }
            if (cast.type == "SPELL_CAST" && cast.cardId == SwiftWaterSignature.CardId)
            {
                bool opposing = cast.playerId == "ai";
                var volley = SwiftWaterSignature.Collect(events, index, id =>
                    TryGetAnyBoardView(id, out var view) && view.IsPlayerOwner == opposing
                        ? (Vector3?)view.RestPosition : null);
                var tray = GameObject.Find(opposing ? "OpponentGraveyardTray" : "PlayerGraveyardTray");
                var grave = tray ? tray.transform.position :
                    (!opposing && diegeticOverlay != null ? diegeticOverlay.PlayerGraveyardWorldPosition
                        : new Vector3(4.88f, 0.24f, opposing ? 2.84f : -2.84f));
                SwiftWaterSignature.Play(vfxManager.transform, grave, opposing, volley);
                return;
            }
            if (cast.type == "SPELL_CAST" && (cast.cardId == HydraFeastSignature.CardId ||
                cast.cardId == HydraFeastSignature.OnslaughtCardId))
            {
                bool onslaught = cast.cardId == HydraFeastSignature.OnslaughtCardId;
                bool opponent = cast.playerId == "ai";
                var hits = new List<HydraFeastSignature.Hit>();
                Vector3? EnemyView(string id) =>
                    TryGetAnyBoardView(id, out var v) && v.IsPlayerOwner == opponent ? (Vector3?)v.RestPosition : null;
                int consumed = onslaught ? HydraFeastSignature.CollectOnslaught(events, index, EnemyView, hits) :
                    HydraFeastSignature.Collect(events, index, EnemyView, hits);
                var slot = GetSlotPosition(opponent ? "player" : "ai", 3);
                var gyObject = GameObject.Find(opponent ? "OpponentGraveyardTray" : "PlayerGraveyardTray");
                Vector3 grave = gyObject ? gyObject.transform.position :
                    (!opponent && diegeticOverlay != null ? diegeticOverlay.PlayerGraveyardWorldPosition : new Vector3(4.88f, 0.24f, opponent ? 2.84f : -2.84f));
                Vector3 den = Vector3.Lerp(Vector3.zero, slot, .44f);
                if (onslaught
                    ? HydraFeastSignature.PlayOnslaught(vfxManager.transform, grave, -den * .40f, opponent, consumed, hits)
                    : HydraFeastSignature.Play(vfxManager.transform, grave, den, opponent, consumed, hits)) return;
            }
            if (cast.type == "SPELL_CAST" && cast.cardId == OutsideTimeFieldSignature.CardId) return;
            if (cast.type == "SPELL_CAST" && cast.cardId == SinJudgeSignature.CardId)
            {
                var verdict = SinJudgeSignature.Collect(events, index, (owner,id) =>
                    _dyingViews.TryGetValue(id, out var v) && v && v.IsPlayerOwner == (owner == "player") &&
                    StreamingCardCatalog.GetCard(v.CardId)?.IsLegendary == false ? (Vector3?)v.RestPosition : null);
                if (SinJudgeSignature.Play(vfxManager.transform, Vector3.zero,
                    ResolveTargetPosition(null, null, cast.playerId), verdict)) return;
            }
            if (cast.type == "SPELL_CAST" && cast.cardId == TemporalDragonBreathSignature.CardId)
            {
                Vector3? Pending(string owner,string id) =>
                    _dyingViews.TryGetValue(id,out var v) && v && !v.IsDying && v.IsPlayerOwner == (owner == "player")
                        ? (Vector3?)v.RestPosition : null;
                var targets = TemporalDragonBreathSignature.Collect(events,index,Pending);
                var dragon = TemporalDragonBreathSignature.Play(vfxManager.transform,cast.playerId == "ai",targets);
                if (dragon)
                {
                    foreach (var mark in targets)
                    {
                        if (!_dyingViews.TryGetValue(mark.Id,out var view) || !view || view.IsDying) continue;
                        if (!dragon.HoldPhasingCard(mark.Id,view.transform)) continue;
                        _dyingViews.Remove(mark.Id);
                        view.StopAllCoroutines();
                        view.enabled = false;
                    }
                    return;
                }
            }
            if (cast.type == "SPELL_CAST" && cast.cardId == BattleBeyondTimeSignature.CardId)
            {
                var result = BattleBeyondTimeSignature.Read(events, index);
                Vector3 DeckSpot(string side)
                {
                    var o = GameObject.Find(side == "ai" ? "OpponentDeckCards" : "PlayerDeckCards");
                    return o ? o.transform.position : new Vector3(3.7f,.065f,side == "ai" ? 2.84f : -2.84f);
                }
                var heroSpots = new [] { ResolveTargetPosition(null,null,"player"), ResolveTargetPosition(null,null,"ai") };
                var deckSpots = new [] { DeckSpot("player"), DeckSpot("ai") };
                if (BattleBeyondTimeSignature.Play(vfxManager.transform, Vector3.zero, result, heroSpots, deckSpots)) return;
            }
            if (cast.type == "SPELL_CAST" && cast.cardId == GreatTimeChaosSignature.CardId)
            {
                var marks = new List<GreatTimeChaosSignature.Mark>();
                Vector3? OnBoard(string owner, string id) =>
                    _dyingViews.TryGetValue(id, out var v) && v && !v.IsDying && v.IsPlayerOwner == (owner == "player") &&
                    StreamingCardCatalog.GetCard(v.CardId)?.IsLegendary == false ? (Vector3?)v.RestPosition : null;
                Vector3 Grave(string owner)
                {
                    bool other = owner == "ai";
                    var tray = GameObject.Find(other ? "OpponentGraveyardTray" : "PlayerGraveyardTray");
                    return tray ? tray.transform.position : (!other && diegeticOverlay != null
                        ? diegeticOverlay.PlayerGraveyardWorldPosition : new Vector3(4.88f,.24f,other ? 2.84f : -2.84f));
                }
                int waves = GreatTimeChaosSignature.Collect(events, index, OnBoard, Grave, marks);
                var chaos = GreatTimeChaosSignature.Play(vfxManager.transform, Vector3.zero, waves, marks);
                if (chaos)
                {
                    foreach (var mark in marks)
                    {
                        if (mark.Grave || !_dyingViews.TryGetValue(mark.Id, out var view) || !view || view.IsDying) continue;
                        if (!chaos.AssignConfirmedExile(mark.Id, view.transform)) continue;
                        _dyingViews.Remove(mark.Id);
                        view.StopAllCoroutines();
                        view.enabled = false;
                    }
                    return;
                }
            }
            if (cast.type == "SPELL_CAST" && cast.cardId == PrimordialReturnSignature.CardId)
            {
                var targets = PrimordialReturnSignature.Collect(events, index, id =>
                    TryGetAnyBoardView(id, out var v) ? (Vector3?)v.RestPosition : null);
                if (targets.Count == 0 || PrimordialReturnSignature.Play(vfxManager.transform, targets)) return;
            }
            if (cast.type == "SPELL_CAST" && cast.cardId == ForestReclaimSignature.CardId)
            {
                bool localCaster = cast.playerId == "player";
                var plants = ForestReclaimSignature.Gather(events, index, id =>
                    TryGetAnyBoardView(id, out var v) && v.IsPlayerOwner != localCaster ? (Vector3?)v.RestPosition : null);
                if (ForestReclaimSignature.Play(vfxManager.transform, plants)) return;
            }
            if (cast.type == "SPELL_CAST" && cast.cardId == ArcaneSphereSignature.CardId)
            {
                var hits = new List<ArcaneSphereSignature.Hit>();
                int paid = ArcaneSphereSignature.Collect(events, index,
                    id => TryGetAnyBoardView(id, out var view) ? (Vector3?)view.transform.position : null, hits);
                if (ArcaneSphereSignature.Play(vfxManager.transform, Vector3.zero, paid, hits)) return;
            }
            if (SpellCastVFX.StyleFor(cast.cardId) == "void")
            {
                var hole = SpellCastVFX.Play(vfxManager.transform, cast.cardId, Vector3.up * .24f, 0, 1, false);
                if (!hole) return;
                // Only contiguous exile events belong to this cast. Survivors stay interactive.
                for (int i = index + 1; i < events.Count; i++)
                {
                    var left = events[i];
                    if (left?.type != "CREATURE_LEFT_BOARD" || left.destination != "EXILE") break;
                    if (string.IsNullOrEmpty(left.instanceId) ||
                        !_dyingViews.TryGetValue(left.instanceId, out var view) || !view || view.IsDying) continue;
                    _dyingViews.Remove(left.instanceId);
                    view.StopAllCoroutines();
                    view.enabled = false;
                    hole.Absorb(view.transform);
                }
                return;
            }

            var points = new List<Vector3>();
            var motions = new Dictionary<Vector3, SpellCastVFX.Motion>();
            var primary = SpellCastVFX.MotionFor(cast.cardId);
            bool enemy = cast.playerId == "ai";
            int drawn = 0;
            void AddTarget(TargetRefDto target, string id, SpellCastVFX.Motion? action = null)
            {
                if (target?.kind != "HERO" && !TryGetAnyBoardView(target?.instanceId ?? id, out _)) return;
                var point = ResolveTargetPosition(target, id, cast.playerId);
                if (!points.Contains(point)) points.Add(point);
                if (action.HasValue) motions[point] = action.Value;
            }
            AddTarget(cast.target, cast.targetId);
            if (cast.targets != null)
                foreach (var target in cast.targets) AddTarget(target, null);
            for (int i = index + 1; i < events.Count; i++)
            {
                var hit = events[i];
                if (hit == null) continue;
                if (hit.type == "SPELL_CAST" || hit.type == "FIELD_PLAYED" ||
                    hit.type == "METEOR_IMPACT" || hit.type == "SCHEDULED_SPELL_IMPACT") break;
                if (hit.type == "TURN_ENDED" || hit.type == "TURN_STARTED" || hit.type == "ABILITY_ACTIVATED") break;
                if (hit.type == "CARD_DRAWN" && hit.playerId == cast.playerId) drawn++;
                if (hit.type == "MINION_SUMMONED" && primary == SpellCastVFX.Motion.Summon)
                    AddTarget(null, hit.instanceId, SpellCastVFX.Motion.Summon);
                if (hit.type == "CREATURE_BOUNCED" || hit.type == "CREATURE_PHASED_OUT")
                    AddTarget(null, hit.instanceId, SpellCastVFX.Motion.Rift);
                if (hit.type == "MINION_BUFFED" && primary == SpellCastVFX.Motion.Growth)
                    AddTarget(null, hit.targetInstanceId, SpellCastVFX.Motion.Growth);
                if (hit.sourceCardId != cast.cardId) continue;
                var targetId = hit.targetInstanceId ?? hit.targetId;
                if (hit.type == "DAMAGE_DEALT")
                    AddTarget(hit.target, targetId, primary == SpellCastVFX.Motion.Drain ? primary : SpellCastVFX.Motion.Strike);
                else if (hit.type == "HEALING_DONE" || hit.type == "HEAL_APPLIED")
                    AddTarget(hit.target, targetId, SpellCastVFX.Motion.Heal);
                else if (hit.type == "STATUS_APPLIED" && string.Equals(hit.status, "freeze", StringComparison.OrdinalIgnoreCase))
                    AddTarget(hit.target, targetId, SpellCastVFX.Motion.Freeze);
                else if (IsCombatReactionEventType(hit.type))
                    AddTarget(hit.target, targetId);
            }
            if (drawn > 0 && primary != SpellCastVFX.Motion.Cards)
                SpellCastVFX.Play(vfxManager.transform, cast.cardId, Vector3.forward * (enemy ? 1.9f : -1.9f),
                    0, 1, false, enemy, SpellCastVFX.Motion.Cards, drawn);
            if (points.Count == 0)
            {
                var shrine = enemy ? opponentFieldShrine : playerFieldShrine;
                points.Add(cast.type == "FIELD_PLAYED" && shrine ? shrine.position :
                    Vector3.forward * (enemy ? .48f : -.48f));
            }
            for (int i = 0; i < points.Count; i++)
                SpellCastVFX.Play(vfxManager.transform, cast.cardId, points[i], i, points.Count, cast.type == "METEOR_IMPACT",
                    enemy, motions.TryGetValue(points[i], out var action) ? action : primary, drawn);
        }

        private void ReplayImmediateEventVfx(
            List<GameEventDto> events,
            HashSet<string> deferredSummonIds = null,
            bool deferSleepVfx = false,
            bool deferCombatReactionVfx = false,
            bool[] codexVolumes = null)
        {
            if (events == null || vfxManager == null || (matchHUD != null && !matchHUD.HighFx)) return;

            // A creature's normal combat damage must not trigger its cathedral release.
            foreach (var release in CathedralGlassSignature.Collect(events,
                e => TryGetAnyBoardView(e.sourceInstanceId, out var dome) &&
                     dome.CardId == CathedralGlassSignature.CardId && dome.IsPlayerOwner == (e.playerId == "player")
                         ? (Vector3?)dome.RestPosition : null,
                e =>
                {
                    if (e.target.kind == "HERO") return ResolveTargetPosition(e.target, null, e.sourcePlayerId);
                    return TryGetAnyBoardView(e.target.instanceId, out var victim) &&
                           victim.IsPlayerOwner != (e.sourcePlayerId == "player")
                        ? (Vector3?)victim.RestPosition : null;
                }))
                CathedralGlassSignature.Play(vfxManager.transform, release);
            // This spell resolves in the second survivor-choice packet, not in SPELL_CAST.
            var fieldMarks = OutsideTimeFieldSignature.Gather(events,(owner,id) =>
                _dyingViews.TryGetValue(id,out var v) && v && !v.IsDying && v.IsPlayerOwner == (owner == "player")
                    ? (Vector3?)v.RestPosition : null);
            if (fieldMarks.Count > 0)
            {
                var field = OutsideTimeFieldSignature.Play(vfxManager.transform,Vector3.zero,fieldMarks);
                if (field)
                {
                    foreach (var mark in fieldMarks)
                    {
                        if (!_dyingViews.TryGetValue(mark.Id,out var view) || !view || view.IsDying) continue;
                        if (!field.HoldOnlyPhased(mark.Id,view.transform)) continue;
                        field.SetPublicCardArt(mark.Id,view.CardId);
                        _dyingViews.Remove(mark.Id);
                        view.StopAllCoroutines();
                        view.enabled = false;
                    }
                }
            }

            bool winterGraphics = events.Exists(WinterSpeedSignature.IsOwnedFrostEvent) && WinterSpeedSignature.HasVisuals();
            bool harmonyGraphics = events.Exists(FrostWaterHarmonySignature.IsStatus) && FrostWaterHarmonySignature.Supported();
            bool immediateFreezeAoE = false;
            if (!deferCombatReactionVfx)
            {
                var freezeKeys = new HashSet<string>();
                bool freezeOpp = false;
                bool freezePly = false;
                for (int i = 0; i < events.Count; i++)
                {
                    GameEventDto fe = events[i];
                    if (fe != null && fe.type == "STATUS_APPLIED" &&
                        !(winterGraphics && WinterSpeedSignature.IsOwnedFrostEvent(fe)) &&
                        !(harmonyGraphics && FrostWaterHarmonySignature.IsStatus(fe)) &&
                        string.Equals(fe.status, "freeze", StringComparison.OrdinalIgnoreCase))
                    {
                        string fk = GetEventTargetKey(fe);
                        freezeKeys.Add(string.IsNullOrEmpty(fk) ? ("idx:" + i) : fk);
                        ClassifyTargetRow(fe.target, fe.targetId, fe.sourcePlayerId ?? fe.playerId, out bool isOpp, out bool isPly);
                        if (isOpp) freezeOpp = true;
                        if (isPly) freezePly = true;
                    }
                }
                if (freezeKeys.Count >= 2)
                {
                    immediateFreezeAoE = true;
                    vfxManager.PlayFreezeAoEWaveVFX(freezeOpp, freezePly, dealsDamage: false);
                    audioManager?.PlayColorStrike("BLUE");
                }
            }

            for (int i = 0; i < events.Count; i++)
            {
                GameEventDto ev = events[i];
                if (ev == null) continue;
                if (deferCombatReactionVfx && IsCombatReactionEventType(ev.type))
                    continue;

                switch (ev.type)
                {
                    case "MINION_SUMMONED":
                    {
                        if (deferredSummonIds != null &&
                            !string.IsNullOrEmpty(ev.instanceId) &&
                            deferredSummonIds.Contains(ev.instanceId))
                        {
                            break;
                        }
                        Vector3 pos = GetSlotPosition(ev.ownerId ?? ev.playerId, ev.slotIndex);
                        EngineCardDefinition def = StreamingCardCatalog.GetCard(ev.cardId);
                        Color col = def != null ? def.GetAccentColor() : Color.cyan;
                        bool isLeg = def != null && def.IsLegendary;
                        vfxManager.PlaySummonVFX(pos, col, isLeg, def?.id);
                        if (isLeg) matchHUD?.ShowLegendaryEntranceBanner(ArcaneLocale.GetCardName(def));
                        audioManager?.PlaySfx("play");
                        audioManager?.PlayCardVoiceIfAvailable("summon", ev.cardId);
                        OnMatchVfxEvent?.Invoke(ev, pos);
                        break;
                    }
                    case "ABILITY_ACTIVATED":
                    {
                        if (ev.cardId != VampireEstateSignature.CardId || ev.abilityId != VampireEstateSignature.AbilityId) break;
                        var rite = VampireEstateSignature.Read(events, i,
                            owner => ResolveTargetPosition(new TargetRefDto { kind = "HERO", playerId = owner }, null, owner),
                            (owner, slot) => GetSlotPosition(owner, slot));
                        if (!rite.Active) break;
                        bool opposing = ev.playerId == "ai";
                        var shrine = opposing ? opponentFieldShrine : playerFieldShrine;
                        VampireEstateSignature.Play(vfxManager.transform,
                            shrine ? shrine.position : Vector3.forward * (opposing ? 1.9f : -1.9f), opposing, rite);
                        break;
                    }
                    case "FIELD_PLAYED":
                    case "METEOR_IMPACT":
                    case "SCHEDULED_SPELL_IMPACT":
                        PlaySpellEffects(events, i);
                        break;
                    case "SPELL_CAST":
                    {
                        if (ev.cardId != ArcaneCodexSignature.CardId ||
                            !ArcaneCodexSignature.Play(vfxManager.transform, ev.playerId != "player", codexVolumes))
                            PlaySpellEffects(events, i);
                        Vector3 pos = ResolveTargetPosition(ev.target, ev.targetId, ev.playerId);
                        EngineCardDefinition def = StreamingCardCatalog.GetCard(ev.cardId);
                        audioManager?.PlayColorCast(def != null ? def.color : "COLORLESS");
                        audioManager?.PlayCardVoiceIfAvailable("cast", ev.cardId);
                        OnMatchVfxEvent?.Invoke(ev, pos);
                        break;
                    }
                    case "RESOURCE_GAINED":
                        if (ev.sourceCardId == ForestReclaimSignature.CardId && ev.color == "GREEN" &&
                            ev.amount > 0 && (ev.playerId == "player" || ev.playerId == "ai"))
                        {
                            var target = new TargetRefDto { kind = "HERO", playerId = ev.playerId };
                            ForestReclaimSignature.Reward(vfxManager.transform, ResolveTargetPosition(target, null, ev.playerId));
                        }
                        break;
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
                        if (deferSleepVfx && string.Equals(ev.status, "sleep", StringComparison.OrdinalIgnoreCase))
                            break;
                        Vector3 pos = ResolveTargetPosition(ev.target, ev.targetId, ev.sourcePlayerId ?? ev.playerId);
                        GetStatusPopupStyle(ev.status, ev.amount, out string lbl, out Color col);
                        vfxManager.SpawnFloatingText(pos + Vector3.up * 0.64f, lbl, col);
                        if (!immediateFreezeAoE && !(winterGraphics && WinterSpeedSignature.IsOwnedFrostEvent(ev)) &&
                            !(harmonyGraphics && FrostWaterHarmonySignature.IsStatus(ev)) &&
                            string.Equals(ev.status, "freeze", StringComparison.OrdinalIgnoreCase))
                        {
                            vfxManager.PlayFreezeSingleVFX(pos, dealsDamage: false);
                            audioManager?.PlayColorStrike("BLUE");
                        }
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

        private void SafeInvoke(Action act, string context)
        {
            if (act == null) return;
            try
            {
                act();
            }
            catch (Exception ex)
            {
                Debug.LogError($"[RemoteMatchController] {context} exception: {ex}");
            }
        }

        private IEnumerator CoAutoReconnectInMatch()
        {
            float disconnectStart = Time.realtimeSinceStartup;
            float[] delays = { 1.0f, 2.0f, 3.0f, 5.0f };
            int attempt = 0;

            while (_state != null && _state.phase != "GAME_OVER" && (wsClient == null || !wsClient.IsConnected))
            {
                bool showActions = (Time.realtimeSinceStartup - disconnectStart) >= 3.0f;
                matchHUD?.SetConnectionBanner(true, "⚠ ขาดการเชื่อมต่อ — กำลังเชื่อมต่อใหม่...", showActions);

                if (wsClient != null && !wsClient.IsConnected && !wsClient.IsConnecting)
                {
                    if (_serverBootstrap == null)
                        _serverBootstrap = FindAnyObjectByType<LocalServerBootstrap>(FindObjectsInactive.Include);
                    if (_serverBootstrap != null)
                        _serverBootstrap.EnsureLocalServerForReconnect();
                    else
                        wsClient.Connect();
                }

                float wait = delays[Math.Min(attempt, delays.Length - 1)];
                attempt++;
                float elapsed = 0f;
                while (elapsed < wait && _state != null && _state.phase != "GAME_OVER" && (wsClient == null || !wsClient.IsConnected))
                {
                    if (!showActions && (Time.realtimeSinceStartup - disconnectStart) >= 3.0f)
                    {
                        showActions = true;
                        matchHUD?.SetConnectionBanner(true, "⚠ ขาดการเชื่อมต่อ — กำลังเชื่อมต่อใหม่...", true);
                    }
                    elapsed += Time.unscaledDeltaTime;
                    yield return null;
                }
            }

            _autoReconnectRoutine = null;
        }

        private void TriggerReconnectNow()
        {
            if (_state == null) return;
            if (wsClient != null && wsClient.IsConnected)
            {
                if (!string.IsNullOrEmpty(_activeMatchSessionToken))
                    wsClient.SendReconnect(_activeMatchSessionToken);
                else
                    wsClient.SendQueryPlayOptions("reconnect_now");
                return;
            }
            if (_serverBootstrap == null)
                _serverBootstrap = FindAnyObjectByType<LocalServerBootstrap>(FindObjectsInactive.Include);
            if (_serverBootstrap != null)
                _serverBootstrap.EnsureLocalServerForReconnect();
            else
                wsClient?.Connect();
        }

        private void ReturnToLobbyFromDisconnect()
        {
            HandleMatchClosed(new ServerEnvelopeBase { reason = "DISCONNECTED" });
        }

        public void TriggerManualResync()
        {
            ForceRecoverFromStuckPlayback();
            if (wsClient != null && wsClient.IsConnected)
            {
                if (!string.IsNullOrEmpty(_activeMatchSessionToken))
                    wsClient.SendReconnect(_activeMatchSessionToken);
                else
                    wsClient.SendQueryPlayOptions("manual_resync");
                matchHUD?.ShowToast("กำลังรีซิงก์สถานะกับเซิร์ฟเวอร์...", new Color(0.45f, 0.86f, 1f, 1f), 2.2f);
            }
            else
            {
                TriggerReconnectNow();
            }
        }

        private void ForceRecoverFromStuckPlayback()
        {
            if (_combatPlaybackRoutine != null) { StopCoroutine(_combatPlaybackRoutine); _combatPlaybackRoutine = null; }
            if (_clumsyDiscardRoutine != null) { StopCoroutine(_clumsyDiscardRoutine); _clumsyDiscardRoutine = null; }
            if (_dayNightTransitionRoutine != null) { StopCoroutine(_dayNightTransitionRoutine); _dayNightTransitionRoutine = null; }
            if (_packetDrainRoutine != null) { StopCoroutine(_packetDrainRoutine); _packetDrainRoutine = null; }

            _playbackCombatSnapshot = null;
            _showcaseCombatOverride = null;
            _hasPendingDayNightTransition = false;
            _isHoldingForDayNightTransition = false;
            _isReplayingQueuedPackets = false;
            _playbackLockStartedRealtime = -1f;
            if (handUI != null) handUI.InteractionLocked = false;
            diegeticOverlay?.SetPlayerGraveyardCountOverride(null);
            FlushPendingDyingViews();
            ClearAllSuppressedSleepVisuals();
            matchHUD?.ClearHeroVitalsOverrides();
            matchHUD?.SetPrompt(null);
            ClearTargetMode();

            ServerGameState latestState = null;
            List<GameEventDto> latestEvents = null;
            ProjectedPlayOptionsDto latestOpts = null;
            while (_queuedServerPackets.Count > 0)
            {
                var pkt = _queuedServerPackets.Dequeue();
                if (pkt.IsStateUpdate && pkt.Envelope?.state != null)
                {
                    latestState = pkt.Envelope.state;
                    latestEvents = pkt.Envelope.events;
                    latestOpts = pkt.Envelope.options;
                }
                else if (!pkt.IsStateUpdate && pkt.Envelope?.options != null)
                {
                    latestOpts = pkt.Envelope.options;
                }
            }

            if (latestState != null) ApplyServerState(latestState, latestEvents, latestOpts);
            else if (_state != null)
            {
                if (latestOpts != null) _playOptions = latestOpts;
                RefreshLegalityOverlays();
                TryAutoSkipEmptyCombat();
                CheckMandatoryModalsAndAutoPick(_state, fromPlayOptions: true);
            }
        }

        private IEnumerator CoPlayClumsyDrawThenDiscardSequence(List<ServerCardInstance> drawnThenDiscarded, int finalGyCount)
        {
            if (handUI != null) handUI.InteractionLocked = true;
            int currentGy = Mathf.Max(0, finalGyCount - drawnThenDiscarded.Count);
            SafeInvoke(() =>
            {
                diegeticOverlay?.SetPlayerGraveyardCountOverride(currentGy);
                if (_state != null && _state.players.TryGetValue("player", out ServerPlayerState basePly))
                    handUI?.SyncServerHand(basePly.hand, null, null, null);
                matchHUD?.SyncState(_state, _playOptions, _opponentName, interactionBlocked: true, blockedLabel: "กำลังแสดงผล...");
                if (handUI != null && diegeticOverlay != null &&
                    diegeticOverlay.TryGetPlayerDeckLocalPosition(handUI.FanContainer, out Vector2 deckLocalPos))
                    handUI.SetDeckSpawnLocalPosition(deckLocalPos);
            }, "ClumsySetup");

            // 1. Draw each card into hand one-by-one so the player sees what was drawn
            for (int i = 0; i < drawnThenDiscarded.Count; i++)
            {
                var drawnCard = drawnThenDiscarded[i];
                SafeInvoke(() =>
                {
                    handUI?.AddTemporaryPreviewCard(drawnCard);
                    audioManager?.PlaySfx("draw");
                }, "ClumsyDraw");
                yield return new WaitForSeconds(0.18f);
            }

            // 2. Brief hold so the player can read the drawn cards before they slip away
            yield return new WaitForSeconds(0.55f);

            // 3. Clumsy announcement + discard each drawn card one-by-one toward graveyard
            SafeInvoke(() =>
            {
                vfxManager?.SpawnFloatingText(
                    new Vector3(0f, 0.92f, -2.05f),
                    ArcaneLocale.T("ซุ่มซ่าม! ทำการ์ดหล่น", "Clumsy! Cards dropped"),
                    new Color(0.95f, 0.46f, 0.98f, 1f));
                matchHUD?.ShowToast(
                    ArcaneLocale.T("ซุ่มซ่าม! ทำการ์ดที่จั่วหล่นลงสุสาน", "Clumsy! Dropped the drawn cards into the graveyard"),
                    new Color(0.84f, 0.42f, 0.96f, 1f),
                    1.9f);
            }, "ClumsyToast");

            Vector3 gyPos = diegeticOverlay != null ? diegeticOverlay.PlayerGraveyardWorldPosition : new Vector3(5.8f, 0.35f, -2.5f);
            for (int i = 0; i < drawnThenDiscarded.Count; i++)
            {
                var disc = drawnThenDiscarded[i];
                currentGy++;
                int gySnapshot = currentGy;
                SafeInvoke(() =>
                {
                    handUI?.AnimateDiscardTemporaryCard(disc.instanceId, 0.24f);
                    diegeticOverlay?.SetPlayerGraveyardCountOverride(gySnapshot);
                    if (vfxManager != null && (matchHUD == null || matchHUD.HighFx))
                        vfxManager.PlayCardDestroyVFX(gyPos + Vector3.up * 0.25f, new Color(0.66f, 0.34f, 0.94f, 1f));
                    audioManager?.PlaySfx("click");
                }, "ClumsyDiscard");
                yield return new WaitForSeconds(0.24f);
            }

            yield return new WaitForSeconds(0.12f);

            SafeInvoke(() =>
            {
                diegeticOverlay?.SetPlayerGraveyardCountOverride(null);
                if (_state != null) diegeticOverlay?.SyncState(_state);
            }, "ClumsyCleanup");
            if (handUI != null) handUI.InteractionLocked = false;
            _clumsyDiscardRoutine = null;

            if (_hasPendingDayNightTransition && _dayNightTransitionRoutine == null)
            {
                float pause = (Time.realtimeSinceStartup - _lastCombatEndRealtime) <= RecentCombatWindowSeconds
                    ? DayNightPostCombatPauseSeconds
                    : DayNightIdlePauseSeconds;
                _dayNightTransitionRoutine = StartCoroutine(CoPlayDayNightTransitionAndResume(pause));
            }
            else
            {
                if (!IsGameplayPausedForDayNight)
                {
                    SafeInvoke(() =>
                    {
                        RefreshLegalityOverlays();
                        if (_queuedServerPackets.Count == 0 && _state != null)
                            CheckMandatoryModalsAndAutoPick(_state);
                    }, "ClumsyResume");
                }
                if (_queuedServerPackets.Count > 0 && !_isHoldingForDayNightTransition)
                    StartDrainQueuedPacketsIfNeeded();
            }
        }

        private void ApplyPlaybackBlockerBadges(ServerCombatState combatSnapshot)
        {
            if (combatSnapshot == null || combatSnapshot.attackers == null) return;
            var pairNumberById = new Dictionary<string, int>();
            var pairIsAttackerById = new Dictionary<string, bool>();
            for (int a = 0; a < combatSnapshot.attackers.Count; a++)
            {
                string attId = combatSnapshot.attackers[a];
                int pairIdx = a + 1;
                pairNumberById[attId] = pairIdx;
                pairIsAttackerById[attId] = true;
                if (combatSnapshot.blockers != null && combatSnapshot.blockers.TryGetValue(attId, out var blkList) && blkList != null)
                {
                    for (int b = 0; b < blkList.Count; b++)
                    {
                        string blkId = blkList[b];
                        pairNumberById[blkId] = pairIdx;
                        pairIsAttackerById[blkId] = false;
                    }
                }
            }

            foreach (var kv in _boardById)
            {
                if (kv.Value == null) continue;
                if (pairNumberById.TryGetValue(kv.Key, out int pNum))
                    kv.Value.SetCombatPairBadge(pNum, CombatLinksOverlay3D.GetPairColor(pNum), pairIsAttackerById[kv.Key]);
                else
                    kv.Value.SetCombatPairBadge(0, Color.clear, false);
            }
        }

        private IEnumerator CoPlayCombatSequence(
            List<GameEventDto> events,
            ServerCombatState prevCombat,
            List<string> removedIds,
            List<GameEventDto> finalTriggerEvents = null,
            List<GameEventDto> deferredSummonEvents = null,
            HashSet<string> deferredSummonIds = null,
            bool deferSleepForPhase = false,
            bool trackHeroVitals = false,
            int plyHp = 0,
            int plyArmor = 0,
            int oppHp = 0,
            int oppArmor = 0)
        {
            _playbackCombatSnapshot = prevCombat;

            // If enemy blockers were confirmed in this same packet, populate snapshot & hold ~0.85s so 3D blocker links & pair badges are clearly visible before strikes begin
            bool shouldHoldForEnemyBlockerReveal = false;
            if (events != null)
            {
                for (int i = 0; i < events.Count; i++)
                {
                    GameEventDto ev = events[i];
                    if (ev != null && ev.type == "BLOCKERS_CONFIRMED" && ev.blockers != null)
                    {
                        int assignedCount = 0;
                        foreach (var kv in ev.blockers)
                        {
                            if (kv.Value != null) assignedCount += kv.Value.Count;
                        }

                        var revealSnapshot = new ServerCombatState
                        {
                            attackingPlayer = prevCombat?.attackingPlayer ?? (ev.defendingPlayer == "player" ? "ai" : "player"),
                            defendingPlayer = !string.IsNullOrEmpty(ev.defendingPlayer) ? ev.defendingPlayer : prevCombat?.defendingPlayer,
                            attackers = prevCombat?.attackers != null
                                ? new List<string>(prevCombat.attackers)
                                : new List<string>(ev.blockers.Keys),
                            blockers = new Dictionary<string, List<string>>()
                        };
                        foreach (var kv in ev.blockers)
                            revealSnapshot.blockers[kv.Key] = kv.Value != null ? new List<string>(kv.Value) : new List<string>();

                        _playbackCombatSnapshot = revealSnapshot;
                        if (assignedCount > 0 && revealSnapshot.defendingPlayer != "player")
                            shouldHoldForEnemyBlockerReveal = true;
                        break;
                    }
                }
            }

            if (shouldHoldForEnemyBlockerReveal)
            {
                ApplyPlaybackBlockerBadges(_playbackCombatSnapshot);
                yield return new WaitForSeconds(0.85f);
            }

            var strikes = new List<GameEventDto>();
            var damages = new List<GameEventDto>();
            var statusTicks = new List<GameEventDto>();
            var matchedDamageIndices = new HashSet<int>();
            var deathEventsById = new Dictionary<string, GameEventDto>();
            var preStrikeReactions = new List<GameEventDto>();
            var strikeReactions = new List<List<GameEventDto>>();
            var postStrikeReactions = new List<GameEventDto>();

            if (events != null)
            {
                int currentStrikeBucket = -1;
                bool seenDamageOrTick = false;
                for (int i = 0; i < events.Count; i++)
                {
                    GameEventDto ev = events[i];
                    if (ev == null) continue;
                    if (ev.type == "COMBAT_STRIKE")
                    {
                        strikes.Add(ev);
                        strikeReactions.Add(new List<GameEventDto>());
                        currentStrikeBucket = strikes.Count - 1;
                        seenDamageOrTick = true;
                    }
                    else if (ev.type == "DAMAGE_DEALT")
                    {
                        damages.Add(ev);
                        seenDamageOrTick = true;
                    }
                    else if (ev.type == "STATUS_TRIGGERED")
                    {
                        statusTicks.Add(ev);
                        seenDamageOrTick = true;
                    }
                    else if ((ev.type == "MINION_DIED" || ev.type == "POISON_LETHAL") && !string.IsNullOrEmpty(ev.instanceId))
                    {
                        deathEventsById[ev.instanceId] = ev;
                    }
                    else if (IsCombatReactionEventType(ev.type))
                    {
                        if (currentStrikeBucket >= 0)
                            strikeReactions[currentStrikeBucket].Add(ev);
                        else if (!seenDamageOrTick)
                            preStrikeReactions.Add(ev);
                        else
                            postStrikeReactions.Add(ev);
                    }
                }
            }

            bool fxEnabledInPlayback = vfxManager != null && (matchHUD == null || matchHUD.HighFx);
            bool isBlueBatch = IsBlueFrostEventBatch(events);
            var batchFreezeKeys = new HashSet<string>();
            bool freezeHitsOpp = false;
            bool freezeHitsPly = false;
            if (events != null)
            {
                for (int i = 0; i < events.Count; i++)
                {
                    GameEventDto fe = events[i];
                    if (fe != null && fe.type == "STATUS_APPLIED" &&
                        string.Equals(fe.status, "freeze", StringComparison.OrdinalIgnoreCase))
                    {
                        string fk = GetEventTargetKey(fe);
                        batchFreezeKeys.Add(string.IsNullOrEmpty(fk) ? ("f:" + i) : fk);
                        ClassifyTargetRow(fe.target, fe.targetId, fe.sourcePlayerId ?? fe.playerId, out bool isOpp, out bool isPly);
                        if (isOpp) freezeHitsOpp = true;
                        if (isPly) freezeHitsPly = true;
                    }
                }
            }

            bool suppressSingleFreezeInBatch = batchFreezeKeys.Count >= 2;
            var allBatchDamageKeys = new HashSet<string>();
            for (int d = 0; d < damages.Count; d++)
            {
                string dk = GetEventTargetKey(damages[d]);
                if (!string.IsNullOrEmpty(dk)) allBatchDamageKeys.Add(dk);
            }

            bool playedBatchFrostAoE = false;
            if (suppressSingleFreezeInBatch && strikes.Count == 0 && damages.Count == 0 && fxEnabledInPlayback)
            {
                vfxManager.PlayFreezeAoEWaveVFX(freezeHitsOpp, freezeHitsPly, dealsDamage: false);
                audioManager?.PlayColorStrike("BLUE");
                playedBatchFrostAoE = true;
            }

            for (int r = 0; r < preStrikeReactions.Count; r++)
                PlayCombatReactionEvent(preStrikeReactions[r], deferSleepForPhase, trackHeroVitals, ref plyHp, ref plyArmor, ref oppHp, ref oppArmor, suppressSingleFreezeInBatch, allBatchDamageKeys);

            // 1. Sequential Combat Strikes so both players see who hits whom & damage numbers
            for (int s = 0; s < strikes.Count; s++)
            {
                GameEventDto strike = strikes[s];
                string attackerId = strike.attackerInstanceId ?? strike.attackerId;
                TryGetAnyBoardView(attackerId, out BoardCard3DView attackerView);

                string targetMinionId = strike.target?.kind == "MINION" ? strike.target.instanceId : (strike.targetInstanceId ?? strike.targetId);
                TryGetAnyBoardView(targetMinionId, out BoardCard3DView targetView);
                Vector3 targetPos = ResolveTargetPosition(strike.target, targetMinionId, strike.target?.playerId);

                // Match corresponding DAMAGE_DEALT for exact remainingHp & armor absorption
                int dealtDmg = strike.amount;
                int hpDmg = strike.amount;
                int armorAbs = 0;
                int remHp = -1;
                for (int d = 0; d < damages.Count; d++)
                {
                    if (matchedDamageIndices.Contains(d)) continue;
                    GameEventDto dmgEv = damages[d];
                    if (dmgEv.sourceInstanceId == attackerId && IsSameTarget(dmgEv.target, strike.target))
                    {
                        matchedDamageIndices.Add(d);
                        hpDmg = dmgEv.amount;
                        armorAbs = dmgEv.armorAbsorbed;
                        dealtDmg = dmgEv.amount > 0 ? dmgEv.amount : dealtDmg;
                        remHp = dmgEv.remainingHp;
                        break;
                    }
                }

                if (strike.step == "FIRST_STRIKE" && attackerView != null)
                    vfxManager?.SpawnFloatingText(attackerView.RestPosition + Vector3.up * 0.78f, "⚡ ตีก่อน!", new Color(1f, 0.86f, 0.26f, 1f));
                if (strike.isTrampleOverflow)
                    vfxManager?.SpawnFloatingText(targetPos + Vector3.up * 0.82f, "» ทะลุ!", new Color(1f, 0.54f, 0.20f, 1f));

                int strikeIdx = s;
                bool impactDone = false;
                void OnImpact()
                {
                    if (impactDone) return;
                    impactDone = true;
                    Color slashCol = strike.step == "FIRST_STRIKE"
                        ? new Color(1.0f, 0.78f, 0.22f, 1f)
                        : new Color(1.0f, 0.34f, 0.24f, 1f);
                    vfxManager?.PlayCombatImpactVFX(targetPos, slashCol, dealtDmg, isHeroHit: strike.target?.kind == "HERO");
                    vfxManager?.SpawnFloatingText(targetPos + Vector3.up * 0.56f, $"-{dealtDmg}", new Color(1f, 0.30f, 0.24f, 1f));
                    audioManager?.PlayColorStrike("RED");
                    if (targetView != null)
                    {
                        targetView.PlayHitShake();
                        if (remHp >= 0) targetView.ApplyVisualDamagePreview(remHp);
                    }
                    if (strike.target?.kind == "HERO")
                        ApplyHeroVitalsDamage(strike.target.playerId, hpDmg, armorAbs, remHp, trackHeroVitals, ref plyHp, ref plyArmor, ref oppHp, ref oppArmor);

                    if (strikeIdx < strikeReactions.Count)
                    {
                        var reactions = strikeReactions[strikeIdx];
                        for (int r = 0; r < reactions.Count; r++)
                            PlayCombatReactionEvent(reactions[r], deferSleepForPhase, trackHeroVitals, ref plyHp, ref plyArmor, ref oppHp, ref oppArmor, suppressSingleFreezeInBatch, allBatchDamageKeys);
                    }
                    OnMatchVfxEvent?.Invoke(strike, targetPos);
                }

                if (attackerView != null && attackerView.gameObject.activeInHierarchy)
                {
                    attackerView.PlayAttackLunge(targetPos, OnImpact);
                    yield return new WaitForSeconds(0.54f);
                }
                else
                {
                    OnImpact();
                    yield return new WaitForSeconds(0.32f);
                }
            }

            // 2. Any non-strike damage events (spells, thorns, etc.) & Status damage ticks (Burn/Bleed)
            var unmatchedDamageKeys = new HashSet<string>();
            bool dmgHitsOpp = false;
            bool dmgHitsPly = false;
            for (int d = 0; d < damages.Count; d++)
            {
                if (matchedDamageIndices.Contains(d)) continue;
                GameEventDto dmgEv = damages[d];
                string dk = GetEventTargetKey(dmgEv);
                unmatchedDamageKeys.Add(string.IsNullOrEmpty(dk) ? ("d:" + d) : dk);
                ClassifyTargetRow(dmgEv.target, dmgEv.targetInstanceId ?? dmgEv.targetId, dmgEv.playerId, out bool isOpp, out bool isPly);
                if (isOpp) dmgHitsOpp = true;
                if (isPly) dmgHitsPly = true;
            }

            bool isFrostAoEDamageBatch = batchFreezeKeys.Count >= 2 || (isBlueBatch && unmatchedDamageKeys.Count >= 2);
            if (isFrostAoEDamageBatch)
                suppressSingleFreezeInBatch = true;

            if (!playedBatchFrostAoE && isFrostAoEDamageBatch && fxEnabledInPlayback)
            {
                vfxManager.PlayFreezeAoEWaveVFX(freezeHitsOpp || dmgHitsOpp, freezeHitsPly || dmgHitsPly, dealsDamage: unmatchedDamageKeys.Count > 0);
                audioManager?.PlayColorStrike("BLUE");
                playedBatchFrostAoE = true;
            }

            bool playedExtraImpact = false;
            for (int d = 0; d < damages.Count; d++)
            {
                if (matchedDamageIndices.Contains(d)) continue;
                GameEventDto dmgEv = damages[d];
                int dmgVal = dmgEv.amount > 0 ? dmgEv.amount : dmgEv.damage;
                string tMinionId = dmgEv.target?.kind == "MINION" ? dmgEv.target.instanceId : (dmgEv.targetInstanceId ?? dmgEv.targetId);
                TryGetAnyBoardView(tMinionId, out BoardCard3DView victim);
                Vector3 pos = ResolveTargetPosition(dmgEv.target, tMinionId, dmgEv.playerId);

                string dk = GetEventTargetKey(dmgEv);
                bool isFrostHit = isFrostAoEDamageBatch ||
                                  (!string.IsNullOrEmpty(dk) && batchFreezeKeys.Contains(dk)) ||
                                  (isBlueBatch && batchFreezeKeys.Count > 0);

                if (isFrostHit)
                {
                    if (fxEnabledInPlayback)
                        vfxManager.PlayFrostImpactHitVFX(pos, dmgVal, isHeroHit: dmgEv.target?.kind == "HERO");
                    vfxManager?.SpawnFloatingText(pos + Vector3.up * 0.58f, $"-{dmgVal}", new Color(0.45f, 0.92f, 1.0f, 1f));
                    if (!playedBatchFrostAoE)
                        audioManager?.PlayColorStrike("BLUE");
                }
                else
                {
                    vfxManager?.PlayCombatImpactVFX(pos, new Color(1f, 0.38f, 0.24f, 1f), dmgVal, isHeroHit: dmgEv.target?.kind == "HERO");
                    vfxManager?.SpawnFloatingText(pos + Vector3.up * 0.58f, $"-{dmgVal}", new Color(1f, 0.32f, 0.26f, 1f));
                    audioManager?.PlayColorStrike("RED");
                }
                if (victim != null)
                {
                    victim.PlayHitShake();
                    victim.ApplyVisualDamagePreview(dmgEv.remainingHp);
                }
                if (dmgEv.target?.kind == "HERO")
                    ApplyHeroVitalsDamage(dmgEv.target.playerId, dmgEv.amount, dmgEv.armorAbsorbed, dmgEv.remainingHp, trackHeroVitals, ref plyHp, ref plyArmor, ref oppHp, ref oppArmor);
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
                if (stEv.target?.kind == "HERO")
                    ApplyHeroVitalsDamage(stEv.target.playerId, stEv.amount, 0, stEv.remainingHp, trackHeroVitals, ref plyHp, ref plyArmor, ref oppHp, ref oppArmor);
                playedExtraImpact = true;
            }

            for (int r = 0; r < postStrikeReactions.Count; r++)
                PlayCombatReactionEvent(postStrikeReactions[r], deferSleepForPhase, trackHeroVitals, ref plyHp, ref plyArmor, ref oppHp, ref oppArmor, suppressSingleFreezeInBatch, allBatchDamageKeys);

            if (playedExtraImpact || postStrikeReactions.Count > 0)
                yield return new WaitForSeconds(0.42f);

            // Sync surviving board stats now that combat hits landed
            SyncAllLiveServerMinionRefs();

            // 3. Visible Hit-Stop & Non-Instant Lethal Death Pacing
            var deadPositionsById = new Dictionary<string, Vector3>();
            bool anyDeaths = (removedIds != null && removedIds.Count > 0) || _dyingViews.Count > 0;
            if (anyDeaths)
            {
                if (strikes.Count > 0 || playedExtraImpact)
                    yield return new WaitForSeconds(0.34f);

                _playbackCombatSnapshot = null;

                int remainingDeaths = 0;
                var dyingKeys = new List<string>(_dyingViews.Keys);
                for (int i = 0; i < dyingKeys.Count; i++)
                {
                    string id = dyingKeys[i];
                    if (!_dyingViews.TryGetValue(id, out BoardCard3DView deadView) || deadView == null)
                    {
                        _dyingViews.Remove(id);
                        continue;
                    }
                    deadPositionsById[id] = deadView.RestPosition;
                    if (deadView.IsDying) continue;

                    string capturedId = id;
                    Vector3 pos = deadView.RestPosition;
                    string cardId = deadView.CardId;
                    EngineCardDefinition def = StreamingCardCatalog.GetCard(cardId);
                    Color shatterCol = def != null ? def.GetAccentColor() : Color.white;

                    if (deathEventsById.TryGetValue(capturedId, out var dEv) && dEv.type == "POISON_LETHAL")
                        vfxManager?.SpawnFloatingText(pos + Vector3.up * 0.72f, "☠ พิษสังหาร!", new Color(0.36f, 1f, 0.44f, 1f));

                    remainingDeaths++;
                    deadView.PlayLethalDeathSequence(
                        () =>
                        {
                            vfxManager?.PlayCardDestroyVFX(pos, shatterCol);
                            audioManager?.PlayCardVoiceIfAvailable("final", cardId);
                        },
                        () =>
                        {
                            _dyingViews.Remove(capturedId);
                            remainingDeaths = Mathf.Max(0, remainingDeaths - 1);
                        });
                }

                float deathWait = 0f;
                while (remainingDeaths > 0 && deathWait < 1.65f)
                {
                    deathWait += Time.deltaTime;
                    yield return null;
                }

                if (_state != null)
                    diegeticOverlay?.SyncState(_state);
            }
            else
            {
                _playbackCombatSnapshot = null;
            }

            // 4. Final Trigger activation & deferred token summons (only AFTER creature enters graveyard)
            bool hasFinalTriggers = finalTriggerEvents != null && finalTriggerEvents.Count > 0;
            bool hasDeferredSummons = deferredSummonIds != null && deferredSummonIds.Count > 0;
            if (hasFinalTriggers || hasDeferredSummons)
            {
                yield return new WaitForSeconds(0.28f);

                if (hasFinalTriggers)
                {
                    for (int i = 0; i < finalTriggerEvents.Count; i++)
                    {
                        GameEventDto ftEv = finalTriggerEvents[i];
                        if (ftEv == null) continue;
                        Vector3 ftPos;
                        if (string.IsNullOrEmpty(ftEv.sourceInstanceId) || !deadPositionsById.TryGetValue(ftEv.sourceInstanceId, out ftPos))
                        {
                            ftPos = ftEv.playerId == "ai"
                                ? new Vector3(0f, 0.25f, 1.4f)
                                : new Vector3(0f, 0.25f, -1.4f);
                        }
                        EngineCardDefinition ftDef = StreamingCardCatalog.GetCard(ftEv.cardId);
                        Color ftCol = ftDef != null ? ftDef.GetAccentColor() : new Color(0.68f, 0.34f, 1.0f, 1f);
                        vfxManager?.PlayFinalTriggerVFX(ftPos, ftCol);
                        audioManager?.PlayColorCast("BLACK");
                    }
                    yield return new WaitForSeconds(0.55f);
                }

                var revealedIds = new HashSet<string>();
                if (deferredSummonEvents != null)
                {
                    for (int i = 0; i < deferredSummonEvents.Count; i++)
                    {
                        GameEventDto sEv = deferredSummonEvents[i];
                        if (sEv == null || string.IsNullOrEmpty(sEv.instanceId)) continue;
                        revealedIds.Add(sEv.instanceId);
                        _deferredSummonIds.Remove(sEv.instanceId);

                        Vector3 pos = GetSlotPosition(sEv.ownerId ?? sEv.playerId, sEv.slotIndex);
                        if (_boardById.TryGetValue(sEv.instanceId, out var tokenView) && tokenView != null)
                        {
                            pos = tokenView.RestPosition;
                            tokenView.gameObject.SetActive(true);
                            tokenView.PlaySummonDrop();
                        }

                        EngineCardDefinition def = StreamingCardCatalog.GetCard(sEv.cardId);
                        Color col = def != null ? def.GetAccentColor() : Color.cyan;
                        bool isLeg = def != null && def.IsLegendary;
                        if (vfxManager != null && (matchHUD == null || matchHUD.HighFx))
                            vfxManager.PlaySummonVFX(pos, col, isLeg, def?.id);
                        if (isLeg && def != null) matchHUD?.ShowLegendaryEntranceBanner(ArcaneLocale.GetCardName(def));
                        audioManager?.PlaySfx("play");
                        audioManager?.PlayCardVoiceIfAvailable("summon", sEv.cardId);
                        OnMatchVfxEvent?.Invoke(sEv, pos);

                        yield return new WaitForSeconds(0.24f);
                    }
                }

                if (deferredSummonIds != null)
                {
                    foreach (string sid in deferredSummonIds)
                    {
                        if (revealedIds.Contains(sid)) continue;
                        _deferredSummonIds.Remove(sid);
                        if (_boardById.TryGetValue(sid, out var tokenView) && tokenView != null && !tokenView.gameObject.activeSelf)
                        {
                            tokenView.gameObject.SetActive(true);
                            tokenView.PlaySummonDrop();
                            if (vfxManager != null && (matchHUD == null || matchHUD.HighFx))
                            {
                                var token = StreamingCardCatalog.GetCard(tokenView.CardId);
                                vfxManager.PlaySummonVFX(tokenView.RestPosition, Color.cyan, token?.IsLegendary == true, tokenView.CardId);
                            }
                            audioManager?.PlaySfx("play");
                            yield return new WaitForSeconds(0.24f);
                        }
                    }
                }

                yield return new WaitForSeconds(0.36f);
            }

            SafeInvoke(() =>
            {
                matchHUD?.ClearHeroVitalsOverrides();
            }, "CombatEndVitals");
            _lastCombatEndRealtime = Time.realtimeSinceStartup;
            _combatPlaybackRoutine = null;

            if (_hasPendingDayNightTransition && _dayNightTransitionRoutine == null)
            {
                _dayNightTransitionRoutine = StartCoroutine(CoPlayDayNightTransitionAndResume(DayNightPostCombatPauseSeconds));
            }
            else
            {
                if (!IsGameplayPausedForDayNight)
                {
                    SafeInvoke(() =>
                    {
                        RefreshLegalityOverlays();
                        if (_queuedServerPackets.Count == 0)
                        {
                            TryAutoSkipEmptyCombat();
                            if (_state != null) CheckMandatoryModalsAndAutoPick(_state);
                        }
                    }, "CombatEndResume");
                }
                if (_queuedServerPackets.Count > 0 && !_isHoldingForDayNightTransition)
                    StartDrainQueuedPacketsIfNeeded();
            }
        }

        private IEnumerator CoPlayDayNightTransitionAndResume(float preDelaySeconds)
        {
            if (preDelaySeconds > 0f)
                yield return new WaitForSeconds(preDelaySeconds);

            bool isNight = string.Equals(_pendingTimeOfDay, "NIGHT", StringComparison.OrdinalIgnoreCase);
            SafeInvoke(() =>
            {
                matchHUD?.SetPrompt(isNight ? "☾ กำลังเข้าสู่ช่วงเวลากลางคืน..." : "☀ กำลังเข้าสู่ช่วงเวลากลางวัน...");

                if (dayNightController != null)
                {
                    dayNightController.SetNightMode(isNight, 0f);
                    dayNightController.SetCycleProgress(_pendingDayNightTurnsElapsed / 10f, immediate: false);
                }

                dayNightUI?.SyncMatchTime(_pendingTimeOfDay, _pendingDayNightTurnsElapsed, _pendingInLiveMatch);

                if (_pendingInLiveMatch)
                    audioManager?.PlayBgm(isNight ? "night" : "day");
            }, "DayNightStart");

            yield return null;

            float waited = 0f;
            while (dayNightController != null && dayNightController.IsTransitioning && waited < DayNightMaxWaitSeconds)
            {
                waited += Time.deltaTime;
                yield return null;
            }

            if (DayNightPostSettleSeconds > 0f)
                yield return new WaitForSeconds(DayNightPostSettleSeconds);

            if (_pendingPhaseSleepTargetIds.Count > 0)
            {
                SafeInvoke(() =>
                {
                    matchHUD?.SetPrompt(isNight ? "☾ มนตร์นิทราแห่งรัตติกาล..." : "☀ มนตร์นิทราแห่งอรุณรุ่ง...");
                    vfxManager?.PlayPhaseSleepWaveVFX(Vector3.zero, isNight);
                    audioManager?.PlayColorCast(isNight ? "BLACK" : "GRAY");
                }, "DayNightSleepWave");
                yield return new WaitForSeconds(0.38f);

                SafeInvoke(() =>
                {
                    for (int i = 0; i < _pendingPhaseSleepTargetIds.Count; i++)
                    {
                        string sid = _pendingPhaseSleepTargetIds[i];
                        if (_boardById.TryGetValue(sid, out var view) && view != null)
                        {
                            view.SetSuppressSleepVisual(false);
                            vfxManager?.PlayCreatureSleepVFX(view.RestPosition, isNight);
                        }
                    }
                    _pendingPhaseSleepTargetIds.Clear();
                }, "DayNightSleepTargets");
                yield return new WaitForSeconds(0.60f);
            }

            SafeInvoke(ClearAllSuppressedSleepVisuals, "DayNightClearSleep");
            _hasPendingDayNightTransition = false;
            _isHoldingForDayNightTransition = false;
            _dayNightTransitionRoutine = null;
            SafeInvoke(() => matchHUD?.SetPrompt(null), "DayNightClearPrompt");

            if (_queuedServerPackets.Count > 0)
            {
                StartDrainQueuedPacketsIfNeeded();
            }
            else if (_state != null)
            {
                SafeInvoke(() =>
                {
                    RefreshLegalityOverlays();
                    TryAutoSkipEmptyCombat();
                    CheckMandatoryModalsAndAutoPick(_state);
                }, "DayNightResume");
            }
        }

        private void StartDrainQueuedPacketsIfNeeded()
        {
            if (_packetDrainRoutine != null || _queuedServerPackets.Count == 0) return;
            _packetDrainRoutine = StartCoroutine(CoDrainQueuedServerPackets());
        }

        private IEnumerator CoDrainQueuedServerPackets()
        {
            _isReplayingQueuedPackets = true;
            while (_queuedServerPackets.Count > 0)
            {
                if (_combatPlaybackRoutine != null || _clumsyDiscardRoutine != null || _isHoldingForDayNightTransition)
                {
                    yield return null;
                    continue;
                }

                QueuedServerPacket pkt = _queuedServerPackets.Dequeue();
                if (!pkt.IsStateUpdate)
                {
                    SafeInvoke(() =>
                    {
                        _playOptions = pkt.Envelope?.options;
                        bool nextIsStateUpdate = _queuedServerPackets.Count > 0 && _queuedServerPackets.Peek().IsStateUpdate;
                        if (!nextIsStateUpdate && _state != null && !IsGameplayPausedForDayNight)
                        {
                            RefreshLegalityOverlays();
                            TryAutoSkipEmptyCombat();
                            CheckMandatoryModalsAndAutoPick(_state, fromPlayOptions: true);
                        }
                    }, "DrainPlayOptions");
                    continue;
                }

                if (pkt.Envelope?.state == null) continue;
                SafeInvoke(() => ApplyServerState(pkt.Envelope.state, pkt.Envelope.events, pkt.Envelope.options), "DrainStateUpdate");

                while (_combatPlaybackRoutine != null || _clumsyDiscardRoutine != null)
                    yield return null;

                if (!_isHoldingForDayNightTransition && _queuedServerPackets.Count > 0)
                    yield return new WaitForSeconds(QueuedStateReplayGapSeconds);
            }

            _isReplayingQueuedPackets = false;
            _packetDrainRoutine = null;

            if (_state != null && !IsGameplayPausedForDayNight)
            {
                SafeInvoke(() =>
                {
                    RefreshLegalityOverlays();
                    TryAutoSkipEmptyCombat();
                    CheckMandatoryModalsAndAutoPick(_state);
                }, "DrainEndResume");
            }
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

        private static readonly int FieldBaseColorId = Shader.PropertyToID("_BaseColor");

        private void Update()
        {
            bool anyPlaybackLock = _combatPlaybackRoutine != null || _clumsyDiscardRoutine != null ||
                                   _isHoldingForDayNightTransition || _isReplayingQueuedPackets;
            if (anyPlaybackLock)
            {
                if (_playbackLockStartedRealtime < 0f)
                    _playbackLockStartedRealtime = Time.realtimeSinceStartup;
                else if ((Time.realtimeSinceStartup - _playbackLockStartedRealtime) >= PlaybackWatchdogTimeoutSeconds)
                {
                    Debug.LogWarning("[RemoteMatchController] Playback watchdog timeout (>18s); recovering UI & state.");
                    ForceRecoverFromStuckPlayback();
                }
            }
            else
            {
                _playbackLockStartedRealtime = -1f;
            }

            if (combatLinks != null)
            {
                var activeCombat = _showcaseCombatOverride ?? _playbackCombatSnapshot ?? _state?.combat;
                bool choosingBlockers = _state != null && _state.phase == "PLAYING" &&
                                        _state.turnStep == "DECLARE_BLOCKERS" &&
                                        _state.combat?.defendingPlayer == "player";
                combatLinks.SyncCombat(
                    activeCombat,
                    _boardById,
                    new Vector3(0f, 0.45f, 3.85f),
                    new Vector3(0f, 0.45f, -3.85f),
                    _dyingViews,
                    defendingPlayerChoosingBlockers: choosingBlockers,
                    activelyAimingBlocker: _targetMode == PendingTargetMode.SelectBlockerTarget);
            }

            if (_state == null || _state.phase != "PLAYING" || mainCamera == null)
            {
                targetingArc?.Hide();
                SetFieldReadyGlowActive(false);
                return;
            }

            UpdateFieldReadyGlowVisual();

            Mouse mouse = Mouse.current;
            if (mouse == null) return;
            Vector2 mousePos = mouse.position.ReadValue();

            if (_isDraggingHandCard && !mouse.leftButton.isPressed)
                _isDraggingHandCard = false;
            if (_isDraggingBlocker && !mouse.leftButton.isPressed && !mouse.leftButton.wasReleasedThisFrame)
                _isDraggingBlocker = false;

            if (mouse.rightButton.wasPressedThisFrame && _targetMode != PendingTargetMode.None)
            {
                ClearTargetMode();
                return;
            }

            UpdateBoardHover(mousePos);
            UpdateTargetingArcVisual(mousePos);

            if (choiceModals != null && choiceModals.IsOpen) return;
            if (IsGameplayPausedForDayNight)
            {
                _isDraggingBlocker = false;
                return;
            }

            bool overUi = EventSystem.current != null && EventSystem.current.IsPointerOverGameObject();
            if (_isDraggingBlocker && mouse.leftButton.wasReleasedThisFrame)
            {
                _isDraggingBlocker = false;
                if (!overUi &&
                    Vector2.Distance(mousePos, _blockerPressScreenPos) >= 18f &&
                    _targetMode == PendingTargetMode.SelectBlockerTarget &&
                    !string.IsNullOrEmpty(_selectedBlockerId))
                {
                    if (_hoveredCard != null && !_hoveredCard.IsPlayerOwner)
                    {
                        if (_playOptions?.blockOptions != null &&
                            _playOptions.blockOptions.TryGetValue(_selectedBlockerId, out var dragAttackers) &&
                            dragAttackers != null &&
                            dragAttackers.Contains(_hoveredCard.InstanceId))
                        {
                            SendAssignBlocker(_selectedBlockerId, _hoveredCard.InstanceId);
                            ClearTargetMode();
                        }
                        else if (_state.combat?.attackers != null && _state.combat.attackers.Contains(_hoveredCard.InstanceId))
                        {
                            matchHUD?.SetPrompt("ตัวป้องกันนี้ไม่สามารถบล็อกเป้าหมายนี้ได้ (ตรวจ Flying / Reach)");
                        }
                    }
                    return;
                }
            }

            if (!_isDraggingHandCard && !overUi)
            {
                if (mouse.leftButton.wasPressedThisFrame) HandleBoardLeftClick();
                else if (mouse.rightButton.wasPressedThisFrame) HandleBoardRightClick();
            }
        }

        private void SetFieldReadyGlowActive(bool active)
        {
            if (_plyFieldAuraRenderer != null && _plyFieldAuraRenderer.gameObject.activeSelf != active)
                _plyFieldAuraRenderer.gameObject.SetActive(active);
            if (_plyFieldRimRenderer != null && _plyFieldRimRenderer.gameObject.activeSelf != active)
                _plyFieldRimRenderer.gameObject.SetActive(active);
            if (_plyFieldReadyLight != null)
            {
                _plyFieldReadyLight.enabled = active;
                if (!active) _plyFieldReadyLight.intensity = 0f;
            }
            if (_plyFieldReadyParticles != null)
            {
                if (active)
                {
                    if (!_plyFieldReadyParticles.isPlaying) _plyFieldReadyParticles.Play();
                }
                else if (_plyFieldReadyParticles.isPlaying || _plyFieldReadyParticles.particleCount > 0)
                {
                    _plyFieldReadyParticles.Stop(true, ParticleSystemStopBehavior.StopEmitting);
                }
            }
            if (_plyFieldReadyPillGo != null && _plyFieldReadyPillGo.activeSelf != active)
                _plyFieldReadyPillGo.SetActive(active);
        }

        private void UpdateFieldReadyGlowVisual()
        {
            if (!_hasValidPlayerFieldAbility)
            {
                SetFieldReadyGlowActive(false);
                return;
            }

            SetFieldReadyGlowActive(true);
            float t = Time.time;
            float pulse = 0.78f + 0.22f * Mathf.Sin(t * 3.8f);
            float hoverBoost = _isHoveringPlayerField ? 1.32f : 1.0f;

            if (_fieldPropBlock == null) _fieldPropBlock = new MaterialPropertyBlock();

            if (_plyFieldAuraRenderer != null)
            {
                Color auraCol = _plyFieldAccentColor;
                auraCol.a = Mathf.Clamp01(0.76f * pulse * hoverBoost);
                _plyFieldAuraRenderer.GetPropertyBlock(_fieldPropBlock);
                _fieldPropBlock.SetColor(FieldBaseColorId, auraCol);
                _plyFieldAuraRenderer.SetPropertyBlock(_fieldPropBlock);
            }

            if (_plyFieldRimRenderer != null)
            {
                Color rimCol = Color.Lerp(_plyFieldAccentColor, new Color(1.0f, 0.94f, 0.62f, 1f), 0.45f);
                rimCol.a = Mathf.Clamp01(0.88f * pulse * hoverBoost);
                _plyFieldRimRenderer.GetPropertyBlock(_fieldPropBlock);
                _fieldPropBlock.SetColor(FieldBaseColorId, rimCol);
                _plyFieldRimRenderer.SetPropertyBlock(_fieldPropBlock);
            }

            if (_plyFieldReadyLight != null)
            {
                _plyFieldReadyLight.color = Color.Lerp(_plyFieldAccentColor, new Color(1.0f, 0.88f, 0.42f, 1f), 0.4f);
                _plyFieldReadyLight.intensity = (1.6f + 1.0f * (0.5f + 0.5f * Mathf.Sin(t * 3.8f))) * hoverBoost;
            }

            if (_plyFieldReadyParticles != null)
            {
                var main = _plyFieldReadyParticles.main;
                Color pCol = Color.Lerp(_plyFieldAccentColor, Color.white, 0.35f);
                pCol.a = 0.85f;
                main.startColor = pCol;
            }

            if (_plyFieldReadyPillGo != null)
            {
                float pillScale = 0.0045f * (_isHoveringPlayerField ? 1.09f : (0.98f + 0.04f * Mathf.Sin(t * 3.8f)));
                _plyFieldReadyPillGo.transform.localScale = new Vector3(pillScale, pillScale, pillScale);
                if (_plyFieldReadyPillRim != null)
                {
                    _plyFieldReadyPillRim.effectColor = Color.Lerp(
                        new Color(1.0f, 0.82f, 0.28f, 0.95f),
                        new Color(1.0f, 0.96f, 0.72f, 1f),
                        0.5f + 0.5f * Mathf.Sin(t * 4.2f));
                }
            }
        }

        private void UpdateBoardHover(Vector2 mousePos)
        {
            BoardCard3DView nextCard = null;
            ArenaSlotView nextSlot = null;
            bool nextHoverPlyField = false;
            bool nextHoverOppField = false;

            bool overUi = EventSystem.current != null && EventSystem.current.IsPointerOverGameObject();
            if (!overUi || _isDraggingHandCard || _isDraggingBlocker)
            {
                Ray ray = mainCamera.ScreenPointToRay(mousePos);
                int hitCount = Physics.RaycastNonAlloc(ray, _raycastHits, 120f);
                float bestCardDist = float.MaxValue;
                float bestSlotDist = float.MaxValue;

                for (int i = 0; i < hitCount; i++)
                {
                    RaycastHit hit = _raycastHits[i];
                    if (hit.collider == null) continue;

                    BoardCard3DView card = hit.collider.GetComponentInParent<BoardCard3DView>();
                    if (card != null && hit.distance < bestCardDist)
                    {
                        bestCardDist = hit.distance;
                        nextCard = card;
                    }

                    ArenaSlotView slot = hit.collider.GetComponentInParent<ArenaSlotView>();
                    if (slot != null && hit.distance < bestSlotDist)
                    {
                        bestSlotDist = hit.distance;
                        nextSlot = slot;
                    }

                    string hitName = hit.collider.gameObject.name;
                    if (hitName == "PlayerFieldShrine") nextHoverPlyField = true;
                    else if (hitName == "OpponentFieldShrine") nextHoverOppField = true;
                }
            }

            if (nextCard != null)
            {
                nextHoverPlyField = false;
                nextHoverOppField = false;
            }

            if (_hoveredCard != nextCard)
            {
                if (_hoveredCard != null) _hoveredCard.SetHover(false);
                _hoveredCard = nextCard;
                if (_hoveredCard != null)
                {
                    _isHoveringPlayerField = false;
                    _isHoveringOpponentField = false;
                    _hoveredCard.SetHover(true);
                    ProjectedEffectiveStatsDto eff = null;
                    _playOptions?.effectiveBoardStats?.TryGetValue(_hoveredCard.InstanceId, out eff);
                    matchHUD?.ShowHoverPreview(_hoveredCard.CardId, _hoveredCard.ServerMinion, eff);
                }
                else if (!nextHoverPlyField && !nextHoverOppField && _hoveredHandCard == null)
                {
                    matchHUD?.HideHoverPreview();
                }
            }

            if (_hoveredCard == null && (nextHoverPlyField != _isHoveringPlayerField || nextHoverOppField != _isHoveringOpponentField))
            {
                _isHoveringPlayerField = nextHoverPlyField;
                _isHoveringOpponentField = nextHoverOppField;

                if (_isHoveringPlayerField && _state?.players != null && _state.players.TryGetValue("player", out var ply) && ply.field != null)
                    matchHUD?.ShowHoverPreview(ply.field.cardId);
                else if (_isHoveringOpponentField && _state?.players != null && _state.players.TryGetValue("ai", out var opp) && opp.field != null)
                    matchHUD?.ShowHoverPreview(opp.field.cardId);
                else if (_hoveredHandCard == null)
                    matchHUD?.HideHoverPreview();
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
            else if (_targetMode == PendingTargetMode.MoveDestinationSlot && _pendingMoveTarget != null &&
                     !string.IsNullOrEmpty(_pendingMoveTarget.instanceId) &&
                     _boardById.TryGetValue(_pendingMoveTarget.instanceId, out var moveSrc) && moveSrc != null)
            {
                startWorld = moveSrc.RestPosition;
            }
            else if (_targetMode == PendingTargetMode.CreatureSlotAfterTargets && handUI != null &&
                     !string.IsNullOrEmpty(_pendingCardInstanceId) &&
                     handUI.TryGetCardTopScreenPosition(_pendingCardInstanceId, out Vector2 cTopSp))
            {
                startWorld = ScreenPointToBoardPoint(cTopSp);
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
            bool selectingSummonSlot = (_targetMode == PendingTargetMode.SpellOrCardTarget &&
                                        !_pendingSummonSlotIndex.HasValue &&
                                        pendingDef != null && pendingDef.IsCreature) ||
                                       _targetMode == PendingTargetMode.CreatureSlotAfterTargets;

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
                else if (_targetMode == PendingTargetMode.MoveDestinationSlot && _pendingMoveValidSlots != null && _pendingMoveTarget != null)
                {
                    bool srcIsPlayer = _boardById.TryGetValue(_pendingMoveTarget.instanceId, out var srcV) && srcV != null && srcV.IsPlayerOwner;
                    lockedOnTarget = _hoveredCard.IsPlayerOwner == srcIsPlayer && _pendingMoveValidSlots.Contains(_hoveredCard.SlotIndex);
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
                else if (_targetMode == PendingTargetMode.MoveDestinationSlot && _pendingMoveValidSlots != null && _pendingMoveTarget != null)
                {
                    bool srcIsPlayer = _boardById.TryGetValue(_pendingMoveTarget.instanceId, out var srcV) && srcV != null && srcV.IsPlayerOwner;
                    lockedOnTarget = _hoveredSlot.IsPlayerSide == srcIsPlayer && _pendingMoveValidSlots.Contains(_hoveredSlot.SlotIndex);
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
                PlayableHandOptionDto opt = FindPlayOption(card.instanceId);
                int? effCost = opt?.effectiveCost;
                string unplayableReason = (opt != null && !opt.valid) ? opt.reason : null;
                matchHUD?.ShowHoverPreview(card.cardId, costOverride: effCost, unplayableReason: unplayableReason);
                EngineCardDefinition def = StreamingCardCatalog.GetCard(card.cardId);
                ServerPlayerState ply = null;
                _state?.players?.TryGetValue("player", out ply);
                matchHUD?.SetManaSpendPreview(def, effCost, ply);
            }
            else if (!entered && _hoveredHandCard == card)
            {
                _hoveredHandCard = null;
                matchHUD?.ClearManaSpendPreview();
                if (_hoveredCard == null) matchHUD?.HideHoverPreview();
            }
        }

        private void HandleHandCardClicked(ServerCardInstance card)
        {
            if (IsGameplayPausedForDayNight) return;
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
            if (IsGameplayPausedForDayNight) return;
            if (card == null) return;
            _isDraggingHandCard = true;
            PlayableHandOptionDto opt = FindPlayOption(card.instanceId);
            EngineCardDefinition def = StreamingCardCatalog.GetCard(card.cardId);
            ServerPlayerState ply = null;
            _state?.players?.TryGetValue("player", out ply);
            matchHUD?.SetManaSpendPreview(def, opt?.effectiveCost, ply);
            BeginHandCardFlow(card, true, screenPos);
        }

        private void HandleHandCardDragged(ServerCardInstance card, Vector2 screenPos)
        {
            UpdateBoardHover(screenPos);
        }

        private void HandleHandCardEndDrag(ServerCardInstance card, Vector2 screenPos)
        {
            _isDraggingHandCard = false;
            matchHUD?.ClearManaSpendPreview();
            if (IsGameplayPausedForDayNight || card == null || _state == null) { ClearTargetMode(); return; }
            PlayableHandOptionDto opt = FindPlayOption(card.instanceId);
            if (opt == null || !opt.valid) { ClearTargetMode(); return; }

            bool hasModalFlow = (opt.emberGraveFuel != null && opt.emberGraveFuel.Count > 0) ||
                                (opt.emberOverheatCost > 0 && (opt.emberOverheatCanPayHp || opt.emberOverheatCanPayFlame)) ||
                                !string.IsNullOrEmpty(opt.timeCastMode) ||
                                (opt.castModes != null && opt.castModes.Count > 0) ||
                                (opt.frostAvatarOptions != null && opt.frostAvatarOptions.Count > 0) ||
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
                        if (opt.moveTargetSlots != null && opt.moveTargetSlots.TryGetValue(tr.instanceId, out var destSlots) && destSlots != null && destSlots.Count > 0)
                        {
                            _pendingCardInstanceId = card.instanceId;
                            EnterMoveDestinationSlotMode(tr, destSlots, opt.isFrostSwap, title);
                            return;
                        }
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
                choiceModals?.ShowEmberGraveExile(title, opt.emberGraveFuel, opt.emberGraveFuelMinRequired,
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
            if (opt.emberOverheatCost > 0 && (opt.emberOverheatCanPayHp || opt.emberOverheatCanPayFlame))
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
                    mode => { _pendingCastMode = mode; ContinueAfterCastModes(card, opt, false); },
                    ClearTargetMode);
                return;
            }

            ContinueAfterCastModes(card, opt, fromDrag);
        }

        private void ContinueAfterCastModes(ServerCardInstance card, PlayableHandOptionDto opt, bool fromDrag)
        {
            EngineCardDefinition def = StreamingCardCatalog.GetCard(card.cardId);
            string title = def != null ? (string.IsNullOrEmpty(def.name) ? def.nameEn : def.name) : card.cardId;

            if (opt.frostAvatarOptions != null && opt.frostAvatarOptions.Count > 0)
            {
                if (fromDrag) return;
                choiceModals?.ShowFrostAvatarPicker(title, opt.frostAvatarOptions,
                    encodedX => { _pendingXValue = encodedX; ContinueHandCardAfterModals(card, opt, false); },
                    ClearTargetMode);
                return;
            }

            if (opt.hasX)
            {
                if (fromDrag) return;
                if (opt.xMustUseAll && opt.minX == opt.maxX)
                {
                    _pendingXValue = opt.minX;
                    ContinueHandCardAfterModals(card, opt, false);
                    return;
                }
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
                bool onlyEmptyGroup = opt.multiTargetGroups.Count == 1 && (opt.multiTargetGroups[0] == null || opt.multiTargetGroups[0].Count == 0);
                if (onlyEmptyGroup)
                {
                    _pendingMultiTargets = new List<TargetRefDto>();
                    if (def != null && def.IsCreature && opt.freeSlots != null && opt.freeSlots.Count > 0)
                    {
                        EnterCreatureSlotAfterTargetsMode(opt.freeSlots, title);
                        return;
                    }
                    SendPlayCard(card.instanceId, castMode: _pendingCastMode, xVal: _pendingXValue, targets: _pendingMultiTargets);
                    return;
                }

                choiceModals?.ShowMultiTarget(title, _state, opt,
                    targets =>
                    {
                        _pendingMultiTargets = targets ?? new List<TargetRefDto>();
                        if (def != null && def.IsCreature && opt.freeSlots != null && opt.freeSlots.Count > 0)
                        {
                            EnterCreatureSlotAfterTargetsMode(opt.freeSlots, title);
                            return;
                        }
                        SendPlayCard(card.instanceId, castMode: _pendingCastMode, xVal: _pendingXValue, targets: _pendingMultiTargets);
                    },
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
                    handUI?.UpdateServerSelection(_pendingCardInstanceId);
                    matchHUD?.SetPrompt($"เลือกช่องฝ่ายคุณเพื่ออัญเชิญ {title}");
                }
                return;
            }

            if (opt.requiresTarget)
            {
                _targetMode = PendingTargetMode.SpellOrCardTarget;
                _pendingValidTargets = opt.validTargets;
                HighlightTargets(opt.validTargets);
                handUI?.UpdateServerSelection(_pendingCardInstanceId);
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
            handUI?.UpdateServerSelection(_pendingCardInstanceId);
            matchHUD?.SetPrompt($"เลือกเป้าหมาย ETB สำหรับ {title} (คลิกขวาเพื่อยกเลิก)");
        }

        private void EnterMoveDestinationSlotMode(TargetRefDto target, List<int> validSlots, bool isFrostSwap, string title)
        {
            for (int i = 0; i < 7; i++)
            {
                if (_playerSlots[i] != null) _playerSlots[i].SetTargetHighlight(SlotHighlightMode.None);
                if (_opponentSlots[i] != null) _opponentSlots[i].SetTargetHighlight(SlotHighlightMode.None);
            }
            foreach (var kv in _boardById)
            {
                if (kv.Value != null) kv.Value.SetTargetHighlight(false, false);
            }
            matchHUD?.SetHeroTargetHighlights(false, false);

            _targetMode = PendingTargetMode.MoveDestinationSlot;
            _pendingMoveTarget = target;
            _pendingMoveValidSlots = validSlots;
            _pendingMoveIsFrostSwap = isFrostSwap;

            bool srcIsPlayer = target != null && !string.IsNullOrEmpty(target.instanceId) &&
                               _boardById.TryGetValue(target.instanceId, out var srcView) && srcView != null && srcView.IsPlayerOwner;
            ArenaSlotView[] sideSlots = srcIsPlayer ? _playerSlots : _opponentSlots;
            var slotSet = new HashSet<int>(validSlots ?? new List<int>());
            for (int i = 0; i < 7; i++)
            {
                if (slotSet.Contains(i) && sideSlots[i] != null)
                    sideSlots[i].SetTargetHighlight(SlotHighlightMode.ValidSummon);
            }
            if (isFrostSwap)
            {
                foreach (var kv in _boardById)
                {
                    if (kv.Value != null && kv.Value.IsPlayerOwner == srcIsPlayer && slotSet.Contains(kv.Value.SlotIndex))
                        kv.Value.SetTargetHighlight(!srcIsPlayer, srcIsPlayer);
                }
            }
            handUI?.UpdateServerSelection(_pendingCardInstanceId);
            matchHUD?.SetPrompt($"เลือกช่องปลายทาง{(isFrostSwap ? " (หรือสลับตำแหน่ง)" : "")} สำหรับ {title} (คลิกขวาเพื่อยกเลิก)");
        }

        private void EnterCreatureSlotAfterTargetsMode(List<int> freeSlots, string title)
        {
            _targetMode = PendingTargetMode.CreatureSlotAfterTargets;
            for (int i = 0; i < freeSlots.Count; i++)
            {
                int slot = freeSlots[i];
                if (_playerSlots[slot] != null) _playerSlots[slot].SetTargetHighlight(SlotHighlightMode.ValidSummon);
            }
            handUI?.UpdateServerSelection(_pendingCardInstanceId);
            matchHUD?.SetPrompt($"เลือกช่องฝ่ายคุณเพื่ออัญเชิญ {title}");
        }

        private void HandleBoardLeftClick()
        {
            if (_state == null) return;

            if (_hoveredCard == null && Mouse.current != null)
                UpdateBoardHover(Mouse.current.position.ReadValue());

            // Check graveyard tray / field shrine hits first (only when not actively targeting)
            if (_targetMode == PendingTargetMode.None)
            {
                if (mainCamera == null || Mouse.current == null) return;
                Ray ray = mainCamera.ScreenPointToRay(Mouse.current.position.ReadValue());
                int hitCount = Physics.RaycastNonAlloc(ray, _raycastHits, 120f);
                for (int i = 0; i < hitCount; i++)
                {
                    Collider col = _raycastHits[i].collider;
                    if (col == null) continue;
                    string hitName = col.gameObject.name;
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
                if (_hoveredCard == null && _isHoveringPlayerField)
                {
                    TryActivateFirstValidAbility("FIELD");
                    return;
                }
            }

            if (_targetMode == PendingTargetMode.MoveDestinationSlot && _pendingMoveTarget != null && _pendingMoveValidSlots != null)
            {
                bool srcIsPlayer = _boardById.TryGetValue(_pendingMoveTarget.instanceId, out var srcV) && srcV != null && srcV.IsPlayerOwner;
                int pickedSlot = -1;
                if (_hoveredSlot != null && _hoveredSlot.IsPlayerSide == srcIsPlayer && _pendingMoveValidSlots.Contains(_hoveredSlot.SlotIndex))
                    pickedSlot = _hoveredSlot.SlotIndex;
                else if (_hoveredCard != null && _hoveredCard.IsPlayerOwner == srcIsPlayer && _pendingMoveValidSlots.Contains(_hoveredCard.SlotIndex))
                    pickedSlot = _hoveredCard.SlotIndex;

                if (pickedSlot >= 0)
                {
                    SendPlayCard(_pendingCardInstanceId, slotIndex: pickedSlot, target: _pendingMoveTarget, castMode: _pendingCastMode, xVal: _pendingXValue);
                    return;
                }
                ClearTargetMode();
                return;
            }

            if (_targetMode == PendingTargetMode.CreatureSlotAfterTargets)
            {
                if (_hoveredSlot != null && _hoveredSlot.IsPlayerSide)
                {
                    PlayableHandOptionDto opt = FindPlayOption(_pendingCardInstanceId);
                    if (opt != null && opt.freeSlots != null && opt.freeSlots.Contains(_hoveredSlot.SlotIndex))
                    {
                        SendPlayCard(_pendingCardInstanceId, slotIndex: _hoveredSlot.SlotIndex, castMode: _pendingCastMode, xVal: _pendingXValue, targets: _pendingMultiTargets);
                        return;
                    }
                }
                ClearTargetMode();
                return;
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
                        SendPlayCard(_pendingCardInstanceId, slotIndex: _hoveredSlot.SlotIndex, castMode: _pendingCastMode, xVal: _pendingXValue, targets: _pendingMultiTargets);
                        return;
                    }
                }
                if (_hoveredCard != null)
                {
                    TargetRefDto tr = new TargetRefDto { kind = "MINION", instanceId = _hoveredCard.InstanceId };
                    if (IsValidTargetInList(tr, _pendingValidTargets))
                    {
                        PlayableHandOptionDto opt = FindPlayOption(_pendingCardInstanceId);
                        if (opt?.moveTargetSlots != null && opt.moveTargetSlots.TryGetValue(tr.instanceId, out var destSlots) && destSlots != null && destSlots.Count > 0)
                        {
                            string title = def != null ? (string.IsNullOrEmpty(def.name) ? def.nameEn : def.name) : _pendingCardInstanceId;
                            EnterMoveDestinationSlotMode(tr, destSlots, opt.isFrostSwap, title);
                            return;
                        }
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
                if (_hoveredCard != null && !_hoveredCard.IsPlayerOwner)
                {
                    if (_playOptions?.blockOptions != null &&
                        _playOptions.blockOptions.TryGetValue(_selectedBlockerId, out var attackers) &&
                        attackers != null &&
                        attackers.Contains(_hoveredCard.InstanceId))
                    {
                        SendAssignBlocker(_selectedBlockerId, _hoveredCard.InstanceId);
                        ClearTargetMode();
                        return;
                    }

                    if (_state.combat?.attackers != null && _state.combat.attackers.Contains(_hoveredCard.InstanceId))
                    {
                        matchHUD?.SetPrompt("ตัวป้องกันนี้ไม่สามารถบล็อกเป้าหมายนี้ได้ (ตรวจ Flying / Reach)");
                        return;
                    }
                }
                else if (_hoveredCard != null && _hoveredCard.InstanceId == _selectedBlockerId)
                {
                    SendAssignBlocker(_selectedBlockerId, null);
                    ClearTargetMode();
                    return;
                }
                else if (_hoveredCard != null && _hoveredCard.IsPlayerOwner &&
                         _playOptions?.blockOptions != null &&
                         _playOptions.blockOptions.TryGetValue(_hoveredCard.InstanceId, out var otherValidAtk) &&
                         otherValidAtk != null && otherValidAtk.Count > 0)
                {
                    BeginSelectBlockerTarget(_hoveredCard, otherValidAtk);
                    _isDraggingBlocker = true;
                    _blockerPressScreenPos = Mouse.current != null ? Mouse.current.position.ReadValue() : Vector2.zero;
                    return;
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
                    if (_hoveredCard.ServerMinion?.keywords?.Contains("TITAN") != true && TryGetAssignedAttackerForBlocker(_hoveredCard.InstanceId, out _))
                    {
                        SendAssignBlocker(_hoveredCard.InstanceId, null);
                        ClearTargetMode();
                        return;
                    }
                    if (_playOptions?.blockOptions != null &&
                        _playOptions.blockOptions.TryGetValue(_hoveredCard.InstanceId, out var validAtk) &&
                        validAtk != null && validAtk.Count > 0)
                    {
                        if (validAtk.Count == 1)
                        {
                            SendAssignBlocker(_hoveredCard.InstanceId, validAtk[0]);
                            ClearTargetMode();
                            return;
                        }
                        BeginSelectBlockerTarget(_hoveredCard, validAtk);
                        _isDraggingBlocker = true;
                        _blockerPressScreenPos = Mouse.current != null ? Mouse.current.position.ReadValue() : Vector2.zero;
                    }
                    return;
                }
                if ((_state.turnStep == "MAIN_1" || _state.turnStep == "MAIN_2") && _state.activePlayer == "player")
                {
                    // A normal board click may activate an available ability; combat requires the explicit HUD command.
                    if (HasValidAbilityForInstance(_hoveredCard.InstanceId))
                        TryActivateValidAbilityForInstance(_hoveredCard.InstanceId);
                    return;
                }
            }
            else if (_hoveredCard != null && !_hoveredCard.IsPlayerOwner &&
                     _targetMode == PendingTargetMode.None &&
                     _state.turnStep == "DECLARE_BLOCKERS" &&
                     _state.combat?.defendingPlayer == "player" &&
                     _state.combat.attackers != null &&
                     _state.combat.attackers.Contains(_hoveredCard.InstanceId))
            {
                matchHUD?.SetPrompt("คลิกเลือกมอนสเตอร์ฝั่งคุณ (กรอบฟ้า) ก่อน แล้วคลิก/ลากไปที่ตัวโจมตีศัตรู");
            }
        }

        private void BeginSelectBlockerTarget(BoardCard3DView blockerView, List<string> validAtk)
        {
            if (blockerView == null || validAtk == null) return;
            ClearTargetMode();
            _selectedBlockerId = blockerView.InstanceId;
            _targetMode = PendingTargetMode.SelectBlockerTarget;
            blockerView.SetSelected(true);

            var validSet = new HashSet<string>(validAtk);
            if (_state?.combat?.attackers != null)
            {
                for (int i = 0; i < _state.combat.attackers.Count; i++)
                {
                    string attId = _state.combat.attackers[i];
                    if (_boardById.TryGetValue(attId, out var av) && av != null)
                        av.SetBlockerTargetVisual(validSet.Contains(attId), !validSet.Contains(attId));
                }
            }

            matchHUD?.SetPrompt("คลิกหรือลากไปที่มอนสเตอร์ที่กำลังโจมตีเพื่อเข้าสกัดกั้น (คลิกตัวเดิม/คลิกขวาเพื่อยกเลิก)");
        }

        private void RefreshTitanSlotLocks(ServerGameState state)
        {
            void Apply(string side, ArenaSlotView[] slots)
            {
                if (slots == null) return;
                var locked = new HashSet<int>();
                if (state?.players != null && state.players.TryGetValue(side, out var owner) && owner?.board != null)
                    foreach (var minion in owner.board)
                        if (minion?.titanLockedSlot is int slot) locked.Add(slot);
                foreach (var view in slots)
                    if (view != null) view.SetTitanLocked(locked.Contains(view.SlotIndex));
            }
            Apply("player", _playerSlots);
            Apply("ai", _opponentSlots);
        }

        private void SendAssignBlocker(string blockerId, string attackerId)
        {
            if (string.IsNullOrEmpty(blockerId)) return;
            wsClient?.SendAction(new AssignBlockerActionDto
            {
                blockerInstanceId = blockerId,
                attackerInstanceId = attackerId
            });
        }

        private void HandleBoardRightClick()
        {
            if (_hoveredCard == null && Mouse.current != null)
                UpdateBoardHover(Mouse.current.position.ReadValue());
            if (_hoveredCard == null || !_hoveredCard.IsPlayerOwner) return;

            if (_state != null &&
                _state.turnStep == "DECLARE_BLOCKERS" &&
                _state.combat?.defendingPlayer == "player" &&
                TryGetAssignedAttackerForBlocker(_hoveredCard.InstanceId, out _))
            {
                SendAssignBlocker(_hoveredCard.InstanceId, null);
                ClearTargetMode();
                return;
            }

            TryActivateValidAbilityForInstance(_hoveredCard.InstanceId);
        }

        private bool TryGetAssignedAttackerForBlocker(string blockerId, out string attackerId)
        {
            attackerId = null;
            if (string.IsNullOrEmpty(blockerId) || _state?.combat?.blockers == null) return false;
            foreach (var kv in _state.combat.blockers)
            {
                if (kv.Value != null && kv.Value.Contains(blockerId))
                {
                    attackerId = kv.Key;
                    return true;
                }
            }
            return false;
        }

        private bool HasValidAbilityForInstance(string instanceId)
        {
            if (string.IsNullOrEmpty(instanceId) || _playOptions?.playableAbilities == null) return false;
            for (int i = 0; i < _playOptions.playableAbilities.Count; i++)
            {
                var ab = _playOptions.playableAbilities[i];
                if (ab != null && ab.instanceId == instanceId && ab.valid)
                    return true;
            }
            return false;
        }

        private void TryActivateValidAbilityForInstance(string instanceId)
        {
            if (string.IsNullOrEmpty(instanceId) || _playOptions?.playableAbilities == null) return;
            var validList = new List<PlayableAbilityOptionDto>();
            for (int i = 0; i < _playOptions.playableAbilities.Count; i++)
            {
                var ab = _playOptions.playableAbilities[i];
                if (ab != null && ab.instanceId == instanceId && ab.valid)
                    validList.Add(ab);
            }
            if (validList.Count == 1)
            {
                TriggerAbilityOption(validList[0]);
            }
            else if (validList.Count > 1)
            {
                string sourceTitle = null;
                if (_boardById.TryGetValue(instanceId, out var view) && view != null)
                {
                    EngineCardDefinition def = StreamingCardCatalog.GetCard(view.CardId);
                    if (def != null) sourceTitle = ArcaneLocale.GetCardName(def);
                }
                choiceModals?.ShowAbilityPicker(sourceTitle, validList, TriggerAbilityOption, ClearTargetMode);
            }
        }

        private void TryActivateFirstValidAbility(string sourceKind)
        {
            if (_playOptions?.playableAbilities == null) return;
            var validList = new List<PlayableAbilityOptionDto>();
            for (int i = 0; i < _playOptions.playableAbilities.Count; i++)
            {
                var ab = _playOptions.playableAbilities[i];
                if (ab != null && ab.sourceKind == sourceKind && ab.valid)
                    validList.Add(ab);
            }
            if (validList.Count == 1)
            {
                TriggerAbilityOption(validList[0]);
            }
            else if (validList.Count > 1)
            {
                string sourceTitle = null;
                if (sourceKind == "FIELD" && _state?.players != null &&
                    _state.players.TryGetValue("player", out var ply) && ply.field != null)
                {
                    EngineCardDefinition def = StreamingCardCatalog.GetCard(ply.field.cardId);
                    if (def != null) sourceTitle = ArcaneLocale.GetCardName(def);
                }
                choiceModals?.ShowAbilityPicker(sourceTitle, validList, TriggerAbilityOption, ClearTargetMode);
            }
        }

        private void TriggerAbilityOption(PlayableAbilityOptionDto ab)
        {
            if (ab == null || !ab.valid) return;
            ClearTargetMode();
            _pendingAbility = ab;

            string title = string.IsNullOrEmpty(ab.name) ? "สกิลการ์ด" : ab.name;
            if (ab.paymentOptions != null && ab.paymentOptions.Count > 0)
            {
                choiceModals?.ShowPaymentModes(
                    title,
                    ab.paymentOptions,
                    mode =>
                    {
                        _pendingPaymentMode = mode;
                        ContinueAbilityAfterPayment(ab);
                    },
                    ClearTargetMode);
                return;
            }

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
            if (ab.leviathanOptions != null && ab.leviathanOptions.Count > 0)
            {
                choiceModals?.ShowLeviathanPicker(
                    title,
                    ab.leviathanOptions,
                    mask => SendActivateAbility(ab, _pendingPaymentMode, mask, null),
                    ClearTargetMode);
                return;
            }

            if (ab.aureliaOptions != null && ab.aureliaOptions.Count > 0)
            {
                choiceModals?.ShowAureliaPicker(
                    title,
                    ab.aureliaOptions,
                    ab.aureliaValidMasks,
                    mask => SendActivateAbility(ab, _pendingPaymentMode, mask, null),
                    ClearTargetMode);
                return;
            }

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
            bool isPaymentChoice = !string.IsNullOrEmpty(paymentMode) ||
                                   (ab.paymentOptions != null && ab.paymentOptions.Count > 0);
            wsClient?.SendAction(new
            {
                type = "ACTIVATE_ABILITY",
                playerId = "player",
                sourceKind = ab.sourceKind,
                instanceId = ab.instanceId,
                abilityId = ab.abilityId,
                paymentMode,
                xValue = isPaymentChoice ? (int?)null : xVal,
                target = isPaymentChoice ? null : target
            });
            ClearTargetMode();
        }

        private void HandleGraveyardResourceClicked(string color)
        {
            if (IsGameplayPausedForDayNight) return;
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
            _pendingMultiTargets = null;
            _pendingMoveTarget = null;
            _pendingMoveValidSlots = null;
            _pendingMoveIsFrostSwap = false;
            _pendingAbility = null;
            _pendingPaymentMode = null;
            _pendingResourceColor = null;
            _pendingValidTargets = null;
            _selectedBlockerId = null;
            _isDraggingHandCard = false;
            _isDraggingBlocker = false;

            targetingArc?.Hide();
            matchHUD?.ClearManaSpendPreview();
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
                    kv.Value.SetBlockerTargetVisual(false, false);
                }
            }

            if (_state != null && _state.phase != "MULLIGAN")
                handUI?.UpdateServerSelection(null);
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
            _deferredSummonIds.Clear();
            _pendingPhaseSleepTargetIds.Clear();

            foreach (var kv in _dyingViews)
            {
                if (kv.Value != null) Destroy(kv.Value.gameObject);
            }
            _dyingViews.Clear();

            _hasValidPlayerFieldAbility = false;
            _isHoveringPlayerField = false;
            _isHoveringOpponentField = false;
            SetFieldReadyGlowActive(false);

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
                {
                    matchHUD.ShowOpponentCardReveal(ev.cardId, "คู่ต่อสู้ร่ายเวท");
                    if (vfxManager != null && (ev.target != null || !string.IsNullOrEmpty(ev.targetId)))
                    {
                        Vector3 targetPos = ResolveTargetPosition(ev.target, ev.targetId, ev.playerId);
                        Vector3 fromPos = new Vector3(4.6f, 0.75f, 2.85f);
                        Color col = StreamingCardCatalog.GetCard(ev.cardId)?.GetAccentColor() ?? new Color(0.95f, 0.48f, 0.25f, 1f);
                        vfxManager.PlayEnemySpellTargetLineVFX(fromPos, targetPos, col, 1.35f);
                    }
                }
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
