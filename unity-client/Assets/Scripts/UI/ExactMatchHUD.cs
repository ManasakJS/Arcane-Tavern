using System;
using System.Collections;
using System.Collections.Generic;
using System.Text;
using ArcaneTavern.Audio;
using ArcaneTavern.Cards;
using ArcaneTavern.Net;
using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.InputSystem;
using UnityEngine.UI;

namespace ArcaneTavern.UI
{
    /// <summary>
    /// Native PC Tabletop TCG HUD matching Arcane Tavern's Obsidian-Gold temple aesthetic:
    /// Chamfered architectural plates, sculpted gold-beveled hero medallions, faceted mana crystals,
    /// unified single-rail phase stepper, hotkeyed command dock, and a unified Esc PC Match Menu.
    /// </summary>
    public class ExactMatchHUD : MonoBehaviour
    {
        private static readonly string[] StepOrder = { "MANA_PICK", "MAIN_1", "DECLARE_ATTACKERS", "DECLARE_BLOCKERS", "COMBAT_TRICKS", "MAIN_2" };
        private static readonly string[] StepLabels = { "มานา", "หลัก 1", "โจมตี", "ป้องกัน", "เวท", "หลัก 2" };
        private static readonly string[] ColorOrder = { "YELLOW", "WHITE", "BLUE", "BLACK", "RED", "GREEN", "GRAY" };
        private static readonly string[] ColorShort = { "Y", "W", "B", "K", "R", "G", "T" };
        private static readonly string[] ColorThai = { "เหลือง", "ขาว", "ฟ้า", "ดำ", "แดง", "เขียว", "เทา" };

        private static readonly string[] ResourceShort = { "อะไหล่", "แสง", "น้ำ", "ศพ", "ไฟ", "ปุ๋ย", "เวลา" };
        private const int ResourceSpriteStart = 8;
        private const int OpponentCrestSprite = 17;
        private const int PlayerCrestSprite = 18;
        private const int ShieldSprite = 19;
        private const int PlateSprite = 20;
        private const int TileSprite = 21;
        private static readonly Color Bronze = new Color(0.90f, 0.76f, 0.57f);
        private static readonly Color InkWhite = new Color(1f, 0.95f, 0.85f);
        private static readonly Color DimValue = new Color(0.78f, 0.76f, 0.76f);
        private static readonly Sprite[] BattleSprites = new Sprite[22];
        private static Texture2D _battleAtlas;
        private static bool _lookedUpBattleAtlas;

        private RectTransform _hudRoot;

        // Top-Left Match Clock & Opponent Mana Plate
        private Text _roundTurnText;
        private Text _chessClockText;
        private Text _oppManaTotalText;
        private readonly Image[] _oppManaIcons = new Image[7];
        private readonly Text[] _oppManaCounts = new Text[7];
        private readonly int[] _oppManaAvail = new int[7];

        // Top-Center Opponent Hero Medallion + Nameplate + Hand Fan
        private RectTransform _oppCardBackFanRoot;
        private readonly List<Image> _oppCardBacks = new List<Image>();
        private Button _oppHeroBtn;
        private Image _oppHeroGlow;
        private Text _oppHpText;
        private GameObject _oppArmorGo;
        private Text _oppArmorText;
        private Text _oppNameText;
        private Text _oppDiffTagText;
        private Text _oppStatusText;

        // Top-Right Minimal PC Controls
        private Button _logBtn;
        private Text _logBtnText;
        private Button _menuBtn;
        private Text _menuBtnText;

        // Bottom-Left Player Hero Medallion + Nameplate + Graveyard Shrine Bar
        private readonly Button[] _resBtns = new Button[7];
        private readonly Image[] _resIcons = new Image[7];
        private readonly Image[] _resBgs = new Image[7];
        private readonly Text[] _resTexts = new Text[7];
        private readonly int[] _resCount = new int[7];
        private readonly int[] _resCost = new int[7];
        private readonly bool[] _resValid = new bool[7];
        private Button _plyHeroBtn;
        private Image _plyHeroGlow;
        private Text _plyHpText;
        private GameObject _plyArmorGo;
        private Text _plyArmorText;
        private Text _plyNameText;
        private Text _plyStatusText;

        // Center-Bottom Floating Hexagonal "เลือกสีมานา +1" Bar
        private GameObject _manaPickBarGo;
        private readonly Button[] _hexManaBtns = new Button[7];
        private readonly Image[] _hexManaBgs = new Image[7];
        private readonly Outline[] _hexManaRims = new Outline[7];
        private Button _hexAutoPickBtn;
        private Image _hexAutoPickBg;
        private Text _hexAutoPickText;

        // Bottom-Right Command Dock: Unified Phase Rail + Player Mana Crystals + Action Buttons
        private readonly Image[] _phaseRailPills = new Image[6];
        private readonly Text[] _phaseRailTexts = new Text[6];
        private Text _plyManaTotalText;
        private readonly Text[] _manaTexts = new Text[7];
        private readonly Image[] _manaIcons = new Image[7];
        private readonly Image[] _manaCellBgs = new Image[7];
        private readonly int[] _plyManaAvail = new int[7];
        private readonly int[] _plyManaMax = new int[7];
        private readonly int[] _manaPreviewState = new int[7]; // 0=none, 1=affordable spend, 2=insufficient
        private bool _hasManaPreviewActive;
        private Button _attackAllBtn;
        private Button _quickEndTurnBtn;
        private Button _primaryBtn;
        private Image _primaryBg;
        private Text _primaryText;
        private Text _primaryHotkeyText;

        // Ornate Hover Tooltip for Mana Crystals & Graveyard Resources
        private GameObject _hudTooltipGo;
        private RectTransform _hudTooltipRect;
        private Image _hudTooltipIcon;
        private Image _hudTooltipSigil;
        private Text _hudTooltipTitle;
        private Text _hudTooltipDetail;
        private static Sprite _circularBadgeSprite;
        private static readonly Sprite[] _elementalSigilSprites = new Sprite[7];

        // Prompt Banner + Hover Card Preview + Action Log Drawer
        private GameObject _promptBanner;
        private Text _promptText;
        private GameObject _previewRoot;
        private PaintedCardFace _previewFace;
        private GameObject _previewOverflowPanel;
        private Text _previewOverflowText;
        private GameObject _logDrawer;
        private ScrollRect _logScrollRect;
        private RectTransform _logListContent;
        private Text _logCountText;
        private GameObject _logEmptyHintGo;
        private readonly List<GameObject> _logRowObjects = new List<GameObject>();
        private int _lastTurnNumber = 1;

        // Opponent Card Reveal + Emotes + Speech Bubbles + Toast Banner
        private GameObject _oppRevealRoot;
        private PaintedCardFace _revealFace;
        private Text _oppRevealActionText;
        private float _oppRevealHideTime = -1f;

        private Button _emoteToggleBtn;
        private GameObject _emotePopupGo;
        private GameObject _oppEmoteBubbleGo;
        private Text _oppEmoteBubbleText;
        private float _oppEmoteHideTime = -1f;
        private GameObject _plyEmoteBubbleGo;
        private Text _plyEmoteBubbleText;
        private float _plyEmoteHideTime = -1f;

        private GameObject _toastGo;
        private Outline _toastRim;
        private Text _toastText;
        private float _toastHideTime = -1f;

        private int? _overridePlyHp;
        private int? _overridePlyArmor;
        private int? _overrideOppHp;
        private int? _overrideOppArmor;

        // Game Feel: Hero Hit Red Vignette, Legendary Entrance Banner & Predicted Combat Hero Damage Pills
        private Image _heroHitVignetteImage;
        private Texture2D _heroHitVignetteTex;
        private Coroutine _heroHitFlashRoutine;
        private GameObject _legendaryBannerGo;
        private CanvasGroup _legendaryBannerCg;
        private Text _legendaryBannerText;
        private Coroutine _legendaryBannerRoutine;
        private GameObject _plyPredictedDmgGo;
        private Text _plyPredictedDmgText;
        private GameObject _oppPredictedDmgGo;
        private Text _oppPredictedDmgText;

        // PvE Objective & Guided Tutorial Banners
        private GameObject _pveObjectiveGo;
        private Text _pveObjectiveTitleText;
        private Text _pveObjectiveProgressText;
        private GameObject _tutorialBannerGo;
        private Text _tutorialStepText;
        private Text _tutorialTitleText;
        private Text _tutorialDetailText;
        private Button _tutorialNextBtn;
        private Text _tutorialNextBtnText;
        private Button _tutorialExitBtn;

        // Unified PC Match Menu Overlay (Esc / Gear button — also drives 3-Channel Audio Mixer, FX, Auto-Pick, Concede)
        private ArenaAudioManager _audioManager;
        private GameObject _audioMixerPopoverGo;
        private Slider _mixMasterSlider;
        private Slider _mixBgmSlider;
        private Slider _mixSfxSlider;
        private Text _mixMasterValText;
        private Text _mixBgmValText;
        private Text _mixSfxValText;
        private Text _mixMasterMuteText;
        private Text _mixBgmMuteText;
        private Text _mixSfxMuteText;
        private Image _mixMasterMuteBg;
        private Image _mixBgmMuteBg;
        private Image _mixSfxMuteBg;
        private Button _fxBtn;
        private Image _fxBg;
        private Text _fxText;
        private Button _menuAutoPickBtn;
        private Image _menuAutoPickBg;
        private Text _menuAutoPickText;
        private Button _resyncBtn;
        private Text _resyncBtnText;
        private Button _concedeBtn;
        private Text _concedeBtnText;
        private Text _buildVersionText;

        private GameObject _connBannerGo;
        private Text _connBannerText;
        private GameObject _connBannerActionsGo;
        private bool _interactionBlocked;
        private string _interactionBlockedLabel;

        private ServerMatchClockState _lastClock;
        private float _lastSyncRealtime;
        private long _lastClockKey = -1;
        private string _currentPhase = "MULLIGAN";
        private string _activePlayer = "player";
        private string _actingSeat = "player";
        private bool _oppTargetGlow;
        private bool _plyTargetGlow;
        private bool _autoPickMana = true;
        private bool _highFx = true;
        private bool _audioMuted;

        public bool AutoPickMana => _autoPickMana;
        public bool HighFx => _highFx;

        public event Action<string> OnManaColorPicked;
        public event Action<string> OnGraveyardResourceClicked;
        public event Action OnPrimaryActionClicked;
        public event Action OnAttackAllClicked;
        public event Action OnQuickEndTurnClicked;
        public event Action OnOpponentHeroClicked;
        public event Action OnPlayerHeroClicked;
        public event Action OnConcedeClicked;
        public event Action OnResyncClicked;
        public event Action OnReconnectNowClicked;
        public event Action OnReturnToLobbyClicked;
        public event Action OnAudioMuteClicked;
        public event Action<string> OnEmoteSelected;
        public event Action OnTutorialNextClicked;
        public event Action OnTutorialExitClicked;

        [SerializeField] private Transform hudCanvasRoot;
        [SerializeField] private Sprite heroOrbSprite;

        public void Configure(Transform canvasRoot, Sprite orbSprite)
        {
            hudCanvasRoot = canvasRoot;
            heroOrbSprite = orbSprite;
        }

        private void Awake()
        {
            EnsureBuilt();
        }

        public void EnsureBuilt()
        {
            if (_hudRoot != null || hudCanvasRoot == null) return;
            BuildUI(hudCanvasRoot, heroOrbSprite);
        }

        public void SetAutoPickMana(bool enabled)
        {
            _autoPickMana = enabled;
            RefreshAutoPickVisuals();
        }

        public void ConfigureAudio(ArenaAudioManager audio)
        {
            if (_audioManager != null) _audioManager.OnMixerChanged -= RefreshAudioMixerVisuals;
            _audioManager = audio;
            if (_audioManager != null) _audioManager.OnMixerChanged += RefreshAudioMixerVisuals;
            RefreshAudioMixerVisuals();
        }

        public void SetAudioMuted(bool muted)
        {
            _audioMuted = muted;
            RefreshAudioMixerVisuals();
        }

        public void OpenAudioMixerPopoverForShowcase()
        {
            EnsureBuilt();
            if (_hudRoot != null) _hudRoot.SetAsLastSibling();
            if (_audioMixerPopoverGo != null)
            {
                _audioMixerPopoverGo.SetActive(true);
                _audioMixerPopoverGo.transform.SetAsLastSibling();
            }
            RefreshAudioMixerVisuals();
        }

        public void BuildUI(Transform hudCanvas, Sprite orbSprite)
        {
            Font font = ArenaFontProvider.GetFont();

            GameObject rootGo = new GameObject("ExactMatchHudRoot");
            rootGo.transform.SetParent(hudCanvas, false);
            _hudRoot = rootGo.AddComponent<RectTransform>();
            _hudRoot.anchorMin = Vector2.zero;
            _hudRoot.anchorMax = Vector2.one;
            _hudRoot.offsetMin = Vector2.zero;
            _hudRoot.offsetMax = Vector2.zero;

            BuildTopPlates(font, orbSprite);
            BuildBottomLeftCommand(font, orbSprite);
            BuildFloatingHexManaPickBar(font);
            BuildBottomRightCommandDock(font);
            BuildPromptBanner(font);
            BuildCardHoverPreview(font);
            BuildActionLogDrawer(font);
            BuildWaveAOverlays(font);
            BuildWaveCOverlays(font);
            BuildPcMatchMenuOverlay(font);
            BuildConnectionBanner(font);
            BuildGameFeelAndCombatPreviewOverlays(font);
            BuildHudHoverTooltip(font);
            LayoutBattleCorners();

            RefreshAutoPickVisuals();
            SetHighFx(_highFx);
            SetVisible(false);
        }

        private Vector2 _lastBattleSize;
        private float _lastDensity;
        private int _readingRevision;
        private Canvas _battleCanvas;
        private bool _battleLayoutDirty = true;

        // Three non-overlapping zones. Widescreen keeps the edge controls within the board.
        private void LayoutBattleCorners()
        {
            if (!_hudRoot) return;
            Vector2 size = _hudRoot.rect.size;
            if (!_battleCanvas) _battleCanvas = _hudRoot.GetComponentInParent<Canvas>();
            float density = _battleCanvas ? _battleCanvas.scaleFactor : 1f;
            if (size.x <= 1f || (!_battleLayoutDirty && size == _lastBattleSize &&
                density == _lastDensity && _readingRevision == ReadingOptions.Revision)) return;
            _lastDensity = density;
            _readingRevision = ReadingOptions.Revision;
            _lastBattleSize = size;
            _battleLayoutDirty = false;
            float frame = Mathf.Min(size.x, 1800f);
            float edge = (size.x - frame) * .5f;
            float topEdge = Mathf.Max(0f, (size.x - 1720f) * .5f);
            float zoom = ReadingOptions.Magnification(density);
            float wing = Mathf.Min(24f + 356f * zoom, frame * .31f);
            float dockScale = Mathf.Max(.42f, (wing - 24f) / 356f);
            float handWidth = Mathf.Max(160f, frame - 2f * wing - 32f);
            foreach (RectTransform rect in _hudRoot)
            {
                switch (rect.name)
                {
                    case "MatchClockAndOppManaPlate": case "PveObjectiveBanner":
                        rect.anchorMin = rect.anchorMax = new Vector2(topEdge / size.x, rect.anchorMin.y);
                        float topScale = Mathf.Min(zoom, 1.4f, size.x / 1160f);
                        if (rect.name == "MatchClockAndOppManaPlate")
                            rect.localScale = Vector3.one * topScale;
                        else rect.anchoredPosition = new Vector2(24f, -26f - 124f * topScale);
                        break;
                    case "PlayerHeroCrest": case "PlayerNameplate": case "GraveyardResourceBar":
                    case "EmoteToggleBtn": case "EmotePopup": case "PlayerEmoteBubble":
                    case "PlyPredictedDmgPill":
                        rect.anchorMin = rect.anchorMax = new Vector2(edge / size.x, rect.anchorMin.y);
                        if (rect.name == "GraveyardResourceBar" || rect.name == "PlayerNameplate" || rect.name == "PlayerHeroCrest")
                            rect.localScale = Vector3.one * dockScale;
                        if (rect.name == "GraveyardResourceBar")
                            rect.anchoredPosition = new Vector2(24f, 20f + 76f * dockScale);
                        if (rect.name == "PlayerNameplate" || rect.name == "PlayerHeroCrest")
                            rect.anchoredPosition = new Vector2(rect.name == "PlayerNameplate" ? 70f : 57f, 14f + 36f * dockScale);
                        if (rect.name == "EmoteToggleBtn")
                            rect.anchoredPosition = new Vector2(77f + 219f * dockScale, 14f + 36f * dockScale);
                        if (rect.name == "EmotePopup")
                            rect.anchoredPosition = new Vector2(24f, 28f + 141f * dockScale);
                        if (rect.name == "PlyPredictedDmgPill")
                            rect.anchoredPosition = new Vector2(50f + 122f * dockScale, 27f + 141f * dockScale);
                        if (rect.name == "PlayerEmoteBubble")
                            rect.anchoredPosition = new Vector2(24f, 46f + 141f * dockScale);
                        break;
                    case "LogToggleBtn": case "MatchMenuBtn":
                        rect.anchorMin = rect.anchorMax = new Vector2(1f - topEdge / size.x, 1f);
                        break;
                    case "BattleCommands":
                        rect.anchoredPosition = new Vector2(-24f - edge, 22f);
                        rect.localScale = Vector3.one * dockScale;
                        break;
                }
            }
            _filterHand?.SetBattleFanWidth(handWidth);
        }

        public void SetVisible(bool visible)
        {
            if (_hudRoot != null)
                _hudRoot.gameObject.SetActive(visible);
            if (!visible)
            {
                HideHudTooltip();
                if (_filters) _filters.gameObject.SetActive(false);
                if (_manaSheet && (_kind != 0 || _rank != 0 || _shade >= 0 || _manaSheet.gameObject.activeSelf))
                {
                    _kind = _rank = 0;
                    _shade = -1;
                    FilterHand();
                    OpenBalance(false);
                }
            }
        }

        private static Sprite BattleSprite(int index, Sprite fallback)
        {
            if (!_lookedUpBattleAtlas)
            {
                _battleAtlas = Resources.Load<Texture2D>("TempleBattleHUD");
                _lookedUpBattleAtlas = true;
            }
            if (_battleAtlas == null || _battleAtlas.width != 1024 || _battleAtlas.height != 512) return fallback;

            // Authoring atlas is top-down; Unity sprite rectangles are bottom-up.
            if (BattleSprites[index] == null)
            {
                const int cell = 128;
                var rect = new Rect(index % 8 * cell, (3 - index / 8) * cell, cell, cell);
                float edge = index == PlateSprite ? 24f : index == TileSprite ? 16f : 0f;
                var border = new Vector4(edge, edge, edge, edge);
                BattleSprites[index] = Sprite.Create(_battleAtlas, rect, new Vector2(0.5f, 0.5f),
                    100f, 0, SpriteMeshType.FullRect, border);
            }
            return BattleSprites[index];
        }

        private static bool DressPlate(RectTransform panel, int spriteIndex = PlateSprite)
        {
            Sprite plate = BattleSprite(spriteIndex, null);
            if (plate == null) return false;
            Image img = panel.GetComponent<Image>();
            img.sprite = plate;
            img.type = Image.Type.Sliced;
            img.color = Color.white;
            return true;
        }

