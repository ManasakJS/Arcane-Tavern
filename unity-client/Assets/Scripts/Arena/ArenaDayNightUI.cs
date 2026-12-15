using ArcaneTavern.Cards;
using ArcaneTavern.UI;
using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.InputSystem;
using UnityEngine.UI;

namespace ArcaneTavern.Arena
{
    /// <summary>
    /// Hybrid Web SunMoonDial + 3D Day/Night capsule gauge widget on the right edge of the arena.
    /// Features spinning Sun / crossfading Moon hero orb, 5 progressive phase beads (10-turn cycle),
    /// vertical progress spine, 4-point star finial, live turn countdown badge, and Thai rule tooltip.
    /// </summary>
    public class ArenaDayNightUI : MonoBehaviour, IPointerEnterHandler, IPointerExitHandler
    {
        private const int CycleTurns = 10;
        private const int PhaseBeadCount = 5;
        private const float SpineHeight = 92f;

        [SerializeField] private ArenaDayNightController dayNightController;
        [SerializeField] private Button toggleButton;
        [SerializeField] private RectTransform indicatorOrb;
        [SerializeField] private Image indicatorOrbImage;
        [SerializeField] private Image sunIconImage;
        [SerializeField] private Image moonIconImage;
        [SerializeField] private Image capsuleBackground;
        [SerializeField] private Text modeLabel;

        [Header("Indicator Positions (Local Y)")]
        [SerializeField] private float dayOrbY = 92f;
        [SerializeField] private float nightOrbY = 92f;

        [Header("Colors")]
        [SerializeField] private Color dayOrbGlowColor = new Color(1.0f, 0.80f, 0.28f, 0.65f);
        [SerializeField] private Color nightOrbGlowColor = new Color(0.55f, 0.78f, 1.0f, 0.68f);
        [SerializeField] private Color dayBgColor = new Color(0.95f, 0.90f, 0.82f, 0.94f);
        [SerializeField] private Color nightBgColor = new Color(0.68f, 0.80f, 1.0f, 0.96f);

        private bool _hybridBuilt;
        private bool _inLiveMatch;
        private bool _matchTimeIsNight;
        private int _dayNightTurnsElapsed;
        private float _lastBlend;
        private bool _tooltipOpen;

        private RectTransform _spineFillRect;
        private Image _spineTrackImg;
        private Image _spineFillImg;
        private readonly RectTransform[] _beadRects = new RectTransform[PhaseBeadCount];
        private readonly Image[] _beadBgImages = new Image[PhaseBeadCount];
        private readonly Outline[] _beadOutlines = new Outline[PhaseBeadCount];
        private readonly Image[] _beadCoreImages = new Image[PhaseBeadCount];
        private Text _starFinialText;
        private Image _countdownBadgeBg;
        private Outline _countdownBadgeOutline;
        private Text _countdownText;

        private GameObject _tooltipPanel;
        private Image _tooltipBg;
        private Outline _tooltipOutline;
        private Text _tooltipPhaseText;
        private Image _tooltipTurnsBg;
        private Text _tooltipTurnsText;
        private Text _tooltipCountdownText;
        private Text _tooltipRuleTitleText;
        private Text _tooltipRuleBodyText;

        public void Configure(
            ArenaDayNightController controller,
            Button button,
            RectTransform orb,
            Image orbGlow,
            Image sunIcon,
            Image moonIcon,
            Image background,
            Text label)
        {
            dayNightController = controller;
            toggleButton = button;
            indicatorOrb = orb;
            indicatorOrbImage = orbGlow;
            sunIconImage = sunIcon;
            moonIconImage = moonIcon;
            capsuleBackground = background;
            modeLabel = label;
        }

        private void Awake()
        {
            EnsureHybridDialBuilt();
            if (toggleButton != null)
                toggleButton.onClick.AddListener(HandleToggleClicked);
            RefreshDialData();
            RefreshVisual(dayNightController != null ? dayNightController.NightBlend : _lastBlend);
        }

        private void OnDestroy()
        {
            if (toggleButton != null)
                toggleButton.onClick.RemoveListener(HandleToggleClicked);
        }

