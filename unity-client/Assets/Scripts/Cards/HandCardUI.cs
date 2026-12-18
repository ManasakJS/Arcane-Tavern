using ArcaneTavern.Net;
using ArcaneTavern.UI;
using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.UI;

namespace ArcaneTavern.Cards
{
    public enum HandCardAvailability { Pending, Ready, Unavailable, NotEnoughMana }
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
        private HandCardAvailability _availability;
        private bool _isPlayable => _availability == HandCardAvailability.Ready;
        public HandCardAvailability Availability => _availability;
        private bool _isSelected;
        private bool _isHovered;
        private bool _isDragging;
        private bool _isDiscarding;
        private bool _isDrawingFlight;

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
            SetDim(_filtered);
            _isHovered = false;
            SetDim(_filtered);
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

        private static Sprite _cachedGlowSprite;

        private static float SmoothRange(float edge0, float edge1, float x)
        {
            float t = Mathf.Clamp01((x - edge0) / (edge1 - edge0));
            return t * t * (3f - 2f * t);
        }

        private static Sprite _handGlow;
        internal static Sprite GetRoundedGlowSprite(bool hand = false)
        {
            if (hand && _handGlow != null) return _handGlow;
            if (!hand && _cachedGlowSprite != null) return _cachedGlowSprite;

            const int size = 128;
            const float half = size * 0.5f;
            float radius = hand ? 21f : 26f;
            const float pad = 2.0f;
            var tex = new Texture2D(size, size, TextureFormat.RGBA32, false)
            {
                name = "HandCard_RoundedContourGlow",
                wrapMode = TextureWrapMode.Clamp,
                filterMode = FilterMode.Bilinear,
                hideFlags = HideFlags.DontUnloadUnusedAsset
            };

            var pixels = new Color32[size * size];
            float boxHalf = half - pad - radius;
            for (int y = 0; y < size; y++)
            {
                for (int x = 0; x < size; x++)
                {
                    float px = Mathf.Abs((x + 0.5f) - half) - boxHalf;
                    float py = Mathf.Abs((y + 0.5f) - half) - boxHalf;
                    float ox = Mathf.Max(px, 0f);
                    float oy = Mathf.Max(py, 0f);
                    float sdf = Mathf.Sqrt(ox * ox + oy * oy) + Mathf.Min(Mathf.Max(px, py), 0f) - radius;
                    // The face hides the centre. Put the bright band outside its silhouette.
                    float alpha = hand
                        ? SmoothRange(0f, 8f, -sdf) * (1f - SmoothRange(12f, 17f, -sdf))
                        : SmoothRange(0f, 16f, -sdf) * .58f + SmoothRange(8f, 20f, -sdf) * .42f;
                    pixels[y * size + x] = new Color(1f, 1f, 1f, alpha);
                }
            }

            tex.SetPixels32(pixels);
            tex.Apply(false, true);
            var sprite = Sprite.Create(
                tex,
                new Rect(0, 0, size, size),
                new Vector2(0.5f, 0.5f),
                100f,
                0,
                SpriteMeshType.FullRect,
                new Vector4(34f, 34f, 34f, 34f));
            sprite.hideFlags = HideFlags.DontUnloadUnusedAsset;
            if (hand) _handGlow = sprite;
            else _cachedGlowSprite = sprite;
            return sprite;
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

            // 1. Playable / Selection visible soft-white contour halo hugging PaintedCardFace (482:764 aspect inside 162x232)
            float paintedW = rect.sizeDelta.y * (482f / 764f);
            float insetX = Mathf.Max(0f, (rect.sizeDelta.x - paintedW) * 0.5f);
            GameObject glowGo = new GameObject("PlayableGlow");
            glowGo.transform.SetParent(rect, false);
            RectTransform glowRect = glowGo.AddComponent<RectTransform>();
            glowRect.anchorMin = Vector2.zero;
            glowRect.anchorMax = Vector2.one;
            glowRect.offsetMin = new Vector2(insetX - 14f, -14f);
            glowRect.offsetMax = new Vector2(-insetX + 14f, 14f);
            _playableGlow = glowGo.AddComponent<Image>();
            _playableGlow.sprite = GetRoundedGlowSprite(hand: true);
            _playableGlow.type = Image.Type.Sliced;
            _playableGlow.enabled = false;
            _playableGlow.raycastTarget = false;

            _borderImage = gameObject.AddComponent<Image>();
            _borderImage.color = Color.clear;
            _borderImage.raycastTarget = true;
            _baseCost = def.cost;
            _effectiveCost = null;
            var face = new PaintedCardFace(rect, font);
            face.Bind(def, atk, hp, artwork: art);
            face.EmphasizeOpeningCost(inHand: true);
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

            Text t = go.AddComponent<ReadableText>();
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

        private GameObject _dim;
        private bool _filtered;

        internal void SetDim(bool dim)
        {
            _filtered = dim;
            if (!_dim && dim)
            {
                _dim = new GameObject("HandFilterShade", typeof(RectTransform), typeof(UnityEngine.UI.Image));
                var r = (RectTransform)_dim.transform;
                r.SetParent(transform,false);
                r.anchorMin = Vector2.zero;
                r.anchorMax = Vector2.one;
                r.offsetMin = r.offsetMax = Vector2.zero;
                var img = _dim.GetComponent<UnityEngine.UI.Image>();
                img.raycastTarget = false;
                img.color = new Color(.025f,.02f,.06f,.62f);
            }
            if (_dim) _dim.SetActive(dim && !_isHovered && !_isDragging && !_isSelected);
        }

        public static HandCardAvailability ClassifyServerAvailability(PlayableHandOptionDto option, bool paused=false)
        {
            if (paused || option == null) return HandCardAvailability.Pending;
            if (option.valid) return HandCardAvailability.Ready;
            return string.Equals(option.reason, "Not enough mana", System.StringComparison.OrdinalIgnoreCase)
                ? HandCardAvailability.NotEnoughMana : HandCardAvailability.Unavailable;
        }

        public void SetPlayableState(bool playable, bool selected) =>
            SetAvailability(playable ? HandCardAvailability.Ready : HandCardAvailability.Unavailable, selected);

        public void SetAvailability(HandCardAvailability availability, bool selected)
        {
            _availability = availability;
            SetSelection(selected);
            RefreshCostTextColor();
        }

        public void SetSelection(bool selected)
        {
            _isSelected = selected;
            SetDim(_filtered);
            UpdatePlayableGlow();
        }

        private void UpdatePlayableGlow()
        {
            if (_playableGlow == null) return;
            _playableGlow.enabled = _isPlayable || _isSelected || _isDragging;
            if (_isSelected || _isDragging)
                _playableGlow.color = new Color(1f,.86f,.38f,.84f);
            else if (_isPlayable)
                _playableGlow.color = new Color(.18f,1f,.54f,.88f);
        }

        private void RefreshCostTextColor()
        {
            if (_costText == null) return;
            if (_availability == HandCardAvailability.NotEnoughMana)
                _costText.color = new Color(.99f,.54f,.50f,1f);
            else if (_availability == HandCardAvailability.Unavailable)
                _costText.color = new Color(.77f,.82f,.88f,1f);
            else if (_availability == HandCardAvailability.Pending)
                _costText.color = new Color(.87f,.92f,.98f,1f);
            else if (_effectiveCost.HasValue && _effectiveCost.Value < _baseCost)
                _costText.color = new Color(0.42f, 1.0f, 0.56f, 1f);
            else if (_effectiveCost.HasValue && _effectiveCost.Value > _baseCost)
                _costText.color = new Color(1.0f, 0.68f, 0.38f, 1f);
            else
                _costText.color = new Color(0.84f, 0.96f, 1.0f, 1f);
        }

        public void PlayDrawFlightFrom(Vector2 deckLocalPos, float delaySeconds = 0f, float duration = 0.30f)
        {
            if (_isDiscarding || Rect == null) return;
            _isDrawingFlight = true;
            Rect.anchoredPosition = deckLocalPos;
            Rect.localRotation = Quaternion.Euler(0f, 0f, -18f);
            Rect.localScale = Vector3.one * 0.26f;
            if (_canvasGroup != null) _canvasGroup.alpha = delaySeconds > 0.001f ? 0f : 0.85f;
            StartCoroutine(CoDrawFlight(deckLocalPos, Mathf.Max(0f, delaySeconds), Mathf.Max(0.12f, duration)));
        }

        private System.Collections.IEnumerator CoDrawFlight(Vector2 startPos, float delay, float duration)
        {
            if (delay > 0f)
                yield return new WaitForSeconds(delay);

            if (_isDiscarding || Rect == null)
            {
                _isDrawingFlight = false;
                yield break;
            }

            if (_canvasGroup != null) _canvasGroup.alpha = 1f;
            Quaternion startRot = Quaternion.Euler(0f, 0f, -18f);
            Vector3 startScale = Vector3.one * 0.26f;
            float elapsed = 0f;

            while (elapsed < duration && !_isDiscarding && Rect != null)
            {
                elapsed += Time.deltaTime;
                float t = Mathf.Clamp01(elapsed / duration);
                float ease = 1f - Mathf.Pow(1f - t, 3f);
                Vector2 pos = Vector2.Lerp(startPos, _targetPos, ease);
                pos.y += Mathf.Sin(t * Mathf.PI) * 68f;
                Rect.anchoredPosition = pos;
                Rect.localRotation = Quaternion.Slerp(startRot, Quaternion.Euler(0f, 0f, _targetRotZ), ease);
                Rect.localScale = Vector3.Lerp(startScale, Vector3.one * _targetScale, ease);
                yield return null;
            }

            _isDrawingFlight = false;
        }

        public void PlayDiscardAnimation(Vector2 targetAnchoredPos, float duration = 0.24f)
        {
            if (_isDiscarding) return;
            _isDiscarding = true;
            _isHovered = false;
            SetDim(_filtered);
            _isDragging = false;
            SetDim(_filtered);
            _isSelected = false;
            if (_canvasGroup != null)
                _canvasGroup.blocksRaycasts = false;
            StartCoroutine(CoDiscardToGraveyard(targetAnchoredPos, Mathf.Max(0.08f, duration)));
        }

        private System.Collections.IEnumerator CoDiscardToGraveyard(Vector2 targetPos, float duration)
        {
            Vector2 startPos = Rect != null ? Rect.anchoredPosition : Vector2.zero;
            Quaternion startRot = Rect != null ? Rect.localRotation : Quaternion.identity;
            Vector3 startScale = Rect != null ? Rect.localScale : Vector3.one;
            Quaternion endRot = Quaternion.Euler(0f, 0f, -26f);
            Vector3 endScale = Vector3.one * 0.34f;
            float elapsed = 0f;

            while (elapsed < duration)
            {
                elapsed += Time.deltaTime;
                float t = Mathf.Clamp01(elapsed / duration);
                float ease = t * t * (3f - 2f * t);
                if (Rect != null)
                {
                    Vector2 pos = Vector2.Lerp(startPos, targetPos, ease);
                    pos.y += Mathf.Sin(t * Mathf.PI) * 54f;
                    Rect.anchoredPosition = pos;
                    Rect.localRotation = Quaternion.Slerp(startRot, endRot, ease);
                    Rect.localScale = Vector3.Lerp(startScale, endScale, ease);
                }
                if (_canvasGroup != null)
                    _canvasGroup.alpha = Mathf.Lerp(1f, 0f, Mathf.Clamp01((t - 0.15f) / 0.85f));
                yield return null;
            }

            Destroy(gameObject);
        }

        private void Update()
        {
            if (Rect == null || _isDiscarding || _isDrawingFlight) return;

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

            UpdatePlayableGlow();
        }

        public void OnPointerEnter(PointerEventData eventData)
        {
            _isHovered = true;
            SetDim(_filtered);
            _owner?.OnCardHovered(this, true);
        }

        public void OnPointerExit(PointerEventData eventData)
        {
            _isHovered = false;
            SetDim(_filtered);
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
            SetDim(_filtered);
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
            SetDim(_filtered);
            EnsureCanvasGroup().blocksRaycasts = true;
            _owner?.OnCardEndDrag(this, eventData.position);
        }
    }
}
