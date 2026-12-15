using System;
using System.Collections.Generic;
using ArcaneTavern.Audio;
using ArcaneTavern.Cards;
using ArcaneTavern.Net;
using UnityEngine;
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
        private static readonly string[] StepLabels = { "Mana", "M1", "Atk", "Blk", "Tricks", "M2" };
        private static readonly string[] ColorOrder = { "YELLOW", "WHITE", "BLUE", "BLACK", "RED", "GREEN", "GRAY" };
        private static readonly string[] ColorShort = { "Y", "W", "B", "K", "R", "G", "T" };
        private static readonly string[] ColorThai = { "เหลือง", "ขาว", "ฟ้า", "ดำ", "แดง", "เขียว", "เทา" };

        private RectTransform _hudRoot;

        // Top-Left Match Clock & Opponent Mana Plate
        private Text _roundTurnText;
        private Text _chessClockText;
        private Text _oppManaTotalText;
        private readonly Image[] _oppManaBgs = new Image[7];
        private readonly Text[] _oppManaCounts = new Text[7];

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
        private readonly Image[] _resBgs = new Image[7];
        private readonly Text[] _resTexts = new Text[7];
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
        private readonly Image[] _manaBgs = new Image[7];
        private Button _attackAllBtn;
        private Button _quickEndTurnBtn;
        private Button _primaryBtn;
        private Image _primaryBg;
        private Text _primaryText;
        private Text _primaryHotkeyText;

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

        // Opponent Card Reveal + Emotes + Speech Bubbles + Toast Banner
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
        private Outline _toastRim;
        private Text _toastText;
        private float _toastHideTime = -1f;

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
        private Button _concedeBtn;
        private Text _concedeBtnText;
        private Text _buildVersionText;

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

            RefreshAutoPickVisuals();
            SetHighFx(_highFx);
            SetVisible(false);
        }

        public void SetVisible(bool visible)
        {
            if (_hudRoot != null)
                _hudRoot.gameObject.SetActive(visible);
        }

        private void BuildTopPlates(Font font, Sprite orbSprite)
        {
            Color plateBg = new Color(0.05f, 0.07f, 0.12f, 0.90f);
            Color goldRim = new Color(0.88f, 0.72f, 0.34f, 0.78f);

            // Top-Left Unified Match Info & Opponent Mana Plate
            RectTransform topLeftPlate = UiFactory.CreatePanel(_hudRoot, "MatchClockAndOppManaPlate",
                new Vector2(0f, 1f), new Vector2(0f, 1f), new Vector2(0f, 1f),
                new Vector2(24f, -18f), new Vector2(318f, 84f), plateBg, goldRim, false);
            UiFactory.AddDepthShadow(topLeftPlate.gameObject);

            _roundTurnText = UiFactory.CreateFixedText(topLeftPlate, "RoundTurn", font, 14, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(1f, 0.89f, 0.56f, 1f), "รอบ 1 • T1",
                new Vector2(0f, 1f), new Vector2(14f, -18f), new Vector2(102f, 24f));

            _chessClockText = UiFactory.CreateFixedText(topLeftPlate, "ChessClock", font, 12, FontStyle.Bold, TextAnchor.MiddleRight,
                new Color(0.84f, 0.93f, 1f, 1f), "ตา 1:30  |  AI 15:00 · คุณ 15:00",
                new Vector2(1f, 1f), new Vector2(-12f, -18f), new Vector2(196f, 24f));

            // Subtle divider line inside Top-Left plate
            GameObject divGo = new GameObject("Divider");
            divGo.transform.SetParent(topLeftPlate, false);
            RectTransform divRect = divGo.AddComponent<RectTransform>();
            divRect.anchorMin = new Vector2(0f, 1f);
            divRect.anchorMax = new Vector2(1f, 1f);
            divRect.pivot = new Vector2(0.5f, 1f);
            divRect.anchoredPosition = new Vector2(0f, -38f);
            divRect.sizeDelta = new Vector2(-24f, 1f);
            Image divImg = divGo.AddComponent<Image>();
            divImg.color = new Color(0.88f, 0.72f, 0.34f, 0.25f);
            divImg.raycastTarget = false;

            _oppManaTotalText = UiFactory.CreateFixedText(topLeftPlate, "OppManaTotal", font, 13, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(0.76f, 0.89f, 1f, 1f), "✦ 0",
                new Vector2(0f, 0f), new Vector2(14f, 22f), new Vector2(48f, 24f));

            for (int i = 0; i < 7; i++)
            {
                Color c = StreamingCardCatalog.GetManaUnityColor(ColorOrder[i]);
                GameObject gemGo = new GameObject($"OppCrystal_{ColorShort[i]}");
                gemGo.transform.SetParent(topLeftPlate, false);
                RectTransform gemRect = gemGo.AddComponent<RectTransform>();
                gemRect.anchorMin = new Vector2(0f, 0f);
                gemRect.anchorMax = new Vector2(0f, 0f);
                gemRect.pivot = new Vector2(0f, 0.5f);
                gemRect.anchoredPosition = new Vector2(64f + i * 35f, 22f);
                gemRect.sizeDelta = new Vector2(28f, 28f);

                Image gemBg = gemGo.AddComponent<Image>();
                gemBg.sprite = FantasyUiArt.CircleSprite;
                gemBg.type = Image.Type.Simple;
                gemBg.color = new Color(c.r * 0.28f + 0.06f, c.g * 0.28f + 0.06f, c.b * 0.28f + 0.06f, 0.45f);
                gemBg.raycastTarget = false;
                _oppManaBgs[i] = gemBg;

                _oppManaCounts[i] = UiFactory.CreateText(gemRect, "Val", font, 11, FontStyle.Bold, TextAnchor.MiddleCenter,
                    new Color(0.95f, 0.97f, 1f, 0.85f), "0", Vector2.zero, Vector2.one, Vector2.zero, Vector2.zero);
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

            CreateHeroMedallion(_hudRoot, "OpponentHeroCrest", new Vector2(0.5f, 1f), new Vector2(-264f, -48f), 64f,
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

            // Docked Graveyard Resource Shrine Bar above Player Hero Nameplate
            RectTransform resBar = UiFactory.CreatePanel(_hudRoot, "GraveyardResourceBar",
                new Vector2(0f, 0f), new Vector2(0f, 0f), new Vector2(0f, 0f),
                new Vector2(24f, 108f), new Vector2(382f, 52f), plateBg, goldRim, true);
            UiFactory.AddDepthShadow(resBar.gameObject);

            string[] resShort = { "อะไหล่", "แสง", "น้ำ", "ศพ", "ไฟ", "ปุ๋ย", "เวลา" };
            for (int i = 0; i < 7; i++)
            {
                string colorKey = ColorOrder[i];
                Color c = StreamingCardCatalog.GetManaUnityColor(colorKey);
                _resBtns[i] = UiFactory.CreateButton(resBar, $"Res_{colorKey}", font, $"{resShort[i]}\n0/1", 11,
                    new Vector2(0f, 0.5f), new Vector2(9f + i * 52.5f, 0f), new Vector2(49f, 38f),
                    new Color(0.10f, 0.12f, 0.18f, 0.92f), new Color(0.82f, 0.87f, 0.94f, 0.92f),
                    new Color(c.r, c.g, c.b, 0.65f), out _resBgs[i], out _resTexts[i]);
                // Override anchor/pivot cleanly to left-middle inside bar
                RectTransform rRect = _resBtns[i].GetComponent<RectTransform>();
                rRect.anchorMin = new Vector2(0f, 0.5f);
                rRect.anchorMax = new Vector2(0f, 0.5f);
                rRect.pivot = new Vector2(0f, 0.5f);
                rRect.anchoredPosition = new Vector2(9f + i * 52.5f, 0f);

                string captured = colorKey;
                _resBtns[i].onClick.AddListener(() => OnGraveyardResourceClicked?.Invoke(captured));
            }

            // Player Nameplate + Sculpted Emerald-Gold Medallion + Compact Emote Trigger
            RectTransform plyPlate = UiFactory.CreatePanel(_hudRoot, "PlayerNameplate",
                new Vector2(0f, 0f), new Vector2(0f, 0f), new Vector2(0f, 0.5f),
                new Vector2(70f, 56f), new Vector2(246f, 54f), plateBg, goldRim, false);
            UiFactory.AddDepthShadow(plyPlate.gameObject);

            _plyNameText = UiFactory.CreateFixedText(plyPlate, "PlayerName", font, 14, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(0.99f, 0.94f, 0.80f, 1f), "ผู้ท้าชิง (คุณ)",
                new Vector2(0f, 1f), new Vector2(40f, -6f), new Vector2(198f, 20f));

            _plyStatusText = UiFactory.CreateFixedText(plyPlate, "PlayerStatus", font, 11, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(1f, 0.76f, 0.44f, 1f), "",
                new Vector2(0f, 0f), new Vector2(40f, 6f), new Vector2(198f, 18f));

            CreateHeroMedallion(_hudRoot, "PlayerHeroCrest", new Vector2(0f, 0f), new Vector2(60f, 56f), 72f,
                new Color(0.10f, 0.46f, 0.30f, 0.98f), new Color(1f, 0.84f, 0.36f, 1f), orbSprite, font, "40",
                out _plyHeroBtn, out _plyHeroGlow, out _plyHpText, out _plyArmorGo, out _plyArmorText);
            _plyHeroBtn.onClick.AddListener(() => OnPlayerHeroClicked?.Invoke());
        }

        private void BuildFloatingHexManaPickBar(Font font)
        {
            RectTransform bar = UiFactory.CreatePanel(_hudRoot, "FloatingHexManaPickBar",
                new Vector2(0.5f, 0f), new Vector2(0.5f, 0f), new Vector2(0.5f, 0f),
                new Vector2(0f, 268f), new Vector2(692f, 68f),
                new Color(0.05f, 0.07f, 0.13f, 0.95f),
                new Color(0.96f, 0.78f, 0.32f, 0.92f), true);
            UiFactory.AddDepthShadow(bar.gameObject);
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
                    out _hexManaBgs[i], out _);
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

        private void BuildBottomRightCommandDock(Font font)
        {
            Color plateBg = new Color(0.05f, 0.07f, 0.12f, 0.92f);
            Color goldRim = new Color(0.88f, 0.72f, 0.34f, 0.80f);

            // 1. Unified Single Phase Stepper Rail (tracks active player turn cleanly)
            RectTransform phaseRail = UiFactory.CreatePanel(_hudRoot, "UnifiedPhaseStepperRail",
                new Vector2(1f, 0f), new Vector2(1f, 0f), new Vector2(1f, 0f),
                new Vector2(-24f, 152f), new Vector2(372f, 28f), plateBg, goldRim, false);

            for (int i = 0; i < 6; i++)
            {
                RectTransform seg = UiFactory.CreatePanel(phaseRail, $"PhaseSeg_{StepLabels[i]}",
                    new Vector2(0f, 0.5f), new Vector2(0f, 0.5f), new Vector2(0f, 0.5f),
                    new Vector2(8f + i * 60f, 0f), new Vector2(56f, 20f),
                    new Color(0.10f, 0.12f, 0.18f, 0.94f), new Color(0.42f, 0.48f, 0.60f, 0.45f), false);
                _phaseRailPills[i] = seg.GetComponent<Image>();
                _phaseRailTexts[i] = UiFactory.CreateText(seg, "Label", font, 11, FontStyle.Bold, TextAnchor.MiddleCenter,
                    new Color(0.76f, 0.82f, 0.90f, 1f), StepLabels[i], Vector2.zero, Vector2.one, Vector2.zero, Vector2.zero);
            }

            // 2. Player 7-Color Faceted Mana Crystal Dock
            RectTransform manaDock = UiFactory.CreatePanel(_hudRoot, "PlayerManaCrystalDock",
                new Vector2(1f, 0f), new Vector2(1f, 0f), new Vector2(1f, 0f),
                new Vector2(-24f, 88f), new Vector2(392f, 56f), plateBg, goldRim, false);
            UiFactory.AddDepthShadow(manaDock.gameObject);

            _plyManaTotalText = UiFactory.CreateFixedText(manaDock, "ManaTotal", font, 16, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(0.56f, 0.92f, 1f, 1f), "✦ 0/0",
                new Vector2(0f, 0.5f), new Vector2(14f, 0f), new Vector2(68f, 28f));

            for (int i = 0; i < 7; i++)
            {
                string colorKey = ColorOrder[i];
                Color c = StreamingCardCatalog.GetManaUnityColor(colorKey);
                GameObject gemGo = new GameObject($"PlyCrystal_{colorKey}");
                gemGo.transform.SetParent(manaDock, false);
                RectTransform gemRect = gemGo.AddComponent<RectTransform>();
                gemRect.anchorMin = new Vector2(0f, 0.5f);
                gemRect.anchorMax = new Vector2(0f, 0.5f);
                gemRect.pivot = new Vector2(0f, 0.5f);
                gemRect.anchoredPosition = new Vector2(84f + i * 43f, 0f);
                gemRect.sizeDelta = new Vector2(39f, 39f);

                Image gemBg = gemGo.AddComponent<Image>();
                gemBg.sprite = FantasyUiArt.CircleSprite;
                gemBg.type = Image.Type.Simple;
                gemBg.color = new Color(c.r * 0.24f, c.g * 0.24f, c.b * 0.24f, 0.55f);
                gemBg.raycastTarget = false;
                _manaBgs[i] = gemBg;

                _manaTexts[i] = UiFactory.CreateText(gemRect, "Val", font, 11, FontStyle.Bold, TextAnchor.MiddleCenter,
                    Color.white, $"{ColorShort[i]}\n0/0", Vector2.zero, Vector2.one, Vector2.zero, Vector2.zero);
                Outline txtOutline = _manaTexts[i].gameObject.AddComponent<Outline>();
                txtOutline.effectColor = new Color(0f, 0f, 0f, 0.85f);
                txtOutline.effectDistance = new Vector2(1f, -1f);
            }

            // 3. Bottom-Right Action Row: Heroic Primary Command Plate + Combat/Turn Shortcuts
            _attackAllBtn = CreateChamferPillButton(_hudRoot, "AttackAllBtn", font, "⚔ โจมตีทั้งหมด", 13,
                new Vector2(1f, 0f), new Vector2(1f, 0f), new Vector2(-346f, 24f), new Vector2(144f, 48f),
                new Color(0.56f, 0.14f, 0.14f, 0.96f), Color.white, new Color(1f, 0.56f, 0.38f, 0.92f), out _, out _);
            _attackAllBtn.gameObject.SetActive(false);
            _attackAllBtn.onClick.AddListener(() => OnAttackAllClicked?.Invoke());

            _quickEndTurnBtn = CreateChamferPillButton(_hudRoot, "QuickEndTurnBtn", font, "จบเทิร์น", 13,
                new Vector2(1f, 0f), new Vector2(1f, 0f), new Vector2(-242f, 24f), new Vector2(96f, 48f),
                new Color(0.12f, 0.15f, 0.22f, 0.96f), new Color(0.94f, 0.95f, 0.98f, 1f), goldRim, out _, out _);
            _quickEndTurnBtn.gameObject.SetActive(false);
            _quickEndTurnBtn.onClick.AddListener(() => OnQuickEndTurnClicked?.Invoke());

            _primaryBtn = UiFactory.CreateGoldActionButton(_hudRoot, "PrimaryPhaseActionBtn", font, "เข้าสู่การต่อสู้", 17,
                new Vector2(1f, 0f), new Vector2(-24f, 20f), new Vector2(210f, 58f),
                out _primaryBg, out _primaryText);
            _primaryBtn.onClick.AddListener(() => OnPrimaryActionClicked?.Invoke());

            // Subtle PC hotkey hint on primary action plate
            _primaryHotkeyText = UiFactory.CreateFixedText(_primaryBtn.transform, "HotkeyHint", font, 11, FontStyle.Bold, TextAnchor.LowerRight,
                new Color(0.10f, 0.06f, 0.01f, 0.86f), "[Space]",
                new Vector2(1f, 0f), new Vector2(-10f, 4f), new Vector2(58f, 15f));
        }

        private void BuildPromptBanner(Font font)
        {
            RectTransform pRect = UiFactory.CreatePanel(_hudRoot, "StatusPromptBanner",
                new Vector2(0.5f, 0f), new Vector2(0.5f, 0f), new Vector2(0.5f, 0f),
                new Vector2(0f, 344f), new Vector2(540f, 38f),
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
                new Vector2(24f, 20f), new Vector2(268f, 404f),
                new Color(0.05f, 0.07f, 0.12f, 0.97f),
                new Color(0.95f, 0.78f, 0.32f, 0.95f), false);
            UiFactory.AddDepthShadow(root.gameObject, 4f);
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
                new Color(0.05f, 0.06f, 0.11f, 0.92f), null, false);

            _previewCostText = UiFactory.CreateFixedText(root, "Cost", font, 20, FontStyle.Bold, TextAnchor.MiddleCenter,
                new Color(0.45f, 0.88f, 1f, 1f), "0", new Vector2(1f, 1f), new Vector2(-24f, -24f), new Vector2(36f, 36f));
            _previewTitleText = UiFactory.CreateFixedText(root, "Title", font, 16, FontStyle.Bold, TextAnchor.MiddleCenter,
                new Color(1f, 0.94f, 0.80f, 1f), "", new Vector2(0.5f, 0f), new Vector2(0f, 170f), new Vector2(240f, 26f));
            _previewTypeText = UiFactory.CreateFixedText(root, "Type", font, 12, FontStyle.Normal, TextAnchor.MiddleCenter,
                new Color(0.75f, 0.84f, 0.96f, 1f), "", new Vector2(0.5f, 0f), new Vector2(0f, 148f), new Vector2(240f, 20f));
            _previewStatsText = UiFactory.CreateFixedText(root, "Stats", font, 15, FontStyle.Bold, TextAnchor.MiddleCenter,
                new Color(1f, 0.84f, 0.38f, 1f), "", new Vector2(0.5f, 0f), new Vector2(0f, 124f), new Vector2(240f, 24f));
            _previewKeywordsText = UiFactory.CreateFixedText(root, "Keywords", font, 12, FontStyle.Bold, TextAnchor.MiddleCenter,
                new Color(0.56f, 0.94f, 0.72f, 1f), "", new Vector2(0.5f, 0f), new Vector2(0f, 100f), new Vector2(240f, 22f));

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
                new Vector2(1f, 1f), new Vector2(1f, 1f), new Vector2(1f, 1f),
                new Vector2(-24f, -62f), new Vector2(332f, 410f),
                new Color(0.05f, 0.07f, 0.12f, 0.96f),
                new Color(0.84f, 0.68f, 0.34f, 0.88f), true);
            UiFactory.AddDepthShadow(drawer.gameObject, 4f);
            _logDrawer = drawer.gameObject;

            UiFactory.CreateFixedText(drawer, "Header", font, 15, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(1f, 0.88f, 0.54f, 1f), "บันทึกการต่อสู้ (Action Log)", new Vector2(0f, 1f), new Vector2(14f, -18f), new Vector2(250f, 24f));

            Button closeBtn = UiFactory.CreateButton(drawer, "Close", font, "✕", 14, new Vector2(1f, 1f), new Vector2(-10f, -8f),
                new Vector2(28f, 28f), new Color(0.35f, 0.12f, 0.14f, 0.92f), Color.white, null, out _, out _);
            closeBtn.onClick.AddListener(() => _logDrawer.SetActive(false));

            _logContentText = UiFactory.CreateText(drawer, "Lines", font, 12, FontStyle.Normal, TextAnchor.UpperLeft,
                new Color(0.88f, 0.91f, 0.96f, 1f), "รอเริ่มแมตช์...",
                new Vector2(0.05f, 0.04f), new Vector2(0.95f, 0.90f), Vector2.zero, Vector2.zero);
            _logContentText.horizontalOverflow = HorizontalWrapMode.Wrap;
            _logContentText.verticalOverflow = VerticalWrapMode.Truncate;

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
                new Vector2(24f, 184f), new Vector2(214f, 34f),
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
                Vector2.zero, new Vector2(436f, 412f),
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

            // 1. PvE Stage Objective Banner (Top-Left cleanly below MatchClockAndOppManaPlate)
            RectTransform objRoot = UiFactory.CreatePanel(
                _hudRoot, "PveObjectiveBanner",
                new Vector2(0f, 1f), new Vector2(0f, 1f), new Vector2(0f, 1f),
                new Vector2(24f, -110f), new Vector2(360f, 60f),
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
            bg.sprite = FantasyUiArt.CircleSprite;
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

            // Ornate gilded bezel overlay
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

            btn = root.gameObject.AddComponent<Button>();
            btn.targetGraphic = bg;
            UiFactory.ApplyButtonTransition(btn);

            hpTxt = UiFactory.CreateText(root, "HP", font, Mathf.RoundToInt(size * 0.36f), FontStyle.Bold, TextAnchor.MiddleCenter,
                Color.white, initialHp, Vector2.zero, Vector2.one, Vector2.zero, Vector2.zero);
            Outline o = hpTxt.gameObject.AddComponent<Outline>();
            o.effectColor = new Color(0f, 0f, 0f, 0.94f);
            o.effectDistance = new Vector2(1.6f, -1.6f);

            RectTransform armorRect = UiFactory.CreatePanel(root, "ArmorBadge", new Vector2(1f, 0f), new Vector2(1f, 0f), new Vector2(0.5f, 0.5f),
                new Vector2(-4f, 6f), new Vector2(28f, 26f), new Color(0.18f, 0.26f, 0.42f, 0.98f), new Color(0.84f, 0.92f, 1f, 1f), false);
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
                    if (_oppManaCounts[i] != null)
                    {
                        _oppManaCounts[i].text = avail.ToString();
                        _oppManaCounts[i].color = avail > 0 ? Color.white : new Color(0.75f, 0.80f, 0.88f, 0.48f);
                    }
                    if (_oppManaBgs[i] != null)
                    {
                        Color col = StreamingCardCatalog.GetManaUnityColor(ColorOrder[i]);
                        _oppManaBgs[i].color = avail > 0
                            ? new Color(col.r * 0.55f + 0.16f, col.g * 0.55f + 0.16f, col.b * 0.55f + 0.16f, 0.96f)
                            : new Color(col.r * 0.22f + 0.05f, col.g * 0.22f + 0.05f, col.b * 0.22f + 0.05f, 0.42f);
                    }
                }
                if (_oppManaTotalText != null) _oppManaTotalText.text = $"✦ {oppTotalMana}";
            }

            if (state.players.TryGetValue("player", out ServerPlayerState ply))
            {
                if (_plyNameText != null) _plyNameText.text = "ผู้ท้าชิง (คุณ)";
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

                    if (_manaTexts[i] != null)
                    {
                        _manaTexts[i].text = $"{ColorShort[i]}\n{avail}/{max}";
                        _manaTexts[i].color = avail > 0 ? Color.white : new Color(0.75f, 0.80f, 0.88f, 0.52f);
                    }
                    if (_manaBgs[i] != null)
                    {
                        Color col = StreamingCardCatalog.GetManaUnityColor(cKey);
                        _manaBgs[i].color = avail > 0
                            ? new Color(col.r * 0.56f + 0.16f, col.g * 0.56f + 0.16f, col.b * 0.56f + 0.16f, 0.98f)
                            : new Color(col.r * 0.20f + 0.05f, col.g * 0.20f + 0.05f, col.b * 0.20f + 0.05f, max > 0 ? 0.68f : 0.36f);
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
                            ? new Color(0.18f, 0.42f, 0.30f, 0.98f)
                            : new Color(0.09f, 0.11f, 0.16f, 0.86f);
                    }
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
                r.sizeDelta = new Vector2(40f, 56f);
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
            bool canAct = state.phase == "PLAYING" && _actingSeat == "player" &&
                          state.pendingBoardKeepChoice == null && state.pendingDrawHandChoice == null;

            string primaryLbl = "รอคู่ต่อสู้...";
            Color bgCol = new Color(0.22f, 0.25f, 0.32f, 0.92f);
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