        public void SyncMatchTime(string timeOfDay, int dayNightTurnsElapsed, bool inLiveMatch)
        {
            if (Application.isPlaying)
                EnsureHybridDialBuilt();

            _inLiveMatch = inLiveMatch;
            _matchTimeIsNight = string.Equals(timeOfDay, "NIGHT", System.StringComparison.OrdinalIgnoreCase);
            _dayNightTurnsElapsed = Mathf.Clamp(dayNightTurnsElapsed, 0, CycleTurns);

            RefreshDialData();
        }

        public void OnPointerEnter(PointerEventData eventData)
        {
            _tooltipOpen = true;
            ApplyTooltipVisibility();
        }

        public void OnPointerExit(PointerEventData eventData)
        {
            _tooltipOpen = false;
            ApplyTooltipVisibility();
        }

        private void Update()
        {
            if (!_inLiveMatch && Keyboard.current != null && Keyboard.current.tKey.wasPressedThisFrame)
                dayNightController?.ToggleDayNight();

            if (dayNightController != null)
                RefreshVisual(dayNightController.NightBlend);
            else
                RefreshVisual(_lastBlend);

            AnimateCelestialVisuals();
        }

        public void RefreshVisual(float blend)
        {
            _lastBlend = Mathf.Clamp01(blend);
            if (Application.isPlaying)
                EnsureHybridDialBuilt();

            if (indicatorOrb != null)
            {
                Vector2 pos = indicatorOrb.anchoredPosition;
                pos.y = Mathf.Lerp(dayOrbY, nightOrbY, _lastBlend);
                indicatorOrb.anchoredPosition = pos;
            }

            if (sunIconImage != null)
            {
                Color c = sunIconImage.color;
                c.a = Mathf.Clamp01(1f - _lastBlend * 1.4f);
                sunIconImage.color = c;
            }

            if (moonIconImage != null)
            {
                Color c = moonIconImage.color;
                c.a = Mathf.Clamp01((_lastBlend - 0.25f) * 1.4f);
                moonIconImage.color = c;
            }

            if (capsuleBackground != null)
                capsuleBackground.color = Color.Lerp(dayBgColor, nightBgColor, _lastBlend);

            RefreshDialData();
        }

        private void AnimateCelestialVisuals()
        {
            if (sunIconImage != null)
                sunIconImage.rectTransform.Rotate(0f, 0f, -14f * Time.deltaTime);

            int turnsLeft = CycleTurns - _dayNightTurnsElapsed;
            bool isUrgent = _inLiveMatch && turnsLeft <= 2;

            if (indicatorOrbImage != null)
            {
                Color baseGlow = Color.Lerp(dayOrbGlowColor, nightOrbGlowColor, _lastBlend);
                float glowPulse = 0.76f + 0.24f * Mathf.Sin(Time.time * 2.8f);
                if (isUrgent)
                    baseGlow = Color.Lerp(baseGlow, new Color(1.0f, 0.42f, 0.56f, 0.85f), 0.35f + 0.25f * Mathf.Sin(Time.time * 6.5f));
                baseGlow.a *= glowPulse;
                indicatorOrbImage.color = baseGlow;
            }

            if (isUrgent && _countdownBadgeBg != null && _countdownBadgeOutline != null && _countdownText != null)
            {
                float urgentPulse = 0.5f + 0.5f * Mathf.Sin(Time.time * 6.5f);
                _countdownBadgeBg.color = Color.Lerp(
                    new Color(0.36f, 0.06f, 0.14f, 0.94f),
                    new Color(0.62f, 0.14f, 0.26f, 0.98f),
                    urgentPulse);
                _countdownBadgeOutline.effectColor = Color.Lerp(
                    new Color(0.95f, 0.48f, 0.58f, 0.88f),
                    new Color(1.0f, 0.82f, 0.72f, 1.0f),
                    urgentPulse);
                _countdownText.color = new Color(1.0f, 0.92f, 0.94f, 1f);
            }
        }