        private static Sprite GetElementalSigilSprite(int colorIndex)
        {
            if (colorIndex < 0 || colorIndex >= 7) return null;
            if (_elementalSigilSprites[colorIndex] != null) return _elementalSigilSprites[colorIndex];

            const int size = 64;
            var tex = new Texture2D(size, size, TextureFormat.RGBA32, false)
            {
                name = $"ExactHud_ElementalSigil_{ColorOrder[colorIndex]}",
                wrapMode = TextureWrapMode.Clamp,
                filterMode = FilterMode.Bilinear,
                hideFlags = HideFlags.DontUnloadUnusedAsset
            };
            var px = new Color32[size * size];
            float half = size * 0.5f;

            for (int y = 0; y < size; y++)
            {
                float ny = ((y + 0.5f) - half) / (half - 4f); // -1 bottom .. +1 top
                for (int x = 0; x < size; x++)
                {
                    float nx = ((x + 0.5f) - half) / (half - 4f); // -1 left .. +1 right
                    float sdf = EvaluateElementalSigilSdf(colorIndex, nx, ny);

                    float fillA = Mathf.Clamp01(0.5f - sdf * 22f);
                    float haloA = Mathf.Clamp01(0.5f - (sdf - 0.11f) * 16f);
                    if (haloA <= 0.01f)
                    {
                        px[y * size + x] = new Color32(0, 0, 0, 0);
                        continue;
                    }

                    // Crisp dark obsidian rim + luminous ivory-white elemental glyph
                    Color32 haloCol = new Color32(8, 11, 20, 225);
                    Color32 coreCol = new Color32(255, 252, 240, 255);
                    Color32 finalCol = Color32.Lerp(haloCol, coreCol, fillA);
                    finalCol.a = (byte)Mathf.RoundToInt(Mathf.Max(haloA * 0.88f, fillA) * 255f);
                    px[y * size + x] = finalCol;
                }
            }

            tex.SetPixels32(px);
            tex.Apply(false, true);
            Sprite sp = Sprite.Create(tex, new Rect(0, 0, size, size), new Vector2(0.5f, 0.5f), 100f);
            sp.hideFlags = HideFlags.DontUnloadUnusedAsset;
            _elementalSigilSprites[colorIndex] = sp;
            return sp;
        }

        private static float EvaluateElementalSigilSdf(int colorIndex, float nx, float ny)
        {
            float ax = Mathf.Abs(nx);
            float r = Mathf.Sqrt(nx * nx + ny * ny);
            switch (colorIndex)
            {
                case 0: // YELLOW: 6-tooth Gear / Cog
                {
                    float ang = Mathf.Atan2(ny, nx);
                    float tooth = Mathf.Max(0f, Mathf.Cos(ang * 6f)) * 0.16f;
                    float outer = r - (0.50f + tooth);
                    float bore = 0.21f - r;
                    return Mathf.Max(outer, bore);
                }
                case 1: // WHITE: 4-Point Radiant Sun Starburst
                {
                    float star = Mathf.Pow(ax, 0.56f) + Mathf.Pow(Mathf.Abs(ny), 0.56f) - 0.86f;
                    return star * 0.85f;
                }
                case 2: // BLUE: Water Droplet
                {
                    float t = Mathf.Clamp01((0.68f - ny) / 1.34f);
                    float halfW = 0.54f * Mathf.Pow(t, 0.68f) * Mathf.Sqrt(Mathf.Clamp01(1.18f - t * 0.35f));
                    float dx = ax - halfW;
                    float dy = Mathf.Max(-0.66f - ny, ny - 0.68f);
                    return Mathf.Max(dx, dy);
                }
                case 3: // BLACK: Skull
                {
                    float cranium = Mathf.Sqrt(nx * nx + (ny - 0.16f) * (ny - 0.16f)) - 0.52f;
                    float jaw = Mathf.Max(ax - 0.30f, Mathf.Max(-0.62f - ny, ny + 0.04f));
                    float baseSkull = Mathf.Min(cranium, jaw);
                    float eyeL = 0.135f - Mathf.Sqrt((nx + 0.21f) * (nx + 0.21f) + (ny - 0.08f) * (ny - 0.08f));
                    float eyeR = 0.135f - Mathf.Sqrt((nx - 0.21f) * (nx - 0.21f) + (ny - 0.08f) * (ny - 0.08f));
                    float nose = 0.085f - Mathf.Sqrt(nx * nx + (ny + 0.17f) * (ny + 0.17f));
                    return Mathf.Max(baseSkull, Mathf.Max(Mathf.Max(eyeL, eyeR), nose));
                }
                case 4: // RED: Flame
                {
                    float curveX = nx - Mathf.Sin((ny + 0.4f) * 3.0f) * 0.08f;
                    float t = Mathf.Clamp01((0.72f - ny) / 1.40f);
                    float halfW = 0.56f * Mathf.Pow(t, 0.58f) * (1.0f - 0.24f * Mathf.Max(0f, t - 0.55f));
                    float outerFlame = Mathf.Max(Mathf.Abs(curveX) - halfW, Mathf.Max(-0.68f - ny, ny - 0.72f));
                    float innerHollow = 0.15f - Mathf.Sqrt(nx * nx + (ny + 0.30f) * (ny + 0.30f) * 0.75f);
                    return Mathf.Max(outerFlame, innerHollow);
                }
                case 5: // GREEN: Botanical Leaf
                {
                    float cos45 = 0.7071f;
                    float u = (nx + ny) * cos45;
                    float v = (-nx + ny) * cos45;
                    float leaf = Mathf.Max(Mathf.Abs(v) - (0.44f * Mathf.Max(0f, 1.0f - (u * u) / 0.56f)), Mathf.Abs(u) - 0.74f);
                    float stemCut = (u < 0.45f && u > -0.58f) ? (0.045f - Mathf.Abs(v)) : -1f;
                    return Mathf.Max(leaf, stemCut);
                }
                default: // GRAY: Hourglass
                {
                    float topBar = Mathf.Max(ax - 0.46f, Mathf.Abs(ny - 0.56f) - 0.085f);
                    float botBar = Mathf.Max(ax - 0.46f, Mathf.Abs(ny + 0.56f) - 0.085f);
                    float waistW = 0.08f + 0.34f * Mathf.Clamp01(Mathf.Abs(ny) / 0.50f);
                    float chamber = Mathf.Max(ax - waistW, Mathf.Abs(ny) - 0.52f);
                    return Mathf.Min(Mathf.Min(topBar, botBar), chamber);
                }
            }
        }

        private static Image AddManaCrystalIcon(RectTransform parent, string name, int colorIndex, float size, Vector2 pos, Color fallbackColor)
        {
            Image crystal = AddBattleIcon(parent, name, colorIndex, size, pos, fallbackColor);
            Sprite sigil = GetElementalSigilSprite(colorIndex);
            if (crystal != null && sigil != null)
            {
                RectTransform sigilRect = UiFactory.CreatePanel(crystal.rectTransform, "ElementalSigil",
                    new Vector2(0.5f, 0.5f), new Vector2(0.5f, 0.5f), new Vector2(0.5f, 0.5f),
                    Vector2.zero, new Vector2(size * 0.58f, size * 0.58f), Color.white, null, false);
                Image sigilImg = sigilRect.GetComponent<Image>();
                sigilImg.sprite = sigil;
                sigilImg.type = Image.Type.Simple;
                sigilImg.raycastTarget = false;
            }
            return crystal;
        }

        private static Image AddBattleIcon(RectTransform parent, string name, int spriteIndex, float size, Vector2 pos, Color fallbackColor)
        {
            Sprite icon = BattleSprite(spriteIndex, null);
            RectTransform rect = UiFactory.CreatePanel(parent, name, new Vector2(0.5f, 0.5f), new Vector2(0.5f, 0.5f),
                new Vector2(0.5f, 0.5f), pos, new Vector2(size, size), icon != null ? Color.white : fallbackColor, null, false);
            Image img = rect.GetComponent<Image>();
            img.sprite = icon != null ? icon : FantasyUiArt.CircleSprite;
            img.type = Image.Type.Simple;
            return img;
        }

        private static void PaintMana(Image icon, Text count, int value, int max, bool showMax)
        {
            if (count != null)
            {
                count.text = showMax ? $"{value}/{max}" : value.ToString();
                count.color = value > 0 ? InkWhite : DimValue;
            }
            if (icon != null)
            {
                float alpha = value > 0 ? 1f : max > 0 ? 0.70f : 0.42f;
                Color color = icon.color;
                color.a = alpha;
                icon.color = color;

                Transform sigilTf = icon.transform.Find("ElementalSigil");
                if (sigilTf != null && sigilTf.TryGetComponent<Image>(out var sigilImg))
                {
                    Color sc = sigilImg.color;
                    sc.a = value > 0 ? 1f : max > 0 ? 0.80f : 0.52f;
                    sigilImg.color = sc;
                }
            }
        }

        private static Sprite GetCircularBadgeSprite()
        {
            if (_circularBadgeSprite != null) return _circularBadgeSprite;
            const int w = 48;
            const int h = 32;
            var tex = new Texture2D(w, h, TextureFormat.RGBA32, false)
            {
                name = "ExactHud_CircularGoldBadge",
                wrapMode = TextureWrapMode.Clamp,
                filterMode = FilterMode.Bilinear,
                hideFlags = HideFlags.DontUnloadUnusedAsset
            };
            var px = new Color32[w * h];
            float rx = w * 0.5f - 1.5f;
            float ry = h * 0.5f - 1.5f;
            float r = ry;
            float straightHalf = rx - r;
            Color32 fill = new Color32(10, 14, 24, 244);
            Color32 rimDark = new Color32(138, 102, 38, 255);
            Color32 rimBright = new Color32(236, 196, 102, 255);

            for (int y = 0; y < h; y++)
            {
                float dy = (y + 0.5f) - h * 0.5f;
                float v = (y + 0.5f) / h;
                for (int x = 0; x < w; x++)
                {
                    float dx = Mathf.Abs((x + 0.5f) - w * 0.5f);
                    float cx = Mathf.Max(0f, dx - straightHalf);
                    float dist = Mathf.Sqrt(cx * cx + dy * dy) - r;
                    if (dist > 1.0f)
                    {
                        px[y * w + x] = new Color32(0, 0, 0, 0);
                    }
                    else if (dist > -1.8f)
                    {
                        float a = Mathf.Clamp01(0.8f - dist);
                        Color32 rim = Color32.Lerp(rimDark, rimBright, Mathf.Clamp01(v * 0.85f + 0.15f));
                        rim.a = (byte)Mathf.RoundToInt(a * 255f);
                        px[y * w + x] = rim;
                    }
                    else
                    {
                        px[y * w + x] = fill;
                    }
                }
            }
            tex.SetPixels32(px);
            tex.Apply(false, true);
            _circularBadgeSprite = Sprite.Create(tex, new Rect(0, 0, w, h), new Vector2(0.5f, 0.5f), 100f, 0, SpriteMeshType.FullRect, new Vector4(15f, 10f, 15f, 10f));
            _circularBadgeSprite.hideFlags = HideFlags.DontUnloadUnusedAsset;
            return _circularBadgeSprite;
        }

        private static Text CreateBadgeNumberPill(RectTransform parent, Font font, Vector2 pos, Vector2 size, int fontSize, int minFontSize, Color initialColor, string initialText)
        {
            RectTransform pill = UiFactory.CreatePanel(parent, "CountBadge",
                new Vector2(0.5f, 0.5f), new Vector2(0.5f, 0.5f), new Vector2(0.5f, 0.5f),
                pos, size, Color.white, null, false);
            Image bg = pill.GetComponent<Image>();
            bg.sprite = GetCircularBadgeSprite();
            bg.type = Image.Type.Sliced;
            bg.raycastTarget = false;

            // Allow room for the font's line height while keeping the visible digits inside the rim.
            Text txt = UiFactory.CreateText(pill, "Val", font, fontSize, FontStyle.Bold, TextAnchor.MiddleCenter,
                initialColor, initialText, Vector2.zero, Vector2.one, new Vector2(2f, -1f), new Vector2(-2f, 1f));
            txt.horizontalOverflow = HorizontalWrapMode.Wrap;
            txt.verticalOverflow = VerticalWrapMode.Truncate;
            txt.resizeTextForBestFit = true;
            txt.resizeTextMinSize = minFontSize;
            txt.resizeTextMaxSize = fontSize;
            return txt;
        }

        private void BindHoverTooltip(GameObject targetGo, Action onEnter)
        {
            if (targetGo == null || onEnter == null) return;
            EventTrigger trigger = targetGo.GetComponent<EventTrigger>() ?? targetGo.AddComponent<EventTrigger>();
            var enterEntry = new EventTrigger.Entry { eventID = EventTriggerType.PointerEnter };
            enterEntry.callback.AddListener(_ => onEnter());
            trigger.triggers.Add(enterEntry);

            var exitEntry = new EventTrigger.Entry { eventID = EventTriggerType.PointerExit };
            exitEntry.callback.AddListener(_ => HideHudTooltip());
            trigger.triggers.Add(exitEntry);
        }

        private void BuildHudHoverTooltip(Font font)
        {
            RectTransform tip = UiFactory.CreatePanel(_hudRoot, "HudIconHoverTooltip",
                new Vector2(0.5f, 0.5f), new Vector2(0.5f, 0.5f), new Vector2(0.5f, 0.5f),
                Vector2.zero, new Vector2(218f, 64f),
                new Color(0.05f, 0.07f, 0.12f, 0.96f),
                new Color(0.88f, 0.72f, 0.34f, 0.92f), false);
            UiFactory.AddDepthShadow(tip.gameObject, 3f);

            RectTransform iconRect = UiFactory.CreatePanel(tip, "TooltipIcon",
                new Vector2(0f, 0.5f), new Vector2(0f, 0.5f), new Vector2(0f, 0.5f),
                new Vector2(12f, 0f), new Vector2(30f, 30f), Color.white, null, false);
            _hudTooltipIcon = iconRect.GetComponent<Image>();
            _hudTooltipIcon.type = Image.Type.Simple;
            _hudTooltipIcon.raycastTarget = false;

            RectTransform sigilRect = UiFactory.CreatePanel(iconRect, "TooltipSigil",
                new Vector2(0.5f, 0.5f), new Vector2(0.5f, 0.5f), new Vector2(0.5f, 0.5f),
                Vector2.zero, new Vector2(17f, 17f), Color.white, null, false);
            _hudTooltipSigil = sigilRect.GetComponent<Image>();
            _hudTooltipSigil.type = Image.Type.Simple;
            _hudTooltipSigil.raycastTarget = false;
            _hudTooltipSigil.enabled = false;

            _hudTooltipTitle = UiFactory.CreateFixedText(tip, "TooltipTitle", font, 12, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(1f, 0.91f, 0.62f, 1f), "",
                new Vector2(0f, 1f), new Vector2(50f, -10f), new Vector2(158f, 22f));
            _hudTooltipTitle.horizontalOverflow = HorizontalWrapMode.Overflow;

            _hudTooltipDetail = UiFactory.CreateFixedText(tip, "TooltipDetail", font, 11, FontStyle.Normal, TextAnchor.MiddleLeft,
                new Color(0.86f, 0.91f, 0.98f, 1f), "",
                new Vector2(0f, 0f), new Vector2(50f, 10f), new Vector2(158f, 20f));
            _hudTooltipDetail.horizontalOverflow = HorizontalWrapMode.Overflow;

            _hudTooltipRect = tip;
            _hudTooltipGo = tip.gameObject;
            _hudTooltipGo.SetActive(false);
        }

        private void ShowHudTooltip(RectTransform anchorTarget, Sprite icon, Color iconTint, string title, string detail, bool placeBelow, Sprite sigilOverlay = null)
        {
            if (_hudTooltipGo == null || _hudTooltipRect == null || _hudRoot == null || anchorTarget == null) return;

            if (_hudTooltipIcon != null)
            {
                _hudTooltipIcon.sprite = icon != null ? icon : FantasyUiArt.CircleSprite;
                _hudTooltipIcon.color = icon != null ? new Color(iconTint.r, iconTint.g, iconTint.b, 1f) : iconTint;
            }
            if (_hudTooltipSigil != null)
            {
                _hudTooltipSigil.sprite = sigilOverlay;
                _hudTooltipSigil.enabled = sigilOverlay != null;
            }
            if (_hudTooltipTitle != null) _hudTooltipTitle.text = title ?? "";
            if (_hudTooltipDetail != null) _hudTooltipDetail.text = detail ?? "";

            Vector3 localPos = _hudRoot.InverseTransformPoint(anchorTarget.position);
            Vector3 topEdgeInHud = _hudRoot.InverseTransformPoint(
                anchorTarget.TransformPoint(new Vector3(0f, anchorTarget.rect.height * 0.5f, 0f)));
            float halfTargetH = Mathf.Abs(topEdgeInHud.y - localPos.y);
            float halfTipH = _hudTooltipRect.sizeDelta.y * 0.5f;
            float halfTipW = _hudTooltipRect.sizeDelta.x * 0.5f;
            float halfRootW = _hudRoot.rect.width * 0.5f;

            float x = Mathf.Clamp(localPos.x, -halfRootW + halfTipW + 12f, halfRootW - halfTipW - 12f);
            float y = placeBelow
                ? (localPos.y - halfTargetH - halfTipH - 10f)
                : (localPos.y + halfTargetH + halfTipH + 10f);

            _hudTooltipRect.anchoredPosition = new Vector2(x, y);
            _hudTooltipGo.transform.SetAsLastSibling();
            _hudTooltipGo.SetActive(true);
        }

        private void HideHudTooltip()
        {
            if (_hudTooltipGo != null && _hudTooltipGo.activeSelf)
                _hudTooltipGo.SetActive(false);
        }

