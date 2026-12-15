using System;
using System.Collections.Generic;
using ArcaneTavern.Audio;
using ArcaneTavern.Cards;
using ArcaneTavern.Net;
using UnityEngine;
using UnityEngine.UI;

namespace ArcaneTavern.UI
{
    /// <summary>
    /// 100% Web-Layout Floating Obsidian-Gold Pills HUD matching Arcane Tavern (GameBoard.tsx) at LoR-grade visual fidelity:
    /// Independent floating pills, Opponent Card-Back Fan, floating Hexagonal Mana-Pick Bar,
    /// 7-Color Mana & Graveyard Resource Trays, Gold Beveled LoR Action Button, Hover Preview, and Action Log.
    /// </summary>
    public class ExactMatchHUD : MonoBehaviour
    {
        private static readonly string[] StepOrder = { "MANA_PICK", "MAIN_1", "DECLARE_ATTACKERS", "DECLARE_BLOCKERS", "COMBAT_TRICKS", "MAIN_2" };
        private static readonly string[] StepLabels = { "Mana", "M1", "Atk", "Blk", "Tricks", "M2" };
        private static readonly string[] ColorOrder = { "YELLOW", "WHITE", "BLUE", "BLACK", "RED", "GREEN", "GRAY" };
        private static readonly string[] ColorShort = { "Y", "W", "B", "K", "R", "G", "T" };
        private static readonly string[] ColorThai = { "เหลือง", "ขาว", "ฟ้า", "ดำ", "แดง", "เขียว", "เทา" };

        private RectTransform _hudRoot;

        // Top-Left Floating Pills (Row 1 + Row 2)
        private Image _dayNightPillBg;
        private Text _dayNightText;
        private Text _roundTurnText;
        private Text _chessClockText;
        private Text _aiDiffText;
        private Button _autoPickTopBtn;
        private Image _autoPickTopBg;
        private Text _autoPickTopText;

        // Top-Left Row 2: Opponent 7-Color Mana Strip
        private Text _oppManaTotalText;
        private readonly Text[] _oppManaCounts = new Text[7];

        // Top-Center: Opponent Card-Back Fan + Medallion + Info Pill
        private RectTransform _oppCardBackFanRoot;
        private readonly List<Image> _oppCardBacks = new List<Image>();
        private Button _oppHeroBtn;
        private Image _oppHeroGlow;
        private Text _oppHpText;
        private GameObject _oppArmorGo;
        private Text _oppArmorText;
        private Text _oppNameCountsText;
        private Text _oppStatusText;
        private readonly Image[] _oppPhasePills = new Image[6];
        private readonly Text[] _oppPhaseTexts = new Text[6];

        // Top-Right Floating Pills: FX, Audio, Log, Concede
        private Button _fxBtn;
        private Text _fxText;
        private Button _audioBtn;
        private Image _audioBg;
        private Text _audioText;
        private Button _logBtn;
        private Button _concedeBtn;

        // Bottom-Left Floating Pills: Graveyard Resource Bar + Player Hero Info Pill
        private readonly Button[] _resBtns = new Button[7];
        private readonly Image[] _resBgs = new Image[7];
        private readonly Text[] _resTexts = new Text[7];
        private Button _plyHeroBtn;
        private Image _plyHeroGlow;
        private Text _plyHpText;
        private GameObject _plyArmorGo;
        private Text _plyArmorText;
        private Text _plyNameCountsText;
        private Text _plyStatusText;
        private readonly Image[] _plyPhasePills = new Image[6];
        private readonly Text[] _plyPhaseTexts = new Text[6];

        // Center-Bottom Floating Hexagonal "เลือกสีมานา +1" Bar
        private GameObject _manaPickBarGo;
        private readonly Button[] _hexManaBtns = new Button[7];
        private readonly Image[] _hexManaBgs = new Image[7];
        private readonly Outline[] _hexManaRims = new Outline[7];
        private Button _hexAutoPickBtn;
        private Image _hexAutoPickBg;
        private Text _hexAutoPickText;

        // Bottom-Right Floating Pills: Player Mana Tray + Action Buttons
        private Text _plyManaTotalText;
        private Text _plyDeckCountText;
        private readonly Text[] _manaTexts = new Text[7];
        private readonly Image[] _manaBgs = new Image[7];
        private Button _attackAllBtn;
        private Button _quickEndTurnBtn;
        private Button _primaryBtn;
        private Image _primaryBg;
        private Text _primaryText;

        // Prompt Banner + Hover Card Preview + Action Log Drawer
        private GameObject _promptBanner;
        private Text _promptText;
        private GameObject _previewRoot;
        private Image _previewFrameImg;
        private RawImage _previewArtImg;
        private Text _previewCostText;
        private Text _previewTitleText;
        private Text _previewTypeText;
        private Text _previewStatsText;
        private Text _previewKeywordsText;
        private Text _previewDescText;
        private GameObject _logDrawer;
        private Text _logContentText;
        private readonly List<string> _logLines = new List<string>();

        // Wave A: Opponent Card Reveal + Emotes + Speech Bubbles + Toast Banner
        private GameObject _oppRevealRoot;
        private Image _oppRevealFrameImg;
        private RawImage _oppRevealArtImg;
        private Text _oppRevealActionText;
        private Text _oppRevealTitleText;
        private Text _oppRevealCostText;
        private Text _oppRevealStatsText;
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
        private Image _toastBg;
        private Outline _toastRim;
        private Text _toastText;
        private float _toastHideTime = -1f;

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

        // Wave D Overlays: Build Version Pill & 3-Channel Audio Mixer Popover
        private ArenaAudioManager _audioManager;
        private Text _buildVersionText;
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
        private Text _logBtnText;
        private Text _concedeBtnText;

        private ServerMatchClockState _lastClock;
        private float _lastSyncRealtime;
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
            if (_audioText != null)
                _audioText.text = muted ? ArcaneLocale.T("ปิดเสียง", "Muted") : ArcaneLocale.T("เสียง", "Audio");
            if (_audioBg != null) _audioBg.color = muted ? new Color(0.24f, 0.14f, 0.16f, 0.94f) : new Color(0.11f, 0.15f, 0.24f, 0.92f);
            RefreshAudioMixerVisuals();
        }

        public void OpenAudioMixerPopoverForShowcase()
        {
            EnsureBuilt();
            if (_audioMixerPopoverGo != null)
                _audioMixerPopoverGo.SetActive(true);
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

            BuildTopFloatingPills(font, orbSprite);
            BuildBottomLeftFloatingPills(font, orbSprite);
            BuildFloatingHexManaPickBar(font);
            BuildBottomRightFloatingPills(font);
            BuildPromptBanner(font);
            BuildCardHoverPreview(font);
            BuildActionLogDrawer(font);
            BuildWaveAOverlays(font);
            BuildWaveCOverlays(font);

            RefreshAutoPickVisuals();
            SetVisible(false);
        }

        public void SetVisible(bool visible)
        {
            if (_hudRoot != null)
                _hudRoot.gameObject.SetActive(visible);
        }

