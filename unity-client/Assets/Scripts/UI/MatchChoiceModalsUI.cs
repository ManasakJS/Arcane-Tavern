using System;
using System.Collections.Generic;
using ArcaneTavern.Cards;
using ArcaneTavern.Net;
using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.UI;

namespace ArcaneTavern.UI
{
    public class MatchRecapEntry
    {
        public string id;
        public int turn;
        public string kind; // "damage" | "heal" | "removal"
        public string side; // "player" | "ai"
        public string heroSide;
        public int amount;
        public string cardId;
    }

    public class TurningPointHighlight
    {
        public int turn;
        public int playerHeroDmg;
        public int aiHeroDmg;
        public int playerHeroHeal;
        public int aiHeroHeal;
        public int playerRemoved;
        public int aiRemoved;
        public List<string> cardIds = new List<string>();
        public float score;
    }

    public class CardLeaderEntry
    {
        public string kind; // "damage" | "heal"
        public string side; // "player" | "ai"
        public string cardId;
        public int amount;
    }

    public class MatchRecapSummary
    {
        public List<TurningPointHighlight> highlights = new List<TurningPointHighlight>();
        public List<CardLeaderEntry> leaders = new List<CardLeaderEntry>();
    }

    /// <summary>
    /// Hosts all core and card-specific Arcane Tavern choice modals:
    /// MulliganModal, GraveyardModal, CastModePickerModal, XCostPickerModal,
    /// MultiTargetPickerModal, Ember/Time Cast Modals, BoardKeepChoiceModal, DrawHandChoiceModal, and GameOverModal.
    /// </summary>
    public class MatchChoiceModalsUI : MonoBehaviour
    {
        private GameObject _backdrop;
        private RectTransform _modalCard;
        private Text _titleText;
        private Text _subtitleText;
        private RectTransform _contentArea;
        private RectTransform _footerArea;

        private readonly List<GameObject> _spawnedItems = new List<GameObject>();
        private string _activeModalKind = string.Empty;

        public bool IsOpen => _backdrop != null && _backdrop.activeSelf;
        public string ActiveModalKind => _activeModalKind;

        public event Action<List<string>> OnMulliganConfirmed;
        public event Action<List<string>> OnBoardKeepConfirmed;
        public event Action<string, List<string>> OnDrawHandConfirmed;
        public event Action<string, bool> OnModalCardHovered;
        public event Action OnRematchClicked;
        public event Action OnLeaveMatchClicked;

        [SerializeField] private Transform hudCanvasRoot;

        public void Configure(Transform canvasRoot)
        {
            hudCanvasRoot = canvasRoot;
        }

        private void Awake()
        {
            EnsureBuilt();
        }

        public void EnsureBuilt()
        {
            if (_backdrop != null || hudCanvasRoot == null) return;
            BuildUI(hudCanvasRoot);
        }

        public void BuildUI(Transform hudCanvas)
        {
            Font font = ArenaFontProvider.GetFont();

            RectTransform bd = UiFactory.CreatePanel(
                hudCanvas, "ChoiceModalsBackdrop",
                Vector2.zero, Vector2.one, new Vector2(0.5f, 0.5f),
                Vector2.zero, Vector2.zero,
                new Color(0.02f, 0.03f, 0.06f, 0.78f), null, true);
            _backdrop = bd.gameObject;

            _modalCard = UiFactory.CreatePanel(
                bd, "ChoiceModalCard",
                new Vector2(0.5f, 0.5f), new Vector2(0.5f, 0.5f), new Vector2(0.5f, 0.5f),
                Vector2.zero, new Vector2(880f, 520f),
                new Color(0.07f, 0.09f, 0.14f, 0.97f),
                new Color(0.92f, 0.76f, 0.34f, 0.95f), true);

            _titleText = UiFactory.CreateFixedText(_modalCard, "Title", font, 24, FontStyle.Bold, TextAnchor.MiddleCenter,
                new Color(1f, 0.90f, 0.56f, 1f), "", new Vector2(0.5f, 1f), new Vector2(0f, -26f), new Vector2(780f, 34f));

            _subtitleText = UiFactory.CreateFixedText(_modalCard, "Subtitle", font, 14, FontStyle.Normal, TextAnchor.MiddleCenter,
                new Color(0.80f, 0.86f, 0.94f, 1f), "", new Vector2(0.5f, 1f), new Vector2(0f, -58f), new Vector2(800f, 24f));

            _contentArea = UiFactory.CreatePanel(_modalCard, "ContentArea",
                new Vector2(0.04f, 0.16f), new Vector2(0.96f, 0.82f), new Vector2(0.5f, 0.5f),
                Vector2.zero, Vector2.zero, new Color(0f, 0f, 0f, 0f), null, false);

            _footerArea = UiFactory.CreatePanel(_modalCard, "FooterArea",
                new Vector2(0.04f, 0.02f), new Vector2(0.96f, 0.15f), new Vector2(0.5f, 0.5f),
                Vector2.zero, Vector2.zero, new Color(0f, 0f, 0f, 0f), null, false);

            Hide();
        }

        public void Hide()
        {
            ClearItems();
            _activeModalKind = string.Empty;
            if (_backdrop != null) _backdrop.SetActive(false);
            OnModalCardHovered?.Invoke(string.Empty, false);
        }

        private void ClearItems()
        {
            for (int i = 0; i < _spawnedItems.Count; i++)
            {
                if (_spawnedItems[i] != null) Destroy(_spawnedItems[i]);
            }
            _spawnedItems.Clear();
            if (_activeModalKind == "GAME_OVER")
            {
                _subtitleText.rectTransform.anchoredPosition = new Vector2(0,-58);
                _contentArea.anchorMax = new Vector2(.96f,.82f);
            }
        }

        private void OpenModal(string kind, string title, string subtitle, float width = 880f, float height = 520f)
        {
            ClearItems();
            _activeModalKind = kind;
            if (_backdrop != null)
            {
                _backdrop.SetActive(true);
                _backdrop.transform.SetAsLastSibling();
            }
            if (_modalCard != null) _modalCard.sizeDelta = new Vector2(width, height);
            if (_titleText != null)
            {
                _titleText.gameObject.SetActive(kind != "GAME_OVER");
                _titleText.text = title;
            }
            if (_subtitleText != null) _subtitleText.text = subtitle;
        }

        public void ShowMulligan(List<ServerCardInstance> handCards)
        {
            OpenModal("MULLIGAN", "เลือกการ์ดเริ่มต้น (Mulligan)", "คลิกการ์ดที่ต้องการสับเปลี่ยนเข้าเด็ค แล้วกดยืนยัน", 920f, 470f);
            Font font = ArenaFontProvider.GetFont();
            var selectedReplace = new HashSet<string>();

            float cardW = 152f, gap = 16f;
            int count = handCards != null ? handCards.Count : 0;
            float startX = -((count - 1) * (cardW + gap)) * 0.5f;

            for (int i = 0; i < count; i++)
            {
                ServerCardInstance card = handCards[i];
                float x = startX + i * (cardW + gap);
                Button btn = CreateVisualCardPickItem(_contentArea, card.cardId, new Vector2(x, 0f), cardW, 224f, out Image highlightRim, out Text tagTxt);
                tagTxt.text = "";
                highlightRim.enabled = false;

                string iid = card.instanceId;
                btn.onClick.AddListener(() =>
                {
                    if (selectedReplace.Contains(iid))
                    {
                        selectedReplace.Remove(iid);
                        highlightRim.enabled = false;
                        tagTxt.text = "";
                    }
                    else
                    {
                        selectedReplace.Add(iid);
                        highlightRim.enabled = true;
                        highlightRim.color = new Color(1f, 0.38f, 0.28f, 0.95f);
                        tagTxt.text = "เปลี่ยน";
                    }
                });
            }

            Button confirm = UiFactory.CreateButton(_footerArea, "ConfirmMulliganBtn", font, "ยืนยันมือเริ่มต้น", 18,
                new Vector2(0.5f, 0.5f), Vector2.zero, new Vector2(240f, 48f),
                new Color(0.84f, 0.62f, 0.16f, 0.98f), new Color(0.10f, 0.07f, 0.02f, 1f),
                new Color(1f, 0.90f, 0.54f, 1f), out _, out _);
            _spawnedItems.Add(confirm.gameObject);
            confirm.onClick.AddListener(() =>
            {
                var list = new List<string>(selectedReplace);
                Hide();
                OnMulliganConfirmed?.Invoke(list);
            });
        }

        public void ShowGraveyard(string title, List<ServerCardInstance> cards)
        {
            OpenModal("GRAVEYARD", title, $"จำนวนทั้งหมด {cards?.Count ?? 0} ใบ", 940f, 560f);
            Font font = ArenaFontProvider.GetFont();

            int count = cards != null ? cards.Count : 0;
            if (count > 0)
            {
                RectTransform gridHost = CreateGridHost(_contentArea, "GraveyardGridHost", 4f);
                LayoutCardGrid(gridHost, count, 108f, 152f, 12f, 12f, out Vector2[] positions, out RectTransform container);
                for (int i = 0; i < count; i++)
                {
                    ServerCardInstance item = cards[count - 1 - i];
                    if (item == null) continue;
                    CreateVisualCardPickItem(container, item.cardId, positions[i], 108f, 152f, out Image rim, out Text tag);
                    rim.enabled = false;
                    tag.text = "";
                }
            }

            Button closeBtn = UiFactory.CreateButton(_footerArea, "CloseGraveBtn", font, "ปิดหน้าต่าง", 16,
                new Vector2(0.5f, 0.5f), Vector2.zero, new Vector2(180f, 44f),
                new Color(0.24f, 0.26f, 0.34f, 0.98f), Color.white, null, out _, out _);
            _spawnedItems.Add(closeBtn.gameObject);
            closeBtn.onClick.AddListener(Hide);
        }

        public void ShowCastModes(string cardTitle, List<CastModeOptionDto> modes, Action<string> onPick, Action onCancel)
        {
            OpenModal("CAST_MODE", cardTitle, "เลือกโหมดการร่ายเวท", 480f, 360f);
            Font font = ArenaFontProvider.GetFont();

            for (int i = 0; i < modes.Count; i++)
            {
                CastModeOptionDto m = modes[i];
                string label = $"ลบสถานะ {m.status} ({m.amount})";
                Button b = UiFactory.CreateButton(_contentArea, $"Mode_{i}", font, label, 16,
                    new Vector2(0.5f, 1f), new Vector2(0f, -24f - i * 52f), new Vector2(340f, 42f),
                    new Color(0.84f, 0.62f, 0.18f, 0.98f), new Color(0.10f, 0.07f, 0.02f, 1f), null, out _, out _);
                _spawnedItems.Add(b.gameObject);
                string statusVal = m.status;
                b.onClick.AddListener(() => { Hide(); onPick?.Invoke(statusVal); });
            }

            Button cancel = UiFactory.CreateButton(_footerArea, "CancelBtn", font, "ยกเลิก", 15,
                new Vector2(0.5f, 0.5f), Vector2.zero, new Vector2(150f, 40f),
                new Color(0.24f, 0.26f, 0.34f, 0.98f), Color.white, null, out _, out _);
            _spawnedItems.Add(cancel.gameObject);
            cancel.onClick.AddListener(() => { Hide(); onCancel?.Invoke(); });
        }

