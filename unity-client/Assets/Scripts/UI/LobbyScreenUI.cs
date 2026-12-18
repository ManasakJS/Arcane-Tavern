using System;
using System.Collections.Generic;
using ArcaneTavern.Arena;
using ArcaneTavern.Audio;
using ArcaneTavern.Cards;
using ArcaneTavern.Net;
using UnityEngine;
using UnityEngine.UI;
using UnityEngine.EventSystems;

namespace ArcaneTavern.UI
{
    /// <summary>
    /// Full 3D Lobby UI over the live Temple Arena backdrop matching LobbyScreen.tsx:
    /// Home (Online PvP modal + Vs AI + Active Deck Banner), Decks (62 presets + Mana Curve + Card List + Painted Preview),
    /// Collection (977 cards with Color/Type/Rarity filters & 18-card LRU pagination), Settings (Audio/FX/Auto-Pick/3D Day-Night),
    /// and How-To-Play (Thai rules guide).
    /// </summary>
    public class LobbyScreenUI : MonoBehaviour
    {
        private static readonly string[] ColorFilterKeys =
            { "ALL", "YELLOW", "WHITE", "BLUE", "BLACK", "RED", "GREEN", "GRAY", "MULTI", "COLORLESS" };
        private static readonly string[] ColorFilterLabels =
            { "ทั้งหมด", "เหลือง", "ขาว", "ฟ้า", "ดำ", "แดง", "เขียว", "เทา", "หลายสี", "ไร้สี" };

        private static readonly string[] TypeFilterKeys = { "ALL", "CREATURE", "INSTANT", "SORCERY", "FIELD" };
        private static readonly string[] TypeFilterLabels = { "ทุกประเภท", "ครีเชอร์", "อินสแตนท์", "ซอร์เซอรี", "สนาม" };

        private static readonly string[] RarityFilterKeys = { "ALL", "COMMON", "RARE", "EPIC", "LEGENDARY" };
        private static readonly string[] RarityFilterLabels = { "ทุกระดับ", "Common", "Rare", "Epic", "Legendary" };

        private static readonly string[] ManaColorOrder = { "YELLOW", "WHITE", "BLUE", "BLACK", "RED", "GREEN", "GRAY" };
        private static readonly string[] ManaColorShort = { "Y", "W", "B", "K", "R", "G", "T" };

        private const int CollectionPageSize = 18;
        private const int CollectionCols = 6;
        private const int CollectionRows = 3;

        private const int BuilderPageSize = 12;
        private const int BuilderCols = 4;
        private const int BuilderRows = 3;

        [SerializeField] private Transform hudCanvasRoot;
        [SerializeField] private string defaultServerUrl = "ws://localhost:3001/ws";
        [SerializeField] private ArenaAudioManager audioManager;
        [SerializeField] private ArenaDayNightController dayNightController;
        [SerializeField] private LobbyCameraController lobbyCamera;

        public event Action<string, string, string> OnStartBotMatch;
        public event Action<string> OnJoinQueue;
        public event Action<string> OnCreateRoom;
        public event Action<string, string> OnJoinRoom;
        public event Action<OnlineDeckSubmissionDto, string, string> OnStartBotMatchDeck;
        public event Action<OnlineDeckSubmissionDto> OnJoinQueueDeck;
        public event Action<OnlineDeckSubmissionDto> OnCreateRoomDeck;
        public event Action<string, OnlineDeckSubmissionDto> OnJoinRoomDeck;
        public event Action OnReconnectClicked;
        public event Action<bool> OnAutoPickDefaultChanged;
        public event Action<bool> OnHighFxChanged;
        public event Action<bool> OnBotTurnTimerChanged;
        public event Action<bool> OnServerModeChanged;
        public event Action<string, OnlineDeckSubmissionDto> OnStartPveStage;
        public event Action<string> OnStartCardPractice;
        public event Action OnStartTutorial;

        private GameObject _root;
        private LobbyHudSkin _skin;
        private Font _font;

        // Catalog & selection state
        private readonly List<EngineDeckPreset> _presetDecks = new List<EngineDeckPreset>();
        private readonly List<EngineDeckPreset> _customDecks = new List<EngineDeckPreset>();
        private readonly List<EngineDeckPreset> _allDecks = new List<EngineDeckPreset>();
        private readonly List<EngineDeckPreset> _filteredDecks = new List<EngineDeckPreset>();
        private readonly List<EngineCardDefinition> _filteredCards = new List<EngineCardDefinition>();

        private const string LastDeckKey = "arcane_last_player_deck_id";
        private int _selectedPlayerDeckIndex;
        private int _aiDeckIndex = -1; // -1 = Random
        private string _aiDifficulty = "hard";
        private string _activeTab = "home";
        private string _deckGroup = "ALL"; // "ALL", "MONO", "GUILD", "CUSTOM"
        private string _selectedDeckPreviewCardId;

        private string _colColorFilter = "ALL";
        private string _colTypeFilter = "ALL";
        private string _colRarityFilter = "ALL";
        private string _colSearchText = string.Empty;
        private int _colPageIndex;
        private string _selectedColCardId;

        private bool _isConnected;
        private string _lastConnMessage = "กำลังเชื่อมต่อไปยังเซิร์ฟเวอร์...";
        private int _lastOnlineCount;
        private string _lastPvpStatus = string.Empty;
        private bool _autoPickDefault = true;
        private bool _highFx = true;
        private bool _botTurnTimerEnabled = true;

        // Header widgets
        private Text _buildVersionText;
        private Button _localeToggleBtn;
        private Text _localeToggleText;
        private Button _accountBtn;
        private Image _accountBg;
        private Text _accountBtnText;
        private readonly Dictionary<string, Button> _navButtons = new Dictionary<string, Button>(StringComparer.OrdinalIgnoreCase);
        private readonly Dictionary<string, Image> _navBgs = new Dictionary<string, Image>(StringComparer.OrdinalIgnoreCase);
        private readonly Dictionary<string, Text> _navTexts = new Dictionary<string, Text>(StringComparer.OrdinalIgnoreCase);
        private Text _headerConnText;
        private Image _headerConnBg;
        private Button _headerReconnectBtn;

        // Tab page roots
        private readonly Dictionary<string, GameObject> _pageRoots = new Dictionary<string, GameObject>(StringComparer.OrdinalIgnoreCase);

        // Home page widgets
        private Text _homeOnlineSubText;
        private Button _diffNormalBtn;
        private Image _diffNormalBg;
        private Button _diffHardBtn;
        private Image _diffHardBg;
        private Text _aiDeckLabel;
        private Button _startBotBtn;
        private Button _homePveBtn;
        private Button _homeTutorialBtn;
        private Image _activeDeckSwatchA;
        private Image _activeDeckSwatchB;
        private Text _activeDeckNameText;
        private Text _activeDeckMetaText;

        // PvP sub-modal widgets
        private GameObject _pvpModalRoot;
        private Text _pvpDeckHintText;
        private Button _pvpQueueBtn;
        private Button _pvpCreateBtn;
        private Button _pvpJoinBtn;
        private InputField _pvpRoomInput;
        private Text _pvpStatusText;

        // Decks page widgets
        private Text _decksPageTitleText;
        private Button _deckTabAllBtn;
        private Image _deckTabAllBg;
        private Button _deckTabMonoBtn;
        private Image _deckTabMonoBg;
        private Button _deckTabGuildBtn;
        private Image _deckTabGuildBg;
        private Button _deckTabCustomBtn;
        private Image _deckTabCustomBg;
        private Button _editOrCloneDeckBtn;
        private Text _editOrCloneDeckText;
        private Button _deleteCustomDeckBtn;
        private RectTransform _deckListContent;
        private readonly List<GameObject> _deckRowItems = new List<GameObject>();
        private Text _manaCurveTitleText;
        private Text _manaCurveCountText;
        private Text _manaCurvePlanText;
        private readonly RectTransform[] _manaCurveBars = new RectTransform[8];
        private readonly Image[] _manaCurveBarImgs = new Image[8];
        private readonly Text[] _manaCurveCounts = new Text[8];
        private Text _manaCurvePipsText;
        private RectTransform _deckCardsContent;
        private readonly List<GameObject> _deckCardRowItems = new List<GameObject>();
        private PaintedCardFace _deckCardPreview;

        // Builder page state & widgets
        private EngineDeckPreset _builderDraft;
        private readonly List<EngineCardDefinition> _builderFilteredCards = new List<EngineCardDefinition>();
        private string _builderColorFilter = "ALL";
        private string _builderTypeFilter = "ALL";
        private string _builderRarityFilter = "ALL";
        private string _builderSearchText = string.Empty;
        private int _builderPageIndex;
        private InputField _builderNameInput;
        private Text _builderCountText;
        private Image _builderCountBg;
        private Text _builderColorsText;
        private Text _builderValidationText;
        private Button _builderSaveBtn;
        private Button _builderCopyCodeBtn;
        private InputField _builderSearchInput;
        private Text _builderMatchCountText;
        private Text _builderPageText;
        private Button _builderPrevBtn;
        private Button _builderNextBtn;
        private readonly Dictionary<string, Image> _builderColorBtnBgs = new Dictionary<string, Image>();
        private readonly Dictionary<string, Image> _builderTypeBtnBgs = new Dictionary<string, Image>();
        private readonly Dictionary<string, Image> _builderRarityBtnBgs = new Dictionary<string, Image>();
        private readonly BuilderPickerSlotItem[] _builderSlots = new BuilderPickerSlotItem[BuilderPageSize];
        private readonly RectTransform[] _builderCurveBars = new RectTransform[8];
        private readonly Text[] _builderCurveCounts = new Text[8];
        private RectTransform _builderListContent;
        private readonly List<GameObject> _builderListRows = new List<GameObject>();

        // Deck Code sub-modal widgets
        private GameObject _deckCodeModalRoot;
        private InputField _deckCodeInput;
        private Text _deckCodeStatusText;

        private sealed class BuilderPickerSlotItem
        {
            public GameObject Root;
            public Button Btn;
            public Image BgImg;
            public Outline Rim;
            public PaintedCardFace Face;
            public Text CopyCountText;
            public Image CopyCountBg;
            public string CardId;
        }

        // Collection page widgets
        private InputField _colSearchInput;
        private Text _colCountText;
        private Text _colPageText;
        private Button _colPrevBtn;
        private Button _colNextBtn;
        private readonly Dictionary<string, Image> _colColorBtnBgs = new Dictionary<string, Image>();
        private readonly Dictionary<string, Image> _colTypeBtnBgs = new Dictionary<string, Image>();
        private readonly Dictionary<string, Image> _colRarityBtnBgs = new Dictionary<string, Image>();
        private readonly CollectionSlotItem[] _colSlots = new CollectionSlotItem[CollectionPageSize];
        private PaintedCardFace _colCardPreview;
        private Button _colPracticeBtn;
        private Image _colPracticeBg;
        private Text _colPracticeText;

        // PvE Story Campaign page widgets (Wave C)
        private int _pveChapterIdx;
        private int _pveStageIdx;
        private bool _pveShowcaseEndingPreview;
        private Text _pveProgressSummaryText;
        private RectTransform _pveChapterListContent;
        private RectTransform _pveStageListContent;
        private RectTransform _pveDialogueContent;
        private readonly List<GameObject> _pveChapterItems = new List<GameObject>();
        private readonly List<GameObject> _pveStageItems = new List<GameObject>();
        private readonly List<GameObject> _pveDialogueItems = new List<GameObject>();
        private Text _pveStageHeaderText;
        private Text _pveStageMetaText;
        private Text _pveStageObjectiveText;
        private Text _pveActiveDeckText;
        private Button _pveStartBtn;
        private Text _pveStartBtnText;
        private GameObject _pveEndingBox;
        private Text _pveEndingTitleText;
        private Text _pveEndingBodyText;
        private Button _pveEndingDawnBtn;
        private Button _pveEndingNightBtn;

        // Settings page widgets
        private Text _settingsTitleText;
        private Button _setAudioBtn;
        private Image _setAudioBg;
        private Text _setAudioText;
        private Slider _setMasterSlider;
        private Slider _setBgmSlider;
        private Slider _setSfxSlider;
        private Text _setMasterValText;
        private Text _setBgmValText;
        private Text _setSfxValText;
        private Image _setMasterMuteBg;
        private Text _setMasterMuteText;
        private Image _setBgmMuteBg;
        private Text _setBgmMuteText;
        private Image _setSfxMuteBg;
        private Text _setSfxMuteText;
        private Image _setFxHighBg;
        private Image _setFxLowBg;
        private Image _setAutoPickBg;
        private Text _setAutoPickText;
        private Image _setBotTimerBg;
        private Text _setBotTimerText;
        private Image _setLangThBg;
        private Image _setLangEnBg;
        private Image _setDayBg;
        private Image _setNightBg;
        private Text _setServerUrlText;
        private Text _setServerConnText;
        private Text _setBuildVersionText;
        private Image _setModeOnlineBg;
        private Image _setModeLocalBg;
        private Image _windowBg, _fullscreenBg;
        private Text _roomButtonLabel;
        private const string FullscreenKey = "arcane_fullscreen";
        private bool _isOnlineServerMode;

        // Wave D: Pack Shop widgets
        private Text _shopGoldText;
        private Text _shopPityText;
        private Text _shopOwnedText;
        private Text _shopStatusText;
        private readonly Dictionary<string, Text> _shopStockTexts = new Dictionary<string, Text>(StringComparer.OrdinalIgnoreCase);
        private readonly Dictionary<string, Text> _shopTitleTexts = new Dictionary<string, Text>(StringComparer.OrdinalIgnoreCase);
        private readonly Dictionary<string, Button> _shopActionButtons = new Dictionary<string, Button>(StringComparer.OrdinalIgnoreCase);
        private GameObject _packRevealModalRoot;
        private Text _packRevealTitleText;
        private Text _packRevealSummaryText;
        private RectTransform _packRevealContent;
        private readonly List<GameObject> _packRevealItems = new List<GameObject>();

        // Wave D: Auth Modal widgets
        private GameObject _authModalRoot;
        private Text _authSummaryText;
        private Text _authStatusText;
        private InputField _authNameInput;
        private InputField _authEmailInput;
        private InputField _authPasswordInput;
        private Button _authSignOutBtn;
        private Button _authSyncDecksBtn;

        private sealed class CollectionSlotItem
        {
            public GameObject Root;
            public Button Btn;
            public Image BgImg;
            public Outline Rim;
            public PaintedCardFace Face;
            public string CardId;
        }

        public void Configure(
            Transform canvasRoot,
            string wsUrl,
            ArenaAudioManager audio,
            ArenaDayNightController dayNight,
            LobbyCameraController camCtrl)
        {
            hudCanvasRoot = canvasRoot;
            if (!string.IsNullOrEmpty(wsUrl)) defaultServerUrl = wsUrl;
            audioManager = audio;
            dayNightController = dayNight;
            lobbyCamera = camCtrl;
        }

        private void Awake()
        {
            if (!Application.isEditor && PlayerPrefs.HasKey(FullscreenKey))
                SetDisplayMode(PlayerPrefs.GetInt(FullscreenKey) != 0);
            EnsureBuilt();
        }

        private void Update()
        {
#if ENABLE_INPUT_SYSTEM && UNITY_STANDALONE_WIN
            if (UnityEngine.InputSystem.Keyboard.current?.f11Key.wasPressedThisFrame == true)
                SetDisplayMode(!Screen.fullScreen);
#endif
        }

        private void SetDisplayMode(bool fullscreen)
        {
            PlayerPrefs.SetInt(FullscreenKey, fullscreen ? 1 : 0);
            PlayerPrefs.Save();
            if (!Application.isEditor)
            {
                var desktop = Screen.currentResolution;
                float scale = Mathf.Min(1f, desktop.width * .9f / 1280f, desktop.height * .85f / 720f);
                Screen.SetResolution(fullscreen ? desktop.width : Mathf.RoundToInt(1280 * scale),
                    fullscreen ? desktop.height : Mathf.RoundToInt(720 * scale),
                    fullscreen ? FullScreenMode.FullScreenWindow : FullScreenMode.Windowed);
            }
            RefreshDisplayButtons(fullscreen);
        }

        private void RefreshDisplayButtons(bool fullscreen)
        {
            Color active = new Color(.18f, .44f, .72f, .96f);
            Color idle = new Color(.13f, .16f, .24f, .94f);
            if (_windowBg) _windowBg.color = fullscreen ? idle : active;
            if (_fullscreenBg) _fullscreenBg.color = fullscreen ? active : idle;
        }

        private void OnDestroy()
        {
            ArcaneLocale.OnLocaleChanged -= HandleLocaleChanged;
            if (audioManager != null) audioManager.OnMixerChanged -= RefreshSettingsControls;
        }

        public void EnsureBuilt()
        {
            if (_root != null || hudCanvasRoot == null) return;
            BuildUI(hudCanvasRoot);
        }

        public string GetSelectedPlayerDeckId()
        {
            if (_allDecks.Count == 0) return "white_deck";
            int idx = Mathf.Clamp(_selectedPlayerDeckIndex, 0, _allDecks.Count - 1);
            return _allDecks[idx].id;
        }

        public OnlineDeckSubmissionDto GetSelectedDeckSubmission()
        {
            if (_allDecks.Count == 0)
                return new OnlineDeckSubmissionDto { deckId = "white_deck" };

            EngineDeckPreset d = _allDecks[Mathf.Clamp(_selectedPlayerDeckIndex, 0, _allDecks.Count - 1)];
            if (d.isCustom && d.cardIds != null && d.cardIds.Count > 0)
            {
                return new OnlineDeckSubmissionDto
                {
                    deckId = d.id,
                    deckName = !string.IsNullOrEmpty(d.name) ? d.name : d.nameEn,
                    cardIds = new List<string>(d.cardIds),
                    colors = d.colors != null && d.colors.Count > 0 ? new List<string>(d.colors) : new List<string> { "WHITE" }
                };
            }
            return new OnlineDeckSubmissionDto { deckId = d.id };
        }

        private void RestoreDeckSelection(string preferredId = null)
        {
            string id = preferredId ?? PlayerPrefs.GetString(LastDeckKey, "white_deck");
            int index = _allDecks.FindIndex(d => string.Equals(d.id, id, StringComparison.OrdinalIgnoreCase));
            if (index < 0) index = _allDecks.FindIndex(d => d.id == "white_deck");
            _selectedPlayerDeckIndex = Mathf.Max(0, index);
            if (_aiDeckIndex >= _presetDecks.Count) _aiDeckIndex = -1;
        }

        private void RememberSelectedDeck()
        {
            if (_allDecks.Count == 0) return;
            string id = GetSelectedPlayerDeckId();
            if (string.IsNullOrEmpty(id) || PlayerPrefs.GetString(LastDeckKey) == id) return;
            PlayerPrefs.SetString(LastDeckKey, id);
            PlayerPrefs.Save();
        }

        public void ReloadAllDecksAndRefresh(string preferSelectedDeckId = null)
        {
            _presetDecks.Clear();
            _presetDecks.AddRange(StreamingCardCatalog.GetDecks());
            _customDecks.Clear();
            _customDecks.AddRange(CustomDeckStorage.LoadAll());

            _allDecks.Clear();
            _allDecks.AddRange(_customDecks);
            _allDecks.AddRange(_presetDecks);

            RestoreDeckSelection(preferSelectedDeckId);
            if (preferSelectedDeckId != null) RememberSelectedDeck();

            if (_decksPageTitleText != null)
                _decksPageTitleText.text = $"คลังเด็ค ({_allDecks.Count} เด็ค)";
            if (_deckTabCustomBtn != null)
            {
                Text lbl = _deckTabCustomBtn.GetComponentInChildren<Text>();
                if (lbl != null) lbl.text = $"เด็คของฉัน ({_customDecks.Count})";
            }

            RefreshHomeDeckLabels();
            RefreshDecksPage();
        }

        public void Show()
        {
            EnsureBuilt();
            if (_root != null) _root.SetActive(true);
            lobbyCamera?.SetLobbyMode(true);
            if (audioManager != null && audioManager.gameObject.activeInHierarchy)
                audioManager.PlayBgm("lobby");
            RefreshHomeDeckLabels();
            RefreshSettingsControls();
        }

        public void Hide()
        {
            ClearBuilderOverlay();
            CloseExitDialog();
            if (_pvpModalRoot != null) _pvpModalRoot.SetActive(false);
            if (_deckCodeModalRoot != null) _deckCodeModalRoot.SetActive(false);
            if (_packRevealModalRoot != null) _packRevealModalRoot.SetActive(false);
            if (_authModalRoot != null) _authModalRoot.SetActive(false);
            if (_root != null) _root.SetActive(false);
        }

        public void SetActiveTab(string tab)
        {
            EnsureBuilt();
            CloseExitDialog();
            ClearBuilderOverlay();
            string normalized = NormalizeTab(tab);
            bool changed = _activeTab != normalized;
            _activeTab = normalized;

            foreach (var kv in _pageRoots)
            {
                if (kv.Value != null)
                    kv.Value.SetActive(string.Equals(kv.Key, normalized, StringComparison.OrdinalIgnoreCase));
            }

            if (changed && _pageRoots.TryGetValue(normalized, out var page) && page)
                _skin.Reveal(page);

            string highlightTab = normalized == "builder" ? "decks" : normalized;
            foreach (var kv in _navBgs)
            {
                bool active = string.Equals(kv.Key, highlightTab, StringComparison.OrdinalIgnoreCase);
                if (kv.Value != null) _skin.Select(kv.Value, active);
                if (_navTexts.TryGetValue(kv.Key, out Text txt) && txt != null)
                    txt.color = active ? new Color(.72f, 1f, 1f) : new Color(1f, .90f, .70f);
            }

            if (normalized != "home" && _pvpModalRoot != null)
                _pvpModalRoot.SetActive(false);
            if (_deckCodeModalRoot != null)
                _deckCodeModalRoot.SetActive(false);
            if (_packRevealModalRoot != null)
                _packRevealModalRoot.SetActive(false);
            if (_authModalRoot != null)
                _authModalRoot.SetActive(false);

            if (normalized == "decks")
                RefreshDecksPage();
            else if (normalized == "pve")
                RefreshPveCampaign();
            else if (normalized == "shop")
                RefreshPackShop();
            else if (normalized == "builder")
                RefreshBuilderPage();
            else if (normalized == "collection")
                RefreshCollectionGrid();
            else if (normalized == "settings")
                RefreshSettingsControls();
        }

        public void SetConnectionStatus(bool connected, string message, int onlineCount = 0)
        {
            _isConnected = connected;
            _lastConnMessage = message;
            _lastOnlineCount = Mathf.Max(0, onlineCount);
            EnsureBuilt();
            ApplyConnectionVisuals();
        }

        public void SetPvpStatus(string text)
        {
            _lastPvpStatus = text ?? string.Empty;
            EnsureBuilt();
            if (_pvpStatusText != null)
                _pvpStatusText.text = _lastPvpStatus;
        }

        private void BuildUI(Transform canvasRoot)
        {
            _font = ArenaFontProvider.GetFont();
            _presetDecks.Clear();
            _presetDecks.AddRange(StreamingCardCatalog.GetDecks());
            _customDecks.Clear();
            _customDecks.AddRange(CustomDeckStorage.LoadAll());
            _allDecks.Clear();
            _allDecks.AddRange(_customDecks);
            _allDecks.AddRange(_presetDecks);

            RestoreDeckSelection();
            _aiDeckIndex = -1;

            GameObject rootGo = new GameObject("LobbyScreenRoot");
            rootGo.transform.SetParent(canvasRoot, false);
            RectTransform rootRect = rootGo.AddComponent<RectTransform>();
            rootRect.anchorMin = Vector2.zero;
            rootRect.anchorMax = Vector2.one;
            rootRect.offsetMin = Vector2.zero;
            rootRect.offsetMax = Vector2.zero;
            _root = rootGo;

            Button[] tabOrder = BuildTopHeader(rootRect);

            // Main content region leaves right margin (164px) unobstructed for ArenaDayNightUI capsule
            GameObject contentGo = new GameObject("LobbyContentRegion");
            contentGo.transform.SetParent(rootRect, false);
            RectTransform contentRect = contentGo.AddComponent<RectTransform>();
            contentRect.anchorMin = new Vector2(.5f, 0f);
            contentRect.anchorMax = new Vector2(.5f, 1f);
            contentRect.offsetMin = new Vector2(-858f, 24f);
            contentRect.offsetMax = new Vector2(858f, -98f);

            BuildHomePage(contentRect);
            BuildPvePage(contentRect);
            BuildPackShopPage(contentRect);
            BuildDecksPage(contentRect);
            BuildDeckBuilderPage(contentRect);
            BuildCollectionPage(contentRect);
            BuildSettingsPage(contentRect);
            BuildHowToPage(contentRect);
            BuildPvpSubModal(rootRect);
            BuildDeckCodeModal(rootRect);
            BuildPackRevealModal(rootRect);
            BuildAuthModal(rootRect);
            BuildExitDialog(rootRect, contentRect);
            _skin = rootGo.AddComponent<LobbyHudSkin>();
            _skin.Install(tabOrder);

            ArcaneLocale.OnLocaleChanged -= HandleLocaleChanged;
            ArcaneLocale.OnLocaleChanged += HandleLocaleChanged;
            if (audioManager != null)
            {
                audioManager.OnMixerChanged -= RefreshSettingsControls;
                audioManager.OnMixerChanged += RefreshSettingsControls;
            }

            ApplyConnectionVisuals();
            if (_pvpStatusText != null) _pvpStatusText.text = _lastPvpStatus;
            RefreshHomeDeckLabels();
            RefreshAccountVisuals();
            ApplyLocaleTexts();
            SetDifficulty(_aiDifficulty);
            SetActiveTab(_activeTab);
        }

        private Button[] BuildTopHeader(RectTransform parent)
        {
            // Build Version Pill centered cleanly above LobbyTopHeader
            RectTransform verPill = UiFactory.CreatePill(
                parent, "LobbyBuildVersionPill",
                new Vector2(0.5f, 1f), new Vector2(0.5f, 1f),
                new Vector2(0f, -1f), new Vector2(210f, 18f),
                new Color(0.06f, 0.04f, 0.04f, 0.92f),
                new Color(0.84f, 0.68f, 0.34f, 0.60f), false);
            _buildVersionText = UiFactory.CreateText(
                verPill, "Label", _font, 10, FontStyle.Bold, TextAnchor.MiddleCenter,
                new Color(0.96f, 0.84f, 0.56f, 1f), ArcaneLocale.BuildVersionLabel,
                Vector2.zero, Vector2.one, new Vector2(6f, 0f), new Vector2(-6f, 0f));

            RectTransform header = UiFactory.CreatePanel(
                parent, "LobbyTopHeader",
                new Vector2(.5f, 1f), new Vector2(.5f, 1f), new Vector2(.5f, 1f),
                new Vector2(0f, -20f), new Vector2(1848f, 66f),
                new Color(0.05f, 0.07f, 0.12f, 0.88f),
                new Color(0.88f, 0.72f, 0.34f, 0.82f), true);

            // Brand crest button
            Button brandBtn = UiFactory.CreateButton(
                header, "BrandCrestBtn", _font, "PROJECT ARCANE TCG", 16,
                new Vector2(0f, 0.5f), new Vector2(16f, 0f), new Vector2(250f, 50f),
                new Color(0.11f, 0.09f, 0.06f, 0.92f), new Color(1f, 0.90f, 0.52f, 1f),
                new Color(0.92f, 0.74f, 0.30f, 0.85f), out _, out _);
            brandBtn.onClick.AddListener(() => { PlayClick(); SetActiveTab("home"); });

            // 7 Navigation tabs
            string[] tabKeys = { "home", "pve", "shop", "decks", "collection", "settings", "howto" };
            string[] tabLabels = { "เล่น", "เนื้อเรื่อง", "ร้านค้า", "คลังเด็ค", "คลังการ์ด", "ตั้งค่า", "วิธีเล่น" };
            var tabOrder = new Button[tabKeys.Length];
            for (int i = 0; i < tabKeys.Length; i++)
            {
                string key = tabKeys[i];
                Button tabBtn = UiFactory.CreateButton(
                    header, $"NavTab_{key}", _font, tabLabels[i], 16,
                    new Vector2(0f, 0.5f), new Vector2(280f + i * 122f, 0f), new Vector2(108f, 50f),
                    new Color(0.10f, 0.13f, 0.20f, 0.88f), new Color(0.90f, 0.93f, 0.98f, 1f),
                    new Color(0.68f, 0.56f, 0.30f, 0.65f), out Image bg, out Text lbl);
                tabBtn.onClick.AddListener(() => { PlayClick(); SetActiveTab(key); });
                tabOrder[i] = tabBtn;
                _navButtons[key] = tabBtn;
                _navBgs[key] = bg;
                _navTexts[key] = lbl;
            }

            // Locale Toggle Pill (TH / EN)
            _localeToggleBtn = UiFactory.CreateButton(
                header, "LocaleToggleBtn", _font, ArcaneLocale.IsEnglish ? "EN" : "ไทย", 12,
                new Vector2(1f, 0.5f), new Vector2(-524f, 0f), new Vector2(68f, 38f),
                new Color(0.14f, 0.18f, 0.28f, 0.94f), new Color(1f, 0.92f, 0.64f, 1f),
                new Color(0.88f, 0.72f, 0.34f, 0.72f), out _, out _localeToggleText);
            _localeToggleBtn.onClick.AddListener(() =>
            {
                PlayClick();
                ArcaneLocale.ToggleLocale();
            });

            // Account Profile / Auth Modal Pill
            _accountBtn = UiFactory.CreateButton(
                header, "AccountBtn", _font, "บัญชี: Guest", 12,
                new Vector2(1f, 0.5f), new Vector2(-356f, 0f), new Vector2(154f, 38f),
                new Color(0.11f, 0.16f, 0.24f, 0.94f), new Color(0.88f, 0.96f, 1f, 1f),
                new Color(0.45f, 0.74f, 0.96f, 0.78f), out _accountBg, out _accountBtnText);
            _accountBtn.onClick.AddListener(() => { PlayClick(); OpenAuthModal(); });

            // Connection & online count pill + Reconnect button
            RectTransform connPill = UiFactory.CreatePill(
                header, "ConnectionStatusPill",
                new Vector2(1f, 0.5f), new Vector2(1f, 0.5f),
                new Vector2(-126f, 0f), new Vector2(196f, 38f),
                new Color(0.08f, 0.11f, 0.17f, 0.92f),
                new Color(0.45f, 0.58f, 0.74f, 0.7f), false);
            _headerConnBg = connPill.GetComponent<Image>();
            _headerConnText = UiFactory.CreateText(
                connPill, "Text", _font, 12, FontStyle.Bold, TextAnchor.MiddleCenter,
                new Color(1f, 0.80f, 0.38f, 1f), "○ กำลังเชื่อมต่อ...",
                Vector2.zero, Vector2.one, new Vector2(8f, 2f), new Vector2(-8f, -2f));

            _headerConnText.resizeTextForBestFit = true;
            _headerConnText.resizeTextMinSize = 9;
            _headerConnText.resizeTextMaxSize = 12;
            _headerReconnectBtn = UiFactory.CreateButton(
                header, "ReconnectBtn", _font, "เชื่อมต่อใหม่", 12,
                new Vector2(1f, 0.5f), new Vector2(-16f, 0f), new Vector2(96f, 38f),
                new Color(0.16f, 0.24f, 0.38f, 0.95f), Color.white,
                new Color(0.45f, 0.72f, 0.96f, 0.80f), out _, out _);
            _headerReconnectBtn.onClick.AddListener(() => { PlayClick(); OnReconnectClicked?.Invoke(); });
            return tabOrder;
        }

