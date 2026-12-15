using System;
using System.Collections.Generic;
using ArcaneTavern.Cards;
using UnityEngine;
using UnityEngine.UI;

namespace ArcaneTavern.UI
{
    /// <summary>
    /// Pre-match connection & mode selection overlay supporting Bot (Normal/Hard, all preset decks)
    /// and Online PvP (Quick Match / Create 6-char Room / Join Room).
    /// </summary>
    public class QuickStartPanelUI : MonoBehaviour
    {
        private GameObject _panelRoot;
        private Text _connStatusText;
        private Text _connUrlText;
        private Button _reconnectBtn;

        private bool _isPvpMode;
        private string _aiDifficulty = "hard";
        private int _playerDeckIndex;
        private int _aiDeckIndex = -1; // -1 = Random
        private readonly List<EngineDeckPreset> _decks = new List<EngineDeckPreset>();

        private Button _tabBotBtn;
        private Image _tabBotBg;
        private Button _tabPvpBtn;
        private Image _tabPvpBg;

        private GameObject _botSection;
        private Button _diffNormalBtn;
        private Image _diffNormalBg;
        private Button _diffHardBtn;
        private Image _diffHardBg;
        private Text _playerDeckLabel;
        private Text _playerDeckDesc;
        private Text _aiDeckLabel;

        private GameObject _pvpSection;
        private InputField _roomCodeInput;
        private Text _pvpStatusText;

        private Button _startBotBtn;
        private Button _queueJoinBtn;
        private Button _createRoomBtn;
        private Button _joinRoomBtn;

        public event Action<string, string, string> OnStartBotMatch;
        public event Action<string> OnJoinQueue;
        public event Action<string> OnCreateRoom;
        public event Action<string, string> OnJoinRoom;
        public event Action OnReconnectClicked;

        [SerializeField] private Transform hudCanvasRoot;
        [SerializeField] private string defaultServerUrl = "ws://localhost:3001/ws";

        public void Configure(Transform canvasRoot, string wsUrl)
        {
            hudCanvasRoot = canvasRoot;
            if (!string.IsNullOrEmpty(wsUrl)) defaultServerUrl = wsUrl;
        }

        private void Awake()
        {
            EnsureBuilt();
        }

        public void EnsureBuilt()
        {
            if (_panelRoot != null || hudCanvasRoot == null) return;
            BuildUI(hudCanvasRoot, defaultServerUrl);
        }