        private void BuildTopFloatingPills(Font font, Sprite orbSprite)
        {
            Color pillBg = new Color(0.06f, 0.08f, 0.13f, 0.88f);
            Color goldRim = new Color(0.86f, 0.70f, 0.34f, 0.76f);

            // Top-Left Row 1: Independent Floating Obsidian-Gold Pills
            RectTransform dnPill = UiFactory.CreatePill(_hudRoot, "DayNightPill", new Vector2(0f, 1f), new Vector2(0f, 1f),
                new Vector2(22f, -12f), new Vector2(114f, 30f), new Color(0.20f, 0.16f, 0.08f, 0.90f), goldRim);
            _dayNightPillBg = dnPill.GetComponent<Image>();
            _dayNightText = UiFactory.CreateText(dnPill, "Text", font, 12, FontStyle.Bold, TextAnchor.MiddleCenter,
                new Color(1f, 0.93f, 0.70f, 1f), "☀ กลางวัน 0/10", Vector2.zero, Vector2.one, new Vector2(6f, 2f), new Vector2(-6f, -2f));

            RectTransform rtPill = UiFactory.CreatePill(_hudRoot, "RoundTurnPill", new Vector2(0f, 1f), new Vector2(0f, 1f),
                new Vector2(142f, -12f), new Vector2(96f, 30f), pillBg, new Color(0.55f, 0.65f, 0.82f, 0.55f));
            _roundTurnText = UiFactory.CreateText(rtPill, "Text", font, 12, FontStyle.Bold, TextAnchor.MiddleCenter,
                new Color(0.92f, 0.95f, 1f, 1f), "รอบ 1 • T1", Vector2.zero, Vector2.one, new Vector2(6f, 2f), new Vector2(-6f, -2f));

            RectTransform clkPill = UiFactory.CreatePill(_hudRoot, "ChessClockPill", new Vector2(0f, 1f), new Vector2(0f, 1f),
                new Vector2(244f, -12f), new Vector2(256f, 30f), pillBg, new Color(0.42f, 0.60f, 0.80f, 0.62f));
            _chessClockText = UiFactory.CreateText(clkPill, "Text", font, 12, FontStyle.Bold, TextAnchor.MiddleCenter,
                new Color(0.86f, 0.94f, 1f, 1f), "AI 15:00 | ตาเดิน 1:30 | คุณ 15:00", Vector2.zero, Vector2.one, new Vector2(6f, 2f), new Vector2(-6f, -2f));

            RectTransform diffPill = UiFactory.CreatePill(_hudRoot, "AiDiffPill", new Vector2(0f, 1f), new Vector2(0f, 1f),
                new Vector2(506f, -12f), new Vector2(82f, 30f), new Color(0.13f, 0.10f, 0.18f, 0.88f), new Color(0.68f, 0.45f, 0.88f, 0.55f));
            _aiDiffText = UiFactory.CreateText(diffPill, "Text", font, 11, FontStyle.Bold, TextAnchor.MiddleCenter,
                new Color(0.90f, 0.80f, 1f, 1f), "AI: Hard", Vector2.zero, Vector2.one, Vector2.zero, Vector2.zero);

            _autoPickTopBtn = CreateRoundedPillButton(_hudRoot, "AutoPickTopPill", font, "☑ Auto-Pick", 11,
                new Vector2(0f, 1f), new Vector2(0f, 1f), new Vector2(594f, -12f), new Vector2(96f, 30f),
                new Color(0.12f, 0.25f, 0.20f, 0.92f), new Color(0.76f, 0.98f, 0.86f, 1f), new Color(0.36f, 0.80f, 0.56f, 0.72f),
                out _autoPickTopBg, out _autoPickTopText);
            _autoPickTopBtn.onClick.AddListener(ToggleAutoPick);

            // Top-Left Row 2: Opponent 7-Color Mana Floating Pill
            RectTransform oppManaPill = UiFactory.CreatePill(_hudRoot, "OpponentManaPill", new Vector2(0f, 1f), new Vector2(0f, 1f),
                new Vector2(22f, -46f), new Vector2(330f, 28f), new Color(0.05f, 0.07f, 0.12f, 0.84f), goldRim);
            _oppManaTotalText = UiFactory.CreateFixedText(oppManaPill, "Total", font, 11, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(0.76f, 0.88f, 1f, 1f), "✦ 0", new Vector2(0f, 0.5f), new Vector2(10f, 0f), new Vector2(46f, 22f));

            for (int i = 0; i < 7; i++)
            {
                Color c = StreamingCardCatalog.GetManaUnityColor(ColorOrder[i]);
                RectTransform gem = UiFactory.CreatePanel(oppManaPill, $"OppGem_{ColorShort[i]}",
                    new Vector2(0f, 0.5f), new Vector2(0f, 0.5f), new Vector2(0f, 0.5f),
                    new Vector2(58f + i * 38f, 0f), new Vector2(34f, 20f),
                    new Color(c.r * 0.24f, c.g * 0.24f, c.b * 0.24f, 0.95f),
                    new Color(c.r, c.g, c.b, 0.85f), false);
                _oppManaCounts[i] = UiFactory.CreateText(gem, "Val", font, 10, FontStyle.Bold, TextAnchor.MiddleCenter,
                    Color.white, "0", Vector2.zero, Vector2.one, Vector2.zero, Vector2.zero);
            }

            // Top-Center: Web-accurate Crimson-Gold Opponent Hand Fan sitting clearly above Info Pill
            GameObject fanGo = new GameObject("OpponentCardBackFan");
            fanGo.transform.SetParent(_hudRoot, false);
            _oppCardBackFanRoot = fanGo.AddComponent<RectTransform>();
            _oppCardBackFanRoot.anchorMin = new Vector2(0.5f, 1f);
            _oppCardBackFanRoot.anchorMax = new Vector2(0.5f, 1f);
            _oppCardBackFanRoot.pivot = new Vector2(0.5f, 1f);
            _oppCardBackFanRoot.anchoredPosition = new Vector2(180f, -6f);
            _oppCardBackFanRoot.sizeDelta = new Vector2(360f, 62f);

            RectTransform oppInfoPill = UiFactory.CreatePill(_hudRoot, "OpponentInfoPill",
                new Vector2(0.5f, 1f), new Vector2(0f, 0.5f),
                new Vector2(84f, -92f), new Vector2(300f, 50f), pillBg, goldRim);

            _oppNameCountsText = UiFactory.CreateFixedText(oppInfoPill, "NameCounts", font, 12, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(0.98f, 0.93f, 0.82f, 1f), "คู่ต่อสู้ (AI) • มือ 0 • เด็ค 0",
                new Vector2(0f, 1f), new Vector2(16f, -14f), new Vector2(272f, 18f));

            for (int i = 0; i < 6; i++)
            {
                RectTransform pRect = UiFactory.CreatePanel(oppInfoPill, $"OppStep_{StepLabels[i]}",
                    new Vector2(0f, 0f), new Vector2(0f, 0f), new Vector2(0f, 0f),
                    new Vector2(16f + i * 44f, 6f), new Vector2(41f, 18f),
                    new Color(0.11f, 0.13f, 0.19f, 0.95f), new Color(0.45f, 0.52f, 0.65f, 0.5f), false);
                _oppPhasePills[i] = pRect.GetComponent<Image>();
                _oppPhaseTexts[i] = UiFactory.CreateText(pRect, "Label", font, 10, FontStyle.Bold, TextAnchor.MiddleCenter,
                    new Color(0.78f, 0.84f, 0.92f, 1f), StepLabels[i], Vector2.zero, Vector2.one, Vector2.zero, Vector2.zero);
            }

            _oppStatusText = UiFactory.CreateFixedText(_hudRoot, "OpponentStatus", font, 11, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(1f, 0.74f, 0.42f, 1f), "", new Vector2(0.5f, 1f), new Vector2(234f, -124f), new Vector2(260f, 18f));

            CreateHeroMedallion(_hudRoot, "OpponentHeroCrest", new Vector2(0.5f, 1f), new Vector2(54f, -92f), 58f,
                new Color(0.64f, 0.14f, 0.16f, 0.98f), new Color(1f, 0.78f, 0.30f, 1f), orbSprite, font, "40",
                out _oppHeroBtn, out _oppHeroGlow, out _oppHpText, out _oppArmorGo, out _oppArmorText);
            _oppHeroBtn.onClick.AddListener(() => OnOpponentHeroClicked?.Invoke());

            // Top-Right Floating Pill Cluster
            _fxBtn = CreateRoundedPillButton(_hudRoot, "FxTogglePill", font, "FX: สูง", 11,
                new Vector2(1f, 1f), new Vector2(1f, 1f), new Vector2(-240f, -12f), new Vector2(72f, 30f),
                pillBg, new Color(0.86f, 0.92f, 1f, 1f), goldRim, out _, out _fxText);
            _fxBtn.onClick.AddListener(ToggleFxQuality);

            _audioBtn = CreateRoundedPillButton(_hudRoot, "AudioTogglePill", font, ArcaneLocale.T("เสียง", "Audio"), 11,
                new Vector2(1f, 1f), new Vector2(1f, 1f), new Vector2(-180f, -12f), new Vector2(54f, 30f),
                new Color(0.11f, 0.15f, 0.24f, 0.92f), new Color(0.86f, 0.94f, 1f, 1f), goldRim, out _audioBg, out _audioText);
            _audioBtn.onClick.AddListener(() =>
            {
                if (_audioMixerPopoverGo != null)
                {
                    bool open = !_audioMixerPopoverGo.activeSelf;
                    _audioMixerPopoverGo.SetActive(open);
                    if (open) RefreshAudioMixerVisuals();
                }
                else
                {
                    OnAudioMuteClicked?.Invoke();
                }
            });

            _logBtn = CreateRoundedPillButton(_hudRoot, "LogTogglePill", font, ArcaneLocale.T("บันทึก", "Log"), 11,
                new Vector2(1f, 1f), new Vector2(1f, 1f), new Vector2(-104f, -12f), new Vector2(70f, 30f),
                pillBg, new Color(0.95f, 0.90f, 0.76f, 1f), goldRim, out _, out _logBtnText);
            _logBtn.onClick.AddListener(() => { if (_logDrawer != null) _logDrawer.SetActive(!_logDrawer.activeSelf); });

            _concedeBtn = CreateRoundedPillButton(_hudRoot, "ConcedePill", font, ArcaneLocale.T("ยอมแพ้", "Concede"), 11,
                new Vector2(1f, 1f), new Vector2(1f, 1f), new Vector2(-20f, -12f), new Vector2(78f, 30f),
                new Color(0.42f, 0.11f, 0.13f, 0.94f), new Color(1f, 0.88f, 0.88f, 1f), new Color(0.95f, 0.42f, 0.38f, 0.85f),
                out _, out _concedeBtnText);
            _concedeBtn.onClick.AddListener(() => OnConcedeClicked?.Invoke());
        }