        private void BuildTopPlates(Font font, Sprite orbSprite)
        {
            Color plateBg = new Color(0.05f, 0.07f, 0.12f, 0.90f);
            Color goldRim = new Color(0.88f, 0.72f, 0.34f, 0.78f);

            // Top-Left Unified Match Info & Opponent Mana Plate (1.20x scale)
            RectTransform topLeftPlate = UiFactory.CreatePanel(_hudRoot, "MatchClockAndOppManaPlate",
                new Vector2(0f, 1f), new Vector2(0f, 1f), new Vector2(0f, 1f),
                new Vector2(24f, -18f), new Vector2(374f, 124f), plateBg, goldRim, false);
            topLeftPlate.localScale = Vector3.one * 1.20f;
            DressPlate(topLeftPlate);
            UiFactory.AddDepthShadow(topLeftPlate.gameObject);

            _roundTurnText = UiFactory.CreateFixedText(topLeftPlate, "RoundTurn", font, 14, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(1f, 0.89f, 0.56f, 1f), "รอบ 1 • T1",
                new Vector2(0f, 1f), new Vector2(18f, -19f), new Vector2(106f, 24f));

            _chessClockText = UiFactory.CreateFixedText(topLeftPlate, "ChessClock", font, 12, FontStyle.Bold, TextAnchor.MiddleRight,
                new Color(0.84f, 0.93f, 1f, 1f), "ตา 1:30  |  AI 15:00 · คุณ 15:00",
                new Vector2(1f, 1f), new Vector2(-16f, -19f), new Vector2(208f, 24f));

            // Subtle divider line inside Top-Left plate
            GameObject divGo = new GameObject("Divider");
            divGo.transform.SetParent(topLeftPlate, false);
            RectTransform divRect = divGo.AddComponent<RectTransform>();
            divRect.anchorMin = new Vector2(0f, 1f);
            divRect.anchorMax = new Vector2(1f, 1f);
            divRect.pivot = new Vector2(0.5f, 1f);
            divRect.anchoredPosition = new Vector2(0f, -40f);
            divRect.sizeDelta = new Vector2(-28f, 1f);
            Image divImg = divGo.AddComponent<Image>();
            divImg.color = new Color(0.88f, 0.72f, 0.34f, 0.25f);
            divImg.raycastTarget = false;

            _oppManaTotalText = UiFactory.CreateFixedText(topLeftPlate, "OppManaTotal", font, 21, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(0.76f, 0.89f, 1f, 1f), "✦ 0",
                new Vector2(0f, 0f), new Vector2(14f, 25f), new Vector2(60f, 34f));

            for (int i = 0; i < 7; i++)
            {
                int idx = i;
                Color manaCol = StreamingCardCatalog.GetManaUnityColor(ColorOrder[i]);
                RectTransform cell = UiFactory.CreatePanel(topLeftPlate, $"OppCrystal_{ColorShort[i]}",
                    Vector2.zero, Vector2.zero, new Vector2(0f, 0.5f),
                    new Vector2(76f + i * 41f, 42f), new Vector2(39f, 68f), Color.clear, null, true);
                _oppManaIcons[i] = AddManaCrystalIcon(cell, "Crystal", i, 30f, new Vector2(0f, 17f), manaCol);
                _oppManaCounts[i] = CreateBadgeNumberPill(cell, font, new Vector2(0f, -17f), new Vector2(39f, 30f), 19, 12, DimValue, "0");
                BindHoverTooltip(cell.gameObject, () =>
                {
                    Sprite sp = _oppManaIcons[idx] != null ? _oppManaIcons[idx].sprite : null;
                    ShowHudTooltip(cell, sp, Color.white,
                        $"มานาคู่ต่อสู้ (สี{ColorThai[idx]})",
                        $"คงเหลือ: {_oppManaAvail[idx]}",
                        placeBelow: true,
                        sigilOverlay: GetElementalSigilSprite(idx));
                });
            }

            // Top-Center Opponent Card-Back Fan (symmetrically tucked along top center-right)
            GameObject fanGo = new GameObject("OpponentCardBackFan");
            fanGo.transform.SetParent(_hudRoot, false);
            _oppCardBackFanRoot = fanGo.AddComponent<RectTransform>();
            _oppCardBackFanRoot.anchorMin = new Vector2(0.5f, 1f);
            _oppCardBackFanRoot.anchorMax = new Vector2(0.5f, 1f);
            _oppCardBackFanRoot.pivot = new Vector2(0.5f, 1f);
            _oppCardBackFanRoot.anchoredPosition = new Vector2(148f, 4f);
            _oppCardBackFanRoot.sizeDelta = new Vector2(320f, 58f);

            // Top-Center-Left Opponent Nameplate + Overlapping Sculpted Hero Medallion
            RectTransform oppInfoPlate = UiFactory.CreatePanel(_hudRoot, "OpponentNameplate",
                new Vector2(0.5f, 1f), new Vector2(0.5f, 1f), new Vector2(0f, 0.5f),
                new Vector2(-248f, -48f), new Vector2(226f, 54f), plateBg, goldRim, false);
            DressPlate(oppInfoPlate);
            UiFactory.AddDepthShadow(oppInfoPlate.gameObject);

            _oppNameText = UiFactory.CreateFixedText(oppInfoPlate, "OppName", font, 13, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(0.98f, 0.93f, 0.82f, 1f), "คู่ต่อสู้",
                new Vector2(0f, 1f), new Vector2(38f, -6f), new Vector2(116f, 20f));

            _oppDiffTagText = UiFactory.CreateFixedText(oppInfoPlate, "OppTag", font, 11, FontStyle.Bold, TextAnchor.MiddleRight,
                new Color(0.86f, 0.72f, 1f, 0.92f), "AI: Hard",
                new Vector2(1f, 1f), new Vector2(-10f, -7f), new Vector2(64f, 18f));

            _oppStatusText = UiFactory.CreateFixedText(oppInfoPlate, "OpponentStatus", font, 11, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(1f, 0.76f, 0.44f, 1f), "",
                new Vector2(0f, 0f), new Vector2(38f, 6f), new Vector2(178f, 18f));

            CreateHeroMedallion(_hudRoot, "OpponentHeroCrest", new Vector2(0.5f, 1f), new Vector2(-264f, -48f), 64f, OpponentCrestSprite,
                new Color(0.58f, 0.12f, 0.15f, 0.98f), new Color(1f, 0.80f, 0.34f, 1f), orbSprite, font, "40",
                out _oppHeroBtn, out _oppHeroGlow, out _oppHpText, out _oppArmorGo, out _oppArmorText);
            _oppHeroBtn.onClick.AddListener(() => OnOpponentHeroClicked?.Invoke());

            // Top-Right Minimal PC Corner Controls: [Log] & [Menu]
            _logBtn = CreateChamferPillButton(_hudRoot, "LogToggleBtn", font, ArcaneLocale.T("บันทึก [L]", "Log [L]"), 12,
                new Vector2(1f, 1f), new Vector2(1f, 1f), new Vector2(-124f, -18f), new Vector2(88f, 34f),
                plateBg, new Color(0.95f, 0.90f, 0.76f, 1f), goldRim, out _, out _logBtnText);
            _logBtn.onClick.AddListener(() => { if (_logDrawer != null) _logDrawer.SetActive(!_logDrawer.activeSelf); });

            _menuBtn = CreateChamferPillButton(_hudRoot, "MatchMenuBtn", font, ArcaneLocale.T("⚙ เมนู", "⚙ Menu"), 12,
                new Vector2(1f, 1f), new Vector2(1f, 1f), new Vector2(-24f, -18f), new Vector2(92f, 34f),
                new Color(0.09f, 0.12f, 0.20f, 0.94f), new Color(1f, 0.90f, 0.56f, 1f), goldRim, out _, out _menuBtnText);
            _menuBtn.onClick.AddListener(ToggleMatchMenu);
        }

        private void BuildBottomLeftCommand(Font font, Sprite orbSprite)
        {
            Color plateBg = new Color(0.05f, 0.07f, 0.12f, 0.92f);
            Color goldRim = new Color(0.88f, 0.72f, 0.34f, 0.80f);

            // Docked Graveyard Resource Shrine Bar above Player Hero Nameplate (Style 2 Compact + Hover Tooltip, 1.20x scale)
            RectTransform resBar = UiFactory.CreatePanel(_hudRoot, "GraveyardResourceBar",
                new Vector2(0f, 0f), new Vector2(0f, 0f), new Vector2(0f, 0f),
                new Vector2(24f, 90f), new Vector2(356f, 68f), plateBg, goldRim, true);
            resBar.localScale = Vector3.one;
            DressPlate(resBar);
            UiFactory.AddDepthShadow(resBar.gameObject);
            for (int i = 0; i < 7; i++)
            {
                int idx = i;
                string colorKey = ColorOrder[i];
                Color c = StreamingCardCatalog.GetManaUnityColor(colorKey);
                _resBtns[i] = UiFactory.CreateButton(resBar, $"Res_{colorKey}", font, "", 10,
                    new Vector2(0f, 0.5f), new Vector2(8f + i * 49f, 0f), new Vector2(46f, 54f),
                    new Color(0.10f, 0.12f, 0.18f), InkWhite, null, out _resBgs[i], out Text dummyResTxt);
                dummyResTxt.gameObject.SetActive(false);
                RectTransform rRect = _resBtns[i].GetComponent<RectTransform>();
                rRect.anchorMin = new Vector2(0f, 0.5f);
                rRect.anchorMax = new Vector2(0f, 0.5f);
                rRect.pivot = new Vector2(0f, 0.5f);
                rRect.anchoredPosition = new Vector2(8f + i * 49f, 0f);
                DressPlate(rRect, TileSprite);
                _resIcons[i] = AddBattleIcon(rRect, "ResourceSeal", ResourceSpriteStart + i, 25f, new Vector2(0f, 13f), c);
                _resTexts[i] = CreateBadgeNumberPill(rRect, font, new Vector2(0f, -13f), new Vector2(46f, 26f), 17, 12, DimValue, "0/1");

                string captured = colorKey;
                _resBtns[i].onClick.AddListener(() => OnGraveyardResourceClicked?.Invoke(captured));
                BindHoverTooltip(rRect.gameObject, () =>
                {
                    Sprite sp = _resIcons[idx] != null ? _resIcons[idx].sprite : null;
                    int cost = _resCost[idx] > 0 ? _resCost[idx] : 1;
                    string detail = _resValid[idx]
                        ? $"มีอยู่: {_resCount[idx]} / ใช้ {cost}  • กดเพื่อใช้งาน"
                        : $"มีอยู่: {_resCount[idx]} / ใช้ {cost}";
                    ShowHudTooltip(rRect, sp, Color.white,
                        $"{ResourceShort[idx]} (สี{ColorThai[idx]})",
                        detail,
                        placeBelow: false);
                });
            }

            // Player Nameplate + Sculpted Emerald-Gold Medallion + Compact Emote Trigger
            RectTransform plyPlate = UiFactory.CreatePanel(_hudRoot, "PlayerNameplate",
                new Vector2(0f, 0f), new Vector2(0f, 0f), new Vector2(0f, 0.5f),
                new Vector2(70f, 49f), new Vector2(219f, 47f), plateBg, goldRim, false);
            DressPlate(plyPlate);
            UiFactory.AddDepthShadow(plyPlate.gameObject);

            _plyNameText = UiFactory.CreateFixedText(plyPlate, "PlayerName", font, 14, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(0.99f, 0.94f, 0.80f, 1f), "ผู้ท้าชิง (คุณ)",
                new Vector2(0f, 1f), new Vector2(40f, -6f), new Vector2(198f, 20f));

            _plyStatusText = UiFactory.CreateFixedText(plyPlate, "PlayerStatus", font, 11, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(1f, 0.76f, 0.44f, 1f), "",
                new Vector2(0f, 0f), new Vector2(40f, 6f), new Vector2(198f, 18f));

            CreateHeroMedallion(_hudRoot, "PlayerHeroCrest", new Vector2(0f, 0f), new Vector2(57f, 49f), 67f, PlayerCrestSprite,
                new Color(0.10f, 0.46f, 0.30f, 0.98f), new Color(1f, 0.84f, 0.36f, 1f), orbSprite, font, "40",
                out _plyHeroBtn, out _plyHeroGlow, out _plyHpText, out _plyArmorGo, out _plyArmorText);
            _plyHeroBtn.onClick.AddListener(() => OnPlayerHeroClicked?.Invoke());
        }

        private void BuildFloatingHexManaPickBar(Font font)
        {
            RectTransform bar = UiFactory.CreatePanel(_hudRoot, "FloatingHexManaPickBar",
                new Vector2(0.5f, 0f), new Vector2(0.5f, 0f), new Vector2(0.5f, 0f),
                new Vector2(0f, 396f), new Vector2(692f, 68f),
                new Color(0.05f, 0.07f, 0.13f, 0.95f),
                new Color(0.96f, 0.78f, 0.32f, 0.92f), true);
            UiFactory.AddDepthShadow(bar.gameObject);
            DressPlate(bar);
            _manaPickBarGo = bar.gameObject;

            UiFactory.CreateFixedText(bar, "Label", font, 13, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(1f, 0.89f, 0.48f, 1f), "✦ เลือกสีมานา +1",
                new Vector2(0f, 0.5f), new Vector2(18f, 0f), new Vector2(126f, 26f));

            for (int i = 0; i < 7; i++)
            {
                string colorKey = ColorOrder[i];
                Color c = StreamingCardCatalog.GetManaUnityColor(colorKey);
                _hexManaBtns[i] = UiFactory.CreateHexButton(bar, $"HexMana_{colorKey}", font, ColorThai[i], 11,
                    new Vector2(0f, 0.5f), new Vector2(148f + i * 56f, 0f), new Vector2(50f, 52f),
                    new Color(c.r * 0.42f + 0.10f, c.g * 0.42f + 0.10f, c.b * 0.42f + 0.10f, 0.98f),
                    Color.white, new Color(c.r, c.g, c.b, 0.95f),
                    out _hexManaBgs[i], out Text manaLabel);
                var pickRect = _hexManaBtns[i].GetComponent<RectTransform>();
                Sprite plate = BattleSprite(TileSprite, null);
                if (plate != null)
                {
                    _hexManaBgs[i].sprite = plate;
                    _hexManaBgs[i].type = Image.Type.Sliced;
                    _hexManaBgs[i].color = Color.white;
                }
                AddManaCrystalIcon(pickRect, "ChoiceCrystal", i, 29f, new Vector2(0f, 8f), c);
                manaLabel.rectTransform.anchorMax = new Vector2(1f, 0.34f);
                manaLabel.rectTransform.offsetMin = Vector2.zero;
                manaLabel.rectTransform.offsetMax = Vector2.zero;
                _hexManaRims[i] = _hexManaBtns[i].GetComponent<Outline>();

                string captured = colorKey;
                _hexManaBtns[i].onClick.AddListener(() => OnManaColorPicked?.Invoke(captured));
            }

            _hexAutoPickBtn = CreateChamferPillButton(bar, "HexAutoPickCheck", font, "☑ Auto-Pick สีหลัก", 11,
                new Vector2(1f, 0.5f), new Vector2(1f, 0.5f), new Vector2(-14f, 0f), new Vector2(134f, 36f),
                new Color(0.12f, 0.24f, 0.24f, 0.96f), new Color(0.86f, 0.98f, 0.92f, 1f),
                new Color(0.42f, 0.80f, 0.65f, 0.72f), out _hexAutoPickBg, out _hexAutoPickText);
            _hexAutoPickBtn.onClick.AddListener(ToggleAutoPick);

            _manaPickBarGo.SetActive(false);
        }

        private HandControllerUI _filterHand;
        private RectTransform _manaSheet;
        private RectTransform _commands, _filters;
        private Text _filterToggle;
        private readonly Text[] _balance = new Text[7];
        private readonly Image[] _filterFaces = new Image[10];
        private readonly Text[] _filterLabels = new Text[10];
        private Text _fold;
        private int _kind, _rank, _shade = -1;

        internal void BindBattleHand(HandControllerUI hand)
        {
            _filterHand = hand;
            _battleLayoutDirty = true;
            LayoutBattleCorners();
        }

        private void FilterHand()
        {
            for (int i = 0; i < _filterFaces.Length; i++)
            {
                bool on = i < 4 ? i == _kind : i == 9 ? false : i - 4 == _rank;
                _filterFaces[i].color = on ? new Color(1,.71f,.26f) : new Color(.12f,.10f,.14f,.98f);
                _filterLabels[i].color = on ? new Color(.13f,.065f,.02f) : InkWhite;
            }
            for (int i = 0; i < 7; i++)
                _balance[i].color = i == _shade ? new Color(1,.77f,.31f) : InkWhite;
            _filterLabels[9].text = _shade < 0 ? "ล้าง" : ColorThai[_shade]+" ×";
            _filterToggle.text = _kind != 0 || _rank != 0 || _shade >= 0 ? "กรองอยู่ •" : "ตัวกรอง";
            _filterHand?.FocusCards(_kind, _rank, _shade < 0 ? null : ColorOrder[_shade]);
        }

        private void OpenBalance(bool show)
        {
            if (show) _filters.gameObject.SetActive(false);
            _manaSheet.gameObject.SetActive(show);
            _fold.text = show ? "ปิด  −" : "มานา  +";
            HideHudTooltip();
        }

        private void BuildHandTools(RectTransform dock, Font font)
        {
            var gold = new Color(.88f,.65f,.30f,.91f);
            var dark = new Color(.085f,.064f,.095f,.98f);
            var br = new Vector2(1,0);
            var bar = _filters = UiFactory.CreatePanel(_commands, "HandFilters", br,br,br,
                new Vector2(0,165), new Vector2(356,76), dark,gold,true);
            var filterButton = CreateChamferPillButton(_commands, "ToggleFilters", font, "ตัวกรอง", 14,
                br,br,new Vector2(0,127),new Vector2(85,32),dark,InkWhite,gold,out _,out _filterToggle);
            filterButton.onClick.AddListener(() =>
            {
                OpenBalance(false);
                bar.gameObject.SetActive(!bar.gameObject.activeSelf);
            });
            bar.gameObject.SetActive(false);
            DressPlate(bar);
            string[] titles = {"ทั้งหมด","สิ่งมีชีวิต","เวทมนตร์","สนาม","ทุกระดับ","ทั่วไป","แรร์","อีพิก","ตำนาน","ล้าง"};
            for (int i = 0; i < titles.Length; i++)
            {
                int ix = i;
                float w = i < 4 ? 87 : 57;
                var btn = CreateChamferPillButton(bar,"Filter"+i,font,titles[i],i<4?13:11,
                    Vector2.zero,Vector2.zero,new Vector2(5+(i<4?i:i-4)*w,i<4?39:5),
                    new Vector2(w-3,31),dark,InkWhite,gold,out _filterFaces[i],out _filterLabels[i]);
                btn.onClick.AddListener(() =>
                {
                    if (ix == 9) { _kind = _rank = 0; _shade = -1; }
                    else if (ix < 4) _kind = ix;
                    else _rank = ix-4;
                    FilterHand();
                    OpenBalance(false);
                    bar.gameObject.SetActive(false);
                });
            }
            var toggle = CreateChamferPillButton(dock,"ExpandMana",font,"มานา  +",11,
                Vector2.zero,Vector2.zero,new Vector2(8,5),new Vector2(82,22),dark,InkWhite,gold,out _,out _fold);
            toggle.onClick.AddListener(() => OpenBalance(!_manaSheet.gameObject.activeSelf));
            _manaSheet = UiFactory.CreatePanel(_commands,"ManaBreakdown",br,br,br,
                new Vector2(0,165),new Vector2(254,281),dark,gold,true);
            DressPlate(_manaSheet);
            UiFactory.AddDepthShadow(_manaSheet.gameObject);
            UiFactory.CreateFixedText(_manaSheet,"Heading",font,14,FontStyle.Bold,TextAnchor.MiddleLeft,
                gold,"เลือกสีเพื่อเน้นไพ่",Vector2.zero,new Vector2(16,246),new Vector2(184,28));
            var close = CreateChamferPillButton(_manaSheet,"Dismiss",font,"×",17,br,br,
                new Vector2(-8,246),new Vector2(32,28),dark,InkWhite,gold,out _,out _);
            close.onClick.AddListener(()=>OpenBalance(false));
            for (int i = 0; i < 7; i++)
            {
                int ix = i;
                var row = CreateChamferPillButton(_manaSheet,"Mana"+i,font,"",13,
                    Vector2.zero,Vector2.zero,new Vector2(10,10+33*(6-i)),new Vector2(234,31),
                    dark,InkWhite,gold,out _,out _balance[i]);
                AddManaCrystalIcon((RectTransform)row.transform,"Gem",i,23,new Vector2(-91,0),
                    StreamingCardCatalog.GetManaUnityColor(ColorOrder[i]));
                row.onClick.AddListener(() => {
                    _shade = _shade == ix ? -1 : ix;
                    FilterHand();
                    OpenBalance(false);
                });
            }
            FilterHand();
            OpenBalance(false);
        }