        public void BuildUI(Transform hudCanvas, string defaultWsUrl)
        {
            Font font = ArenaFontProvider.GetFont();
            _decks.Clear();
            _decks.AddRange(StreamingCardCatalog.GetDecks());

            _playerDeckIndex = Math.Max(0, _decks.FindIndex(d => d.id == "white_deck"));
            int redIdx = _decks.FindIndex(d => d.id == "red_deck");
            _aiDeckIndex = redIdx >= 0 ? redIdx : -1;

            RectTransform backdrop = UiFactory.CreatePanel(
                hudCanvas, "QuickStartBackdrop",
                Vector2.zero, Vector2.one, new Vector2(0.5f, 0.5f),
                Vector2.zero, Vector2.zero,
                new Color(0.02f, 0.03f, 0.06f, 0.72f), null, true);
            _panelRoot = backdrop.gameObject;

            RectTransform card = UiFactory.CreatePanel(
                backdrop, "QuickStartModal",
                new Vector2(0.5f, 0.5f), new Vector2(0.5f, 0.5f), new Vector2(0.5f, 0.5f),
                Vector2.zero, new Vector2(680f, 520f),
                new Color(0.07f, 0.09f, 0.14f, 0.97f),
                new Color(0.90f, 0.74f, 0.34f, 0.95f), true);

            UiFactory.CreateFixedText(card, "Title", font, 28, FontStyle.Bold, TextAnchor.MiddleCenter,
                new Color(1f, 0.90f, 0.56f, 1f), "ARCANE TAVERN 3D", new Vector2(0.5f, 1f), new Vector2(0f, -32f), new Vector2(460f, 38f));
            UiFactory.CreateFixedText(card, "SubTitle", font, 14, FontStyle.Normal, TextAnchor.MiddleCenter,
                new Color(0.76f, 0.84f, 0.94f, 1f), $"เชื่อมต่อ Engine แท้ ({_decks.Count} เด็คพรีเซ็ต • 6-Step MTGA Turns)",
                new Vector2(0.5f, 1f), new Vector2(0f, -62f), new Vector2(540f, 22f));

            // Server connection status bar
            RectTransform srvBar = UiFactory.CreatePanel(card, "ServerStatusBar",
                new Vector2(0.5f, 1f), new Vector2(0.5f, 1f), new Vector2(0.5f, 1f),
                new Vector2(0f, -86f), new Vector2(616f, 38f),
                new Color(0.10f, 0.13f, 0.20f, 0.95f), new Color(0.4f, 0.52f, 0.68f, 0.6f), false);

            _connStatusText = UiFactory.CreateFixedText(srvBar, "Status", font, 14, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(1f, 0.82f, 0.34f, 1f), "● กำลังเชื่อมต่อ...", new Vector2(0f, 0.5f), new Vector2(12f, 0f), new Vector2(220f, 26f));
            _connUrlText = UiFactory.CreateFixedText(srvBar, "Url", font, 12, FontStyle.Normal, TextAnchor.MiddleCenter,
                new Color(0.72f, 0.80f, 0.90f, 1f), defaultWsUrl, new Vector2(0.5f, 0.5f), new Vector2(26f, 0f), new Vector2(230f, 24f));
            _reconnectBtn = UiFactory.CreateButton(srvBar, "ReconnectBtn", font, "เชื่อมต่อใหม่", 12,
                new Vector2(1f, 0.5f), new Vector2(-8f, 0f), new Vector2(106f, 28f),
                new Color(0.16f, 0.24f, 0.38f, 0.96f), Color.white, new Color(0.45f, 0.72f, 0.96f, 0.8f), out _, out _);
            _reconnectBtn.onClick.AddListener(() => OnReconnectClicked?.Invoke());

            // Mode Tabs
            _tabBotBtn = UiFactory.CreateButton(card, "TabBot", font, "เล่นกับ Bot (AI)", 15,
                new Vector2(0.5f, 1f), new Vector2(-156f, -138f), new Vector2(296f, 38f),
                new Color(0.84f, 0.62f, 0.16f, 0.98f), new Color(0.10f, 0.07f, 0.02f, 1f), null, out _tabBotBg, out _);
            _tabBotBtn.onClick.AddListener(() => SetMode(false));

            _tabPvpBtn = UiFactory.CreateButton(card, "TabPvp", font, "ออนไลน์ PvP (ห้อง 6 หลัก)", 15,
                new Vector2(0.5f, 1f), new Vector2(156f, -138f), new Vector2(296f, 38f),
                new Color(0.14f, 0.17f, 0.25f, 0.98f), new Color(0.86f, 0.90f, 0.96f, 1f), null, out _tabPvpBg, out _);
            _tabPvpBtn.onClick.AddListener(() => SetMode(true));

            // Player Deck Cycler (shared)
            RectTransform deckBox = UiFactory.CreatePanel(card, "PlayerDeckBox",
                new Vector2(0.5f, 1f), new Vector2(0.5f, 1f), new Vector2(0.5f, 1f),
                new Vector2(0f, -190f), new Vector2(616f, 94f),
                new Color(0.09f, 0.11f, 0.17f, 0.96f), new Color(0.55f, 0.62f, 0.78f, 0.55f), true);
            UiFactory.CreateFixedText(deckBox, "Lbl", font, 13, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(0.95f, 0.84f, 0.52f, 1f), "เลือกเด็คของคุณ:", new Vector2(0f, 1f), new Vector2(12f, -14f), new Vector2(160f, 20f));

            Button prevDeck = UiFactory.CreateButton(deckBox, "PrevDeck", font, "◀", 15,
                new Vector2(0f, 0.5f), new Vector2(12f, 0f), new Vector2(36f, 34f),
                new Color(0.18f, 0.22f, 0.32f, 0.96f), Color.white, null, out _, out _);
            prevDeck.onClick.AddListener(() => CyclePlayerDeck(-1));

            Button nextDeck = UiFactory.CreateButton(deckBox, "NextDeck", font, "▶", 15,
                new Vector2(1f, 0.5f), new Vector2(-12f, 0f), new Vector2(36f, 34f),
                new Color(0.18f, 0.22f, 0.32f, 0.96f), Color.white, null, out _, out _);
            nextDeck.onClick.AddListener(() => CyclePlayerDeck(1));

            _playerDeckLabel = UiFactory.CreateFixedText(deckBox, "DeckName", font, 17, FontStyle.Bold, TextAnchor.MiddleCenter,
                Color.white, "", new Vector2(0.5f, 0.5f), new Vector2(0f, 6f), new Vector2(510f, 28f));
            _playerDeckDesc = UiFactory.CreateFixedText(deckBox, "DeckDesc", font, 12, FontStyle.Normal, TextAnchor.MiddleCenter,
                new Color(0.76f, 0.84f, 0.94f, 0.95f), "", new Vector2(0.5f, 0f), new Vector2(0f, 18f), new Vector2(560f, 24f));

            // Bot Section
            RectTransform botRect = UiFactory.CreatePanel(card, "BotSection",
                new Vector2(0.5f, 0f), new Vector2(0.5f, 0f), new Vector2(0.5f, 0f),
                new Vector2(0f, 22f), new Vector2(616f, 198f),
                new Color(0.08f, 0.10f, 0.15f, 0.92f), new Color(0.45f, 0.52f, 0.64f, 0.45f), true);
            _botSection = botRect.gameObject;

            UiFactory.CreateFixedText(botRect, "AiDeckTitle", font, 13, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(1f, 0.72f, 0.48f, 1f), "เด็ค AI:", new Vector2(0f, 1f), new Vector2(12f, -24f), new Vector2(90f, 24f));

            Button prevAi = UiFactory.CreateButton(botRect, "PrevAi", font, "◀", 14,
                new Vector2(0f, 1f), new Vector2(88f, -10f), new Vector2(32f, 30f),
                new Color(0.18f, 0.22f, 0.32f, 0.96f), Color.white, null, out _, out _);
            prevAi.onClick.AddListener(() => CycleAiDeck(-1));

            Button nextAi = UiFactory.CreateButton(botRect, "NextAi", font, "▶", 14,
                new Vector2(1f, 1f), new Vector2(-12f, -10f), new Vector2(32f, 30f),
                new Color(0.18f, 0.22f, 0.32f, 0.96f), Color.white, null, out _, out _);
            nextAi.onClick.AddListener(() => CycleAiDeck(1));

            _aiDeckLabel = UiFactory.CreateFixedText(botRect, "AiDeckName", font, 15, FontStyle.Bold, TextAnchor.MiddleCenter,
                Color.white, "", new Vector2(0.5f, 1f), new Vector2(26f, -25f), new Vector2(430f, 26f));

            UiFactory.CreateFixedText(botRect, "DiffLbl", font, 13, FontStyle.Bold, TextAnchor.MiddleLeft,
                new Color(0.86f, 0.88f, 0.94f, 1f), "ระดับ AI:", new Vector2(0f, 0.5f), new Vector2(12f, 4f), new Vector2(90f, 24f));

            _diffNormalBtn = UiFactory.CreateButton(botRect, "DiffNormal", font, "Normal", 14,
                new Vector2(0f, 0.5f), new Vector2(108f, 4f), new Vector2(120f, 34f),
                new Color(0.16f, 0.18f, 0.26f, 0.96f), Color.white, null, out _diffNormalBg, out _);
            _diffNormalBtn.onClick.AddListener(() => SetDifficulty("normal"));

            _diffHardBtn = UiFactory.CreateButton(botRect, "DiffHard", font, "Hard (ท้าทาย)", 14,
                new Vector2(0f, 0.5f), new Vector2(240f, 4f), new Vector2(140f, 34f),
                new Color(0.70f, 0.24f, 0.20f, 0.98f), Color.white, null, out _diffHardBg, out _);
            _diffHardBtn.onClick.AddListener(() => SetDifficulty("hard"));

            _startBotBtn = UiFactory.CreateButton(botRect, "StartBotBtn", font, "⚔ เริ่มการประลอง (Bot)", 18,
                new Vector2(0.5f, 0f), new Vector2(0f, 14f), new Vector2(320f, 50f),
                new Color(0.86f, 0.64f, 0.18f, 0.98f), new Color(0.10f, 0.07f, 0.02f, 1f),
                new Color(1f, 0.92f, 0.58f, 1f), out _, out _);
            _startBotBtn.onClick.AddListener(() =>
            {
                string pDeck = _decks.Count > 0 ? _decks[_playerDeckIndex].id : "white_deck";
                string aDeck = _aiDeckIndex >= 0 && _aiDeckIndex < _decks.Count ? _decks[_aiDeckIndex].id : "random";
                OnStartBotMatch?.Invoke(pDeck, aDeck, _aiDifficulty);
            });

            // PvP Section
            RectTransform pvpRect = UiFactory.CreatePanel(card, "PvpSection",
                new Vector2(0.5f, 0f), new Vector2(0.5f, 0f), new Vector2(0.5f, 0f),
                new Vector2(0f, 22f), new Vector2(616f, 198f),
                new Color(0.08f, 0.10f, 0.15f, 0.92f), new Color(0.45f, 0.52f, 0.64f, 0.45f), true);
            _pvpSection = pvpRect.gameObject;

            _queueJoinBtn = UiFactory.CreateButton(pvpRect, "QueueJoinBtn", font, "⚡ จับคู่อัตโนมัติ (Quick Match)", 15,
                new Vector2(0.5f, 1f), new Vector2(-148f, -18f), new Vector2(280f, 44f),
                new Color(0.18f, 0.52f, 0.78f, 0.98f), Color.white, new Color(0.5f, 0.85f, 1f, 0.9f), out _, out _);
            _queueJoinBtn.onClick.AddListener(() => OnJoinQueue?.Invoke(GetSelectedPlayerDeckId()));

            _createRoomBtn = UiFactory.CreateButton(pvpRect, "CreateRoomBtn", font, "🔑 สร้างห้อง 6 หลัก", 15,
                new Vector2(0.5f, 1f), new Vector2(148f, -18f), new Vector2(280f, 44f),
                new Color(0.76f, 0.56f, 0.16f, 0.98f), new Color(0.10f, 0.07f, 0.02f, 1f), new Color(1f, 0.9f, 0.5f, 0.9f), out _, out _);
            _createRoomBtn.onClick.AddListener(() => OnCreateRoom?.Invoke(GetSelectedPlayerDeckId()));

            RectTransform inputRect = UiFactory.CreatePanel(pvpRect, "RoomCodeInput",
                new Vector2(0.5f, 0.5f), new Vector2(0.5f, 0.5f), new Vector2(0.5f, 0.5f),
                new Vector2(-78f, -4f), new Vector2(240f, 38f),
                new Color(0.05f, 0.06f, 0.10f, 0.98f), new Color(0.6f, 0.65f, 0.78f, 0.7f), true);
            _roomCodeInput = inputRect.gameObject.AddComponent<InputField>();
            Text inpTxt = UiFactory.CreateText(inputRect, "Text", font, 16, FontStyle.Bold, TextAnchor.MiddleCenter,
                Color.white, "", Vector2.zero, Vector2.one, new Vector2(6f, 2f), new Vector2(-6f, -2f));
            Text placeholder = UiFactory.CreateText(inputRect, "Placeholder", font, 13, FontStyle.Italic, TextAnchor.MiddleCenter,
                new Color(0.55f, 0.60f, 0.68f, 0.8f), "ใส่รหัสห้อง 6 หลัก...", Vector2.zero, Vector2.one, new Vector2(6f, 2f), new Vector2(-6f, -2f));
            _roomCodeInput.textComponent = inpTxt;
            _roomCodeInput.placeholder = placeholder;
            _roomCodeInput.characterLimit = 6;

            _joinRoomBtn = UiFactory.CreateButton(pvpRect, "JoinRoomBtn", font, "เข้าห้อง", 15,
                new Vector2(0.5f, 0.5f), new Vector2(124f, -4f), new Vector2(130f, 38f),
                new Color(0.18f, 0.58f, 0.38f, 0.98f), Color.white, null, out _, out _);
            _joinRoomBtn.onClick.AddListener(() => OnJoinRoom?.Invoke(_roomCodeInput.text.Trim().ToUpperInvariant(), GetSelectedPlayerDeckId()));

            _pvpStatusText = UiFactory.CreateFixedText(pvpRect, "PvpStatus", font, 14, FontStyle.Bold, TextAnchor.MiddleCenter,
                new Color(1f, 0.88f, 0.54f, 1f), "", new Vector2(0.5f, 0f), new Vector2(0f, 26f), new Vector2(560f, 30f));

            RefreshDeckLabels();
            SetMode(false);
            SetDifficulty("hard");
            SetConnectionStatus(false, "กำลังเชื่อมต่อไปยัง Node.js Server...");
        }