        private void BuildHomePage(RectTransform contentRoot)
        {
            RectTransform page = CreatePageRoot(contentRoot, "home");

            // Leave the valley and the mage visible to the right of the play panel.
            RectTransform panel = UiFactory.CreatePanel(
                page, "HomeLeftPanel",
                new Vector2(0f, 1f), new Vector2(0f, 1f), new Vector2(0f, 1f),
                new Vector2(-48f, -18f), new Vector2(540f, 820f),
                new Color(0.05f, 0.07f, 0.12f, 0.84f),
                new Color(0.88f, 0.72f, 0.34f, 0.85f), true);

            UiFactory.CreateFixedText(panel, "Eyebrow", _font, 12, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(0.95f, 0.78f, 0.36f, 1f), "THE SEVEN CRESTS",
                new Vector2(0f, 1f), new Vector2(28f, -17f), new Vector2(360f, 22f));

            UiFactory.CreateFixedText(panel, "HeroTitle", _font, 30, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(1f, 0.93f, 0.72f, 1f), "PROJECT ARCANE TCG",
                new Vector2(0f, 1f), new Vector2(28f, -40f), new Vector2(398f, 42f));

            UiFactory.CreateFixedText(panel, "HeroSub", _font, 13, FontStyle.Normal, TextAnchor.MiddleLeft,
                new Color(0.76f, 0.84f, 0.94f, 0.92f),
                $"{StreamingCardCatalog.GetAllCards().Count} การ์ด • {_presetDecks.Count} เด็คพรีเซ็ต • สนามวิหาร 3 มิติ",
                new Vector2(0f, 1f), new Vector2(28f, -84f), new Vector2(397f, 24f));

            // Mode Card 1: Online PvP
            RectTransform pvpCard = UiFactory.CreatePanel(
                panel, "OnlinePvpCard",
                new Vector2(0.5f, 1f), new Vector2(0.5f, 1f), new Vector2(0.5f, 1f),
                new Vector2(0f, -124f), new Vector2(484f, 104f),
                new Color(0.09f, 0.14f, 0.24f, 0.90f),
                new Color(0.42f, 0.74f, 0.98f, 0.82f), true);

            UiFactory.CreateFixedText(pvpCard, "Title", _font, 20, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(0.86f, 0.95f, 1f, 1f), "แบทเทิลออนไลน์ (Online PvP)",
                new Vector2(0f, 1f), new Vector2(20f, -21f), new Vector2(322f, 32f));

            _homeOnlineSubText = UiFactory.CreateFixedText(pvpCard, "Sub", _font, 13, FontStyle.Normal, TextAnchor.MiddleLeft,
                new Color(0.68f, 0.85f, 0.98f, 0.95f), "จับคู่ด่วนหรือสร้างห้อง 6 หลักกับเพื่อน",
                new Vector2(0f, 0f), new Vector2(20f, 28f), new Vector2(320f, 24f));

            Button openPvpBtn = UiFactory.CreateButton(
                pvpCard, "OpenPvpModalBtn", _font, "เปิดห้อง", 14,
                new Vector2(1f, 0.5f), new Vector2(-18f, 0f), new Vector2(114f, 44f),
                new Color(0.18f, 0.48f, 0.78f, 0.96f), Color.white,
                new Color(0.55f, 0.88f, 1f, 0.85f), out _, out _);
            _roomButtonLabel = openPvpBtn.GetComponentInChildren<Text>();
            openPvpBtn.onClick.AddListener(() =>
            {
                PlayClick();
                if (!_isOnlineServerMode) OnServerModeChanged?.Invoke(true);
                else if (_isConnected) TogglePvpModal(true);
            });

            // Mode Quick Buttons Row: PvE Story Campaign + Guided Tutorial (Wave C)
            _homePveBtn = UiFactory.CreateButton(
                panel, "HomePveBtn", _font, "เนื้อเรื่อง PvE (7 บท)", 14,
                new Vector2(0f, 1f), new Vector2(28f, -240f), new Vector2(236f, 48f),
                new Color(0.22f, 0.16f, 0.08f, 0.95f), new Color(1f, 0.92f, 0.62f, 1f),
                new Color(0.92f, 0.76f, 0.34f, 0.85f), out _, out _);
            _homePveBtn.onClick.AddListener(() => { PlayClick(); SetActiveTab("pve"); });

            _homeTutorialBtn = UiFactory.CreateButton(
                panel, "HomeTutorialBtn", _font, "บทฝึกเริ่มต้น (Tutorial)", 14,
                new Vector2(1f, 1f), new Vector2(-28f, -240f), new Vector2(236f, 48f),
                new Color(0.10f, 0.20f, 0.28f, 0.95f), new Color(0.84f, 0.96f, 1f, 1f),
                new Color(0.42f, 0.82f, 0.96f, 0.82f), out _, out _);
            _homeTutorialBtn.onClick.AddListener(() => { PlayClick(); OnStartTutorial?.Invoke(); });

            // Mode Card 2: Vs AI
            RectTransform botCard = UiFactory.CreatePanel(
                panel, "VsAiCard",
                new Vector2(0.5f, 1f), new Vector2(0.5f, 1f), new Vector2(0.5f, 1f),
                new Vector2(0f, -300f), new Vector2(484f, 342f),
                new Color(0.09f, 0.10f, 0.16f, 0.90f),
                new Color(0.86f, 0.68f, 0.30f, 0.75f), true);

            UiFactory.CreateFixedText(botCard, "Title", _font, 20, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(1f, 0.90f, 0.58f, 1f), "เล่นกับบอท (Vs AI)",
                new Vector2(0f, 1f), new Vector2(20f, -15f), new Vector2(420f, 32f));

            UiFactory.CreateFixedText(botCard, "Sub", _font, 13, FontStyle.Normal, TextAnchor.MiddleLeft,
                new Color(0.78f, 0.84f, 0.92f, 0.90f), "ฝึกมือและทดสอบเด็คกับ AI บน Engine แท้",
                new Vector2(0f, 1f), new Vector2(20f, -49f), new Vector2(420f, 25f));

            UiFactory.CreateFixedText(botCard, "DiffLabel", _font, 13, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(0.90f, 0.88f, 0.82f, 1f), "ระดับ AI:",
                new Vector2(0f, 1f), new Vector2(20f, -104f), new Vector2(90f, 28f));

            _diffNormalBtn = UiFactory.CreateButton(
                botCard, "DiffNormalBtn", _font, "ปกติ (Normal)", 14,
                new Vector2(0f, 1f), new Vector2(114f, -86f), new Vector2(168f, 38f),
                new Color(0.16f, 0.19f, 0.28f, 0.96f), Color.white,
                new Color(0.45f, 0.54f, 0.68f, 0.6f), out _diffNormalBg, out _);
            _diffNormalBtn.onClick.AddListener(() => { PlayClick(); SetDifficulty("normal"); });

            _diffHardBtn = UiFactory.CreateButton(
                botCard, "DiffHardBtn", _font, "ท้าทาย (Hard)", 14,
                new Vector2(0f, 1f), new Vector2(294f, -86f), new Vector2(170f, 38f),
                new Color(0.70f, 0.24f, 0.20f, 0.96f), Color.white,
                new Color(1f, 0.62f, 0.48f, 0.8f), out _diffHardBg, out _);
            _diffHardBtn.onClick.AddListener(() => { PlayClick(); SetDifficulty("hard"); });

            UiFactory.CreateFixedText(botCard, "AiDeckTitle", _font, 13, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(0.98f, 0.78f, 0.48f, 1f), "เด็คคู่ต่อสู้ AI:",
                new Vector2(0f, 1f), new Vector2(20f, -150f), new Vector2(150f, 24f));

            RectTransform aiDeckBox = UiFactory.CreatePanel(
                botCard, "AiDeckSelector",
                new Vector2(0.5f, 1f), new Vector2(0.5f, 1f), new Vector2(0.5f, 1f),
                new Vector2(0f, -172f), new Vector2(444f, 48f),
                Color.clear,
                new Color(0.48f, 0.56f, 0.72f, 0.6f), true);

            Button prevAiBtn = UiFactory.CreateButton(
                aiDeckBox, "PrevAiBtn", _font, "<", 14,
                new Vector2(0f, 0.5f), new Vector2(6f, 0f), new Vector2(36f, 36f),
                new Color(0.16f, 0.20f, 0.30f, 0.96f), Color.white, null, out _, out _);
            prevAiBtn.onClick.AddListener(() => { PlayClick(); CycleAiDeck(-1); });

            Button nextAiBtn = UiFactory.CreateButton(
                aiDeckBox, "NextAiBtn", _font, ">", 14,
                new Vector2(1f, 0.5f), new Vector2(-6f, 0f), new Vector2(36f, 36f),
                new Color(0.16f, 0.20f, 0.30f, 0.96f), Color.white, null, out _, out _);
            nextAiBtn.onClick.AddListener(() => { PlayClick(); CycleAiDeck(1); });

            _aiDeckLabel = UiFactory.CreateText(
                aiDeckBox, "AiDeckName", _font, 14, FontStyle.Bold, TextAnchor.MiddleCenter,
                Color.white, "สุ่มเด็คทุกเกม",
                Vector2.zero, Vector2.one, new Vector2(48f, 4f), new Vector2(-48f, -4f));

            _startBotBtn = UiFactory.CreateGoldActionButton(
                botCard, "StartBotMatchBtn", _font, "เริ่มการประลอง", 20,
                new Vector2(0.5f, 0f), new Vector2(0f, 20f), new Vector2(444f, 58f),
                out _, out _);
            _startBotBtn.onClick.AddListener(() =>
            {
                PlayClick();
                OnlineDeckSubmissionDto deckSub = GetSelectedDeckSubmission();
                string aDeck = (_aiDeckIndex >= 0 && _aiDeckIndex < _presetDecks.Count) ? _presetDecks[_aiDeckIndex].id : "random";
                OnStartBotMatchDeck?.Invoke(deckSub, aDeck, _aiDifficulty);
                OnStartBotMatch?.Invoke(deckSub.deckId, aDeck, _aiDifficulty);
            });

            // Bottom Active Deck Banner
            RectTransform activeBanner = UiFactory.CreatePanel(
                panel, "ActiveDeckBanner",
                new Vector2(0.5f, 0f), new Vector2(0.5f, 0f), new Vector2(0.5f, 0f),
                new Vector2(0f, 24f), new Vector2(484f, 114f),
                new Color(0.08f, 0.10f, 0.16f, 0.94f),
                new Color(0.90f, 0.74f, 0.32f, 0.85f), true);

            RectTransform swA = UiFactory.CreatePanel(
                activeBanner, "SwatchA", new Vector2(0f, 0.5f), new Vector2(0f, 0.5f), new Vector2(0f, 0.5f),
                new Vector2(18f, 0f), new Vector2(18f, 64f), Color.white, new Color(1f, 0.88f, 0.45f, 0.9f), false);
            _activeDeckSwatchA = swA.GetComponent<Image>();

            RectTransform swB = UiFactory.CreatePanel(
                activeBanner, "SwatchB", new Vector2(0f, 0.5f), new Vector2(0f, 0.5f), new Vector2(0f, 0.5f),
                new Vector2(40f, 0f), new Vector2(12f, 64f), Color.clear, null, false);
            _activeDeckSwatchB = swB.GetComponent<Image>();

            UiFactory.CreateFixedText(activeBanner, "Caption", _font, 12, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(0.95f, 0.80f, 0.42f, 1f), "เด็คที่ใช้อยู่",
                new Vector2(0f, 1f), new Vector2(64f, -22f), new Vector2(220f, 20f));

            _activeDeckNameText = UiFactory.CreateFixedText(activeBanner, "DeckName", _font, 17, FontStyle.Bold, TextAnchor.MiddleLeft,
                Color.white, "White Deck",
                new Vector2(0f, 0.5f), new Vector2(64f, 4f), new Vector2(276f, 28f));

            _activeDeckMetaText = UiFactory.CreateFixedText(activeBanner, "DeckMeta", _font, 12, FontStyle.Normal, TextAnchor.MiddleLeft,
                new Color(0.76f, 0.84f, 0.94f, 0.92f), "",
                new Vector2(0f, 0f), new Vector2(64f, 24f), new Vector2(276f, 22f));

            Button changeDeckBtn = UiFactory.CreateButton(
                activeBanner, "ChangeDeckBtn", _font, "เปลี่ยนเด็ค", 14,
                new Vector2(1f, 0.5f), new Vector2(-16f, 0f), new Vector2(126f, 46f),
                new Color(0.18f, 0.22f, 0.34f, 0.96f), new Color(1f, 0.92f, 0.62f, 1f),
                new Color(0.88f, 0.72f, 0.34f, 0.85f), out _, out _);
            changeDeckBtn.onClick.AddListener(() => { PlayClick(); SetActiveTab("decks"); });
        }

        private GameObject _exitDialog;
        private Button _exitButton;
        private Text _exitLabel, _exitQuestion, _cancelLabel, _confirmLabel;
        private CanvasGroup _headerGroup, _contentGroup;

        private void BuildExitDialog(RectTransform root, RectTransform content)
        {
            var header = root.Find("LobbyTopHeader");
            _headerGroup = header.gameObject.AddComponent<CanvasGroup>();
            _contentGroup = content.gameObject.AddComponent<CanvasGroup>();
            var red = new Color(.46f, .12f, .16f);
            var center = new Vector2(.5f, .5f);
            _exitButton = UiFactory.CreateButton(header, "ExitGameBtn", _font, "", 15,
                new Vector2(1, .5f), new Vector2(-606, 0), new Vector2(108, 42),
                red, Color.white, null, out _, out _exitLabel);
            var shade = UiFactory.CreatePanel(root, "ExitBackdrop", Vector2.zero, Vector2.one,
                center, Vector2.zero, Vector2.zero, new Color(.01f, .02f, .06f, .78f));
            shade.GetComponent<Image>().sprite = null;
            _exitDialog = shade.gameObject;
            var card = UiFactory.CreatePanel(shade, "ExitCard", center, center, center,
                Vector2.zero, new Vector2(512, 218), new Color(.06f,.09f,.17f));
            _exitQuestion = UiFactory.CreateFixedText(card, "Question", _font, 24, FontStyle.Bold,
                TextAnchor.MiddleCenter, new Color(1f,.90f,.65f), "", center,
                new Vector2(0, 40), new Vector2(460, 58));
            var cancel = UiFactory.CreateButton(card, "CancelExit", _font, "", 18,
                center, new Vector2(-110, -44), new Vector2(198, 54),
                new Color(.1f,.29f,.39f), Color.white, null, out _, out _cancelLabel);
            var confirm = UiFactory.CreateButton(card, "ConfirmExit", _font, "", 18,
                center, new Vector2(110, -44), new Vector2(198, 54),
                red, Color.white, null, out _, out _confirmLabel);
            _exitButton.onClick.AddListener(() =>
            {
                PlayClick();
                _headerGroup.interactable = _contentGroup.interactable = false;
                _exitDialog.SetActive(true);
                cancel.Select();
            });
            cancel.onClick.AddListener(() =>
            {
                PlayClick();
                CloseExitDialog();
                _exitButton.Select();
            });
            confirm.onClick.AddListener(() =>
            {
                CloseExitDialog();
#if UNITY_EDITOR
                UnityEditor.EditorApplication.isPlaying = false;
#else
                Application.Quit();
#endif
            });
            _exitDialog.SetActive(false);
        }

        private void CloseExitDialog()
        {
            if (!_exitDialog || !_exitDialog.activeSelf) return;
            _exitDialog.SetActive(false);
            _headerGroup.interactable = _contentGroup.interactable = true;
        }

        private void BuildPvpSubModal(RectTransform root)
        {
            RectTransform scrim = UiFactory.CreatePanel(
                root, "PvpSubModalBackdrop",
                Vector2.zero, Vector2.one, new Vector2(0.5f, 0.5f),
                Vector2.zero, Vector2.zero,
                new Color(0.02f, 0.03f, 0.06f, 0.62f), null, true);
            _pvpModalRoot = scrim.gameObject;

            RectTransform modal = UiFactory.CreatePanel(
                scrim, "PvpSubModalCard",
                new Vector2(0.5f, 0.5f), new Vector2(0.5f, 0.5f), new Vector2(0.5f, 0.5f),
                new Vector2(-80f, 0f), new Vector2(580f, 410f),
                new Color(0.06f, 0.08f, 0.14f, 0.96f),
                new Color(0.45f, 0.76f, 0.98f, 0.92f), true);

            UiFactory.CreateFixedText(modal, "Title", _font, 22, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(0.88f, 0.96f, 1f, 1f), "⚔ แบทเทิลออนไลน์ (Online PvP)",
                new Vector2(0f, 1f), new Vector2(24f, -34f), new Vector2(460f, 34f));

            Button closeBtn = UiFactory.CreateButton(
                modal, "ClosePvpBtn", _font, "✕", 16,
                new Vector2(1f, 1f), new Vector2(-18f, -18f), new Vector2(36f, 36f),
                new Color(0.32f, 0.12f, 0.15f, 0.95f), Color.white,
                new Color(0.85f, 0.40f, 0.42f, 0.7f), out _, out _);
            closeBtn.onClick.AddListener(() => { PlayClick(); TogglePvpModal(false); });

            _pvpDeckHintText = UiFactory.CreateFixedText(modal, "DeckHint", _font, 13, FontStyle.Normal, TextAnchor.MiddleLeft,
                new Color(0.98f, 0.86f, 0.50f, 1f), "เด็คที่เลือก: -",
                new Vector2(0f, 1f), new Vector2(24f, -68f), new Vector2(520f, 24f));

            _pvpQueueBtn = UiFactory.CreateButton(
                modal, "QuickMatchBtn", _font, "⚡ จับคู่อัตโนมัติ (Quick Match)", 15,
                new Vector2(0.5f, 1f), new Vector2(-132f, -104f), new Vector2(252f, 52f),
                new Color(0.18f, 0.50f, 0.78f, 0.98f), Color.white,
                new Color(0.54f, 0.86f, 1f, 0.9f), out _, out _);
            _pvpQueueBtn.onClick.AddListener(() =>
            {
                PlayClick();
                OnlineDeckSubmissionDto sub = GetSelectedDeckSubmission();
                OnJoinQueueDeck?.Invoke(sub);
                OnJoinQueue?.Invoke(sub.deckId);
            });

            _pvpCreateBtn = UiFactory.CreateButton(
                modal, "CreateRoomBtn", _font, "★ สร้างห้อง 6 หลัก", 15,
                new Vector2(0.5f, 1f), new Vector2(132f, -104f), new Vector2(252f, 52f),
                new Color(0.78f, 0.56f, 0.16f, 0.98f), new Color(0.08f, 0.05f, 0.02f, 1f),
                new Color(1f, 0.88f, 0.48f, 0.92f), out _, out _);
            _pvpCreateBtn.onClick.AddListener(() =>
            {
                PlayClick();
                OnlineDeckSubmissionDto sub = GetSelectedDeckSubmission();
                OnCreateRoomDeck?.Invoke(sub);
                OnCreateRoom?.Invoke(sub.deckId);
            });

            UiFactory.CreateFixedText(modal, "JoinLbl", _font, 14, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(0.84f, 0.90f, 0.98f, 1f), "เข้าร่วมห้องด้วยรหัส 6 หลัก:",
                new Vector2(0f, 0.5f), new Vector2(24f, 18f), new Vector2(300f, 24f));

            RectTransform inputRect = UiFactory.CreatePanel(
                modal, "RoomCodeInput",
                new Vector2(0f, 0.5f), new Vector2(0f, 0.5f), new Vector2(0f, 0.5f),
                new Vector2(24f, -24f), new Vector2(340f, 44f),
                new Color(0.04f, 0.05f, 0.09f, 0.98f),
                new Color(0.56f, 0.65f, 0.80f, 0.78f), true);
            _pvpRoomInput = inputRect.gameObject.AddComponent<InputField>();
            Text inpText = UiFactory.CreateText(inputRect, "Text", _font, 18, FontStyle.Bold, TextAnchor.MiddleCenter,
                Color.white, "", Vector2.zero, Vector2.one, new Vector2(8f, 2f), new Vector2(-8f, -2f));
            Text placeholder = UiFactory.CreateText(inputRect, "Placeholder", _font, 14, FontStyle.Italic, TextAnchor.MiddleCenter,
                new Color(0.54f, 0.60f, 0.70f, 0.85f), "กรอกรหัสห้อง 6 หลัก...", Vector2.zero, Vector2.one, new Vector2(8f, 2f), new Vector2(-8f, -2f));
            _pvpRoomInput.textComponent = inpText;
            _pvpRoomInput.placeholder = placeholder;
            _pvpRoomInput.characterLimit = 6;

            _pvpJoinBtn = UiFactory.CreateButton(
                modal, "JoinRoomBtn", _font, "▶ เข้าห้อง", 15,
                new Vector2(1f, 0.5f), new Vector2(-24f, -24f), new Vector2(174f, 44f),
                new Color(0.18f, 0.58f, 0.38f, 0.98f), Color.white,
                new Color(0.45f, 0.92f, 0.65f, 0.85f), out _, out _);
            _pvpJoinBtn.onClick.AddListener(() =>
            {
                PlayClick();
                string code = _pvpRoomInput != null ? _pvpRoomInput.text.Trim().ToUpperInvariant() : string.Empty;
                OnlineDeckSubmissionDto sub = GetSelectedDeckSubmission();
                OnJoinRoomDeck?.Invoke(code, sub);
                OnJoinRoom?.Invoke(code, sub.deckId);
            });

            RectTransform statusBox = UiFactory.CreatePanel(
                modal, "PvpStatusBox",
                new Vector2(0.5f, 0f), new Vector2(0.5f, 0f), new Vector2(0.5f, 0f),
                new Vector2(0f, 22f), new Vector2(532f, 84f),
                new Color(0.04f, 0.06f, 0.10f, 0.92f),
                new Color(0.45f, 0.54f, 0.68f, 0.5f), false);
            _pvpStatusText = UiFactory.CreateText(
                statusBox, "Status", _font, 14, FontStyle.Bold, TextAnchor.MiddleCenter,
                new Color(1f, 0.88f, 0.52f, 1f), "",
                Vector2.zero, Vector2.one, new Vector2(12f, 6f), new Vector2(-12f, -6f));

            _pvpModalRoot.SetActive(false);
        }

        private void BuildDecksPage(RectTransform contentRoot)
        {
            RectTransform page = CreatePageRoot(contentRoot, "decks");

            // Left Column: Deck Tabs + Scrollable List + Mana Curve
            RectTransform leftCol = UiFactory.CreatePanel(
                page, "DecksLeftColumn",
                new Vector2(0f, 0f), new Vector2(0f, 1f), new Vector2(0f, 0.5f),
                Vector2.zero, new Vector2(552f, 0f),
                new Color(0f, 0f, 0f, 0f), null, false);

            RectTransform listPanel = UiFactory.CreatePanel(
                leftCol, "DeckSelectorPanel",
                new Vector2(0f, 1f), new Vector2(1f, 1f), new Vector2(0.5f, 1f),
                Vector2.zero, new Vector2(0f, 520f),
                new Color(0.05f, 0.07f, 0.12f, 0.88f),
                new Color(0.88f, 0.72f, 0.34f, 0.82f), true);

            _decksPageTitleText = UiFactory.CreateFixedText(listPanel, "Title", _font, 18, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(1f, 0.90f, 0.54f, 1f), $"คลังเด็ค ({_allDecks.Count} เด็ค)",
                new Vector2(0f, 1f), new Vector2(18f, -24f), new Vector2(300f, 26f));

            _deckTabAllBtn = UiFactory.CreateButton(
                listPanel, "TabAllDecks", _font, $"ทั้งหมด", 12,
                new Vector2(0f, 1f), new Vector2(18f, -46f), new Vector2(122f, 34f),
                new Color(0.84f, 0.62f, 0.18f, 0.96f), new Color(0.08f, 0.05f, 0.02f, 1f), null, out _deckTabAllBg, out _);
            _deckTabAllBtn.onClick.AddListener(() => { PlayClick(); _deckGroup = "ALL"; RefreshDecksPage(); });

            _deckTabMonoBtn = UiFactory.CreateButton(
                listPanel, "TabMonoDecks", _font, "สีเดี่ยว", 12,
                new Vector2(0f, 1f), new Vector2(148f, -46f), new Vector2(122f, 34f),
                new Color(0.11f, 0.14f, 0.22f, 0.94f), Color.white, null, out _deckTabMonoBg, out _);
            _deckTabMonoBtn.onClick.AddListener(() => { PlayClick(); _deckGroup = "MONO"; RefreshDecksPage(); });

            _deckTabGuildBtn = UiFactory.CreateButton(
                listPanel, "TabGuildDecks", _font, "กิลด์สองสี", 12,
                new Vector2(0f, 1f), new Vector2(278f, -46f), new Vector2(122f, 34f),
                new Color(0.11f, 0.14f, 0.22f, 0.94f), Color.white, null, out _deckTabGuildBg, out _);
            _deckTabGuildBtn.onClick.AddListener(() => { PlayClick(); _deckGroup = "GUILD"; RefreshDecksPage(); });

            _deckTabCustomBtn = UiFactory.CreateButton(
                listPanel, "TabCustomDecks", _font, $"เด็คของฉัน ({_customDecks.Count})", 12,
                new Vector2(0f, 1f), new Vector2(408f, -46f), new Vector2(126f, 34f),
                new Color(0.11f, 0.14f, 0.22f, 0.94f), Color.white, null, out _deckTabCustomBg, out _);
            _deckTabCustomBtn.onClick.AddListener(() => { PlayClick(); _deckGroup = "CUSTOM"; RefreshDecksPage(); });

            _deckListContent = CreateScrollableContent(
                listPanel, "DeckListScroll",
                new Vector2(0.03f, 0.03f), new Vector2(0.97f, 0.81f));

            // Mana Curve Panel
            RectTransform curvePanel = UiFactory.CreatePanel(
                leftCol, "ManaCurvePanel",
                new Vector2(0f, 0f), new Vector2(1f, 0f), new Vector2(0.5f, 0f),
                Vector2.zero, new Vector2(0f, 404f),
                new Color(0.05f, 0.07f, 0.12f, 0.88f),
                new Color(0.88f, 0.72f, 0.34f, 0.82f), true);

            _manaCurveTitleText = UiFactory.CreateFixedText(curvePanel, "CurveTitle", _font, 16, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(1f, 0.90f, 0.54f, 1f), "กราฟค่าร่าย",
                new Vector2(0f, 1f), new Vector2(18f, -24f), new Vector2(420f, 24f));

            _manaCurveCountText = UiFactory.CreateFixedText(curvePanel, "CurveCount", _font, 13, FontStyle.Bold, TextAnchor.MiddleRight,
                new Color(0.76f, 0.88f, 0.98f, 1f), "40 ใบ",
                new Vector2(1f, 1f), new Vector2(-18f, -24f), new Vector2(84f, 24f));

            _manaCurvePlanText = UiFactory.CreateText(curvePanel, "ComboPlan", _font, 12, FontStyle.Normal, TextAnchor.UpperLeft,
                new Color(0.82f, 0.87f, 0.94f, 0.94f), "",
                new Vector2(0f, 1f), new Vector2(1f, 1f), new Vector2(18f, -94f), new Vector2(-18f, -44f));
            _manaCurvePlanText.horizontalOverflow = HorizontalWrapMode.Wrap;

            // 8 Mana Curve Bars (0..7+)
            float barAreaLeft = 22f;
            float barAreaWidth = 508f;
            float colW = barAreaWidth / 8f;
            for (int i = 0; i < 8; i++)
            {
                float cx = barAreaLeft + i * colW + colW * 0.5f;

                _manaCurveCounts[i] = UiFactory.CreateFixedText(
                    curvePanel, $"BarCount_{i}", _font, 12, FontStyle.Bold, TextAnchor.MiddleCenter,
                    new Color(0.62f, 0.88f, 1f, 1f), "0",
                    new Vector2(0f, 0f), new Vector2(cx - 18f, 224f), new Vector2(36f, 20f));

                RectTransform track = UiFactory.CreatePanel(
                    curvePanel, $"BarTrack_{i}",
                    new Vector2(0f, 0f), new Vector2(0f, 0f), new Vector2(0.5f, 0f),
                    new Vector2(cx, 74f), new Vector2(colW - 14f, 144f),
                    new Color(0.03f, 0.04f, 0.08f, 0.82f),
                    new Color(0.32f, 0.42f, 0.58f, 0.4f), false);

                RectTransform fill = UiFactory.CreatePanel(
                    track, "Fill",
                    new Vector2(0.12f, 0f), new Vector2(0.88f, 0f), new Vector2(0.5f, 0f),
                    Vector2.zero, new Vector2(0f, 10f),
                    new Color(0.24f, 0.68f, 0.96f, 0.95f), null, false);
                _manaCurveBars[i] = fill;
                _manaCurveBarImgs[i] = fill.GetComponent<Image>();

                UiFactory.CreateFixedText(
                    curvePanel, $"BarLabel_{i}", _font, 13, FontStyle.Bold, TextAnchor.MiddleCenter,
                    new Color(0.95f, 0.80f, 0.42f, 1f), i == 7 ? "7+" : i.ToString(),
                    new Vector2(0f, 0f), new Vector2(cx - 18f, 48f), new Vector2(36f, 22f));
            }

            _manaCurvePipsText = UiFactory.CreateFixedText(
                curvePanel, "ColorPipsSummary", _font, 12, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(0.84f, 0.90f, 0.96f, 0.95f), "มานาที่ใช้: -",
                new Vector2(0f, 0f), new Vector2(18f, 16f), new Vector2(516f, 24f));

            // Center Column: Clickable Card List in Deck
            RectTransform midCol = UiFactory.CreatePanel(
                page, "DecksCenterColumn",
                new Vector2(0f, 0f), new Vector2(0f, 1f), new Vector2(0f, 0.5f),
                new Vector2(572f, 0f), new Vector2(560f, 0f),
                new Color(0.05f, 0.07f, 0.12f, 0.88f),
                new Color(0.88f, 0.72f, 0.34f, 0.82f), true);

            UiFactory.CreateFixedText(midCol, "Title", _font, 18, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(1f, 0.90f, 0.54f, 1f), "การ์ดในเด็ค",
                new Vector2(0f, 1f), new Vector2(18f, -24f), new Vector2(260f, 26f));
            UiFactory.CreateFixedText(midCol, "Hint", _font, 12, FontStyle.Normal, TextAnchor.MiddleRight,
                new Color(0.75f, 0.82f, 0.92f, 0.85f), "คลิกเพื่อดูรายละเอียดการ์ด",
                new Vector2(1f, 1f), new Vector2(-18f, -24f), new Vector2(220f, 24f));

            _deckCardsContent = CreateScrollableContent(
                midCol, "DeckCardsScroll",
                new Vector2(0.03f, 0.02f), new Vector2(0.97f, 0.93f));

            // Right Column: Large Painted-Frame Card Preview + Select Button
            RectTransform rightCol = UiFactory.CreatePanel(
                page, "DecksRightColumn",
                new Vector2(0f, 0f), new Vector2(1f, 1f), new Vector2(0f, 0.5f),
                Vector2.zero, Vector2.zero,
                new Color(0.05f, 0.07f, 0.12f, 0.88f),
                new Color(0.88f, 0.72f, 0.34f, 0.82f), true);
            rightCol.offsetMin = new Vector2(1152f, 0f);
            rightCol.offsetMax = Vector2.zero;

            _deckCardPreview = BuildCardPreviewWidget(rightCol, "DeckCardPreview", new Vector2(0f, 84f), new Vector2(416f, 610f));

            Button newCustomBtn = UiFactory.CreateButton(
                rightCol, "NewCustomDeckBtn", _font, "+ สร้างเด็คใหม่", 13,
                new Vector2(0.5f, 0f), new Vector2(-104f, 138f), new Vector2(196f, 40f),
                new Color(0.14f, 0.42f, 0.28f, 0.96f), Color.white, new Color(0.45f, 0.90f, 0.62f, 0.85f), out _, out _);
            newCustomBtn.onClick.AddListener(() =>
            {
                PlayClick();
                StartNewBuilderDraft(null);
                SetActiveTab("builder");
            });

            _editOrCloneDeckBtn = UiFactory.CreateButton(
                rightCol, "EditOrCloneDeckBtn", _font, "คัดลอกไปแก้ไข", 13,
                new Vector2(0.5f, 0f), new Vector2(104f, 138f), new Vector2(196f, 40f),
                new Color(0.18f, 0.34f, 0.56f, 0.96f), Color.white, new Color(0.52f, 0.80f, 1f, 0.85f), out _, out _editOrCloneDeckText);
            _editOrCloneDeckBtn.onClick.AddListener(() =>
            {
                PlayClick();
                if (_allDecks.Count == 0) return;
                EngineDeckPreset cur = _allDecks[Mathf.Clamp(_selectedPlayerDeckIndex, 0, _allDecks.Count - 1)];
                StartNewBuilderDraft(cur);
                SetActiveTab("builder");
            });

            Button deckCodeBtn = UiFactory.CreateButton(
                rightCol, "DeckCodeModalBtn", _font, "นำเข้า / แชร์โค้ด", 13,
                new Vector2(0.5f, 0f), new Vector2(-104f, 90f), new Vector2(196f, 40f),
                new Color(0.24f, 0.20f, 0.38f, 0.96f), new Color(0.94f, 0.88f, 1f, 1f), new Color(0.72f, 0.56f, 0.96f, 0.85f), out _, out _);
            deckCodeBtn.onClick.AddListener(() => { PlayClick(); OpenDeckCodeModal(); });

            _deleteCustomDeckBtn = UiFactory.CreateButton(
                rightCol, "DeleteCustomDeckBtn", _font, "ลบเด็คนี้", 13,
                new Vector2(0.5f, 0f), new Vector2(104f, 90f), new Vector2(196f, 40f),
                new Color(0.42f, 0.13f, 0.15f, 0.96f), Color.white, new Color(0.94f, 0.44f, 0.42f, 0.8f), out _, out _);
            _deleteCustomDeckBtn.onClick.AddListener(() =>
            {
                PlayClick();
                DeleteSelectedCustomDeck();
            });

            Button useDeckBtn = UiFactory.CreateGoldActionButton(
                rightCol, "UseDeckNowBtn", _font, "⚔ ใช้เด็คนี้ลงสนาม ▶", 18,
                new Vector2(0.5f, 0f), new Vector2(0f, 22f), new Vector2(404f, 52f),
                out _, out _);
            useDeckBtn.onClick.AddListener(() => { PlayClick(); SetActiveTab("home"); });
        }