        private void BuildBottomRightCommandDock(Font font)
        {
            Color plateBg = new Color(0.05f, 0.07f, 0.12f, 0.92f);
            Color goldRim = new Color(0.88f, 0.72f, 0.34f, 0.80f);

            _commands = new GameObject("BattleCommands", typeof(RectTransform)).GetComponent<RectTransform>();
            _commands.SetParent(_hudRoot, false);
            _commands.anchorMin = _commands.anchorMax = _commands.pivot = Vector2.right;
            _commands.sizeDelta = new Vector2(356, 160);
            RectTransform phaseRail = UiFactory.CreatePanel(_commands, "UnifiedPhaseStepperRail",
                new Vector2(1f, 0f), new Vector2(1f, 0f), new Vector2(1f, 0f),
                new Vector2(-91f, 127f), new Vector2(265f, 32f), plateBg, goldRim, false);

            for (int i = 0; i < 6; i++)
            {
                RectTransform seg = UiFactory.CreatePanel(phaseRail, $"PhaseSeg_{StepLabels[i]}",
                    new Vector2(0f, 0.5f), new Vector2(0f, 0.5f), new Vector2(0f, 0.5f),
                    new Vector2(4f + i * 43f, 0f), new Vector2(40f, 24f),
                    new Color(0.10f, 0.12f, 0.18f, 0.94f), new Color(0.42f, 0.48f, 0.60f, 0.45f), false);
                _phaseRailPills[i] = seg.GetComponent<Image>();
                _phaseRailTexts[i] = UiFactory.CreateText(seg, "Label", font, 13, FontStyle.Bold, TextAnchor.MiddleCenter,
                    new Color(0.76f, 0.82f, 0.90f, 1f), StepLabels[i], Vector2.zero, Vector2.one, Vector2.zero, Vector2.zero);
            }

            // 2. Seven-color mana summary with expandable balances
            RectTransform manaDock = UiFactory.CreatePanel(_commands, "PlayerManaCrystalDock",
                new Vector2(1f, 0f), new Vector2(1f, 0f), new Vector2(1f, 0f),
                new Vector2(0f, 52f), new Vector2(356f, 68f), plateBg, goldRim, false);
            manaDock.localScale = Vector3.one;
            DressPlate(manaDock);
            UiFactory.AddDepthShadow(manaDock.gameObject);

            RectTransform totalCrystalRect = UiFactory.CreatePanel(manaDock, "TotalManaCrystal",
                new Vector2(0f, 0.5f), new Vector2(0f, 0.5f), new Vector2(0.5f, 0.5f),
                new Vector2(19f, 12f), new Vector2(24f, 24f), Color.white, null, false);
            Image totalCrystalImg = totalCrystalRect.GetComponent<Image>();
            Sprite blueCrystalSp = BattleSprite(2, null);
            totalCrystalImg.sprite = blueCrystalSp != null ? blueCrystalSp : FantasyUiArt.CircleSprite;
            totalCrystalImg.color = blueCrystalSp != null ? Color.white : new Color(0.46f, 0.86f, 1f, 1f);
            totalCrystalImg.raycastTarget = false;

            _plyManaTotalText = UiFactory.CreateFixedText(manaDock, "ManaTotal", font, 22, FontStyle.Bold, TextAnchor.MiddleCenter,
                new Color(0.95f, 0.98f, 1f, 1f), "0 / 0",
                new Vector2(0f, 0.5f), new Vector2(30f, 12f), new Vector2(57f, 30f));
            _plyManaTotalText.horizontalOverflow = HorizontalWrapMode.Wrap;
            _plyManaTotalText.verticalOverflow = VerticalWrapMode.Truncate;
            _plyManaTotalText.resizeTextForBestFit = true;
            _plyManaTotalText.resizeTextMinSize = 13;
            _plyManaTotalText.resizeTextMaxSize = 22;

            RectTransform manaDiv = UiFactory.CreatePanel(manaDock, "HeaderDivider",
                new Vector2(0f, 0.5f), new Vector2(0f, 0.5f), new Vector2(0.5f, 0.5f),
                new Vector2(94f, 0f), new Vector2(1f, 50f), new Color(0.88f, 0.72f, 0.34f, 0.38f), null, false);
            manaDiv.GetComponent<Image>().raycastTarget = false;

            for (int i = 0; i < 7; i++)
            {
                int idx = i;
                string colorKey = ColorOrder[i];
                Color manaCol = StreamingCardCatalog.GetManaUnityColor(colorKey);
                RectTransform cell = UiFactory.CreatePanel(manaDock, $"PlyCrystal_{colorKey}",
                    new Vector2(0f, 0.5f), new Vector2(0f, 0.5f), new Vector2(0f, 0.5f),
                    new Vector2(99f + i * 36f, 0f), new Vector2(34f, 55f), Color.clear, null, true);
                _manaCellBgs[i] = cell.GetComponent<Image>();
                _manaIcons[i] = AddManaCrystalIcon(cell, "Crystal", i, 25f, new Vector2(0f, 13f), manaCol);
                _manaTexts[i] = CreateBadgeNumberPill(cell, font, new Vector2(0f, -13f), new Vector2(34f, 26f), 18, 12, DimValue, "0");

                BindHoverTooltip(cell.gameObject, () =>
                {
                    Sprite sp = _manaIcons[idx] != null ? _manaIcons[idx].sprite : null;
                    ShowHudTooltip(cell, sp, Color.white,
                        $"มานาสี{ColorThai[idx]}",
                        $"มีอยู่: {_plyManaAvail[idx]} / {_plyManaMax[idx]}",
                        placeBelow: false,
                        sigilOverlay: GetElementalSigilSprite(idx));
                });
            }

            BuildHandTools(manaDock,font);

            // 3. Bottom-Right Action Row: Heroic Primary Command Plate + Combat/Turn Shortcuts
            _attackAllBtn = CreateChamferPillButton(_commands, "AttackAllBtn", font, "โจมตีทั้งหมด", 14,
                Vector2.right, Vector2.right, new Vector2(-269, 0), new Vector2(87, 43),
                new Color(0.56f, 0.14f, 0.14f, 0.96f), Color.white, new Color(1f, 0.56f, 0.38f, 0.92f), out _, out _);
            _attackAllBtn.gameObject.SetActive(false);
            _attackAllBtn.onClick.AddListener(() => OnAttackAllClicked?.Invoke());

            _quickEndTurnBtn = CreateChamferPillButton(_commands, "QuickEndTurnBtn", font, "จบเทิร์น", 14,
                Vector2.right, Vector2.right, new Vector2(-184, 0), new Vector2(79, 43),
                new Color(0.12f, 0.15f, 0.22f, 0.96f), new Color(0.94f, 0.95f, 0.98f, 1f), goldRim, out _, out _);
            _quickEndTurnBtn.gameObject.SetActive(false);
            _quickEndTurnBtn.onClick.AddListener(() => OnQuickEndTurnClicked?.Invoke());

            _primaryBtn = UiFactory.CreateGoldActionButton(_commands, "PrimaryPhaseActionBtn", font, "เข้าสู่การต่อสู้", 17,
                Vector2.right, Vector2.zero, new Vector2(178f, 43f),
                out _primaryBg, out _primaryText);
            _primaryBtn.onClick.AddListener(() => OnPrimaryActionClicked?.Invoke());

            // Ornate inner filigree frame accent matching Concept Image 2
            RectTransform innerTrim = UiFactory.CreatePanel(_primaryBtn.transform, "InnerGoldFiligree",
                Vector2.zero, Vector2.one, new Vector2(0.5f, 0.5f),
                Vector2.zero, Vector2.zero, Color.clear, new Color(1f, 0.91f, 0.58f, 0.48f), false);
            innerTrim.offsetMin = new Vector2(5f, 5f);
            innerTrim.offsetMax = new Vector2(-5f, -5f);
            _primaryText.transform.SetAsLastSibling();
            _primaryText.rectTransform.offsetMin = new Vector2(10f, 11f);
            _primaryText.rectTransform.offsetMax = new Vector2(-10f, 0f);

            // Subtle PC hotkey hint on primary action plate
            _primaryHotkeyText = UiFactory.CreateFixedText(_primaryBtn.transform, "HotkeyHint", font, 11, FontStyle.Bold, TextAnchor.LowerRight,
                new Color(0.10f, 0.06f, 0.01f, 0.86f), "[Space]",
                new Vector2(1f, 0f), new Vector2(-15f, 3f), new Vector2(58f, 12f));
        }

        private void BuildPromptBanner(Font font)
        {
            RectTransform pRect = UiFactory.CreatePanel(_hudRoot, "StatusPromptBanner",
                new Vector2(0.5f, 0f), new Vector2(0.5f, 0f), new Vector2(0.5f, 0f),
                new Vector2(0f, 456f), new Vector2(540f, 38f),
                new Color(0.05f, 0.07f, 0.12f, 0.92f),
                new Color(0.95f, 0.78f, 0.34f, 0.92f), false);
            UiFactory.AddDepthShadow(pRect.gameObject);
            _promptBanner = pRect.gameObject;
            _promptText = UiFactory.CreateText(pRect, "Text", font, 14, FontStyle.Bold, TextAnchor.MiddleCenter,
                new Color(1f, 0.93f, 0.72f, 1f), "", Vector2.zero, Vector2.one, new Vector2(14f, 2f), new Vector2(-14f, -2f));
            _promptBanner.SetActive(false);
        }

        private void BuildCardHoverPreview(Font font)
        {
            RectTransform root = UiFactory.CreatePanel(
                _hudRoot, "CardHoverPreviewPanel",
                new Vector2(0f, 0.5f), new Vector2(0f, 0.5f), new Vector2(0f, 0.5f),
                new Vector2(24f, 44f), new Vector2(268f, 404f),
                new Color(0.05f, 0.07f, 0.12f, 0.97f),
                new Color(0.95f, 0.78f, 0.32f, 0.95f), false);
            UiFactory.AddDepthShadow(root.gameObject, 4f);
            _previewRoot = root.gameObject;
            _previewFace = new PaintedCardFace(root, font);

            // Expanded long-effect overlay panel anchored below the hover preview card
            RectTransform ovRect = UiFactory.CreatePanel(
                root, "LongEffectOverlay",
                new Vector2(0.5f, 0f), new Vector2(0.5f, 0f), new Vector2(0.5f, 1f),
                new Vector2(0f, -8f), new Vector2(296f, 118f),
                new Color(0.05f, 0.06f, 0.11f, 0.97f),
                new Color(0.92f, 0.76f, 0.36f, 0.92f), false);
            UiFactory.AddDepthShadow(ovRect.gameObject, 3f);
            var ovLayout = ovRect.gameObject.AddComponent<VerticalLayoutGroup>();
            ovLayout.padding = new RectOffset(12, 12, 8, 9);
            ovLayout.childControlWidth = true;
            ovLayout.childControlHeight = true;
            ovLayout.childForceExpandWidth = true;
            ovLayout.childForceExpandHeight = false;
            var ovFitter = ovRect.gameObject.AddComponent<ContentSizeFitter>();
            ovFitter.horizontalFit = ContentSizeFitter.FitMode.Unconstrained;
            ovFitter.verticalFit = ContentSizeFitter.FitMode.PreferredSize;

            Text ovText = UiFactory.CreateText(
                ovRect, "OverflowRulesText", font, 13, FontStyle.Normal, TextAnchor.UpperLeft,
                new Color(0.96f, 0.93f, 0.86f, 1f), "",
                Vector2.zero, Vector2.one, Vector2.zero, Vector2.zero);
            ovText.horizontalOverflow = HorizontalWrapMode.Wrap;
            ovText.verticalOverflow = VerticalWrapMode.Overflow;
            ovText.lineSpacing = 1.08f;
            ovText.supportRichText = true;
            _previewOverflowText = ovText;
            _previewOverflowPanel = ovRect.gameObject;
            _previewOverflowPanel.SetActive(false);

            _previewRoot.SetActive(false);
        }

        private void BuildActionLogDrawer(Font font)
        {
            RectTransform drawer = UiFactory.CreatePanel(
                _hudRoot, "ActionLogDrawer",
                new Vector2(1f, 1f), new Vector2(1f, 1f), new Vector2(1f, 1f),
                new Vector2(-24f, -62f), new Vector2(348f, 446f),
                new Color(0.05f, 0.06f, 0.11f, 0.96f),
                new Color(0.84f, 0.68f, 0.34f, 0.88f), true);
            UiFactory.AddDepthShadow(drawer.gameObject, 4f);
            _logDrawer = drawer.gameObject;

            UiFactory.CreateFixedText(drawer, "Header", font, 14, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(1f, 0.88f, 0.54f, 1f), "บันทึกการต่อสู้ / Action Log", new Vector2(0f, 1f), new Vector2(14f, -14f), new Vector2(236f, 24f));

            _logCountText = UiFactory.CreateFixedText(drawer, "LogCount", font, 13, FontStyle.Bold, TextAnchor.MiddleRight,
                new Color(0.74f, 0.78f, 0.86f, 0.92f), "0", new Vector2(1f, 1f), new Vector2(-46f, -14f), new Vector2(44f, 24f));

            Button closeBtn = UiFactory.CreateButton(drawer, "Close", font, "✕", 14, new Vector2(1f, 1f), new Vector2(-10f, -8f),
                new Vector2(28f, 28f), new Color(0.35f, 0.12f, 0.14f, 0.92f), Color.white, null, out _, out _);
            closeBtn.onClick.AddListener(() =>
            {
                HideHoverPreview();
                _logDrawer.SetActive(false);
            });

            // Scrollable viewport for interactive Action Log card rows
            GameObject scrollGo = new GameObject("LogScrollView", typeof(RectTransform));
            scrollGo.transform.SetParent(drawer, false);
            RectTransform scrollRectTf = (RectTransform)scrollGo.transform;
            scrollRectTf.anchorMin = new Vector2(0f, 0f);
            scrollRectTf.anchorMax = new Vector2(1f, 1f);
            scrollRectTf.offsetMin = new Vector2(10f, 10f);
            scrollRectTf.offsetMax = new Vector2(-10f, -44f);
            Image scrollBg = scrollGo.AddComponent<Image>();
            scrollBg.color = new Color(0f, 0f, 0f, 0.01f);
            scrollBg.raycastTarget = true;
            scrollGo.AddComponent<RectMask2D>();

            ScrollRect sr = scrollGo.AddComponent<ScrollRect>();
            sr.horizontal = false;
            sr.vertical = true;
            sr.movementType = ScrollRect.MovementType.Clamped;
            sr.scrollSensitivity = 28f;
            sr.viewport = scrollRectTf;
            _logScrollRect = sr;

            GameObject contentGo = new GameObject("Content", typeof(RectTransform));
            contentGo.transform.SetParent(scrollRectTf, false);
            RectTransform contentTf = (RectTransform)contentGo.transform;
            contentTf.anchorMin = new Vector2(0f, 1f);
            contentTf.anchorMax = new Vector2(1f, 1f);
            contentTf.pivot = new Vector2(0.5f, 1f);
            contentTf.anchoredPosition = Vector2.zero;
            contentTf.sizeDelta = Vector2.zero;

            VerticalLayoutGroup vlg = contentGo.AddComponent<VerticalLayoutGroup>();
            vlg.spacing = 6f;
            vlg.padding = new RectOffset(2, 2, 2, 4);
            vlg.childControlWidth = true;
            vlg.childControlHeight = true;
            vlg.childForceExpandWidth = true;
            vlg.childForceExpandHeight = false;

            ContentSizeFitter csf = contentGo.AddComponent<ContentSizeFitter>();
            csf.horizontalFit = ContentSizeFitter.FitMode.Unconstrained;
            csf.verticalFit = ContentSizeFitter.FitMode.PreferredSize;

            sr.content = contentTf;
            _logListContent = contentTf;

            Text emptyHint = UiFactory.CreateFixedText(scrollRectTf, "EmptyHint", font, 12, FontStyle.Normal, TextAnchor.UpperLeft,
                new Color(0.68f, 0.72f, 0.80f, 0.85f), "รอเริ่มแมตช์... (ชี้ที่แถวการ์ดเพื่อดูรายละเอียด)",
                new Vector2(0f, 1f), new Vector2(6f, -6f), new Vector2(310f, 24f));
            _logEmptyHintGo = emptyHint.gameObject;

            _logDrawer.SetActive(false);
        }

        private void BuildWaveAOverlays(Font font)
        {
            Color plateBg = new Color(0.05f, 0.07f, 0.12f, 0.94f);
            Color goldRim = new Color(0.88f, 0.72f, 0.34f, 0.88f);

            // 1. Opponent Card Reveal Popup (left of right-edge Day/Night dial)
            RectTransform revRoot = UiFactory.CreatePanel(
                _hudRoot, "OpponentCardRevealPopup",
                new Vector2(1f, 0.5f), new Vector2(1f, 0.5f), new Vector2(1f, 0.5f),
                new Vector2(-150f, 28f), new Vector2(214f, 300f),
                new Color(0.06f, 0.08f, 0.13f, 0.97f),
                new Color(1f, 0.56f, 0.32f, 0.95f), false);
            UiFactory.AddDepthShadow(revRoot.gameObject, 4f);
            _oppRevealRoot = revRoot.gameObject;
            _revealFace = new PaintedCardFace(revRoot, font);

            RectTransform hdrPill = UiFactory.CreatePill(revRoot, "RevealTag",
                new Vector2(0.5f, 1f), new Vector2(0.5f, 0.5f),
                new Vector2(0f, 10f), new Vector2(174f, 26f),
                new Color(0.58f, 0.16f, 0.14f, 0.98f), new Color(1f, 0.78f, 0.38f, 0.95f), false);
            _oppRevealActionText = UiFactory.CreateText(hdrPill, "Lbl", font, 12, FontStyle.Bold, TextAnchor.MiddleCenter,
                Color.white, "คู่ต่อสู้เล่นการ์ด", Vector2.zero, Vector2.one, Vector2.zero, Vector2.zero);

            _oppRevealRoot.SetActive(false);

            // 2. Compact Emote Button tucked neatly beside Player Nameplate
            _emoteToggleBtn = CreateChamferPillButton(_hudRoot, "EmoteToggleBtn", font, "✦", 14,
                new Vector2(0f, 0f), new Vector2(0f, 0.5f), new Vector2(324f, 56f), new Vector2(40f, 40f),
                plateBg, new Color(1f, 0.90f, 0.56f, 1f), goldRim, out _, out _);

            RectTransform emotePopup = UiFactory.CreatePanel(_hudRoot, "EmotePopup",
                new Vector2(0f, 0f), new Vector2(0f, 0f), new Vector2(0f, 0f),
                new Vector2(324f, 84f), new Vector2(162f, 152f),
                new Color(0.06f, 0.08f, 0.14f, 0.97f), goldRim, true);
            UiFactory.AddDepthShadow(emotePopup.gameObject, 4f);
            _emotePopupGo = emotePopup.gameObject;

            string[] emotes = { "สวัสดี!", "เล่นได้ดีมาก", "อื้อหือ!", "ขอบคุณครับ" };
            for (int i = 0; i < emotes.Length; i++)
            {
                string msg = emotes[i];
                Button eb = UiFactory.CreateButton(emotePopup, $"Emote_{i}", font, msg, 12,
                    new Vector2(0.5f, 1f), new Vector2(0f, -12f - i * 34f), new Vector2(142f, 29f),
                    new Color(0.13f, 0.17f, 0.26f, 0.96f), new Color(0.95f, 0.94f, 0.88f, 1f),
                    new Color(0.84f, 0.68f, 0.34f, 0.65f), out _, out _);
                eb.onClick.AddListener(() =>
                {
                    _emotePopupGo.SetActive(false);
                    OnEmoteSelected?.Invoke(msg);
                });
            }
            _emotePopupGo.SetActive(false);
            _emoteToggleBtn.onClick.AddListener(() => _emotePopupGo.SetActive(!_emotePopupGo.activeSelf));

            // 3. Floating Emote Speech Bubbles
            RectTransform oppBbl = UiFactory.CreatePill(_hudRoot, "OpponentEmoteBubble",
                new Vector2(0.5f, 1f), new Vector2(0.5f, 0.5f),
                new Vector2(-130f, -96f), new Vector2(210f, 34f),
                new Color(0.24f, 0.12f, 0.16f, 0.96f), new Color(1f, 0.68f, 0.42f, 0.95f), false);
            _oppEmoteBubbleGo = oppBbl.gameObject;
            _oppEmoteBubbleText = UiFactory.CreateText(oppBbl, "Text", font, 13, FontStyle.Bold, TextAnchor.MiddleCenter,
                Color.white, "", Vector2.zero, Vector2.one, new Vector2(10f, 2f), new Vector2(-10f, -2f));
            _oppEmoteBubbleGo.SetActive(false);

            RectTransform plyBbl = UiFactory.CreatePill(_hudRoot, "PlayerEmoteBubble",
                new Vector2(0f, 0f), new Vector2(0f, 0.5f),
                new Vector2(24f, 228f), new Vector2(214f, 34f),
                new Color(0.10f, 0.20f, 0.34f, 0.96f), new Color(0.96f, 0.80f, 0.36f, 0.95f), false);
            _plyEmoteBubbleGo = plyBbl.gameObject;
            _plyEmoteBubbleText = UiFactory.CreateText(plyBbl, "Text", font, 13, FontStyle.Bold, TextAnchor.MiddleCenter,
                new Color(1f, 0.95f, 0.78f, 1f), "", Vector2.zero, Vector2.one, new Vector2(10f, 2f), new Vector2(-10f, -2f));
            _plyEmoteBubbleGo.SetActive(false);

            // 4. Match Status Toast Banner
            RectTransform toastRect = UiFactory.CreatePanel(_hudRoot, "MatchToastBanner",
                new Vector2(0.5f, 1f), new Vector2(0.5f, 1f), new Vector2(0.5f, 1f),
                new Vector2(0f, -124f), new Vector2(540f, 38f),
                new Color(0.06f, 0.09f, 0.16f, 0.96f), new Color(1f, 0.84f, 0.34f, 0.95f), false);
            UiFactory.AddDepthShadow(toastRect.gameObject);
            _toastGo = toastRect.gameObject;
            _toastRim = toastRect.GetComponent<Outline>();
            _toastText = UiFactory.CreateText(toastRect, "Text", font, 14, FontStyle.Bold, TextAnchor.MiddleCenter,
                new Color(1f, 0.94f, 0.76f, 1f), "", Vector2.zero, Vector2.one, new Vector2(14f, 2f), new Vector2(-14f, -2f));
            _toastGo.SetActive(false);
        }