        private void EnsureHybridDialBuilt()
        {
            if (_hybridBuilt) return;
            _hybridBuilt = true;

            Font thaiFont = ArenaFontProvider.GetFont();

            if (transform is RectTransform capsuleRect)
            {
                capsuleRect.sizeDelta = new Vector2(96f, 286f);
            }

            // Hide legacy builder spine & dots cleanly so upgraded 5-bead progress spine owns the interior
            Transform legacySpine = transform.Find("SpineTrackLine");
            if (legacySpine != null) legacySpine.gameObject.SetActive(false);
            for (int i = 1; i <= 5; i++)
            {
                Transform legacyNode = transform.Find($"ConstellationNode_{i}");
                if (legacyNode != null) legacyNode.gameObject.SetActive(false);
            }

            // Anchor Sun/Moon Hero Orb at top of capsule
            dayOrbY = 92f;
            nightOrbY = 92f;
            if (indicatorOrb != null)
            {
                indicatorOrb.anchoredPosition = new Vector2(0f, 92f);
                indicatorOrb.sizeDelta = new Vector2(60f, 60f);
            }
            if (sunIconImage != null)
                sunIconImage.rectTransform.sizeDelta = new Vector2(46f, 46f);
            if (moonIconImage != null)
                moonIconImage.rectTransform.sizeDelta = new Vector2(42f, 42f);

            // 1. Vertical Spine Track & Top-Down Progress Fill
            GameObject trackGo = new GameObject("HybridSpineTrack");
            trackGo.transform.SetParent(transform, false);
            RectTransform trackRect = trackGo.AddComponent<RectTransform>();
            trackRect.anchorMin = new Vector2(0.5f, 0.5f);
            trackRect.anchorMax = new Vector2(0.5f, 0.5f);
            trackRect.pivot = new Vector2(0.5f, 0.5f);
            trackRect.anchoredPosition = new Vector2(0f, 6f);
            trackRect.sizeDelta = new Vector2(3f, SpineHeight);
            _spineTrackImg = trackGo.AddComponent<Image>();
            _spineTrackImg.color = new Color(0.84f, 0.72f, 0.42f, 0.35f);
            _spineTrackImg.raycastTarget = false;

            GameObject fillGo = new GameObject("ProgressFill");
            fillGo.transform.SetParent(trackRect, false);
            _spineFillRect = fillGo.AddComponent<RectTransform>();
            _spineFillRect.anchorMin = new Vector2(0f, 1f);
            _spineFillRect.anchorMax = new Vector2(1f, 1f);
            _spineFillRect.pivot = new Vector2(0.5f, 1f);
            _spineFillRect.anchoredPosition = Vector2.zero;
            _spineFillRect.sizeDelta = new Vector2(0f, 0f);
            _spineFillImg = fillGo.AddComponent<Image>();
            _spineFillImg.color = new Color(1.0f, 0.82f, 0.30f, 0.95f);
            _spineFillImg.raycastTarget = false;

            // 2. Five Progressive Phase Beads (2 turns per bead out of 10-turn cycle)
            float[] beadYs = { 44f, 25f, 6f, -13f, -32f };
            for (int i = 0; i < PhaseBeadCount; i++)
            {
                GameObject beadGo = new GameObject($"PhaseBead_{i + 1}");
                beadGo.transform.SetParent(transform, false);
                RectTransform bRect = beadGo.AddComponent<RectTransform>();
                bRect.anchorMin = new Vector2(0.5f, 0.5f);
                bRect.anchorMax = new Vector2(0.5f, 0.5f);
                bRect.pivot = new Vector2(0.5f, 0.5f);
                bRect.anchoredPosition = new Vector2(0f, beadYs[i]);
                bRect.sizeDelta = new Vector2(12f, 12f);

                Image bBg = beadGo.AddComponent<Image>();
                bBg.sprite = FantasyUiArt.CircleSprite;
                bBg.raycastTarget = false;

                Outline bOutline = beadGo.AddComponent<Outline>();
                bOutline.effectDistance = new Vector2(1.3f, -1.3f);

                GameObject coreGo = new GameObject("BeadCore");
                coreGo.transform.SetParent(bRect, false);
                RectTransform coreRect = coreGo.AddComponent<RectTransform>();
                coreRect.anchorMin = new Vector2(0.5f, 0.5f);
                coreRect.anchorMax = new Vector2(0.5f, 0.5f);
                coreRect.pivot = new Vector2(0.5f, 0.5f);
                coreRect.sizeDelta = new Vector2(6f, 6f);
                Image coreImg = coreGo.AddComponent<Image>();
                coreImg.sprite = FantasyUiArt.CircleSprite;
                coreImg.raycastTarget = false;
                coreImg.enabled = false;

                _beadRects[i] = bRect;
                _beadBgImages[i] = bBg;
                _beadOutlines[i] = bOutline;
                _beadCoreImages[i] = coreImg;
            }

            // 3. Bottom 4-Point Celestial Star Finial
            GameObject starGo = new GameObject("StarFinial");
            starGo.transform.SetParent(transform, false);
            RectTransform starRect = starGo.AddComponent<RectTransform>();
            starRect.anchorMin = new Vector2(0.5f, 0.5f);
            starRect.anchorMax = new Vector2(0.5f, 0.5f);
            starRect.pivot = new Vector2(0.5f, 0.5f);
            starRect.anchoredPosition = new Vector2(0f, -56f);
            starRect.sizeDelta = new Vector2(28f, 22f);
            _starFinialText = starGo.AddComponent<Text>();
            _starFinialText.font = thaiFont;
            _starFinialText.fontSize = 15;
            _starFinialText.fontStyle = FontStyle.Bold;
            _starFinialText.alignment = TextAnchor.MiddleCenter;
            _starFinialText.text = "✦";
            _starFinialText.raycastTarget = false;

            // 4. Live Turn Countdown Pill Badge
            GameObject badgeGo = new GameObject("TurnCountdownBadge");
            badgeGo.transform.SetParent(transform, false);
            RectTransform badgeRect = badgeGo.AddComponent<RectTransform>();
            badgeRect.anchorMin = new Vector2(0.5f, 0.5f);
            badgeRect.anchorMax = new Vector2(0.5f, 0.5f);
            badgeRect.pivot = new Vector2(0.5f, 0.5f);
            badgeRect.anchoredPosition = new Vector2(0f, -82f);
            badgeRect.sizeDelta = new Vector2(46f, 24f);
            _countdownBadgeBg = badgeGo.AddComponent<Image>();
            _countdownBadgeBg.sprite = FantasyUiArt.PillSprite;
            _countdownBadgeBg.type = Image.Type.Sliced;
            _countdownBadgeBg.raycastTarget = false;
            _countdownBadgeOutline = badgeGo.AddComponent<Outline>();
            _countdownBadgeOutline.effectDistance = new Vector2(1.2f, -1.2f);

            GameObject countTextGo = new GameObject("CountdownText");
            countTextGo.transform.SetParent(badgeRect, false);
            RectTransform ctRect = countTextGo.AddComponent<RectTransform>();
            ctRect.anchorMin = Vector2.zero;
            ctRect.anchorMax = Vector2.one;
            ctRect.offsetMin = Vector2.zero;
            ctRect.offsetMax = Vector2.zero;
            _countdownText = countTextGo.AddComponent<Text>();
            _countdownText.font = thaiFont;
            _countdownText.fontSize = 13;
            _countdownText.fontStyle = FontStyle.Bold;
            _countdownText.alignment = TextAnchor.MiddleCenter;
            _countdownText.raycastTarget = false;

            // 5. Thai Mode Label (กลางวัน / กลางคืน)
            if (modeLabel != null)
            {
                modeLabel.font = thaiFont;
                modeLabel.fontSize = 13;
                modeLabel.fontStyle = FontStyle.Bold;
                modeLabel.alignment = TextAnchor.MiddleCenter;
                modeLabel.raycastTarget = false;
                RectTransform lblRect = modeLabel.rectTransform;
                lblRect.anchorMin = new Vector2(0f, 0f);
                lblRect.anchorMax = new Vector2(1f, 0f);
                lblRect.pivot = new Vector2(0.5f, 0f);
                lblRect.anchoredPosition = new Vector2(0f, 16f);
                lblRect.sizeDelta = new Vector2(0f, 22f);
            }

            // Ensure top orb renders cleanly above spine
            if (indicatorOrb != null)
                indicatorOrb.SetAsLastSibling();

            // 6. Thai Tooltip Panel to the left of the capsule
            BuildTooltipPanel(thaiFont);
        }