        private void BuildBottomLeftFloatingPills(Font font, Sprite orbSprite)
        {
            Color pillBg = new Color(0.06f, 0.08f, 0.13f, 0.90f);
            Color goldRim = new Color(0.86f, 0.70f, 0.34f, 0.78f);

            // Floating Graveyard Resources Pill Bar
            RectTransform resPill = UiFactory.CreatePill(_hudRoot, "GraveyardResourcePill",
                new Vector2(0f, 0f), new Vector2(0f, 0f),
                new Vector2(24f, 94f), new Vector2(398f, 64f), pillBg, goldRim, true);

            UiFactory.CreateFixedText(resPill, "Title", font, 11, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(0.92f, 0.84f, 0.62f, 1f), "ทรัพยากรสุสาน",
                new Vector2(0f, 1f), new Vector2(14f, -10f), new Vector2(140f, 16f));

            string[] resShort = { "อะไหล่", "แสง", "น้ำ", "ศพ", "ไฟ", "ปุ๋ย", "เวลา" };
            for (int i = 0; i < 7; i++)
            {
                string colorKey = ColorOrder[i];
                Color c = StreamingCardCatalog.GetManaUnityColor(colorKey);
                _resBtns[i] = UiFactory.CreateButton(resPill, $"Res_{colorKey}", font, $"{resShort[i]}\n0/1", 10,
                    new Vector2(0f, 0f), new Vector2(11f + i * 54f, 7f), new Vector2(50f, 34f),
                    new Color(0.11f, 0.13f, 0.19f, 0.95f), new Color(0.86f, 0.90f, 0.96f, 1f),
                    new Color(c.r, c.g, c.b, 0.72f), out _resBgs[i], out _resTexts[i]);
                string captured = colorKey;
                _resBtns[i].onClick.AddListener(() => OnGraveyardResourceClicked?.Invoke(captured));
            }

            // Floating Player Info Pill + Overlapping Hero Crest Medallion
            RectTransform plyInfoPill = UiFactory.CreatePill(_hudRoot, "PlayerInfoPill",
                new Vector2(0f, 0f), new Vector2(0f, 0.5f),
                new Vector2(68f, 48f), new Vector2(354f, 58f), pillBg, goldRim, true);

            _plyNameCountsText = UiFactory.CreateFixedText(plyInfoPill, "PlayerNameCounts", font, 13, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(0.98f, 0.93f, 0.80f, 1f), "ผู้ท้าชิง (คุณ) • มือ 0 • เด็ค 0",
                new Vector2(0f, 1f), new Vector2(30f, -14f), new Vector2(314f, 20f));

            _plyStatusText = UiFactory.CreateFixedText(plyInfoPill, "PlayerStatus", font, 10, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(1f, 0.74f, 0.42f, 1f), "", new Vector2(0f, 0.5f), new Vector2(30f, -1f), new Vector2(310f, 14f));

            for (int i = 0; i < 6; i++)
            {
                RectTransform pRect = UiFactory.CreatePanel(plyInfoPill, $"PlyStep_{StepLabels[i]}",
                    new Vector2(0f, 0f), new Vector2(0f, 0f), new Vector2(0f, 0f),
                    new Vector2(30f + i * 52f, 7f), new Vector2(48f, 21f),
                    new Color(0.11f, 0.13f, 0.19f, 0.95f), new Color(0.45f, 0.52f, 0.65f, 0.55f), false);
                _plyPhasePills[i] = pRect.GetComponent<Image>();
                _plyPhaseTexts[i] = UiFactory.CreateText(pRect, "Label", font, 10, FontStyle.Bold, TextAnchor.MiddleCenter,
                    new Color(0.80f, 0.86f, 0.94f, 1f), StepLabels[i], Vector2.zero, Vector2.one, Vector2.zero, Vector2.zero);
            }

            CreateHeroMedallion(_hudRoot, "PlayerHeroCrest", new Vector2(0f, 0f), new Vector2(54f, 48f), 64f,
                new Color(0.12f, 0.50f, 0.32f, 0.98f), new Color(1f, 0.82f, 0.34f, 1f), orbSprite, font, "40",
                out _plyHeroBtn, out _plyHeroGlow, out _plyHpText, out _plyArmorGo, out _plyArmorText);
            _plyHeroBtn.onClick.AddListener(() => OnPlayerHeroClicked?.Invoke());
        }

        private void BuildFloatingHexManaPickBar(Font font)
        {
            RectTransform bar = UiFactory.CreatePill(_hudRoot, "FloatingHexManaPickBar",
                new Vector2(0.5f, 0f), new Vector2(0.5f, 0f),
                new Vector2(0f, 266f), new Vector2(694f, 66f),
                new Color(0.06f, 0.08f, 0.14f, 0.94f),
                new Color(0.96f, 0.78f, 0.32f, 0.92f), true);
            _manaPickBarGo = bar.gameObject;

            UiFactory.CreateFixedText(bar, "Label", font, 13, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(1f, 0.88f, 0.44f, 1f), "✦ เลือกสีมานา +1",
                new Vector2(0f, 0.5f), new Vector2(18f, 0f), new Vector2(126f, 26f));

            for (int i = 0; i < 7; i++)
            {
                string colorKey = ColorOrder[i];
                Color c = StreamingCardCatalog.GetManaUnityColor(colorKey);
                _hexManaBtns[i] = UiFactory.CreateHexButton(bar, $"HexMana_{colorKey}", font, ColorThai[i], 10,
                    new Vector2(0f, 0.5f), new Vector2(150f + i * 56f, 0f), new Vector2(50f, 52f),
                    new Color(c.r * 0.42f + 0.10f, c.g * 0.42f + 0.10f, c.b * 0.42f + 0.10f, 0.98f),
                    Color.white, new Color(c.r, c.g, c.b, 0.95f),
                    out _hexManaBgs[i], out _);
                _hexManaRims[i] = _hexManaBtns[i].GetComponent<Outline>();

                string captured = colorKey;
                _hexManaBtns[i].onClick.AddListener(() => OnManaColorPicked?.Invoke(captured));
            }

            _hexAutoPickBtn = CreateRoundedPillButton(bar, "HexAutoPickCheck", font, "☑ Auto-Pick สีหลัก", 11,
                new Vector2(1f, 0.5f), new Vector2(1f, 0.5f), new Vector2(-14f, 0f), new Vector2(130f, 34f),
                new Color(0.12f, 0.22f, 0.24f, 0.96f), new Color(0.84f, 0.96f, 0.90f, 1f),
                new Color(0.42f, 0.80f, 0.65f, 0.72f), out _hexAutoPickBg, out _hexAutoPickText);
            _hexAutoPickBtn.onClick.AddListener(ToggleAutoPick);

            _manaPickBarGo.SetActive(false);
        }

        private void BuildBottomRightFloatingPills(Font font)
        {
            Color pillBg = new Color(0.06f, 0.08f, 0.13f, 0.90f);
            Color goldRim = new Color(0.86f, 0.70f, 0.34f, 0.80f);

            // Floating Mana Pool Pill
            RectTransform manaPill = UiFactory.CreatePill(_hudRoot, "PlayerManaPill",
                new Vector2(1f, 0f), new Vector2(1f, 0f),
                new Vector2(-24f, 82f), new Vector2(450f, 58f), pillBg, goldRim, true);

            _plyManaTotalText = UiFactory.CreateFixedText(manaPill, "ManaTotal", font, 13, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(0.46f, 0.88f, 1f, 1f), "✦ 0/0",
                new Vector2(0f, 0.5f), new Vector2(14f, 0f), new Vector2(68f, 24f));

            for (int i = 0; i < 7; i++)
            {
                string colorKey = ColorOrder[i];
                Color c = StreamingCardCatalog.GetManaUnityColor(colorKey);
                RectTransform gem = UiFactory.CreatePanel(manaPill, $"PlyMana_{colorKey}",
                    new Vector2(0f, 0.5f), new Vector2(0f, 0.5f), new Vector2(0f, 0.5f),
                    new Vector2(84f + i * 44f, 0f), new Vector2(40f, 38f),
                    new Color(c.r * 0.24f, c.g * 0.24f, c.b * 0.24f, 0.95f),
                    new Color(c.r, c.g, c.b, 0.82f), false);
                _manaBgs[i] = gem.GetComponent<Image>();
                _manaTexts[i] = UiFactory.CreateText(gem, "Val", font, 10, FontStyle.Bold, TextAnchor.MiddleCenter,
                    Color.white, $"{ColorShort[i]}\n0/0", Vector2.zero, Vector2.one, Vector2.zero, Vector2.zero);
            }

            _plyDeckCountText = UiFactory.CreateFixedText(manaPill, "DeckBadge", font, 12, FontStyle.Bold, TextAnchor.MiddleRight,
                new Color(0.95f, 0.88f, 0.68f, 1f), "เด็ค 35",
                new Vector2(1f, 0.5f), new Vector2(-14f, 0f), new Vector2(54f, 24f));

            // Bottom-Right Action Row: Prominent Gold Beveled LoR Action Button + Secondary Pills
            _attackAllBtn = CreateRoundedPillButton(_hudRoot, "AttackAllBtn", font, "⚔ โจมตีทั้งหมด", 13,
                new Vector2(1f, 0f), new Vector2(1f, 0f), new Vector2(-298f, 20f), new Vector2(128f, 44f),
                new Color(0.58f, 0.16f, 0.14f, 0.96f), Color.white, new Color(1f, 0.54f, 0.38f, 0.9f), out _, out _);
            _attackAllBtn.onClick.AddListener(() => OnAttackAllClicked?.Invoke());
            _attackAllBtn.gameObject.SetActive(false);

            _quickEndTurnBtn = CreateRoundedPillButton(_hudRoot, "QuickEndTurnBtn", font, "จบเทิร์น", 13,
                new Vector2(1f, 0f), new Vector2(1f, 0f), new Vector2(-202f, 20f), new Vector2(88f, 44f),
                new Color(0.14f, 0.17f, 0.24f, 0.96f), new Color(0.92f, 0.94f, 0.98f, 1f), goldRim, out _, out _);
            _quickEndTurnBtn.onClick.AddListener(() => OnQuickEndTurnClicked?.Invoke());
            _quickEndTurnBtn.gameObject.SetActive(false);

            _primaryBtn = UiFactory.CreateGoldActionButton(_hudRoot, "PrimaryPhaseActionBtn", font, "เข้าสู่การต่อสู้", 16,
                new Vector2(1f, 0f), new Vector2(-24f, 18f), new Vector2(170f, 52f),
                out _primaryBg, out _primaryText);
            _primaryBtn.onClick.AddListener(() => OnPrimaryActionClicked?.Invoke());
        }