        public void ShowPaymentModes(string title, List<AbilityPaymentOptionDto> options, Action<string> onSelected, Action onCancel)
        {
            OpenModal("PAYMENT_MODE", title, ArcaneLocale.T("เลือกรูปแบบการจ่ายค่าใช้งานสกิล", "Choose an ability payment option"), 560f, 340f);
            Font font = ArenaFontProvider.GetFont();

            int count = options != null ? options.Count : 0;
            bool en = ArcaneLocale.IsEnglish;
            for (int i = 0; i < count; i++)
            {
                AbilityPaymentOptionDto opt = options[i];
                if (opt == null) continue;
                string label = en && !string.IsNullOrEmpty(opt.labelEn)
                    ? opt.labelEn
                    : (!string.IsNullOrEmpty(opt.labelTh) ? opt.labelTh : FormatPaymentModeLabel(opt.mode));
                Color bgCol = !opt.valid
                    ? new Color(0.20f, 0.20f, 0.24f, 0.85f)
                    : (opt.mode == "MAX_MANA" ? new Color(0.56f, 0.20f, 0.44f, 0.98f) : new Color(0.18f, 0.46f, 0.72f, 0.98f));
                Color rimCol = !opt.valid
                    ? new Color(0.45f, 0.48f, 0.54f, 0.55f)
                    : (opt.mode == "MAX_MANA" ? new Color(1f, 0.62f, 0.86f, 0.95f) : new Color(0.56f, 0.88f, 1f, 0.95f));

                Button b = UiFactory.CreateButton(_contentArea, $"PayMode_{i}", font, label, 14,
                    new Vector2(0.5f, 1f), new Vector2(0f, -24f - i * 58f), new Vector2(460f, 46f),
                    bgCol, opt.valid ? Color.white : new Color(0.65f, 0.68f, 0.74f, 0.8f), rimCol, out _, out _);
                b.interactable = opt.valid;
                _spawnedItems.Add(b.gameObject);
                string captured = opt.mode;
                b.onClick.AddListener(() => { Hide(); onSelected?.Invoke(captured); });
            }

            Button cancel = UiFactory.CreateButton(_footerArea, "CancelPayModeBtn", font, ArcaneLocale.T("ยกเลิก", "Cancel"), 15,
                new Vector2(0.5f, 0.5f), Vector2.zero, new Vector2(150f, 40f),
                new Color(0.24f, 0.26f, 0.34f, 0.98f), Color.white, null, out _, out _);
            _spawnedItems.Add(cancel.gameObject);
            cancel.onClick.AddListener(() => { Hide(); onCancel?.Invoke(); });
        }

        public void ShowPaymentModes(string title, List<string> paymentModes, Action<string> onSelected, Action onCancel)
        {
            var list = new List<AbilityPaymentOptionDto>();
            if (paymentModes != null)
            {
                for (int i = 0; i < paymentModes.Count; i++)
                    list.Add(new AbilityPaymentOptionDto { mode = paymentModes[i], labelTh = FormatPaymentModeLabel(paymentModes[i]), labelEn = FormatPaymentModeLabel(paymentModes[i]), valid = true });
            }
            ShowPaymentModes(title, list, onSelected, onCancel);
        }

        public void ShowFrostAvatarPicker(string cardTitle, List<int> validOptions, Action<int> onConfirm, Action onCancel)
        {
            OpenModal("FROST_AVATAR", cardTitle, ArcaneLocale.T("เลือกร่างจำแลงน้ำและหยดน้ำที่ใช้", "Choose Water Avatars and Drops"), 580f, 410f);
            Font font = ArenaFontProvider.GetFont();

            var optionSet = new HashSet<int>(validOptions ?? new List<int>());
            var counts = new List<int>();
            foreach (int x in optionSet)
            {
                int cnt = Mathf.CeilToInt(x / 6f);
                if (!counts.Contains(cnt)) counts.Add(cnt);
            }
            counts.Sort();

            int chosenCount = counts.Count > 0 ? counts[0] : 1;
            int chosenDrops = 1;

            UiFactory.CreateFixedText(_contentArea, "CountLbl", font, 14, FontStyle.Bold, TextAnchor.MiddleCenter,
                new Color(0.84f, 0.94f, 1f, 1f), ArcaneLocale.T("จำนวนร่าง · มานาฟ้าสูงสุดที่เสีย:", "Avatars · Max Blue Mana lost:"),
                new Vector2(0.5f, 1f), new Vector2(0f, -20f), new Vector2(480f, 24f));

            UiFactory.CreateFixedText(_contentArea, "DropsLbl", font, 14, FontStyle.Bold, TextAnchor.MiddleCenter,
                new Color(0.84f, 0.94f, 1f, 1f), ArcaneLocale.T("หยดน้ำที่ใช้ · HP ของแต่ละร่าง (ATK 4):", "Drops spent · HP per Avatar (ATK 4):"),
                new Vector2(0.5f, 1f), new Vector2(0f, -124f), new Vector2(480f, 24f));

            var countVisuals = new List<(int cnt, Button btn, Image bg)>();
            var dropVisuals = new List<(int drops, Button btn, Image bg)>();

            Button confirm = UiFactory.CreateButton(_footerArea, "ConfirmAvatar", font, ArcaneLocale.T("ยืนยันอัญเชิญ", "Confirm Summon"), 16,
                new Vector2(0.5f, 0.5f), new Vector2(-92f, 0f), new Vector2(180f, 42f),
                new Color(0.18f, 0.62f, 0.88f, 0.98f), Color.white, new Color(0.62f, 0.92f, 1f, 1f), out _, out _);
            _spawnedItems.Add(confirm.gameObject);

            Button cancel = UiFactory.CreateButton(_footerArea, "CancelAvatar", font, ArcaneLocale.T("ยกเลิก", "Cancel"), 15,
                new Vector2(0.5f, 0.5f), new Vector2(96f, 0f), new Vector2(140f, 42f),
                new Color(0.24f, 0.26f, 0.34f, 0.98f), Color.white, null, out _, out _);
            _spawnedItems.Add(cancel.gameObject);
            cancel.onClick.AddListener(() => { Hide(); onCancel?.Invoke(); });

            void Refresh()
            {
                int firstValidDrop = -1;
                for (int d = 1; d <= 6; d++)
                {
                    if (optionSet.Contains((chosenCount - 1) * 6 + d)) { firstValidDrop = d; break; }
                }
                if (!optionSet.Contains((chosenCount - 1) * 6 + chosenDrops) && firstValidDrop > 0)
                    chosenDrops = firstValidDrop;

                for (int i = 0; i < countVisuals.Count; i++)
                {
                    bool sel = countVisuals[i].cnt == chosenCount;
                    countVisuals[i].bg.color = sel ? new Color(0.16f, 0.52f, 0.78f, 0.98f) : new Color(0.14f, 0.18f, 0.28f, 0.94f);
                }
                for (int i = 0; i < dropVisuals.Count; i++)
                {
                    int d = dropVisuals[i].drops;
                    bool legal = optionSet.Contains((chosenCount - 1) * 6 + d);
                    dropVisuals[i].btn.interactable = legal;
                    bool sel = legal && d == chosenDrops;
                    dropVisuals[i].bg.color = !legal
                        ? new Color(0.14f, 0.14f, 0.18f, 0.55f)
                        : (sel ? new Color(0.16f, 0.58f, 0.84f, 0.98f) : new Color(0.14f, 0.18f, 0.28f, 0.94f));
                }
                int encoded = (chosenCount - 1) * 6 + chosenDrops;
                confirm.interactable = optionSet.Contains(encoded);
            }

            for (int c = 1; c <= 3; c++)
            {
                float x = (c - 2) * 164f;
                bool hasAny = counts.Contains(c);
                Button cb = UiFactory.CreateButton(_contentArea, $"AvCnt_{c}", font,
                    ArcaneLocale.T($"{c} ร่าง (-{4 * c} Max ฟ้า)", $"{c} Avatars (-{4 * c} Max)"), 13,
                    new Vector2(0.5f, 1f), new Vector2(x, -68f), new Vector2(150f, 44f),
                    new Color(0.14f, 0.18f, 0.28f, 0.94f), hasAny ? Color.white : new Color(0.5f, 0.55f, 0.6f, 0.6f),
                    new Color(0.45f, 0.82f, 1f, 0.85f), out Image cBg, out _);
                cb.interactable = hasAny;
                _spawnedItems.Add(cb.gameObject);
                countVisuals.Add((c, cb, cBg));
                int capC = c;
                cb.onClick.AddListener(() => { chosenCount = capC; Refresh(); });
            }

            for (int d = 1; d <= 6; d++)
            {
                float x = (d - 3.5f) * 78f;
                Button db = UiFactory.CreateButton(_contentArea, $"AvDrop_{d}", font, $"{d} HP", 14,
                    new Vector2(0.5f, 1f), new Vector2(x, -172f), new Vector2(68f, 46f),
                    new Color(0.14f, 0.18f, 0.28f, 0.94f), Color.white, new Color(0.45f, 0.82f, 1f, 0.85f), out Image dBg, out _);
                _spawnedItems.Add(db.gameObject);
                dropVisuals.Add((d, db, dBg));
                int capD = d;
                db.onClick.AddListener(() => { chosenDrops = capD; Refresh(); });
            }

            Refresh();
            confirm.onClick.AddListener(() =>
            {
                int encoded = (chosenCount - 1) * 6 + chosenDrops;
                Hide();
                onConfirm?.Invoke(encoded);
            });
        }

        public void ShowLeviathanPicker(string cardTitle, List<LeviathanOptionDto> options, Action<int> onConfirm, Action onCancel)
        {
            OpenModal("LEVIATHAN", cardTitle, ArcaneLocale.T("เลือกเวทเลวีอาธาน 2 จาก 4 รายการ", "Choose two different Leviathan spells"), 820f, 470f);
            Font font = ArenaFontProvider.GetFont();
            int mask = 0;
            var cardVisuals = new List<(int bit, Image rim, Text tag)>();

            Button confirm = UiFactory.CreateButton(_footerArea, "ConfirmLev", font, ArcaneLocale.T("ยืนยันคอมโบ (0/2)", "Confirm (0/2)"), 16,
                new Vector2(0.5f, 0.5f), new Vector2(-94f, 0f), new Vector2(190f, 44f),
                new Color(0.18f, 0.62f, 0.88f, 0.98f), Color.white, new Color(0.62f, 0.92f, 1f, 1f), out _, out Text confirmLbl);
            _spawnedItems.Add(confirm.gameObject);

            Button cancel = UiFactory.CreateButton(_footerArea, "CancelLev", font, ArcaneLocale.T("ยกเลิก", "Cancel"), 15,
                new Vector2(0.5f, 0.5f), new Vector2(96f, 0f), new Vector2(140f, 44f),
                new Color(0.24f, 0.26f, 0.34f, 0.98f), Color.white, null, out _, out _);
            _spawnedItems.Add(cancel.gameObject);
            cancel.onClick.AddListener(() => { Hide(); onCancel?.Invoke(); });

            int BitCount(int v)
            {
                int c = 0;
                for (int b = 0; b < 4; b++) if ((v & (1 << b)) != 0) c++;
                return c;
            }

            void Refresh()
            {
                int cnt = BitCount(mask);
                confirm.interactable = cnt == 2;
                if (confirmLbl != null) confirmLbl.text = ArcaneLocale.T($"ยืนยันคอมโบ ({cnt}/2)", $"Confirm ({cnt}/2)");
                for (int i = 0; i < cardVisuals.Count; i++)
                {
                    bool sel = (mask & cardVisuals[i].bit) != 0;
                    cardVisuals[i].rim.enabled = sel;
                    cardVisuals[i].rim.color = Color.cyan;
                    cardVisuals[i].tag.text = sel ? "✓ เลือก" : "";
                }
            }

            int count = options != null ? options.Count : 0;
            for (int i = 0; i < count; i++)
            {
                LeviathanOptionDto opt = options[i];
                float x = (i - (count - 1) * 0.5f) * 182f;
                Button btn = CreateVisualCardPickItem(_contentArea, opt.cardId, new Vector2(x, 0f), 160f, 230f, out Image rim, out Text tag);
                rim.enabled = false;
                tag.text = "";
                cardVisuals.Add((opt.bit, rim, tag));
                int bit = opt.bit;
                btn.onClick.AddListener(() =>
                {
                    if ((mask & bit) != 0) mask &= ~bit;
                    else if (BitCount(mask) < 2) mask |= bit;
                    Refresh();
                });
            }

            Refresh();
            confirm.onClick.AddListener(() => { int picked = mask; Hide(); onConfirm?.Invoke(picked); });
        }