        private void BuildTooltipPanel(Font font)
        {
            _tooltipPanel = new GameObject("DayNightTooltipPanel");
            _tooltipPanel.transform.SetParent(transform, false);
            RectTransform tipRect = _tooltipPanel.AddComponent<RectTransform>();
            tipRect.anchorMin = new Vector2(0f, 0.5f);
            tipRect.anchorMax = new Vector2(0f, 0.5f);
            tipRect.pivot = new Vector2(1f, 0.5f);
            tipRect.anchoredPosition = new Vector2(-14f, 0f);
            tipRect.sizeDelta = new Vector2(304f, 186f);

            _tooltipBg = _tooltipPanel.AddComponent<Image>();
            _tooltipBg.sprite = FantasyUiArt.PanelSprite;
            _tooltipBg.type = Image.Type.Sliced;
            _tooltipBg.color = new Color(0.07f, 0.05f, 0.10f, 0.96f);
            _tooltipBg.raycastTarget = false;

            _tooltipOutline = _tooltipPanel.AddComponent<Outline>();
            _tooltipOutline.effectColor = new Color(0.94f, 0.72f, 0.28f, 0.78f);
            _tooltipOutline.effectDistance = new Vector2(1.4f, -1.4f);

            // Header Phase Label
            GameObject headerGo = new GameObject("TooltipHeaderPhase");
            headerGo.transform.SetParent(tipRect, false);
            RectTransform hRect = headerGo.AddComponent<RectTransform>();
            hRect.anchorMin = new Vector2(0f, 1f);
            hRect.anchorMax = new Vector2(1f, 1f);
            hRect.pivot = new Vector2(0f, 1f);
            hRect.anchoredPosition = new Vector2(12f, -10f);
            hRect.sizeDelta = new Vector2(-116f, 24f);
            _tooltipPhaseText = headerGo.AddComponent<Text>();
            _tooltipPhaseText.font = font;
            _tooltipPhaseText.fontSize = 13;
            _tooltipPhaseText.fontStyle = FontStyle.Bold;
            _tooltipPhaseText.alignment = TextAnchor.MiddleLeft;
            _tooltipPhaseText.color = new Color(1.0f, 0.88f, 0.52f, 1f);
            _tooltipPhaseText.raycastTarget = false;

            // Header Turns Pill ("• อีก X/10 เทิร์น")
            GameObject turnsPillGo = new GameObject("TooltipTurnsPill");
            turnsPillGo.transform.SetParent(tipRect, false);
            RectTransform tpRect = turnsPillGo.AddComponent<RectTransform>();
            tpRect.anchorMin = new Vector2(1f, 1f);
            tpRect.anchorMax = new Vector2(1f, 1f);
            tpRect.pivot = new Vector2(1f, 1f);
            tpRect.anchoredPosition = new Vector2(-10f, -10f);
            tpRect.sizeDelta = new Vector2(98f, 22f);
            _tooltipTurnsBg = turnsPillGo.AddComponent<Image>();
            _tooltipTurnsBg.sprite = FantasyUiArt.PillSprite;
            _tooltipTurnsBg.type = Image.Type.Sliced;
            _tooltipTurnsBg.color = new Color(1f, 1f, 1f, 0.12f);
            _tooltipTurnsBg.raycastTarget = false;

            GameObject turnsTxtGo = new GameObject("Text");
            turnsTxtGo.transform.SetParent(tpRect, false);
            RectTransform ttRect = turnsTxtGo.AddComponent<RectTransform>();
            ttRect.anchorMin = Vector2.zero;
            ttRect.anchorMax = Vector2.one;
            ttRect.offsetMin = new Vector2(4f, 0f);
            ttRect.offsetMax = new Vector2(-4f, 0f);
            _tooltipTurnsText = turnsTxtGo.AddComponent<Text>();
            _tooltipTurnsText.font = font;
            _tooltipTurnsText.fontSize = 11;
            _tooltipTurnsText.fontStyle = FontStyle.Bold;
            _tooltipTurnsText.alignment = TextAnchor.MiddleCenter;
            _tooltipTurnsText.color = new Color(1.0f, 0.94f, 0.78f, 1f);
            _tooltipTurnsText.raycastTarget = false;

            // Subtle Header Divider
            GameObject divGo = new GameObject("TooltipDivider");
            divGo.transform.SetParent(tipRect, false);
            RectTransform dRect = divGo.AddComponent<RectTransform>();
            dRect.anchorMin = new Vector2(0f, 1f);
            dRect.anchorMax = new Vector2(1f, 1f);
            dRect.pivot = new Vector2(0.5f, 1f);
            dRect.anchoredPosition = new Vector2(0f, -38f);
            dRect.sizeDelta = new Vector2(-24f, 1f);
            Image divImg = divGo.AddComponent<Image>();
            divImg.color = new Color(1f, 1f, 1f, 0.14f);
            divImg.raycastTarget = false;

            // Countdown Narrative
            GameObject countDescGo = new GameObject("TooltipCountdown");
            countDescGo.transform.SetParent(tipRect, false);
            RectTransform cdRect = countDescGo.AddComponent<RectTransform>();
            cdRect.anchorMin = new Vector2(0f, 1f);
            cdRect.anchorMax = new Vector2(1f, 1f);
            cdRect.pivot = new Vector2(0.5f, 1f);
            cdRect.anchoredPosition = new Vector2(0f, -44f);
            cdRect.sizeDelta = new Vector2(-24f, 34f);
            _tooltipCountdownText = countDescGo.AddComponent<Text>();
            _tooltipCountdownText.font = font;
            _tooltipCountdownText.fontSize = 12;
            _tooltipCountdownText.alignment = TextAnchor.UpperLeft;
            _tooltipCountdownText.horizontalOverflow = HorizontalWrapMode.Wrap;
            _tooltipCountdownText.color = new Color(0.92f, 0.87f, 0.78f, 1f);
            _tooltipCountdownText.raycastTarget = false;

            // Rule Box
            GameObject ruleBoxGo = new GameObject("TooltipRuleBox");
            ruleBoxGo.transform.SetParent(tipRect, false);
            RectTransform rbRect = ruleBoxGo.AddComponent<RectTransform>();
            rbRect.anchorMin = new Vector2(0f, 0f);
            rbRect.anchorMax = new Vector2(1f, 0f);
            rbRect.pivot = new Vector2(0.5f, 0f);
            rbRect.anchoredPosition = new Vector2(0f, 10f);
            rbRect.sizeDelta = new Vector2(-22f, 92f);
            Image rbBg = ruleBoxGo.AddComponent<Image>();
            rbBg.sprite = FantasyUiArt.PanelSprite;
            rbBg.type = Image.Type.Sliced;
            rbBg.color = new Color(1f, 1f, 1f, 0.06f);
            rbBg.raycastTarget = false;
            Outline rbOutline = ruleBoxGo.AddComponent<Outline>();
            rbOutline.effectColor = new Color(1f, 1f, 1f, 0.14f);
            rbOutline.effectDistance = new Vector2(1f, -1f);

            GameObject ruleTitleGo = new GameObject("RuleTitle");
            ruleTitleGo.transform.SetParent(rbRect, false);
            RectTransform rtRect = ruleTitleGo.AddComponent<RectTransform>();
            rtRect.anchorMin = new Vector2(0f, 1f);
            rtRect.anchorMax = new Vector2(1f, 1f);
            rtRect.pivot = new Vector2(0.5f, 1f);
            rtRect.anchoredPosition = new Vector2(0f, -6f);
            rtRect.sizeDelta = new Vector2(-16f, 20f);
            _tooltipRuleTitleText = ruleTitleGo.AddComponent<Text>();
            _tooltipRuleTitleText.font = font;
            _tooltipRuleTitleText.fontSize = 11;
            _tooltipRuleTitleText.fontStyle = FontStyle.Bold;
            _tooltipRuleTitleText.alignment = TextAnchor.MiddleLeft;
            _tooltipRuleTitleText.color = new Color(0.64f, 0.92f, 1.0f, 1f);
            _tooltipRuleTitleText.text = "♦ กฎการสลับวัน/คืน & สถานะหลับ (Sleep)";
            _tooltipRuleTitleText.raycastTarget = false;

            GameObject ruleBodyGo = new GameObject("RuleBody");
            ruleBodyGo.transform.SetParent(rbRect, false);
            RectTransform rbdRect = ruleBodyGo.AddComponent<RectTransform>();
            rbdRect.anchorMin = new Vector2(0f, 0f);
            rbdRect.anchorMax = new Vector2(1f, 1f);
            rbdRect.offsetMin = new Vector2(8f, 6f);
            rbdRect.offsetMax = new Vector2(-8f, -26f);
            _tooltipRuleBodyText = ruleBodyGo.AddComponent<Text>();
            _tooltipRuleBodyText.font = font;
            _tooltipRuleBodyText.fontSize = 11;
            _tooltipRuleBodyText.alignment = TextAnchor.UpperLeft;
            _tooltipRuleBodyText.horizontalOverflow = HorizontalWrapMode.Wrap;
            _tooltipRuleBodyText.color = new Color(0.82f, 0.86f, 0.92f, 1f);
            _tooltipRuleBodyText.text = "ทุกๆ 10 เทิร์น สนามรบจะสลับระหว่างกลางวันและกลางคืน มอนสเตอร์บางใบอาจเข้าสู่สถานะหลับ (ไม่สามารถโจมตีหรือป้องกันได้ชั่วคราว) หรือปลุกพลังเฉพาะช่วงเวลานั้นๆ";
            _tooltipRuleBodyText.raycastTarget = false;

            _tooltipPanel.SetActive(false);
        }