        private void BuildCollectionPage(RectTransform contentRoot)
        {
            RectTransform page = CreatePageRoot(contentRoot, "collection");

            // Left Grid Panel
            RectTransform leftPanel = UiFactory.CreatePanel(
                page, "CollectionMainPanel",
                new Vector2(0f, 0f), new Vector2(0f, 1f), new Vector2(0f, 0.5f),
                Vector2.zero, new Vector2(1190f, 0f),
                new Color(0.05f, 0.07f, 0.12f, 0.88f),
                new Color(0.88f, 0.72f, 0.34f, 0.82f), true);

            // Top Filter Area
            UiFactory.CreateFixedText(leftPanel, "Title", _font, 19, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(1f, 0.90f, 0.54f, 1f), "คลังการ์ดทั้งหมด",
                new Vector2(0f, 1f), new Vector2(18f, -24f), new Vector2(220f, 28f));

            RectTransform searchRect = UiFactory.CreatePanel(
                leftPanel, "SearchInput",
                new Vector2(0f, 1f), new Vector2(0f, 1f), new Vector2(0f, 1f),
                new Vector2(228f, -10f), new Vector2(360f, 34f),
                new Color(0.04f, 0.05f, 0.09f, 0.95f),
                new Color(0.45f, 0.55f, 0.72f, 0.7f), true);
            _colSearchInput = searchRect.gameObject.AddComponent<InputField>();
            Text searchTxt = UiFactory.CreateText(searchRect, "Text", _font, 13, FontStyle.Normal, TextAnchor.MiddleLeft,
                Color.white, "", Vector2.zero, Vector2.one, new Vector2(10f, 2f), new Vector2(-10f, -2f));
            Text searchPh = UiFactory.CreateText(searchRect, "Placeholder", _font, 12, FontStyle.Italic, TextAnchor.MiddleLeft,
                new Color(0.55f, 0.60f, 0.70f, 0.85f), "ค้นหาชื่อการ์ดหรือความสามารถ...", Vector2.zero, Vector2.one, new Vector2(10f, 2f), new Vector2(-10f, -2f));
            _colSearchInput.textComponent = searchTxt;
            _colSearchInput.placeholder = searchPh;
            _colSearchInput.onValueChanged.AddListener(val =>
            {
                _colSearchText = val ?? string.Empty;
                _colPageIndex = 0;
                RefreshCollectionGrid();
            });

            Button clearSearchBtn = UiFactory.CreateButton(
                leftPanel, "ClearSearchBtn", _font, "ล้างตัวกรอง", 12,
                new Vector2(0f, 1f), new Vector2(598f, -10f), new Vector2(104f, 34f),
                new Color(0.18f, 0.22f, 0.30f, 0.95f), Color.white, null, out _, out _);
            clearSearchBtn.onClick.AddListener(() =>
            {
                PlayClick();
                _colColorFilter = "ALL";
                _colTypeFilter = "ALL";
                _colRarityFilter = "ALL";
                _colSearchText = string.Empty;
                _colPageIndex = 0;
                if (_colSearchInput != null) _colSearchInput.text = string.Empty;
                RefreshCollectionGrid();
            });

            _colCountText = UiFactory.CreateFixedText(leftPanel, "MatchCount", _font, 13, FontStyle.Bold, TextAnchor.MiddleRight,
                new Color(0.76f, 0.88f, 0.98f, 1f), "พบ 0 ใบ",
                new Vector2(1f, 1f), new Vector2(-18f, -24f), new Vector2(240f, 24f));

            // Row 2: Color Filter Buttons (10 buttons)
            for (int i = 0; i < ColorFilterKeys.Length; i++)
            {
                string key = ColorFilterKeys[i];
                Button btn = UiFactory.CreateButton(
                    leftPanel, $"FilterColor_{key}", _font, ColorFilterLabels[i], 12,
                    new Vector2(0f, 1f), new Vector2(18f + i * 115f, -54f), new Vector2(109f, 30f),
                    new Color(0.11f, 0.14f, 0.21f, 0.95f), Color.white,
                    new Color(0.45f, 0.55f, 0.72f, 0.6f), out Image bg, out _);
                btn.onClick.AddListener(() => { PlayClick(); _colColorFilter = key; _colPageIndex = 0; RefreshCollectionGrid(); });
                _colColorBtnBgs[key] = bg;
            }

            // Row 3: Type (5) + Rarity (5) Filter Buttons
            for (int i = 0; i < TypeFilterKeys.Length; i++)
            {
                string key = TypeFilterKeys[i];
                Button btn = UiFactory.CreateButton(
                    leftPanel, $"FilterType_{key}", _font, TypeFilterLabels[i], 12,
                    new Vector2(0f, 1f), new Vector2(18f + i * 110f, -92f), new Vector2(104f, 28f),
                    new Color(0.11f, 0.14f, 0.21f, 0.95f), Color.white,
                    new Color(0.45f, 0.55f, 0.72f, 0.6f), out Image bg, out _);
                btn.onClick.AddListener(() => { PlayClick(); _colTypeFilter = key; _colPageIndex = 0; RefreshCollectionGrid(); });
                _colTypeBtnBgs[key] = bg;
            }

            for (int i = 0; i < RarityFilterKeys.Length; i++)
            {
                string key = RarityFilterKeys[i];
                Button btn = UiFactory.CreateButton(
                    leftPanel, $"FilterRarity_{key}", _font, RarityFilterLabels[i], 12,
                    new Vector2(0f, 1f), new Vector2(602f + i * 114f, -92f), new Vector2(108f, 28f),
                    new Color(0.11f, 0.14f, 0.21f, 0.95f), Color.white,
                    new Color(0.65f, 0.55f, 0.35f, 0.6f), out Image bg, out _);
                btn.onClick.AddListener(() => { PlayClick(); _colRarityFilter = key; _colPageIndex = 0; RefreshCollectionGrid(); });
                _colRarityBtnBgs[key] = bg;
            }

            // 18-Card Paginated Grid (6 cols x 3 rows)
            float gridStartX = 20f;
            float gridStartY = -134f;
            float cellW = 182f;
            float cellH = 228f;
            float gapX = 11f;
            float gapY = 12f;

            for (int i = 0; i < CollectionPageSize; i++)
            {
                int row = i / CollectionCols;
                int col = i % CollectionCols;
                Vector2 pos = new Vector2(gridStartX + col * (cellW + gapX), gridStartY - row * (cellH + gapY));
                _colSlots[i] = CreateCollectionSlot(leftPanel, i, pos, new Vector2(cellW, cellH));
            }

            // Pagination Footer
            _colPrevBtn = UiFactory.CreateButton(
                leftPanel, "PrevPageBtn", _font, "◀ ก่อนหน้า", 14,
                new Vector2(0.5f, 0f), new Vector2(-150f, 16f), new Vector2(140f, 38f),
                new Color(0.16f, 0.20f, 0.30f, 0.96f), Color.white,
                new Color(0.75f, 0.62f, 0.34f, 0.75f), out _, out _);
            _colPrevBtn.onClick.AddListener(() =>
            {
                PlayClick();
                if (_colPageIndex > 0) { _colPageIndex--; RefreshCollectionGrid(); }
            });

            _colPageText = UiFactory.CreateFixedText(
                leftPanel, "PageLabel", _font, 15, FontStyle.Bold, TextAnchor.MiddleCenter,
                new Color(1f, 0.90f, 0.54f, 1f), "หน้า 1 / 1",
                new Vector2(0.5f, 0f), new Vector2(0f, 35f), new Vector2(160f, 32f));

            _colNextBtn = UiFactory.CreateButton(
                leftPanel, "NextPageBtn", _font, "ถัดไป ▶", 14,
                new Vector2(0.5f, 0f), new Vector2(150f, 16f), new Vector2(140f, 38f),
                new Color(0.16f, 0.20f, 0.30f, 0.96f), Color.white,
                new Color(0.75f, 0.62f, 0.34f, 0.75f), out _, out _);
            _colNextBtn.onClick.AddListener(() =>
            {
                PlayClick();
                int totalPages = Mathf.Max(1, Mathf.CeilToInt(_filteredCards.Count / (float)CollectionPageSize));
                if (_colPageIndex < totalPages - 1) { _colPageIndex++; RefreshCollectionGrid(); }
            });

            // Right Detail Card Preview Panel
            RectTransform rightPanel = UiFactory.CreatePanel(
                page, "CollectionPreviewPanel",
                new Vector2(0f, 0f), new Vector2(1f, 1f), new Vector2(0f, 0.5f),
                Vector2.zero, Vector2.zero,
                new Color(0.05f, 0.07f, 0.12f, 0.88f),
                new Color(0.88f, 0.72f, 0.34f, 0.82f), true);
            rightPanel.offsetMin = new Vector2(1210f, 0f);
            rightPanel.offsetMax = Vector2.zero;

            UiFactory.CreateFixedText(rightPanel, "Title", _font, 17, FontStyle.Bold, TextAnchor.MiddleCenter,
                new Color(1f, 0.90f, 0.54f, 1f), "รายละเอียดการ์ด",
                new Vector2(0.5f, 1f), new Vector2(0f, -28f), new Vector2(360f, 28f));

            _colCardPreview = BuildCardPreviewWidget(rightPanel, "CollectionCardPreview", new Vector2(0f, 20f), new Vector2(424f, 626f));

            _colPracticeBtn = UiFactory.CreateButton(
                rightPanel, "PracticeCardBtn", _font, "⚔ ทดลองเล่นการ์ดนี้ (Practice)", 15,
                new Vector2(0.5f, 0f), new Vector2(0f, 22f), new Vector2(360f, 46f),
                new Color(0.16f, 0.36f, 0.56f, 0.96f), new Color(1f, 0.95f, 0.82f, 1f),
                new Color(0.48f, 0.82f, 0.98f, 0.88f), out _colPracticeBg, out _colPracticeText);
            _colPracticeBtn.onClick.AddListener(() =>
            {
                if (string.IsNullOrEmpty(_selectedColCardId)) return;
                PlayClick();
                OnStartCardPractice?.Invoke(_selectedColCardId);
            });
        }

        private void BuildSettingsPage(RectTransform contentRoot)
        {
            RectTransform page = CreatePageRoot(contentRoot, "settings");

            RectTransform wrap = UiFactory.CreatePanel(
                page, "SettingsPanelWrap",
                new Vector2(0f, 0.5f), new Vector2(0f, 0.5f), new Vector2(0f, 0.5f),
                Vector2.zero, new Vector2(1140f, 620f),
                new Color(0.05f, 0.07f, 0.12f, 0.88f),
                new Color(0.88f, 0.72f, 0.34f, 0.82f), true);

            _settingsTitleText = UiFactory.CreateFixedText(wrap, "Title", _font, 24, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(1f, 0.90f, 0.54f, 1f), ArcaneLocale.T("ตั้งค่าระบบและสนาม 3 มิติ", "Settings & 3D Temple Audio"),
                new Vector2(0f, 1f), new Vector2(30f, -34f), new Vector2(640f, 34f));

            // Left Card: 3-Channel Audio Mixer, FX & 3D Day/Night
            RectTransform leftCard = UiFactory.CreatePanel(
                wrap, "AudioVisualSettingsCard",
                new Vector2(0f, 0.5f), new Vector2(0f, 0.5f), new Vector2(0f, 0.5f),
                new Vector2(28f, -22f), new Vector2(530f, 496f),
                new Color(0.08f, 0.10f, 0.16f, 0.92f),
                new Color(0.55f, 0.65f, 0.82f, 0.55f), true);

            UiFactory.CreateFixedText(leftCard, "Header", _font, 17, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(0.88f, 0.94f, 1f, 1f), "✦ มิกเซอร์เสียง 3 ช่อง (Audio Mixer)",
                new Vector2(0f, 1f), new Vector2(20f, -26f), new Vector2(460f, 26f));

            _setAudioBtn = UiFactory.CreateButton(
                leftCard, "AudioToggleBtn", _font, "เปิดเสียงอยู่", 12,
                new Vector2(1f, 1f), new Vector2(-20f, -12f), new Vector2(150f, 30f),
                new Color(0.16f, 0.48f, 0.34f, 0.96f), Color.white,
                new Color(0.45f, 0.92f, 0.65f, 0.8f), out _setAudioBg, out _setAudioText);
            _setAudioBtn.onClick.AddListener(() =>
            {
                audioManager?.ToggleMute();
                PlayClick();
                RefreshSettingsControls();
            });

            BuildSettingsMixerSlider(leftCard, "Master", -58f, out _setMasterSlider, out _setMasterValText, out _setMasterMuteBg, out _setMasterMuteText,
                v => audioManager?.SetMasterVolume(v),
                () => { if (audioManager != null) audioManager.SetMasterMuted(!audioManager.IsMuted); RefreshSettingsControls(); });
            BuildSettingsMixerSlider(leftCard, "BGM", -110f, out _setBgmSlider, out _setBgmValText, out _setBgmMuteBg, out _setBgmMuteText,
                v => audioManager?.SetBgmVolume(v),
                () => { if (audioManager != null) audioManager.SetBgmMuted(!audioManager.IsBgmMuted); RefreshSettingsControls(); });
            BuildSettingsMixerSlider(leftCard, "SFX", -162f, out _setSfxSlider, out _setSfxValText, out _setSfxMuteBg, out _setSfxMuteText,
                v => audioManager?.SetSfxVolume(v),
                () => { if (audioManager != null) audioManager.SetSfxMuted(!audioManager.IsSfxMuted); RefreshSettingsControls(); });

            UiFactory.CreateFixedText(leftCard, "FxLbl", _font, 14, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(0.86f, 0.90f, 0.96f, 1f), "คุณภาพเอฟเฟกต์ภาพ (FX):",
                new Vector2(0f, 1f), new Vector2(20f, -238f), new Vector2(250f, 24f));

            Button fxHighBtn = UiFactory.CreateButton(
                leftCard, "FxHighBtn", _font, "สูง (High)", 13,
                new Vector2(1f, 1f), new Vector2(-116f, -220f), new Vector2(88f, 36f),
                new Color(0.18f, 0.44f, 0.72f, 0.96f), Color.white, null, out _setFxHighBg, out _);
            fxHighBtn.onClick.AddListener(() => { PlayClick(); SetHighFx(true); });

            Button fxLowBtn = UiFactory.CreateButton(
                leftCard, "FxLowBtn", _font, "เบา (Low)", 13,
                new Vector2(1f, 1f), new Vector2(-20f, -220f), new Vector2(88f, 36f),
                new Color(0.14f, 0.16f, 0.24f, 0.96f), Color.white, null, out _setFxLowBg, out _);
            fxLowBtn.onClick.AddListener(() => { PlayClick(); SetHighFx(false); });

            UiFactory.CreateFixedText(leftCard, "DayNightLbl", _font, 14, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(1f, 0.88f, 0.52f, 1f), "พรีวิวเวลาในวิหาร 3 มิติ (Day / Night):",
                new Vector2(0f, 1f), new Vector2(20f, -296f), new Vector2(460f, 24f));

            Button previewDayBtn = UiFactory.CreateButton(
                leftCard, "PreviewDayBtn", _font, "☀ กลางวัน (Sunlit)", 14,
                new Vector2(0f, 1f), new Vector2(20f, -326f), new Vector2(236f, 44f),
                new Color(0.84f, 0.62f, 0.18f, 0.96f), Color.white,
                new Color(1f, 0.90f, 0.52f, 0.85f), out _setDayBg, out _);
            previewDayBtn.onClick.AddListener(() =>
            {
                PlayClick();
                dayNightController?.SetNightMode(false);
                RefreshSettingsControls();
            });

            Button previewNightBtn = UiFactory.CreateButton(
                leftCard, "PreviewNightBtn", _font, "☽ กลางคืน (Moonlit)", 14,
                new Vector2(1f, 1f), new Vector2(-20f, -326f), new Vector2(236f, 44f),
                new Color(0.14f, 0.20f, 0.36f, 0.96f), Color.white,
                new Color(0.55f, 0.78f, 1f, 0.85f), out _setNightBg, out _);
            previewNightBtn.onClick.AddListener(() =>
            {
                PlayClick();
                dayNightController?.SetNightMode(true);
                RefreshSettingsControls();
            });

            UiFactory.CreateText(leftCard, "DayNightTip", _font, 12, FontStyle.Normal, TextAnchor.UpperLeft,
                new Color(0.74f, 0.82f, 0.92f, 0.88f),
                "สลับบรรยากาศแสงอาทิตย์และแสงจันทร์เหนือคลองน้ำในหน้า Lobby ได้ทันที (เมื่อเข้าสู่แมตช์ เวลาจะซิงค์ตาม Server)",
                new Vector2(0f, 0f), new Vector2(1f, 0f), new Vector2(20f, 20f), new Vector2(-20f, 76f));

            // Right Card: Gameplay, Locale, Server & Version
            RectTransform rightCard = UiFactory.CreatePanel(
                wrap, "GameplaySettingsCard",
                new Vector2(1f, 0.5f), new Vector2(1f, 0.5f), new Vector2(1f, 0.5f),
                new Vector2(-28f, -22f), new Vector2(530f, 496f),
                new Color(0.08f, 0.10f, 0.16f, 0.92f),
                new Color(0.55f, 0.65f, 0.82f, 0.55f), true);

            UiFactory.CreateFixedText(rightCard, "Header", _font, 17, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(0.88f, 0.94f, 1f, 1f), "✦ กติกา ภาษา และเซิร์ฟเวอร์",
                new Vector2(0f, 1f), new Vector2(20f, -26f), new Vector2(460f, 26f));

            UiFactory.CreateFixedText(rightCard, "AutoPickLbl", _font, 13, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(0.86f, 0.90f, 0.96f, 1f), "เลือกมานาสีหลักอัตโนมัติ (Auto-Pick):",
                new Vector2(0f, 1f), new Vector2(20f, -78f), new Vector2(300f, 24f));

            Button autoPickBtn = UiFactory.CreateButton(
                rightCard, "AutoPickDefaultBtn", _font, "☑ เปิด (ON)", 13,
                new Vector2(1f, 1f), new Vector2(-20f, -60f), new Vector2(170f, 36f),
                new Color(0.14f, 0.42f, 0.30f, 0.96f), Color.white,
                new Color(0.45f, 0.92f, 0.65f, 0.8f), out _setAutoPickBg, out _setAutoPickText);
            autoPickBtn.onClick.AddListener(() =>
            {
                PlayClick();
                _autoPickDefault = !_autoPickDefault;
                OnAutoPickDefaultChanged?.Invoke(_autoPickDefault);
                RefreshSettingsControls();
            });

            UiFactory.CreateFixedText(rightCard, "BotTimerLbl", _font, 13, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(0.86f, 0.90f, 0.96f, 1f), "จับเวลาเทิร์นโหมด Vs AI (Bot Timer):",
                new Vector2(0f, 1f), new Vector2(20f, -134f), new Vector2(300f, 24f));

            Button botTimerBtn = UiFactory.CreateButton(
                rightCard, "BotTurnTimerBtn", _font, "☑ จับเวลา (ON)", 13,
                new Vector2(1f, 1f), new Vector2(-20f, -116f), new Vector2(170f, 36f),
                new Color(0.14f, 0.42f, 0.30f, 0.96f), Color.white,
                new Color(0.45f, 0.92f, 0.65f, 0.8f), out _setBotTimerBg, out _setBotTimerText);
            botTimerBtn.onClick.AddListener(() =>
            {
                PlayClick();
                _botTurnTimerEnabled = !_botTurnTimerEnabled;
                OnBotTurnTimerChanged?.Invoke(_botTurnTimerEnabled);
                RefreshSettingsControls();
            });

            UiFactory.CreateFixedText(rightCard, "LangLbl", _font, 13, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(0.86f, 0.90f, 0.96f, 1f), "ภาษาที่แสดง (UI / Cards):",
                new Vector2(0f, 1f), new Vector2(20f, -196f), new Vector2(250f, 24f));

            Button langThBtn = UiFactory.CreateButton(
                rightCard, "LangThBtn", _font, "ไทย (TH)", 13,
                new Vector2(1f, 1f), new Vector2(-124f, -178f), new Vector2(96f, 36f),
                new Color(0.84f, 0.62f, 0.18f, 0.96f), Color.white, null, out _setLangThBg, out _);
            langThBtn.onClick.AddListener(() => { PlayClick(); ArcaneLocale.SetLocale("th"); });

            Button langEnBtn = UiFactory.CreateButton(
                rightCard, "LangEnBtn", _font, "English (EN)", 13,
                new Vector2(1f, 1f), new Vector2(-20f, -178f), new Vector2(96f, 36f),
                new Color(0.14f, 0.17f, 0.26f, 0.96f), Color.white, null, out _setLangEnBg, out _);
            langEnBtn.onClick.AddListener(() => { PlayClick(); ArcaneLocale.SetLocale("en"); });

            UiFactory.CreateFixedText(rightCard, "ServerTitle", _font, 13, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(1f, 0.88f, 0.52f, 1f), "โหมดการเล่น",
                new Vector2(0f, 1f), new Vector2(20f, -242f), new Vector2(246f, 24f));

            Button modeOnlineBtn = UiFactory.CreateButton(
                rightCard, "ServerModeOnlineBtn", _font, "ออนไลน์", 13,
                new Vector2(1f, 1f), new Vector2(-148f, -226f), new Vector2(122f, 32f),
                new Color(0.14f, 0.44f, 0.30f, 0.96f), Color.white, null, out _setModeOnlineBg, out _);
            modeOnlineBtn.onClick.AddListener(() => { PlayClick(); OnServerModeChanged?.Invoke(true); });

            Button modeLocalBtn = UiFactory.CreateButton(
                rightCard, "ServerModeLocalBtn", _font, "ออฟไลน์", 13,
                new Vector2(1f, 1f), new Vector2(-20f, -226f), new Vector2(122f, 32f),
                new Color(0.14f, 0.17f, 0.26f, 0.96f), Color.white, null, out _setModeLocalBg, out _);
            modeLocalBtn.onClick.AddListener(() => { PlayClick(); OnServerModeChanged?.Invoke(false); });

            _setServerUrlText = UiFactory.CreateFixedText(rightCard, "ServerUrl", _font, 12, FontStyle.Normal, TextAnchor.MiddleLeft,
                new Color(0.72f, 0.86f, 0.98f, 1f), $"Endpoint: {defaultServerUrl}",
                new Vector2(0f, 1f), new Vector2(20f, -274f), new Vector2(490f, 22f));

            _setServerConnText = UiFactory.CreateFixedText(rightCard, "ServerState", _font, 13, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(1f, 0.82f, 0.36f, 1f), "สถานะ: กำลังเชื่อมต่อ...",
                new Vector2(0f, 1f), new Vector2(20f, -304f), new Vector2(490f, 24f));

            _setBuildVersionText = UiFactory.CreateFixedText(rightCard, "BuildVer", _font, 12, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(0.95f, 0.84f, 0.54f, 0.95f), $"Build: {ArcaneLocale.BuildVersionLabel}",
                new Vector2(0f, 1f), new Vector2(20f, -334f), new Vector2(490f, 22f));

            UiFactory.CreateFixedText(rightCard, "DisplayTitle", _font, 13, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(1f, .88f, .52f, 1f), "รูปแบบหน้าจอ (F11)",
                new Vector2(0, 1), new Vector2(20, -366), new Vector2(210, 32));
            Button window = UiFactory.CreateButton(rightCard, "WindowMode", _font, "หน้าต่าง", 13,
                new Vector2(1, 1), new Vector2(-148, -366), new Vector2(122, 32),
                Color.white, Color.white, null, out _windowBg, out _);
            Button full = UiFactory.CreateButton(rightCard, "FullscreenMode", _font, "เต็มจอ", 13,
                new Vector2(1, 1), new Vector2(-20, -366), new Vector2(122, 32),
                Color.white, Color.white, null, out _fullscreenBg, out _);
            window.onClick.AddListener(() => { PlayClick(); SetDisplayMode(false); });
            full.onClick.AddListener(() => { PlayClick(); SetDisplayMode(true); });
            RefreshDisplayButtons(Screen.fullScreen);

            Button setReconnectBtn = UiFactory.CreateButton(
                rightCard, "SettingsReconnectBtn", _font, "เชื่อมต่อเซิร์ฟเวอร์ใหม่", 14,
                new Vector2(0f, 0f), new Vector2(20f, 28f), new Vector2(230f, 44f),
                new Color(0.16f, 0.28f, 0.46f, 0.96f), Color.white,
                new Color(0.45f, 0.76f, 0.98f, 0.85f), out _, out _);
            setReconnectBtn.onClick.AddListener(() => { PlayClick(); OnReconnectClicked?.Invoke(); });
            BuildReadingControls(wrap, rightCard);
        }