        public void ShowAureliaPicker(string cardTitle, List<AureliaCrestOptionDto> options, List<int> validMasks, Action<int> onConfirm, Action onCancel)
        {
            OpenModal("AURELIA", cardTitle, ArcaneLocale.T("เลือกพรที่จะแลกหรือคืน (เลือกได้หลายข้อ)", "Choose crests to swap or restore"), 620f, 380f);
            Font font = ArenaFontProvider.GetFont();
            int mask = 0;
            var validSet = new HashSet<int>(validMasks ?? new List<int>());
            var rowVisuals = new List<(int bit, Image bg, Outline rim, Text txt, string baseLbl)>();
            bool en = ArcaneLocale.IsEnglish;

            Button confirm = UiFactory.CreateButton(_footerArea, "ConfirmAur", font, ArcaneLocale.T("ยืนยันการเลือก", "Confirm"), 16,
                new Vector2(0.5f, 0.5f), new Vector2(-92f, 0f), new Vector2(180f, 42f),
                new Color(0.84f, 0.62f, 0.16f, 0.98f), new Color(0.1f, 0.07f, 0.02f, 1f), null, out _, out _);
            _spawnedItems.Add(confirm.gameObject);

            Button cancel = UiFactory.CreateButton(_footerArea, "CancelAur", font, ArcaneLocale.T("ยกเลิก", "Cancel"), 15,
                new Vector2(0.5f, 0.5f), new Vector2(92f, 0f), new Vector2(140f, 42f),
                new Color(0.24f, 0.26f, 0.34f, 0.98f), Color.white, null, out _, out _);
            _spawnedItems.Add(cancel.gameObject);
            cancel.onClick.AddListener(() => { Hide(); onCancel?.Invoke(); });

            void Refresh()
            {
                confirm.interactable = mask > 0 && validSet.Contains(mask);
                for (int i = 0; i < rowVisuals.Count; i++)
                {
                    bool sel = (mask & rowVisuals[i].bit) != 0;
                    rowVisuals[i].bg.color = sel ? new Color(0.56f, 0.38f, 0.08f, 0.98f) : new Color(0.16f, 0.18f, 0.26f, 0.96f);
                    rowVisuals[i].rim.effectColor = sel ? new Color(1f, 0.88f, 0.36f, 1f) : new Color(0.65f, 0.54f, 0.28f, 0.65f);
                    rowVisuals[i].txt.text = (sel ? "☑ " : "☐ ") + rowVisuals[i].baseLbl;
                }
            }

            int count = options != null ? options.Count : 0;
            for (int i = 0; i < count; i++)
            {
                AureliaCrestOptionDto opt = options[i];
                string lbl = en && !string.IsNullOrEmpty(opt.labelEn) ? opt.labelEn : opt.labelTh;
                Button b = UiFactory.CreateButton(_contentArea, $"Aur_{i}", font, "☐ " + lbl, 14,
                    new Vector2(0.5f, 1f), new Vector2(0f, -24f - i * 60f), new Vector2(520f, 48f),
                    new Color(0.16f, 0.18f, 0.26f, 0.96f), opt.valid ? Color.white : new Color(0.5f, 0.54f, 0.6f, 0.7f),
                    null, out Image bg, out Text txt);
                b.interactable = opt.valid;
                Outline rim = b.GetComponent<Outline>() ?? b.gameObject.AddComponent<Outline>();
                rim.effectDistance = new Vector2(1.4f, -1.4f);
                _spawnedItems.Add(b.gameObject);
                rowVisuals.Add((opt.bit, bg, rim, txt, lbl));
                int bit = opt.bit;
                b.onClick.AddListener(() => { mask ^= bit; Refresh(); });
            }

            Refresh();
            confirm.onClick.AddListener(() => { int picked = mask; Hide(); onConfirm?.Invoke(picked); });
        }

        private static string FormatPaymentModeLabel(string mode)
        {
            return mode switch
            {
                "CURRENT_MANA" => "✦ จ่ายมานาปัจจุบัน (Current Mana)",
                "MAX_MANA" => "⚡ ลดมานาสูงสุดถาวร (Max Mana)",
                _ => mode
            };
        }

        public void ShowEmberOverheat(
            string cardTitle,
            int cost,
            bool canPayHp,
            bool canPayFlame,
            Action<object> onPick,
            Action onCancel)
        {
            OpenModal("EMBER_OVERHEAT", $"Overheat: {cardTitle}", $"เลือกรูปแบบการร่าย (จ่าย Overheat {cost} เพื่อเปิดผลเสริม)", 540f, 380f);
            Font font = ArenaFontProvider.GetFont();

            Button normalBtn = UiFactory.CreateButton(_contentArea, "OverheatNone", font, "ร่ายปกติ (ไม่ใช้ Overheat)", 15,
                new Vector2(0.5f, 1f), new Vector2(0f, -20f), new Vector2(420f, 44f),
                new Color(0.18f, 0.24f, 0.36f, 0.96f), Color.white, new Color(0.58f, 0.76f, 0.98f, 0.85f), out _, out _);
            _spawnedItems.Add(normalBtn.gameObject);
            normalBtn.onClick.AddListener(() => { Hide(); onPick?.Invoke(false); });

            Button hpBtn = UiFactory.CreateButton(_contentArea, "OverheatHp", font,
                canPayHp ? $"♥ Overheat: จ่าย {cost} HP ฮีโร่" : $"♥ จ่าย {cost} HP (HP ไม่พอ)", 15,
                new Vector2(0.5f, 1f), new Vector2(0f, -76f), new Vector2(420f, 44f),
                canPayHp ? new Color(0.62f, 0.16f, 0.16f, 0.98f) : new Color(0.22f, 0.22f, 0.25f, 0.85f),
                Color.white, new Color(1f, 0.56f, 0.44f, 0.9f), out _, out _);
            hpBtn.interactable = canPayHp;
            _spawnedItems.Add(hpBtn.gameObject);
            hpBtn.onClick.AddListener(() => { Hide(); onPick?.Invoke(true); });

            Button flameBtn = UiFactory.CreateButton(_contentArea, "OverheatFlame", font,
                canPayFlame ? $"▲ Overheat: จ่าย {cost} เปลวไฟสุสาน" : $"▲ จ่าย {cost} เปลวไฟ (ไม่พอ)", 15,
                new Vector2(0.5f, 1f), new Vector2(0f, -132f), new Vector2(420f, 44f),
                canPayFlame ? new Color(0.68f, 0.30f, 0.08f, 0.98f) : new Color(0.22f, 0.22f, 0.25f, 0.85f),
                Color.white, new Color(1f, 0.78f, 0.30f, 0.95f), out _, out _);
            flameBtn.interactable = canPayFlame;
            _spawnedItems.Add(flameBtn.gameObject);
            flameBtn.onClick.AddListener(() => { Hide(); onPick?.Invoke("FLAME"); });

            Button cancel = UiFactory.CreateButton(_footerArea, "CancelOverheat", font, "ยกเลิก", 15,
                new Vector2(0.5f, 0.5f), Vector2.zero, new Vector2(150f, 40f),
                new Color(0.24f, 0.26f, 0.34f, 0.98f), Color.white, null, out _, out _);
            _spawnedItems.Add(cancel.gameObject);
            cancel.onClick.AddListener(() => { Hide(); onCancel?.Invoke(); });
        }

        public void ShowEmberGraveExile(
            string cardTitle,
            List<EmberFuelCardDto> fuelCards,
            int minRequired,
            Action<List<string>> onConfirm,
            Action onCancel)
        {
            string minHint = minRequired > 0 ? $" (ต้องเลือกอย่างน้อย {minRequired} ใบ)" : "";
            OpenModal("EMBER_FUEL", cardTitle, $"เลือกครีเชอร์แดงในสุสานเพื่อเนรเทศลดค่าร่าย (-1 แดง/ใบ){minHint}: เลือกแล้ว 0/5 ใบ", 940f, 560f);
            Font font = ArenaFontProvider.GetFont();
            var selected = new HashSet<string>();

            Button confirm = UiFactory.CreateButton(_footerArea, "ConfirmEmberFuel", font, "ยืนยัน (0 ใบ)", 16,
                new Vector2(0.5f, 0.5f), new Vector2(-94f, 0f), new Vector2(190f, 44f),
                new Color(0.84f, 0.52f, 0.14f, 0.98f), Color.white, new Color(1f, 0.84f, 0.36f, 1f), out _, out Text confirmLbl);
            confirm.interactable = minRequired <= 0;
            _spawnedItems.Add(confirm.gameObject);

            Button cancel = UiFactory.CreateButton(_footerArea, "CancelEmberFuel", font, "ยกเลิก", 15,
                new Vector2(0.5f, 0.5f), new Vector2(104f, 0f), new Vector2(140f, 44f),
                new Color(0.24f, 0.26f, 0.34f, 0.98f), Color.white, null, out _, out _);
            _spawnedItems.Add(cancel.gameObject);
            cancel.onClick.AddListener(() => { Hide(); onCancel?.Invoke(); });

            int count = fuelCards != null ? fuelCards.Count : 0;
            if (count > 0)
            {
                RectTransform gridHost = CreateGridHost(_contentArea, "EmberFuelGridHost", 4f);
                LayoutCardGrid(gridHost, count, 108f, 152f, 12f, 12f, out Vector2[] positions, out RectTransform container);
                for (int i = 0; i < count; i++)
                {
                    EmberFuelCardDto fc = fuelCards[i];
                    Button btn = CreateVisualCardPickItem(container, fc.cardId, positions[i], 108f, 152f, out Image rim, out Text tag);
                    rim.enabled = false;
                    tag.text = "";
                    string fid = fc.instanceId;
                    btn.onClick.AddListener(() =>
                    {
                        if (selected.Contains(fid))
                        {
                            selected.Remove(fid);
                            rim.enabled = false;
                            tag.text = "";
                        }
                        else if (selected.Count < 5)
                        {
                            selected.Add(fid);
                            rim.enabled = true;
                            rim.color = new Color(1f, 0.52f, 0.18f, 1f);
                            tag.text = "เนรเทศ";
                        }
                        if (_subtitleText != null)
                            _subtitleText.text = $"เลือกครีเชอร์แดงในสุสานเพื่อเนรเทศลดค่าร่าย (-1 แดง/ใบ){minHint}: เลือกแล้ว {selected.Count}/5 ใบ";
                        if (confirmLbl != null)
                            confirmLbl.text = $"ยืนยัน ({selected.Count} ใบ)";
                        confirm.interactable = selected.Count >= minRequired;
                    });
                }
            }

            confirm.onClick.AddListener(() =>
            {
                var ids = new List<string>(selected);
                Hide();
                onConfirm?.Invoke(ids);
            });
        }