        private void BuildPcMatchMenuOverlay(Font font)
        {
            Color goldRim = new Color(0.90f, 0.74f, 0.36f, 0.92f);

            // Full-screen dim backdrop for native PC Pause / Settings Menu
            GameObject backdropGo = new GameObject("PcMatchMenuOverlay");
            backdropGo.transform.SetParent(_hudRoot, false);
            RectTransform backdropRect = backdropGo.AddComponent<RectTransform>();
            backdropRect.anchorMin = Vector2.zero;
            backdropRect.anchorMax = Vector2.one;
            backdropRect.offsetMin = Vector2.zero;
            backdropRect.offsetMax = Vector2.zero;
            Image dimImg = backdropGo.AddComponent<Image>();
            dimImg.color = new Color(0.02f, 0.03f, 0.06f, 0.62f);
            dimImg.raycastTarget = true;
            _audioMixerPopoverGo = backdropGo;

            Button backdropCloseBtn = backdropGo.AddComponent<Button>();
            backdropCloseBtn.transition = Selectable.Transition.None;
            backdropCloseBtn.onClick.AddListener(() => _audioMixerPopoverGo.SetActive(false));

            RectTransform modal = UiFactory.CreatePanel(backdropRect, "MatchMenuModal",
                new Vector2(0.5f, 0.5f), new Vector2(0.5f, 0.5f), new Vector2(0.5f, 0.5f),
                Vector2.zero, new Vector2(436f, 468f),
                new Color(0.05f, 0.07f, 0.13f, 0.98f), goldRim, true);
            UiFactory.AddDepthShadow(modal.gameObject, 6f);

            UiFactory.CreateFixedText(modal, "MenuTitle", font, 19, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(1f, 0.90f, 0.54f, 1f), ArcaneLocale.T("✦ เมนูเกม & ตั้งค่า (PC)", "✦ Match Menu & Settings"),
                new Vector2(0f, 1f), new Vector2(20f, -24f), new Vector2(320f, 28f));

            Button closeBtn = UiFactory.CreateButton(modal, "CloseMenu", font, "✕", 14,
                new Vector2(1f, 1f), new Vector2(-16f, -14f), new Vector2(32f, 32f),
                new Color(0.34f, 0.12f, 0.14f, 0.95f), Color.white, goldRim, out _, out _);
            closeBtn.onClick.AddListener(() => _audioMixerPopoverGo.SetActive(false));

            // Audio Section
            UiFactory.CreateFixedText(modal, "AudioSec", font, 13, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(0.76f, 0.88f, 1f, 0.92f), ArcaneLocale.T("ระบบเสียง (3-Channel Mixer)", "Audio (3-Channel Mixer)"),
                new Vector2(0f, 1f), new Vector2(20f, -64f), new Vector2(300f, 20f));

            BuildMixerRow(modal, font, "Master", -96f, out _mixMasterSlider, out _mixMasterValText, out _mixMasterMuteBg, out _mixMasterMuteText,
                v => _audioManager?.SetMasterVolume(v),
                () => OnAudioMuteClicked?.Invoke());
            BuildMixerRow(modal, font, "BGM", -138f, out _mixBgmSlider, out _mixBgmValText, out _mixBgmMuteBg, out _mixBgmMuteText,
                v => _audioManager?.SetBgmVolume(v),
                () => { if (_audioManager != null) _audioManager.SetBgmMuted(!_audioManager.IsBgmMuted); });
            BuildMixerRow(modal, font, "SFX", -180f, out _mixSfxSlider, out _mixSfxValText, out _mixSfxMuteBg, out _mixSfxMuteText,
                v => _audioManager?.SetSfxVolume(v),
                () => { if (_audioManager != null) _audioManager.SetSfxMuted(!_audioManager.IsSfxMuted); });

            // Gameplay & Graphics Toggles Section
            UiFactory.CreateFixedText(modal, "PrefSec", font, 13, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(0.76f, 0.88f, 1f, 0.92f), ArcaneLocale.T("กราฟิกและการเล่น", "Graphics & Gameplay"),
                new Vector2(0f, 1f), new Vector2(20f, -224f), new Vector2(300f, 20f));

            _fxBtn = UiFactory.CreateButton(modal, "MenuFxBtn", font, "FX: สูง", 13,
                new Vector2(0f, 1f), new Vector2(20f, -242f), new Vector2(190f, 38f),
                new Color(0.11f, 0.16f, 0.26f, 0.96f), new Color(0.92f, 0.96f, 1f, 1f), goldRim, out _fxBg, out _fxText);
            _fxBtn.onClick.AddListener(ToggleFxQuality);

            _menuAutoPickBtn = UiFactory.CreateButton(modal, "MenuAutoPickBtn", font, "☑ Auto-Pick สีหลัก", 13,
                new Vector2(1f, 1f), new Vector2(-20f, -242f), new Vector2(196f, 38f),
                new Color(0.12f, 0.28f, 0.22f, 0.96f), new Color(0.84f, 0.98f, 0.90f, 1f), goldRim, out _menuAutoPickBg, out _menuAutoPickText);
            _menuAutoPickBtn.onClick.AddListener(ToggleAutoPick);

            _resyncBtn = UiFactory.CreateButton(modal, "MenuResyncBtn", font, ArcaneLocale.T("🔄 รีซิงก์สถานะ (Resync)", "🔄 Resync Match State"), 13,
                new Vector2(0.5f, 1f), new Vector2(0f, -294f), new Vector2(396f, 38f),
                new Color(0.14f, 0.26f, 0.42f, 0.98f), new Color(0.86f, 0.95f, 1f, 1f), new Color(0.42f, 0.78f, 1f, 0.88f),
                out _, out _resyncBtnText);
            _resyncBtn.onClick.AddListener(() =>
            {
                _audioMixerPopoverGo.SetActive(false);
                OnResyncClicked?.Invoke();
            });

            // Resume & Concede Actions
            Button resumeBtn = UiFactory.CreateGoldActionButton(modal, "ResumeBtn", font, ArcaneLocale.T("กลับสู่เกม [Esc]", "Resume [Esc]"), 14,
                new Vector2(0f, 0f), new Vector2(20f, 44f), new Vector2(196f, 44f), out _, out _);
            resumeBtn.onClick.AddListener(() => _audioMixerPopoverGo.SetActive(false));

            _concedeBtn = UiFactory.CreateButton(modal, "ConcedeBtn", font, ArcaneLocale.T("ยอมแพ้ (Concede)", "Concede Match"), 13,
                new Vector2(1f, 0f), new Vector2(-20f, 44f), new Vector2(190f, 44f),
                new Color(0.46f, 0.12f, 0.14f, 0.96f), new Color(1f, 0.90f, 0.90f, 1f), new Color(0.96f, 0.44f, 0.40f, 0.90f),
                out _, out _concedeBtnText);
            _concedeBtn.onClick.AddListener(() =>
            {
                _audioMixerPopoverGo.SetActive(false);
                OnConcedeClicked?.Invoke();
            });

            // Footer Version Label (moved cleanly out of sky)
            _buildVersionText = UiFactory.CreateFixedText(modal, "BuildVersionFooter", font, 11, FontStyle.Normal, TextAnchor.MiddleCenter,
                new Color(0.74f, 0.80f, 0.90f, 0.72f), ArcaneLocale.BuildVersionLabel,
                new Vector2(0.5f, 0f), new Vector2(0f, 18f), new Vector2(360f, 18f));

            _audioMixerPopoverGo.SetActive(false);
        }

        private void ToggleMatchMenu()
        {
            if (_audioMixerPopoverGo == null) return;
            if (_hudRoot != null) _hudRoot.SetAsLastSibling();
            bool open = !_audioMixerPopoverGo.activeSelf;
            _audioMixerPopoverGo.SetActive(open);
            if (open)
            {
                _audioMixerPopoverGo.transform.SetAsLastSibling();
                RefreshAudioMixerVisuals();
            }
        }

        private void BuildConnectionBanner(Font font)
        {
            RectTransform bar = UiFactory.CreatePanel(_hudRoot, "ConnectionBanner",
                new Vector2(0.5f, 1f), new Vector2(0.5f, 1f), new Vector2(0.5f, 1f),
                new Vector2(0f, -64f), new Vector2(560f, 46f),
                new Color(0.16f, 0.06f, 0.06f, 0.96f), new Color(0.96f, 0.48f, 0.30f, 0.96f), true);
            UiFactory.AddDepthShadow(bar.gameObject, 4f);
            _connBannerGo = bar.gameObject;

            _connBannerText = UiFactory.CreateFixedText(bar, "ConnMsg", font, 13, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(1f, 0.90f, 0.74f, 1f), "⚠ ขาดการเชื่อมต่อ...",
                new Vector2(0f, 0.5f), new Vector2(14f, 0f), new Vector2(320f, 28f));

            GameObject actionsGo = new GameObject("ConnActions");
            actionsGo.transform.SetParent(bar, false);
            RectTransform actRect = actionsGo.AddComponent<RectTransform>();
            actRect.anchorMin = Vector2.zero;
            actRect.anchorMax = Vector2.one;
            actRect.offsetMin = Vector2.zero;
            actRect.offsetMax = Vector2.zero;
            _connBannerActionsGo = actionsGo;

            Button retryBtn = UiFactory.CreateButton(actRect, "ReconnectNowBtn", font, ArcaneLocale.T("เชื่อมต่อใหม่", "Reconnect"), 12,
                new Vector2(1f, 0.5f), new Vector2(-118f, 0f), new Vector2(98f, 30f),
                new Color(0.18f, 0.48f, 0.78f, 0.98f), Color.white, new Color(0.56f, 0.88f, 1f, 0.9f), out _, out _);
            retryBtn.onClick.AddListener(() => OnReconnectNowClicked?.Invoke());

            Button lobbyBtn = UiFactory.CreateButton(actRect, "ReturnLobbyBtn", font, ArcaneLocale.T("กลับล็อบบี้", "Lobby"), 12,
                new Vector2(1f, 0.5f), new Vector2(-12f, 0f), new Vector2(96f, 30f),
                new Color(0.42f, 0.14f, 0.14f, 0.98f), Color.white, new Color(0.96f, 0.50f, 0.42f, 0.9f), out _, out _);
            lobbyBtn.onClick.AddListener(() => OnReturnToLobbyClicked?.Invoke());

            _connBannerActionsGo.SetActive(false);
            _connBannerGo.SetActive(false);
        }

        public void SetConnectionBanner(bool visible, string message, bool showActions)
        {
            if (_connBannerGo == null) return;
            _connBannerGo.SetActive(visible);
            if (!visible) return;
            if (_connBannerText != null && !string.IsNullOrEmpty(message))
                _connBannerText.text = message;
            if (_connBannerActionsGo != null)
                _connBannerActionsGo.SetActive(showActions);
            _connBannerGo.transform.SetAsLastSibling();
        }

        private void BuildGameFeelAndCombatPreviewOverlays(Font font)
        {
            // 1. Full-screen non-raycastable Red Vignette for Hero Hit Flash
            const int vSize = 128;
            _heroHitVignetteTex = new Texture2D(vSize, vSize, TextureFormat.RGBA32, false)
            {
                name = "HUD_HeroHitVignette",
                wrapMode = TextureWrapMode.Clamp,
                filterMode = FilterMode.Bilinear
            };
            var vPixels = new Color32[vSize * vSize];
            float vHalf = vSize * 0.5f;
            for (int y = 0; y < vSize; y++)
            {
                float ny = ((y + 0.5f) - vHalf) / vHalf;
                for (int x = 0; x < vSize; x++)
                {
                    float nx = ((x + 0.5f) - vHalf) / vHalf;
                    float dist = Mathf.Sqrt(nx * nx + ny * ny);
                    float edge = Mathf.Clamp01((dist - 0.52f) / 0.72f);
                    float a = edge * edge;
                    vPixels[y * vSize + x] = new Color(0.92f, 0.06f, 0.08f, a);
                }
            }
            _heroHitVignetteTex.SetPixels32(vPixels);
            _heroHitVignetteTex.Apply(false, true);

            GameObject vigGo = new GameObject("HeroHitVignette", typeof(RectTransform));
            vigGo.transform.SetParent(_hudRoot, false);
            RectTransform vigRect = (RectTransform)vigGo.transform;
            vigRect.anchorMin = Vector2.zero;
            vigRect.anchorMax = Vector2.one;
            vigRect.offsetMin = Vector2.zero;
            vigRect.offsetMax = Vector2.zero;
            _heroHitVignetteImage = vigGo.AddComponent<Image>();
            _heroHitVignetteImage.sprite = Sprite.Create(_heroHitVignetteTex, new Rect(0, 0, vSize, vSize), new Vector2(0.5f, 0.5f), 100f);
            _heroHitVignetteImage.color = new Color(1f, 1f, 1f, 0f);
            _heroHitVignetteImage.raycastTarget = false;
            vigGo.SetActive(false);

            // 2. Legendary Entrance Banner (Top-Center golden banner)
            RectTransform legRect = UiFactory.CreatePanel(_hudRoot, "LegendaryEntranceBanner",
                new Vector2(0.5f, 1f), new Vector2(0.5f, 1f), new Vector2(0.5f, 1f),
                new Vector2(0f, -112f), new Vector2(460f, 52f),
                new Color(0.08f, 0.06f, 0.04f, 0.94f), new Color(1.0f, 0.84f, 0.26f, 0.98f), false);
            DressPlate(legRect);
            UiFactory.AddDepthShadow(legRect.gameObject, 4f);
            _legendaryBannerCg = legRect.gameObject.AddComponent<CanvasGroup>();
            _legendaryBannerCg.blocksRaycasts = false;
            _legendaryBannerText = UiFactory.CreateText(legRect, "Text", font, 17, FontStyle.Bold, TextAnchor.MiddleCenter,
                new Color(1.0f, 0.90f, 0.42f, 1f), "", Vector2.zero, Vector2.one, new Vector2(16f, 4f), new Vector2(-16f, -4f));
            _legendaryBannerGo = legRect.gameObject;
            _legendaryBannerGo.SetActive(false);

            // 3. Combat Predicted Hero Damage Pills near Opponent & Player Hero Medallions
            RectTransform oppDmg = UiFactory.CreatePill(_hudRoot, "OppPredictedDmgPill",
                new Vector2(0.5f, 1f), new Vector2(0.5f, 1f),
                new Vector2(-282f, -104f), new Vector2(118f, 28f),
                new Color(0.44f, 0.06f, 0.09f, 0.96f), new Color(1.0f, 0.44f, 0.34f, 0.96f), false);
            _oppPredictedDmgText = UiFactory.CreateText(oppDmg, "Val", font, 13, FontStyle.Bold, TextAnchor.MiddleCenter,
                Color.white, "⚔ -0", Vector2.zero, Vector2.one, new Vector2(6f, 1f), new Vector2(-6f, -1f));
            _oppPredictedDmgGo = oppDmg.gameObject;
            _oppPredictedDmgGo.SetActive(false);

            RectTransform plyDmg = UiFactory.CreatePill(_hudRoot, "PlyPredictedDmgPill",
                new Vector2(0f, 0f), new Vector2(0f, 0f),
                new Vector2(220f, 94f), new Vector2(118f, 28f),
                new Color(0.48f, 0.05f, 0.08f, 0.96f), new Color(1.0f, 0.38f, 0.32f, 0.96f), false);
            _plyPredictedDmgText = UiFactory.CreateText(plyDmg, "Val", font, 13, FontStyle.Bold, TextAnchor.MiddleCenter,
                Color.white, "⚔ -0", Vector2.zero, Vector2.one, new Vector2(6f, 1f), new Vector2(-6f, -1f));
            _plyPredictedDmgGo = plyDmg.gameObject;
            _plyPredictedDmgGo.SetActive(false);
        }

        private void OnDestroy()
        {
            if (_heroHitVignetteTex != null) Destroy(_heroHitVignetteTex);
        }

        public void TriggerHeroHitFlash(int damageAmount)
        {
            if (_heroHitVignetteImage == null || damageAmount <= 0) return;
            EnsureBuilt();
            if (_heroHitFlashRoutine != null) StopCoroutine(_heroHitFlashRoutine);
            _heroHitFlashRoutine = StartCoroutine(CoHeroHitFlash(damageAmount));
        }

        private IEnumerator CoHeroHitFlash(int damageAmount)
        {
            float peakAlpha = Mathf.Lerp(0.36f, 0.72f, Mathf.Clamp01(damageAmount / 10f));
            _heroHitVignetteImage.gameObject.SetActive(true);
            _heroHitVignetteImage.transform.SetAsLastSibling();
            _heroHitVignetteImage.color = new Color(1f, 1f, 1f, peakAlpha);

            float duration = 0.40f;
            float elapsed = 0f;
            while (elapsed < duration && _heroHitVignetteImage != null)
            {
                elapsed += Time.deltaTime;
                float t = Mathf.Clamp01(elapsed / duration);
                _heroHitVignetteImage.color = new Color(1f, 1f, 1f, Mathf.Lerp(peakAlpha, 0f, t * t));
                yield return null;
            }

            if (_heroHitVignetteImage != null)
            {
                _heroHitVignetteImage.color = new Color(1f, 1f, 1f, 0f);
                _heroHitVignetteImage.gameObject.SetActive(false);
            }
            _heroHitFlashRoutine = null;
        }

        public void ShowLegendaryEntranceBanner(string cardName)
        {
            if (_legendaryBannerGo == null || _legendaryBannerText == null || string.IsNullOrEmpty(cardName)) return;
            EnsureBuilt();
            if (_legendaryBannerRoutine != null) StopCoroutine(_legendaryBannerRoutine);
            _legendaryBannerRoutine = StartCoroutine(CoLegendaryBanner(cardName));
        }

        private IEnumerator CoLegendaryBanner(string cardName)
        {
            _legendaryBannerGo.SetActive(true);
            _legendaryBannerGo.transform.SetAsLastSibling();
            _legendaryBannerText.text = $"★  LEGENDARY  •  {cardName}  ★";

            for (float e = 0f; e < 0.15f; e += Time.deltaTime)
            {
                if (_legendaryBannerCg != null) _legendaryBannerCg.alpha = Mathf.Clamp01(e / 0.15f);
                yield return null;
            }
            if (_legendaryBannerCg != null) _legendaryBannerCg.alpha = 1f;

            yield return new WaitForSeconds(1.15f);

            for (float e = 0f; e < 0.30f; e += Time.deltaTime)
            {
                if (_legendaryBannerCg != null) _legendaryBannerCg.alpha = 1f - Mathf.Clamp01(e / 0.30f);
                yield return null;
            }
            _legendaryBannerGo.SetActive(false);
            _legendaryBannerRoutine = null;
        }

        public void SetCombatHeroDamagePreview(int playerHeroDmg, int opponentHeroDmg, int currentPlayerHp, int currentOppHp)
        {
            if (_plyPredictedDmgGo != null && _plyPredictedDmgText != null)
            {
                bool showPly = playerHeroDmg > 0;
                _plyPredictedDmgGo.SetActive(showPly);
                if (showPly)
                {
                    bool lethal = currentPlayerHp > 0 && playerHeroDmg >= currentPlayerHp;
                    _plyPredictedDmgText.text = lethal ? $"☠ -{playerHeroDmg}!" : $"⚔ -{playerHeroDmg}";
                }
            }
            if (_oppPredictedDmgGo != null && _oppPredictedDmgText != null)
            {
                bool showOpp = opponentHeroDmg > 0;
                _oppPredictedDmgGo.SetActive(showOpp);
                if (showOpp)
                {
                    bool lethal = currentOppHp > 0 && opponentHeroDmg >= currentOppHp;
                    _oppPredictedDmgText.text = lethal ? $"☠ -{opponentHeroDmg}!" : $"⚔ -{opponentHeroDmg}";
                }
            }
        }

