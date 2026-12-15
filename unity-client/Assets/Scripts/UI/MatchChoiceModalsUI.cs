using System;
using System.Collections.Generic;
using ArcaneTavern.Cards;
using ArcaneTavern.Net;
using UnityEngine;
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
        }

        private void ClearItems()
        {
            for (int i = 0; i < _spawnedItems.Count; i++)
            {
                if (_spawnedItems[i] != null) Destroy(_spawnedItems[i]);
            }
            _spawnedItems.Clear();
        }

        private void OpenModal(string kind, string title, string subtitle, float width = 880f, float height = 520f)
        {
            ClearItems();
            _activeModalKind = kind;
            if (_backdrop != null) _backdrop.SetActive(true);
            if (_modalCard != null) _modalCard.sizeDelta = new Vector2(width, height);
            if (_titleText != null) _titleText.text = title;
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
            OpenModal("GRAVEYARD", title, $"จำนวนทั้งหมด {cards?.Count ?? 0} ใบ", 900f, 540f);
            Font font = ArenaFontProvider.GetFont();

            int count = cards != null ? Math.Min(12, cards.Count) : 0;
            int cols = 6;
            float cellW = 128f, cellH = 166f, gap = 10f;
            for (int i = 0; i < count; i++)
            {
                int row = i / cols;
                int col = i % cols;
                float x = (col - (cols - 1) * 0.5f) * (cellW + gap);
                float y = 84f - row * (cellH + gap);
                CreateVisualCardPickItem(_contentArea, cards[cards.Count - 1 - i].cardId, new Vector2(x, y), cellW, cellH, out _, out _);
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

        public void ShowPaymentModes(string title, List<string> paymentModes, Action<string> onSelected, Action onCancel)
        {
            OpenModal("PAYMENT_MODE", title, "เลือกรูปแบบการจ่ายค่าใช้งานสกิล", 520f, 340f);
            Font font = ArenaFontProvider.GetFont();

            int count = paymentModes != null ? paymentModes.Count : 0;
            for (int i = 0; i < count; i++)
            {
                string mode = paymentModes[i];
                string label = FormatPaymentModeLabel(mode);
                Color bgCol = mode == "MAX_MANA"
                    ? new Color(0.56f, 0.20f, 0.44f, 0.98f)
                    : new Color(0.18f, 0.46f, 0.72f, 0.98f);
                Color rimCol = mode == "MAX_MANA"
                    ? new Color(1f, 0.62f, 0.86f, 0.95f)
                    : new Color(0.56f, 0.88f, 1f, 0.95f);

                Button b = UiFactory.CreateButton(_contentArea, $"PayMode_{i}", font, label, 15,
                    new Vector2(0.5f, 1f), new Vector2(0f, -24f - i * 54f), new Vector2(400f, 44f),
                    bgCol, Color.white, rimCol, out _, out _);
                _spawnedItems.Add(b.gameObject);
                string captured = mode;
                b.onClick.AddListener(() => { Hide(); onSelected?.Invoke(captured); });
            }

            Button cancel = UiFactory.CreateButton(_footerArea, "CancelPayModeBtn", font, "ยกเลิก", 15,
                new Vector2(0.5f, 0.5f), Vector2.zero, new Vector2(150f, 40f),
                new Color(0.24f, 0.26f, 0.34f, 0.98f), Color.white, null, out _, out _);
            _spawnedItems.Add(cancel.gameObject);
            cancel.onClick.AddListener(() => { Hide(); onCancel?.Invoke(); });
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
            Action<List<string>> onConfirm,
            Action onCancel)
        {
            OpenModal("EMBER_FUEL", cardTitle, "เลือกครีเชอร์แดงในสุสานเพื่อเนรเทศลดค่าร่าย (-1 แดง/ใบ): เลือกแล้ว 0/5 ใบ", 900f, 540f);
            Font font = ArenaFontProvider.GetFont();
            var selected = new HashSet<string>();

            Button confirm = UiFactory.CreateButton(_footerArea, "ConfirmEmberFuel", font, "ยืนยัน (0 ใบ)", 16,
                new Vector2(0.5f, 0.5f), new Vector2(-94f, 0f), new Vector2(190f, 44f),
                new Color(0.84f, 0.52f, 0.14f, 0.98f), Color.white, new Color(1f, 0.84f, 0.36f, 1f), out _, out Text confirmLbl);
            _spawnedItems.Add(confirm.gameObject);

            Button cancel = UiFactory.CreateButton(_footerArea, "CancelEmberFuel", font, "ยกเลิก", 15,
                new Vector2(0.5f, 0.5f), new Vector2(104f, 0f), new Vector2(140f, 44f),
                new Color(0.24f, 0.26f, 0.34f, 0.98f), Color.white, null, out _, out _);
            _spawnedItems.Add(cancel.gameObject);
            cancel.onClick.AddListener(() => { Hide(); onCancel?.Invoke(); });

            int count = fuelCards != null ? Math.Min(10, fuelCards.Count) : 0;
            int cols = 5;
            float cellW = 142f, cellH = 162f, gap = 12f;
            for (int i = 0; i < count; i++)
            {
                EmberFuelCardDto fc = fuelCards[i];
                int row = i / cols;
                int col = i % cols;
                float x = (col - (cols - 1) * 0.5f) * (cellW + gap);
                float y = 84f - row * (cellH + gap);

                Button btn = CreateVisualCardPickItem(_contentArea, fc.cardId, new Vector2(x, y), cellW, cellH, out Image rim, out Text tag);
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
                        _subtitleText.text = $"เลือกครีเชอร์แดงในสุสานเพื่อเนรเทศลดค่าร่าย (-1 แดง/ใบ): เลือกแล้ว {selected.Count}/5 ใบ";
                    if (confirmLbl != null)
                        confirmLbl.text = $"ยืนยัน ({selected.Count} ใบ)";
                });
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

            void RefreshValidGroup()
            {
                bool ok = IsMatchingGroup(opt.multiTargetGroups, chosenIds);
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
                itemsById[m.instanceId] = (rim, tag);

                string mid = m.instanceId;
                btn.onClick.AddListener(() =>
                {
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

        public void ShowBoardKeepChoice(PendingBoardKeepChoiceDto choice, ServerGameState state)
        {
            OpenModal("BOARD_KEEP", "เลือกเป้าหมายบนสนาม", $"เลือกจำนวน {(choice.exact ? "พอดี" : "สูงสุด")} {choice.limit} รายการ ({choice.outcome})", 880f, 460f);
            Font font = ArenaFontProvider.GetFont();
            var selected = new List<string>();

            Button confirm = UiFactory.CreateButton(_footerArea, "ConfirmKeep", font, "ยืนยันการเลือก", 17,
                new Vector2(0.5f, 0.5f), Vector2.zero, new Vector2(220f, 46f),
                new Color(0.84f, 0.62f, 0.16f, 0.98f), new Color(0.1f, 0.07f, 0.02f, 1f), null, out _, out _);
            _spawnedItems.Add(confirm.gameObject);

            void Refresh()
            {
                bool valid = choice.exact ? selected.Count == choice.limit : selected.Count <= choice.limit;
                confirm.interactable = valid;
            }

            int count = choice.eligibleInstanceIds != null ? choice.eligibleInstanceIds.Count : 0;
            for (int i = 0; i < count; i++)
            {
                string id = choice.eligibleInstanceIds[i];
                string cardId = FindBoardCardId(state, id);
                float x = (i - (count - 1) * 0.5f) * 124f;
                Button btn = CreateVisualCardPickItem(_contentArea, string.IsNullOrEmpty(cardId) ? "excalibur_token" : cardId,
                    new Vector2(x, 0f), 112f, 158f, out Image rim, out Text tag);
                if (string.IsNullOrEmpty(cardId)) tag.text = id;
                rim.enabled = false;

                btn.onClick.AddListener(() =>
                {
                    if (selected.Contains(id)) { selected.Remove(id); rim.enabled = false; }
                    else if (selected.Count < choice.limit) { selected.Add(id); rim.enabled = true; rim.color = Color.cyan; }
                    Refresh();
                });
            }

            Refresh();
            confirm.onClick.AddListener(() =>
            {
                var ids = new List<string>(selected);
                Hide();
                OnBoardKeepConfirmed?.Invoke(ids);
            });
        }

        public void ShowDrawHandChoice(PendingDrawHandChoiceDto choice, List<ServerCardInstance> handCards)
        {
            string title = choice.destination == "END_TURN_DISCARD" ? "เลือกการ์ดทิ้ง (จำกัดมือ 10 ใบ)" : $"เลือกการ์ดในมือ ({choice.destination})";
            OpenModal("DRAW_HAND", title, "คลิกเลือกการ์ด 1 ใบ แล้วกดยืนยัน", 920f, 460f);
            Font font = ArenaFontProvider.GetFont();
            string pickedId = null;

            Button confirm = UiFactory.CreateButton(_footerArea, "ConfirmHandChoice", font, "ยืนยันการ์ดที่เลือก", 17,
                new Vector2(0.5f, 0.5f), Vector2.zero, new Vector2(220f, 46f),
                new Color(0.84f, 0.62f, 0.16f, 0.98f), new Color(0.1f, 0.07f, 0.02f, 1f), null, out _, out _);
            _spawnedItems.Add(confirm.gameObject);
            confirm.interactable = false;

            var rims = new List<(string id, Image rim)>();
            int count = handCards != null ? Math.Min(7, handCards.Count) : 0;
            for (int i = 0; i < count; i++)
            {
                ServerCardInstance c = handCards[i];
                float x = (i - (count - 1) * 0.5f) * 124f;
                Button btn = CreateVisualCardPickItem(_contentArea, c.cardId, new Vector2(x, 0f), 112f, 158f, out Image rim, out _);
                rim.enabled = false;
                rims.Add((c.instanceId, rim));

                string cid = c.instanceId;
                btn.onClick.AddListener(() =>
                {
                    pickedId = cid;
                    confirm.interactable = true;
                    for (int k = 0; k < rims.Count; k++)
                    {
                        rims[k].rim.enabled = rims[k].id == cid;
                        rims[k].rim.color = new Color(1f, 0.84f, 0.24f, 1f);
                    }
                });
            }

            confirm.onClick.AddListener(() =>
            {
                string id = pickedId ?? string.Empty;
                Hide();
                OnDrawHandConfirmed?.Invoke(id, string.IsNullOrEmpty(id) ? new List<string>() : new List<string> { id });
            });
        }

        public void ShowGameOver(ServerGameState state, MatchRecapSummary recap = null, string pvpRewardBanner = null)
        {
            string header = state.winner == "PLAYER_WIN" ? "★ ชัยชนะ!" : (state.winner == "AI_WIN" ? "☠ พ่ายแพ้..." : "★ เสมอ");
            string sub = $"เหตุผล: {state.endReason}  •  จำนวนเทิร์น: {state.stats?.turnsPlayed ?? state.turnNumber}";
            bool hasRichSummary = recap != null && ((recap.highlights != null && recap.highlights.Count > 0) || (recap.leaders != null && recap.leaders.Count > 0));
            bool hasBanner = !string.IsNullOrEmpty(pvpRewardBanner);
            OpenModal("GAME_OVER", header, sub, hasRichSummary ? 760f : 580f, hasRichSummary ? 520f : (hasBanner ? 410f : 360f));
            Font font = ArenaFontProvider.GetFont();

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
                    new Color(0.05f, 0.07f, 0.11f, 0.88f), new Color(0.52f, 0.62f, 0.80f, 0.45f), false);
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
            _spawnedItems.Add(rematch.gameObject);
            rematch.onClick.AddListener(() => { Hide(); OnRematchClicked?.Invoke(); });

            Button leave = UiFactory.CreateButton(_footerArea, "LeaveBtn", font, "กลับหน้าเลือกเด็ค", 15,
                new Vector2(0.5f, 0.5f), new Vector2(115f, 0f), new Vector2(190f, 44f),
                new Color(0.24f, 0.26f, 0.34f, 0.98f), Color.white, null, out _, out _);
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

        private Button CreateVisualCardPickItem(
            RectTransform parent,
            string cardId,
            Vector2 anchoredPos,
            float w,
            float h,
            out Image highlightRim,
            out Text tagText)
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

            GameObject artGo = new GameObject("Art");
            artGo.transform.SetParent(root, false);
            RectTransform artRect = artGo.AddComponent<RectTransform>();
            artRect.anchorMin = new Vector2(0.06f, 0.28f);
            artRect.anchorMax = new Vector2(0.94f, 0.94f);
            artRect.offsetMin = Vector2.zero;
            artRect.offsetMax = Vector2.zero;
            RawImage raw = artGo.AddComponent<RawImage>();
            Texture2D tex = StreamingCardCatalog.GetCardArtTexture(cardId);
            raw.texture = tex;
            raw.color = tex != null ? Color.white : (def != null ? def.GetAccentColor() : Color.gray);
            raw.raycastTarget = false;

            string title = def != null ? (string.IsNullOrEmpty(def.name) ? def.nameEn : def.name) : cardId;
            Text lbl = UiFactory.CreateText(root, "Name", font, 11, FontStyle.Bold, TextAnchor.MiddleCenter,
                Color.white, title, new Vector2(0.04f, 0.02f), new Vector2(0.96f, 0.26f), Vector2.zero, Vector2.zero);
            lbl.resizeTextForBestFit = true;
            lbl.resizeTextMinSize = 8;
            lbl.resizeTextMaxSize = 12;

            UiFactory.CreateFixedText(root, "Cost", font, 16, FontStyle.Bold, TextAnchor.MiddleCenter,
                new Color(0.45f, 0.88f, 1f, 1f), def != null ? def.cost.ToString() : "0",
                new Vector2(0f, 1f), new Vector2(18f, -18f), new Vector2(28f, 28f));

            tagText = UiFactory.CreateFixedText(root, "Tag", font, 14, FontStyle.Bold, TextAnchor.MiddleCenter,
                new Color(1f, 0.92f, 0.42f, 1f), "", new Vector2(0.5f, 0.5f), new Vector2(0f, 20f), new Vector2(w - 10f, 28f));

            Button btn = root.gameObject.AddComponent<Button>();
            btn.targetGraphic = root.GetComponent<Image>();
            return btn;
        }

        private static bool IsMatchingGroup(List<List<TargetRefDto>> groups, List<string> chosen)
        {
            if (groups == null || groups.Count == 0) return chosen.Count > 0;
            for (int g = 0; g < groups.Count; g++)
            {
                var grp = groups[g];
                if (grp == null || grp.Count != chosen.Count) continue;
                bool allMatch = true;
                for (int i = 0; i < chosen.Count; i++)
                {
                    bool found = false;
                    for (int k = 0; k < grp.Count; k++)
                    {
                        if (grp[k].instanceId == chosen[i]) { found = true; break; }
                    }
                    if (!found) { allMatch = false; break; }
                }
                if (allMatch) return true;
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