        private void BuildReadingControls(RectTransform wrap, RectTransform rightCard)
        {
            Color gold = new Color(1f, .81f, .43f);
            Color blue = new Color(.1f, .2f, .31f);
            var open = UiFactory.CreateButton(rightCard, "Reading", _font, "แผงเกมและตัวอักษร", 16,
                Vector2.zero, new Vector2(265, 28), new Vector2(245, 44), blue, gold, gold, out _, out _);
            var center = new Vector2(.5f, .5f);
            var popup = UiFactory.CreatePanel(wrap, "ReadingOptions", center, center, center,
                Vector2.zero, new Vector2(720, 450), new Color(.035f, .055f, .095f, 1f), gold, true);
            UiFactory.AddDepthShadow(popup.gameObject);
            UiFactory.CreateFixedText(popup, "Heading", _font, 26, FontStyle.Bold, TextAnchor.MiddleCenter,
                gold, "การอ่านและขนาดแผงเกม", center, new Vector2(0, 173), new Vector2(650, 54));
            Button Choice(string id, string label, int y, out Text value)
            {
                UiFactory.CreateFixedText(popup, id + "Title", _font, 21, FontStyle.Bold, TextAnchor.MiddleLeft,
                    Color.white, label, center, new Vector2(-148, y), new Vector2(330, 50));
                return UiFactory.CreateButton(popup, id, _font, "", 21, center, new Vector2(175, y),
                    new Vector2(265, 52), blue, Color.white, gold, out _, out value);
            }
            var scale = Choice("PanelScale", "ขนาดแผงต่อสู้", 95, out var scaleValue);
            var size = Choice("TextSize", "ขนาดตัวอักษร", 25, out var sizeValue);
            var contrast = Choice("TextContrast", "เพิ่มเงาตัวอักษร", -45, out var contrastValue);
            string[] sizes = { "เล็ก", "ปกติ", "ใหญ่", "ใหญ่มาก" };
            void Refresh()
            {
                scaleValue.text = ReadingOptions.Scale == 0 ? "อัตโนมัติ" : (70 + 10 * ReadingOptions.Scale) + "%";
                sizeValue.text = sizes[ReadingOptions.Size];
                contrastValue.text = ReadingOptions.Contrast ? "เปิด" : "ปิด";
            }
            void Apply(int zoom, int fontSize, bool shadow)
            {
                ReadingOptions.Set(zoom, fontSize, shadow);
                Refresh();
            }
            scale.onClick.AddListener(() => Apply((ReadingOptions.Scale + 1) % 9, ReadingOptions.Size, ReadingOptions.Contrast));
            size.onClick.AddListener(() => Apply(ReadingOptions.Scale, (ReadingOptions.Size + 1) % 4, ReadingOptions.Contrast));
            contrast.onClick.AddListener(() => Apply(ReadingOptions.Scale, ReadingOptions.Size, !ReadingOptions.Contrast));
            var reset = UiFactory.CreateButton(popup, "Defaults", _font, "คืนค่าเริ่มต้น", 19, center,
                new Vector2(-143, -155), new Vector2(252, 54), blue, Color.white, gold, out _, out _);
            var close = UiFactory.CreateButton(popup, "Done", _font, "เสร็จสิ้น", 19, center,
                new Vector2(143, -155), new Vector2(252, 54), gold, Color.black, gold, out _, out _);
            reset.onClick.AddListener(() => Apply(0, 1, true));
            close.onClick.AddListener(() => popup.gameObject.SetActive(false));
            open.onClick.AddListener(() => { Refresh(); popup.gameObject.SetActive(true); });
            popup.gameObject.SetActive(false);
        }

        private void BuildHowToPage(RectTransform contentRoot)
        {
            RectTransform page = CreatePageRoot(contentRoot, "howto");

            string[] titles =
            {
                "✦ 6 ขั้นตอนต่อเทิร์น (MTGA Turn Flow)",
                "♦ มานา 7 สี & ทรัพยากรสุสาน",
                "☀ กลางวัน-กลางคืน 10 เทิร์น & หลับ",
                "⚔ สถานะ & คีย์เวิร์ดสำคัญ"
            };

            string[] bodies =
            {
                "1. MANA_PICK: เลือกเพิ่มมานาสูงสุด +1 สี (หรือ Auto-Pick)\n" +
                "2. MAIN_1: ลงครีเชอร์, สนาม (Field), ร่ายเวท และใช้สกิล\n" +
                "3. DECLARE_ATTACKERS: เลือกครีเชอร์ประกาศโจมตี (ข้ามอัตโนมัติถ้าไม่มีตัวพร้อมตี)\n" +
                "4. DECLARE_BLOCKERS: ฝ่ายรับเลือกครีเชอร์ป้องกัน 1-ต่อ-1\n" +
                "5. COMBAT_TRICKS: ทั้งสองฝั่งร่าย Instant แก้ทางก่อนปะทะจริง\n" +
                "6. MAIN_2: ลงการ์ดหรือใช้สกิลเพิ่มเติมก่อนจบเทิร์น",

                "• 7 สีมานา: เหลือง (เกราะ/ปราการ), ขาว (แสง/ฟื้นฟู), ฟ้า (น้ำ/แช่แข็ง), ดำ (สุสาน/สังเวย), แดง (ไฟ/โจมตีเร็ว), เขียว (ป่า/บัฟ), เทา (กาลเวลา/Phasing)\n" +
                "• ทรัพยากรสุสาน 7 ชนิด: เมื่อการ์ดลงสุสาน จะสะสมแต้มสีนั้น (อะไหล่, แสง, หยดน้ำ, ซากศพ, เปลวไฟ, ปุ๋ย, เวลา) เพื่อกดใช้เสริมพลังจากแถบมุมซ้ายล่างได้",

                "• 1 รอบเวลาสมบูรณ์ยาว 10 เทิร์น (กลางวัน 5 เทิร์น • กลางคืน 5 เทิร์น)\n" +
                "• เมื่อเปลี่ยนจากกลางวันเป็นกลางคืน หรือกลางคืนเป็นกลางวัน: ครีเชอร์ทุกตัวที่ไม่มีคีย์เวิร์ด Untiring จะติดสถานะ หลับ (Sleep) 1 เทิร์น\n" +
                "• การ์ดสีขาว/เหลืองมักได้โบนัสช่วงกลางวัน ส่วนสีดำ/ฟ้ามักทรงพลังขึ้นในเวลากลางคืน",

                "• คีย์เวิร์ด: Flying (กันได้ด้วย Flying/Reach), First Strike (ตีก่อน), Trample (ทะลุเข้าฮีโร่), Deathtouch (ฆ่าทันทีเมื่อเข้า HP), Lifelink (ดูดเลือดฮีโร่), Vigilance (ตีแล้วไม่เหนื่อย), Haste (ตีได้ทันที), Wall (บล็อกเท่านั้น), Untiring (ไม่หลับเมื่อเปลี่ยนเวลา)\n" +
                "• สถานะ: Burn (ดาเมจต่อเนื่อง), Bleeding (4 สแต็กเกิด Laceration), Poison (ลด HP ทุกเทิร์น), Wet (+1 เทิร์นและแพ้ Freeze), Freeze (งดแอ็กชัน), Combat Wear (สึกหรอหลังปะทะ)"
            };

            Color[] accents =
            {
                new Color(0.92f, 0.74f, 0.32f, 0.88f),
                new Color(0.38f, 0.78f, 0.98f, 0.88f),
                new Color(1.0f, 0.82f, 0.44f, 0.88f),
                new Color(0.86f, 0.46f, 0.42f, 0.88f)
            };

            float cardW = 836f;
            float cardH = 428f;
            float gap = 24f;

            for (int i = 0; i < 4; i++)
            {
                int row = i / 2;
                int col = i % 2;
                RectTransform card = UiFactory.CreatePanel(
                    page, $"HowToCard_{i}",
                    new Vector2(0f, 1f), new Vector2(0f, 1f), new Vector2(0f, 1f),
                    new Vector2(col * (cardW + gap), -row * (cardH + gap)), new Vector2(cardW, cardH),
                    new Color(0.05f, 0.07f, 0.12f, 0.88f), accents[i], true);

                UiFactory.CreateFixedText(card, "Title", _font, 20, FontStyle.Bold, TextAnchor.MiddleLeft,
                    new Color(1f, 0.90f, 0.56f, 1f), titles[i],
                    new Vector2(0f, 1f), new Vector2(24f, -34f), new Vector2(cardW - 48f, 32f));

                Text body = UiFactory.CreateText(card, "Body", _font, 15, FontStyle.Normal, TextAnchor.UpperLeft,
                    new Color(0.90f, 0.93f, 0.98f, 0.96f), bodies[i],
                    new Vector2(0f, 0f), new Vector2(1f, 1f), new Vector2(24f, 22f), new Vector2(-24f, -72f));
                body.horizontalOverflow = HorizontalWrapMode.Wrap;
                body.lineSpacing = 1.24f;
            }
        }

        private RectTransform CreatePageRoot(RectTransform parent, string key)
        {
            GameObject go = new GameObject($"LobbyPage_{key}");
            go.transform.SetParent(parent, false);
            RectTransform rect = go.AddComponent<RectTransform>();
            rect.anchorMin = Vector2.zero;
            rect.anchorMax = Vector2.one;
            rect.offsetMin = Vector2.zero;
            rect.offsetMax = Vector2.zero;
            _pageRoots[key] = go;
            return rect;
        }

        private static RectTransform CreateScrollableContent(Transform parent, string name, Vector2 anchorMin, Vector2 anchorMax)
        {
            GameObject scrollGo = new GameObject(name);
            scrollGo.transform.SetParent(parent, false);
            RectTransform scrollRectTransform = scrollGo.AddComponent<RectTransform>();
            scrollRectTransform.anchorMin = anchorMin;
            scrollRectTransform.anchorMax = anchorMax;
            scrollRectTransform.offsetMin = Vector2.zero;
            scrollRectTransform.offsetMax = Vector2.zero;

            GameObject viewportGo = new GameObject("Viewport");
            viewportGo.transform.SetParent(scrollGo.transform, false);
            RectTransform vpRect = viewportGo.AddComponent<RectTransform>();
            vpRect.anchorMin = Vector2.zero;
            vpRect.anchorMax = Vector2.one;
            vpRect.offsetMin = Vector2.zero;
            vpRect.offsetMax = Vector2.zero;
            Image vpImg = viewportGo.AddComponent<Image>();
            vpImg.color = new Color(0f, 0f, 0f, 0.01f);
            vpImg.raycastTarget = true;
            viewportGo.AddComponent<RectMask2D>();

            GameObject contentGo = new GameObject("Content");
            contentGo.transform.SetParent(vpRect, false);
            RectTransform contentRect = contentGo.AddComponent<RectTransform>();
            contentRect.anchorMin = new Vector2(0f, 1f);
            contentRect.anchorMax = new Vector2(1f, 1f);
            contentRect.pivot = new Vector2(0.5f, 1f);
            contentRect.anchoredPosition = Vector2.zero;
            contentRect.sizeDelta = new Vector2(0f, 100f);

            ScrollRect sr = scrollGo.AddComponent<ScrollRect>();
            sr.viewport = vpRect;
            sr.content = contentRect;
            sr.horizontal = false;
            sr.vertical = true;
            sr.scrollSensitivity = 36f;
            sr.movementType = ScrollRect.MovementType.Clamped;

            return contentRect;
        }

        private PaintedCardFace BuildCardPreviewWidget(Transform parent, string name, Vector2 centerOffset, Vector2 size)
        {
            var center = new Vector2(.5f,.5f);
            var root = UiFactory.CreatePanel(parent, name, center, center, center, centerOffset,
                size, Color.clear, null, false);
            return new PaintedCardFace(root, _font);
        }

        private static void PopulateCardPreview(PaintedCardFace face, string cardId)
        {
            face?.Bind(StreamingCardCatalog.GetCard(cardId));
        }

        private CollectionSlotItem CreateCollectionSlot(Transform parent, int index, Vector2 anchoredPos, Vector2 size)
        {
            RectTransform card = UiFactory.CreatePanel(
                parent, $"CollectionSlot_{index}",
                new Vector2(0f, 1f), new Vector2(0f, 1f), new Vector2(0f, 1f),
                anchoredPos, size,
                new Color(0.08f, 0.10f, 0.15f, 0.96f),
                new Color(0.55f, 0.62f, 0.76f, 0.75f), true);

            var face = new PaintedCardFace(card, _font);
            Button btn = card.gameObject.AddComponent<Button>();
            btn.targetGraphic = card.GetComponent<Image>();

            var slot = new CollectionSlotItem
            {
                Root = card.gameObject,
                Btn = btn,
                BgImg = card.GetComponent<Image>(),
                Rim = card.GetComponent<Outline>(),
                Face = face,
            };

            btn.onClick.AddListener(() =>
            {
                if (string.IsNullOrEmpty(slot.CardId)) return;
                PlayClick();
                _selectedColCardId = slot.CardId;
                PopulateCardPreview(_colCardPreview, slot.CardId);
                HighlightSelectedCollectionSlot();
                RefreshCollectionPracticeButton();
            });

            return slot;
        }

        private void RefreshDecksPage()
        {
            ApplyTabColor(_deckTabAllBg, _deckGroup == "ALL");
            ApplyTabColor(_deckTabMonoBg, _deckGroup == "MONO");
            ApplyTabColor(_deckTabGuildBg, _deckGroup == "GUILD");
            ApplyTabColor(_deckTabCustomBg, _deckGroup == "CUSTOM");

            _filteredDecks.Clear();
            for (int i = 0; i < _allDecks.Count; i++)
            {
                EngineDeckPreset d = _allDecks[i];
                if (_deckGroup == "CUSTOM" && !d.isCustom) continue;
                if (_deckGroup == "MONO" && (d.isCustom || string.Equals(d.color, "MULTI", StringComparison.OrdinalIgnoreCase))) continue;
                if (_deckGroup == "GUILD" && (d.isCustom || !string.Equals(d.color, "MULTI", StringComparison.OrdinalIgnoreCase))) continue;
                _filteredDecks.Add(d);
            }

            ClearGameObjects(_deckRowItems);
            if (_deckListContent != null)
            {
                const float rowH = 66f;
                const float gap = 6f;
                string activeId = GetSelectedPlayerDeckId();

                for (int i = 0; i < _filteredDecks.Count; i++)
                {
                    EngineDeckPreset deck = _filteredDecks[i];
                    bool selected = string.Equals(deck.id, activeId, StringComparison.OrdinalIgnoreCase);

                    RectTransform row = UiFactory.CreatePanel(
                        _deckListContent, $"DeckRow_{deck.id}",
                        new Vector2(0f, 1f), new Vector2(1f, 1f), new Vector2(0.5f, 1f),
                        new Vector2(0f, -i * (rowH + gap)), new Vector2(0f, rowH),
                        selected ? new Color(0.24f, 0.18f, 0.08f, 0.96f) : new Color(0.08f, 0.10f, 0.16f, 0.92f),
                        selected ? new Color(1f, 0.84f, 0.34f, 0.96f) : new Color(0.45f, 0.54f, 0.70f, 0.45f), true);
                    _deckRowItems.Add(row.gameObject);

                    Color swColor = deck.colors != null && deck.colors.Count > 0
                        ? StreamingCardCatalog.GetManaUnityColor(deck.colors[0])
                        : Color.gray;
                    UiFactory.CreatePanel(
                        row, "ColorBar", new Vector2(0f, 0.12f), new Vector2(0f, 0.88f), new Vector2(0f, 0.5f),
                        new Vector2(8f, 0f), new Vector2(8f, 0f), swColor, null, false);

                    string dName = !string.IsNullOrEmpty(deck.name) ? deck.name : deck.nameEn;
                    string colStr = deck.colors != null && deck.colors.Count > 0 ? string.Join("/", deck.colors) : deck.color;
                    string customPrefix = deck.isCustom ? "★ [เด็คของฉัน] " : string.Empty;
                    UiFactory.CreateText(row, "Title", _font, 14, FontStyle.Bold, TextAnchor.MiddleLeft,
                        selected ? new Color(1f, 0.92f, 0.56f, 1f) : (deck.isCustom ? new Color(0.56f, 0.94f, 0.72f, 1f) : Color.white),
                        $"{customPrefix}{dName}  ({colStr})",
                        new Vector2(0f, 0.48f), new Vector2(0.84f, 0.92f), new Vector2(24f, 0f), Vector2.zero);

                    UiFactory.CreateText(row, "Desc", _font, 11, FontStyle.Normal, TextAnchor.MiddleLeft,
                        new Color(0.76f, 0.82f, 0.92f, 0.86f), deck.description,
                        new Vector2(0f, 0.06f), new Vector2(0.96f, 0.48f), new Vector2(24f, 0f), Vector2.zero);

                    UiFactory.CreateText(row, "Count", _font, 12, FontStyle.Bold, TextAnchor.MiddleRight,
                        new Color(0.75f, 0.88f, 1f, 0.9f), $"{deck.cardIds.Count} ใบ",
                        new Vector2(0.84f, 0.48f), new Vector2(0.97f, 0.92f), Vector2.zero, Vector2.zero);

                    Button btn = row.gameObject.AddComponent<Button>();
                    btn.targetGraphic = row.GetComponent<Image>();
                    string clickedId = deck.id;
                    btn.onClick.AddListener(() =>
                    {
                        PlayClick();
                        SelectPlayerDeckById(clickedId);
                        RefreshDecksPage();
                    });
                }

                float totalH = Mathf.Max(100f, _filteredDecks.Count * (rowH + gap));
                _deckListContent.sizeDelta = new Vector2(0f, totalH);
                _deckListContent.anchoredPosition = Vector2.zero;
            }

            RefreshSelectedDeckDetails();
        }

        private void RefreshSelectedDeckDetails()
        {
            if (_allDecks.Count == 0) return;
            EngineDeckPreset deck = _allDecks[Mathf.Clamp(_selectedPlayerDeckIndex, 0, _allDecks.Count - 1)];

            if (_editOrCloneDeckText != null)
                _editOrCloneDeckText.text = deck.isCustom ? "แก้ไขเด็คนี้" : "คัดลอกไปแก้ไข";
            if (_deleteCustomDeckBtn != null)
                _deleteCustomDeckBtn.interactable = deck.isCustom;

            if (_manaCurveTitleText != null)
                _manaCurveTitleText.text = $"กราฟค่าร่าย — {(!string.IsNullOrEmpty(deck.name) ? deck.name : deck.nameEn)}";
            if (_manaCurveCountText != null)
                _manaCurveCountText.text = $"{deck.cardIds.Count} ใบ";
            if (_manaCurvePlanText != null)
                _manaCurvePlanText.text = deck.description ?? string.Empty;

            var counts = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
            var buckets = new int[8];
            var pips = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);

            for (int i = 0; i < deck.cardIds.Count; i++)
            {
                string cid = deck.cardIds[i];
                counts.TryGetValue(cid, out int prev);
                counts[cid] = prev + 1;

                EngineCardDefinition def = StreamingCardCatalog.GetCard(cid);
                if (def == null) continue;
                int b = Mathf.Clamp(def.cost, 0, 7);
                buckets[b]++;

                if (def.manaCost?.colored != null)
                {
                    foreach (var kv in def.manaCost.colored)
                    {
                        pips.TryGetValue(kv.Key, out int pc);
                        pips[kv.Key] = pc + kv.Value;
                    }
                }
            }

            int maxBucket = 1;
            for (int i = 0; i < 8; i++)
                if (buckets[i] > maxBucket) maxBucket = buckets[i];

            for (int i = 0; i < 8; i++)
            {
                if (_manaCurveCounts[i] != null)
                    _manaCurveCounts[i].text = buckets[i] > 0 ? buckets[i].ToString() : "0";
                if (_manaCurveBars[i] != null)
                {
                    float frac = buckets[i] == 0 ? 0.04f : Mathf.Max(0.14f, buckets[i] / (float)maxBucket);
                    _manaCurveBars[i].anchorMax = new Vector2(0.88f, frac);
                    _manaCurveBars[i].sizeDelta = Vector2.zero;
                }
                if (_manaCurveBarImgs[i] != null)
                {
                    _manaCurveBarImgs[i].color = buckets[i] == 0
                        ? new Color(0.24f, 0.44f, 0.68f, 0.25f)
                        : new Color(0.24f, 0.70f, 0.98f, 0.96f);
                }
            }

            if (_manaCurvePipsText != null)
            {
                var pipParts = new List<string>();
                for (int i = 0; i < ManaColorOrder.Length; i++)
                {
                    if (pips.TryGetValue(ManaColorOrder[i], out int val) && val > 0)
                        pipParts.Add($"{ManaColorShort[i]}:{val}");
                }
                _manaCurvePipsText.text = pipParts.Count > 0 ? $"มานาสีที่ใช้: {string.Join("  •  ", pipParts)}" : "มานาสีที่ใช้: ไร้สี";
            }

            // Build sorted unique card entries
            var entries = new List<KeyValuePair<EngineCardDefinition, int>>();
            string firstLegendary = null;
            string firstCard = null;
            foreach (var kv in counts)
            {
                EngineCardDefinition def = StreamingCardCatalog.GetCard(kv.Key);
                if (def == null) continue;
                entries.Add(new KeyValuePair<EngineCardDefinition, int>(def, kv.Value));
                if (firstCard == null) firstCard = def.id;
                if (firstLegendary == null && def.IsLegendary) firstLegendary = def.id;
            }
            entries.Sort((a, b) =>
            {
                int cmp = a.Key.cost.CompareTo(b.Key.cost);
                if (cmp != 0) return cmp;
                return string.Compare(a.Key.name, b.Key.name, StringComparison.OrdinalIgnoreCase);
            });

            if (string.IsNullOrEmpty(_selectedDeckPreviewCardId) || !counts.ContainsKey(_selectedDeckPreviewCardId))
                _selectedDeckPreviewCardId = firstLegendary ?? firstCard;

            ClearGameObjects(_deckCardRowItems);
            if (_deckCardsContent != null)
            {
                const float rowH = 44f;
                const float gap = 4f;
                for (int i = 0; i < entries.Count; i++)
                {
                    EngineCardDefinition card = entries[i].Key;
                    int qty = entries[i].Value;
                    bool isSel = string.Equals(card.id, _selectedDeckPreviewCardId, StringComparison.OrdinalIgnoreCase);

                    RectTransform row = UiFactory.CreatePanel(
                        _deckCardsContent, $"CardEntry_{card.id}",
                        new Vector2(0f, 1f), new Vector2(1f, 1f), new Vector2(0.5f, 1f),
                        new Vector2(0f, -i * (rowH + gap)), new Vector2(0f, rowH),
                        isSel ? new Color(0.24f, 0.19f, 0.08f, 0.96f)
                              : (card.IsLegendary ? new Color(0.16f, 0.12f, 0.06f, 0.90f) : new Color(0.08f, 0.10f, 0.16f, 0.90f)),
                        isSel ? new Color(1f, 0.85f, 0.32f, 0.95f) : new Color(0.45f, 0.54f, 0.68f, 0.4f), true);
                    _deckCardRowItems.Add(row.gameObject);

                    RectTransform costPill = UiFactory.CreatePanel(
                        row, "Cost", new Vector2(0f, 0.5f), new Vector2(0f, 0.5f), new Vector2(0f, 0.5f),
                        new Vector2(10f, 0f), new Vector2(28f, 28f),
                        card.GetAccentColor() * 0.45f + new Color(0.05f, 0.06f, 0.10f, 0.95f),
                        card.GetAccentColor(), false);
                    costPill.GetComponent<Image>().sprite = FantasyUiArt.CircleSprite;
                    costPill.GetComponent<Image>().type = Image.Type.Simple;
                    UiFactory.CreateText(costPill, "Val", _font, 13, FontStyle.Bold, TextAnchor.MiddleCenter,
                        Color.white, card.cost.ToString(), Vector2.zero, Vector2.one, Vector2.zero, Vector2.zero);

                    string prefix = card.IsLegendary ? "★ " : string.Empty;
                    string cName = !string.IsNullOrEmpty(card.name) ? card.name : card.nameEn;
                    UiFactory.CreateText(row, "Name", _font, 13, FontStyle.Bold, TextAnchor.MiddleLeft,
                        card.IsLegendary ? new Color(1f, 0.88f, 0.48f, 1f) : Color.white,
                        $"{prefix}{cName}",
                        new Vector2(0f, 0f), new Vector2(0.84f, 1f), new Vector2(46f, 0f), Vector2.zero);

                    UiFactory.CreateText(row, "Qty", _font, 14, FontStyle.Bold, TextAnchor.MiddleRight,
                        new Color(1f, 0.86f, 0.42f, 1f), $"x{qty}",
                        new Vector2(0.84f, 0f), new Vector2(0.96f, 1f), Vector2.zero, Vector2.zero);

                    Button btn = row.gameObject.AddComponent<Button>();
                    btn.targetGraphic = row.GetComponent<Image>();
                    string cid = card.id;
                    btn.onClick.AddListener(() =>
                    {
                        PlayClick();
                        _selectedDeckPreviewCardId = cid;
                        PopulateCardPreview(_deckCardPreview, cid);
                        RefreshSelectedDeckDetails();
                    });
                }

                _deckCardsContent.sizeDelta = new Vector2(0f, Mathf.Max(100f, entries.Count * (rowH + gap)));
            }

            PopulateCardPreview(_deckCardPreview, _selectedDeckPreviewCardId);
        }

        private void RefreshCollectionGrid()
        {
            foreach (var kv in _colColorBtnBgs) ApplyFilterColor(kv.Value, kv.Key == _colColorFilter);
            foreach (var kv in _colTypeBtnBgs) ApplyFilterColor(kv.Value, kv.Key == _colTypeFilter);
            foreach (var kv in _colRarityBtnBgs) ApplyFilterColor(kv.Value, kv.Key == _colRarityFilter);

            IReadOnlyList<EngineCardDefinition> all = StreamingCardCatalog.GetAllCards();
            _filteredCards.Clear();
            string query = (_colSearchText ?? string.Empty).Trim();

            for (int i = 0; i < all.Count; i++)
            {
                EngineCardDefinition c = all[i];
                if (c == null) continue;
                if (!MatchesColorFilter(c, _colColorFilter)) continue;
                if (_colTypeFilter != "ALL" && !string.Equals(c.type, _colTypeFilter, StringComparison.OrdinalIgnoreCase)) continue;
                if (_colRarityFilter != "ALL" && !string.Equals(c.rarity, _colRarityFilter, StringComparison.OrdinalIgnoreCase)) continue;

                if (query.Length > 0)
                {
                    bool hit =
                        (!string.IsNullOrEmpty(c.name) && c.name.IndexOf(query, StringComparison.OrdinalIgnoreCase) >= 0) ||
                        (!string.IsNullOrEmpty(c.nameEn) && c.nameEn.IndexOf(query, StringComparison.OrdinalIgnoreCase) >= 0) ||
                        (!string.IsNullOrEmpty(c.description) && c.description.IndexOf(query, StringComparison.OrdinalIgnoreCase) >= 0);
                    if (!hit) continue;
                }

                _filteredCards.Add(c);
            }

            int totalPages = Mathf.Max(1, Mathf.CeilToInt(_filteredCards.Count / (float)CollectionPageSize));
            _colPageIndex = Mathf.Clamp(_colPageIndex, 0, totalPages - 1);

            if (_colCountText != null)
                _colCountText.text = $"พบ {_filteredCards.Count} / {all.Count} ใบ";
            if (_colPageText != null)
                _colPageText.text = $"หน้า {_colPageIndex + 1} / {totalPages}";
            if (_colPrevBtn != null) _colPrevBtn.interactable = _colPageIndex > 0;
            if (_colNextBtn != null) _colNextBtn.interactable = _colPageIndex < totalPages - 1;

            int startIdx = _colPageIndex * CollectionPageSize;
            for (int s = 0; s < CollectionPageSize; s++)
            {
                CollectionSlotItem slot = _colSlots[s];
                if (slot == null) continue;

                int dataIdx = startIdx + s;
                if (dataIdx >= _filteredCards.Count)
                {
                    slot.CardId = null;
                    slot.Face.ClearArt();
                    slot.Root.SetActive(false);
                    continue;
                }

                EngineCardDefinition def = _filteredCards[dataIdx];
                slot.Root.SetActive(true);
                slot.CardId = def.id;

                slot.Face.Bind(def);
            }

            if (string.IsNullOrEmpty(_selectedColCardId) && _filteredCards.Count > 0)
                _selectedColCardId = _filteredCards[0].id;

            HighlightSelectedCollectionSlot();
            if (!string.IsNullOrEmpty(_selectedColCardId))
                PopulateCardPreview(_colCardPreview, _selectedColCardId);
            RefreshCollectionPracticeButton();
        }

        private void HighlightSelectedCollectionSlot()
        {
            for (int i = 0; i < _colSlots.Length; i++)
            {
                CollectionSlotItem slot = _colSlots[i];
                if (slot == null || !slot.Root.activeSelf) continue;

                EngineCardDefinition def = StreamingCardCatalog.GetCard(slot.CardId);
                bool selected = string.Equals(slot.CardId, _selectedColCardId, StringComparison.OrdinalIgnoreCase);

                if (slot.BgImg != null)
                    slot.BgImg.color = selected
                        ? new Color(0.22f, 0.17f, 0.08f, 0.98f)
                        : new Color(0.08f, 0.10f, 0.15f, 0.96f);

                if (slot.Rim != null)
                {
                    Color baseCol = def != null ? def.GetRarityColor() : Color.gray;
                    slot.Rim.effectColor = selected
                        ? new Color(1f, 0.88f, 0.34f, 1f)
                        : new Color(baseCol.r, baseCol.g, baseCol.b, 0.65f);
                }
            }
        }