        public void SetManaSpendPreview(EngineCardDefinition def, int? effectiveCost, ServerPlayerState ply)
        {
            ClearManaSpendPreview();
            if (def == null || ply?.manaPool == null) return;

            int totalAvail = 0;
            for (int i = 0; i < 7; i++)
            {
                if (ply.manaPool.TryGetValue(ColorOrder[i], out int av))
                    totalAvail += Mathf.Max(0, av);
            }

            int totalCost = effectiveCost ?? def.cost;
            int coloredAssigned = 0;
            if (def.manaCost?.colored != null)
            {
                for (int i = 0; i < 7; i++)
                {
                    string cKey = ColorOrder[i];
                    if (def.manaCost.colored.TryGetValue(cKey, out int need) && need > 0)
                    {
                        coloredAssigned += need;
                        int avail = 0;
                        ply.manaPool.TryGetValue(cKey, out avail);
                        _manaPreviewState[i] = avail >= need ? 1 : 2;
                        _hasManaPreviewActive = true;
                    }
                }
            }

            // Highlight generic / primary card color or shortfall if total cost exceeds available pool
            int genericLeft = Mathf.Max(0, totalCost - coloredAssigned);
            if (genericLeft > 0)
            {
                bool totalAffordable = totalAvail >= totalCost;
                bool markedAny = false;
                if (!string.IsNullOrEmpty(def.color))
                {
                    for (int i = 0; i < 7; i++)
                    {
                        if (ColorOrder[i] == def.color && _manaPreviewState[i] == 0)
                        {
                            ply.manaPool.TryGetValue(ColorOrder[i], out int av);
                            if (av > 0 || !totalAffordable)
                            {
                                _manaPreviewState[i] = totalAffordable ? 1 : 2;
                                _hasManaPreviewActive = true;
                                markedAny = true;
                            }
                        }
                    }
                }
                if (!markedAny)
                {
                    for (int i = 0; i < 7; i++)
                    {
                        if (_manaPreviewState[i] != 0) continue;
                        ply.manaPool.TryGetValue(ColorOrder[i], out int av);
                        if (av > 0)
                        {
                            _manaPreviewState[i] = totalAffordable ? 1 : 2;
                            _hasManaPreviewActive = true;
                            break;
                        }
                    }
                }
            }
        }

        public void ClearManaSpendPreview()
        {
            _hasManaPreviewActive = false;
            for (int i = 0; i < 7; i++)
            {
                _manaPreviewState[i] = 0;
                if (_manaCellBgs[i] != null) _manaCellBgs[i].color = Color.clear;
            }
        }

        private static string FormatUnplayableReason(string raw)
        {
            if (string.IsNullOrEmpty(raw)) return string.Empty;
            string low = raw.ToLowerInvariant();
            if (low.Contains("mana") || low.Contains("cost")) return ArcaneLocale.T("มานาไม่เพียงพอ", "Not enough mana");
            if (low.Contains("board") && low.Contains("full")) return ArcaneLocale.T("สนามเต็มแล้ว (7/7)", "Board is full (7/7)");
            if (low.Contains("target")) return ArcaneLocale.T("ยังไม่มีเป้าหมายที่ถูกต้อง", "No valid target available");
            if (low.Contains("phase") || low.Contains("step") || low.Contains("main")) return ArcaneLocale.T("ใช้ไม่ได้ในเฟสปัจจุบัน", "Cannot play in current phase");
            if (low.Contains("turn") || low.Contains("priority")) return ArcaneLocale.T("ยังไม่ถึงจังหวะของคุณ", "Not your priority");
            if (low.Contains("combat")) return ArcaneLocale.T("ใช้ได้เฉพาะช่วงการต่อสู้", "Combat only");
            if (low.Contains("graveyard")) return ArcaneLocale.T("เงื่อนไขในสุสานยังไม่ครบ", "Graveyard requirement not met");
            return raw;
        }

        public void ShowOpponentCardReveal(string cardId, string actionLabel, float duration = 2.2f)
        {
            if (_oppRevealRoot == null || string.IsNullOrEmpty(cardId) || cardId == "hidden_card") return;
            EnsureBuilt();
            EngineCardDefinition def = StreamingCardCatalog.GetCard(cardId);
            if (def == null) return;

            _oppRevealRoot.SetActive(true);
            _oppRevealHideTime = Time.unscaledTime + duration;
            if (_oppRevealActionText != null) _oppRevealActionText.text = string.IsNullOrEmpty(actionLabel) ? "คู่ต่อสู้เล่นการ์ด" : actionLabel;
            _revealFace.Bind(def);
        }

        public void ShowEmoteBubble(bool isOpponent, string text, float duration = 2.6f)
        {
            if (string.IsNullOrEmpty(text)) return;
            EnsureBuilt();
            if (isOpponent)
            {
                if (_oppEmoteBubbleGo != null && _oppEmoteBubbleText != null)
                {
                    _oppEmoteBubbleText.text = $"\"{text}\"";
                    _oppEmoteBubbleGo.SetActive(true);
                    _oppEmoteHideTime = Time.unscaledTime + duration;
                }
            }
            else
            {
                if (_plyEmoteBubbleGo != null && _plyEmoteBubbleText != null)
                {
                    _plyEmoteBubbleText.text = $"\"{text}\"";
                    _plyEmoteBubbleGo.SetActive(true);
                    _plyEmoteHideTime = Time.unscaledTime + duration;
                }
            }
        }

        public void ShowToast(string message, Color accent, float duration = 3.2f)
        {
            if (string.IsNullOrEmpty(message)) return;
            EnsureBuilt();
            if (_toastGo == null || _toastText == null) return;
            _toastText.text = message;
            if (_toastRim != null) _toastRim.effectColor = accent;
            _toastGo.SetActive(true);
            _toastHideTime = Time.unscaledTime + duration;
        }

        private void BuildWaveCOverlays(Font font)
        {
            Color panelBg = new Color(0.05f, 0.08f, 0.13f, 0.94f);
            Color goldRim = new Color(0.90f, 0.74f, 0.34f, 0.90f);

            // 1. PvE Stage Objective Banner (Top-Left cleanly below MatchClockAndOppManaPlate)
            RectTransform objRoot = UiFactory.CreatePanel(
                _hudRoot, "PveObjectiveBanner",
                new Vector2(0f, 1f), new Vector2(0f, 1f), new Vector2(0f, 1f),
                new Vector2(24f, -174f), new Vector2(360f, 60f),
                panelBg, goldRim, false);
            UiFactory.AddDepthShadow(objRoot.gameObject);
            _pveObjectiveGo = objRoot.gameObject;

            _pveObjectiveTitleText = UiFactory.CreateFixedText(objRoot, "Title", font, 12, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(1f, 0.88f, 0.44f, 1f), "★ ภารกิจด่าน",
                new Vector2(0f, 1f), new Vector2(12f, -15f), new Vector2(276f, 20f));
            _pveObjectiveProgressText = UiFactory.CreateFixedText(objRoot, "Progress", font, 11, FontStyle.Bold, TextAnchor.UpperLeft,
                new Color(0.88f, 0.93f, 0.99f, 1f), "",
                new Vector2(0f, 1f), new Vector2(12f, -40f), new Vector2(336f, 30f));
            _pveObjectiveProgressText.horizontalOverflow = HorizontalWrapMode.Wrap;
            _pveObjectiveProgressText.verticalOverflow = VerticalWrapMode.Truncate;
            _pveObjectiveGo.SetActive(false);

            // 2. Guided Tutorial Overlay Banner (Top-Center clearly below Opponent Nameplate & Fan)
            RectTransform tutRoot = UiFactory.CreatePanel(
                _hudRoot, "TutorialBanner",
                new Vector2(0.5f, 1f), new Vector2(0.5f, 1f), new Vector2(0.5f, 1f),
                new Vector2(0f, -114f), new Vector2(704f, 134f),
                new Color(0.06f, 0.08f, 0.15f, 0.96f), new Color(0.96f, 0.78f, 0.32f, 0.95f), true);
            UiFactory.AddDepthShadow(tutRoot.gameObject, 4f);
            _tutorialBannerGo = tutRoot.gameObject;

            RectTransform badge = UiFactory.CreatePill(tutRoot, "StepBadge",
                new Vector2(0f, 1f), new Vector2(0f, 1f),
                new Vector2(14f, -10f), new Vector2(118f, 24f),
                new Color(0.20f, 0.32f, 0.52f, 0.96f), goldRim, false);
            _tutorialStepText = UiFactory.CreateText(badge, "Lbl", font, 11, FontStyle.Bold, TextAnchor.MiddleCenter,
                new Color(1f, 0.92f, 0.62f, 1f), "บทฝึกที่ 1/43", Vector2.zero, Vector2.one, Vector2.zero, Vector2.zero);

            _tutorialTitleText = UiFactory.CreateFixedText(tutRoot, "Title", font, 16, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(1f, 0.92f, 0.66f, 1f), "บทฝึกการต่อสู้",
                new Vector2(0f, 1f), new Vector2(144f, -22f), new Vector2(440f, 24f));

            _tutorialDetailText = UiFactory.CreateText(tutRoot, "Detail", font, 13, FontStyle.Normal, TextAnchor.UpperLeft,
                new Color(0.92f, 0.95f, 0.99f, 1f), "",
                new Vector2(0.02f, 0.08f), new Vector2(0.71f, 0.70f), Vector2.zero, Vector2.zero);
            _tutorialDetailText.horizontalOverflow = HorizontalWrapMode.Wrap;
            _tutorialDetailText.verticalOverflow = VerticalWrapMode.Truncate;

            _tutorialNextBtn = UiFactory.CreateButton(tutRoot, "NextBtn", font, "ถัดไป ▶", 13,
                new Vector2(1f, 0f), new Vector2(-14f, 14f), new Vector2(176f, 40f),
                new Color(0.78f, 0.52f, 0.14f, 0.98f), new Color(1f, 0.97f, 0.88f, 1f), goldRim,
                out _, out _tutorialNextBtnText);
            _tutorialNextBtn.onClick.AddListener(() => OnTutorialNextClicked?.Invoke());

            _tutorialExitBtn = UiFactory.CreateButton(tutRoot, "ExitBtn", font, "ออกบทฝึก", 12,
                new Vector2(1f, 1f), new Vector2(-14f, -10f), new Vector2(104f, 28f),
                new Color(0.32f, 0.14f, 0.16f, 0.95f), new Color(1f, 0.88f, 0.88f, 1f), new Color(0.88f, 0.42f, 0.42f, 0.7f),
                out _, out _);
            _tutorialExitBtn.onClick.AddListener(() => OnTutorialExitClicked?.Invoke());

            _tutorialBannerGo.SetActive(false);
        }

        public void ShowTutorialStep(ServerEnvelopeBase env)
        {
            if (env == null) return;
            EnsureBuilt();
            if (_tutorialBannerGo == null) return;

            _tutorialBannerGo.SetActive(true);
            int total = Mathf.Max(1, env.totalSteps);
            int cur = Mathf.Clamp(env.stepIndex + 1, 1, total);
            if (_tutorialStepText != null)
                _tutorialStepText.text = env.completed ? "★ จบบทฝึกแล้ว!" : $"บทฝึกที่ {cur}/{total}";
            if (_tutorialTitleText != null)
                _tutorialTitleText.text = string.IsNullOrEmpty(env.title) ? (env.titleEn ?? "บทฝึก") : env.title;
            if (_tutorialDetailText != null)
                _tutorialDetailText.text = string.IsNullOrEmpty(env.detail) ? (env.detailEn ?? "") : env.detail;

            if (_tutorialNextBtn != null)
            {
                bool showNext = env.completed || !string.IsNullOrEmpty(env.buttonLabel) || !string.IsNullOrEmpty(env.lessonId);
                _tutorialNextBtn.gameObject.SetActive(showNext);
            }
            if (_tutorialNextBtnText != null)
            {
                _tutorialNextBtnText.text = env.completed
                    ? "จบการฝึก • กลับหน้าหลัก"
                    : (!string.IsNullOrEmpty(env.buttonLabel) ? env.buttonLabel : "ถัดไป ▶");
            }
        }

        public void HideTutorialOverlay()
        {
            if (_tutorialBannerGo != null) _tutorialBannerGo.SetActive(false);
        }

        private void SyncPveObjective(ServerGameState state)
        {
            if (_pveObjectiveGo == null) return;
            PveObjectiveStateDto obj = state?.pveObjective;
            if (obj == null)
            {
                _pveObjectiveGo.SetActive(false);
                return;
            }

            _pveObjectiveGo.SetActive(true);
            string statusTag = obj.status == "WON" ? " [สำเร็จ!]" : (obj.status == "LOST" ? " [ล้มเหลว]" : "");
            if (_pveObjectiveTitleText != null)
            {
                _pveObjectiveTitleText.text = $"★ {obj.label}{statusTag}";
                _pveObjectiveTitleText.color = obj.status == "WON"
                    ? new Color(0.46f, 0.98f, 0.58f, 1f)
                    : (obj.status == "LOST" ? new Color(1f, 0.44f, 0.44f, 1f) : new Color(1f, 0.88f, 0.44f, 1f));
            }
            if (_pveObjectiveProgressText != null)
            {
                string deadlineStr = obj.deadline.HasValue
                    ? $" • เหลืออีก {Math.Max(0, obj.deadline.Value - obj.elapsedAiTurns)}/{obj.deadline.Value} เทิร์น"
                    : "";
                string progStr = obj.goal > 0 ? $"ความคืบหน้า: {obj.progress}/{obj.goal}" : obj.description;
                _pveObjectiveProgressText.text = $"{progStr}{deadlineStr}";
            }
        }

        private static Button CreateChamferPillButton(
            Transform parent,
            string name,
            Font font,
            string label,
            int fontSize,
            Vector2 anchor,
            Vector2 pivot,
            Vector2 anchoredPos,
            Vector2 size,
            Color bgCol,
            Color textCol,
            Color rimCol,
            out Image bgImg,
            out Text lbl)
        {
            RectTransform rect = UiFactory.CreatePill(parent, name, anchor, pivot, anchoredPos, size, bgCol, rimCol, true);
            UiFactory.AddDepthShadow(rect.gameObject);
            bgImg = rect.GetComponent<Image>();
            Button btn = rect.gameObject.AddComponent<Button>();
            btn.targetGraphic = bgImg;
            UiFactory.ApplyButtonTransition(btn);
            lbl = UiFactory.CreateText(rect, "Label", font, fontSize, FontStyle.Bold, TextAnchor.MiddleCenter,
                textCol, label, Vector2.zero, Vector2.one, new Vector2(6f, 2f), new Vector2(-6f, -2f));
            return btn;
        }

        private static void CreateHeroMedallion(
            RectTransform parent,
            string name,
            Vector2 anchor,
            Vector2 anchoredPos,
            float size,
            int crestIndex,
            Color fillCol,
            Color rimCol,
            Sprite orbSprite,
            Font font,
            string initialHp,
            out Button btn,
            out Image glowImg,
            out Text hpTxt,
            out GameObject armorGo,
            out Text armorTxt)
        {
            RectTransform root = UiFactory.CreatePanel(parent, name, anchor, anchor, new Vector2(0.5f, 0.5f),
                anchoredPos, new Vector2(size, size), fillCol, null, true);
            Image bg = root.GetComponent<Image>();
            bool isPlayer = name.Contains("Player");
            Sprite hovlHeroGem = Resources.Load<Sprite>(isPlayer ? "HovlVfx/HeroGem_Player" : "HovlVfx/HeroGem_Opponent");
            Sprite hovlArmorGem = Resources.Load<Sprite>("HovlVfx/HeroGem_Armor");
            Sprite crest = hovlHeroGem != null ? hovlHeroGem : BattleSprite(crestIndex, null);
            bg.sprite = crest != null ? crest : FantasyUiArt.CircleSprite;
            if (crest != null) bg.color = Color.white;
            bg.type = Image.Type.Simple;
            UiFactory.AddDepthShadow(root.gameObject, 3f);

            // Target highlight aura behind medallion
            RectTransform glowRect = UiFactory.CreatePanel(root, "TargetGlow", Vector2.zero, Vector2.one, new Vector2(0.5f, 0.5f),
                Vector2.zero, Vector2.zero, new Color(1f, 0.3f, 0.25f, 0f), null, false);
            glowRect.offsetMin = new Vector2(-9f, -9f);
            glowRect.offsetMax = new Vector2(9f, 9f);
            glowImg = glowRect.GetComponent<Image>();
            glowImg.sprite = orbSprite != null ? orbSprite : FantasyUiArt.CircleSprite;
            glowImg.type = Image.Type.Simple;

            Image crestImage = null;
            if (crest != null)
            {
                // Keep the existing target glow behind the crest artwork.
                glowRect.SetAsFirstSibling();
                if (hovlHeroGem != null)
                {
                    RectTransform gemRect = UiFactory.CreatePanel(root, "EngravedCrest",
                        new Vector2(0.5f, 0.5f), new Vector2(0.5f, 0.5f), new Vector2(0.5f, 0.5f),
                        Vector2.zero, new Vector2(size * 0.96f, size * 1.18f), Color.white, null, false);
                    crestImage = gemRect.GetComponent<Image>();
                    crestImage.sprite = hovlHeroGem;
                    crestImage.preserveAspect = true;
                    crestImage.raycastTarget = false;
                }
                else
                {
                    crestImage = AddBattleIcon(root, "EngravedCrest", crestIndex, size, Vector2.zero, fillCol);
                }
                // The visible crest stays a child so the targeting halo is not painted over it.
                bg.color = Color.clear;
            }
            else
            {
                // Fallback gilded bezel overlay
                GameObject bezelGo = new GameObject("MedallionBezel");
                bezelGo.transform.SetParent(root, false);
                RectTransform bezelRect = bezelGo.AddComponent<RectTransform>();
                bezelRect.anchorMin = Vector2.zero;
                bezelRect.anchorMax = Vector2.one;
                bezelRect.offsetMin = new Vector2(-3f, -3f);
                bezelRect.offsetMax = new Vector2(3f, 3f);
                Image bezelImg = bezelGo.AddComponent<Image>();
                bezelImg.sprite = FantasyUiArt.MedallionFrameSprite;
                bezelImg.type = Image.Type.Simple;
                bezelImg.color = rimCol;
                bezelImg.raycastTarget = false;
            }

            btn = root.gameObject.AddComponent<Button>();
            btn.targetGraphic = crestImage != null ? crestImage : bg;
            UiFactory.ApplyButtonTransition(btn);

            hpTxt = UiFactory.CreateText(root, "HP", font, Mathf.RoundToInt(size * 0.36f), FontStyle.Bold, TextAnchor.MiddleCenter,
                InkWhite, initialHp, Vector2.zero, new Vector2(1f, (crest == null || hovlHeroGem != null) ? 1f : 0.70f), Vector2.zero, Vector2.zero);
            Outline o = hpTxt.gameObject.AddComponent<Outline>();
            o.effectColor = new Color(0f, 0f, 0f, 0.94f);
            o.effectDistance = new Vector2(1.6f, -1.6f);

            RectTransform armorRect = UiFactory.CreatePanel(root, "ArmorBadge", new Vector2(1f, 0f), new Vector2(1f, 0f), new Vector2(0.5f, 0.5f),
                new Vector2(-4f, 6f), new Vector2(28f, 32f), new Color(0.18f, 0.26f, 0.42f, 0.98f), null, false);
            Sprite shield = hovlArmorGem != null ? hovlArmorGem : BattleSprite(ShieldSprite, null);
            Image armorImg = armorRect.GetComponent<Image>();
            armorImg.sprite = shield != null ? shield : FantasyUiArt.CircleSprite;
            if (shield != null) armorImg.color = Color.white;
            armorImg.type = Image.Type.Simple;
            armorImg.preserveAspect = hovlArmorGem != null;
            armorGo = armorRect.gameObject;
            armorTxt = UiFactory.CreateText(armorRect, "Val", font, 12, FontStyle.Bold, TextAnchor.MiddleCenter,
                Color.white, "0", Vector2.zero, Vector2.one, Vector2.zero, Vector2.zero);
            Outline armorOut = armorTxt.gameObject.AddComponent<Outline>();
            armorOut.effectColor = new Color(0f, 0f, 0f, 0.94f);
            armorOut.effectDistance = new Vector2(1.4f, -1.4f);
            armorGo.SetActive(false);
        }