        public void ShowEmberCommand(
            string title,
            List<EmberCommandOptionDto> options,
            Action<int> onPick,
            Action onCancel)
        {
            OpenModal("EMBER_COMMAND", title, "เลือกคำบัญชาจักรพรรดิแห่งเถ้าถ่าน", 580f, 370f);
            Font font = ArenaFontProvider.GetFont();

            int count = options != null ? options.Count : 0;
            for (int i = 0; i < count; i++)
            {
                EmberCommandOptionDto opt = options[i];
                Button b = UiFactory.CreateButton(_contentArea, $"EmberCmd_{i}", font, opt.label, 14,
                    new Vector2(0.5f, 1f), new Vector2(0f, -20f - i * 58f), new Vector2(490f, 46f),
                    opt.valid ? new Color(0.68f, 0.24f, 0.12f, 0.98f) : new Color(0.22f, 0.22f, 0.26f, 0.85f),
                    Color.white, opt.valid ? new Color(1f, 0.80f, 0.34f, 0.95f) : (Color?)null, out _, out _);
                b.interactable = opt.valid;
                _spawnedItems.Add(b.gameObject);
                int captured = opt.value;
                b.onClick.AddListener(() => { Hide(); onPick?.Invoke(captured); });
            }

            Button cancel = UiFactory.CreateButton(_footerArea, "CancelEmberCmd", font, "ยกเลิก", 15,
                new Vector2(0.5f, 0.5f), Vector2.zero, new Vector2(150f, 40f),
                new Color(0.24f, 0.26f, 0.34f, 0.98f), Color.white, null, out _, out _);
            _spawnedItems.Add(cancel.gameObject);
            cancel.onClick.AddListener(() => { Hide(); onCancel?.Invoke(); });
        }

        public void ShowTimeCastPicker(
            string cardTitle,
            string mode,
            int minVal,
            int maxVal,
            Action<string, int?> onConfirm,
            Action onCancel)
        {
            if (mode == "WATCHER")
            {
                OpenModal("TIME_CAST", cardTitle, "ทายเวลาสิ้นสุดเทิร์นถัดไปของคุณ", 500f, 320f);
                Font font = ArenaFontProvider.GetFont();

                Button underBtn = UiFactory.CreateButton(_contentArea, "TimeUnder", font, "ต่ำกว่า 45 วินาที (<45 วิ)", 15,
                    new Vector2(0.5f, 1f), new Vector2(0f, -24f), new Vector2(360f, 46f),
                    new Color(0.20f, 0.38f, 0.62f, 0.98f), Color.white, new Color(0.54f, 0.86f, 1f, 0.95f), out _, out _);
                _spawnedItems.Add(underBtn.gameObject);
                underBtn.onClick.AddListener(() => { Hide(); onConfirm?.Invoke("UNDER", null); });

                Button overBtn = UiFactory.CreateButton(_contentArea, "TimeOver", font, "ตั้งแต่ 45 วินาทีขึ้นไป (>=45 วิ)", 15,
                    new Vector2(0.5f, 1f), new Vector2(0f, -84f), new Vector2(360f, 46f),
                    new Color(0.46f, 0.28f, 0.64f, 0.98f), Color.white, new Color(0.86f, 0.72f, 1f, 0.95f), out _, out _);
                _spawnedItems.Add(overBtn.gameObject);
                overBtn.onClick.AddListener(() => { Hide(); onConfirm?.Invoke("OVER", null); });

                Button cancelW = UiFactory.CreateButton(_footerArea, "CancelWatcher", font, "ยกเลิก", 15,
                    new Vector2(0.5f, 0.5f), Vector2.zero, new Vector2(150f, 40f),
                    new Color(0.24f, 0.26f, 0.34f, 0.98f), Color.white, null, out _, out _);
                _spawnedItems.Add(cancelW.gameObject);
                cancelW.onClick.AddListener(() => { Hide(); onCancel?.Invoke(); });
                return;
            }

            bool isCoin = mode == "COIN";
            int lo = Math.Max(1, minVal);
            int hi = Math.Max(lo, maxVal);
            int currentVal = lo;
            string coinSide = "HEADS";

            string subtitle = isCoin
                ? $"เลือกหน้าเหรียญและจำนวนเทิร์นทายผล ({lo}–{hi} เทิร์น)"
                : (mode == "PLEDGE"
                    ? $"เลือกจำนวนเทิร์นที่จะจำนำอนาคต ({lo}–{hi} เทิร์น)"
                    : $"เลือกจำนวนสีเทาข้ามเฟส X ({lo}–{hi})");

            OpenModal("TIME_CAST", cardTitle, subtitle, 520f, isCoin ? 370f : 310f);
            Font fnt = ArenaFontProvider.GetFont();

            if (isCoin)
            {
                Image headsBg = null, tailsBg = null;
                Button headsBtn = UiFactory.CreateButton(_contentArea, "CoinHeads", fnt, "★ หัว (HEADS)", 15,
                    new Vector2(0.5f, 1f), new Vector2(-106f, -24f), new Vector2(188f, 42f),
                    new Color(0.82f, 0.62f, 0.16f, 0.98f), new Color(0.08f, 0.06f, 0.02f, 1f),
                    new Color(1f, 0.90f, 0.45f, 1f), out headsBg, out _);
                _spawnedItems.Add(headsBtn.gameObject);

                Button tailsBtn = UiFactory.CreateButton(_contentArea, "CoinTails", fnt, "☾ ก้อย (TAILS)", 15,
                    new Vector2(0.5f, 1f), new Vector2(106f, -24f), new Vector2(188f, 42f),
                    new Color(0.18f, 0.22f, 0.32f, 0.96f), Color.white,
                    new Color(0.56f, 0.66f, 0.84f, 0.85f), out tailsBg, out _);
                _spawnedItems.Add(tailsBtn.gameObject);

                void RefreshSide()
                {
                    if (headsBg != null)
                        headsBg.color = coinSide == "HEADS" ? new Color(0.82f, 0.62f, 0.16f, 0.98f) : new Color(0.18f, 0.22f, 0.32f, 0.96f);
                    if (tailsBg != null)
                        tailsBg.color = coinSide == "TAILS" ? new Color(0.24f, 0.48f, 0.78f, 0.98f) : new Color(0.18f, 0.22f, 0.32f, 0.96f);
                }

                headsBtn.onClick.AddListener(() => { coinSide = "HEADS"; RefreshSide(); });
                tailsBtn.onClick.AddListener(() => { coinSide = "TAILS"; RefreshSide(); });
            }

            float stepY = isCoin ? -46f : 0f;
            Text valTxt = UiFactory.CreateFixedText(_contentArea, "TimeValue", fnt, 28, FontStyle.Bold, TextAnchor.MiddleCenter,
                new Color(0.76f, 0.88f, 1f, 1f), $"{currentVal} เทิร์น", new Vector2(0.5f, 0.5f), new Vector2(0f, stepY), new Vector2(190f, 48f));
            if (mode == "TRAVEL") valTxt.text = $"X = {currentVal}";
            _spawnedItems.Add(valTxt.gameObject);

            Button minusBtn = UiFactory.CreateButton(_contentArea, "TimeMinus", fnt, "◀", 22,
                new Vector2(0.5f, 0.5f), new Vector2(-128f, stepY), new Vector2(52f, 44f),
                new Color(0.20f, 0.24f, 0.34f, 0.98f), Color.white, null, out _, out _);
            _spawnedItems.Add(minusBtn.gameObject);
            minusBtn.onClick.AddListener(() =>
            {
                currentVal = Mathf.Max(lo, currentVal - 1);
                valTxt.text = mode == "TRAVEL" ? $"X = {currentVal}" : $"{currentVal} เทิร์น";
            });

            Button plusBtn = UiFactory.CreateButton(_contentArea, "TimePlus", fnt, "▶", 22,
                new Vector2(0.5f, 0.5f), new Vector2(128f, stepY), new Vector2(52f, 44f),
                new Color(0.20f, 0.24f, 0.34f, 0.98f), Color.white, null, out _, out _);
            _spawnedItems.Add(plusBtn.gameObject);
            plusBtn.onClick.AddListener(() =>
            {
                currentVal = Mathf.Min(hi, currentVal + 1);
                valTxt.text = mode == "TRAVEL" ? $"X = {currentVal}" : $"{currentVal} เทิร์น";
            });

            Button confirm = UiFactory.CreateButton(_footerArea, "ConfirmTime", fnt, "ยืนยัน", 16,
                new Vector2(0.5f, 0.5f), new Vector2(-88f, 0f), new Vector2(160f, 42f),
                new Color(0.84f, 0.62f, 0.16f, 0.98f), new Color(0.1f, 0.07f, 0.02f, 1f), null, out _, out _);
            _spawnedItems.Add(confirm.gameObject);
            confirm.onClick.AddListener(() =>
            {
                string pickedMode = isCoin ? coinSide : null;
                int pickedVal = currentVal;
                Hide();
                onConfirm?.Invoke(pickedMode, pickedVal);
            });

            Button cancel = UiFactory.CreateButton(_footerArea, "CancelTime", fnt, "ยกเลิก", 15,
                new Vector2(0.5f, 0.5f), new Vector2(88f, 0f), new Vector2(130f, 42f),
                new Color(0.24f, 0.26f, 0.34f, 0.98f), Color.white, null, out _, out _);
            _spawnedItems.Add(cancel.gameObject);
            cancel.onClick.AddListener(() => { Hide(); onCancel?.Invoke(); });
        }

        public void ShowXCost(string title, int minX, int maxX, Action<int> onConfirm, Action onCancel)
        {
            OpenModal("X_COST", title, $"เลือกค่า X ({minX} – {maxX})", 440f, 300f);
            Font font = ArenaFontProvider.GetFont();
            int currentX = minX;

            Text xValTxt = UiFactory.CreateFixedText(_contentArea, "XValue", font, 34, FontStyle.Bold, TextAnchor.MiddleCenter,
                new Color(0.45f, 0.90f, 1f, 1f), $"X = {currentX}", new Vector2(0.5f, 0.5f), Vector2.zero, new Vector2(160f, 54f));
            _spawnedItems.Add(xValTxt.gameObject);

            Button minusBtn = UiFactory.CreateButton(_contentArea, "Minus", font, "−", 26,
                new Vector2(0.5f, 0.5f), new Vector2(-110f, 0f), new Vector2(54f, 48f),
                new Color(0.20f, 0.24f, 0.34f, 0.98f), Color.white, null, out _, out _);
            _spawnedItems.Add(minusBtn.gameObject);
            minusBtn.onClick.AddListener(() =>
            {
                currentX = Mathf.Max(minX, currentX - 1);
                xValTxt.text = $"X = {currentX}";
            });

            Button plusBtn = UiFactory.CreateButton(_contentArea, "Plus", font, "+", 26,
                new Vector2(0.5f, 0.5f), new Vector2(110f, 0f), new Vector2(54f, 48f),
                new Color(0.20f, 0.24f, 0.34f, 0.98f), Color.white, null, out _, out _);
            _spawnedItems.Add(plusBtn.gameObject);
            plusBtn.onClick.AddListener(() =>
            {
                currentX = Mathf.Min(maxX, currentX + 1);
                xValTxt.text = $"X = {currentX}";
            });

            Button confirm = UiFactory.CreateButton(_footerArea, "ConfirmX", font, "ยืนยันค่า X", 16,
                new Vector2(0.5f, 0.5f), new Vector2(-84f, 0f), new Vector2(150f, 42f),
                new Color(0.84f, 0.62f, 0.16f, 0.98f), new Color(0.1f, 0.07f, 0.02f, 1f), null, out _, out _);
            _spawnedItems.Add(confirm.gameObject);
            confirm.onClick.AddListener(() => { int picked = currentX; Hide(); onConfirm?.Invoke(picked); });

            Button cancel = UiFactory.CreateButton(_footerArea, "CancelX", font, "ยกเลิก", 15,
                new Vector2(0.5f, 0.5f), new Vector2(84f, 0f), new Vector2(130f, 42f),
                new Color(0.24f, 0.26f, 0.34f, 0.98f), Color.white, null, out _, out _);
            _spawnedItems.Add(cancel.gameObject);
            cancel.onClick.AddListener(() => { Hide(); onCancel?.Invoke(); });
        }