        private void BuildPromptBanner(Font font)
        {
            RectTransform pRect = UiFactory.CreatePill(_hudRoot, "StatusPromptBanner",
                new Vector2(0.5f, 0f), new Vector2(0.5f, 0f),
                new Vector2(0f, 340f), new Vector2(520f, 36f),
                new Color(0.05f, 0.07f, 0.12f, 0.90f),
                new Color(0.95f, 0.78f, 0.34f, 0.92f), false);
            _promptBanner = pRect.gameObject;
            _promptText = UiFactory.CreateText(pRect, "Text", font, 14, FontStyle.Bold, TextAnchor.MiddleCenter,
                new Color(1f, 0.93f, 0.72f, 1f), "", Vector2.zero, Vector2.one, new Vector2(12f, 2f), new Vector2(-12f, -2f));
            _promptBanner.SetActive(false);
        }

        private void BuildCardHoverPreview(Font font)
        {
            RectTransform root = UiFactory.CreatePanel(
                _hudRoot, "CardHoverPreviewPanel",
                new Vector2(0f, 0.5f), new Vector2(0f, 0.5f), new Vector2(0f, 0.5f),
                new Vector2(24f, 30f), new Vector2(262f, 396f),
                new Color(0.06f, 0.07f, 0.11f, 0.96f),
                new Color(0.95f, 0.78f, 0.32f, 0.95f), false);
            _previewRoot = root.gameObject;

            _previewFrameImg = root.gameObject.GetComponent<Image>();

            GameObject artGo = new GameObject("PreviewArtwork");
            artGo.transform.SetParent(root, false);
            RectTransform artRect = artGo.AddComponent<RectTransform>();
            artRect.anchorMin = new Vector2(0.07f, 0.50f);
            artRect.anchorMax = new Vector2(0.93f, 0.94f);
            artRect.offsetMin = Vector2.zero;
            artRect.offsetMax = Vector2.zero;
            _previewArtImg = artGo.AddComponent<RawImage>();
            _previewArtImg.raycastTarget = false;

            UiFactory.CreatePanel(root, "TextBacking",
                new Vector2(0.06f, 0.04f), new Vector2(0.94f, 0.48f), new Vector2(0.5f, 0.5f),
                Vector2.zero, Vector2.zero,
                new Color(0.05f, 0.06f, 0.11f, 0.90f), null, false);

            _previewCostText = UiFactory.CreateFixedText(root, "Cost", font, 20, FontStyle.Bold, TextAnchor.MiddleCenter,
                new Color(0.45f, 0.88f, 1f, 1f), "0", new Vector2(1f, 1f), new Vector2(-24f, -24f), new Vector2(36f, 36f));
            _previewTitleText = UiFactory.CreateFixedText(root, "Title", font, 16, FontStyle.Bold, TextAnchor.MiddleCenter,
                new Color(1f, 0.94f, 0.80f, 1f), "", new Vector2(0.5f, 0f), new Vector2(0f, 168f), new Vector2(236f, 26f));
            _previewTypeText = UiFactory.CreateFixedText(root, "Type", font, 12, FontStyle.Normal, TextAnchor.MiddleCenter,
                new Color(0.75f, 0.84f, 0.96f, 1f), "", new Vector2(0.5f, 0f), new Vector2(0f, 146f), new Vector2(236f, 20f));
            _previewStatsText = UiFactory.CreateFixedText(root, "Stats", font, 15, FontStyle.Bold, TextAnchor.MiddleCenter,
                new Color(1f, 0.84f, 0.38f, 1f), "", new Vector2(0.5f, 0f), new Vector2(0f, 122f), new Vector2(236f, 24f));
            _previewKeywordsText = UiFactory.CreateFixedText(root, "Keywords", font, 12, FontStyle.Bold, TextAnchor.MiddleCenter,
                new Color(0.56f, 0.94f, 0.72f, 1f), "", new Vector2(0.5f, 0f), new Vector2(0f, 98f), new Vector2(236f, 22f));

            _previewDescText = UiFactory.CreateText(root, "Description", font, 13, FontStyle.Normal, TextAnchor.UpperCenter,
                new Color(0.90f, 0.92f, 0.96f, 0.98f), "",
                new Vector2(0.08f, 0.05f), new Vector2(0.92f, 0.25f), Vector2.zero, Vector2.zero);
            _previewDescText.horizontalOverflow = HorizontalWrapMode.Wrap;
            _previewDescText.verticalOverflow = VerticalWrapMode.Truncate;

            _previewRoot.SetActive(false);
        }

        private void BuildActionLogDrawer(Font font)
        {
            RectTransform drawer = UiFactory.CreatePanel(
                _hudRoot, "ActionLogDrawer",
                new Vector2(1f, 0.5f), new Vector2(1f, 0.5f), new Vector2(1f, 0.5f),
                new Vector2(-24f, 20f), new Vector2(320f, 400f),
                new Color(0.05f, 0.07f, 0.12f, 0.94f),
                new Color(0.84f, 0.68f, 0.34f, 0.85f), true);
            _logDrawer = drawer.gameObject;

            UiFactory.CreateFixedText(drawer, "Header", font, 15, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(1f, 0.88f, 0.54f, 1f), "บันทึกการต่อสู้ (Action Log)", new Vector2(0f, 1f), new Vector2(12f, -18f), new Vector2(240f, 24f));

            Button closeBtn = UiFactory.CreateButton(drawer, "Close", font, "✕", 14, new Vector2(1f, 1f), new Vector2(-10f, -8f),
                new Vector2(28f, 28f), new Color(0.35f, 0.12f, 0.14f, 0.9f), Color.white, null, out _, out _);
            closeBtn.onClick.AddListener(() => _logDrawer.SetActive(false));

            _logContentText = UiFactory.CreateText(drawer, "Lines", font, 12, FontStyle.Normal, TextAnchor.UpperLeft,
                new Color(0.88f, 0.91f, 0.96f, 1f), "รอเริ่มแมตช์...",
                new Vector2(0.04f, 0.04f), new Vector2(0.96f, 0.90f), Vector2.zero, Vector2.zero);
            _logContentText.horizontalOverflow = HorizontalWrapMode.Wrap;
            _logContentText.verticalOverflow = VerticalWrapMode.Truncate;

            _logDrawer.SetActive(false);
        }

