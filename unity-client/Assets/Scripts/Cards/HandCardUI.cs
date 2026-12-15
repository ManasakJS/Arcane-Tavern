using ArcaneTavern.Net;
using ArcaneTavern.UI;
using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.UI;

namespace ArcaneTavern.Cards
{
    /// <summary>
    /// Interactive UI card in the curved bottom hand fan with painted rarity frames, hover lift, playable glow, and drag support.
    /// </summary>
    public class HandCardUI : MonoBehaviour,
        IPointerEnterHandler,
        IPointerExitHandler,
        IPointerClickHandler,
        IBeginDragHandler,
        IDragHandler,
        IEndDragHandler
    {
        public CardInstance Instance { get; private set; }
        public ServerCardInstance ServerCard { get; private set; }
        public string InstanceId => ServerCard != null ? ServerCard.instanceId : (Instance != null ? Instance.instanceId.ToString() : string.Empty);
        public string CardId => ServerCard != null ? ServerCard.cardId : (Instance != null ? Instance.def.id : string.Empty);
        public RectTransform Rect { get; private set; }
        public bool AnchorCardDuringDrag { get; set; }

        private HandControllerUI _owner;
        private CanvasGroup _canvasGroup;
        private Image _playableGlow;
        private Image _borderImage;
        private Text _costText;
        private Vector2 _targetPos;
        private float _targetRotZ;
        private float _targetScale = 1f;
        private bool _isPlayable;
        private bool _isSelected;
        private bool _isHovered;
        private bool _isDragging;

        public static HandCardUI Create(CardInstance instance, RectTransform parent, HandControllerUI owner)
        {
            GameObject cardGo = new GameObject($"HandCard_{instance.def.id}_{instance.instanceId}");
            cardGo.transform.SetParent(parent, false);
            RectTransform rect = cardGo.AddComponent<RectTransform>();
            rect.sizeDelta = new Vector2(162f, 232f);
            rect.anchorMin = new Vector2(0.5f, 0f);
            rect.anchorMax = new Vector2(0.5f, 0f);
            rect.pivot = new Vector2(0.5f, 0.5f);

            HandCardUI ui = cardGo.AddComponent<HandCardUI>();
            ui.BuildVisualsOffline(instance, rect, owner);
            return ui;
        }

        public static HandCardUI CreateFromServer(ServerCardInstance card, RectTransform parent, HandControllerUI owner)
        {
            GameObject cardGo = new GameObject($"HandCard_{card.cardId}_{card.instanceId}");
            cardGo.transform.SetParent(parent, false);
            RectTransform rect = cardGo.AddComponent<RectTransform>();
            rect.sizeDelta = new Vector2(162f, 232f);
            rect.anchorMin = new Vector2(0.5f, 0f);
            rect.anchorMax = new Vector2(0.5f, 0f);
            rect.pivot = new Vector2(0.5f, 0.5f);

            HandCardUI ui = cardGo.AddComponent<HandCardUI>();
            ui.BuildVisualsServer(card, rect, owner);
            return ui;
        }

        private void BuildVisualsOffline(CardInstance instance, RectTransform rect, HandControllerUI owner)
        {
            Instance = instance;
            BuildCommonVisuals(
                rect,
                owner,
                instance.def.name,
                instance.def.description,
                instance.def.cost,
                instance.def.IsSpell,
                instance.def.type,
                instance.currentAttack,
                instance.currentHealth,
                instance.def.rarity,
                instance.def.GetRarityColor(),
                instance.def.GetAccentColor(),
                CardCatalogLoader.GetArtwork(instance.def.id),
                StreamingCardCatalog.GetPaintedFrameSprite(instance.def.rarity, !instance.def.IsSpell));
        }

        private void BuildVisualsServer(ServerCardInstance card, RectTransform rect, HandControllerUI owner)
        {
            ServerCard = card;
            EngineCardDefinition def = StreamingCardCatalog.GetCard(card.cardId);
            string title = def != null ? (string.IsNullOrEmpty(def.name) ? def.nameEn : def.name) : card.cardId;
            string desc = def?.description ?? "";
            int cost = def?.cost ?? 0;
            bool isSpell = def != null && def.IsSpell;
            string typeLabel = def?.type ?? "CREATURE";
            int atk = def?.attack ?? 0;
            int hp = def?.health ?? 0;
            string rarity = def?.rarity ?? "COMMON";
            Color rarityCol = def != null ? def.GetRarityColor() : new Color(0.70f, 0.56f, 0.36f, 1f);
            Color accentCol = def != null ? def.GetAccentColor() : new Color(0.88f, 0.72f, 0.34f, 1f);
            Texture2D artTex = StreamingCardCatalog.GetCardArtTexture(card.cardId);
            Sprite frameSprite = StreamingCardCatalog.GetPaintedFrameSprite(rarity, !isSpell);

            BuildCommonVisuals(rect, owner, title, desc, cost, isSpell, typeLabel, atk, hp, rarity, rarityCol, accentCol, artTex, frameSprite);

            string specialTag = FormatServerCardTag(card);
            if (!string.IsNullOrEmpty(specialTag))
            {
                Font font = ArenaFontProvider.GetFont();
                GameObject tagGo = new GameObject("SpecialTag");
                tagGo.transform.SetParent(rect, false);
                RectTransform tRect = tagGo.AddComponent<RectTransform>();
                tRect.anchorMin = new Vector2(0f, 1f);
                tRect.anchorMax = new Vector2(0f, 1f);
                tRect.pivot = new Vector2(0f, 1f);
                tRect.anchoredPosition = new Vector2(8f, -10f);
                tRect.sizeDelta = new Vector2(92f, 20f);
                Image tBg = tagGo.AddComponent<Image>();
                tBg.sprite = FantasyUiArt.PillSprite;
                tBg.type = Image.Type.Sliced;
                tBg.color = new Color(0.10f, 0.14f, 0.24f, 0.94f);
                tBg.raycastTarget = false;
                Outline tRim = tagGo.AddComponent<Outline>();
                tRim.effectColor = new Color(1f, 0.78f, 0.32f, 0.92f);
                tRim.effectDistance = new Vector2(1.2f, -1.2f);
                CreateLabel(tRect, "TagLbl", font, 10, FontStyle.Bold, TextAnchor.MiddleCenter,
                    new Color(1f, 0.90f, 0.56f, 1f), specialTag);
            }
        }

        private static string FormatServerCardTag(ServerCardInstance card)
        {
            if (card == null) return null;
            if ((card.expiresAtTurn ?? 0) > 0) return $"หมด T{card.expiresAtTurn}";
            if ((card.midasGauntletBonus ?? 0) > 0) return $"+{card.midasGauntletBonus} ไมดาส";
            if (card.storedBlueMana) return "✦เก็บฟ้า";
            if ((card.frostFreeCastTurn ?? 0) > 0) return "❄ฟรี";
            return null;
        }

        private void Awake()
        {
            EnsureCanvasGroup();
        }

        private void OnDisable()
        {
            _isDragging = false;
            _isHovered = false;
            if (_canvasGroup != null)
                _canvasGroup.blocksRaycasts = true;
        }

        private CanvasGroup EnsureCanvasGroup()
        {
            if (_canvasGroup == null)
            {
                _canvasGroup = GetComponent<CanvasGroup>();
                if (_canvasGroup == null)
                    _canvasGroup = gameObject.AddComponent<CanvasGroup>();
            }
            return _canvasGroup;
        }

        private void BuildCommonVisuals(
            RectTransform rect,
            HandControllerUI owner,
            string title,
            string desc,
            int cost,
            bool isSpell,
            string cardType,
            int atk,
            int hp,
            string rarity,
            Color rarityCol,
            Color accentCol,
            Texture2D artTex,
            Sprite paintedFrame)
        {
            Rect = rect;
            _owner = owner;
            EnsureCanvasGroup().blocksRaycasts = true;
            Font font = ArenaFontProvider.GetFont();

            // 1. Playable / Selection halo
            GameObject glowGo = new GameObject("PlayableGlow");
            glowGo.transform.SetParent(rect, false);
            RectTransform glowRect = glowGo.AddComponent<RectTransform>();
            glowRect.anchorMin = Vector2.zero;
            glowRect.anchorMax = Vector2.one;
            glowRect.offsetMin = new Vector2(-6f, -6f);
            glowRect.offsetMax = new Vector2(6f, 6f);
            _playableGlow = glowGo.AddComponent<Image>();
            _playableGlow.color = new Color(0.26f, 0.90f, 1.0f, 0.85f);
            _playableGlow.raycastTarget = false;

            // 2. Outer Frame Image (Raycast target)
            _borderImage = gameObject.AddComponent<Image>();
            if (paintedFrame != null)
            {
                _borderImage.sprite = paintedFrame;
                _borderImage.color = Color.white;
            }
            else
            {
                _borderImage.color = rarityCol;
            }
            _borderImage.raycastTarget = true;

            // 3. Obsidian inner plate behind artwork/text
            GameObject plateGo = new GameObject("InnerPlate");
            plateGo.transform.SetParent(rect, false);
            RectTransform plateRect = plateGo.AddComponent<RectTransform>();
            plateRect.anchorMin = Vector2.zero;
            plateRect.anchorMax = Vector2.one;
            plateRect.offsetMin = new Vector2(5f, 5f);
            plateRect.offsetMax = new Vector2(-5f, -5f);
            Image plateImg = plateGo.AddComponent<Image>();
            plateImg.color = new Color(0.08f, 0.09f, 0.14f, paintedFrame != null ? 0.48f : 0.98f);
            plateImg.raycastTarget = false;

            // 4. Artwork (top 54%)
            GameObject artFrame = new GameObject("ArtworkFrame");
            artFrame.transform.SetParent(plateRect, false);
            RectTransform artRect = artFrame.AddComponent<RectTransform>();
            artRect.anchorMin = new Vector2(0.05f, 0.44f);
            artRect.anchorMax = new Vector2(0.95f, 0.96f);
            artRect.offsetMin = Vector2.zero;
            artRect.offsetMax = Vector2.zero;

            RawImage rawArt = artFrame.AddComponent<RawImage>();
            if (artTex != null)
            {
                rawArt.texture = artTex;
                rawArt.color = Color.white;
            }
            else
            {
                rawArt.color = accentCol;
            }
            rawArt.raycastTarget = false;

            // Keep Painted Frame crisp over artwork edges if loaded
            if (paintedFrame != null)
            {
                GameObject overlayGo = new GameObject("PaintedFrameOverlay");
                overlayGo.transform.SetParent(rect, false);
                RectTransform ovRect = overlayGo.AddComponent<RectTransform>();
                ovRect.anchorMin = Vector2.zero;
                ovRect.anchorMax = Vector2.one;
                ovRect.offsetMin = Vector2.zero;
                ovRect.offsetMax = Vector2.zero;
                Image ovImg = overlayGo.AddComponent<Image>();
                ovImg.sprite = paintedFrame;
                ovImg.color = Color.white;
                ovImg.raycastTarget = false;
            }

            // 5. Name Banner (parented to rect so it renders above PaintedFrameOverlay)
            GameObject bannerGo = new GameObject("NameBanner");
            bannerGo.transform.SetParent(rect, false);
            RectTransform bannerRect = bannerGo.AddComponent<RectTransform>();
            bannerRect.anchorMin = new Vector2(0.08f, 0.34f);
            bannerRect.anchorMax = new Vector2(0.92f, 0.46f);
            bannerRect.offsetMin = Vector2.zero;
            bannerRect.offsetMax = Vector2.zero;
            Image bannerImg = bannerGo.AddComponent<Image>();
            bannerImg.color = new Color(0.11f, 0.12f, 0.18f, 0.94f);
            bannerImg.raycastTarget = false;
            Outline bannerOutline = bannerGo.AddComponent<Outline>();
            bannerOutline.effectColor = new Color(rarityCol.r, rarityCol.g, rarityCol.b, 0.78f);
            bannerOutline.effectDistance = new Vector2(1f, -1f);

            Text nameTxt = CreateLabel(bannerRect, "NameText", font, 13, FontStyle.Bold, TextAnchor.MiddleCenter,
                new Color(0.99f, 0.95f, 0.84f, 1f), title);
            nameTxt.resizeTextForBestFit = true;
            nameTxt.resizeTextMinSize = 9;
            nameTxt.resizeTextMaxSize = 14;

            // 6. Description Box (parented to rect so it renders above PaintedFrameOverlay)
            GameObject descGo = new GameObject("DescriptionBox");
            descGo.transform.SetParent(rect, false);
            RectTransform descRect = descGo.AddComponent<RectTransform>();
            descRect.anchorMin = new Vector2(0.09f, 0.11f);
            descRect.anchorMax = new Vector2(0.91f, 0.33f);
            descRect.offsetMin = Vector2.zero;
            descRect.offsetMax = Vector2.zero;
            Image descBg = descGo.AddComponent<Image>();
            descBg.color = new Color(0.05f, 0.06f, 0.09f, 0.84f);
            descBg.raycastTarget = false;

            Text descTxt = CreateLabel(descRect, "DescText", font, 10, FontStyle.Normal, TextAnchor.MiddleCenter,
                new Color(0.86f, 0.88f, 0.92f, 0.96f), desc);
            descTxt.horizontalOverflow = HorizontalWrapMode.Wrap;
            descTxt.verticalOverflow = VerticalWrapMode.Truncate;

            // 7. Top-Right Mana Orb (matches Web CardView layout)
            _costText = CreateCornerOrb(rect, "ManaOrb", new Vector2(-18f, -18f), new Vector2(1f, 1f), new Vector2(36f, 36f),
                new Color(0.12f, 0.28f, 0.64f, 0.98f), new Color(0.95f, 0.78f, 0.30f, 1f), font, 18, cost.ToString());

            // 8. Bottom ATK/HP or Spell/Field Badge
            if (isSpell)
            {
                string typeText = cardType == "FIELD" ? "สนาม (Field)" : (cardType == "INSTANT" ? "ฉับพลัน" : "เวทมนตร์");
                GameObject spellBadge = new GameObject("SpellBadge");
                spellBadge.transform.SetParent(rect, false);
                RectTransform sRect = spellBadge.AddComponent<RectTransform>();
                sRect.anchorMin = new Vector2(0.5f, 0f);
                sRect.anchorMax = new Vector2(0.5f, 0f);
                sRect.pivot = new Vector2(0.5f, 0f);
                sRect.anchoredPosition = new Vector2(0f, -6f);
                sRect.sizeDelta = new Vector2(94f, 24f);
                Image sBg = spellBadge.AddComponent<Image>();
                sBg.sprite = FantasyUiArt.PillSprite;
                sBg.type = Image.Type.Sliced;
                sBg.color = new Color(0.16f, 0.24f, 0.48f, 0.96f);
                sBg.raycastTarget = false;
                Outline sRim = spellBadge.AddComponent<Outline>();
                sRim.effectColor = accentCol;
                sRim.effectDistance = new Vector2(1.4f, -1.4f);

                CreateLabel(sRect, "SpellLabel", font, 12, FontStyle.Bold, TextAnchor.MiddleCenter,
                    new Color(0.88f, 0.96f, 1.0f, 1f), typeText);
            }
            else
            {
                CreateCornerOrb(rect, "AtkBadge", new Vector2(20f, 14f), new Vector2(0f, 0f), new Vector2(36f, 36f),
                    new Color(0.76f, 0.44f, 0.08f, 0.98f), new Color(1.0f, 0.84f, 0.34f, 1f), font, 17, atk.ToString());

                CreateCornerOrb(rect, "HpBadge", new Vector2(-20f, 14f), new Vector2(1f, 0f), new Vector2(36f, 36f),
                    new Color(0.66f, 0.12f, 0.16f, 0.98f), new Color(1.0f, 0.82f, 0.36f, 1f), font, 17, hp.ToString());
            }
        }

        private static Text CreateLabel(
            RectTransform parent,
            string name,
            Font font,
            int fontSize,
            FontStyle style,
            TextAnchor align,
            Color color,
            string text)
        {
            GameObject go = new GameObject(name);
            go.transform.SetParent(parent, false);
            RectTransform rect = go.AddComponent<RectTransform>();
            rect.anchorMin = Vector2.zero;
            rect.anchorMax = Vector2.one;
            rect.offsetMin = new Vector2(4f, 2f);
            rect.offsetMax = new Vector2(-4f, -2f);

            Text t = go.AddComponent<Text>();
            t.font = font;
            t.fontSize = fontSize;
            t.fontStyle = style;
            t.alignment = align;
            t.color = color;
            t.text = text;
            t.raycastTarget = false;
            return t;
        }

        private static Text CreateCornerOrb(
            RectTransform parent,
            string name,
            Vector2 anchoredPos,
            Vector2 anchor,
            Vector2 size,
            Color bgCol,
            Color borderCol,
            Font font,
            int fontSize,
            string text)
        {
            GameObject go = new GameObject(name);
            go.transform.SetParent(parent, false);
            RectTransform rect = go.AddComponent<RectTransform>();
            rect.anchorMin = anchor;
            rect.anchorMax = anchor;
            rect.pivot = new Vector2(0.5f, 0.5f);
            rect.anchoredPosition = anchoredPos;
            rect.sizeDelta = size;

            Image bg = go.AddComponent<Image>();
            bg.sprite = FantasyUiArt.CircleSprite;
            bg.type = Image.Type.Simple;
            bg.color = bgCol;
            bg.raycastTarget = false;

            Outline rim = go.AddComponent<Outline>();
            rim.effectColor = borderCol;
            rim.effectDistance = new Vector2(1.6f, -1.6f);

            Text lbl = CreateLabel(rect, "Text", font, fontSize, FontStyle.Bold, TextAnchor.MiddleCenter, Color.white, text);
            Outline txtOutline = lbl.gameObject.AddComponent<Outline>();
            txtOutline.effectColor = new Color(0f, 0f, 0f, 0.92f);
            txtOutline.effectDistance = new Vector2(1.2f, -1.2f);
            return lbl;
        }

        public void SetLayoutTarget(Vector2 pos, float rotZ, float scale)
        {
            _targetPos = pos;
            _targetRotZ = rotZ;
            _targetScale = scale;
        }

        public void SnapToLayoutTarget()
        {
            if (Rect == null) return;
            Rect.anchoredPosition = _targetPos;
            Rect.localRotation = Quaternion.Euler(0f, 0f, _targetRotZ);
            Rect.localScale = Vector3.one * _targetScale;
        }

        public Vector2 GetTopCenterScreenPosition()
        {
            if (Rect == null) return Vector2.zero;
            Vector3 worldTopCenter = Rect.TransformPoint(new Vector3(0f, Rect.rect.height * 0.5f, 0f));
            Canvas canvas = GetComponentInParent<Canvas>();
            if (canvas != null && canvas.rootCanvas != null)
                canvas = canvas.rootCanvas;
            Camera cam = (canvas != null && canvas.renderMode != RenderMode.ScreenSpaceOverlay)
                ? canvas.worldCamera
                : null;
            return RectTransformUtility.WorldToScreenPoint(cam, worldTopCenter);
        }

        public void SetPlayableState(bool playable, bool selected)
        {
            _isPlayable = playable;
            _isSelected = selected;
            if (_costText != null)
                _costText.color = playable ? new Color(0.84f, 0.96f, 1.0f, 1f) : new Color(1.0f, 0.45f, 0.45f, 1f);
        }

        private void Update()
        {
            if (Rect == null) return;

            float k = 1f - Mathf.Exp(-14f * Time.deltaTime);
            Vector2 destPos = _targetPos;
            float destRot = _targetRotZ;
            float destScale = _targetScale;

            if (_isDragging)
            {
                if (AnchorCardDuringDrag)
                {
                    destPos = _targetPos + new Vector2(0f, 92f);
                    destRot = 0f;
                    destScale = 1.08f;
                }
                else
                {
                    destPos = _targetPos + new Vector2(0f, 96f);
                    destRot = 0f;
                    destScale = 1.12f;
                }
            }
            else if (_isSelected)
            {
                destPos.y += 64f;
                destRot = 0f;
                destScale = 1.20f;
            }
            else if (_isHovered)
            {
                destPos.y += 74f;
                destRot = 0f;
                destScale = 1.26f;
            }

            Rect.anchoredPosition = Vector2.Lerp(Rect.anchoredPosition, destPos, k);
            Rect.localRotation = Quaternion.Slerp(Rect.localRotation, Quaternion.Euler(0f, 0f, destRot), k);
            Rect.localScale = Vector3.Lerp(Rect.localScale, Vector3.one * destScale, k);

            if (_playableGlow != null)
            {
                if (_isDragging && AnchorCardDuringDrag)
                {
                    _playableGlow.enabled = true;
                    float pulse = 0.5f + 0.5f * Mathf.Sin(Time.time * 7f);
                    _playableGlow.color = Color.Lerp(
                        new Color(1f, 0.85f, 0.24f, 0.72f),
                        new Color(1f, 0.85f, 0.24f, 0.96f),
                        pulse);
                }
                else if (_isSelected || _isDragging)
                {
                    _playableGlow.enabled = true;
                    _playableGlow.color = new Color(1.0f, 0.84f, 0.24f, 0.95f);
                }
                else if (_isPlayable)
                {
                    _playableGlow.enabled = true;
                    float pulse = 0.65f + 0.35f * Mathf.Sin(Time.time * 4f);
                    _playableGlow.color = new Color(0.22f, 0.88f, 1.0f, 0.62f * pulse);
                }
                else
                {
                    _playableGlow.enabled = false;
                }
            }
        }

        public void OnPointerEnter(PointerEventData eventData)
        {
            _isHovered = true;
            _owner?.OnCardHovered(this, true);
        }

        public void OnPointerExit(PointerEventData eventData)
        {
            _isHovered = false;
            _owner?.OnCardHovered(this, false);
        }

        public void OnPointerClick(PointerEventData eventData)
        {
            if (_isDragging) return;
            _owner?.OnCardClicked(this, eventData.button);
        }

        public void OnBeginDrag(PointerEventData eventData)
        {
            if (eventData.button != PointerEventData.InputButton.Left || !_isPlayable) return;
            _isDragging = true;
            EnsureCanvasGroup().blocksRaycasts = false;
            transform.SetAsLastSibling();
            _owner?.OnCardBeginDrag(this, eventData.position);
        }

        public void OnDrag(PointerEventData eventData)
        {
            if (!_isDragging) return;
            EnsureCanvasGroup().blocksRaycasts = false;
            _owner?.OnCardDrag(this, eventData.position);
        }

        public void OnEndDrag(PointerEventData eventData)
        {
            if (!_isDragging) return;
            _isDragging = false;
            EnsureCanvasGroup().blocksRaycasts = true;
            _owner?.OnCardEndDrag(this, eventData.position);
        }
    }
}