        public void ShowMultiTarget(
            string cardTitle,
            ServerGameState state,
            PlayableHandOptionDto opt,
            Action<List<TargetRefDto>> onConfirm,
            Action onCancel)
        {
            OpenModal("MULTI_TARGET", cardTitle, $"เลือกเป้าหมาย {opt.multiTargetMin}–{opt.multiTargetMax} ตัว (คลิกลำดับ)", 920f, 540f);
            Font font = ArenaFontProvider.GetFont();
            var chosenIds = new List<string>();
            var itemsById = new Dictionary<string, (Image rim, Text tag)>();

            var aiBoard = state.players["ai"].board;
            var plyBoard = state.players["player"].board;

            Button confirmBtn = UiFactory.CreateButton(_footerArea, "ConfirmMulti", font, "ยืนยันเป้าหมาย", 16,
                new Vector2(0.5f, 0.5f), new Vector2(-90f, 0f), new Vector2(180f, 44f),
                new Color(0.84f, 0.62f, 0.16f, 0.98f), new Color(0.1f, 0.07f, 0.02f, 1f), null, out _, out _);
            _spawnedItems.Add(confirmBtn.gameObject);

            Button cancelBtn = UiFactory.CreateButton(_footerArea, "CancelMulti", font, "ยกเลิก", 15,
                new Vector2(0.5f, 0.5f), new Vector2(96f, 0f), new Vector2(140f, 44f),
                new Color(0.24f, 0.26f, 0.34f, 0.98f), Color.white, null, out _, out _);
            _spawnedItems.Add(cancelBtn.gameObject);
            cancelBtn.onClick.AddListener(() => { Hide(); onCancel?.Invoke(); });

            var selectableIds = new HashSet<string>();
            if (opt.validTargets != null)
            {
                for (int i = 0; i < opt.validTargets.Count; i++)
                {
                    if (opt.validTargets[i] != null && !string.IsNullOrEmpty(opt.validTargets[i].instanceId))
                        selectableIds.Add(opt.validTargets[i].instanceId);
                }
            }
            if (opt.multiTargetGroups != null)
            {
                for (int g = 0; g < opt.multiTargetGroups.Count; g++)
                {
                    var grp = opt.multiTargetGroups[g];
                    if (grp == null) continue;
                    for (int k = 0; k < grp.Count; k++)
                    {
                        if (grp[k] != null && !string.IsNullOrEmpty(grp[k].instanceId))
                            selectableIds.Add(grp[k].instanceId);
                    }
                }
            }

            void RefreshValidGroup()
            {
                bool ok;
                if (opt.multiTargetGroupsTruncated)
                {
                    ok = chosenIds.Count >= opt.multiTargetMin && chosenIds.Count <= opt.multiTargetMax;
                    if (ok && selectableIds.Count > 0)
                    {
                        for (int i = 0; i < chosenIds.Count; i++)
                        {
                            if (!selectableIds.Contains(chosenIds[i])) { ok = false; break; }
                        }
                    }
                }
                else
                {
                    ok = IsMatchingGroup(opt.multiTargetGroups, chosenIds, opt.multiTargetOrdered);
                }
                confirmBtn.interactable = ok;
                foreach (var kv in itemsById)
                {
                    int idx = chosenIds.IndexOf(kv.Key);
                    kv.Value.rim.enabled = idx >= 0;
                    kv.Value.tag.text = idx >= 0 ? $"#{idx + 1}" : "";
                }
            }

            Action<ServerMinionInstance, float> addRow = (m, rowY) =>
            {
                if (m == null) return;
                float x = (m.slotIndex - 3) * 116f;
                Button btn = CreateVisualCardPickItem(_contentArea, m.cardId, new Vector2(x, rowY), 106f, 146f, out Image rim, out Text tag);
                rim.color = new Color(0.28f, 0.92f, 1f, 1f);
                rim.enabled = false;
                bool canSelect = selectableIds.Count == 0 || selectableIds.Contains(m.instanceId);
                btn.interactable = canSelect;
                if (!canSelect && btn.targetGraphic != null)
                    btn.targetGraphic.color = new Color(0.18f, 0.18f, 0.22f, 0.55f);
                itemsById[m.instanceId] = (rim, tag);

                string mid = m.instanceId;
                btn.onClick.AddListener(() =>
                {
                    if (!canSelect) return;
                    if (chosenIds.Contains(mid)) chosenIds.Remove(mid);
                    else if (chosenIds.Count < opt.multiTargetMax) chosenIds.Add(mid);
                    RefreshValidGroup();
                });
            };

            if (aiBoard != null) for (int i = 0; i < aiBoard.Count; i++) addRow(aiBoard[i], 88f);
            if (plyBoard != null) for (int i = 0; i < plyBoard.Count; i++) addRow(plyBoard[i], -88f);

            RefreshValidGroup();
            confirmBtn.onClick.AddListener(() =>
            {
                var list = new List<TargetRefDto>();
                for (int i = 0; i < chosenIds.Count; i++)
                    list.Add(new TargetRefDto { kind = "MINION", instanceId = chosenIds[i] });
                Hide();
                onConfirm?.Invoke(list);
            });
        }

        public void ShowBoardSlotPairs(
            string cardTitle,
            List<BoardSlotPairDto> pairs,
            Action<BoardSlotPairDto> onPick,
            Action onCancel)
        {
            OpenModal("SLOT_PAIR", cardTitle, "เลือกคู่ช่องสนามเป้าหมาย", 680f, 440f);
            Font font = ArenaFontProvider.GetFont();

            for (int i = 0; i < pairs.Count; i++)
            {
                BoardSlotPairDto p = pairs[i];
                int col = i % 3;
                int row = i / 3;
                string sideLbl = p.side == "ai" ? "ศัตรู" : (p.side == "BOTH" ? "ทั้งคู่" : "ฝ่ายเรา");
                Button b = UiFactory.CreateButton(_contentArea, $"Pair_{i}", font,
                    $"{sideLbl} ช่อง {p.startIndex + 1}", 13,
                    new Vector2(0.5f, 1f), new Vector2((col - 1) * 196f, -24f - row * 48f), new Vector2(182f, 38f),
                    new Color(0.18f, 0.28f, 0.44f, 0.96f), Color.white, null, out _, out _);
                _spawnedItems.Add(b.gameObject);
                BoardSlotPairDto captured = p;
                b.onClick.AddListener(() => { Hide(); onPick?.Invoke(captured); });
            }

            Button cancel = UiFactory.CreateButton(_footerArea, "CancelPair", font, "ยกเลิก", 15,
                new Vector2(0.5f, 0.5f), Vector2.zero, new Vector2(150f, 42f),
                new Color(0.24f, 0.26f, 0.34f, 0.98f), Color.white, null, out _, out _);
            _spawnedItems.Add(cancel.gameObject);
            cancel.onClick.AddListener(() => { Hide(); onCancel?.Invoke(); });
        }