        private void BuildWaveAOverlays(Font font)
        {
            Color pillBg = new Color(0.06f, 0.08f, 0.13f, 0.92f);
            Color goldRim = new Color(0.88f, 0.72f, 0.34f, 0.88f);

            // 1. Opponent Card Reveal Popup (left of right-edge Day/Night dial)
            RectTransform revRoot = UiFactory.CreatePanel(
                _hudRoot, "OpponentCardRevealPopup",
                new Vector2(1f, 0.5f), new Vector2(1f, 0.5f), new Vector2(1f, 0.5f),
                new Vector2(-148f, 28f), new Vector2(212f, 296f),
                new Color(0.07f, 0.08f, 0.13f, 0.96f),
                new Color(1f, 0.56f, 0.32f, 0.95f), false);
            _oppRevealRoot = revRoot.gameObject;
            _oppRevealFrameImg = revRoot.GetComponent<Image>();

            RectTransform hdrPill = UiFactory.CreatePill(revRoot, "RevealTag",
                new Vector2(0.5f, 1f), new Vector2(0.5f, 0.5f),
                new Vector2(0f, 10f), new Vector2(174f, 26f),
                new Color(0.58f, 0.16f, 0.14f, 0.98f), new Color(1f, 0.78f, 0.38f, 0.95f), false);
            _oppRevealActionText = UiFactory.CreateText(hdrPill, "Lbl", font, 12, FontStyle.Bold, TextAnchor.MiddleCenter,
                Color.white, "คู่ต่อสู้เล่นการ์ด", Vector2.zero, Vector2.one, Vector2.zero, Vector2.zero);

            GameObject revArtGo = new GameObject("RevealArt");
            revArtGo.transform.SetParent(revRoot, false);
            RectTransform revArtRect = revArtGo.AddComponent<RectTransform>();
            revArtRect.anchorMin = new Vector2(0.08f, 0.36f);
            revArtRect.anchorMax = new Vector2(0.92f, 0.90f);
            revArtRect.offsetMin = Vector2.zero;
            revArtRect.offsetMax = Vector2.zero;
            _oppRevealArtImg = revArtGo.AddComponent<RawImage>();
            _oppRevealArtImg.raycastTarget = false;

            _oppRevealCostText = UiFactory.CreateFixedText(revRoot, "Cost", font, 18, FontStyle.Bold, TextAnchor.MiddleCenter,
                new Color(0.45f, 0.88f, 1f, 1f), "0", new Vector2(1f, 1f), new Vector2(-22f, -24f), new Vector2(32f, 32f));
            _oppRevealTitleText = UiFactory.CreateFixedText(revRoot, "Title", font, 14, FontStyle.Bold, TextAnchor.MiddleCenter,
                new Color(1f, 0.94f, 0.80f, 1f), "", new Vector2(0.5f, 0f), new Vector2(0f, 70f), new Vector2(188f, 34f));
            _oppRevealTitleText.horizontalOverflow = HorizontalWrapMode.Wrap;
            _oppRevealStatsText = UiFactory.CreateFixedText(revRoot, "Stats", font, 13, FontStyle.Bold, TextAnchor.MiddleCenter,
                new Color(0.92f, 0.84f, 0.56f, 1f), "", new Vector2(0.5f, 0f), new Vector2(0f, 32f), new Vector2(188f, 26f));
            _oppRevealRoot.SetActive(false);

            // Top Build Version Pill in empty sky gap between AutoPickTopPill and OpponentCardBackFan
            RectTransform verPill = UiFactory.CreatePill(_hudRoot, "BuildVersionPill",
                new Vector2(0.5f, 1f), new Vector2(0.5f, 1f),
                new Vector2(-132f, -14f), new Vector2(168f, 24f),
                new Color(0.05f, 0.06f, 0.10f, 0.88f), new Color(0.84f, 0.68f, 0.34f, 0.55f), false);
            _buildVersionText = UiFactory.CreateText(verPill, "Lbl", font, 10, FontStyle.Bold, TextAnchor.MiddleCenter,
                new Color(0.96f, 0.84f, 0.54f, 0.95f), ArcaneLocale.BuildVersionLabel,
                Vector2.zero, Vector2.one, new Vector2(6f, 1f), new Vector2(-6f, -1f));

            // 3-Channel Audio Mixer Popover below AudioTogglePill
            RectTransform mixer = UiFactory.CreatePanel(_hudRoot, "AudioMixerPopover",
                new Vector2(1f, 1f), new Vector2(1f, 1f), new Vector2(1f, 1f),
                new Vector2(-20f, -48f), new Vector2(288f, 182f),
                new Color(0.06f, 0.08f, 0.14f, 0.96f), goldRim, true);
            _audioMixerPopoverGo = mixer.gameObject;

            UiFactory.CreateFixedText(mixer, "Hdr", font, 13, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(1f, 0.90f, 0.54f, 1f), "✦ มิกเซอร์เสียง (3-Channel)",
                new Vector2(0f, 1f), new Vector2(12f, -16f), new Vector2(220f, 22f));
            Button mixClose = UiFactory.CreateButton(mixer, "Close", font, "✕", 12,
                new Vector2(1f, 1f), new Vector2(-8f, -8f), new Vector2(24f, 24f),
                new Color(0.34f, 0.12f, 0.14f, 0.92f), Color.white, null, out _, out _);
            mixClose.onClick.AddListener(() => _audioMixerPopoverGo.SetActive(false));

            BuildMixerRow(mixer, font, "Master", -46f, out _mixMasterSlider, out _mixMasterValText, out _mixMasterMuteBg, out _mixMasterMuteText,
                v => _audioManager?.SetMasterVolume(v),
                () => OnAudioMuteClicked?.Invoke());
            BuildMixerRow(mixer, font, "BGM", -92f, out _mixBgmSlider, out _mixBgmValText, out _mixBgmMuteBg, out _mixBgmMuteText,
                v => _audioManager?.SetBgmVolume(v),
                () => { if (_audioManager != null) _audioManager.SetBgmMuted(!_audioManager.IsBgmMuted); });
            BuildMixerRow(mixer, font, "SFX", -138f, out _mixSfxSlider, out _mixSfxValText, out _mixSfxMuteBg, out _mixSfxMuteText,
                v => _audioManager?.SetSfxVolume(v),
                () => { if (_audioManager != null) _audioManager.SetSfxMuted(!_audioManager.IsSfxMuted); });

            _audioMixerPopoverGo.SetActive(false);

            // 2. Compact Emote Button + 4-Button Popup next to Player Info Pill
            _emoteToggleBtn = CreateRoundedPillButton(_hudRoot, "EmoteTogglePill", font, "✦ ทักทาย", 11,
                new Vector2(0f, 0f), new Vector2(0f, 0.5f), new Vector2(430f, 48f), new Vector2(82f, 32f),
                pillBg, new Color(1f, 0.90f, 0.56f, 1f), goldRim, out _, out _);

            RectTransform emotePopup = UiFactory.CreatePanel(_hudRoot, "EmotePopup",
                new Vector2(0f, 0f), new Vector2(0f, 0f), new Vector2(0f, 0f),
                new Vector2(430f, 70f), new Vector2(158f, 148f),
                new Color(0.06f, 0.08f, 0.14f, 0.96f), goldRim, true);
            _emotePopupGo = emotePopup.gameObject;

            string[] emotes = { "สวัสดี!", "เล่นได้ดีมาก", "อื้อหือ!", "ขอบคุณครับ" };
            for (int i = 0; i < emotes.Length; i++)
            {
                string msg = emotes[i];
                Button eb = UiFactory.CreateButton(emotePopup, $"Emote_{i}", font, msg, 12,
                    new Vector2(0.5f, 1f), new Vector2(0f, -12f - i * 33f), new Vector2(140f, 28f),
                    new Color(0.14f, 0.19f, 0.28f, 0.96f), new Color(0.95f, 0.94f, 0.88f, 1f),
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
                new Vector2(210f, -142f), new Vector2(200f, 32f),
                new Color(0.24f, 0.12f, 0.16f, 0.96f), new Color(1f, 0.68f, 0.42f, 0.95f), false);
            _oppEmoteBubbleGo = oppBbl.gameObject;
            _oppEmoteBubbleText = UiFactory.CreateText(oppBbl, "Text", font, 13, FontStyle.Bold, TextAnchor.MiddleCenter,
                Color.white, "", Vector2.zero, Vector2.one, new Vector2(10f, 2f), new Vector2(-10f, -2f));
            _oppEmoteBubbleGo.SetActive(false);

            RectTransform plyBbl = UiFactory.CreatePill(_hudRoot, "PlayerEmoteBubble",
                new Vector2(0f, 0f), new Vector2(0f, 0.5f),
                new Vector2(24f, 178f), new Vector2(210f, 32f),
                new Color(0.10f, 0.20f, 0.34f, 0.96f), new Color(0.96f, 0.80f, 0.36f, 0.95f), false);
            _plyEmoteBubbleGo = plyBbl.gameObject;
            _plyEmoteBubbleText = UiFactory.CreateText(plyBbl, "Text", font, 13, FontStyle.Bold, TextAnchor.MiddleCenter,
                new Color(1f, 0.95f, 0.78f, 1f), "", Vector2.zero, Vector2.one, new Vector2(10f, 2f), new Vector2(-10f, -2f));
            _plyEmoteBubbleGo.SetActive(false);

            // 4. Match Status Toast Banner (PvP Rewards / Reconnect / Disconnect)
            RectTransform toastRect = UiFactory.CreatePill(_hudRoot, "MatchToastBanner",
                new Vector2(0.5f, 1f), new Vector2(0.5f, 1f),
                new Vector2(0f, -182f), new Vector2(540f, 36f),
                new Color(0.08f, 0.11f, 0.18f, 0.95f), new Color(1f, 0.84f, 0.34f, 0.95f), false);
            _toastGo = toastRect.gameObject;
            _toastBg = toastRect.GetComponent<Image>();
            _toastRim = toastRect.GetComponent<Outline>();
            _toastText = UiFactory.CreateText(toastRect, "Text", font, 14, FontStyle.Bold, TextAnchor.MiddleCenter,
                new Color(1f, 0.94f, 0.76f, 1f), "", Vector2.zero, Vector2.one, new Vector2(14f, 2f), new Vector2(-14f, -2f));
            _toastGo.SetActive(false);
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
            if (_oppRevealCostText != null) _oppRevealCostText.text = def.cost.ToString();
            if (_oppRevealTitleText != null) _oppRevealTitleText.text = ArcaneLocale.GetCardName(def);
            if (_oppRevealStatsText != null)
            {
                _oppRevealStatsText.text = def.IsCreature
                    ? $"⚔ {def.attack}   ♥ {def.health}"
                    : (def.IsField ? $"สนาม: {def.fieldBiome}" : "เวทมนตร์");
            }
            if (_oppRevealFrameImg != null)
            {
                Sprite f = StreamingCardCatalog.GetPaintedFrameSprite(def.rarity, def.IsCreature);
                if (f != null) { _oppRevealFrameImg.sprite = f; _oppRevealFrameImg.type = Image.Type.Simple; _oppRevealFrameImg.color = Color.white; }
                else { _oppRevealFrameImg.sprite = FantasyUiArt.PanelSprite; _oppRevealFrameImg.type = Image.Type.Sliced; _oppRevealFrameImg.color = new Color(0.08f, 0.09f, 0.14f, 0.96f); }
            }
            if (_oppRevealArtImg != null)
            {
                Texture2D tex = StreamingCardCatalog.GetCardArtTexture(cardId);
                _oppRevealArtImg.texture = tex;
                _oppRevealArtImg.color = tex != null ? Color.white : def.GetAccentColor();
            }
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

            // 1. PvE Stage Objective Banner (Top-Left below Opponent Mana Pill)
            RectTransform objRoot = UiFactory.CreatePanel(
                _hudRoot, "PveObjectiveBanner",
                new Vector2(0f, 1f), new Vector2(0f, 1f), new Vector2(0f, 1f),
                new Vector2(22f, -82f), new Vector2(396f, 62f),
                panelBg, goldRim, false);
            _pveObjectiveGo = objRoot.gameObject;

            _pveObjectiveTitleText = UiFactory.CreateFixedText(objRoot, "Title", font, 12, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(1f, 0.88f, 0.44f, 1f), "★ ภารกิจด่าน",
                new Vector2(0f, 1f), new Vector2(12f, -15f), new Vector2(276f, 20f));
            _pveObjectiveProgressText = UiFactory.CreateFixedText(objRoot, "Progress", font, 11, FontStyle.Bold, TextAnchor.UpperLeft,
                new Color(0.88f, 0.93f, 0.99f, 1f), "",
                new Vector2(0f, 1f), new Vector2(12f, -42f), new Vector2(372f, 32f));
            _pveObjectiveProgressText.horizontalOverflow = HorizontalWrapMode.Wrap;
            _pveObjectiveProgressText.verticalOverflow = VerticalWrapMode.Truncate;
            _pveObjectiveGo.SetActive(false);

            // 2. Guided Tutorial Overlay Banner (Top-Center clearly below Opponent Info Pill)
            RectTransform tutRoot = UiFactory.CreatePanel(
                _hudRoot, "TutorialBanner",
                new Vector2(0.5f, 1f), new Vector2(0.5f, 1f), new Vector2(0.5f, 1f),
                new Vector2(0f, -152f), new Vector2(704f, 134f),
                new Color(0.06f, 0.08f, 0.15f, 0.96f), new Color(0.96f, 0.78f, 0.32f, 0.95f), true);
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

        private static Button CreateRoundedPillButton(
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
            bgImg = rect.GetComponent<Image>();
            Button btn = rect.gameObject.AddComponent<Button>();
            btn.targetGraphic = bgImg;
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
                anchoredPos, new Vector2(size, size), fillCol, rimCol, true);
            Image bg = root.GetComponent<Image>();
            bg.sprite = orbSprite != null ? orbSprite : FantasyUiArt.CircleSprite;
            bg.type = Image.Type.Simple;

            RectTransform glowRect = UiFactory.CreatePanel(root, "TargetGlow", Vector2.zero, Vector2.one, new Vector2(0.5f, 0.5f),
                Vector2.zero, Vector2.zero, new Color(1f, 0.3f, 0.25f, 0f), null, false);
            glowRect.offsetMin = new Vector2(-8f, -8f);
            glowRect.offsetMax = new Vector2(8f, 8f);
            glowImg = glowRect.GetComponent<Image>();
            glowImg.sprite = orbSprite != null ? orbSprite : FantasyUiArt.CircleSprite;
            glowImg.type = Image.Type.Simple;

            btn = root.gameObject.AddComponent<Button>();
            btn.targetGraphic = bg;

            hpTxt = UiFactory.CreateText(root, "HP", font, 21, FontStyle.Bold, TextAnchor.MiddleCenter,
                Color.white, initialHp, Vector2.zero, Vector2.one, Vector2.zero, Vector2.zero);
            Outline o = hpTxt.gameObject.AddComponent<Outline>();
            o.effectColor = new Color(0f, 0f, 0f, 0.92f);
            o.effectDistance = new Vector2(1.4f, -1.4f);

            RectTransform armorRect = UiFactory.CreatePanel(root, "ArmorBadge", new Vector2(1f, 0f), new Vector2(1f, 0f), new Vector2(0.5f, 0.5f),
                new Vector2(-4f, 6f), new Vector2(26f, 24f), new Color(0.22f, 0.30f, 0.44f, 0.96f), new Color(0.8f, 0.9f, 1f, 1f), false);
            armorRect.GetComponent<Image>().sprite = FantasyUiArt.CircleSprite;
            armorRect.GetComponent<Image>().type = Image.Type.Simple;
            armorGo = armorRect.gameObject;
            armorTxt = UiFactory.CreateText(armorRect, "Val", font, 12, FontStyle.Bold, TextAnchor.MiddleCenter,
                Color.white, "0", Vector2.zero, Vector2.one, Vector2.zero, Vector2.zero);
            armorGo.SetActive(false);
        }

        public void SyncState(ServerGameState state, ProjectedPlayOptionsDto opts, string opponentDisplayName)
        {
            if (state == null || state.players == null) return;
            EnsureBuilt();
            SetVisible(true);

            _currentPhase = state.phase;
            _activePlayer = state.activePlayer;
            _actingSeat = opts?.actingSeat ?? state.activePlayer;
            _lastClock = state.clock;
            _lastSyncRealtime = Time.unscaledTime;

            bool isNight = state.timeOfDay == "NIGHT";
            if (_dayNightPillBg != null)
                _dayNightPillBg.color = isNight ? new Color(0.14f, 0.18f, 0.38f, 0.92f) : new Color(0.22f, 0.17f, 0.08f, 0.92f);
            if (_dayNightText != null)
                _dayNightText.text = $"{(isNight ? "☾ กลางคืน" : "☀ กลางวัน")} {state.dayNightTurnsElapsed}/10";

            if (_roundTurnText != null)
                _roundTurnText.text = $"รอบ {state.roundNumber} • T{state.turnNumber}";

            if (_aiDiffText != null)
                _aiDiffText.text = string.IsNullOrEmpty(state.aiDifficulty) ? "PvP" : $"AI: {(state.aiDifficulty == "normal" ? "Normal" : "Hard")}";

            if (state.players.TryGetValue("ai", out ServerPlayerState ai))
            {
                int aiHandCount = ai.hand?.Count ?? 0;
                int aiDeckCount = ai.deck?.Count ?? 0;
                string aiName = string.IsNullOrEmpty(opponentDisplayName) ? "คู่ต่อสู้" : opponentDisplayName;
                if (_oppNameCountsText != null) _oppNameCountsText.text = $"{aiName} • มือ {aiHandCount} • เด็ค {aiDeckCount}";
                if (_oppHpText != null) _oppHpText.text = ai.hero != null ? Mathf.Max(0, ai.hero.hp).ToString() : "0";
                if (_oppArmorGo != null && _oppArmorText != null)
                {
                    int armor = ai.hero?.armor ?? 0;
                    _oppArmorGo.SetActive(armor > 0);
                    _oppArmorText.text = armor.ToString();
                }
                if (_oppStatusText != null) _oppStatusText.text = FormatHeroStatuses(ai.hero?.statuses);

                SyncOpponentCardBacks(state.phase == "MULLIGAN" ? 0 : aiHandCount);

                int oppTotalMana = 0;
                for (int i = 0; i < 7; i++)
                {
                    int avail = 0;
                    ai.manaPool?.TryGetValue(ColorOrder[i], out avail);
                    oppTotalMana += avail;
                    if (_oppManaCounts[i] != null) _oppManaCounts[i].text = avail.ToString();
                }
                if (_oppManaTotalText != null) _oppManaTotalText.text = $"✦ {oppTotalMana}";
            }

            if (state.players.TryGetValue("player", out ServerPlayerState ply))
            {
                int plyHandCount = ply.hand?.Count ?? 0;
                int plyDeckCount = ply.deck?.Count ?? 0;
                if (_plyNameCountsText != null) _plyNameCountsText.text = $"ผู้ท้าชิง (คุณ) • มือ {plyHandCount} • เด็ค {plyDeckCount}";
                if (_plyDeckCountText != null) _plyDeckCountText.text = $"เด็ค {plyDeckCount}";
                if (_plyHpText != null) _plyHpText.text = ply.hero != null ? Mathf.Max(0, ply.hero.hp).ToString() : "0";
                if (_plyArmorGo != null && _plyArmorText != null)
                {
                    int armor = ply.hero?.armor ?? 0;
                    _plyArmorGo.SetActive(armor > 0);
                    _plyArmorText.text = armor.ToString();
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
                    totalAvail += avail;
                    totalMax += max;

                    if (_manaTexts[i] != null) _manaTexts[i].text = $"{ColorShort[i]}\n{avail}/{max}";
                    if (_manaBgs[i] != null)
                    {
                        Color col = StreamingCardCatalog.GetManaUnityColor(cKey);
                        _manaBgs[i].color = avail > 0
                            ? new Color(col.r * 0.42f + 0.12f, col.g * 0.42f + 0.12f, col.b * 0.42f + 0.12f, 0.96f)
                            : new Color(col.r * 0.22f, col.g * 0.22f, col.b * 0.22f, 0.92f);
                    }
                }
                if (_plyManaTotalText != null) _plyManaTotalText.text = $"✦ {totalAvail}/{totalMax}";

                string[] resShort = { "อะไหล่", "แสง", "น้ำ", "ศพ", "ไฟ", "ปุ๋ย", "เวลา" };
                for (int i = 0; i < 7; i++)
                {
                    string cKey = ColorOrder[i];
                    int count = 0;
                    ply.resources?.TryGetValue(cKey, out count);
                    ProjectedUsableResourceSummary resMeta = GetUsableSummary(opts, cKey);
                    if (_resTexts[i] != null)
                        _resTexts[i].text = $"{resShort[i]}\n{count}/{(resMeta.cost > 0 ? resMeta.cost : 1)}";
                    if (_resBtns[i] != null) _resBtns[i].interactable = resMeta.valid;
                    if (_resBgs[i] != null)
                    {
                        _resBgs[i].color = resMeta.valid
                            ? new Color(0.18f, 0.36f, 0.28f, 0.98f)
                            : new Color(0.10f, 0.12f, 0.18f, 0.90f);
                    }
                }
            }

            UpdatePhaseBars(state.activePlayer, state.turnStep, _actingSeat);
            UpdatePrimaryButtons(state, opts);
            SyncPveObjective(state);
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
                r.sizeDelta = new Vector2(42f, 58f);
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
                r.anchoredPosition = new Vector2(norm * Mathf.Min(130f, (clamped - 1) * 19f), -2f - Mathf.Abs(norm) * 3f);
                r.localRotation = Quaternion.Euler(0f, 0f, -norm * 5.5f);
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

        private void UpdatePhaseBars(string activePlayer, string turnStep, string actingSeat)
        {
            for (int i = 0; i < 6; i++)
            {
                bool activePly = activePlayer == "player" && StepOrder[i] == turnStep;
                bool activeOpp = activePlayer == "ai" && StepOrder[i] == turnStep;

                if (_plyPhasePills[i] != null)
                    _plyPhasePills[i].color = activePly
                        ? new Color(0.88f, 0.64f, 0.18f, 0.98f)
                        : (actingSeat == "player" && StepOrder[i] == turnStep
                            ? new Color(0.18f, 0.45f, 0.68f, 0.98f)
                            : new Color(0.11f, 0.13f, 0.19f, 0.95f));
                if (_plyPhaseTexts[i] != null)
                    _plyPhaseTexts[i].color = activePly ? new Color(0.08f, 0.06f, 0.02f, 1f) : new Color(0.80f, 0.85f, 0.92f, 1f);

                if (_oppPhasePills[i] != null)
                    _oppPhasePills[i].color = activeOpp
                        ? new Color(0.76f, 0.24f, 0.20f, 0.98f)
                        : new Color(0.11f, 0.13f, 0.19f, 0.95f);
                if (_oppPhaseTexts[i] != null)
                    _oppPhaseTexts[i].color = activeOpp ? Color.white : new Color(0.76f, 0.80f, 0.88f, 1f);
            }
        }

        private void UpdatePrimaryButtons(ServerGameState state, ProjectedPlayOptionsDto opts)
        {
            bool canAct = state.phase == "PLAYING" && _actingSeat == "player" &&
                          state.pendingBoardKeepChoice == null && state.pendingDrawHandChoice == null;

            string primaryLbl = "รอคู่ต่อสู้...";
            Color bgCol = new Color(0.24f, 0.26f, 0.34f, 0.92f);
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
                            bgCol = new Color(0.88f, 0.56f, 0.14f, 0.98f);
                            txtCol = new Color(0.08f, 0.05f, 0.02f, 1f);
                        }
                        else
                        {
                            primaryLbl = "จบเทิร์น";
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
                        primaryLbl = "จบเทิร์น";
                        bgCol = new Color(0.88f, 0.64f, 0.16f, 0.98f);
                        txtCol = new Color(0.08f, 0.05f, 0.02f, 1f);
                        break;
                }
            }

            if (_primaryBtn != null) _primaryBtn.interactable = primaryEnabled;
            if (_primaryBg != null) _primaryBg.color = bgCol;
            if (_primaryText != null) { _primaryText.text = primaryLbl; _primaryText.color = txtCol; }

            bool showAtkAll = canAct && (state.turnStep == "MAIN_1" || state.turnStep == "DECLARE_ATTACKERS") && hasAttackable;
            if (_attackAllBtn != null) _attackAllBtn.gameObject.SetActive(showAtkAll);

            bool showQuickEnd = canAct && state.turnStep == "MAIN_1" && hasAttackable;
            if (_quickEndTurnBtn != null) _quickEndTurnBtn.gameObject.SetActive(showQuickEnd);
        }