        public string GetSelectedPlayerDeckId() => _decks.Count > 0 ? _decks[_playerDeckIndex].id : "white_deck";

        public void Show() { if (_panelRoot != null) _panelRoot.SetActive(true); }
        public void Hide() { if (_panelRoot != null) _panelRoot.SetActive(false); }

        public void SetConnectionStatus(bool connected, string message)
        {
            if (_connStatusText != null)
            {
                _connStatusText.text = connected ? "● เชื่อมต่อ Server แล้ว" : $"○ {message}";
                _connStatusText.color = connected ? new Color(0.38f, 0.96f, 0.56f, 1f) : new Color(1f, 0.72f, 0.34f, 1f);
            }
            if (_startBotBtn != null) _startBotBtn.interactable = connected;
            if (_queueJoinBtn != null) _queueJoinBtn.interactable = connected;
            if (_createRoomBtn != null) _createRoomBtn.interactable = connected;
            if (_joinRoomBtn != null) _joinRoomBtn.interactable = connected;
        }

        public void SetPvpStatus(string text)
        {
            if (_pvpStatusText != null) _pvpStatusText.text = text;
        }

        private void SetMode(bool pvp)
        {
            _isPvpMode = pvp;
            if (_botSection != null) _botSection.SetActive(!pvp);
            if (_pvpSection != null) _pvpSection.SetActive(pvp);
            if (_tabBotBg != null) _tabBotBg.color = !pvp ? new Color(0.84f, 0.62f, 0.16f, 0.98f) : new Color(0.14f, 0.17f, 0.25f, 0.98f);
            if (_tabPvpBg != null) _tabPvpBg.color = pvp ? new Color(0.22f, 0.54f, 0.84f, 0.98f) : new Color(0.14f, 0.17f, 0.25f, 0.98f);
        }