        public void ShowBoardKeepChoice(
            PendingBoardKeepChoiceDto choice,
            ServerGameState state,
            BoardKeepChoiceSpecDto spec = null)
        {
            bool en = ArcaneLocale.IsEnglish;
            string title = spec != null
                ? (en && !string.IsNullOrEmpty(spec.titleEn) ? spec.titleEn : spec.titleTh)
                : ArcaneLocale.T("เลือกเป้าหมายบนสนาม", "Choose board targets");
            string baseDesc = spec != null
                ? (en && !string.IsNullOrEmpty(spec.descriptionEn) ? spec.descriptionEn : spec.descriptionTh)
                : $"เลือกจำนวน {(choice.exact ? "พอดี" : "สูงสุด")} {choice.limit} รายการ ({choice.outcome})";
            int minCount = spec != null ? spec.min : (choice.exact ? choice.limit : 0);
            int maxCount = spec != null ? spec.max : choice.limit;
            bool singleSelect = spec != null && spec.singleSelect;
            bool ordered = spec != null && spec.orderedSelection;

            float modalHeight = (spec != null && ((spec.modeOptions != null && spec.modeOptions.Count > 0) || (spec.slotOptions != null && spec.slotOptions.Count > 0)) &&
                                 spec.cardCandidates != null && spec.cardCandidates.Count > 0)
                ? 600f
                : 530f;

            OpenModal("BOARD_KEEP", title, $"{baseDesc} (0/{maxCount})", 960f, modalHeight);
            Font font = ArenaFontProvider.GetFont();
            var selected = new List<string>();

            Button confirm = UiFactory.CreateButton(_footerArea, "ConfirmKeep", font, ArcaneLocale.T("ยืนยันการเลือก", "Confirm Choice"), 17,
                new Vector2(0.5f, 0.5f), Vector2.zero, new Vector2(230f, 46f),
                new Color(0.84f, 0.62f, 0.16f, 0.98f), new Color(0.1f, 0.07f, 0.02f, 1f), null, out _, out _);
            _spawnedItems.Add(confirm.gameObject);

            var modeVisuals = new List<(string id, Image bg, Outline rim)>();
            var slotVisuals = new List<(string id, Image bg, Outline rim)>();
            var cardVisuals = new List<(string id, string baseTag, Image rim, Text tag)>();

            void Refresh()
            {
                bool valid = selected.Count >= minCount && selected.Count <= maxCount;
                confirm.interactable = valid;
                if (_subtitleText != null)
                    _subtitleText.text = $"{baseDesc} ({selected.Count}/{maxCount})";

                for (int i = 0; i < modeVisuals.Count; i++)
                {
                    bool isSel = selected.Contains(modeVisuals[i].id);
                    modeVisuals[i].bg.color = isSel ? new Color(0.54f, 0.36f, 0.08f, 0.98f) : new Color(0.16f, 0.18f, 0.26f, 0.96f);
                    modeVisuals[i].rim.effectColor = isSel ? new Color(1f, 0.86f, 0.30f, 1f) : new Color(0.65f, 0.54f, 0.28f, 0.72f);
                }

                for (int i = 0; i < slotVisuals.Count; i++)
                {
                    bool isSel = selected.Contains(slotVisuals[i].id);
                    slotVisuals[i].bg.color = isSel ? new Color(0.14f, 0.44f, 0.56f, 0.98f) : new Color(0.14f, 0.17f, 0.25f, 0.94f);
                    slotVisuals[i].rim.effectColor = isSel ? Color.cyan : new Color(0.62f, 0.52f, 0.28f, 0.70f);
                }

                for (int i = 0; i < cardVisuals.Count; i++)
                {
                    int idx = selected.IndexOf(cardVisuals[i].id);
                    bool isSel = idx >= 0;
                    cardVisuals[i].rim.enabled = isSel;
                    cardVisuals[i].rim.color = Color.cyan;
                    if (ordered && isSel)
                        cardVisuals[i].tag.text = $"({idx + 1}) {cardVisuals[i].baseTag}".Trim();
                    else
                        cardVisuals[i].tag.text = cardVisuals[i].baseTag;
                }
            }

            float usedTop = 8f;

            // 1. Mode Options (e.g., EXCALIBUR_WAVE, GRAY_MODE_CHOICE)
            if (spec?.modeOptions != null && spec.modeOptions.Count > 0)
            {
                for (int i = 0; i < spec.modeOptions.Count; i++)
                {
                    ChoiceModeOptionDto m = spec.modeOptions[i];
                    string lbl = en && !string.IsNullOrEmpty(m.labelEn) ? m.labelEn : m.labelTh;
                    Button mb = UiFactory.CreateButton(_contentArea, $"Mode_{i}", font, lbl, 15,
                        new Vector2(0.5f, 1f), new Vector2(0f, -usedTop - 22f), new Vector2(680f, 42f),
                        new Color(0.16f, 0.18f, 0.26f, 0.96f), Color.white, null, out Image mBg, out _);
                    Outline mRim = mb.GetComponent<Outline>() ?? mb.gameObject.AddComponent<Outline>();
                    mRim.effectDistance = new Vector2(1.4f, -1.4f);
                    _spawnedItems.Add(mb.gameObject);
                    modeVisuals.Add((m.id, mBg, mRim));

                    string modeId = m.id;
                    mb.onClick.AddListener(() =>
                    {
                        if (selected.Count == 1 && selected[0] == modeId)
                            selected.Clear();
                        else
                        {
                            selected.Clear();
                            selected.Add(modeId);
                        }
                        Refresh();
                    });
                    usedTop += 50f;
                }
            }

            // 2. 7-Slot Picker (WHITE_BOUNDARY_SLOT, GRAY_PHASE_SLOT, MIDAS_REDEPLOY_SLOT)
            if (spec?.slotOptions != null && spec.slotOptions.Count > 0)
            {
                int slotCount = spec.slotOptions.Count;
                for (int i = 0; i < slotCount; i++)
                {
                    ChoiceSlotOptionDto s = spec.slotOptions[i];
                    float sx = (i - (slotCount - 1) * 0.5f) * 124f;
                    string zoneTag = s.slotIndex == 3 ? " [CENTER]" : (s.slotIndex == 0 || s.slotIndex == 6 ? " [FLANK]" : "");
                    string occ = string.IsNullOrEmpty(s.occupantName) ? ArcaneLocale.T("ว่าง", "Empty") : s.occupantName;
                    string label = $"{s.slotIndex + 1}{zoneTag}\n{occ}";

                    Button sb = UiFactory.CreateButton(_contentArea, $"SlotOpt_{s.slotIndex}", font, label, 12,
                        new Vector2(0.5f, 1f), new Vector2(sx, -usedTop - 42f), new Vector2(114f, 76f),
                        new Color(0.14f, 0.17f, 0.25f, 0.94f), s.selectable ? Color.white : new Color(0.5f, 0.54f, 0.62f, 0.65f),
                        null, out Image sBg, out _);
                    Outline sRim = sb.GetComponent<Outline>() ?? sb.gameObject.AddComponent<Outline>();
                    sRim.effectDistance = new Vector2(1.4f, -1.4f);
                    sb.interactable = s.selectable;
                    _spawnedItems.Add(sb.gameObject);
                    slotVisuals.Add((s.id, sBg, sRim));

                    string sid = s.id;
                    sb.onClick.AddListener(() =>
                    {
                        if (selected.Count == 1 && selected[0] == sid)
                            selected.Clear();
                        else
                        {
                            selected.Clear();
                            selected.Add(sid);
                        }
                        Refresh();
                    });
                }
                usedTop += 92f;
            }

            // 3. Visual Card Candidates (multi-row / scrollable grid with Hover Preview)
            var candidates = new List<ChoiceCardItemDto>();
            if (spec != null && spec.cardCandidates != null && spec.cardCandidates.Count > 0)
            {
                candidates.AddRange(spec.cardCandidates);
            }
            else if (spec == null && choice.eligibleInstanceIds != null)
            {
                for (int i = 0; i < choice.eligibleInstanceIds.Count; i++)
                {
                    string eid = choice.eligibleInstanceIds[i];
                    candidates.Add(new ChoiceCardItemDto
                    {
                        instanceId = eid,
                        cardId = FindBoardCardId(state, eid) ?? "excalibur_token",
                        tag = ""
                    });
                }
            }

            if (candidates.Count > 0)
            {
                RectTransform gridHost = CreateGridHost(_contentArea, "BoardKeepGridHost", usedTop);
                LayoutCardGrid(gridHost, candidates.Count, 108f, 152f, 14f, 14f, out Vector2[] positions, out RectTransform container);

                for (int i = 0; i < candidates.Count; i++)
                {
                    ChoiceCardItemDto item = candidates[i];
                    string id = item.instanceId;
                    string cardId = string.IsNullOrEmpty(item.cardId) ? (FindBoardCardId(state, id) ?? "excalibur_token") : item.cardId;
                    string baseTag = item.tag ?? "";

                    Button btn = CreateVisualCardPickItem(container, cardId, positions[i], 108f, 152f,
                        out Image rim, out Text tag, item.attack, item.health, item.armor);
                    rim.enabled = false;
                    tag.text = baseTag;
                    cardVisuals.Add((id, baseTag, rim, tag));

                    btn.onClick.AddListener(() =>
                    {
                        if (selected.Contains(id))
                        {
                            selected.Remove(id);
                        }
                        else if (singleSelect)
                        {
                            selected.Clear();
                            selected.Add(id);
                        }
                        else if (selected.Count < maxCount)
                        {
                            selected.Add(id);
                        }
                        Refresh();
                    });
                }
            }

            Refresh();
            confirm.onClick.AddListener(() =>
            {
                var ids = new List<string>(selected);
                Hide();
                OnBoardKeepConfirmed?.Invoke(ids);
            });
        }

        public void ShowDrawHandChoice(
            PendingDrawHandChoiceDto choice,
            List<ServerCardInstance> handCards,
            DrawHandChoiceSpecDto spec = null)
        {
            bool en = ArcaneLocale.IsEnglish;
            string title = spec != null
                ? (en && !string.IsNullOrEmpty(spec.titleEn) ? spec.titleEn : spec.titleTh)
                : (choice.destination == "END_TURN_DISCARD" ? "เลือกการ์ดทิ้ง (จำกัดมือ 10 ใบ)" : $"เลือกการ์ดในมือ ({choice.destination})");
            string baseDesc = spec != null
                ? (en && !string.IsNullOrEmpty(spec.descriptionEn) ? spec.descriptionEn : spec.descriptionTh)
                : "คลิกเลือกการ์ด 1 ใบ แล้วกดยืนยัน";
            int minCount = spec != null ? spec.min : 1;
            int maxCount = spec != null ? spec.max : 1;
            bool multiSelect = spec != null && spec.multiSelect;

            OpenModal("DRAW_HAND", title, $"{baseDesc} (0/{maxCount})", 960f, 540f);
            Font font = ArenaFontProvider.GetFont();
            var selected = new List<string>();

            Button confirm = UiFactory.CreateButton(_footerArea, "ConfirmHandChoice", font, ArcaneLocale.T("ยืนยันการ์ดที่เลือก", "Confirm Selection"), 17,
                new Vector2(0.5f, 0.5f), Vector2.zero, new Vector2(230f, 46f),
                new Color(0.84f, 0.62f, 0.16f, 0.98f), new Color(0.1f, 0.07f, 0.02f, 1f), null, out _, out _);
            _spawnedItems.Add(confirm.gameObject);

            var cardVisuals = new List<(string id, Image rim)>();

            void Refresh()
            {
                confirm.interactable = selected.Count >= minCount && selected.Count <= maxCount;
                if (_subtitleText != null)
                    _subtitleText.text = $"{baseDesc} ({selected.Count}/{maxCount})";
                for (int k = 0; k < cardVisuals.Count; k++)
                {
                    cardVisuals[k].rim.enabled = selected.Contains(cardVisuals[k].id);
                    cardVisuals[k].rim.color = new Color(1f, 0.84f, 0.24f, 1f);
                }
            }

            var candidates = new List<ChoiceCardItemDto>();
            if (spec != null && spec.cardCandidates != null && spec.cardCandidates.Count > 0)
            {
                candidates.AddRange(spec.cardCandidates);
            }
            else if (handCards != null)
            {
                for (int i = 0; i < handCards.Count; i++)
                {
                    if (handCards[i] != null)
                        candidates.Add(new ChoiceCardItemDto { instanceId = handCards[i].instanceId, cardId = handCards[i].cardId });
                }
            }

            if (candidates.Count > 0)
            {
                RectTransform gridHost = CreateGridHost(_contentArea, "DrawHandGridHost", 4f);
                LayoutCardGrid(gridHost, candidates.Count, 108f, 152f, 14f, 14f, out Vector2[] positions, out RectTransform container);

                for (int i = 0; i < candidates.Count; i++)
                {
                    ChoiceCardItemDto c = candidates[i];
                    Button btn = CreateVisualCardPickItem(container, c.cardId, positions[i], 108f, 152f,
                        out Image rim, out Text tag, c.attack, c.health, c.armor);
                    rim.enabled = false;
                    if (!string.IsNullOrEmpty(c.tag)) tag.text = c.tag;
                    cardVisuals.Add((c.instanceId, rim));

                    string cid = c.instanceId;
                    btn.onClick.AddListener(() =>
                    {
                        if (!multiSelect)
                        {
                            selected.Clear();
                            selected.Add(cid);
                        }
                        else if (selected.Contains(cid))
                        {
                            selected.Remove(cid);
                        }
                        else if (selected.Count < maxCount)
                        {
                            selected.Add(cid);
                        }
                        Refresh();
                    });
                }
            }

            Refresh();
            confirm.onClick.AddListener(() =>
            {
                string primaryId = selected.Count > 0 ? selected[0] : string.Empty;
                var list = multiSelect ? new List<string>(selected) : null;
                Hide();
                OnDrawHandConfirmed?.Invoke(primaryId, list);
            });
        }

        public void ShowAbilityPicker(
            string sourceTitle,
            List<PlayableAbilityOptionDto> abilities,
            Action<PlayableAbilityOptionDto> onPick,
            Action onCancel)
        {
            if (abilities == null || abilities.Count == 0) return;
            OpenModal("ABILITY_PICKER",
                string.IsNullOrEmpty(sourceTitle) ? ArcaneLocale.T("เลือกสกิลที่จะใช้งาน", "Choose an Ability") : sourceTitle,
                ArcaneLocale.T("การ์ดนี้มีความสามารถที่ใช้ได้หลายอย่าง เลือก 1 รายการ", "Choose which activated ability to trigger"),
                660f, Mathf.Clamp(220f + abilities.Count * 72f, 320f, 560f));
            Font font = ArenaFontProvider.GetFont();

            for (int i = 0; i < abilities.Count; i++)
            {
                PlayableAbilityOptionDto ab = abilities[i];
                string label = string.IsNullOrEmpty(ab.description) ? ab.name : $"{ab.name}\n{ab.description}";
                Button btn = UiFactory.CreateButton(_contentArea, $"Ability_{i}", font, label, 13,
                    new Vector2(0.5f, 1f), new Vector2(0f, -38f - i * 68f), new Vector2(560f, 58f),
                    new Color(0.20f, 0.14f, 0.34f, 0.98f), Color.white, null, out _, out _);
                _spawnedItems.Add(btn.gameObject);
                PlayableAbilityOptionDto captured = ab;
                btn.onClick.AddListener(() => { Hide(); onPick?.Invoke(captured); });
            }

            Button cancel = UiFactory.CreateButton(_footerArea, "CancelAbilityPick", font, ArcaneLocale.T("ยกเลิก", "Cancel"), 15,
                new Vector2(0.5f, 0.5f), Vector2.zero, new Vector2(150f, 42f),
                new Color(0.24f, 0.26f, 0.34f, 0.98f), Color.white, null, out _, out _);
            _spawnedItems.Add(cancel.gameObject);
            cancel.onClick.AddListener(() => { Hide(); onCancel?.Invoke(); });
        }

