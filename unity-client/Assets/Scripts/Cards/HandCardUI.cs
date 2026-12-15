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
        public bool IsDragging => _isDragging;

        private HandControllerUI _owner;
        private CanvasGroup _canvasGroup;
        private Image _playableGlow;
        private Image _borderImage;
        private Text _costText;
        private int _baseCost;
        private int? _effectiveCost;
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
            var local = instance.def;
            var def = StreamingCardCatalog.GetCard(local.id) ?? new EngineCardDefinition
            {
                id = local.id, name = local.name, nameEn = local.nameEn, type = local.type,
                color = local.color, cost = local.cost, rarity = local.rarity, description = local.description
            };
            BuildCommonVisuals(rect, owner, def, instance.currentAttack, instance.currentHealth,
                CardCatalogLoader.GetArtwork(local.id));
        }

        private void BuildVisualsServer(ServerCardInstance card, RectTransform rect, HandControllerUI owner)
        {
            ServerCard = card;
            EngineCardDefinition def = StreamingCardCatalog.GetCard(card.cardId);
            if (def == null) def = new EngineCardDefinition { id = card.cardId, name = card.cardId };
            BuildCommonVisuals(rect, owner, def, def.attack, def.health);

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
                tRect.anchoredPosition = new Vector2(12f, -41f);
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
            EngineCardDefinition def, int atk, int hp, Texture2D art = null)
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

            _borderImage = gameObject.AddComponent<Image>();
            _borderImage.color = Color.clear;
            _borderImage.raycastTarget = true;
            _baseCost = def.cost;
            _effectiveCost = null;
            var face = new PaintedCardFace(rect, font);
            face.Bind(def, atk, hp, artwork: art);
            _costText = face.Cost;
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

        public void SetEffectiveCost(int? effectiveCost)
        {
            _effectiveCost = effectiveCost;
            if (_costText != null)
            {
                _costText.text = (effectiveCost ?? _baseCost).ToString();
                RefreshCostTextColor();
            }
        }

        public void SetPlayableState(bool playable, bool selected)
        {
            _isPlayable = playable;
            _isSelected = selected;
            RefreshCostTextColor();
        }

        private void RefreshCostTextColor()
        {
            if (_costText == null) return;
            if (!_isPlayable)
                _costText.color = new Color(1.0f, 0.45f, 0.45f, 1f);
            else if (_effectiveCost.HasValue && _effectiveCost.Value < _baseCost)
                _costText.color = new Color(0.42f, 1.0f, 0.56f, 1f);
            else if (_effectiveCost.HasValue && _effectiveCost.Value > _baseCost)
                _costText.color = new Color(1.0f, 0.68f, 0.38f, 1f);
            else
                _costText.color = new Color(0.84f, 0.96f, 1.0f, 1f);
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