        public void SyncTimerOnly(ServerMatchClockState clock)
        {
            if (clock == null) return;
            _lastClock = clock;
            _lastSyncRealtime = Time.unscaledTime;
        }

        public void SetHeroTargetHighlights(bool highlightOpponent, bool highlightPlayer)
        {
            _oppTargetGlow = highlightOpponent;
            _plyTargetGlow = highlightPlayer;
            if (_oppHeroGlow != null && !highlightOpponent) _oppHeroGlow.color = new Color(1f, 0.3f, 0.25f, 0f);
            if (_plyHeroGlow != null && !highlightPlayer) _plyHeroGlow.color = new Color(0.28f, 0.95f, 0.56f, 0f);
        }

        public void SetPrompt(string msg)
        {
            if (_promptBanner == null || _promptText == null) return;
            bool show = !string.IsNullOrEmpty(msg);
            _promptBanner.SetActive(show);
            if (show) _promptText.text = msg;
        }

        public void ShowHoverPreview(string cardId, ServerMinionInstance minion = null, ProjectedEffectiveStatsDto effStats = null)
        {
            if (_previewRoot == null || string.IsNullOrEmpty(cardId) || cardId == "hidden_card") return;
            EngineCardDefinition def = StreamingCardCatalog.GetCard(cardId);
            if (def == null) return;

            _previewRoot.SetActive(true);
            if (_previewFrameImg != null)
            {
                Sprite f = StreamingCardCatalog.GetPaintedFrameSprite(def.rarity, def.IsCreature);
                if (f != null) { _previewFrameImg.sprite = f; _previewFrameImg.type = Image.Type.Simple; _previewFrameImg.color = Color.white; }
                else { _previewFrameImg.sprite = FantasyUiArt.PanelSprite; _previewFrameImg.type = Image.Type.Sliced; _previewFrameImg.color = new Color(0.08f, 0.09f, 0.14f, 0.96f); }
            }
            if (_previewArtImg != null)
            {
                Texture2D tex = StreamingCardCatalog.GetCardArtTexture(cardId);
                _previewArtImg.texture = tex;
                _previewArtImg.color = tex != null ? Color.white : def.GetAccentColor();
            }

            _previewCostText.text = def.cost.ToString();
            _previewTitleText.text = ArcaneLocale.GetCardName(def);
            _previewTypeText.text = $"{def.type} • {def.rarity} • {def.color}";

            if (def.IsCreature)
            {
                int atk = effStats != null ? effStats.attack : (minion != null ? minion.attack : def.attack);
                int hp = effStats != null ? effStats.health : (minion != null ? minion.health : def.health);
                int armor = effStats != null ? effStats.armor : (minion != null ? minion.armor : def.baseArmor);
                _previewStatsText.text = armor > 0 ? $"⚔ {atk}   ❤ {hp}   🛡 {armor}" : $"⚔ {atk}   ❤ {hp}";
            }
            else
            {
                _previewStatsText.text = def.IsField ? $"{ArcaneLocale.T("สนาม:", "Field:")} {def.fieldBiome}" : ArcaneLocale.T("เวทมนตร์", "Spell");
            }

            List<string> kws = effStats?.keywords ?? minion?.keywords ?? def.keywords;
            _previewKeywordsText.text = kws != null && kws.Count > 0 ? string.Join(" • ", kws) : "";
            _previewDescText.text = ArcaneLocale.GetCardDescription(def);
        }