        private void RefreshDialData()
        {
            if (!_hybridBuilt) return;

            bool isNight = _inLiveMatch ? _matchTimeIsNight : (_lastBlend >= 0.5f);
            int elapsed = _inLiveMatch ? Mathf.Clamp(_dayNightTurnsElapsed, 0, CycleTurns) : 0;
            int turnsLeft = Mathf.Clamp(CycleTurns - elapsed, 0, CycleTurns);
            bool isUrgent = _inLiveMatch && turnsLeft <= 2;
            float progress = elapsed / (float)CycleTurns;

            // Spine Track & Progress Fill
            if (_spineTrackImg != null)
            {
                _spineTrackImg.color = isNight
                    ? new Color(0.55f, 0.75f, 1.0f, 0.35f)
                    : new Color(0.95f, 0.78f, 0.34f, 0.38f);
            }
            if (_spineFillRect != null && _spineFillImg != null)
            {
                _spineFillRect.sizeDelta = new Vector2(0f, SpineHeight * progress);
                _spineFillImg.color = isNight
                    ? new Color(0.68f, 0.88f, 1.0f, 0.95f)
                    : new Color(1.0f, 0.82f, 0.28f, 0.95f);
            }

            // 5 Phase Beads (2 turns per bead)
            for (int i = 0; i < PhaseBeadCount; i++)
            {
                if (_beadRects[i] == null) continue;
                bool isElapsedBead = elapsed >= (i + 1) * 2;
                bool isCurrentBead = _inLiveMatch && !isElapsedBead && (elapsed / 2) == i;
                float size = isCurrentBead ? 16f : 12f;
                _beadRects[i].sizeDelta = new Vector2(size, size);

                if (!isNight)
                {
                    _beadBgImages[i].color = isCurrentBead
                        ? new Color(0.99f, 0.94f, 0.54f, 0.98f)
                        : (isElapsedBead
                            ? new Color(0.98f, 0.75f, 0.14f, 0.92f)
                            : new Color(0.11f, 0.08f, 0.05f, 0.82f));
                    _beadOutlines[i].effectColor = isCurrentBead
                        ? (isUrgent ? new Color(0.99f, 0.64f, 0.69f, 1f) : new Color(1.0f, 0.98f, 0.92f, 1f))
                        : (isElapsedBead ? new Color(0.99f, 0.90f, 0.54f, 1f) : new Color(0.83f, 0.66f, 0.31f, 0.85f));
                    _beadCoreImages[i].enabled = isCurrentBead;
                    if (isCurrentBead)
                        _beadCoreImages[i].color = isUrgent ? new Color(0.96f, 0.25f, 0.37f, 1f) : new Color(0.96f, 0.62f, 0.04f, 1f);
                }
                else
                {
                    _beadBgImages[i].color = isCurrentBead
                        ? new Color(0.94f, 0.98f, 1.0f, 1f)
                        : (isElapsedBead
                            ? new Color(0.58f, 0.78f, 0.99f, 0.92f)
                            : new Color(0.04f, 0.06f, 0.14f, 0.88f));
                    _beadOutlines[i].effectColor = isCurrentBead
                        ? (isUrgent ? new Color(0.99f, 0.64f, 0.69f, 1f) : new Color(0.73f, 0.90f, 0.99f, 1f))
                        : (isElapsedBead ? new Color(0.73f, 0.90f, 0.99f, 0.95f) : new Color(0.39f, 0.45f, 0.55f, 0.85f));
                    _beadCoreImages[i].enabled = isCurrentBead;
                    if (isCurrentBead)
                        _beadCoreImages[i].color = isUrgent ? new Color(0.96f, 0.25f, 0.37f, 1f) : new Color(0.22f, 0.74f, 0.97f, 1f);
                }
            }

            // Star Finial
            if (_starFinialText != null)
            {
                _starFinialText.text = "✦";
                _starFinialText.color = isNight
                    ? new Color(0.73f, 0.90f, 0.99f, 0.96f)
                    : new Color(0.99f, 0.83f, 0.30f, 0.98f);
            }

            // Countdown Badge (when not urgent-pulsing in Update)
            if (_countdownText != null)
                _countdownText.text = turnsLeft.ToString();

            if (!isUrgent && _countdownBadgeBg != null && _countdownBadgeOutline != null && _countdownText != null)
            {
                if (isNight)
                {
                    _countdownBadgeBg.color = new Color(0.05f, 0.09f, 0.20f, 0.85f);
                    _countdownBadgeOutline.effectColor = new Color(0.49f, 0.82f, 0.99f, 0.75f);
                    _countdownText.color = new Color(0.73f, 0.90f, 0.99f, 1f);
                }
                else
                {
                    _countdownBadgeBg.color = new Color(0.08f, 0.06f, 0.04f, 0.82f);
                    _countdownBadgeOutline.effectColor = new Color(0.96f, 0.75f, 0.28f, 0.75f);
                    _countdownText.color = new Color(0.99f, 0.90f, 0.54f, 1f);
                }
            }

            // Thai Mode Text
            if (modeLabel != null)
            {
                modeLabel.text = isNight ? "กลางคืน" : "กลางวัน";
                modeLabel.color = isNight
                    ? new Color(0.78f, 0.92f, 1.0f, 1f)
                    : new Color(0.99f, 0.90f, 0.62f, 1f);
            }

            // Thai Tooltip Content
            if (_tooltipPanel != null)
            {
                string currentPhase = isNight ? "กลางคืน (NIGHT)" : "กลางวัน (DAY)";
                string nextPhase = isNight ? "กลางวัน (DAY)" : "กลางคืน (NIGHT)";
                string prefixSym = isNight ? "★" : "✦";

                if (_tooltipPhaseText != null)
                {
                    _tooltipPhaseText.text = $"{prefixSym} ช่วงเวลา: {currentPhase}";
                    _tooltipPhaseText.color = isNight
                        ? new Color(0.68f, 0.90f, 1.0f, 1f)
                        : new Color(1.0f, 0.88f, 0.52f, 1f);
                }

                if (_tooltipTurnsText != null)
                    _tooltipTurnsText.text = $"• อีก {turnsLeft}/{CycleTurns} เทิร์น";

                if (_tooltipTurnsBg != null && _tooltipTurnsText != null)
                {
                    _tooltipTurnsBg.color = isUrgent
                        ? new Color(0.88f, 0.22f, 0.36f, 0.32f)
                        : new Color(1f, 1f, 1f, 0.12f);
                    _tooltipTurnsText.color = isUrgent
                        ? new Color(1.0f, 0.82f, 0.86f, 1f)
                        : new Color(1.0f, 0.94f, 0.78f, 1f);
                }

                if (_tooltipCountdownText != null)
                {
                    _tooltipCountdownText.text = turnsLeft <= 1
                        ? $"สิ้นสุดเทิร์นนี้จะเปลี่ยนเข้าสู่ช่วง {nextPhase}"
                        : $"อีก {turnsLeft} เทิร์น เวลาในอารีนาจะสลับเป็น {nextPhase}";
                }

                if (_tooltipOutline != null)
                {
                    _tooltipOutline.effectColor = isNight
                        ? new Color(0.45f, 0.76f, 0.98f, 0.78f)
                        : new Color(0.94f, 0.72f, 0.28f, 0.78f);
                }
            }
        }

        private void ApplyTooltipVisibility()
        {
            if (_tooltipPanel != null)
                _tooltipPanel.SetActive(_tooltipOpen);
        }

        private void HandleToggleClicked()
        {
            if (_inLiveMatch)
            {
                _tooltipOpen = !_tooltipOpen;
                ApplyTooltipVisibility();
                return;
            }

            if (dayNightController != null)
                dayNightController.ToggleDayNight();

            _tooltipOpen = !_tooltipOpen;
            ApplyTooltipVisibility();
        }
    }
}