        private static readonly Sprite[] ResultSeals = new Sprite[3];

        public void ShowGameOver(ServerGameState state, MatchRecapSummary recap = null, string pvpRewardBanner = null)
        {
            int outcome = state.winner == "PLAYER_WIN" ? 0 : state.winner == "AI_WIN" ? 1 : 2;
            string header = outcome == 0 ? "ชัยชนะ" : outcome == 1 ? "พ่ายแพ้" : "เสมอ";
            Color accent = outcome == 0 ? new Color(1f,.86f,.45f) :
                outcome == 1 ? new Color(1f,.60f,.52f) : new Color(.76f,.92f,1f);
            string sub = $"เหตุผล: {state.endReason}  •  จำนวนเทิร์น: {state.stats?.turnsPlayed ?? state.turnNumber}";
            bool hasRichSummary = recap != null && ((recap.highlights != null && recap.highlights.Count > 0) || (recap.leaders != null && recap.leaders.Count > 0));
            bool hasBanner = !string.IsNullOrEmpty(pvpRewardBanner);
            OpenModal("GAME_OVER", header, sub, 760f, hasRichSummary ? 560f : 480f);
            Font font = ArenaFontProvider.GetFont();
            var top = new Vector2(.5f,1f);
            var seal = UiFactory.CreatePanel(_modalCard, "OutcomeSeal", top, top, top,
                new Vector2(0,-1), new Vector2(704,88), Color.clear, null, false);
            _spawnedItems.Add(seal.gameObject);
            if (!ResultSeals[outcome])
            {
                var atlas = Resources.Load<Texture2D>("MatchSeals");
                if (atlas) ResultSeals[outcome] = Sprite.Create(atlas,
                    new Rect(0,(2-outcome)*128,1024,128), new Vector2(.5f,.5f),100,0,SpriteMeshType.FullRect);
            }
            var plate = seal.GetComponent<Image>();
            if (plate && ResultSeals[outcome])
            {
                plate.sprite = ResultSeals[outcome];
                plate.type = Image.Type.Simple;
                plate.color = Color.white;
            }
            UiFactory.CreateText(seal, "Verdict", font, 30, FontStyle.Bold, TextAnchor.MiddleCenter,
                accent, header, Vector2.zero, Vector2.one, Vector2.zero, Vector2.zero);
            _subtitleText.transform.SetAsLastSibling();
            _subtitleText.rectTransform.anchoredPosition = new Vector2(0,-84);
            _contentArea.anchorMax = new Vector2(.96f,1f-116f/_modalCard.sizeDelta.y);

            int pCards = 0, pDmg = 0, pKills = 0;
            state.stats?.cardsPlayed?.TryGetValue("player", out pCards);
            state.stats?.damageDealt?.TryGetValue("player", out pDmg);
            state.stats?.minionsDestroyed?.TryGetValue("player", out pKills);

            float topOffset = -14f;
            if (hasBanner)
            {
                RectTransform bannerRect = UiFactory.CreatePanel(_contentArea, "PvpRewardBanner",
                    new Vector2(0.5f, 1f), new Vector2(0.5f, 1f), new Vector2(0.5f, 1f),
                    new Vector2(0f, -6f), new Vector2(680f, 34f),
                    new Color(0.24f, 0.18f, 0.05f, 0.96f), new Color(1f, 0.84f, 0.30f, 0.95f), false);
                _spawnedItems.Add(bannerRect.gameObject);
                UiFactory.CreateText(bannerRect, "Text", font, 14, FontStyle.Bold, TextAnchor.MiddleCenter,
                    new Color(1f, 0.92f, 0.56f, 1f), pvpRewardBanner, Vector2.zero, Vector2.one, Vector2.zero, Vector2.zero);
                topOffset = -46f;
            }

            if (hasRichSummary)
            {
                Text statsTxt = UiFactory.CreateFixedText(_contentArea, "Stats", font, 14, FontStyle.Bold, TextAnchor.MiddleCenter,
                    new Color(0.92f, 0.94f, 0.98f, 1f),
                    $"การ์ดที่เล่น: {pCards} ใบ   •   ความเสียหายรวม: {pDmg}   •   ทำลายมอนสเตอร์: {pKills} ตัว",
                    new Vector2(0.5f, 1f), new Vector2(0f, topOffset - 16f), new Vector2(680f, 26f));
                _spawnedItems.Add(statsTxt.gameObject);
                float colsTopAnchor = hasBanner ? 0.72f : 0.82f;

                var leftSb = new System.Text.StringBuilder();
                leftSb.AppendLine("<b>จุดเปลี่ยนสำคัญ (Turning Points)</b>");
                if (recap.highlights != null && recap.highlights.Count > 0)
                {
                    for (int i = 0; i < recap.highlights.Count; i++)
                    {
                        TurningPointHighlight tp = recap.highlights[i];
                        var parts = new List<string>();
                        if (tp.aiHeroDmg > 0) parts.Add($"คุณตีฮีโร่ -{tp.aiHeroDmg}");
                        if (tp.playerHeroDmg > 0) parts.Add($"ศัตรูตีคุณ -{tp.playerHeroDmg}");
                        if (tp.playerHeroHeal > 0) parts.Add($"คุณฮีล +{tp.playerHeroHeal}");
                        if (tp.aiHeroHeal > 0) parts.Add($"ศัตรูฮีล +{tp.aiHeroHeal}");
                        if (tp.playerRemoved > 0) parts.Add($"ศพฝ่ายศัตรู/คุณ -{tp.playerRemoved}");
                        if (tp.aiRemoved > 0) parts.Add($"ทำลาย +{tp.aiRemoved}");
                        leftSb.AppendLine($"• เทิร์น {tp.turn}: {string.Join(", ", parts)}");
                    }
                }
                else
                {
                    leftSb.AppendLine("• ไม่มีจังหวะปะทะหลัก");
                }

                RectTransform leftPanel = UiFactory.CreatePanel(_contentArea, "TurningPointsCol",
                    new Vector2(0f, 0f), new Vector2(0.49f, colsTopAnchor), new Vector2(0.5f, 0.5f),
                    Vector2.zero, Vector2.zero,
                    new Color(0.05f, 0.07f, 0.11f, 0.88f), new Color(accent.r, accent.g, accent.b, .55f), false);
                _spawnedItems.Add(leftPanel.gameObject);
                Text leftTxt = UiFactory.CreateText(leftPanel, "Txt", font, 12, FontStyle.Normal, TextAnchor.UpperLeft,
                    new Color(0.90f, 0.94f, 0.98f, 1f), leftSb.ToString(),
                    Vector2.zero, Vector2.one, new Vector2(12f, 10f), new Vector2(-12f, -10f));
                leftTxt.horizontalOverflow = HorizontalWrapMode.Wrap;
                leftTxt.verticalOverflow = VerticalWrapMode.Truncate;

                var rightSb = new System.Text.StringBuilder();
                rightSb.AppendLine("<b>การ์ดเด่นประจำแมตช์</b>");
                if (recap.leaders != null && recap.leaders.Count > 0)
                {
                    for (int i = 0; i < recap.leaders.Count; i++)
                    {
                        CardLeaderEntry ld = recap.leaders[i];
                        EngineCardDefinition def = StreamingCardCatalog.GetCard(ld.cardId);
                        string cname = def != null ? (string.IsNullOrEmpty(def.name) ? def.nameEn : def.name) : ld.cardId;
                        string sideTag = ld.side == "player" ? "[คุณ]" : "[คู่ต่อสู้]";
                        string kindTag = ld.kind == "damage" ? "⚔ ดาเมจสูงสุด" : "♥ ฮีลสูงสุด";
                        rightSb.AppendLine($"• {sideTag} {kindTag}: {cname} ({ld.amount})");
                    }
                }
                else
                {
                    rightSb.AppendLine("• ยังไม่มีสถิติการ์ดเด่น");
                }

                RectTransform rightPanel = UiFactory.CreatePanel(_contentArea, "LeadersCol",
                    new Vector2(0.51f, 0f), new Vector2(1f, colsTopAnchor), new Vector2(0.5f, 0.5f),
                    Vector2.zero, Vector2.zero,
                    new Color(0.05f, 0.07f, 0.11f, 0.88f), new Color(0.84f, 0.68f, 0.34f, 0.45f), false);
                _spawnedItems.Add(rightPanel.gameObject);
                Text rightTxt = UiFactory.CreateText(rightPanel, "Txt", font, 12, FontStyle.Normal, TextAnchor.UpperLeft,
                    new Color(0.94f, 0.92f, 0.86f, 1f), rightSb.ToString(),
                    Vector2.zero, Vector2.one, new Vector2(12f, 10f), new Vector2(-12f, -10f));
                rightTxt.horizontalOverflow = HorizontalWrapMode.Wrap;
                rightTxt.verticalOverflow = VerticalWrapMode.Truncate;
            }
            else
            {
                Text statsTxt = UiFactory.CreateFixedText(_contentArea, "Stats", font, 16, FontStyle.Bold, TextAnchor.MiddleCenter,
                    new Color(0.92f, 0.94f, 0.98f, 1f),
                    $"การ์ดที่เล่น: {pCards} ใบ\nความเสียหายรวม: {pDmg}\nทำลายมอนสเตอร์: {pKills} ตัว",
                    new Vector2(0.5f, 0.5f), new Vector2(0f, hasBanner ? -16f : 0f), new Vector2(460f, 120f));
                _spawnedItems.Add(statsTxt.gameObject);
            }

            Button rematch = UiFactory.CreateButton(_footerArea, "RematchBtn", font, "เล่นอีกครั้ง", 16,
                new Vector2(0.5f, 0.5f), new Vector2(-115f, 0f), new Vector2(190f, 44f),
                new Color(0.84f, 0.62f, 0.16f, 0.98f), new Color(0.10f, 0.07f, 0.02f, 1f), null, out _, out _);
            rematch.image.sprite = FantasyUiArt.GoldButtonSprite;
            _spawnedItems.Add(rematch.gameObject);
            rematch.onClick.AddListener(() => { Hide(); OnRematchClicked?.Invoke(); });

            Button leave = UiFactory.CreateButton(_footerArea, "LeaveBtn", font, "กลับหน้าเลือกเด็ค", 15,
                new Vector2(0.5f, 0.5f), new Vector2(115f, 0f), new Vector2(190f, 44f),
                new Color(0.24f, 0.26f, 0.34f, 0.98f), Color.white, null, out _, out _);
            leave.image.sprite = FantasyUiArt.PillSprite;
            _spawnedItems.Add(leave.gameObject);
            leave.onClick.AddListener(() => { Hide(); OnLeaveMatchClicked?.Invoke(); });
        }