        public void HideHoverPreview()
        {
            if (_previewRoot != null && _previewRoot.activeSelf)
                _previewRoot.SetActive(false);
        }

        public void AppendActionLogLines(IReadOnlyList<GameEventDto> events)
        {
            if (events == null || events.Count == 0 || _logContentText == null) return;
            for (int i = 0; i < events.Count; i++)
            {
                string line = TranslateEvent(events[i]);
                if (string.IsNullOrEmpty(line)) continue;
                _logLines.Add(line);
                if (_logLines.Count > 18) _logLines.RemoveAt(0);
            }
            _logContentText.text = string.Join("\n", _logLines);
        }

        public void ClearLog()
        {
            _logLines.Clear();
            if (_logContentText != null) _logContentText.text = "เริ่มแมตช์...";
        }

        private static string TranslateEvent(GameEventDto ev)
        {
            if (ev == null) return null;
            string who = ev.playerId == "ai" ? "[AI]" : "[คุณ]";
            switch (ev.type)
            {
                case "TURN_MANA_PICKED": return $"{who} เลือกมานาสี {ev.color}";
                case "CARD_PLAYED":
                case "MINION_SUMMONED":
                case "SPELL_CAST":
                case "FIELD_PLAYED":
                    var def = StreamingCardCatalog.GetCard(ev.cardId);
                    string cname = def != null ? def.name : ev.cardId;
                    return $"{who} เล่นการ์ด {cname}";
                case "ATTACK_DECLARED": return $"{who} ประกาศโจมตี";
                case "DAMAGE_DEALT": return $"⚔ ดาเมจ {ev.damage}";
                case "HEAL_APPLIED": return $"♥ ฟื้นฟู {ev.amount}";
                case "TIME_OF_DAY_CHANGED": return ev.to == "NIGHT" ? "☾ เข้าสู่เวลากลางคืน" : "☀ เข้าสู่เวลากลางวัน";
                case "RESOURCE_USED": return $"{who} ใช้ทรัพยากร {ev.color}";
                case "GAME_OVER": return $"★ จบเกม ({ev.winner})";
                default: return null;
            }
        }