        private static bool MatchesColorFilter(EngineCardDefinition c, string filter)
        {
            if (filter == "ALL") return true;
            if (filter == "MULTI")
                return string.Equals(c.color, "MULTI", StringComparison.OrdinalIgnoreCase) ||
                       (c.colors != null && c.colors.Count > 1);
            if (filter == "COLORLESS")
                return string.Equals(c.color, "COLORLESS", StringComparison.OrdinalIgnoreCase) ||
                       (string.IsNullOrEmpty(c.color) && (c.colors == null || c.colors.Count == 0));

            if (string.Equals(c.color, filter, StringComparison.OrdinalIgnoreCase))
                return true;
            if (c.colors != null)
            {
                for (int i = 0; i < c.colors.Count; i++)
                {
                    if (string.Equals(c.colors[i], filter, StringComparison.OrdinalIgnoreCase))
                        return true;
                }
            }
            return false;
        }

        private void SelectPlayerDeckById(string deckId)
        {
            int idx = _allDecks.FindIndex(d => string.Equals(d.id, deckId, StringComparison.OrdinalIgnoreCase));
            if (idx >= 0)
            {
                _selectedPlayerDeckIndex = idx;
                RememberSelectedDeck();
                _selectedDeckPreviewCardId = null;
                RefreshHomeDeckLabels();
            }
        }

        private void CycleAiDeck(int delta)
        {
            if (_presetDecks.Count == 0) return;
            int total = _presetDecks.Count + 1;
            int mapped = (_aiDeckIndex + 1 + delta + total) % total;
            _aiDeckIndex = mapped - 1;
            RefreshHomeDeckLabels();
        }

        private void SetDifficulty(string diff)
        {
            _aiDifficulty = string.Equals(diff, "normal", StringComparison.OrdinalIgnoreCase) ? "normal" : "hard";
            if (_diffNormalBg != null)
                _diffNormalBg.color = _aiDifficulty == "normal"
                    ? new Color(0.20f, 0.56f, 0.42f, 1f)
                    : new Color(0.12f, 0.15f, 0.22f, 1f);
            if (_diffHardBg != null)
                _diffHardBg.color = _aiDifficulty == "hard"
                    ? new Color(0.74f, 0.24f, 0.20f, 1f)
                    : new Color(0.12f, 0.15f, 0.22f, 1f);
        }

        private void SetHighFx(bool high)
        {
            _highFx = high;
            OnHighFxChanged?.Invoke(_highFx);
            RefreshSettingsControls();
        }

        private void TogglePvpModal(bool open)
        {
            if (_pvpModalRoot != null) _pvpModalRoot.SetActive(open);
            if (open && _pvpDeckHintText != null && _allDecks.Count > 0)
            {
                EngineDeckPreset p = _allDecks[Mathf.Clamp(_selectedPlayerDeckIndex, 0, _allDecks.Count - 1)];
                _pvpDeckHintText.text = $"เด็คที่จะใช้: {(!string.IsNullOrEmpty(p.name) ? p.name : p.nameEn)}";
            }
        }

        private void RefreshHomeDeckLabels()
        {
            if (_allDecks.Count == 0)
            {
                if (_activeDeckNameText != null) _activeDeckNameText.text = "White Deck (Fallback)";
                if (_aiDeckLabel != null) _aiDeckLabel.text = "สุ่มเด็คทุกเกม";
                return;
            }

            EngineDeckPreset p = _allDecks[Mathf.Clamp(_selectedPlayerDeckIndex, 0, _allDecks.Count - 1)];
            string pName = !string.IsNullOrEmpty(p.name) ? p.name : p.nameEn;
            string pCols = p.colors != null && p.colors.Count > 0 ? string.Join(" / ", p.colors) : p.color;

            if (_activeDeckNameText != null) _activeDeckNameText.text = pName;
            if (_activeDeckMetaText != null) _activeDeckMetaText.text = $"{pCols} • {p.cardIds.Count} ใบ";

            if (_activeDeckSwatchA != null)
            {
                _activeDeckSwatchA.color = (p.colors != null && p.colors.Count > 0)
                    ? StreamingCardCatalog.GetManaUnityColor(p.colors[0])
                    : StreamingCardCatalog.GetManaUnityColor(p.color);
            }
            if (_activeDeckSwatchB != null)
            {
                bool twoColors = p.colors != null && p.colors.Count > 1;
                _activeDeckSwatchB.gameObject.SetActive(twoColors);
                if (twoColors) _activeDeckSwatchB.color = StreamingCardCatalog.GetManaUnityColor(p.colors[1]);
            }

            if (_pvpDeckHintText != null)
                _pvpDeckHintText.text = $"เด็คที่จะใช้: {pName}";

            if (_aiDeckLabel != null)
            {
                if (_aiDeckIndex < 0 || _aiDeckIndex >= _presetDecks.Count)
                {
                    _aiDeckLabel.text = "สุ่มเด็คทุกเกม";
                }
                else
                {
                    EngineDeckPreset a = _presetDecks[_aiDeckIndex];
                    string aName = !string.IsNullOrEmpty(a.name) ? a.name : a.nameEn;
                    string aCols = a.colors != null && a.colors.Count > 0 ? string.Join("/", a.colors) : a.color;
                    _aiDeckLabel.text = $"{aName} ({aCols})";
                }
            }
        }

        private void RefreshSettingsControls()
        {
            bool muted = audioManager != null && audioManager.IsMuted;
            if (_setAudioText != null) _setAudioText.text = muted ? ArcaneLocale.T("ปิดเสียงอยู่", "Muted") : ArcaneLocale.T("เปิดเสียงอยู่", "Active");
            if (_setAudioBg != null)
                _setAudioBg.color = muted ? new Color(0.42f, 0.15f, 0.18f, 0.96f) : new Color(0.16f, 0.48f, 0.34f, 0.96f);

            if (audioManager != null)
            {
                if (_setMasterSlider != null) _setMasterSlider.SetValueWithoutNotify(audioManager.MasterVolume);
                if (_setBgmSlider != null) _setBgmSlider.SetValueWithoutNotify(audioManager.BgmVolume);
                if (_setSfxSlider != null) _setSfxSlider.SetValueWithoutNotify(audioManager.SfxVolume);
                if (_setMasterValText != null) _setMasterValText.text = $"{Mathf.RoundToInt(audioManager.MasterVolume * 100f)}%";
                if (_setBgmValText != null) _setBgmValText.text = $"{Mathf.RoundToInt(audioManager.BgmVolume * 100f)}%";
                if (_setSfxValText != null) _setSfxValText.text = $"{Mathf.RoundToInt(audioManager.SfxVolume * 100f)}%";
                UpdateMixerMuteChip(_setMasterMuteBg, _setMasterMuteText, audioManager.IsMuted);
                UpdateMixerMuteChip(_setBgmMuteBg, _setBgmMuteText, audioManager.IsBgmMuted);
                UpdateMixerMuteChip(_setSfxMuteBg, _setSfxMuteText, audioManager.IsSfxMuted);
            }

            if (_setFxHighBg != null)
                _setFxHighBg.color = _highFx ? new Color(0.18f, 0.48f, 0.78f, 0.96f) : new Color(0.13f, 0.16f, 0.24f, 0.94f);
            if (_setFxLowBg != null)
                _setFxLowBg.color = !_highFx ? new Color(0.18f, 0.48f, 0.78f, 0.96f) : new Color(0.13f, 0.16f, 0.24f, 0.94f);

            if (_setAutoPickText != null)
                _setAutoPickText.text = _autoPickDefault ? ArcaneLocale.T("☑ เปิด (ON)", "☑ Enabled (ON)") : ArcaneLocale.T("☐ ปิด (OFF)", "☐ Disabled (OFF)");
            if (_setAutoPickBg != null)
                _setAutoPickBg.color = _autoPickDefault ? new Color(0.14f, 0.44f, 0.30f, 0.96f) : new Color(0.16f, 0.18f, 0.26f, 0.94f);

            if (_setBotTimerText != null)
                _setBotTimerText.text = _botTurnTimerEnabled ? ArcaneLocale.T("☑ จับเวลา (ON)", "☑ Timed (ON)") : ArcaneLocale.T("☐ ไม่จับเวลา (OFF)", "☐ No Timer (OFF)");
            if (_setBotTimerBg != null)
                _setBotTimerBg.color = _botTurnTimerEnabled ? new Color(0.14f, 0.44f, 0.30f, 0.96f) : new Color(0.16f, 0.18f, 0.26f, 0.94f);

            bool isEn = ArcaneLocale.IsEnglish;
            if (_setLangThBg != null) _setLangThBg.color = !isEn ? new Color(0.84f, 0.62f, 0.18f, 0.96f) : new Color(0.13f, 0.16f, 0.24f, 0.94f);
            if (_setLangEnBg != null) _setLangEnBg.color = isEn ? new Color(0.18f, 0.48f, 0.78f, 0.96f) : new Color(0.13f, 0.16f, 0.24f, 0.94f);

            bool isNight = dayNightController != null && dayNightController.IsNight;
            if (_setDayBg != null)
                _setDayBg.color = !isNight ? new Color(0.84f, 0.60f, 0.16f, 0.96f) : new Color(0.14f, 0.17f, 0.26f, 0.94f);
            if (_setNightBg != null)
                _setNightBg.color = isNight ? new Color(0.20f, 0.38f, 0.72f, 0.96f) : new Color(0.14f, 0.17f, 0.26f, 0.94f);
            if (_setBuildVersionText != null)
                _setBuildVersionText.text = $"Build: {ArcaneLocale.BuildVersionLabel}";
            if (_setModeOnlineBg != null)
                _setModeOnlineBg.color = _isOnlineServerMode ? new Color(0.14f, 0.48f, 0.34f, 0.96f) : new Color(0.13f, 0.16f, 0.24f, 0.94f);
            if (_setModeLocalBg != null)
                _setModeLocalBg.color = !_isOnlineServerMode ? new Color(0.18f, 0.44f, 0.72f, 0.96f) : new Color(0.13f, 0.16f, 0.24f, 0.94f);
        }

        public void SetServerModeVisuals(bool isOnline, string activeEndpoint)
        {
            _isOnlineServerMode = isOnline;
            if (!string.IsNullOrEmpty(activeEndpoint))
                defaultServerUrl = activeEndpoint;
            if (_setServerUrlText != null)
                _setServerUrlText.text = isOnline ? "ออนไลน์ • เล่นกับเพื่อนและใช้บัญชีคลาวด์" : "ออฟไลน์ • เล่นกับบอต เนื้อเรื่อง และบทฝึกสอน";
            ApplyConnectionVisuals();
            RefreshSettingsControls();
        }

        private void ApplyConnectionVisuals()
        {
            if (_headerConnText != null)
            {
                _headerConnText.text = _isConnected
                    ? (_isOnlineServerMode ? $"● เชื่อมต่อแล้ว • {_lastOnlineCount} ออนไลน์" : "● ออฟไลน์ • พร้อมเล่น")
                    : $"○ {(string.IsNullOrEmpty(_lastConnMessage) ? "กำลังเชื่อมต่อ..." : _lastConnMessage)}";
                _headerConnText.color = _isConnected
                    ? new Color(0.42f, 0.96f, 0.58f, 1f)
                    : new Color(1f, 0.76f, 0.36f, 1f);
            }

            if (_headerConnBg != null)
            {
                _headerConnBg.color = _isConnected
                    ? new Color(0.06f, 0.16f, 0.12f, 0.80f)
                    : new Color(0.14f, 0.11f, 0.08f, 0.80f);
            }

            if (_roomButtonLabel) _roomButtonLabel.text = _isOnlineServerMode ? "เปิดห้อง" : "เข้าออนไลน์";
            if (_homeOnlineSubText != null)
            {
                _homeOnlineSubText.text = !_isOnlineServerMode ? "เชื่อมต่อออนไลน์เพื่อเล่นกับเพื่อน" : _isConnected
                    ? $"ออนไลน์ตอนนี้ {_lastOnlineCount} คน • จับคู่หรือสร้างห้อง 6 หลัก"
                    : "จับคู่ด่วนหรือสร้างห้อง 6 หลักกับเพื่อน";
            }

            if (_setServerConnText != null)
            {
                _setServerConnText.text = _isConnected
                    ? (_isOnlineServerMode ? $"● เชื่อมต่อแล้ว ({_lastOnlineCount} ออนไลน์)" : "● พร้อมเล่นในเครื่อง")
                    : $"สถานะ: ○ {_lastConnMessage}";
                _setServerConnText.color = _isConnected
                    ? new Color(0.42f, 0.96f, 0.58f, 1f)
                    : new Color(1f, 0.78f, 0.36f, 1f);
            }

            if (_startBotBtn != null) _startBotBtn.interactable = _isConnected;
            if (_homeTutorialBtn != null) _homeTutorialBtn.interactable = _isConnected;
            if (_pvpQueueBtn != null) _pvpQueueBtn.interactable = _isConnected && _isOnlineServerMode;
            if (_pvpCreateBtn != null) _pvpCreateBtn.interactable = _isConnected && _isOnlineServerMode;
            if (_pvpJoinBtn != null) _pvpJoinBtn.interactable = _isConnected && _isOnlineServerMode;
            RefreshCollectionPracticeButton();
            RefreshPveStartButton();
        }

        private static string NormalizeTab(string tab)
        {
            if (string.IsNullOrEmpty(tab)) return "home";
            string lower = tab.Trim().ToLowerInvariant();
            return lower switch
            {
                "pve" or "story" or "campaign" => "pve",
                "shop" or "packs" or "store" => "shop",
                "decks" or "deck" => "decks",
                "builder" or "edit" => "builder",
                "collection" or "cards" => "collection",
                "settings" or "setting" => "settings",
                "howto" or "how-to" or "guide" => "howto",
                _ => "home"
            };
        }

        private void BuildDeckBuilderPage(RectTransform contentRoot)
        {
            RectTransform page = CreatePageRoot(contentRoot, "builder");

            // Top Header Bar
            RectTransform topBar = UiFactory.CreatePanel(
                page, "BuilderTopBar",
                new Vector2(0f, 1f), new Vector2(1f, 1f), new Vector2(0.5f, 1f),
                Vector2.zero, new Vector2(0f, 66f),
                new Color(0.05f, 0.07f, 0.12f, 0.92f),
                new Color(0.88f, 0.72f, 0.34f, 0.85f), true);

            RectTransform nameRect = UiFactory.CreatePanel(
                topBar, "BuilderNameInput",
                new Vector2(0f, 0.5f), new Vector2(0f, 0.5f), new Vector2(0f, 0.5f),
                new Vector2(18f, 0f), new Vector2(280f, 40f),
                new Color(0.04f, 0.05f, 0.09f, 0.98f),
                new Color(0.56f, 0.65f, 0.80f, 0.78f), true);
            _builderNameInput = nameRect.gameObject.AddComponent<InputField>();
            Text bNameTxt = UiFactory.CreateText(nameRect, "Text", _font, 15, FontStyle.Bold, TextAnchor.MiddleLeft,
                Color.white, "", Vector2.zero, Vector2.one, new Vector2(10f, 2f), new Vector2(-10f, -2f));
            Text bNamePh = UiFactory.CreateText(nameRect, "Ph", _font, 13, FontStyle.Italic, TextAnchor.MiddleLeft,
                new Color(0.55f, 0.60f, 0.70f, 0.85f), "ตั้งชื่อเด็คของฉัน...", Vector2.zero, Vector2.one, new Vector2(10f, 2f), new Vector2(-10f, -2f));
            _builderNameInput.textComponent = bNameTxt;
            _builderNameInput.placeholder = bNamePh;
            _builderNameInput.characterLimit = 40;
            _builderNameInput.onValueChanged.AddListener(val =>
            {
                if (_builderDraft != null)
                {
                    _builderDraft.name = val ?? string.Empty;
                    _builderDraft.nameEn = _builderDraft.name;
                }
            });

            RectTransform countPill = UiFactory.CreatePill(
                topBar, "DeckCountPill",
                new Vector2(0f, 0.5f), new Vector2(0f, 0.5f),
                new Vector2(310f, 0f), new Vector2(126f, 40f),
                new Color(0.24f, 0.18f, 0.08f, 0.96f), new Color(1f, 0.82f, 0.34f, 0.9f), false);
            _builderCountBg = countPill.GetComponent<Image>();
            _builderCountText = UiFactory.CreateText(countPill, "Txt", _font, 16, FontStyle.Bold, TextAnchor.MiddleCenter,
                Color.white, "0 / 40 ใบ", Vector2.zero, Vector2.one, Vector2.zero, Vector2.zero);

            _builderColorsText = UiFactory.CreateFixedText(
                topBar, "Colors", _font, 13, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(0.76f, 0.88f, 0.98f, 1f), "สี: -",
                new Vector2(0f, 0.5f), new Vector2(448f, 0f), new Vector2(210f, 28f));

            _builderValidationText = UiFactory.CreateFixedText(
                topBar, "Validation", _font, 12, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(1f, 0.66f, 0.42f, 1f), "",
                new Vector2(0f, 0.5f), new Vector2(666f, 0f), new Vector2(560f, 34f));

            _builderSaveBtn = UiFactory.CreateButton(
                topBar, "SaveDeckBtn", _font, "✦ บันทึกเด็ค", 14,
                new Vector2(1f, 0.5f), new Vector2(-328f, 0f), new Vector2(146f, 42f),
                new Color(0.16f, 0.54f, 0.34f, 0.98f), Color.white,
                new Color(0.45f, 0.95f, 0.65f, 0.95f), out _, out _);
            _builderSaveBtn.onClick.AddListener(() => { PlayClick(); SaveBuilderDraft(); });

            _builderCopyCodeBtn = UiFactory.CreateButton(
                topBar, "BuilderCopyCodeBtn", _font, "คัดลอกโค้ด", 13,
                new Vector2(1f, 0.5f), new Vector2(-176f, 0f), new Vector2(142f, 42f),
                new Color(0.24f, 0.20f, 0.40f, 0.98f), new Color(0.95f, 0.90f, 1f, 1f),
                new Color(0.74f, 0.58f, 0.98f, 0.9f), out _, out _);
            _builderCopyCodeBtn.onClick.AddListener(() => { PlayClick(); CopyBuilderDraftCode(); });

            Button backDecksBtn = UiFactory.CreateButton(
                topBar, "BackToDecksBtn", _font, "◀ กลับคลังเด็ค", 13,
                new Vector2(1f, 0.5f), new Vector2(-18f, 0f), new Vector2(148f, 42f),
                new Color(0.18f, 0.22f, 0.32f, 0.96f), Color.white,
                new Color(0.60f, 0.70f, 0.85f, 0.7f), out _, out _);
            backDecksBtn.onClick.AddListener(() => { PlayClick(); SetActiveTab("decks"); });

            // Left Picker Panel (Collectible Cards only)
            RectTransform leftPanel = UiFactory.CreatePanel(
                page, "BuilderCardPickerPanel",
                new Vector2(0f, 0f), new Vector2(0f, 1f), new Vector2(0f, 0.5f),
                Vector2.zero, new Vector2(1134f, 0f),
                new Color(0.05f, 0.07f, 0.12f, 0.88f),
                new Color(0.88f, 0.72f, 0.34f, 0.82f), true);
            leftPanel.offsetMin = new Vector2(0f, 0f);
            leftPanel.offsetMax = new Vector2(1134f, -78f);

            UiFactory.CreateFixedText(leftPanel, "Title", _font, 17, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(1f, 0.90f, 0.54f, 1f), "คลิกดูการ์ด • ลากลงเด็ค",
                new Vector2(0f, 1f), new Vector2(18f, -24f), new Vector2(236f, 26f));

            RectTransform bSearchRect = UiFactory.CreatePanel(
                leftPanel, "BuilderSearchInput",
                new Vector2(0f, 1f), new Vector2(0f, 1f), new Vector2(0f, 1f),
                new Vector2(260f, -10f), new Vector2(360f, 32f),
                new Color(0.04f, 0.05f, 0.09f, 0.95f),
                new Color(0.45f, 0.55f, 0.72f, 0.7f), true);
            _builderSearchInput = bSearchRect.gameObject.AddComponent<InputField>();
            Text bsTxt = UiFactory.CreateText(bSearchRect, "Text", _font, 13, FontStyle.Normal, TextAnchor.MiddleLeft,
                Color.white, "", Vector2.zero, Vector2.one, new Vector2(10f, 2f), new Vector2(-10f, -2f));
            Text bsPh = UiFactory.CreateText(bSearchRect, "Placeholder", _font, 12, FontStyle.Italic, TextAnchor.MiddleLeft,
                new Color(0.55f, 0.60f, 0.70f, 0.85f), "ค้นหาการ์ดเพื่อใส่เด็ค...", Vector2.zero, Vector2.one, new Vector2(10f, 2f), new Vector2(-10f, -2f));
            _builderSearchInput.textComponent = bsTxt;
            _builderSearchInput.placeholder = bsPh;
            _builderSearchInput.onValueChanged.AddListener(val =>
            {
                _builderSearchText = val ?? string.Empty;
                _builderPageIndex = 0;
                RefreshBuilderPicker();
            });

            Button bClearBtn = UiFactory.CreateButton(
                leftPanel, "BuilderClearBtn", _font, "ล้างตัวกรอง", 12,
                new Vector2(0f, 1f), new Vector2(630f, -10f), new Vector2(102f, 32f),
                new Color(0.18f, 0.22f, 0.30f, 0.95f), Color.white, null, out _, out _);
            bClearBtn.onClick.AddListener(() =>
            {
                PlayClick();
                _builderColorFilter = "ALL";
                _builderTypeFilter = "ALL";
                _builderRarityFilter = "ALL";
                _builderSearchText = string.Empty;
                _builderPageIndex = 0;
                if (_builderSearchInput != null) _builderSearchInput.text = string.Empty;
                RefreshBuilderPicker();
            });

            _builderMatchCountText = UiFactory.CreateFixedText(leftPanel, "MatchCount", _font, 13, FontStyle.Bold, TextAnchor.MiddleRight,
                new Color(0.76f, 0.88f, 0.98f, 1f), "พบ 0 ใบ",
                new Vector2(1f, 1f), new Vector2(-18f, -24f), new Vector2(220f, 24f));

            for (int i = 0; i < ColorFilterKeys.Length; i++)
            {
                string key = ColorFilterKeys[i];
                Button btn = UiFactory.CreateButton(
                    leftPanel, $"BFilterColor_{key}", _font, ColorFilterLabels[i], 11,
                    new Vector2(0f, 1f), new Vector2(18f + i * 110f, -50f), new Vector2(104f, 28f),
                    new Color(0.11f, 0.14f, 0.21f, 0.95f), Color.white,
                    new Color(0.45f, 0.55f, 0.72f, 0.6f), out Image bg, out _);
                btn.onClick.AddListener(() => { PlayClick(); _builderColorFilter = key; _builderPageIndex = 0; RefreshBuilderPicker(); });
                _builderColorBtnBgs[key] = bg;
            }

            for (int i = 0; i < TypeFilterKeys.Length; i++)
            {
                string key = TypeFilterKeys[i];
                Button btn = UiFactory.CreateButton(
                    leftPanel, $"BFilterType_{key}", _font, TypeFilterLabels[i], 11,
                    new Vector2(0f, 1f), new Vector2(18f + i * 106f, -84f), new Vector2(100f, 26f),
                    new Color(0.11f, 0.14f, 0.21f, 0.95f), Color.white,
                    new Color(0.45f, 0.55f, 0.72f, 0.6f), out Image bg, out _);
                btn.onClick.AddListener(() => { PlayClick(); _builderTypeFilter = key; _builderPageIndex = 0; RefreshBuilderPicker(); });
                _builderTypeBtnBgs[key] = bg;
            }

            for (int i = 0; i < RarityFilterKeys.Length; i++)
            {
                string key = RarityFilterKeys[i];
                Button btn = UiFactory.CreateButton(
                    leftPanel, $"BFilterRarity_{key}", _font, RarityFilterLabels[i], 11,
                    new Vector2(0f, 1f), new Vector2(566f + i * 110f, -84f), new Vector2(104f, 26f),
                    new Color(0.11f, 0.14f, 0.21f, 0.95f), Color.white,
                    new Color(0.65f, 0.55f, 0.35f, 0.6f), out Image bg, out _);
                btn.onClick.AddListener(() => { PlayClick(); _builderRarityFilter = key; _builderPageIndex = 0; RefreshBuilderPicker(); });
                _builderRarityBtnBgs[key] = bg;
            }

            float bCellW = 264f;
            float bCellH = 222f;
            float bGapX = 14f;
            float bGapY = 12f;
            for (int i = 0; i < BuilderPageSize; i++)
            {
                int row = i / BuilderCols;
                int col = i % BuilderCols;
                Vector2 pos = new Vector2(20f + col * (bCellW + bGapX), -122f - row * (bCellH + bGapY));
                _builderSlots[i] = CreateBuilderSlot(leftPanel, i, pos, new Vector2(bCellW, bCellH));
            }

            _builderPrevBtn = UiFactory.CreateButton(
                leftPanel, "BuilderPrevBtn", _font, "◀ ก่อนหน้า", 13,
                new Vector2(0.5f, 0f), new Vector2(-150f, 14f), new Vector2(138f, 36f),
                new Color(0.16f, 0.20f, 0.30f, 0.96f), Color.white,
                new Color(0.75f, 0.62f, 0.34f, 0.75f), out _, out _);
            _builderPrevBtn.onClick.AddListener(() =>
            {
                PlayClick();
                if (_builderPageIndex > 0) { _builderPageIndex--; RefreshBuilderPicker(); }
            });

            _builderPageText = UiFactory.CreateFixedText(
                leftPanel, "BuilderPageLabel", _font, 14, FontStyle.Bold, TextAnchor.MiddleCenter,
                new Color(1f, 0.90f, 0.54f, 1f), "หน้า 1 / 1",
                new Vector2(0.5f, 0f), new Vector2(0f, 32f), new Vector2(160f, 30f));

            _builderNextBtn = UiFactory.CreateButton(
                leftPanel, "BuilderNextBtn", _font, "ถัดไป ▶", 13,
                new Vector2(0.5f, 0f), new Vector2(150f, 14f), new Vector2(138f, 36f),
                new Color(0.16f, 0.20f, 0.30f, 0.96f), Color.white,
                new Color(0.75f, 0.62f, 0.34f, 0.75f), out _, out _);
            _builderNextBtn.onClick.AddListener(() =>
            {
                PlayClick();
                int totalPages = Mathf.Max(1, Mathf.CeilToInt(_builderFilteredCards.Count / (float)BuilderPageSize));
                if (_builderPageIndex < totalPages - 1) { _builderPageIndex++; RefreshBuilderPicker(); }
            });

            // Right Draft Panel: Mini Mana Curve + Draft Card List (+/-)
            RectTransform rightPanel = UiFactory.CreatePanel(
                page, "BuilderDraftPanel",
                new Vector2(0f, 0f), new Vector2(1f, 1f), new Vector2(0f, 0.5f),
                Vector2.zero, Vector2.zero,
                new Color(0.05f, 0.07f, 0.12f, 0.88f),
                new Color(0.88f, 0.72f, 0.34f, 0.82f), true);
            rightPanel.offsetMin = new Vector2(1152f, 0f);
            rightPanel.offsetMax = new Vector2(0f, -78f);

            UiFactory.CreateFixedText(rightPanel, "DraftTitle", _font, 16, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(1f, 0.90f, 0.54f, 1f), "ลากการ์ดมาวางที่นี่  •  ปรับจำนวน +/−",
                new Vector2(0f, 1f), new Vector2(18f, -22f), new Vector2(360f, 24f));

            float mcLeft = 18f;
            float mcW = 528f;
            float mcColW = mcW / 8f;
            for (int i = 0; i < 8; i++)
            {
                float cx = mcLeft + i * mcColW + mcColW * 0.5f;
                _builderCurveCounts[i] = UiFactory.CreateFixedText(
                    rightPanel, $"BMC_Cnt_{i}", _font, 11, FontStyle.Bold, TextAnchor.MiddleCenter,
                    new Color(0.62f, 0.88f, 1f, 1f), "0",
                    new Vector2(0f, 1f), new Vector2(cx - 16f, -52f), new Vector2(32f, 18f));

                RectTransform track = UiFactory.CreatePanel(
                    rightPanel, $"BMC_Track_{i}",
                    new Vector2(0f, 1f), new Vector2(0f, 1f), new Vector2(0.5f, 1f),
                    new Vector2(cx, -64f), new Vector2(mcColW - 14f, 56f),
                    new Color(0.03f, 0.04f, 0.08f, 0.82f),
                    new Color(0.32f, 0.42f, 0.58f, 0.4f), false);

                RectTransform fill = UiFactory.CreatePanel(
                    track, "Fill",
                    new Vector2(0.12f, 0f), new Vector2(0.88f, 0f), new Vector2(0.5f, 0f),
                    Vector2.zero, Vector2.zero,
                    new Color(0.24f, 0.70f, 0.98f, 0.95f), null, false);
                _builderCurveBars[i] = fill;

                UiFactory.CreateFixedText(
                    rightPanel, $"BMC_Lbl_{i}", _font, 11, FontStyle.Bold, TextAnchor.MiddleCenter,
                    new Color(0.95f, 0.80f, 0.42f, 1f), i == 7 ? "7+" : i.ToString(),
                    new Vector2(0f, 1f), new Vector2(cx - 16f, -132f), new Vector2(32f, 18f));
            }

            _draftDrop = rightPanel;
            _builderListContent = CreateScrollableContent(
                rightPanel, "BuilderCardsScroll",
                new Vector2(0.03f, 0.02f), new Vector2(0.97f, 0.80f));
        }

        private BuilderPickerSlotItem CreateBuilderSlot(Transform parent, int index, Vector2 anchoredPos, Vector2 size)
        {
            RectTransform card = UiFactory.CreatePanel(
                parent, $"BuilderSlot_{index}",
                new Vector2(0f, 1f), new Vector2(0f, 1f), new Vector2(0f, 1f),
                anchoredPos, size,
                new Color(0.08f, 0.10f, 0.15f, 0.96f),
                new Color(0.55f, 0.62f, 0.76f, 0.75f), true);

            var face = new PaintedCardFace(card, _font);
            RectTransform copyPill = UiFactory.CreatePill(
                card, "CopyBadge", new Vector2(1f, 1f), new Vector2(1f, 1f),
                new Vector2(-15f, -42f), new Vector2(48f, 21f),
                new Color(0.08f, 0.12f, 0.20f, 0.95f), new Color(0.90f, 0.74f, 0.34f, 0.85f), false);
            Text copyTxt = UiFactory.CreateText(copyPill, "Val", _font, 12, FontStyle.Bold, TextAnchor.MiddleCenter,
                Color.white, "0/4", Vector2.zero, Vector2.one, Vector2.zero, Vector2.zero);

            Button btn = card.gameObject.AddComponent<Button>();
            btn.targetGraphic = card.GetComponent<Image>();

            var slot = new BuilderPickerSlotItem
            {
                Root = card.gameObject,
                Btn = btn,
                BgImg = card.GetComponent<Image>(),
                Rim = card.GetComponent<Outline>(),
                Face = face,
                CopyCountText = copyTxt,
                CopyCountBg = copyPill.GetComponent<Image>(),
            };

            btn.onClick.AddListener(() =>
            {
                if (string.IsNullOrEmpty(slot.CardId)) return;
                PlayClick();
                InspectBuilderCard(slot.CardId);
            });

            WireBuilderDrag(slot);
            return slot;
        }