        public void SyncState(ServerGameState state, ProjectedPlayOptionsDto opts, string opponentDisplayName, bool interactionBlocked = false, string blockedLabel = null)
        {
            if (state == null || state.players == null) return;
            if (state.turnNumber > 0) _lastTurnNumber = state.turnNumber;
            _interactionBlocked = interactionBlocked;
            _interactionBlockedLabel = blockedLabel;
            EnsureBuilt();
            SetVisible(true);

            _currentPhase = state.phase;
            _activePlayer = state.activePlayer;
            _actingSeat = opts?.actingSeat ?? state.activePlayer;
            _lastClock = state.clock;
            _lastSyncRealtime = Time.unscaledTime;
            _lastClockKey = -1;

            if (_roundTurnText != null)
                _roundTurnText.text = $"รอบ {state.roundNumber} • T{state.turnNumber}";

            if (_oppDiffTagText != null)
                _oppDiffTagText.text = string.IsNullOrEmpty(state.aiDifficulty) ? "PvP" : $"AI: {(state.aiDifficulty == "normal" ? "Normal" : "Hard")}";

            if (state.players.TryGetValue("ai", out ServerPlayerState ai))
            {
                int aiHandCount = ai.hand?.Count ?? 0;
                string aiName = string.IsNullOrEmpty(opponentDisplayName) ? "คู่ต่อสู้" : opponentDisplayName;
                if (_oppNameText != null) _oppNameText.text = aiName;
                int oppHp = _overrideOppHp ?? (ai.hero != null ? Mathf.Max(0, ai.hero.hp) : 0);
                if (_oppHpText != null) _oppHpText.text = Mathf.Max(0, oppHp).ToString();
                if (_oppArmorGo != null && _oppArmorText != null)
                {
                    int armor = _overrideOppArmor ?? (ai.hero?.armor ?? 0);
                    _oppArmorGo.SetActive(armor > 0);
                    _oppArmorText.text = Mathf.Max(0, armor).ToString();
                }
                if (_oppStatusText != null) _oppStatusText.text = FormatHeroStatuses(ai.hero?.statuses);

                SyncOpponentCardBacks(state.phase == "MULLIGAN" ? 0 : aiHandCount);

                int oppTotalMana = 0;
                for (int i = 0; i < 7; i++)
                {
                    int avail = 0;
                    ai.manaPool?.TryGetValue(ColorOrder[i], out avail);
                    _oppManaAvail[i] = avail;
                    oppTotalMana += avail;
                    PaintMana(_oppManaIcons[i], _oppManaCounts[i], avail, 0, false);
                }
                if (_oppManaTotalText != null) _oppManaTotalText.text = $"✦ {oppTotalMana}";
            }

            if (state.players.TryGetValue("player", out ServerPlayerState ply))
            {
                if (_plyNameText != null) _plyNameText.text = "ผู้ท้าชิง (คุณ)";
                int plyHp = _overridePlyHp ?? (ply.hero != null ? Mathf.Max(0, ply.hero.hp) : 0);
                if (_plyHpText != null) _plyHpText.text = Mathf.Max(0, plyHp).ToString();
                if (_plyArmorGo != null && _plyArmorText != null)
                {
                    int armor = _overridePlyArmor ?? (ply.hero?.armor ?? 0);
                    _plyArmorGo.SetActive(armor > 0);
                    _plyArmorText.text = Mathf.Max(0, armor).ToString();
                }
                if (_plyStatusText != null) _plyStatusText.text = FormatHeroStatuses(ply.hero?.statuses);

                bool pickable = state.phase == "PLAYING" && _actingSeat == "player" && state.turnStep == "MANA_PICK" && !ply.manaPickedThisTurn;
                if (_manaPickBarGo != null)
                {
                    _manaPickBarGo.SetActive(pickable);
                    if (pickable)
                    {
                        for (int i = 0; i < 7; i++)
                        {
                            bool isDeckColor = ply.deckColors != null && ply.deckColors.Contains(ColorOrder[i]);
                            if (_hexManaRims[i] != null)
                            {
                                _hexManaRims[i].effectColor = isDeckColor
                                    ? new Color(1f, 0.88f, 0.34f, 1f)
                                    : StreamingCardCatalog.GetManaUnityColor(ColorOrder[i]);
                            }
                        }
                    }
                }

                int totalAvail = 0, totalMax = 0;
                for (int i = 0; i < 7; i++)
                {
                    string cKey = ColorOrder[i];
                    int avail = 0, max = 0;
                    ply.manaPool?.TryGetValue(cKey, out avail);
                    ply.maxManaPool?.TryGetValue(cKey, out max);
                    _plyManaAvail[i] = avail;
                    _plyManaMax[i] = max;
                    totalAvail += avail;
                    totalMax += max;

                    if (_balance[i]) _balance[i].text = $"มานาสี{ColorThai[i]}    {avail} / {max}";
                    PaintMana(_manaIcons[i], _manaTexts[i], avail, max, false);
                }
                if (_plyManaTotalText != null) _plyManaTotalText.text = $"{totalAvail}/{totalMax}";

                for (int i = 0; i < 7; i++)
                {
                    string cKey = ColorOrder[i];
                    int count = 0;
                    ply.resources?.TryGetValue(cKey, out count);
                    ProjectedUsableResourceSummary resMeta = GetUsableSummary(opts, cKey);
                    _resCount[i] = count;
                    _resCost[i] = resMeta.cost > 0 ? resMeta.cost : 1;
                    _resValid[i] = resMeta.valid;
                    if (_resTexts[i] != null)
                    {
                        _resTexts[i].text = $"{count}/{_resCost[i]}";
                        _resTexts[i].color = resMeta.valid ? InkWhite : DimValue;
                    }
                    if (_resBtns[i] != null) _resBtns[i].interactable = resMeta.valid;
                    if (_resIcons[i] != null)
                    {
                        Color tint = _resIcons[i].color;
                        tint.a = resMeta.valid ? 1f : count > 0 ? 0.72f : 0.55f;
                        _resIcons[i].color = tint;
                    }
                    if (_resBgs[i] != null)
                        _resBgs[i].color = resMeta.valid ? Color.white : new Color(0.72f, 0.70f, 0.68f);
                }
            }

            UpdatePhaseRail(state.activePlayer, state.turnStep, _actingSeat);
            UpdatePrimaryButtons(state, opts);
            SyncPveObjective(state);
            RefreshClockDisplayIfChanged();
        }

        private void SyncOpponentCardBacks(int count)
        {
            if (_oppCardBackFanRoot == null) return;
            int clamped = Mathf.Clamp(count, 0, 8);

            while (_oppCardBacks.Count < clamped)
            {
                GameObject go = new GameObject($"OppCardBack_{_oppCardBacks.Count}");
                go.transform.SetParent(_oppCardBackFanRoot, false);
                RectTransform r = go.AddComponent<RectTransform>();
                r.sizeDelta = new Vector2(44f, 66f);
                Image img = go.AddComponent<Image>();
                img.sprite = FantasyUiArt.CardBackSprite;
                img.raycastTarget = false;
                _oppCardBacks.Add(img);
            }

            for (int i = 0; i < _oppCardBacks.Count; i++)
            {
                bool active = i < clamped;
                _oppCardBacks[i].gameObject.SetActive(active);
                if (!active) continue;

                float norm = clamped > 1 ? ((float)i / (clamped - 1)) * 2f - 1f : 0f;
                RectTransform r = _oppCardBacks[i].rectTransform;
                r.anchoredPosition = new Vector2(norm * Mathf.Min(118f, (clamped - 1) * 18f), -2f - Mathf.Abs(norm) * 3f);
                r.localRotation = Quaternion.Euler(0f, 0f, -norm * 5.2f);
            }
        }

        private struct ProjectedUsableResourceSummary { public bool valid; public int cost; }

        private static ProjectedUsableResourceSummary GetUsableSummary(ProjectedPlayOptionsDto opts, string color)
        {
            if (opts?.usableResources != null)
            {
                for (int i = 0; i < opts.usableResources.Count; i++)
                {
                    var u = opts.usableResources[i];
                    if (u.color == color) return new ProjectedUsableResourceSummary { valid = u.valid, cost = u.cost };
                }
            }
            return new ProjectedUsableResourceSummary { valid = false, cost = color == "YELLOW" || color == "BLACK" || color == "WHITE" ? 2 : 1 };
        }

        private void UpdatePhaseRail(string activePlayer, string turnStep, string actingSeat)
        {
            for (int i = 0; i < 6; i++)
            {
                bool isStep = StepOrder[i] == turnStep;
                bool activePly = activePlayer == "player" && isStep;
                bool activeOpp = activePlayer == "ai" && isStep;
                bool responsePly = actingSeat == "player" && !activePly && isStep;

                if (_phaseRailPills[i] != null)
                {
                    if (activePly)
                        _phaseRailPills[i].color = new Color(0.90f, 0.66f, 0.18f, 0.98f);
                    else if (responsePly)
                        _phaseRailPills[i].color = new Color(0.20f, 0.50f, 0.78f, 0.98f);
                    else if (activeOpp)
                        _phaseRailPills[i].color = new Color(0.76f, 0.24f, 0.20f, 0.98f);
                    else
                        _phaseRailPills[i].color = new Color(0.10f, 0.12f, 0.18f, 0.94f);
                }
                if (_phaseRailTexts[i] != null)
                {
                    _phaseRailTexts[i].color = activePly
                        ? new Color(0.08f, 0.05f, 0.02f, 1f)
                        : ((activeOpp || responsePly) ? Color.white : new Color(0.76f, 0.82f, 0.90f, 0.92f));
                }
            }
        }

        private void UpdatePrimaryButtons(ServerGameState state, ProjectedPlayOptionsDto opts)
        {
            bool canAct = !_interactionBlocked && state.phase == "PLAYING" && _actingSeat == "player" &&
                          state.pendingBoardKeepChoice == null && state.pendingDrawHandChoice == null;

            string primaryLbl = _interactionBlocked
                ? (string.IsNullOrEmpty(_interactionBlockedLabel) ? "กำลังดำเนินการ..." : _interactionBlockedLabel)
                : "รอคู่ต่อสู้...";
            Color bgCol = _interactionBlocked
                ? new Color(0.28f, 0.22f, 0.22f, 0.92f)
                : new Color(0.22f, 0.25f, 0.32f, 0.92f);
            Color txtCol = new Color(0.84f, 0.86f, 0.90f, 1f);
            bool primaryEnabled = canAct;

            bool hasAttackable = opts?.attackableMinionIds != null && opts.attackableMinionIds.Count > 0;

            if (canAct)
            {
                switch (state.turnStep)
                {
                    case "MANA_PICK":
                        primaryLbl = "✦ เลือกสีมานา";
                        primaryEnabled = false;
                        bgCol = new Color(0.86f, 0.62f, 0.14f, 0.92f);
                        txtCol = new Color(0.08f, 0.05f, 0.02f, 1f);
                        break;
                    case "MAIN_1":
                        if (hasAttackable)
                        {
                            primaryLbl = "⚔ เข้าสู่การต่อสู้";
                            bgCol = new Color(0.90f, 0.58f, 0.14f, 0.98f);
                            txtCol = new Color(0.08f, 0.05f, 0.02f, 1f);
                        }
                        else
                        {
                            primaryLbl = "⚔ จบเทิร์น";
                            bgCol = new Color(0.92f, 0.72f, 0.18f, 0.98f);
                            txtCol = new Color(0.08f, 0.05f, 0.02f, 1f);
                        }
                        break;
                    case "DECLARE_ATTACKERS":
                        int atkCount = state.combat?.attackers?.Count ?? 0;
                        primaryLbl = atkCount > 0 ? $"ยืนยันโจมตี ({atkCount})" : "ข้ามการโจมตี";
                        bgCol = new Color(0.82f, 0.24f, 0.18f, 0.98f);
                        txtCol = Color.white;
                        break;
                    case "DECLARE_BLOCKERS":
                        primaryLbl = "ยืนยันตัวป้องกัน";
                        bgCol = new Color(0.18f, 0.52f, 0.82f, 0.98f);
                        txtCol = Color.white;
                        break;
                    case "COMBAT_TRICKS":
                        primaryLbl = "ผ่าน (Tricks)";
                        bgCol = new Color(0.46f, 0.30f, 0.74f, 0.98f);
                        txtCol = Color.white;
                        break;
                    case "MAIN_2":
                        primaryLbl = "⚔ จบเทิร์น";
                        bgCol = new Color(0.88f, 0.64f, 0.16f, 0.98f);
                        txtCol = new Color(0.08f, 0.05f, 0.02f, 1f);
                        break;
                }
            }

            if (_primaryBtn != null) _primaryBtn.interactable = primaryEnabled;
            if (_primaryBg != null) _primaryBg.color = bgCol;
            if (_primaryText != null) { _primaryText.text = primaryLbl; _primaryText.color = txtCol; }
            if (_primaryHotkeyText != null)
            {
                _primaryHotkeyText.gameObject.SetActive(primaryEnabled);
                _primaryHotkeyText.color = txtCol == Color.white
                    ? new Color(1f, 1f, 1f, 0.82f)
                    : new Color(0.10f, 0.06f, 0.01f, 0.86f);
            }

            bool showAtkAll = canAct && (state.turnStep == "MAIN_1" || state.turnStep == "DECLARE_ATTACKERS") && hasAttackable;
            if (_attackAllBtn != null) _attackAllBtn.gameObject.SetActive(showAtkAll);

            bool showQuickEnd = canAct && state.turnStep == "MAIN_1" && hasAttackable;
            if (_quickEndTurnBtn != null) _quickEndTurnBtn.gameObject.SetActive(showQuickEnd);
            if (_primaryBtn != null)
                ((RectTransform)_primaryBtn.transform).sizeDelta = new Vector2(showQuickEnd ? 178f : showAtkAll ? 263f : 356f, 43f);
        }

        public void SyncTimerOnly(ServerMatchClockState clock)
        {
            if (clock == null) return;
            _lastClock = clock;
            _lastSyncRealtime = Time.unscaledTime;
            _lastClockKey = -1;
            RefreshClockDisplayIfChanged();
        }

        public void SetHeroTargetHighlights(bool highlightOpponent, bool highlightPlayer)
        {
            _oppTargetGlow = highlightOpponent;
            _plyTargetGlow = highlightPlayer;
            if (_oppHeroGlow != null && !highlightOpponent) _oppHeroGlow.color = new Color(1f, 0.3f, 0.25f, 0f);
            if (_plyHeroGlow != null && !highlightPlayer) _plyHeroGlow.color = new Color(0.28f, 0.95f, 0.56f, 0f);
        }

        public void SetHeroVitalsOverride(bool isPlayer, int hp, int armor)
        {
            int clampedHp = Mathf.Max(0, hp);
            int clampedArmor = Mathf.Max(0, armor);
            if (isPlayer)
            {
                _overridePlyHp = clampedHp;
                _overridePlyArmor = clampedArmor;
                if (_plyHpText != null) _plyHpText.text = clampedHp.ToString();
                if (_plyArmorGo != null && _plyArmorText != null)
                {
                    _plyArmorGo.SetActive(clampedArmor > 0);
                    _plyArmorText.text = clampedArmor.ToString();
                }
            }
            else
            {
                _overrideOppHp = clampedHp;
                _overrideOppArmor = clampedArmor;
                if (_oppHpText != null) _oppHpText.text = clampedHp.ToString();
                if (_oppArmorGo != null && _oppArmorText != null)
                {
                    _oppArmorGo.SetActive(clampedArmor > 0);
                    _oppArmorText.text = clampedArmor.ToString();
                }
            }
        }

        public void ClearHeroVitalsOverrides()
        {
            _overridePlyHp = null;
            _overridePlyArmor = null;
            _overrideOppHp = null;
            _overrideOppArmor = null;
        }

        public void SetPrompt(string msg)
        {
            if (_promptBanner == null || _promptText == null) return;
            bool show = !string.IsNullOrEmpty(msg);
            _promptBanner.SetActive(show);
            if (show) _promptText.text = msg;
        }

        public void ShowHoverPreview(string cardId, ServerMinionInstance minion = null, ProjectedEffectiveStatsDto effStats = null, int? costOverride = null, string unplayableReason = null)
        {
            if (_previewRoot == null || string.IsNullOrEmpty(cardId) || cardId == "hidden_card") return;
            EngineCardDefinition def = StreamingCardCatalog.GetCard(cardId);
            if (def == null) return;

            var activeKeywords = effStats?.keywords ?? minion?.keywords ?? def.keywords;
            _previewRoot.SetActive(true);
            _previewFace.Bind(def, effStats?.attack ?? minion?.attack,
                effStats?.health ?? minion?.health, effStats?.armor ?? minion?.armor,
                activeKeywords, costOverride: costOverride);
            if (_previewOverflowPanel != null && _previewOverflowText != null)
            {
                string glossary = PaintedCardFace.GetKeywordGlossarySummary(activeKeywords);
                bool hasReason = !string.IsNullOrEmpty(unplayableReason);
                bool hasLong = _previewFace.HasLongRules && !string.IsNullOrEmpty(_previewFace.FullRulesText);
                bool hasGlossary = !string.IsNullOrEmpty(glossary);
                bool showOverlay = hasReason || hasLong || hasGlossary;

                _previewOverflowPanel.SetActive(showOverlay);
                if (showOverlay)
                {
                    var sb = new StringBuilder(192);
                    if (hasReason)
                        sb.Append($"<color=#FF7878><b>✕ {FormatUnplayableReason(unplayableReason)}</b></color>");
                    if (hasLong)
                    {
                        if (sb.Length > 0) sb.Append('\n');
                        sb.Append($"<color=#F2C96B><b>{ArcaneLocale.GetCardName(def)}</b></color>\n{_previewFace.FullRulesText}");
                    }
                    if (hasGlossary)
                    {
                        if (sb.Length > 0) sb.Append('\n');
                        sb.Append(glossary);
                    }
                    _previewOverflowText.text = sb.ToString();
                    LayoutRebuilder.ForceRebuildLayoutImmediate(_previewOverflowPanel.GetComponent<RectTransform>());
                }
            }
        }

        public void HideHoverPreview()
        {
            if (_previewOverflowPanel != null && _previewOverflowPanel.activeSelf)
                _previewOverflowPanel.SetActive(false);
            if (_previewRoot != null && _previewRoot.activeSelf)
                _previewRoot.SetActive(false);
        }

        private struct ParsedLogEntry
        {
            public string ActorLabel;
            public string Side; // "player", "ai", "system"
            public string Message;
            public string CardId;
            public int Turn;
        }

        public void AppendActionLogLines(IReadOnlyList<GameEventDto> events)
        {
            if (events == null || events.Count == 0 || _logListContent == null) return;

            var playedCardsInBatch = new HashSet<string>();
            for (int i = 0; i < events.Count; i++)
            {
                GameEventDto ev = events[i];
                if (ev == null) continue;
                if (ev.turnNumber > 0) _lastTurnNumber = ev.turnNumber;

                // Deduplicate CARD_PLAYED + immediate MINION_SUMMONED/SPELL_CAST/FIELD_PLAYED for the same card
                if (ev.type == "CARD_PLAYED" && !string.IsNullOrEmpty(ev.cardId))
                    playedCardsInBatch.Add((ev.playerId ?? "") + ":" + ev.cardId);
                else if ((ev.type == "MINION_SUMMONED" || ev.type == "SPELL_CAST" || ev.type == "FIELD_PLAYED") &&
                         !string.IsNullOrEmpty(ev.cardId) &&
                         playedCardsInBatch.Contains((ev.playerId ?? ev.ownerId ?? "") + ":" + ev.cardId))
                    continue;

                if (!TryParseLogEntry(ev, _lastTurnNumber, out ParsedLogEntry entry)) continue;
                AddActionLogRow(entry);
            }

            if (_logCountText != null) _logCountText.text = _logRowObjects.Count.ToString();
            if (_logEmptyHintGo != null) _logEmptyHintGo.SetActive(_logRowObjects.Count == 0);
            LayoutRebuilder.ForceRebuildLayoutImmediate(_logListContent);
            if (_logScrollRect != null) _logScrollRect.verticalNormalizedPosition = 0f;
        }