        public static MatchRecapSummary BuildMatchRecapSummary(List<MatchRecapEntry> entries)
        {
            var summary = new MatchRecapSummary();
            if (entries == null || entries.Count == 0) return summary;

            var turns = new Dictionary<int, TurningPointHighlight>();
            var cards = new Dictionary<string, CardLeaderEntry>();

            for (int i = 0; i < entries.Count; i++)
            {
                MatchRecapEntry ev = entries[i];
                if (ev == null || ev.turn < 1 || ev.amount <= 0) continue;

                if (!string.IsNullOrEmpty(ev.cardId) && ev.kind != "removal")
                {
                    string key = $"{ev.kind}:{ev.side}:{ev.cardId}";
                    if (!cards.TryGetValue(key, out CardLeaderEntry existing))
                    {
                        existing = new CardLeaderEntry { kind = ev.kind, side = ev.side, cardId = ev.cardId, amount = 0 };
                        cards[key] = existing;
                    }
                    existing.amount += ev.amount;
                }

                if (ev.kind != "removal" && string.IsNullOrEmpty(ev.heroSide)) continue;

                if (!turns.TryGetValue(ev.turn, out TurningPointHighlight tp))
                {
                    tp = new TurningPointHighlight { turn = ev.turn };
                    turns[ev.turn] = tp;
                }

                if (ev.kind == "removal")
                {
                    if (ev.side == "player") tp.playerRemoved += ev.amount;
                    else tp.aiRemoved += ev.amount;
                    tp.score += 4f * ev.amount;
                }
                else
                {
                    if (ev.kind == "damage")
                    {
                        if (ev.heroSide == "player") tp.playerHeroDmg += ev.amount;
                        else tp.aiHeroDmg += ev.amount;
                        tp.score += ev.amount;
                    }
                    else
                    {
                        if (ev.heroSide == "player") tp.playerHeroHeal += ev.amount;
                        else tp.aiHeroHeal += ev.amount;
                        tp.score += ev.amount * 0.65f;
                    }
                }

                if (!string.IsNullOrEmpty(ev.cardId) && tp.cardIds.Count < 4 && !tp.cardIds.Contains(ev.cardId))
                    tp.cardIds.Add(ev.cardId);
            }

            var allTurns = new List<TurningPointHighlight>(turns.Values);
            allTurns.Sort((a, b) =>
            {
                int cmp = b.score.CompareTo(a.score);
                return cmp != 0 ? cmp : a.turn.CompareTo(b.turn);
            });
            for (int i = 0; i < Math.Min(3, allTurns.Count); i++)
                summary.highlights.Add(allTurns[i]);
            summary.highlights.Sort((a, b) => a.turn.CompareTo(b.turn));

            var ranked = new List<CardLeaderEntry>(cards.Values);
            ranked.Sort((a, b) =>
            {
                int cmp = b.amount.CompareTo(a.amount);
                return cmp != 0 ? cmp : string.CompareOrdinal(a.cardId, b.cardId);
            });

            string[] sides = { "player", "ai" };
            string[] kinds = { "damage", "heal" };
            for (int s = 0; s < sides.Length; s++)
            {
                for (int k = 0; k < kinds.Length; k++)
                {
                    for (int r = 0; r < ranked.Count; r++)
                    {
                        if (ranked[r].side == sides[s] && ranked[r].kind == kinds[k])
                        {
                            summary.leaders.Add(ranked[r]);
                            break;
                        }
                    }
                }
            }
            return summary;
        }

        private RectTransform CreateGridHost(RectTransform parent, string name, float topInset)
        {
            GameObject hostGo = new GameObject(name);
            hostGo.transform.SetParent(parent, false);
            RectTransform hostRect = hostGo.AddComponent<RectTransform>();
            hostRect.anchorMin = Vector2.zero;
            hostRect.anchorMax = Vector2.one;
            hostRect.offsetMin = Vector2.zero;
            hostRect.offsetMax = new Vector2(0f, -topInset);
            _spawnedItems.Add(hostGo);
            return hostRect;
        }

        private void LayoutCardGrid(
            RectTransform host,
            int count,
            float cardW,
            float cardH,
            float gapX,
            float gapY,
            out Vector2[] positions,
            out RectTransform container)
        {
            positions = new Vector2[count];
            if (count <= 0)
            {
                container = host;
                return;
            }

            float hostW = host.rect.width > 50f ? host.rect.width : 860f;
            float hostH = host.rect.height > 50f ? host.rect.height : 320f;
            int maxCols = Mathf.Max(1, Mathf.FloorToInt((hostW + gapX) / (cardW + gapX)));
            int cols = Mathf.Min(maxCols, Mathf.Min(7, count));
            int rows = Mathf.CeilToInt(count / (float)cols);
            float stepX = cardW + gapX;
            float stepY = cardH + gapY;
            float totalH = rows * cardH + Mathf.Max(0, rows - 1) * gapY + 16f;
            bool needsScroll = totalH > hostH + 4f;

            if (needsScroll)
            {
                GameObject vpGo = new GameObject("ScrollViewport");
                vpGo.transform.SetParent(host, false);
                RectTransform vpRect = vpGo.AddComponent<RectTransform>();
                vpRect.anchorMin = Vector2.zero;
                vpRect.anchorMax = Vector2.one;
                vpRect.offsetMin = Vector2.zero;
                vpRect.offsetMax = Vector2.zero;
                vpGo.AddComponent<RectMask2D>();
                Image vpBg = vpGo.AddComponent<Image>();
                vpBg.color = new Color(0f, 0f, 0f, 0.01f);

                GameObject contentGo = new GameObject("ScrollContent");
                contentGo.transform.SetParent(vpRect, false);
                RectTransform contentRect = contentGo.AddComponent<RectTransform>();
                contentRect.anchorMin = new Vector2(0f, 1f);
                contentRect.anchorMax = new Vector2(1f, 1f);
                contentRect.pivot = new Vector2(0.5f, 1f);
                contentRect.anchoredPosition = Vector2.zero;
                contentRect.sizeDelta = new Vector2(0f, totalH);

                ScrollRect scroll = host.gameObject.AddComponent<ScrollRect>();
                scroll.viewport = vpRect;
                scroll.content = contentRect;
                scroll.horizontal = false;
                scroll.vertical = true;
                scroll.movementType = ScrollRect.MovementType.Clamped;
                scroll.scrollSensitivity = 28f;

                _spawnedItems.Add(vpGo);
                container = contentRect;
            }
            else
            {
                container = host;
            }

            float areaH = needsScroll ? totalH : (rows * cardH + Mathf.Max(0, rows - 1) * gapY);
            for (int i = 0; i < count; i++)
            {
                int row = i / cols;
                int col = i % cols;
                int itemsInRow = (row == rows - 1) ? (count - row * cols) : cols;
                float x = (col - (itemsInRow - 1) * 0.5f) * stepX;
                float padTop = needsScroll ? 8f : 0f;
                float y = areaH * 0.5f - padTop - cardH * 0.5f - row * stepY;
                positions[i] = new Vector2(x, y);
            }
        }

        private Button CreateVisualCardPickItem(
            RectTransform parent,
            string cardId,
            Vector2 anchoredPos,
            float w,
            float h,
            out Image highlightRim,
            out Text tagText,
            int? attackOverride = null,
            int? healthOverride = null,
            int? armorOverride = null)
        {
            Font font = ArenaFontProvider.GetFont();
            EngineCardDefinition def = StreamingCardCatalog.GetCard(cardId);

            RectTransform root = UiFactory.CreatePanel(parent, $"ModalCard_{cardId}",
                new Vector2(0.5f, 0.5f), new Vector2(0.5f, 0.5f), new Vector2(0.5f, 0.5f),
                anchoredPos, new Vector2(w, h), new Color(0.10f, 0.11f, 0.16f, 0.98f),
                def != null ? def.GetRarityColor() : Color.gray, true);
            _spawnedItems.Add(root.gameObject);

            RectTransform hlRect = UiFactory.CreatePanel(root, "Highlight", Vector2.zero, Vector2.one, new Vector2(0.5f, 0.5f),
                Vector2.zero, Vector2.zero, new Color(1f, 0.85f, 0.3f, 0f), new Color(1f, 0.84f, 0.24f, 1f), false);
            hlRect.offsetMin = new Vector2(-4f, -4f);
            hlRect.offsetMax = new Vector2(4f, 4f);
            highlightRim = hlRect.GetComponent<Image>();

            if (def != null)
            {
                var face = new PaintedCardFace(root, font);
                face.Bind(def, attackOverride, healthOverride, armorOverride);
                if (_activeModalKind == "MULLIGAN") face.EmphasizeOpeningCost();
            }
            else
                UiFactory.CreateText(root, "Unknown", font, 11, FontStyle.Bold, TextAnchor.MiddleCenter,
                    Color.white, cardId, Vector2.zero, Vector2.one, Vector2.zero, Vector2.zero);

            tagText = UiFactory.CreateFixedText(root, "Tag", font, 13, FontStyle.Bold, TextAnchor.MiddleCenter,
                new Color(1f, 0.92f, 0.42f, 1f), "", new Vector2(0.5f, 0.5f), new Vector2(0f, 20f), new Vector2(w - 10f, 28f));

            Button btn = root.gameObject.AddComponent<Button>();
            btn.targetGraphic = root.GetComponent<Image>();

            if (def != null)
            {
                EventTrigger trig = root.gameObject.AddComponent<EventTrigger>();
                string hoverCardId = def.id;
                var enterEntry = new EventTrigger.Entry { eventID = EventTriggerType.PointerEnter };
                enterEntry.callback.AddListener(_ => OnModalCardHovered?.Invoke(hoverCardId, true));
                trig.triggers.Add(enterEntry);

                var exitEntry = new EventTrigger.Entry { eventID = EventTriggerType.PointerExit };
                exitEntry.callback.AddListener(_ => OnModalCardHovered?.Invoke(hoverCardId, false));
                trig.triggers.Add(exitEntry);
            }

            return btn;
        }

        private static bool IsMatchingGroup(List<List<TargetRefDto>> groups, List<string> chosen, bool ordered = false)
        {
            if (groups == null || groups.Count == 0) return chosen.Count > 0;
            for (int g = 0; g < groups.Count; g++)
            {
                var grp = groups[g];
                if (grp == null || grp.Count != chosen.Count) continue;
                if (ordered)
                {
                    bool exactMatch = true;
                    for (int i = 0; i < chosen.Count; i++)
                    {
                        if (grp[i] == null || grp[i].instanceId != chosen[i]) { exactMatch = false; break; }
                    }
                    if (exactMatch) return true;
                }
                else
                {
                    bool allMatch = true;
                    for (int i = 0; i < chosen.Count; i++)
                    {
                        bool found = false;
                        for (int k = 0; k < grp.Count; k++)
                        {
                            if (grp[k] != null && grp[k].instanceId == chosen[i]) { found = true; break; }
                        }
                        if (!found) { allMatch = false; break; }
                    }
                    if (allMatch) return true;
                }
            }
            return false;
        }

        private static string FindBoardCardId(ServerGameState state, string instanceId)
        {
            if (state?.players == null) return null;
            foreach (var p in state.players.Values)
            {
                if (p?.board == null) continue;
                for (int i = 0; i < p.board.Count; i++)
                {
                    if (p.board[i] != null && p.board[i].instanceId == instanceId)
                        return p.board[i].cardId;
                }
            }
            return null;
        }
    }
}