        private void BuildDeckCodeModal(RectTransform root)
        {
            RectTransform scrim = UiFactory.CreatePanel(
                root, "DeckCodeModalBackdrop",
                Vector2.zero, Vector2.one, new Vector2(0.5f, 0.5f),
                Vector2.zero, Vector2.zero,
                new Color(0.02f, 0.03f, 0.06f, 0.72f), null, true);
            _deckCodeModalRoot = scrim.gameObject;

            RectTransform modal = UiFactory.CreatePanel(
                scrim, "DeckCodeModalCard",
                new Vector2(0.5f, 0.5f), new Vector2(0.5f, 0.5f), new Vector2(0.5f, 0.5f),
                Vector2.zero, new Vector2(720f, 430f),
                new Color(0.06f, 0.08f, 0.14f, 0.97f),
                new Color(0.88f, 0.72f, 0.34f, 0.95f), true);

            UiFactory.CreateFixedText(modal, "Title", _font, 20, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(1f, 0.92f, 0.56f, 1f), "✦ โค้ดเด็ค (ARCANE1 — ใช้ร่วมกับเว็บได้ 100%)",
                new Vector2(0f, 1f), new Vector2(24f, -32f), new Vector2(600f, 32f));

            Button closeBtn = UiFactory.CreateButton(
                modal, "CloseCodeModalBtn", _font, "✕", 16,
                new Vector2(1f, 1f), new Vector2(-18f, -16f), new Vector2(36f, 36f),
                new Color(0.32f, 0.12f, 0.15f, 0.95f), Color.white,
                new Color(0.85f, 0.40f, 0.42f, 0.7f), out _, out _);
            closeBtn.onClick.AddListener(() => { PlayClick(); _deckCodeModalRoot.SetActive(false); });

            UiFactory.CreateFixedText(modal, "Hint", _font, 13, FontStyle.Normal, TextAnchor.MiddleLeft,
                new Color(0.76f, 0.85f, 0.96f, 0.92f),
                "คัดลอกโค้ดเด็คไปวางบนเว็บ หรือนำโค้ด ARCANE1: จากเว็บมาวางแล้วกดนำเข้าเป็นเด็คของฉัน",
                new Vector2(0f, 1f), new Vector2(24f, -66f), new Vector2(660f, 24f));

            RectTransform inpRect = UiFactory.CreatePanel(
                modal, "DeckCodeInput",
                new Vector2(0.5f, 1f), new Vector2(0.5f, 1f), new Vector2(0.5f, 1f),
                new Vector2(0f, -96f), new Vector2(672f, 152f),
                new Color(0.04f, 0.05f, 0.09f, 0.98f),
                new Color(0.54f, 0.64f, 0.80f, 0.78f), true);
            _deckCodeInput = inpRect.gameObject.AddComponent<InputField>();
            _deckCodeInput.lineType = InputField.LineType.MultiLineNewline;
            Text codeTxt = UiFactory.CreateText(inpRect, "Text", _font, 12, FontStyle.Normal, TextAnchor.UpperLeft,
                new Color(0.90f, 0.96f, 1f, 1f), "", Vector2.zero, Vector2.one, new Vector2(12f, 10f), new Vector2(-12f, -10f));
            codeTxt.horizontalOverflow = HorizontalWrapMode.Wrap;
            Text codePh = UiFactory.CreateText(inpRect, "Ph", _font, 12, FontStyle.Italic, TextAnchor.UpperLeft,
                new Color(0.55f, 0.60f, 0.70f, 0.85f), "วางโค้ด ARCANE1:... ที่นี่", Vector2.zero, Vector2.one, new Vector2(12f, 10f), new Vector2(-12f, -10f));
            _deckCodeInput.textComponent = codeTxt;
            _deckCodeInput.placeholder = codePh;
            _deckCodeInput.characterLimit = DeckCodeCodec.MaxDeckCodeLength;

            Button copyCurrentBtn = UiFactory.CreateButton(
                modal, "CopyCurCodeBtn", _font, "คัดลอกโค้ดเด็คปัจจุบัน", 13,
                new Vector2(0.5f, 0f), new Vector2(-224f, 92f), new Vector2(214f, 42f),
                new Color(0.18f, 0.44f, 0.74f, 0.96f), Color.white,
                new Color(0.52f, 0.86f, 1f, 0.85f), out _, out _);
            copyCurrentBtn.onClick.AddListener(() =>
            {
                PlayClick();
                if (_allDecks.Count == 0) return;
                EngineDeckPreset cur = _allDecks[Mathf.Clamp(_selectedPlayerDeckIndex, 0, _allDecks.Count - 1)];
                string title = !string.IsNullOrEmpty(cur.name) ? cur.name : cur.nameEn;
                string code = DeckCodeCodec.Encode(title, cur.cardIds);
                if (_deckCodeInput != null) _deckCodeInput.text = code;
                GUIUtility.systemCopyBuffer = code;
                if (_deckCodeStatusText != null)
                {
                    _deckCodeStatusText.color = new Color(0.45f, 0.96f, 0.58f, 1f);
                    _deckCodeStatusText.text = $"★ คัดลอกโค้ด \"{title}\" ลงคลิปบอร์ดแล้ว ({code.Length} ตัวอักษร)";
                }
            });

            Button pasteBtn = UiFactory.CreateButton(
                modal, "PasteCodeBtn", _font, "วางจากคลิปบอร์ด", 13,
                new Vector2(0.5f, 0f), new Vector2(0f, 92f), new Vector2(198f, 42f),
                new Color(0.18f, 0.24f, 0.36f, 0.96f), Color.white,
                new Color(0.58f, 0.72f, 0.92f, 0.8f), out _, out _);
            pasteBtn.onClick.AddListener(() =>
            {
                PlayClick();
                if (_deckCodeInput != null) _deckCodeInput.text = GUIUtility.systemCopyBuffer ?? string.Empty;
            });

            Button importBtn = UiFactory.CreateButton(
                modal, "ImportCodeBtn", _font, "▶ นำเข้าเป็นเด็คของฉัน", 14,
                new Vector2(0.5f, 0f), new Vector2(224f, 92f), new Vector2(214f, 42f),
                new Color(0.16f, 0.54f, 0.34f, 0.98f), Color.white,
                new Color(0.45f, 0.96f, 0.65f, 0.9f), out _, out _);
            importBtn.onClick.AddListener(() => { PlayClick(); ImportDeckFromCodeInput(); });

            _deckCodeStatusText = UiFactory.CreateFixedText(
                modal, "CodeStatus", _font, 13, FontStyle.Bold, TextAnchor.MiddleCenter,
                new Color(0.95f, 0.88f, 0.56f, 1f), "",
                new Vector2(0.5f, 0f), new Vector2(0f, 42f), new Vector2(672f, 36f));

            _deckCodeModalRoot.SetActive(false);
        }

        private void StartNewBuilderDraft(EngineDeckPreset sourceDeck)
        {
            if (sourceDeck == null)
            {
                _builderDraft = CustomDeckStorage.CreateEmptyDraft("เด็คของฉัน");
            }
            else if (sourceDeck.isCustom)
            {
                _builderDraft = new EngineDeckPreset
                {
                    id = sourceDeck.id,
                    name = sourceDeck.name,
                    nameEn = sourceDeck.nameEn,
                    description = sourceDeck.description,
                    descriptionEn = sourceDeck.descriptionEn,
                    color = sourceDeck.color,
                    colors = sourceDeck.colors != null ? new List<string>(sourceDeck.colors) : new List<string>(),
                    accentColor = sourceDeck.accentColor,
                    isCustom = true,
                    cardIds = sourceDeck.cardIds != null ? new List<string>(sourceDeck.cardIds) : new List<string>()
                };
            }
            else
            {
                _builderDraft = CustomDeckStorage.CreateCloneFromPreset(sourceDeck);
            }
            _builderPageIndex = 0;
        }

        private void RefreshBuilderPage()
        {
            if (_builderDraft == null)
                StartNewBuilderDraft(null);
            if (_builderNameInput != null && _builderNameInput.text != _builderDraft.name)
                _builderNameInput.text = _builderDraft.name ?? string.Empty;

            RefreshBuilderDraftSummaryAndList();
            RefreshBuilderPicker();
        }

        private void RefreshBuilderPicker()
        {
            foreach (var kv in _builderColorBtnBgs) ApplyFilterColor(kv.Value, kv.Key == _builderColorFilter);
            foreach (var kv in _builderTypeBtnBgs) ApplyFilterColor(kv.Value, kv.Key == _builderTypeFilter);
            foreach (var kv in _builderRarityBtnBgs) ApplyFilterColor(kv.Value, kv.Key == _builderRarityFilter);

            var counts = CountDraftCards();

            IReadOnlyList<EngineCardDefinition> all = StreamingCardCatalog.GetAllCards();
            _builderFilteredCards.Clear();
            string query = (_builderSearchText ?? string.Empty).Trim();

            for (int i = 0; i < all.Count; i++)
            {
                EngineCardDefinition c = all[i];
                if (c == null || !c.collectible || c.retired) continue;
                if (!MatchesColorFilter(c, _builderColorFilter)) continue;
                if (_builderTypeFilter != "ALL" && !string.Equals(c.type, _builderTypeFilter, StringComparison.OrdinalIgnoreCase)) continue;
                if (_builderRarityFilter != "ALL" && !string.Equals(c.rarity, _builderRarityFilter, StringComparison.OrdinalIgnoreCase)) continue;

                if (query.Length > 0)
                {
                    bool hit =
                        (!string.IsNullOrEmpty(c.name) && c.name.IndexOf(query, StringComparison.OrdinalIgnoreCase) >= 0) ||
                        (!string.IsNullOrEmpty(c.nameEn) && c.nameEn.IndexOf(query, StringComparison.OrdinalIgnoreCase) >= 0) ||
                        (!string.IsNullOrEmpty(c.description) && c.description.IndexOf(query, StringComparison.OrdinalIgnoreCase) >= 0);
                    if (!hit) continue;
                }

                _builderFilteredCards.Add(c);
            }

            int totalPages = Mathf.Max(1, Mathf.CeilToInt(_builderFilteredCards.Count / (float)BuilderPageSize));
            _builderPageIndex = Mathf.Clamp(_builderPageIndex, 0, totalPages - 1);

            if (_builderMatchCountText != null)
                _builderMatchCountText.text = $"การ์ดสะสม {_builderFilteredCards.Count} ใบ";
            if (_builderPageText != null)
                _builderPageText.text = $"หน้า {_builderPageIndex + 1} / {totalPages}";
            if (_builderPrevBtn != null) _builderPrevBtn.interactable = _builderPageIndex > 0;
            if (_builderNextBtn != null) _builderNextBtn.interactable = _builderPageIndex < totalPages - 1;

            int startIdx = _builderPageIndex * BuilderPageSize;
            for (int s = 0; s < BuilderPageSize; s++)
            {
                BuilderPickerSlotItem slot = _builderSlots[s];
                if (slot == null) continue;

                int dataIdx = startIdx + s;
                if (dataIdx >= _builderFilteredCards.Count)
                {
                    slot.CardId = null;
                    slot.Face.ClearArt();
                    slot.Root.SetActive(false);
                    continue;
                }

                EngineCardDefinition def = _builderFilteredCards[dataIdx];
                slot.Root.SetActive(true);
                slot.CardId = def.id;

                slot.Face.Bind(def);

                counts.TryGetValue(def.id, out int qty);
                int cap = DeckCodeCodec.MaxCopiesForRarity(def.rarity);

                if (slot.CopyCountText != null) slot.CopyCountText.text = $"{qty}/{cap}";
                if (slot.CopyCountBg != null)
                {
                    slot.CopyCountBg.color = qty >= cap
                        ? new Color(0.45f, 0.16f, 0.14f, 0.96f)
                        : (qty > 0 ? new Color(0.14f, 0.42f, 0.26f, 0.96f) : new Color(0.08f, 0.12f, 0.20f, 0.92f));
                }
                if (slot.BgImg != null)
                    slot.BgImg.color = qty > 0 ? new Color(0.14f, 0.17f, 0.14f, 0.96f) : new Color(0.08f, 0.10f, 0.15f, 0.96f);
                if (slot.Rim != null)
                    slot.Rim.effectColor = def.GetRarityColor();
                if (slot.Btn != null)
                    slot.Btn.interactable = true;


            }
        }

        private void RefreshBuilderDraftSummaryAndList()
        {
            if (_builderDraft == null) return;
            CustomDeckValidationResult val = DeckCodeCodec.ValidateCustomDeck(_builderDraft.cardIds);
            int total = _builderDraft.cardIds.Count;

            if (_builderCountText != null)
                _builderCountText.text = $"{total} / {DeckCodeCodec.RequiredDeckSize} ใบ";
            if (_builderCountBg != null)
                _builderCountBg.color = val.Valid
                    ? new Color(0.14f, 0.46f, 0.28f, 0.96f)
                    : (total > DeckCodeCodec.RequiredDeckSize ? new Color(0.56f, 0.16f, 0.16f, 0.96f) : new Color(0.24f, 0.18f, 0.08f, 0.96f));

            if (_builderColorsText != null)
                _builderColorsText.text = val.Colors.Count > 0 ? $"สี: {string.Join(" / ", val.Colors)}" : "สี: -";

            if (_builderValidationText != null)
            {
                _builderValidationText.text = val.Valid
                    ? "★ เด็คถูกต้องตามกติกา พร้อมบันทึกและลงสนาม!"
                    : (val.Errors.Count > 0 ? val.Errors[0] : string.Empty);
                _builderValidationText.color = val.Valid
                    ? new Color(0.45f, 0.96f, 0.58f, 1f)
                    : new Color(1f, 0.68f, 0.40f, 1f);
            }

            if (_builderSaveBtn != null) _builderSaveBtn.interactable = val.Valid;
            if (_builderCopyCodeBtn != null) _builderCopyCodeBtn.interactable = val.Valid;

            var counts = CountDraftCards();
            var buckets = new int[8];
            var entries = new List<KeyValuePair<EngineCardDefinition, int>>();

            foreach (var kv in counts)
            {
                EngineCardDefinition def = StreamingCardCatalog.GetCard(kv.Key);
                if (def == null) continue;
                entries.Add(new KeyValuePair<EngineCardDefinition, int>(def, kv.Value));
                buckets[Mathf.Clamp(def.cost, 0, 7)] += kv.Value;
            }
            entries.Sort((a, b) =>
            {
                int cmp = a.Key.cost.CompareTo(b.Key.cost);
                return cmp != 0 ? cmp : string.Compare(a.Key.name, b.Key.name, StringComparison.OrdinalIgnoreCase);
            });

            int maxB = 1;
            for (int i = 0; i < 8; i++)
                if (buckets[i] > maxB) maxB = buckets[i];
            for (int i = 0; i < 8; i++)
            {
                if (_builderCurveCounts[i] != null)
                    _builderCurveCounts[i].text = buckets[i].ToString();
                if (_builderCurveBars[i] != null)
                {
                    float frac = buckets[i] == 0 ? 0.04f : Mathf.Max(0.14f, buckets[i] / (float)maxB);
                    _builderCurveBars[i].anchorMax = new Vector2(0.88f, frac);
                    _builderCurveBars[i].sizeDelta = Vector2.zero;
                }
            }

            ClearGameObjects(_builderListRows);
            if (_builderListContent != null)
            {
                const float rowH = 44f;
                const float gap = 4f;
                for (int i = 0; i < entries.Count; i++)
                {
                    EngineCardDefinition card = entries[i].Key;
                    int qty = entries[i].Value;
                    int cap = DeckCodeCodec.MaxCopiesForRarity(card.rarity);

                    RectTransform row = UiFactory.CreatePanel(
                        _builderListContent, $"DraftRow_{card.id}",
                        new Vector2(0f, 1f), new Vector2(1f, 1f), new Vector2(0.5f, 1f),
                        new Vector2(0f, -i * (rowH + gap)), new Vector2(0f, rowH),
                        card.IsLegendary ? new Color(0.16f, 0.12f, 0.06f, 0.92f) : new Color(0.08f, 0.10f, 0.16f, 0.92f),
                        new Color(0.45f, 0.54f, 0.68f, 0.45f), true);
                    _builderListRows.Add(row.gameObject);

                    RectTransform costPill = UiFactory.CreatePanel(
                        row, "Cost", new Vector2(0f, 0.5f), new Vector2(0f, 0.5f), new Vector2(0f, 0.5f),
                        new Vector2(8f, 0f), new Vector2(26f, 26f),
                        card.GetAccentColor() * 0.45f + new Color(0.05f, 0.06f, 0.10f, 0.95f),
                        card.GetAccentColor(), false);
                    costPill.GetComponent<Image>().sprite = FantasyUiArt.CircleSprite;
                    costPill.GetComponent<Image>().type = Image.Type.Simple;
                    UiFactory.CreateText(costPill, "Val", _font, 12, FontStyle.Bold, TextAnchor.MiddleCenter,
                        Color.white, card.cost.ToString(), Vector2.zero, Vector2.one, Vector2.zero, Vector2.zero);

                    string cname = !string.IsNullOrEmpty(card.name) ? card.name : card.nameEn;
                    UiFactory.CreateText(row, "Name", _font, 13, FontStyle.Bold, TextAnchor.MiddleLeft,
                        card.IsLegendary ? new Color(1f, 0.88f, 0.48f, 1f) : Color.white,
                        cname, new Vector2(0f, 0f), new Vector2(0.68f, 1f), new Vector2(42f, 0f), Vector2.zero);

                    Button minusBtn = UiFactory.CreateButton(
                        row, "Minus", _font, "-", 16,
                        new Vector2(1f, 0.5f), new Vector2(-88f, 0f), new Vector2(30f, 30f),
                        new Color(0.36f, 0.14f, 0.16f, 0.96f), Color.white, null, out _, out _);
                    string cid = card.id;
                    minusBtn.onClick.AddListener(() => { PlayClick(); RemoveOneCardFromBuilder(cid); });

                    UiFactory.CreateFixedText(row, "Qty", _font, 14, FontStyle.Bold, TextAnchor.MiddleCenter,
                        new Color(1f, 0.88f, 0.44f, 1f), $"x{qty}",
                        new Vector2(1f, 0.5f), new Vector2(-64f, 0f), new Vector2(36f, 26f));

                    Button plusBtn = UiFactory.CreateButton(
                        row, "Plus", _font, "+", 16,
                        new Vector2(1f, 0.5f), new Vector2(-12f, 0f), new Vector2(30f, 30f),
                        new Color(0.14f, 0.38f, 0.24f, 0.96f), Color.white, null, out _, out _);
                    plusBtn.interactable = qty < cap && total < DeckCodeCodec.RequiredDeckSize;
                    plusBtn.onClick.AddListener(() => { PlayClick(); TryAddCardToBuilder(cid); });
                }

                _builderListContent.sizeDelta = new Vector2(0f, Mathf.Max(100f, entries.Count * (rowH + gap)));
            }
        }

        private Dictionary<string, int> CountDraftCards()
        {
            var counts = new Dictionary<string, int>(StringComparer.Ordinal);
            if (_builderDraft?.cardIds == null) return counts;
            for (int i = 0; i < _builderDraft.cardIds.Count; i++)
            {
                string cid = _builderDraft.cardIds[i];
                counts.TryGetValue(cid, out int prev);
                counts[cid] = prev + 1;
            }
            return counts;
        }

        private RectTransform _draftDrop, _dragFace, _inspect;
        private string _dragId;
        private Color _draftBase;
        private bool _draggingDeck;

        private void ClearBuilderOverlay()
        {
            if (_inspect) { _inspect.gameObject.SetActive(false); Destroy(_inspect.gameObject); }
            _inspect = null;
            if (_dragFace) Destroy(_dragFace.gameObject);
            _dragFace = null;
            _dragId = null;
            if (_draftDrop && _draggingDeck) _draftDrop.GetComponent<Image>().color = _draftBase;
            _draggingDeck = false;
        }

        private string BuilderLimit(EngineCardDefinition def, out int copies, out int cap)
        {
            copies = 0;
            cap = DeckCodeCodec.MaxCopiesForRarity(def.rarity);
            if (_builderDraft == null || !def.collectible || def.retired) return "เพิ่มไม่ได้";
            CountDraftCards().TryGetValue(def.id, out copies);
            if (_builderDraft.cardIds.Count >= DeckCodeCodec.RequiredDeckSize) return "เด็คเต็มแล้ว";
            return copies >= cap ? "ครบจำนวนแล้ว" : null;
        }

        private void InspectBuilderCard(string id)
        {
            var def = StreamingCardCatalog.GetCard(id);
            if (def == null || _builderDraft == null) return;
            ClearBuilderOverlay();
            var c = new Vector2(.5f, .5f);
            var gold = new Color(1f,.83f,.45f);
            var ink = new Color(.045f,.065f,.12f);
            _inspect = UiFactory.CreatePanel(_root.transform, "InspectBackdrop", Vector2.zero,
                Vector2.one,c,Vector2.zero,Vector2.zero,new Color(.01f,.02f,.05f,.8f),null,true);
            _inspect.gameObject.AddComponent<Button>().onClick.AddListener(ClearBuilderOverlay);
            var body = UiFactory.CreatePanel(_inspect,"InspectCard",c,c,c,Vector2.zero,
                new Vector2(920,666),ink,gold,true);
            // Keep clicks inside the panel from reaching the backdrop.
            body.gameObject.AddComponent<EventTrigger>();
            BuildCardPreviewWidget(body,"LargeCard",new Vector2(-219,0),new Vector2(412,608)).Bind(def);
            var title = UiFactory.CreateFixedText(body,"Name",_font,26,FontStyle.Bold,
                TextAnchor.MiddleCenter,gold,ArcaneLocale.GetCardName(def),c,new Vector2(218,254),new Vector2(408,86));
            title.resizeTextForBestFit = true;
            title.resizeTextMinSize = 15;
            title.resizeTextMaxSize = 26;
            string limit = BuilderLimit(def,out int qty,out int cap);
            UiFactory.CreateFixedText(body,"Copies",_font,17,FontStyle.Bold,TextAnchor.MiddleCenter,
                Color.white,$"มานา {def.cost}     •     ในเด็ค {qty}/{cap} ใบ",c,new Vector2(218,180),new Vector2(402,42));
            var details = CreateScrollableContent(body,"Rules",new Vector2(.53f,.29f),new Vector2(.95f,.71f));
            var rules = UiFactory.CreateText(details,"Description",_font,20,FontStyle.Normal,
                TextAnchor.UpperLeft,Color.white,ArcaneLocale.GetCardDescription(def) ?? "",
                Vector2.zero,Vector2.one,Vector2.zero,Vector2.zero);
            rules.horizontalOverflow = HorizontalWrapMode.Wrap;
            rules.verticalOverflow = VerticalWrapMode.Overflow;
            rules.resizeTextForBestFit = false;
            Canvas.ForceUpdateCanvases();
            details.sizeDelta = new Vector2(0,Mathf.Ceil(rules.preferredHeight)+8);
            var add = UiFactory.CreateButton(body,"AddCard",_font,limit ?? "เพิ่มลงเด็ค",20,c,
                new Vector2(218,-190),new Vector2(374,62),gold,ink,gold,out _,out _);
            add.interactable = limit == null;
            add.onClick.AddListener(() => { PlayClick(); ClearBuilderOverlay(); TryAddCardToBuilder(id); });
            var close = UiFactory.CreateButton(body,"Close",_font,"กลับไปจัดเด็ค",16,c,
                new Vector2(218,-265),new Vector2(374,48),ink,Color.white,gold,out _,out _);
            close.onClick.AddListener(ClearBuilderOverlay);
        }

        private bool OverDraft(PointerEventData e)
        {
            var hit = e.pointerCurrentRaycast.gameObject;
            return hit && hit.transform.IsChildOf(_draftDrop);
        }

        private void WireBuilderDrag(BuilderPickerSlotItem slot)
        {
            var events = slot.Root.AddComponent<EventTrigger>();
            void Listen(EventTriggerType kind, Action<PointerEventData> action)
            {
                var entry = new EventTrigger.Entry { eventID = kind };
                entry.callback.AddListener(data => action((PointerEventData)data));
                events.triggers.Add(entry);
            }
            Listen(EventTriggerType.BeginDrag, e =>
            {
                e.eligibleForClick = false;
                if (e.button != PointerEventData.InputButton.Left || _dragFace || _inspect) return;
                var def = StreamingCardCatalog.GetCard(slot.CardId);
                if (def == null || BuilderLimit(def,out _,out _) != null) return;
                _dragId = slot.CardId;
                _draftBase = _draftDrop.GetComponent<Image>().color;
                _draggingDeck = true;
                var c = new Vector2(.5f,.5f);
                _dragFace = UiFactory.CreatePanel(_root.transform,"DraggingCard",c,c,c,
                    Vector2.zero,new Vector2(156,230),Color.clear,null,false);
                _dragFace.gameObject.AddComponent<CanvasGroup>().blocksRaycasts = false;
                new PaintedCardFace(_dragFace,_font).Bind(def);
            });
            Listen(EventTriggerType.Drag, e =>
            {
                if (!_dragFace || e.button != PointerEventData.InputButton.Left) return;
                e.eligibleForClick = false;
                if (RectTransformUtility.ScreenPointToWorldPointInRectangle(
                    (RectTransform)_root.transform,e.position,e.pressEventCamera,out var world))
                    _dragFace.position = world;
                _draftDrop.GetComponent<Image>().color = OverDraft(e)
                    ? new Color(.15f,.39f,.32f) : _draftBase;
            });
            Listen(EventTriggerType.EndDrag, e =>
            {
                if (!_dragFace || e.button != PointerEventData.InputButton.Left) return;
                string id = _dragId;
                bool accepted = OverDraft(e);
                ClearBuilderOverlay();
                if (accepted) { PlayClick(); TryAddCardToBuilder(id); }
            });
        }

        private void TryAddCardToBuilder(string cardId)
        {
            if (string.IsNullOrEmpty(cardId)) return;
            var def = StreamingCardCatalog.GetCard(cardId);
            if (def == null || BuilderLimit(def,out _,out _) != null) return;

            _builderDraft.cardIds.Add(cardId);
            RefreshBuilderDraftSummaryAndList();
            RefreshBuilderPicker();
        }

        private void RemoveOneCardFromBuilder(string cardId)
        {
            if (_builderDraft == null || string.IsNullOrEmpty(cardId)) return;
            int idx = _builderDraft.cardIds.LastIndexOf(cardId);
            if (idx < 0) return;
            _builderDraft.cardIds.RemoveAt(idx);
            RefreshBuilderDraftSummaryAndList();
            RefreshBuilderPicker();
        }

        private void SaveBuilderDraft()
        {
            if (_builderDraft == null) return;
            if (_builderNameInput != null)
            {
                _builderDraft.name = _builderNameInput.text;
                _builderDraft.nameEn = _builderDraft.name;
            }
            CustomDeckValidationResult val = DeckCodeCodec.ValidateCustomDeck(_builderDraft.cardIds);
            if (!val.Valid) return;

            EngineDeckPreset saved = CustomDeckStorage.SaveDeck(_builderDraft);
            FindAnyObjectByType<FirebaseAuthService>(FindObjectsInactive.Include)?.SaveDeckToCloud(saved);
            ReloadAllDecksAndRefresh(saved.id);
            _deckGroup = "CUSTOM";
            SetActiveTab("decks");
        }

        private void CopyBuilderDraftCode()
        {
            if (_builderDraft == null) return;
            string name = _builderNameInput != null ? _builderNameInput.text : _builderDraft.name;
            string code = DeckCodeCodec.Encode(name, _builderDraft.cardIds);
            GUIUtility.systemCopyBuffer = code;
            if (_builderValidationText != null)
            {
                _builderValidationText.color = new Color(0.54f, 0.92f, 1f, 1f);
                _builderValidationText.text = $"★ คัดลอกโค้ด ARCANE1 ลงคลิปบอร์ดแล้ว ({code.Length} ตัวอักษร)";
            }
        }

        private void DeleteSelectedCustomDeck()
        {
            if (_allDecks.Count == 0) return;
            EngineDeckPreset cur = _allDecks[Mathf.Clamp(_selectedPlayerDeckIndex, 0, _allDecks.Count - 1)];
            if (!cur.isCustom) return;
            CustomDeckStorage.DeleteDeck(cur.id);
            FindAnyObjectByType<FirebaseAuthService>(FindObjectsInactive.Include)?.DeleteDeckFromCloud(cur.id);
            ReloadAllDecksAndRefresh("white_deck");
        }

        private void OpenDeckCodeModal()
        {
            if (_deckCodeModalRoot == null) return;
            _deckCodeModalRoot.SetActive(true);
            if (_allDecks.Count > 0 && _deckCodeInput != null)
            {
                EngineDeckPreset cur = _allDecks[Mathf.Clamp(_selectedPlayerDeckIndex, 0, _allDecks.Count - 1)];
                string title = !string.IsNullOrEmpty(cur.name) ? cur.name : cur.nameEn;
                _deckCodeInput.text = DeckCodeCodec.Encode(title, cur.cardIds);
            }
            if (_deckCodeStatusText != null)
                _deckCodeStatusText.text = string.Empty;
        }