        public bool IsScreenPointOverOpponentHero(Vector2 pos) =>
            _oppHeroBtn != null && RectTransformUtility.RectangleContainsScreenPoint(_oppHeroBtn.GetComponent<RectTransform>(), pos);

        public bool IsScreenPointOverPlayerHero(Vector2 pos) =>
            _plyHeroBtn != null && RectTransformUtility.RectangleContainsScreenPoint(_plyHeroBtn.GetComponent<RectTransform>(), pos);

        private void Update()
        {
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

            if (_lastClock != null && _chessClockText != null && _currentPhase == "PLAYING")
            {
                double elapsedMs = (Time.unscaledTime - _lastSyncRealtime) * 1000.0;
                double plyMs = 900_000, aiMs = 900_000;
                _lastClock.remainingMs?.TryGetValue("player", out plyMs);
                _lastClock.remainingMs?.TryGetValue("ai", out aiMs);
                double turnMs = Math.Max(0, _lastClock.turnRemainingMs - elapsedMs);

                if (_lastClock.activeClockPlayer == "player") plyMs = Math.Max(0, plyMs - elapsedMs);
                else if (_lastClock.activeClockPlayer == "ai") aiMs = Math.Max(0, aiMs - elapsedMs);

                _chessClockText.text = $"AI {FmtMs(aiMs)} | ตาเดิน {FmtMs(turnMs)} | คุณ {FmtMs(plyMs)}";
            }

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

        private static string FmtMs(double ms)
        {
            int sec = Mathf.Max(0, Mathf.FloorToInt((float)(ms / 1000.0)));
            return $"{sec / 60}:{sec % 60:00}";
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
            string lbl = _autoPickMana ? "☑ Auto-Pick" : "☐ Auto-Pick";
            if (_autoPickTopText != null) _autoPickTopText.text = lbl;
            if (_autoPickTopBg != null) _autoPickTopBg.color = _autoPickMana ? new Color(0.12f, 0.28f, 0.22f, 0.94f) : new Color(0.14f, 0.16f, 0.22f, 0.94f);

            if (_hexAutoPickText != null) _hexAutoPickText.text = _autoPickMana ? "☑ Auto-Pick สีหลัก" : "☐ Auto-Pick สีหลัก";
            if (_hexAutoPickBg != null) _hexAutoPickBg.color = _autoPickMana ? new Color(0.12f, 0.28f, 0.22f, 0.96f) : new Color(0.14f, 0.16f, 0.22f, 0.94f);
        }

        public void SetHighFx(bool enabled)
        {
            _highFx = enabled;
            if (_fxText != null) _fxText.text = _highFx ? "FX: สูง" : "FX: ต่ำ";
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
                new Vector2(0f, 1f), new Vector2(12f, yPos - 11f), new Vector2(54f, 22f));

            slider = UiFactory.CreateSlider(parent, $"Slider_{channelName}",
                new Vector2(0f, 1f), new Vector2(0f, 1f),
                new Vector2(70f, yPos - 4f), new Vector2(120f, 16f),
                new Color(0.14f, 0.18f, 0.28f, 0.96f),
                new Color(0.88f, 0.68f, 0.24f, 0.98f),
                new Color(1f, 0.94f, 0.72f, 1f));
            slider.onValueChanged.AddListener(v => onValue?.Invoke(v));

            valTxt = UiFactory.CreateFixedText(parent, $"Val_{channelName}", font, 11, FontStyle.Bold, TextAnchor.MiddleRight,
                new Color(0.84f, 0.92f, 1f, 1f), "100%",
                new Vector2(0f, 1f), new Vector2(194f, yPos - 11f), new Vector2(36f, 20f));

            Button muteBtn = UiFactory.CreateButton(parent, $"Mute_{channelName}", font, "เปิด", 11,
                new Vector2(1f, 1f), new Vector2(-10f, yPos), new Vector2(44f, 24f),
                new Color(0.14f, 0.42f, 0.30f, 0.95f), Color.white, null, out muteBg, out muteTxt);
            muteBtn.onClick.AddListener(() => onMute?.Invoke());
        }

        private void RefreshAudioMixerVisuals()
        {
            if (_audioManager == null) return;
            if (_mixMasterSlider != null) _mixMasterSlider.SetValueWithoutNotify(_audioManager.MasterVolume);
            if (_mixBgmSlider != null) _mixBgmSlider.SetValueWithoutNotify(_audioManager.BgmVolume);
            if (_mixSfxSlider != null) _mixSfxSlider.SetValueWithoutNotify(_audioManager.SfxVolume);
            if (_mixMasterValText != null) _mixMasterValText.text = $"{Mathf.RoundToInt(_audioManager.MasterVolume * 100f)}%";
            if (_mixBgmValText != null) _mixBgmValText.text = $"{Mathf.RoundToInt(_audioManager.BgmVolume * 100f)}%";
            if (_mixSfxValText != null) _mixSfxValText.text = $"{Mathf.RoundToInt(_audioManager.SfxVolume * 100f)}%";

            ApplyMuteTag(_mixMasterBgAndText: (_mixMasterMuteBg, _mixMasterMuteText), _audioManager.IsMuted);
            ApplyMuteTag(_mixMasterBgAndText: (_mixBgmMuteBg, _mixBgmMuteText), _audioManager.IsBgmMuted);
            ApplyMuteTag(_mixMasterBgAndText: (_mixSfxMuteBg, _mixSfxMuteText), _audioManager.IsSfxMuted);

            if (_audioText != null)
                _audioText.text = _audioManager.IsMuted ? ArcaneLocale.T("ปิดเสียง", "Muted") : ArcaneLocale.T("เสียง", "Audio");
            if (_audioBg != null)
                _audioBg.color = _audioManager.IsMuted ? new Color(0.24f, 0.14f, 0.16f, 0.94f) : new Color(0.11f, 0.15f, 0.24f, 0.92f);
            if (_logBtnText != null) _logBtnText.text = ArcaneLocale.T("บันทึก", "Log");
            if (_concedeBtnText != null) _concedeBtnText.text = ArcaneLocale.T("ยอมแพ้", "Concede");
            if (_buildVersionText != null) _buildVersionText.text = ArcaneLocale.BuildVersionLabel;
        }

        private static void ApplyMuteTag((Image bg, Text txt) _mixMasterBgAndText, bool muted)
        {
            if (_mixMasterBgAndText.bg != null)
                _mixMasterBgAndText.bg.color = muted ? new Color(0.44f, 0.14f, 0.16f, 0.95f) : new Color(0.14f, 0.42f, 0.30f, 0.95f);
            if (_mixMasterBgAndText.txt != null)
                _mixMasterBgAndText.txt.text = muted ? "ปิด" : "เปิด";
        }
    }
}