        private void AddActionLogRow(ParsedLogEntry entry)
        {
            const int maxRows = 40;
            while (_logRowObjects.Count >= maxRows)
            {
                if (_logRowObjects[0] != null) Destroy(_logRowObjects[0]);
                _logRowObjects.RemoveAt(0);
            }

            bool isPlayer = entry.Side == "player";
            bool isAi = entry.Side == "ai";
            Color bgCol = isPlayer
                ? new Color(0.06f, 0.14f, 0.15f, 0.94f)
                : (isAi ? new Color(0.18f, 0.06f, 0.10f, 0.94f) : new Color(0.12f, 0.11f, 0.08f, 0.94f));
            Color rimCol = isPlayer
                ? new Color(0.22f, 0.62f, 0.56f, 0.85f)
                : (isAi ? new Color(0.68f, 0.22f, 0.34f, 0.85f) : new Color(0.76f, 0.62f, 0.30f, 0.85f));
            Color actorCol = isPlayer
                ? new Color(0.56f, 0.92f, 0.84f, 1f)
                : (isAi ? new Color(1.0f, 0.62f, 0.70f, 1f) : new Color(1.0f, 0.88f, 0.52f, 1f));

            Font font = ArenaFontProvider.GetFont();
            GameObject rowGo = new GameObject("LogRow", typeof(RectTransform));
            rowGo.transform.SetParent(_logListContent, false);
            Image bg = rowGo.AddComponent<Image>();
            bg.color = bgCol;
            bg.raycastTarget = true;

            Outline rim = rowGo.AddComponent<Outline>();
            rim.effectColor = rimCol;
            rim.effectDistance = new Vector2(1.2f, -1.2f);

            LayoutElement le = rowGo.AddComponent<LayoutElement>();
            le.minHeight = 52f;
            le.preferredHeight = 54f;

            // Top meta line: Actor (left) + Turn N (right)
            UiFactory.CreateFixedText(rowGo.transform, "Actor", font, 11, FontStyle.Bold, TextAnchor.MiddleLeft,
                actorCol, entry.ActorLabel, new Vector2(0f, 1f), new Vector2(10f, -5f), new Vector2(180f, 16f));

            UiFactory.CreateFixedText(rowGo.transform, "Turn", font, 11, FontStyle.Normal, TextAnchor.MiddleRight,
                new Color(0.76f, 0.74f, 0.66f, 0.86f), $"Turn {Mathf.Max(1, entry.Turn)}",
                new Vector2(1f, 1f), new Vector2(-10f, -5f), new Vector2(80f, 16f));

            // Main message line
            bool hasCard = !string.IsNullOrEmpty(entry.CardId) && entry.CardId != "hidden_card" && StreamingCardCatalog.GetCard(entry.CardId) != null;
            Text msgTxt = UiFactory.CreateText(rowGo.transform, "Msg", font, 13, FontStyle.Normal, TextAnchor.MiddleLeft,
                new Color(0.96f, 0.95f, 0.92f, 1f), entry.Message,
                new Vector2(0f, 0f), new Vector2(1f, 1f),
                new Vector2(10f, 5f), new Vector2(hasCard ? -32f : -10f, -21f));
            msgTxt.horizontalOverflow = HorizontalWrapMode.Wrap;
            msgTxt.verticalOverflow = VerticalWrapMode.Overflow;

            if (hasCard)
            {
                UiFactory.CreateFixedText(rowGo.transform, "CardHint", font, 14, FontStyle.Bold, TextAnchor.MiddleCenter,
                    new Color(0.98f, 0.84f, 0.44f, 0.92f), "❖",
                    new Vector2(1f, 0f), new Vector2(-6f, 6f), new Vector2(24f, 24f));

                string hoverCardId = entry.CardId;
                Color normalRim = rimCol;
                Color normalBg = bgCol;
                EventTrigger trigger = rowGo.AddComponent<EventTrigger>();

                var enterEntry = new EventTrigger.Entry { eventID = EventTriggerType.PointerEnter };
                enterEntry.callback.AddListener(_ =>
                {
                    rim.effectColor = new Color(1f, 0.86f, 0.36f, 1f);
                    bg.color = Color.Lerp(normalBg, new Color(0.24f, 0.22f, 0.16f, 0.98f), 0.45f);
                    ShowHoverPreview(hoverCardId);
                });
                trigger.triggers.Add(enterEntry);

                var exitEntry = new EventTrigger.Entry { eventID = EventTriggerType.PointerExit };
                exitEntry.callback.AddListener(_ =>
                {
                    rim.effectColor = normalRim;
                    bg.color = normalBg;
                    HideHoverPreview();
                });
                trigger.triggers.Add(exitEntry);
            }

            _logRowObjects.Add(rowGo);
        }

        public void ClearLog()
        {
            for (int i = 0; i < _logRowObjects.Count; i++)
                if (_logRowObjects[i] != null) Destroy(_logRowObjects[i]);
            _logRowObjects.Clear();
            _lastTurnNumber = 1;
            if (_logCountText != null) _logCountText.text = "0";
            if (_logEmptyHintGo != null) _logEmptyHintGo.SetActive(true);
        }

        private static bool TryParseLogEntry(GameEventDto ev, int turnNumber, out ParsedLogEntry entry)
        {
            entry = default;
            if (ev == null) return false;
            string actorId = !string.IsNullOrEmpty(ev.playerId) ? ev.playerId : (!string.IsNullOrEmpty(ev.ownerId) ? ev.ownerId : ev.sourcePlayerId);
            string side = actorId == "ai" ? "ai" : (actorId == "player" ? "player" : "system");
            string who = side == "ai" ? "AI" : (side == "player" ? "คุณ" : "ระบบ");
            string cid = !string.IsNullOrEmpty(ev.cardId) ? ev.cardId : ev.sourceCardId;
            EngineCardDefinition def = !string.IsNullOrEmpty(cid) ? StreamingCardCatalog.GetCard(cid) : null;
            string cname = def != null ? ArcaneLocale.GetCardName(def) : cid;

            switch (ev.type)
            {
                case "TURN_MANA_PICKED":
                    entry = new ParsedLogEntry { ActorLabel = who, Side = side, Message = $"{who} เลือกมานาสี {ev.color}", Turn = turnNumber };
                    return true;
                case "CARD_PLAYED":
                case "SPELL_CAST":
                case "FIELD_PLAYED":
                    entry = new ParsedLogEntry { ActorLabel = who, Side = side, Message = $"{who} เล่น {cname}", CardId = cid, Turn = turnNumber };
                    return true;
                case "MINION_SUMMONED":
                    entry = new ParsedLogEntry { ActorLabel = who, Side = side, Message = $"{who} อัญเชิญ {cname}", CardId = cid, Turn = turnNumber };
                    return true;
                case "MINION_DIED":
                case "POISON_LETHAL":
                    entry = new ParsedLogEntry { ActorLabel = who, Side = side, Message = $"{cname} ({who}) ถูกทำลาย", CardId = cid, Turn = turnNumber };
                    return true;
                case "FINAL_TRIGGER_FIRED":
                    entry = new ParsedLogEntry { ActorLabel = who, Side = side, Message = $"✦ Final Trigger: {cname}", CardId = cid, Turn = turnNumber };
                    return true;
                case "ABILITY_ACTIVATED":
                    entry = new ParsedLogEntry { ActorLabel = who, Side = side, Message = $"⚡ {who} ใช้สกิล {cname}", CardId = cid, Turn = turnNumber };
                    return true;
                case "ATTACK_DECLARED":
                    entry = new ParsedLogEntry { ActorLabel = who, Side = side, Message = $"⚔ {who} ประกาศโจมตี", Turn = turnNumber };
                    return true;
                case "TIME_OF_DAY_CHANGED":
                    entry = new ParsedLogEntry { ActorLabel = "เวลาสนาม", Side = "system", Message = ev.to == "NIGHT" ? "☾ เข้าสู่ช่วงเวลากลางคืน" : "☀ เข้าสู่ช่วงเวลากลางวัน", Turn = turnNumber };
                    return true;
                case "RESOURCE_USED":
                    entry = new ParsedLogEntry { ActorLabel = who, Side = side, Message = $"{who} ใช้ทรัพยากร {ev.color}", Turn = turnNumber };
                    return true;
                case "GAME_OVER":
                    entry = new ParsedLogEntry { ActorLabel = "จบเกม", Side = "system", Message = $"★ จบเกม ({ev.winner})", Turn = turnNumber };
                    return true;
                default:
                    return false;
            }
        }

        public bool IsScreenPointOverOpponentHero(Vector2 pos) =>
            _oppHeroBtn != null && RectTransformUtility.RectangleContainsScreenPoint(_oppHeroBtn.GetComponent<RectTransform>(), pos);

        public bool IsScreenPointOverPlayerHero(Vector2 pos) =>
            _plyHeroBtn != null && RectTransformUtility.RectangleContainsScreenPoint(_plyHeroBtn.GetComponent<RectTransform>(), pos);

        private void Update()
        {
            LayoutBattleCorners();
            if (_filters && _filters.gameObject.activeInHierarchy && Keyboard.current?.escapeKey.wasPressedThisFrame == true)
                _filters.gameObject.SetActive(false);
            if (_manaSheet && _manaSheet.gameObject.activeInHierarchy &&
                Keyboard.current != null && Keyboard.current.escapeKey.wasPressedThisFrame)
                OpenBalance(false);
            if (_oppHeroGlow != null && _oppTargetGlow)
            {
                float p = 0.55f + 0.45f * Mathf.Sin(Time.time * 6.5f);
                _oppHeroGlow.color = new Color(1f, 0.26f, 0.22f, 0.90f * p);
            }
            if (_plyHeroGlow != null && _plyTargetGlow)
            {
                float p = 0.55f + 0.45f * Mathf.Sin(Time.time * 5.5f);
                _plyHeroGlow.color = new Color(0.28f, 0.98f, 0.58f, 0.88f * p);
            }

            if (_hasManaPreviewActive)
            {
                float mp = 0.55f + 0.45f * Mathf.Sin(Time.time * 7.0f);
                for (int i = 0; i < 7; i++)
                {
                    if (_manaCellBgs[i] == null) continue;
                    if (_manaPreviewState[i] == 1)
                        _manaCellBgs[i].color = new Color(1.0f, 0.82f, 0.24f, 0.36f * mp);
                    else if (_manaPreviewState[i] == 2)
                        _manaCellBgs[i].color = new Color(1.0f, 0.22f, 0.22f, 0.42f * mp);
                }
            }

            RefreshClockDisplayIfChanged();
            HandlePcHotkeys();

            float now = Time.unscaledTime;
            if (_oppRevealHideTime > 0f && now >= _oppRevealHideTime)
            {
                _oppRevealHideTime = -1f;
                if (_oppRevealRoot != null) _oppRevealRoot.SetActive(false);
            }
            if (_oppEmoteHideTime > 0f && now >= _oppEmoteHideTime)
            {
                _oppEmoteHideTime = -1f;
                if (_oppEmoteBubbleGo != null) _oppEmoteBubbleGo.SetActive(false);
            }
            if (_plyEmoteHideTime > 0f && now >= _plyEmoteHideTime)
            {
                _plyEmoteHideTime = -1f;
                if (_plyEmoteBubbleGo != null) _plyEmoteBubbleGo.SetActive(false);
            }
            if (_toastHideTime > 0f && now >= _toastHideTime)
            {
                _toastHideTime = -1f;
                if (_toastGo != null) _toastGo.SetActive(false);
            }
        }

        private void RefreshClockDisplayIfChanged()
        {
            if (_lastClock == null || _chessClockText == null || _currentPhase != "PLAYING") return;

            double elapsedMs = (Time.unscaledTime - _lastSyncRealtime) * 1000.0;
            double plyMs = 900_000, aiMs = 900_000;
            _lastClock.remainingMs?.TryGetValue("player", out plyMs);
            _lastClock.remainingMs?.TryGetValue("ai", out aiMs);
            double turnMs = Math.Max(0, _lastClock.turnRemainingMs - elapsedMs);

            if (_lastClock.activeClockPlayer == "player") plyMs = Math.Max(0, plyMs - elapsedMs);
            else if (_lastClock.activeClockPlayer == "ai") aiMs = Math.Max(0, aiMs - elapsedMs);

            int aiSec = Mathf.Max(0, Mathf.FloorToInt((float)(aiMs / 1000.0)));
            int turnSec = Mathf.Max(0, Mathf.FloorToInt((float)(turnMs / 1000.0)));
            int plySec = Mathf.Max(0, Mathf.FloorToInt((float)(plyMs / 1000.0)));

            long key = ((long)aiSec << 32) | ((long)turnSec << 16) | (uint)plySec;
            if (key == _lastClockKey) return;
            _lastClockKey = key;

            _chessClockText.text = $"ตา {turnSec / 60}:{turnSec % 60:00}  |  AI {aiSec / 60}:{aiSec % 60:00} · คุณ {plySec / 60}:{plySec % 60:00}";
        }

        private void HandlePcHotkeys()
        {
            if (_hudRoot == null || !_hudRoot.gameObject.activeInHierarchy) return;
            Keyboard kb = Keyboard.current;
            if (kb == null) return;

            if (kb.escapeKey.wasPressedThisFrame)
            {
                if (_emotePopupGo != null && _emotePopupGo.activeSelf)
                {
                    _emotePopupGo.SetActive(false);
                    return;
                }
                if (_logDrawer != null && _logDrawer.activeSelf)
                {
                    _logDrawer.SetActive(false);
                    return;
                }
                ToggleMatchMenu();
                return;
            }

            if (_audioMixerPopoverGo != null && _audioMixerPopoverGo.activeSelf) return;

            if (kb.lKey.wasPressedThisFrame && _logDrawer != null)
            {
                _logDrawer.SetActive(!_logDrawer.activeSelf);
                return;
            }

            if (kb.spaceKey.wasPressedThisFrame && _primaryBtn != null && _primaryBtn.gameObject.activeInHierarchy && _primaryBtn.interactable)
            {
                OnPrimaryActionClicked?.Invoke();
            }
        }

        private static string FormatHeroStatuses(StatusEffectsDto s)
        {
            if (s == null) return "";
            List<string> items = new List<string>();
            if (s.burn > 0) items.Add($"▲Burn {s.burn}");
            if (s.bleeding > 0) items.Add($"♦Bleed {s.bleeding}");
            if (s.poison > 0) items.Add($"☠Poison {s.poison}");
            if (s.wet > 0) items.Add($"~Wet {s.wet}");
            if (s.freeze > 0 || s.innateFreeze) items.Add("❄Freeze");
            return string.Join(" ", items);
        }

        private void ToggleAutoPick()
        {
            _autoPickMana = !_autoPickMana;
            RefreshAutoPickVisuals();
        }

        private void RefreshAutoPickVisuals()
        {
            string fullLbl = _autoPickMana ? "☑ Auto-Pick สีหลัก" : "☐ Auto-Pick สีหลัก";
            Color activeBg = _autoPickMana ? new Color(0.12f, 0.28f, 0.22f, 0.96f) : new Color(0.14f, 0.16f, 0.22f, 0.94f);

            if (_hexAutoPickText != null) _hexAutoPickText.text = fullLbl;
            if (_hexAutoPickBg != null) _hexAutoPickBg.color = activeBg;

            if (_menuAutoPickText != null) _menuAutoPickText.text = fullLbl;
            if (_menuAutoPickBg != null) _menuAutoPickBg.color = activeBg;
        }

        public void SetHighFx(bool enabled)
        {
            _highFx = enabled;
            if (_fxText != null) _fxText.text = _highFx ? "FX: สูง (High)" : "FX: ต่ำ (Low)";
            if (_fxBg != null) _fxBg.color = _highFx ? new Color(0.11f, 0.20f, 0.34f, 0.96f) : new Color(0.16f, 0.16f, 0.22f, 0.94f);
        }

        private void ToggleFxQuality()
        {
            SetHighFx(!_highFx);
        }

        private static void BuildMixerRow(
            RectTransform parent,
            Font font,
            string channelName,
            float yPos,
            out Slider slider,
            out Text valTxt,
            out Image muteBg,
            out Text muteTxt,
            Action<float> onValue,
            Action onMute)
        {
            UiFactory.CreateFixedText(parent, $"Lbl_{channelName}", font, 12, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(0.88f, 0.93f, 0.99f, 1f), channelName,
                new Vector2(0f, 1f), new Vector2(20f, yPos - 11f), new Vector2(60f, 22f));

            slider = UiFactory.CreateSlider(parent, $"Slider_{channelName}",
                new Vector2(0f, 1f), new Vector2(0f, 1f),
                new Vector2(84f, yPos - 4f), new Vector2(216f, 16f),
                new Color(0.12f, 0.16f, 0.25f, 0.96f),
                new Color(0.88f, 0.68f, 0.24f, 0.98f),
                new Color(1f, 0.94f, 0.72f, 1f));
            slider.onValueChanged.AddListener(v => onValue?.Invoke(v));

            valTxt = UiFactory.CreateFixedText(parent, $"Val_{channelName}", font, 11, FontStyle.Bold, TextAnchor.MiddleRight,
                new Color(0.84f, 0.92f, 1f, 1f), "100%",
                new Vector2(0f, 1f), new Vector2(304f, yPos - 11f), new Vector2(44f, 20f));

            Button muteBtn = UiFactory.CreateButton(parent, $"Mute_{channelName}", font, "เปิด", 11,
                new Vector2(1f, 1f), new Vector2(-20f, yPos), new Vector2(54f, 24f),
                new Color(0.14f, 0.42f, 0.30f, 0.95f), Color.white, null, out muteBg, out muteTxt);
            muteBtn.onClick.AddListener(() => onMute?.Invoke());
        }

        private void RefreshAudioMixerVisuals()
        {
            if (_audioManager != null)
            {
                if (_mixMasterSlider != null) _mixMasterSlider.SetValueWithoutNotify(_audioManager.MasterVolume);
                if (_mixBgmSlider != null) _mixBgmSlider.SetValueWithoutNotify(_audioManager.BgmVolume);
                if (_mixSfxSlider != null) _mixSfxSlider.SetValueWithoutNotify(_audioManager.SfxVolume);
                if (_mixMasterValText != null) _mixMasterValText.text = $"{Mathf.RoundToInt(_audioManager.MasterVolume * 100f)}%";
                if (_mixBgmValText != null) _mixBgmValText.text = $"{Mathf.RoundToInt(_audioManager.BgmVolume * 100f)}%";
                if (_mixSfxValText != null) _mixSfxValText.text = $"{Mathf.RoundToInt(_audioManager.SfxVolume * 100f)}%";

                ApplyMuteTag((_mixMasterMuteBg, _mixMasterMuteText), _audioManager.IsMuted);
                ApplyMuteTag((_mixBgmMuteBg, _mixBgmMuteText), _audioManager.IsBgmMuted);
                ApplyMuteTag((_mixSfxMuteBg, _mixSfxMuteText), _audioManager.IsSfxMuted);
            }
            else
            {
                ApplyMuteTag((_mixMasterMuteBg, _mixMasterMuteText), _audioMuted);
            }

            if (_logBtnText != null) _logBtnText.text = ArcaneLocale.T("บันทึก [L]", "Log [L]");
            if (_menuBtnText != null) _menuBtnText.text = ArcaneLocale.T("⚙ เมนู", "⚙ Menu");
            if (_resyncBtnText != null) _resyncBtnText.text = ArcaneLocale.T("🔄 รีซิงก์สถานะ (Resync)", "🔄 Resync Match State");
            if (_concedeBtnText != null) _concedeBtnText.text = ArcaneLocale.T("ยอมแพ้ (Concede)", "Concede Match");
            if (_buildVersionText != null) _buildVersionText.text = ArcaneLocale.BuildVersionLabel;
        }

        private static void ApplyMuteTag((Image bg, Text txt) target, bool muted)
        {
            if (target.bg != null)
                target.bg.color = muted ? new Color(0.44f, 0.14f, 0.16f, 0.95f) : new Color(0.14f, 0.42f, 0.30f, 0.95f);
            if (target.txt != null)
                target.txt.text = muted ? "ปิด" : "เปิด";
        }
    }
}