        private void ImportDeckFromCodeInput()
        {
            string raw = _deckCodeInput != null ? _deckCodeInput.text : string.Empty;
            DeckCodeDecodeResult res = DeckCodeCodec.Decode(raw);
            if (!res.Ok)
            {
                if (_deckCodeStatusText != null)
                {
                    _deckCodeStatusText.color = new Color(1f, 0.44f, 0.42f, 1f);
                    _deckCodeStatusText.text = res.Reason == "format"
                        ? "✕ รูปแบบโค้ดไม่ถูกต้อง (ต้องขึ้นต้นด้วย ARCANE1:)"
                        : $"✕ โค้ดผิดกติกา: {(res.Errors.Count > 0 ? res.Errors[0] : "ไม่ครบ 40 ใบ")}";
                }
                return;
            }

            EngineDeckPreset imported = new EngineDeckPreset
            {
                name = string.IsNullOrEmpty(res.Name) ? "เด็คนำเข้า" : res.Name,
                nameEn = string.IsNullOrEmpty(res.Name) ? "Imported Deck" : res.Name,
                description = "นำเข้าจากโค้ด ARCANE1",
                descriptionEn = "Imported from ARCANE1 code",
                isCustom = true,
                cardIds = new List<string>(res.CardIds)
            };
            EngineDeckPreset saved = CustomDeckStorage.SaveDeck(imported);
            FindAnyObjectByType<FirebaseAuthService>(FindObjectsInactive.Include)?.SaveDeckToCloud(saved);
            ReloadAllDecksAndRefresh(saved.id);
            _deckGroup = "CUSTOM";
            RefreshDecksPage();

            if (_deckCodeStatusText != null)
            {
                _deckCodeStatusText.color = new Color(0.45f, 0.96f, 0.58f, 1f);
                _deckCodeStatusText.text = $"★ นำเข้าเด็ค \"{saved.name}\" สำเร็จแล้ว (40 ใบ)!";
            }
        }

        /// <summary>Wave B E2E helper: opens the 40-card Custom Deck Builder cloned from a preset.</summary>
        public void OpenDeckBuilderForShowcase(string clonePresetId = "white_deck")
        {
            EnsureBuilt();
            Show();
            EngineDeckPreset src = _presetDecks.Find(d => d.id == clonePresetId) ?? (_presetDecks.Count > 0 ? _presetDecks[0] : null);
            StartNewBuilderDraft(src);
            SetActiveTab("builder");
        }

        /// <summary>Wave B E2E helper: opens the ARCANE1 Deck Code Import/Export modal.</summary>
        public void OpenDeckCodeModalForShowcase()
        {
            EnsureBuilt();
            Show();
            SetActiveTab("decks");
            OpenDeckCodeModal();
        }

        /// <summary>Wave C E2E helper: opens PvE Campaign page at chapter/stage (optionally showing the 2-Ending Epilogue).</summary>
        public void OpenPveCampaignForShowcase(int chapterIndex = 0, int stageIndex = 0, bool showcaseEndings = false)
        {
            EnsureBuilt();
            Show();
            _pveChapterIdx = Mathf.Clamp(chapterIndex, 0, Mathf.Max(0, PveCampaignCatalog.GetChapters().Count - 1));
            _pveStageIdx = Mathf.Clamp(stageIndex, 0, PveCampaignCatalog.StagesPerChapter - 1);
            _pveShowcaseEndingPreview = showcaseEndings;
            SetActiveTab("pve");
        }

        /// <summary>Wave D E2E helpers.</summary>
        public void OpenPackShopForShowcase()
        {
            EnsureBuilt();
            Show();
            SetActiveTab("shop");
        }

        public void OpenAuthModalForShowcase()
        {
            EnsureBuilt();
            Show();
            OpenAuthModal();
        }

        public void SetLocaleForShowcase(string locale)
        {
            EnsureBuilt();
            ArcaneLocale.SetLocale(locale);
        }

        public void SetBotTurnTimerForShowcase(bool enabled)
        {
            EnsureBuilt();
            _botTurnTimerEnabled = enabled;
            OnBotTurnTimerChanged?.Invoke(_botTurnTimerEnabled);
            RefreshSettingsControls();
        }

        public void RefreshAccountVisuals()
        {
            var auth = FindAnyObjectByType<FirebaseAuthService>(FindObjectsInactive.Include);
            string displayName = auth != null ? auth.EffectiveDisplayName : "Guest";
            bool signedIn = auth != null && auth.IsSignedIn;

            if (_accountBtnText != null)
            {
                _accountBtnText.text = signedIn ? $"★ {displayName}" : $"บัญชี: {displayName}";
            }
            if (_accountBg != null)
            {
                _accountBg.color = signedIn
                    ? new Color(0.14f, 0.28f, 0.20f, 1f)
                    : new Color(0.11f, 0.16f, 0.24f, 1f);
            }
            if (_authSignOutBtn != null) _authSignOutBtn.interactable = signedIn;
            if (_authSyncDecksBtn != null) _authSyncDecksBtn.interactable = signedIn;

            if (_authSummaryText != null)
            {
                if (signedIn && auth != null)
                {
                    _authSummaryText.text =
                        $"บัญชี Firebase: {displayName} (UID: {auth.Uid})\n" +
                        $"MMR: {auth.ProfileMmr}  •  ชนะ {auth.ProfileWins} / แพ้ {auth.ProfileLosses}  •  ทองคลาวด์: {auth.ProfileGold}";
                }
                else
                {
                    string cfgHint = (auth != null && auth.IsFirebaseConfigured)
                        ? "พร้อมเชื่อมต่อ Firebase Auth"
                        : "โหมด Guest ในเครื่อง (ตั้งค่า ARCANE_FIREBASE_API_KEY เพื่อเปิดซิงก์คลาวด์)";
                    _authSummaryText.text = $"ผู้เล่นปัจจุบัน: {displayName} (Guest)\n{cfgHint}";
                }
            }
            if (_authStatusText != null && auth != null && !string.IsNullOrEmpty(auth.StatusMessage))
                _authStatusText.text = auth.StatusMessage;
        }

        private void HandleLocaleChanged()
        {
            ApplyLocaleTexts();
            RefreshSettingsControls();
            if (_activeTab == "shop") RefreshPackShop();
            if (_activeTab == "collection") RefreshCollectionGrid();
            if (_activeTab == "decks") RefreshDecksPage();
        }

        private void ApplyLocaleTexts()
        {
            _exitLabel.text = _confirmLabel.text = ArcaneLocale.T("ออกจากเกม", "Exit Game");
            _cancelLabel.text = ArcaneLocale.T("ยกเลิก", "Cancel");
            _exitQuestion.text = ArcaneLocale.T("ต้องการออกจากเกมหรือไม่?", "Exit the game?");
            if (_buildVersionText != null) _buildVersionText.text = ArcaneLocale.BuildVersionLabel;
            if (_localeToggleText != null) _localeToggleText.text = ArcaneLocale.IsEnglish ? "EN" : "ไทย";

            var navLabels = new Dictionary<string, (string th, string en)>(StringComparer.OrdinalIgnoreCase)
            {
                { "home", ("เล่น", "Play") },
                { "pve", ("เนื้อเรื่อง", "Story") },
                { "shop", ("ร้านค้า", "Shop") },
                { "decks", ("คลังเด็ค", "Decks") },
                { "collection", ("คลังการ์ด", "Cards") },
                { "settings", ("ตั้งค่า", "Settings") },
                { "howto", ("วิธีเล่น", "Guide") }
            };
            foreach (var kv in navLabels)
            {
                if (_navTexts.TryGetValue(kv.Key, out Text lbl) && lbl != null)
                    lbl.text = ArcaneLocale.T(kv.Value.th, kv.Value.en);
            }

            if (_settingsTitleText != null)
                _settingsTitleText.text = ArcaneLocale.T("ตั้งค่าระบบและสนาม 3 มิติ", "Settings & 3D Temple Audio");
        }

        private void BuildSettingsMixerSlider(
            RectTransform parent,
            string channel,
            float yPos,
            out Slider slider,
            out Text valTxt,
            out Image muteBg,
            out Text muteTxt,
            Action<float> onValue,
            Action onMute)
        {
            UiFactory.CreateFixedText(parent, $"MixLbl_{channel}", _font, 13, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(0.86f, 0.90f, 0.96f, 1f), $"{channel}:",
                new Vector2(0f, 1f), new Vector2(20f, yPos - 14f), new Vector2(74f, 24f));

            slider = UiFactory.CreateSlider(parent, $"MixSlider_{channel}",
                new Vector2(0f, 1f), new Vector2(0f, 1f),
                new Vector2(96f, yPos - 6f), new Vector2(260f, 18f),
                new Color(0.14f, 0.18f, 0.28f, 0.96f),
                new Color(0.88f, 0.68f, 0.24f, 0.98f),
                new Color(1f, 0.94f, 0.72f, 1f));
            slider.onValueChanged.AddListener(v => onValue?.Invoke(v));

            valTxt = UiFactory.CreateFixedText(parent, $"MixVal_{channel}", _font, 12, FontStyle.Bold, TextAnchor.MiddleRight,
                new Color(0.84f, 0.92f, 1f, 1f), "100%",
                new Vector2(0f, 1f), new Vector2(362f, yPos - 14f), new Vector2(46f, 22f));

            Button btn = UiFactory.CreateButton(parent, $"MixMute_{channel}", _font, "เปิด", 12,
                new Vector2(1f, 1f), new Vector2(-20f, yPos - 2f), new Vector2(90f, 30f),
                new Color(0.14f, 0.42f, 0.30f, 0.95f), Color.white, null, out muteBg, out muteTxt);
            btn.onClick.AddListener(() => { PlayClick(); onMute?.Invoke(); });
        }

        private static void UpdateMixerMuteChip(Image bg, Text txt, bool muted)
        {
            if (bg != null)
                bg.color = muted ? new Color(0.42f, 0.15f, 0.18f, 0.95f) : new Color(0.14f, 0.42f, 0.30f, 0.95f);
            if (txt != null)
                txt.text = muted ? ArcaneLocale.T("ปิดเสียง", "Muted") : ArcaneLocale.T("เปิด", "On");
        }

        private void BuildPackShopPage(RectTransform contentRoot)
        {
            RectTransform page = CreatePageRoot(contentRoot, "shop");

            // Top Pack Shop Summary Bar
            RectTransform topBar = UiFactory.CreatePanel(
                page, "PackShopTopBar",
                new Vector2(0f, 1f), new Vector2(1f, 1f), new Vector2(0.5f, 1f),
                Vector2.zero, new Vector2(0f, 68f),
                new Color(0.05f, 0.07f, 0.12f, 0.90f),
                new Color(0.88f, 0.72f, 0.34f, 0.84f), true);

            UiFactory.CreateFixedText(topBar, "Title", _font, 22, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(1f, 0.90f, 0.54f, 1f), "★ ร้านค้าซองการ์ด (Pack Shop • 8 ซอง)",
                new Vector2(0f, 0.5f), new Vector2(22f, 0f), new Vector2(430f, 32f));

            _shopGoldText = UiFactory.CreateFixedText(topBar, "Gold", _font, 16, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(1f, 0.86f, 0.34f, 1f), "ทอง: 200",
                new Vector2(0f, 0.5f), new Vector2(468f, 0f), new Vector2(180f, 28f));

            _shopPityText = UiFactory.CreateFixedText(topBar, "Pity", _font, 14, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(0.76f, 0.92f, 1f, 1f), "การันตี Legendary: 0/30",
                new Vector2(0f, 0.5f), new Vector2(660f, 0f), new Vector2(240f, 26f));

            _shopOwnedText = UiFactory.CreateFixedText(topBar, "Owned", _font, 14, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(0.56f, 0.94f, 0.72f, 1f), "สะสม: 0 แบบ",
                new Vector2(0f, 0.5f), new Vector2(910f, 0f), new Vector2(180f, 26f));

            _shopStatusText = UiFactory.CreateFixedText(topBar, "Status", _font, 12, FontStyle.Normal, TextAnchor.MiddleRight,
                new Color(0.96f, 0.86f, 0.56f, 1f), "",
                new Vector2(1f, 0.5f), new Vector2(-20f, 0f), new Vector2(560f, 24f));

            // 4x2 Grid of 8 Pack Cards
            var catalog = PackShopService.GetCatalog();
            float cardW = 416f;
            float cardH = 408f;
            float gapX = 16f;
            float gapY = 16f;

            for (int i = 0; i < catalog.Count; i++)
            {
                PackCatalogItem item = catalog[i];
                int col = i % 4;
                int row = i / 4;
                float x = col * (cardW + gapX);
                float y = -82f - row * (cardH + gapY);

                RectTransform card = UiFactory.CreatePanel(
                    page, $"PackCard_{item.Kind}",
                    new Vector2(0f, 1f), new Vector2(0f, 1f), new Vector2(0f, 1f),
                    new Vector2(x, y), new Vector2(cardW, cardH),
                    new Color(0.06f, 0.08f, 0.13f, 0.92f),
                    new Color(item.AccentColor.r, item.AccentColor.g, item.AccentColor.b, 0.85f), true);

                // Accent Banner
                UiFactory.CreatePanel(card, "Banner",
                    new Vector2(0f, 1f), new Vector2(1f, 1f), new Vector2(0.5f, 1f),
                    Vector2.zero, new Vector2(-52f, 7f), item.AccentColor, null, false);

                Text titleTxt = UiFactory.CreateFixedText(card, "Name", _font, 18, FontStyle.Bold, TextAnchor.MiddleLeft,
                    Color.white, ArcaneLocale.IsEnglish ? item.NameEn : item.NameTh,
                    new Vector2(0f, 1f), new Vector2(18f, -34f), new Vector2(380f, 28f));
                _shopTitleTexts[item.Kind] = titleTxt;

                UiFactory.CreateFixedText(card, "Rates", _font, 12, FontStyle.Normal, TextAnchor.UpperLeft,
                    new Color(0.76f, 0.84f, 0.94f, 0.92f),
                    $"5 ใบ/ซอง • การันตี Rare+ ช่อง 5 • ชดเชยซ้ำ 2–10 ทอง\nราคา: {item.Price1} ทอง/ซอง  |  ชุด 10 ซอง {item.Price10} ทอง",
                    new Vector2(0f, 1f), new Vector2(18f, -68f), new Vector2(380f, 44f));

                Text stockTxt = UiFactory.CreateFixedText(card, "Stock", _font, 20, FontStyle.Bold, TextAnchor.MiddleCenter,
                    new Color(1f, 0.90f, 0.48f, 1f), "ในคลัง: 0 ซอง",
                    new Vector2(0.5f, 0.5f), new Vector2(0f, 12f), new Vector2(360f, 42f));
                _shopStockTexts[item.Kind] = stockTxt;

                string kind = item.Kind;
                Button buy1 = UiFactory.CreateButton(card, "Buy1Btn", _font, $"ซื้อ x1 ({item.Price1}G)", 13,
                    new Vector2(0f, 0f), new Vector2(18f, 78f), new Vector2(184f, 44f),
                    new Color(0.20f, 0.28f, 0.42f, 0.96f), Color.white,
                    new Color(0.52f, 0.78f, 0.98f, 0.75f), out _, out _);
                buy1.onClick.AddListener(() => ExecutePackShopOrder("buy", kind, 1));

                Button buy10 = UiFactory.CreateButton(card, "Buy10Btn", _font, $"ซื้อ x10 ({item.Price10}G)", 13,
                    new Vector2(1f, 0f), new Vector2(-18f, 78f), new Vector2(184f, 44f),
                    new Color(0.24f, 0.22f, 0.42f, 0.96f), Color.white,
                    new Color(0.74f, 0.62f, 0.98f, 0.75f), out _, out _);
                buy10.onClick.AddListener(() => ExecutePackShopOrder("buy", kind, 10));

                Button open1 = UiFactory.CreateGoldActionButton(card, "Open1Btn", _font, "เปิด x1", 14,
                    new Vector2(0f, 0f), new Vector2(18f, 20f), new Vector2(184f, 46f),
                    out _, out _);
                open1.onClick.AddListener(() => ExecutePackShopOrder("open", kind, 1));

                Button open10 = UiFactory.CreateButton(card, "Open10Btn", _font, "เปิด x10", 14,
                    new Vector2(1f, 0f), new Vector2(-18f, 20f), new Vector2(184f, 46f),
                    new Color(0.68f, 0.42f, 0.12f, 0.98f), Color.white,
                    new Color(1f, 0.84f, 0.36f, 0.85f), out _, out _);
                open10.onClick.AddListener(() => ExecutePackShopOrder("open", kind, 10));

                _shopActionButtons[$"{kind}_buy1"] = buy1;
                _shopActionButtons[$"{kind}_buy10"] = buy10;
                _shopActionButtons[$"{kind}_open1"] = open1;
                _shopActionButtons[$"{kind}_open10"] = open10;
            }
        }

        public void ExecutePackShopOrder(string action, string kind, int count)
        {
            PlayClick();
            var auth = FindAnyObjectByType<FirebaseAuthService>(FindObjectsInactive.Include);
            StartCoroutine(PackShopService.CoExecuteOrder(auth, action, kind, count, (ok, view, msg) =>
            {
                if (_shopStatusText != null)
                {
                    _shopStatusText.text = ok
                        ? (action == "buy" ? $"★ ซื้อ {kind} x{count} สำเร็จ!" : $"★ เปิด {kind} x{count} ได้รับ {view?.inventory?.reveals?.Count ?? 0} ใบ!")
                        : (msg ?? "ดำเนินการไม่สำเร็จ");
                    _shopStatusText.color = ok ? new Color(0.46f, 0.96f, 0.60f, 1f) : new Color(1f, 0.48f, 0.44f, 1f);
                }
                RefreshPackShop();
                if (ok && action == "open" && view?.inventory?.reveals != null && view.inventory.reveals.Count > 0)
                    ShowPackRevealModal(kind, count, view.inventory.reveals);
            }));
        }

        public void RefreshPackShop()
        {
            PackViewDto view = PackShopService.GetView();
            if (view == null) return;

            if (_shopGoldText != null) _shopGoldText.text = $"{ArcaneLocale.T("ทอง:", "Gold:")} {view.gold}";
            if (_shopPityText != null) _shopPityText.text = $"{ArcaneLocale.T("การันตี Legendary:", "Legendary Pity:")} {view.inventory.pity}/30";
            if (_shopOwnedText != null) _shopOwnedText.text = $"{ArcaneLocale.T("สะสม:", "Owned:")} {view.inventory.cards.Count} {ArcaneLocale.T("แบบ", "cards")}";

            var catalog = PackShopService.GetCatalog();
            for (int i = 0; i < catalog.Count; i++)
            {
                PackCatalogItem item = catalog[i];
                int stock = 0;
                view.inventory.packs.TryGetValue(item.Kind, out stock);

                if (_shopTitleTexts.TryGetValue(item.Kind, out Text titleTxt) && titleTxt != null)
                    titleTxt.text = ArcaneLocale.IsEnglish ? item.NameEn : item.NameTh;
                if (_shopStockTexts.TryGetValue(item.Kind, out Text stockTxt) && stockTxt != null)
                    stockTxt.text = $"{ArcaneLocale.T("ในคลัง:", "In Stock:")} {stock} {ArcaneLocale.T("ซอง", "packs")}";

                if (_shopActionButtons.TryGetValue($"{item.Kind}_buy1", out Button b1) && b1 != null) b1.interactable = view.gold >= item.Price1;
                if (_shopActionButtons.TryGetValue($"{item.Kind}_buy10", out Button b10) && b10 != null) b10.interactable = view.gold >= item.Price10;
                if (_shopActionButtons.TryGetValue($"{item.Kind}_open1", out Button o1) && o1 != null) o1.interactable = stock >= 1;
                if (_shopActionButtons.TryGetValue($"{item.Kind}_open10", out Button o10) && o10 != null) o10.interactable = stock >= 10;
            }
        }

        private void BuildPackRevealModal(RectTransform root)
        {
            RectTransform scrim = UiFactory.CreatePanel(
                root, "PackRevealModalBackdrop",
                Vector2.zero, Vector2.one, new Vector2(0.5f, 0.5f),
                Vector2.zero, Vector2.zero,
                new Color(0.02f, 0.03f, 0.06f, 0.78f), null, true);
            _packRevealModalRoot = scrim.gameObject;

            RectTransform modal = UiFactory.CreatePanel(
                scrim, "PackRevealCard",
                new Vector2(0.5f, 0.5f), new Vector2(0.5f, 0.5f), new Vector2(0.5f, 0.5f),
                Vector2.zero, new Vector2(1180f, 560f),
                new Color(0.06f, 0.08f, 0.14f, 0.97f),
                new Color(0.95f, 0.78f, 0.34f, 0.95f), true);

            _packRevealTitleText = UiFactory.CreateFixedText(modal, "Title", _font, 22, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(1f, 0.90f, 0.52f, 1f), "★ เปิดซองสำเร็จ!",
                new Vector2(0f, 1f), new Vector2(24f, -30f), new Vector2(680f, 32f));

            _packRevealSummaryText = UiFactory.CreateFixedText(modal, "Summary", _font, 14, FontStyle.Bold, TextAnchor.MiddleRight,
                new Color(0.76f, 0.92f, 1f, 1f), "",
                new Vector2(1f, 1f), new Vector2(-74f, -30f), new Vector2(360f, 26f));

            Button closeBtn = UiFactory.CreateButton(modal, "Close", _font, "✕", 16,
                new Vector2(1f, 1f), new Vector2(-18f, -18f), new Vector2(36f, 36f),
                new Color(0.36f, 0.12f, 0.14f, 0.95f), Color.white, null, out _, out _);
            closeBtn.onClick.AddListener(() => { PlayClick(); _packRevealModalRoot.SetActive(false); });

            _packRevealContent = CreateScrollableContent(modal, "DropsScroll", new Vector2(0.02f, 0.14f), new Vector2(0.98f, 0.84f));

            Button okBtn = UiFactory.CreateGoldActionButton(modal, "OkBtn", _font, "เก็บเข้าคลัง ✓", 15,
                new Vector2(0.5f, 0f), new Vector2(0f, 18f), new Vector2(240f, 46f),
                out _, out _);
            okBtn.onClick.AddListener(() => { PlayClick(); _packRevealModalRoot.SetActive(false); });

            _packRevealModalRoot.SetActive(false);
        }

        private void ShowPackRevealModal(string kind, int packCount, List<PackDropDto> drops)
        {
            if (_packRevealModalRoot == null || drops == null) return;
            ClearGameObjects(_packRevealItems);

            int newCount = 0;
            int totalRefund = 0;
            for (int i = 0; i < drops.Count; i++)
            {
                if (drops[i].isNew) newCount++;
                totalRefund += drops[i].gold;
            }

            if (_packRevealTitleText != null)
                _packRevealTitleText.text = $"★ เปิดซอง {kind} x{packCount} ({drops.Count} ใบ)";
            if (_packRevealSummaryText != null)
                _packRevealSummaryText.text = $"การ์ดใหม่: {newCount} ใบ  •  ชดเชยซ้ำ: +{totalRefund} ทอง";

            const int cols = 5;
            const float cw = 212f;
            const float ch = 304f;
            const float gap = 14f;
            for (int i = 0; i < drops.Count; i++)
            {
                PackDropDto d = drops[i];
                EngineCardDefinition def = StreamingCardCatalog.GetCard(d.card);
                int col = i % cols;
                int row = i / cols;

                RectTransform slot = UiFactory.CreatePanel(
                    _packRevealContent, $"Drop_{i}",
                    new Vector2(0f, 1f), new Vector2(0f, 1f), new Vector2(0f, 1f),
                    new Vector2(12f + col * (cw + gap), -10f - row * (ch + gap)), new Vector2(cw, ch),
                    new Color(0.08f, 0.10f, 0.16f, 0.96f),
                    def != null ? def.GetRarityColor() : Color.white, false);
                _packRevealItems.Add(slot.gameObject);

                var face = new PaintedCardFace(slot, _font);
                face.Bind(def);
                string badgeTxt = d.isNew ? "★ NEW!" : $"+{d.gold} ทอง (ซ้ำ)";
                Color badgeCol = d.isNew ? new Color(0.44f, 0.98f, 0.62f, 1f) : new Color(1f, 0.84f, 0.34f, 1f);
                UiFactory.CreateText(slot, "Badge", _font, 12, FontStyle.Bold, TextAnchor.MiddleCenter,
                    badgeCol, badgeTxt,
                    new Vector2(.26f, .039f), new Vector2(.74f, .124f), Vector2.zero, Vector2.zero);
            }

            int totalRows = Mathf.CeilToInt(drops.Count / (float)cols);
            _packRevealContent.sizeDelta = new Vector2(0f, Mathf.Max(200f, totalRows * (ch + gap) + 20f));
            _packRevealContent.anchoredPosition = Vector2.zero;
            _packRevealModalRoot.SetActive(true);
        }

        private void BuildAuthModal(RectTransform root)
        {
            RectTransform scrim = UiFactory.CreatePanel(
                root, "AuthModalBackdrop",
                Vector2.zero, Vector2.one, new Vector2(0.5f, 0.5f),
                Vector2.zero, Vector2.zero,
                new Color(0.02f, 0.03f, 0.06f, 0.72f), null, true);
            _authModalRoot = scrim.gameObject;

            RectTransform modal = UiFactory.CreatePanel(
                scrim, "AuthModalCard",
                new Vector2(0.5f, 0.5f), new Vector2(0.5f, 0.5f), new Vector2(0.5f, 0.5f),
                Vector2.zero, new Vector2(620f, 540f),
                new Color(0.06f, 0.08f, 0.14f, 0.97f),
                new Color(0.45f, 0.76f, 0.98f, 0.92f), true);

            UiFactory.CreateFixedText(modal, "Title", _font, 22, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(0.88f, 0.96f, 1f, 1f), "★ บัญชีผู้เล่นและคลาวด์ (Firebase Account)",
                new Vector2(0f, 1f), new Vector2(24f, -32f), new Vector2(520f, 32f));

            Button closeBtn = UiFactory.CreateButton(modal, "Close", _font, "✕", 16,
                new Vector2(1f, 1f), new Vector2(-18f, -18f), new Vector2(36f, 36f),
                new Color(0.36f, 0.12f, 0.14f, 0.95f), Color.white, null, out _, out _);
            closeBtn.onClick.AddListener(() => { PlayClick(); _authModalRoot.SetActive(false); });

            _authSummaryText = UiFactory.CreateText(modal, "Summary", _font, 13, FontStyle.Bold, TextAnchor.UpperLeft,
                new Color(1f, 0.90f, 0.56f, 1f), "",
                new Vector2(0f, 1f), new Vector2(1f, 1f), new Vector2(24f, -118f), new Vector2(-24f, -58f));
            _authSummaryText.horizontalOverflow = HorizontalWrapMode.Wrap;

            // Display Name Input + Save Button
            UiFactory.CreateFixedText(modal, "NameLbl", _font, 13, FontStyle.Bold, TextAnchor.MiddleLeft,
                Color.white, "ชื่อแสดงในสนาม (Display Name):",
                new Vector2(0f, 1f), new Vector2(24f, -138f), new Vector2(280f, 22f));

            RectTransform nameBox = UiFactory.CreatePanel(modal, "AuthNameInput",
                new Vector2(0f, 1f), new Vector2(0f, 1f), new Vector2(0f, 1f),
                new Vector2(24f, -158f), new Vector2(390f, 40f),
                new Color(0.04f, 0.05f, 0.09f, 0.96f), new Color(0.45f, 0.56f, 0.72f, 0.7f), true);
            _authNameInput = nameBox.gameObject.AddComponent<InputField>();
            Text nTxt = UiFactory.CreateText(nameBox, "Text", _font, 14, FontStyle.Normal, TextAnchor.MiddleLeft, Color.white, "", Vector2.zero, Vector2.one, new Vector2(10f, 4f), new Vector2(-10f, -4f));
            Text nPh = UiFactory.CreateText(nameBox, "Placeholder", _font, 13, FontStyle.Italic, TextAnchor.MiddleLeft, new Color(0.55f, 0.60f, 0.70f, 0.85f), "ตั้งชื่อผู้เล่น (1-24 ตัวอักษร)...", Vector2.zero, Vector2.one, new Vector2(10f, 4f), new Vector2(-10f, -4f));
            _authNameInput.textComponent = nTxt;
            _authNameInput.placeholder = nPh;
            _authNameInput.characterLimit = 24;

            Button saveNameBtn = UiFactory.CreateButton(modal, "SaveNameBtn", _font, "บันทึกชื่อ", 14,
                new Vector2(1f, 1f), new Vector2(-24f, -158f), new Vector2(170f, 40f),
                new Color(0.18f, 0.44f, 0.72f, 0.96f), Color.white, null, out _, out _);
            saveNameBtn.onClick.AddListener(() =>
            {
                PlayClick();
                var auth = FindAnyObjectByType<FirebaseAuthService>(FindObjectsInactive.Include);
                auth?.SetGuestDisplayName(_authNameInput != null ? _authNameInput.text : "");
                RefreshAccountVisuals();
            });

            // Email / Password Inputs
            UiFactory.CreateFixedText(modal, "CredLbl", _font, 13, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(0.84f, 0.92f, 1f, 1f), "เข้าสู่ระบบ / สมัครบัญชี Firebase (Email + Password):",
                new Vector2(0f, 1f), new Vector2(24f, -222f), new Vector2(520f, 22f));

            RectTransform emailBox = UiFactory.CreatePanel(modal, "AuthEmailInput",
                new Vector2(0f, 1f), new Vector2(0f, 1f), new Vector2(0f, 1f),
                new Vector2(24f, -242f), new Vector2(572f, 40f),
                new Color(0.04f, 0.05f, 0.09f, 0.96f), new Color(0.45f, 0.56f, 0.72f, 0.7f), true);
            _authEmailInput = emailBox.gameObject.AddComponent<InputField>();
            Text eTxt = UiFactory.CreateText(emailBox, "Text", _font, 14, FontStyle.Normal, TextAnchor.MiddleLeft, Color.white, "", Vector2.zero, Vector2.one, new Vector2(10f, 4f), new Vector2(-10f, -4f));
            Text ePh = UiFactory.CreateText(emailBox, "Placeholder", _font, 13, FontStyle.Italic, TextAnchor.MiddleLeft, new Color(0.55f, 0.60f, 0.70f, 0.85f), "อีเมล (example@domain.com)", Vector2.zero, Vector2.one, new Vector2(10f, 4f), new Vector2(-10f, -4f));
            _authEmailInput.textComponent = eTxt;
            _authEmailInput.placeholder = ePh;

            RectTransform passBox = UiFactory.CreatePanel(modal, "AuthPassInput",
                new Vector2(0f, 1f), new Vector2(0f, 1f), new Vector2(0f, 1f),
                new Vector2(24f, -294f), new Vector2(572f, 40f),
                new Color(0.04f, 0.05f, 0.09f, 0.96f), new Color(0.45f, 0.56f, 0.72f, 0.7f), true);
            _authPasswordInput = passBox.gameObject.AddComponent<InputField>();
            _authPasswordInput.contentType = InputField.ContentType.Password;
            Text pTxt = UiFactory.CreateText(passBox, "Text", _font, 14, FontStyle.Normal, TextAnchor.MiddleLeft, Color.white, "", Vector2.zero, Vector2.one, new Vector2(10f, 4f), new Vector2(-10f, -4f));
            Text pPh = UiFactory.CreateText(passBox, "Placeholder", _font, 13, FontStyle.Italic, TextAnchor.MiddleLeft, new Color(0.55f, 0.60f, 0.70f, 0.85f), "รหัสผ่าน (อย่างน้อย 6 ตัวอักษร)", Vector2.zero, Vector2.one, new Vector2(10f, 4f), new Vector2(-10f, -4f));
            _authPasswordInput.textComponent = pTxt;
            _authPasswordInput.placeholder = pPh;

            Button signInBtn = UiFactory.CreateGoldActionButton(modal, "SignInBtn", _font, "เข้าสู่ระบบ (Sign In)", 14,
                new Vector2(0f, 1f), new Vector2(24f, -352f), new Vector2(278f, 44f), out _, out _);
            signInBtn.onClick.AddListener(() =>
            {
                PlayClick();
                var auth = FindAnyObjectByType<FirebaseAuthService>(FindObjectsInactive.Include);
                auth?.SignInWithEmail(_authEmailInput?.text, _authPasswordInput?.text, (_, __) => RefreshAccountVisuals());
            });

            Button signUpBtn = UiFactory.CreateButton(modal, "SignUpBtn", _font, "สมัครบัญชีใหม่ (Sign Up)", 14,
                new Vector2(1f, 1f), new Vector2(-24f, -352f), new Vector2(278f, 44f),
                new Color(0.18f, 0.44f, 0.72f, 0.96f), Color.white, null, out _, out _);
            signUpBtn.onClick.AddListener(() =>
            {
                PlayClick();
                var auth = FindAnyObjectByType<FirebaseAuthService>(FindObjectsInactive.Include);
                auth?.SignUpWithEmail(_authEmailInput?.text, _authPasswordInput?.text, _authNameInput?.text, (_, __) => RefreshAccountVisuals());
            });

            _authSyncDecksBtn = UiFactory.CreateButton(modal, "SyncDecksBtn", _font, "☁ ซิงก์เด็คขึ้นคลาวด์", 13,
                new Vector2(0f, 1f), new Vector2(24f, -412f), new Vector2(278f, 40f),
                new Color(0.16f, 0.38f, 0.28f, 0.96f), Color.white, null, out _, out _);
            _authSyncDecksBtn.onClick.AddListener(() =>
            {
                PlayClick();
                var auth = FindAnyObjectByType<FirebaseAuthService>(FindObjectsInactive.Include);
                var payload = new List<object>();
                foreach (var d in _customDecks)
                {
                    payload.Add(new { id = d.id, name = d.name, cardIds = d.cardIds, colors = d.colors, updatedAt = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds() });
                }
                auth?.SyncCustomDecksToCloud(payload, (_, __) => RefreshAccountVisuals());
            });

            _authSignOutBtn = UiFactory.CreateButton(modal, "SignOutBtn", _font, "ออกจากระบบ (Sign Out)", 13,
                new Vector2(1f, 1f), new Vector2(-24f, -412f), new Vector2(278f, 40f),
                new Color(0.42f, 0.14f, 0.16f, 0.95f), Color.white, null, out _, out _);
            _authSignOutBtn.onClick.AddListener(() =>
            {
                PlayClick();
                var auth = FindAnyObjectByType<FirebaseAuthService>(FindObjectsInactive.Include);
                auth?.SignOut();
                RefreshAccountVisuals();
            });

            _authStatusText = UiFactory.CreateText(modal, "Status", _font, 12, FontStyle.Bold, TextAnchor.MiddleCenter,
                new Color(0.84f, 0.92f, 1f, 1f), "โหมด Guest พร้อมใช้งานทันที",
                new Vector2(0.04f, 0.04f), new Vector2(0.96f, 0.14f), Vector2.zero, Vector2.zero);

            _authModalRoot.SetActive(false);
        }