        private void SetDifficulty(string diff)
        {
            _aiDifficulty = diff;
            if (_diffNormalBg != null) _diffNormalBg.color = diff == "normal" ? new Color(0.22f, 0.54f, 0.42f, 0.98f) : new Color(0.16f, 0.18f, 0.26f, 0.96f);
            if (_diffHardBg != null) _diffHardBg.color = diff == "hard" ? new Color(0.74f, 0.24f, 0.20f, 0.98f) : new Color(0.16f, 0.18f, 0.26f, 0.96f);
        }

        private void CyclePlayerDeck(int delta)
        {
            if (_decks.Count == 0) return;
            _playerDeckIndex = (_playerDeckIndex + delta + _decks.Count) % _decks.Count;
            RefreshDeckLabels();
        }

        private void CycleAiDeck(int delta)
        {
            if (_decks.Count == 0) return;
            int total = _decks.Count + 1;
            int mapped = (_aiDeckIndex + 1 + delta + total) % total;
            _aiDeckIndex = mapped - 1;
            RefreshDeckLabels();
        }

        private void RefreshDeckLabels()
        {
            if (_decks.Count == 0)
            {
                if (_playerDeckLabel != null) _playerDeckLabel.text = "White Deck (Fallback)";
                if (_aiDeckLabel != null) _aiDeckLabel.text = "สุ่ม (Random)";
                return;
            }

            EngineDeckPreset p = _decks[_playerDeckIndex];
            if (_playerDeckLabel != null)
                _playerDeckLabel.text = $"{p.name} ({string.Join("/", p.colors)})";
            if (_playerDeckDesc != null)
                _playerDeckDesc.text = p.description;

            if (_aiDeckLabel != null)
            {
                if (_aiDeckIndex < 0 || _aiDeckIndex >= _decks.Count)
                    _aiDeckLabel.text = "🎲 สุ่มจากทุกเด็ค (Random)";
                else
                {
                    EngineDeckPreset a = _decks[_aiDeckIndex];
                    _aiDeckLabel.text = $"{a.name} ({string.Join("/", a.colors)})";
                }
            }
        }
    }
}