        private void OpenAuthModal()
        {
            if (_authModalRoot == null) return;
            var auth = FindAnyObjectByType<FirebaseAuthService>(FindObjectsInactive.Include);
            if (_authNameInput != null && auth != null)
                _authNameInput.text = auth.EffectiveDisplayName;
            if (_authEmailInput != null && auth != null && string.IsNullOrEmpty(_authEmailInput.text) && !string.IsNullOrEmpty(auth.SavedEmail))
                _authEmailInput.text = auth.SavedEmail;
            RefreshAccountVisuals();
            _authModalRoot.SetActive(true);
        }

        public void RefreshPveCampaign()
        {
            if (_pveChapterListContent == null) return;
            var chapters = PveCampaignCatalog.GetChapters();
            PveLocalProgress prog = PveCampaignCatalog.LoadProgress();
            int effectiveCleared = _pveShowcaseEndingPreview ? PveCampaignCatalog.MaxStage : prog.clearedStages;

            if (_pveProgressSummaryText != null)
            {
                _pveProgressSummaryText.text =
                    $"ความคืบหน้า: {prog.clearedStages}/{PveCampaignCatalog.MaxStage} ด่าน  •  ทองสะสม PvE: {prog.gold}";
            }

            if (chapters.Count == 0) return;
            _pveChapterIdx = Mathf.Clamp(_pveChapterIdx, 0, chapters.Count - 1);
            PveChapterData activeChapter = chapters[_pveChapterIdx];

            // 1. Rebuild Chapters List
            ClearGameObjects(_pveChapterItems);
            const float chRowH = 92f;
            const float gap = 8f;
            for (int c = 0; c < chapters.Count; c++)
            {
                PveChapterData ch = chapters[c];
                bool selected = c == _pveChapterIdx;
                int chStartStage = c * PveCampaignCatalog.StagesPerChapter;
                int chCleared = Mathf.Clamp(effectiveCleared - chStartStage, 0, PveCampaignCatalog.StagesPerChapter);
                bool chUnlocked = _pveShowcaseEndingPreview || (prog.clearedStages >= chStartStage);

                RectTransform row = UiFactory.CreatePanel(
                    _pveChapterListContent, $"PveChapter_{ch.number}",
                    new Vector2(0f, 1f), new Vector2(1f, 1f), new Vector2(0.5f, 1f),
                    new Vector2(0f, -c * (chRowH + gap)), new Vector2(0f, chRowH),
                    selected ? new Color(0.24f, 0.18f, 0.08f, 0.96f) : new Color(0.08f, 0.10f, 0.16f, 0.92f),
                    selected ? new Color(1f, 0.84f, 0.34f, 0.96f) : new Color(0.45f, 0.54f, 0.70f, 0.45f), true);
                _pveChapterItems.Add(row.gameObject);

                Color colBar = StreamingCardCatalog.GetManaUnityColor(ch.color);
                UiFactory.CreatePanel(row, "ColorBar", new Vector2(0f, 0.10f), new Vector2(0f, 0.90f), new Vector2(0f, 0.5f),
                    new Vector2(8f, 0f), new Vector2(8f, 0f), colBar, null, false);

                UiFactory.CreateText(row, "Title", _font, 14, FontStyle.Bold, TextAnchor.MiddleLeft,
                    selected ? new Color(1f, 0.92f, 0.56f, 1f) : (chUnlocked ? Color.white : new Color(0.60f, 0.64f, 0.72f, 1f)),
                    $"บทที่ {ch.number}: {ch.theme}",
                    new Vector2(0f, 0.62f), new Vector2(0.96f, 0.96f), new Vector2(22f, 0f), Vector2.zero);

                UiFactory.CreateText(row, "Leader", _font, 12, FontStyle.Normal, TextAnchor.MiddleLeft,
                    new Color(0.76f, 0.84f, 0.94f, 0.92f), $"ผู้นำ: {ch.leader}  •  รางวัล {ch.goldReward} ทอง",
                    new Vector2(0f, 0.32f), new Vector2(0.96f, 0.62f), new Vector2(22f, 0f), Vector2.zero);

                UiFactory.CreateText(row, "Prog", _font, 11, FontStyle.Bold, TextAnchor.MiddleLeft,
                    chCleared >= PveCampaignCatalog.StagesPerChapter ? new Color(0.46f, 0.96f, 0.60f, 1f) : new Color(0.95f, 0.80f, 0.42f, 1f),
                    chUnlocked ? $"ผ่านแล้ว {chCleared}/{PveCampaignCatalog.StagesPerChapter} ด่าน" : $"ล็อก (ต้องผ่านด่าน {chStartStage})",
                    new Vector2(0f, 0.04f), new Vector2(0.96f, 0.32f), new Vector2(22f, 0f), Vector2.zero);

                int idx = c;
                Button btn = row.gameObject.AddComponent<Button>();
                btn.targetGraphic = row.GetComponent<Image>();
                btn.onClick.AddListener(() =>
                {
                    PlayClick();
                    _pveChapterIdx = idx;
                    _pveStageIdx = 0;
                    RefreshPveCampaign();
                });
            }
            _pveChapterListContent.sizeDelta = new Vector2(0f, Mathf.Max(100f, chapters.Count * (chRowH + gap)));
            _pveChapterListContent.anchoredPosition = Vector2.zero;

            // 2. Rebuild Stages List
            ClearGameObjects(_pveStageItems);
            var stages = activeChapter.stages;
            if (stages != null && stages.Count > 0)
            {
                _pveStageIdx = Mathf.Clamp(_pveStageIdx, 0, stages.Count - 1);
                const float stRowH = 74f;
                for (int s = 0; s < stages.Count; s++)
                {
                    PveStageData st = stages[s];
                    bool selected = s == _pveStageIdx;
                    bool cleared = st.globalStage <= effectiveCleared;
                    bool unlocked = _pveShowcaseEndingPreview || st.globalStage <= prog.clearedStages + 1;

                    RectTransform row = UiFactory.CreatePanel(
                        _pveStageListContent, $"PveStage_{st.id}",
                        new Vector2(0f, 1f), new Vector2(1f, 1f), new Vector2(0.5f, 1f),
                        new Vector2(0f, -s * (stRowH + 6f)), new Vector2(0f, stRowH),
                        selected ? new Color(0.22f, 0.18f, 0.09f, 0.96f) : new Color(0.08f, 0.10f, 0.16f, 0.92f),
                        selected ? new Color(1f, 0.84f, 0.34f, 0.96f) : new Color(0.45f, 0.54f, 0.70f, 0.45f), true);
                    _pveStageItems.Add(row.gameObject);

                    string statusLbl = cleared ? "✓ ผ่านแล้ว" : (unlocked ? "▶ พร้อมท้าชิง" : "■ ล็อก");
                    Color statusCol = cleared
                        ? new Color(0.44f, 0.96f, 0.58f, 1f)
                        : (unlocked ? new Color(1f, 0.86f, 0.38f, 1f) : new Color(0.60f, 0.64f, 0.72f, 1f));

                    UiFactory.CreateText(row, "Title", _font, 13, FontStyle.Bold, TextAnchor.MiddleLeft,
                        unlocked ? Color.white : new Color(0.62f, 0.66f, 0.74f, 1f),
                        $"ด่าน {st.globalStage}/70 • {st.npc}",
                        new Vector2(0f, 0.52f), new Vector2(0.74f, 0.94f), new Vector2(14f, 0f), Vector2.zero);

                    UiFactory.CreateText(row, "State", _font, 11, FontStyle.Bold, TextAnchor.MiddleRight,
                        statusCol, statusLbl,
                        new Vector2(0.72f, 0.52f), new Vector2(0.97f, 0.94f), Vector2.zero, Vector2.zero);

                    string objLabel = !string.IsNullOrEmpty(st.objectiveLabel) ? st.objectiveLabel : st.objective;
                    UiFactory.CreateText(row, "Meta", _font, 11, FontStyle.Normal, TextAnchor.MiddleLeft,
                        new Color(0.78f, 0.86f, 0.96f, 0.90f),
                        $"{st.title} • HP {st.hp} • {objLabel}",
                        new Vector2(0f, 0.08f), new Vector2(0.97f, 0.50f), new Vector2(14f, 0f), Vector2.zero);

                    int sIdx = s;
                    Button btn = row.gameObject.AddComponent<Button>();
                    btn.targetGraphic = row.GetComponent<Image>();
                    btn.onClick.AddListener(() =>
                    {
                        PlayClick();
                        _pveStageIdx = sIdx;
                        RefreshPveCampaign();
                    });
                }
                _pveStageListContent.sizeDelta = new Vector2(0f, Mathf.Max(100f, stages.Count * (stRowH + 6f)));
                _pveStageListContent.anchoredPosition = Vector2.zero;

                // 3. Stage Detail & Dialogue Reader
                PveStageData activeStage = stages[_pveStageIdx];
                if (_pveStageHeaderText != null)
                    _pveStageHeaderText.text = $"ด่าน {activeStage.globalStage}/70: {activeStage.npc} — {activeStage.title}";
                if (_pveStageMetaText != null)
                    _pveStageMetaText.text = $"บทบาท: {activeStage.role}  •  HP {activeStage.hp}  •  ระดับ: {(activeStage.difficulty == "normal" ? "ปกติ" : "ท้าทาย")}  •  สีเด็ค: {string.Join("/", activeStage.colors)}";
                if (_pveStageObjectiveText != null)
                    _pveStageObjectiveText.text = $"★ เงื่อนไขชัยชนะ: {activeStage.objectiveDescription} ({activeStage.objective})";

                ClearGameObjects(_pveDialogueItems);
                float curY = 0f;
                void AddDialogueLine(string speaker, string body, Color speakerCol)
                {
                    RectTransform box = UiFactory.CreatePanel(_pveDialogueContent, $"Beat_{_pveDialogueItems.Count}",
                        new Vector2(0f, 1f), new Vector2(1f, 1f), new Vector2(0.5f, 1f),
                        new Vector2(0f, -curY), new Vector2(0f, 64f),
                        new Color(0.07f, 0.10f, 0.16f, 0.94f), new Color(0.50f, 0.62f, 0.80f, 0.35f), false);
                    _pveDialogueItems.Add(box.gameObject);
                    UiFactory.CreateText(box, "Speaker", _font, 11, FontStyle.Bold, TextAnchor.MiddleLeft,
                        speakerCol, speaker, new Vector2(0f, 0.66f), new Vector2(1f, 0.96f), new Vector2(12f, 0f), new Vector2(-12f, 0f));
                    Text lineTxt = UiFactory.CreateText(box, "Line", _font, 12, FontStyle.Normal, TextAnchor.UpperLeft,
                        new Color(0.90f, 0.94f, 0.99f, 1f), body, new Vector2(0f, 0.04f), new Vector2(1f, 0.66f), new Vector2(12f, 0f), new Vector2(-12f, 0f));
                    lineTxt.horizontalOverflow = HorizontalWrapMode.Wrap;
                    curY += 70f;
                }

                AddDialogueLine($"บทที่ {activeChapter.number} — เรื่องย่อ", activeChapter.story, new Color(1f, 0.86f, 0.42f, 1f));
                if (activeStage.beats != null && activeStage.beats.Count > 0)
                {
                    for (int b = 0; b < activeStage.beats.Count; b++)
                    {
                        var beat = activeStage.beats[b];
                        Color sc = string.Equals(beat.speaker, "PLAYER", StringComparison.OrdinalIgnoreCase)
                            ? new Color(0.48f, 0.86f, 1f, 1f)
                            : new Color(1f, 0.72f, 0.42f, 1f);
                        string spLabel = string.Equals(beat.speaker, "PLAYER", StringComparison.OrdinalIgnoreCase) ? "ผู้ท้าชิง (คุณ)" : activeStage.npc;
                        AddDialogueLine(spLabel, beat.text, sc);
                    }
                }
                else
                {
                    AddDialogueLine(activeStage.npc, activeStage.dialogue, new Color(1f, 0.72f, 0.42f, 1f));
                }
                _pveDialogueContent.sizeDelta = new Vector2(0f, Mathf.Max(100f, curY));
                _pveDialogueContent.anchoredPosition = Vector2.zero;
            }

            // 4. Two Endings Epilogue Section
            bool endingsUnlocked = _pveShowcaseEndingPreview || prog.clearedStages >= PveCampaignCatalog.MaxStage;
            if (_pveEndingBox != null)
            {
                _pveEndingBox.SetActive(endingsUnlocked);
                if (endingsUnlocked)
                {
                    string activeEnd = string.IsNullOrEmpty(prog.ending) ? "dawn" : prog.ending;
                    PveCampaignCatalog.GetEndingEpilogue(activeEnd, out string endTitle, out string endBody);
                    if (_pveEndingTitleText != null)
                        _pveEndingTitleText.text = string.IsNullOrEmpty(prog.ending)
                            ? "✦ ปลดล็อก 2 ฉากจบของเรื่องราวแล้ว — เลือกบทสรุปของคุณ:"
                            : $"✦ ฉากจบที่เลือก: {endTitle}";
                    if (_pveEndingBodyText != null)
                        _pveEndingBodyText.text = endBody;
                }
            }

            if (_pveActiveDeckText != null)
            {
                OnlineDeckSubmissionDto sel = GetSelectedDeckSubmission();
                _pveActiveDeckText.text = !string.IsNullOrEmpty(sel?.deckName)
                    ? $"เด็คของคุณ: {sel.deckName}"
                    : "เด็คของคุณ: White Deck";
            }

            RefreshPveStartButton();
        }

        private void RefreshPveStartButton()
        {
            if (_pveStartBtn == null) return;
            var chapters = PveCampaignCatalog.GetChapters();
            if (chapters.Count == 0) { _pveStartBtn.interactable = false; return; }
            var ch = chapters[Mathf.Clamp(_pveChapterIdx, 0, chapters.Count - 1)];
            if (ch?.stages == null || ch.stages.Count == 0) { _pveStartBtn.interactable = false; return; }
            PveStageData st = ch.stages[Mathf.Clamp(_pveStageIdx, 0, ch.stages.Count - 1)];
            PveLocalProgress prog = PveCampaignCatalog.LoadProgress();
            bool unlocked = st.globalStage <= prog.clearedStages + 1;
            _pveStartBtn.interactable = _isConnected && unlocked;
            if (_pveStartBtnText != null)
            {
                _pveStartBtnText.text = !unlocked
                    ? $"■ ต้องผ่านด่าน {st.globalStage - 1} ก่อน"
                    : (_isConnected ? $"⚔ เข้าสู่การประลอง PvE ด่าน {st.globalStage} ▶" : "○ รอเชื่อมต่อเซิร์ฟเวอร์...");
            }
        }

        private void RefreshCollectionPracticeButton()
        {
            if (_colPracticeBtn == null) return;
            EngineCardDefinition def = string.IsNullOrEmpty(_selectedColCardId) ? null : StreamingCardCatalog.GetCard(_selectedColCardId);
            bool eligible = def != null && !def.retired;
            _colPracticeBtn.interactable = _isConnected && eligible;
            if (_colPracticeBg != null)
            {
                _colPracticeBg.color = (_isConnected && eligible)
                    ? new Color(0.16f, 0.42f, 0.64f, 0.96f)
                    : new Color(0.12f, 0.14f, 0.20f, 0.90f);
            }
            if (_colPracticeText != null)
            {
                _colPracticeText.text = def == null
                    ? "เลือกการ์ดเพื่อทดลองเล่น"
                    : (def.retired
                        ? "การ์ดนี้ถูกปลดระวาง (Retired)"
                        : (_isConnected ? "⚔ ทดลองเล่นการ์ดนี้ (Practice)" : "○ รอเชื่อมต่อเซิร์ฟเวอร์เพื่อทดลองเล่น"));
            }
        }

        private void BuildPvePage(RectTransform contentRoot)
        {
            RectTransform page = CreatePageRoot(contentRoot, "pve");

            // Top summary header bar
            RectTransform topBar = UiFactory.CreatePanel(
                page, "PveTopBar",
                new Vector2(0f, 1f), new Vector2(1f, 1f), new Vector2(0.5f, 1f),
                Vector2.zero, new Vector2(0f, 62f),
                new Color(0.05f, 0.07f, 0.12f, 0.90f),
                new Color(0.88f, 0.72f, 0.34f, 0.82f), true);

            UiFactory.CreateFixedText(topBar, "Title", _font, 22, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(1f, 0.90f, 0.54f, 1f), "★ เนื้อเรื่อง PvE (7 บท • 70 ด่าน)",
                new Vector2(0f, 0.5f), new Vector2(22f, 0f), new Vector2(520f, 32f));

            _pveProgressSummaryText = UiFactory.CreateFixedText(topBar, "ProgressSummary", _font, 14, FontStyle.Bold, TextAnchor.MiddleRight,
                new Color(0.84f, 0.94f, 1f, 1f), "ความคืบหน้า: 0/70 ด่าน • ทองสะสม PvE: 0",
                new Vector2(1f, 0.5f), new Vector2(-22f, 0f), new Vector2(520f, 28f));

            // Column 1 (Left, 410px): 7 Chapters list
            RectTransform chPanel = UiFactory.CreatePanel(
                page, "PveChaptersPanel",
                new Vector2(0f, 0f), new Vector2(0f, 1f), new Vector2(0f, 0.5f),
                Vector2.zero, Vector2.zero,
                new Color(0.05f, 0.07f, 0.12f, 0.88f),
                new Color(0.88f, 0.72f, 0.34f, 0.78f), true);
            chPanel.offsetMin = new Vector2(0f, 0f);
            chPanel.offsetMax = new Vector2(410f, -74f);

            UiFactory.CreateFixedText(chPanel, "Hdr", _font, 15, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(1f, 0.88f, 0.48f, 1f), "บทเนื้อเรื่องทั้งหมด (7 บท)",
                new Vector2(0f, 1f), new Vector2(16f, -22f), new Vector2(360f, 24f));

            _pveChapterListContent = CreateScrollableContent(chPanel, "ChaptersScroll", new Vector2(0.03f, 0.02f), new Vector2(0.97f, 0.94f));

            // Column 2 (Middle, 480px): 10 Stages list
            RectTransform stPanel = UiFactory.CreatePanel(
                page, "PveStagesPanel",
                new Vector2(0f, 0f), new Vector2(0f, 1f), new Vector2(0f, 0.5f),
                Vector2.zero, Vector2.zero,
                new Color(0.05f, 0.07f, 0.12f, 0.88f),
                new Color(0.55f, 0.65f, 0.82f, 0.65f), true);
            stPanel.offsetMin = new Vector2(422f, 0f);
            stPanel.offsetMax = new Vector2(902f, -74f);

            UiFactory.CreateFixedText(stPanel, "Hdr", _font, 15, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(0.86f, 0.94f, 1f, 1f), "ด่านในบทที่เลือก (10 ด่าน)",
                new Vector2(0f, 1f), new Vector2(16f, -22f), new Vector2(420f, 24f));

            _pveStageListContent = CreateScrollableContent(stPanel, "StagesScroll", new Vector2(0.03f, 0.02f), new Vector2(0.97f, 0.94f));

            // Column 3 (Right, remaining): Stage Detail + Dialogue Beats + Start PvE + 2-Ending Epilogue
            RectTransform detPanel = UiFactory.CreatePanel(
                page, "PveDetailPanel",
                new Vector2(0f, 0f), new Vector2(1f, 1f), new Vector2(0.5f, 0.5f),
                Vector2.zero, Vector2.zero,
                new Color(0.05f, 0.07f, 0.12f, 0.90f),
                new Color(0.88f, 0.72f, 0.34f, 0.82f), true);
            detPanel.offsetMin = new Vector2(914f, 0f);
            detPanel.offsetMax = new Vector2(0f, -74f);

            _pveStageHeaderText = UiFactory.CreateFixedText(detPanel, "StageHeader", _font, 19, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(1f, 0.92f, 0.58f, 1f), "เลือกด่านเพื่อดูรายละเอียด",
                new Vector2(0f, 1f), new Vector2(20f, -26f), new Vector2(760f, 28f));

            _pveStageMetaText = UiFactory.CreateFixedText(detPanel, "StageMeta", _font, 12, FontStyle.Normal, TextAnchor.MiddleLeft,
                new Color(0.76f, 0.86f, 0.96f, 1f), "",
                new Vector2(0f, 1f), new Vector2(20f, -52f), new Vector2(760f, 22f));

            _pveStageObjectiveText = UiFactory.CreateFixedText(detPanel, "StageObjective", _font, 13, FontStyle.Bold, TextAnchor.UpperLeft,
                new Color(0.52f, 0.96f, 0.68f, 1f), "",
                new Vector2(0f, 1f), new Vector2(20f, -86f), new Vector2(760f, 38f));
            _pveStageObjectiveText.horizontalOverflow = HorizontalWrapMode.Wrap;

            _pveDialogueContent = CreateScrollableContent(detPanel, "DialogueScroll", new Vector2(0.02f, 0.25f), new Vector2(0.98f, 0.84f));

            // 2-Ending Epilogue Box (shown at Stage 70+ or showcase mode)
            RectTransform endBox = UiFactory.CreatePanel(
                detPanel, "PveEndingBox",
                new Vector2(0f, 0f), new Vector2(1f, 0f), new Vector2(0.5f, 0f),
                new Vector2(0f, 88f), new Vector2(-32f, 114f),
                new Color(0.08f, 0.11f, 0.18f, 0.95f), new Color(0.96f, 0.78f, 0.34f, 0.85f), false);
            _pveEndingBox = endBox.gameObject;

            _pveEndingTitleText = UiFactory.CreateFixedText(endBox, "EndTitle", _font, 13, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(1f, 0.90f, 0.52f, 1f), "",
                new Vector2(0f, 1f), new Vector2(14f, -16f), new Vector2(510f, 22f));
            _pveEndingBodyText = UiFactory.CreateText(endBox, "EndBody", _font, 11, FontStyle.Normal, TextAnchor.UpperLeft,
                new Color(0.88f, 0.92f, 0.98f, 1f), "",
                new Vector2(0f, 0.08f), new Vector2(0.68f, 0.68f), new Vector2(14f, 0f), Vector2.zero);
            _pveEndingBodyText.horizontalOverflow = HorizontalWrapMode.Wrap;
            _pveEndingBodyText.verticalOverflow = VerticalWrapMode.Truncate;

            _pveEndingDawnBtn = UiFactory.CreateButton(endBox, "EndDawnBtn", _font, "จบ 1: รุ่งอรุณ", 12,
                new Vector2(1f, 1f), new Vector2(-12f, -12f), new Vector2(198f, 38f),
                new Color(0.24f, 0.32f, 0.14f, 0.96f), new Color(1f, 0.95f, 0.76f, 1f),
                new Color(0.95f, 0.80f, 0.34f, 0.85f), out _, out _);
            _pveEndingDawnBtn.onClick.AddListener(() => { PlayClick(); PveCampaignCatalog.SetEnding("dawn"); RefreshPveCampaign(); });

            _pveEndingNightBtn = UiFactory.CreateButton(endBox, "EndNightBtn", _font, "จบ 2: อีกหนึ่งคืน", 12,
                new Vector2(1f, 0f), new Vector2(-12f, 12f), new Vector2(198f, 38f),
                new Color(0.16f, 0.22f, 0.42f, 0.96f), new Color(0.88f, 0.95f, 1f, 1f),
                new Color(0.45f, 0.78f, 1f, 0.85f), out _, out _);
            _pveEndingNightBtn.onClick.AddListener(() => { PlayClick(); PveCampaignCatalog.SetEnding("one-more-night"); RefreshPveCampaign(); });
            _pveEndingBox.SetActive(false);

            // Bottom Launch Bar inside Detail Panel
            _pveActiveDeckText = UiFactory.CreateFixedText(detPanel, "ActiveDeckHint", _font, 13, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(0.96f, 0.84f, 0.46f, 1f), "เด็คของคุณ: -",
                new Vector2(0f, 0f), new Vector2(20f, 44f), new Vector2(360f, 28f));

            _pveStartBtn = UiFactory.CreateGoldActionButton(detPanel, "StartPveBtn", _font, "⚔ เข้าสู่การประลอง PvE ▶", 16,
                new Vector2(1f, 0f), new Vector2(-20f, 16f), new Vector2(380f, 56f),
                out _, out _pveStartBtnText);
            _pveStartBtn.onClick.AddListener(() =>
            {
                PlayClick();
                var chapters = PveCampaignCatalog.GetChapters();
                if (chapters.Count == 0) return;
                var ch = chapters[Mathf.Clamp(_pveChapterIdx, 0, chapters.Count - 1)];
                if (ch?.stages == null || ch.stages.Count == 0) return;
                var st = ch.stages[Mathf.Clamp(_pveStageIdx, 0, ch.stages.Count - 1)];
                OnStartPveStage?.Invoke(st.id, GetSelectedDeckSubmission());
            });
        }

        private static void ApplyTabColor(Image bg, bool active)
        {
            if (bg == null) return;
            bg.color = active
                ? new Color(0.84f, 0.62f, 0.18f, 0.96f)
                : new Color(0.11f, 0.14f, 0.22f, 0.94f);
        }

        private static void ApplyFilterColor(Image bg, bool active)
        {
            if (bg == null) return;
            bg.color = active
                ? new Color(0.80f, 0.58f, 0.16f, 0.96f)
                : new Color(0.11f, 0.14f, 0.21f, 0.95f);
        }

        private static void ClearGameObjects(List<GameObject> list)
        {
            for (int i = 0; i < list.Count; i++)
            {
                if (list[i] != null) Destroy(list[i]);
            }
            list.Clear();
        }

        private void PlayClick()
        {
            if (audioManager != null && audioManager.gameObject.activeInHierarchy)
                audioManager.PlaySfx("click");
        }
    }
}
