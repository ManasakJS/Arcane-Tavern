using System;
using System.Collections;
using System.Collections.Generic;
using ArcaneTavern.Net;
using ArcaneTavern.UI;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.UI;

namespace ArcaneTavern.Cards
{
    /// <summary>
    /// Tactile 3D physical card rendered on temple arena slots, supporting both offline showcase
    /// and live server-driven MinionInstance state (painted rarity frames, Armor, Tapped, Attacking, Statuses).
    /// </summary>
    public class BoardCard3DView : MonoBehaviour
    {
        private static readonly int BaseColorId = Shader.PropertyToID("_BaseColor");
        private static readonly int BaseMapId = Shader.PropertyToID("_BaseMap");

        public CardInstance Instance { get; private set; }
        public ServerMinionInstance ServerMinion { get; private set; }
        public string CardId { get; private set; }
        public string InstanceId => ServerMinion != null ? ServerMinion.instanceId : (Instance != null ? Instance.instanceId.ToString() : string.Empty);
        public bool IsPlayerOwner => ServerMinion != null ? ServerMinion.ownerId == "player" : (Instance != null && Instance.isPlayerOwner);
        public int SlotIndex => ServerMinion != null ? ServerMinion.slotIndex : (Instance != null ? Instance.slotIndex : -1);

        private Vector3 _restPosition;
        private Transform _visualRoot;
        private BoxCollider _boxCollider;
        private Renderer _chassisRenderer;
        private Renderer _trimRenderer;
        private Renderer _frameOverlayRenderer;
        private Renderer _artRenderer;
        private Renderer _auraRenderer;
        private Material _artInstanceMat;
        private Material _frameOverlayMat;
        private MaterialPropertyBlock _propBlock;

        private Text _costText;
        private Text _nameText;
        private Text _attackText;
        private Text _healthText;
        private GameObject _armorBadge;
        private Text _armorText;
        private GameObject _centerTag;

        private struct BadgePill
        {
            public GameObject Go;
            public Image Bg;
            public Outline Rim;
            public Text Label;
        }

        private readonly List<BadgePill> _statusPills = new List<BadgePill>(4);
        private readonly List<BadgePill> _keywordPills = new List<BadgePill>(3);

        private readonly Image[] _combatBorderBars = new Image[4];
        private GameObject _combatPillGo;
        private Image _combatPillBg;
        private Outline _combatPillRim;
        private Text _combatPillText;
        private GameObject _pairBadgeGo;
        private Image _pairBadgeBg;
        private Text _pairBadgeText;
        private Image _statusVeilOverlay;
        private Image _inactiveDimOverlay;
        private GameObject _zzzBadgeGo;
        private GameObject _abilityPillGo;

        private bool _isHovered;
        private bool _isSelected;
        private bool _isAttackTarget;
        private bool _isBuffTarget;
        private bool _isDeclaredAttacker;
        private bool _isDeclaredBlocker;
        private bool _isBlockable;
        private bool _isAttackable;
        private bool _isValidBlockTarget;
        private bool _dimmedForBlockSelection;
        private bool _hasValidAbility;
        private bool _dimInactive;
        private bool _isTapped;
        private bool _isBusyAnimating;
        private bool _isDying;

        private bool _isFlying;
        private bool _isFrozen;
        private bool _isAsleep;
        private bool _suppressSleepVisual;
        private bool _hasBurn;
        private bool _hasBleed;
        private bool _hasPoison;
        private bool _hasWet;
        private int _combatPairNumber;
        private Color _combatPairColor;
        private float _bobPhase;

        public Vector3 RestPosition => _restPosition;
        public bool IsDying => _isDying;

        public static BoardCard3DView Create(
            CardInstance instance,
            Vector3 slotWorldPos,
            Transform parent,
            Material frameBaseMat,
            Material artBaseMat,
            Material auraBaseMat)
        {
            GameObject rootGo = new GameObject($"BoardCard_{(instance.isPlayerOwner ? "P" : "E")}{instance.slotIndex}_{instance.def.id}");
            rootGo.transform.SetParent(parent, false);
            Vector3 restPos = new Vector3(slotWorldPos.x, 0.052f, slotWorldPos.z);
            rootGo.transform.position = restPos;

            BoxCollider col = rootGo.AddComponent<BoxCollider>();
            col.center = new Vector3(0f, 0.04f, 0f);
            col.size = new Vector3(1.04f, 0.16f, 1.34f);

            BoardCard3DView view = rootGo.AddComponent<BoardCard3DView>();
            view.InitializeOffline(instance, restPos, frameBaseMat, artBaseMat, auraBaseMat);
            return view;
        }

        public static BoardCard3DView CreateFromServer(
            ServerMinionInstance minion,
            Vector3 slotWorldPos,
            Transform parent,
            Material frameBaseMat,
            Material artBaseMat,
            Material auraBaseMat)
        {
            GameObject rootGo = new GameObject($"BoardCard_{(minion.ownerId == "player" ? "P" : "E")}{minion.slotIndex}_{minion.cardId}");
            rootGo.transform.SetParent(parent, false);
            Vector3 restPos = new Vector3(slotWorldPos.x, 0.052f, slotWorldPos.z);
            rootGo.transform.position = restPos;

            BoxCollider col = rootGo.AddComponent<BoxCollider>();
            col.center = new Vector3(0f, 0.04f, 0f);
            col.size = new Vector3(1.04f, 0.16f, 1.34f);

            BoardCard3DView view = rootGo.AddComponent<BoardCard3DView>();
            view.InitializeFromServer(minion, restPos, frameBaseMat, artBaseMat, auraBaseMat);
            return view;
        }

        private void InitializeOffline(
            CardInstance instance,
            Vector3 restPos,
            Material frameBaseMat,
            Material artBaseMat,
            Material auraBaseMat)
        {
            Instance = instance;
            CardId = instance.def.id;
            _isFlying = StreamingCardCatalog.GetCard(CardId)?.keywords?.Exists(
                key => string.Equals(key, "FLYING", StringComparison.OrdinalIgnoreCase)) ?? false;
            BuildVisualHierarchy(
                restPos,
                instance.def.rarity,
                true,
                CardCatalogLoader.GetArtwork(instance.def.id),
                instance.def.GetAccentColor(),
                instance.def.GetRarityColor(),
                frameBaseMat,
                artBaseMat,
                auraBaseMat);
            RefreshStats();
        }

        private void InitializeFromServer(
            ServerMinionInstance minion,
            Vector3 restPos,
            Material frameBaseMat,
            Material artBaseMat,
            Material auraBaseMat)
        {
            ServerMinion = minion;
            CardId = minion.cardId;
            EngineCardDefinition def = StreamingCardCatalog.GetCard(minion.cardId);
            string rarity = def?.rarity ?? "COMMON";
            Color accentCol = def != null ? def.GetAccentColor() : new Color(0.88f, 0.72f, 0.34f, 1f);
            Color rarityCol = def != null ? def.GetRarityColor() : new Color(0.70f, 0.56f, 0.36f, 1f);
            Texture2D artTex = StreamingCardCatalog.GetCardArtTexture(minion.cardId);

            BuildVisualHierarchy(
                restPos,
                rarity,
                true,
                artTex,
                accentCol,
                rarityCol,
                frameBaseMat,
                artBaseMat,
                auraBaseMat);
            SyncFromServer(minion, null);
        }

        private void BuildVisualHierarchy(
            Vector3 restPos,
            string rarity,
            bool isCreature,
            Texture2D artTex,
            Color accentCol,
            Color rarityCol,
            Material frameBaseMat,
            Material artBaseMat,
            Material auraBaseMat)
        {
            _restPosition = restPos;
            _propBlock = new MaterialPropertyBlock();
            _boxCollider = GetComponent<BoxCollider>();

            GameObject visualGo = new GameObject("VisualRoot");
            visualGo.transform.SetParent(transform, false);
            _visualRoot = visualGo.transform;

            // 1. Dark metallic slab (matches arenaSlotCoords.ts 1.0 x 1.3 proportions)
            GameObject chassis = CreateChildPrimitive(PrimitiveType.Cube, "Chassis", _visualRoot, Vector3.zero, new Vector3(1.00f, 0.042f, 1.30f), frameBaseMat);
            _chassisRenderer = chassis.GetComponent<Renderer>();
            _propBlock.SetColor(BaseColorId, new Color(0.11f, 0.12f, 0.16f, 1f));
            _chassisRenderer.SetPropertyBlock(_propBlock);

            // 2. Rarity metallic trim rim
            GameObject trim = CreateChildPrimitive(PrimitiveType.Cube, "GoldTrimFrame", _visualRoot, new Vector3(0f, -0.005f, 0f), new Vector3(1.04f, 0.028f, 1.34f), frameBaseMat);
            _trimRenderer = trim.GetComponent<Renderer>();
            _propBlock.SetColor(BaseColorId, rarityCol);
            _trimRenderer.SetPropertyBlock(_propBlock);

            // 3. LoR Sculpted Token Artwork Quad (larger full-bleed art focus)
            GameObject artGo = CreateChildPrimitive(PrimitiveType.Quad, "ArtworkQuad", _visualRoot, new Vector3(0f, 0.023f, 0.12f), new Vector3(0.90f, 0.98f, 1f), artBaseMat);
            artGo.transform.localRotation = Quaternion.Euler(90f, 0f, 0f);
            _artRenderer = artGo.GetComponent<Renderer>();
            _artRenderer.shadowCastingMode = ShadowCastingMode.Off;
            if (artBaseMat != null)
            {
                _artInstanceMat = new Material(artBaseMat);
                if (artTex != null)
                {
                    _artInstanceMat.SetTexture(BaseMapId, artTex);
                    _artInstanceMat.SetColor(BaseColorId, Color.white);
                }
                else
                {
                    _artInstanceMat.SetColor(BaseColorId, accentCol);
                }
                _artRenderer.sharedMaterial = _artInstanceMat;
            }

            // 4. Painted Frame Overlay (from web painted-frame-*.png)
            Texture2D frameTex = StreamingCardCatalog.GetPaintedFrameTexture(rarity, isCreature);
            if (frameTex != null && artBaseMat != null)
            {
                GameObject frameGo = CreateChildPrimitive(PrimitiveType.Quad, "PaintedFrameTop", _visualRoot, new Vector3(0f, 0.024f, 0f), new Vector3(0.99f, 1.29f, 1f), artBaseMat);
                frameGo.transform.localRotation = Quaternion.Euler(90f, 0f, 0f);
                _frameOverlayRenderer = frameGo.GetComponent<Renderer>();
                _frameOverlayRenderer.shadowCastingMode = ShadowCastingMode.Off;

                _frameOverlayMat = new Material(Shader.Find("Universal Render Pipeline/Unlit"));
                _frameOverlayMat.SetTexture(BaseMapId, frameTex);
                _frameOverlayMat.SetColor(BaseColorId, Color.white);
                _frameOverlayMat.SetFloat("_Surface", 1f);
                _frameOverlayMat.SetOverrideTag("RenderType", "Transparent");
                _frameOverlayMat.SetInt("_SrcBlend", (int)BlendMode.SrcAlpha);
                _frameOverlayMat.SetInt("_DstBlend", (int)BlendMode.OneMinusSrcAlpha);
                _frameOverlayMat.SetInt("_ZWrite", 0);
                _frameOverlayMat.EnableKeyword("_SURFACE_TYPE_TRANSPARENT");
                _frameOverlayMat.renderQueue = (int)RenderQueue.Transparent - 1;
                _frameOverlayRenderer.sharedMaterial = _frameOverlayMat;
            }

            // 5. Flat additive status aura under the card
            GameObject auraGo = CreateChildPrimitive(PrimitiveType.Quad, "StatusAuraQuad", _visualRoot, new Vector3(0f, -0.015f, 0f), new Vector3(1.20f, 1.50f, 1f), auraBaseMat);
            auraGo.transform.localRotation = Quaternion.Euler(90f, 0f, 0f);
            _auraRenderer = auraGo.GetComponent<Renderer>();
            _auraRenderer.shadowCastingMode = ShadowCastingMode.Off;
            _auraRenderer.receiveShadows = false;

            BuildWorldStatCanvas();
        }

        private void BuildWorldStatCanvas()
        {
            GameObject canvasGo = new GameObject("WorldStatCanvas");
            canvasGo.transform.SetParent(_visualRoot, false);
            canvasGo.transform.localPosition = new Vector3(0f, 0.029f, 0f);
            canvasGo.transform.localRotation = Quaternion.Euler(90f, 0f, 0f);
            canvasGo.transform.localScale = Vector3.one * 0.005f;

            Canvas canvas = canvasGo.AddComponent<Canvas>();
            canvas.renderMode = RenderMode.WorldSpace;
            canvas.sortingOrder = 2;

            RectTransform rootRect = canvasGo.GetComponent<RectTransform>();
            rootRect.sizeDelta = new Vector2(200f, 260f);

            Font font = ArenaFontProvider.GetFont();

            var card = StreamingCardCatalog.GetCard(CardId);
            if (card != null)
            {
                var panel = new GameObject("ManaPaper", typeof(RectTransform), typeof(RawImage));
                var bg = panel.GetComponent<RawImage>();
                bg.raycastTarget = false;
                bg.rectTransform.SetParent(rootRect, false);
                bg.rectTransform.anchoredPosition = new Vector2(0, -60);
                bg.rectTransform.sizeDelta = new Vector2(171, 64);
                bg.texture = PaintedCardFace.Wash(card);
                var line = UiFactory.CreateFixedText(rootRect, "TypeAndTribe", font, 10, FontStyle.Bold,
                    TextAnchor.MiddleCenter, Color.white, PaintedCardFace.TypeLine(card),
                    new Vector2(.5f,.5f), new Vector2(0,-15), new Vector2(140,17));
                line.resizeTextForBestFit = true;
                line.resizeTextMinSize = 7;
                line.resizeTextMaxSize = 10;
                line.gameObject.AddComponent<Outline>().effectColor = Color.black;
            }

            // Status tint veil (Freeze frost / Sleep purple / Burn ember / Bleed crimson / Poison venom / Wet aqua)
            GameObject veilGo = new GameObject("StatusVeilOverlay");
            veilGo.transform.SetParent(rootRect, false);
            RectTransform veilRect = veilGo.AddComponent<RectTransform>();
            veilRect.anchorMin = Vector2.zero;
            veilRect.anchorMax = Vector2.one;
            veilRect.offsetMin = Vector2.zero;
            veilRect.offsetMax = Vector2.zero;
            _statusVeilOverlay = veilGo.AddComponent<Image>();
            _statusVeilOverlay.color = Color.clear;
            _statusVeilOverlay.raycastTarget = false;

            // Dim overlay when inactive/tapped during combat
            GameObject dimGo = new GameObject("InactiveDimOverlay");
            dimGo.transform.SetParent(rootRect, false);
            RectTransform dimRect = dimGo.AddComponent<RectTransform>();
            dimRect.anchorMin = Vector2.zero;
            dimRect.anchorMax = Vector2.one;
            dimRect.offsetMin = Vector2.zero;
            dimRect.offsetMax = Vector2.zero;
            _inactiveDimOverlay = dimGo.AddComponent<Image>();
            _inactiveDimOverlay.color = new Color(0.03f, 0.04f, 0.08f, 0f);
            _inactiveDimOverlay.raycastTarget = false;

            // High-Contrast Perimeter Glow Frame (Top/Bottom/Left/Right bars rendered above card face)
            Vector4[] barAnchors =
            {
                new Vector4(0f, 1f, 1f, 1f), // Top
                new Vector4(0f, 0f, 1f, 0f), // Bottom
                new Vector4(0f, 0f, 0f, 1f), // Left
                new Vector4(1f, 0f, 1f, 1f)  // Right
            };
            Vector4[] barOffsets =
            {
                new Vector4(-4f, -7f, 4f, 4f),
                new Vector4(-4f, -4f, 4f, 7f),
                new Vector4(-4f, -4f, 7f, 4f),
                new Vector4(-7f, -4f, 4f, 4f)
            };
            for (int b = 0; b < 4; b++)
            {
                GameObject barGo = new GameObject($"CombatRim_{b}");
                barGo.transform.SetParent(rootRect, false);
                RectTransform br = barGo.AddComponent<RectTransform>();
                br.anchorMin = new Vector2(barAnchors[b].x, barAnchors[b].y);
                br.anchorMax = new Vector2(barAnchors[b].z, barAnchors[b].w);
                br.offsetMin = new Vector2(barOffsets[b].x, barOffsets[b].y);
                br.offsetMax = new Vector2(barOffsets[b].z, barOffsets[b].w);
                _combatBorderBars[b] = barGo.AddComponent<Image>();
                _combatBorderBars[b].color = Color.clear;
                _combatBorderBars[b].raycastTarget = false;
            }

            // Nameplate (sculpted obsidian pill)
            GameObject plateGo = new GameObject("Nameplate");
            plateGo.transform.SetParent(rootRect, false);
            RectTransform plateRect = plateGo.AddComponent<RectTransform>();
            plateRect.anchoredPosition = new Vector2(0f, -80f);
            plateRect.sizeDelta = new Vector2(182f, 34f);
            Image plateImg = plateGo.AddComponent<Image>();
            plateImg.sprite = FantasyUiArt.PillSprite;
            plateImg.type = Image.Type.Sliced;
            plateImg.color = new Color(0.06f, 0.07f, 0.11f, 0.92f);
            plateImg.raycastTarget = false;

            GameObject nameGo = new GameObject("CardName");
            nameGo.transform.SetParent(plateRect, false);
            RectTransform nameRect = nameGo.AddComponent<RectTransform>();
            nameRect.anchorMin = Vector2.zero;
            nameRect.anchorMax = Vector2.one;
            nameRect.offsetMin = new Vector2(8f, 2f);
            nameRect.offsetMax = new Vector2(-8f, -2f);
            _nameText = nameGo.AddComponent<Text>();
            _nameText.font = font;
            _nameText.fontSize = 15;
            _nameText.fontStyle = FontStyle.Bold;
            _nameText.alignment = TextAnchor.MiddleCenter;
            _nameText.color = new Color(0.98f, 0.94f, 0.84f, 1f);
            _nameText.resizeTextForBestFit = true;
            _nameText.resizeTextMinSize = 9;
            _nameText.resizeTextMaxSize = 15;
            _nameText.raycastTarget = false;

            _costText = CreateCornerBadge(rootRect, "ManaBadge", new Vector2(74f, 114f), new Vector2(38f, 38f),
                new Color(0.11f, 0.28f, 0.64f, 0.98f), new Color(0.92f, 0.76f, 0.34f, 1f), font, 21);

            _attackText = CreateCornerBadge(rootRect, "AttackBadge", new Vector2(-72f, -112f), new Vector2(46f, 46f),
                new Color(0.76f, 0.44f, 0.08f, 0.98f), new Color(1.0f, 0.86f, 0.38f, 1f), font, 18);

            _healthText = CreateCornerBadge(rootRect, "HealthBadge", new Vector2(72f, -112f), new Vector2(46f, 46f),
                new Color(0.66f, 0.12f, 0.16f, 0.98f), new Color(1.0f, 0.84f, 0.40f, 1f), font, 18);

            _armorText = CreateCornerBadge(rootRect, "ArmorBadge", new Vector2(78f, -64f), new Vector2(34f, 34f),
                new Color(0.24f, 0.30f, 0.42f, 0.98f), new Color(0.78f, 0.88f, 1.0f, 1f), font, 16);
            _armorBadge = _armorText.transform.parent.gameObject;
            _armorBadge.SetActive(false);

            // CENTER badge
            GameObject centerGo = new GameObject("CenterSlotTag");
            centerGo.transform.SetParent(rootRect, false);
            RectTransform centerRect = centerGo.AddComponent<RectTransform>();
            centerRect.anchoredPosition = new Vector2(0f, 124f);
            centerRect.sizeDelta = new Vector2(86f, 22f);
            Image centerBg = centerGo.AddComponent<Image>();
            centerBg.color = new Color(0.10f, 0.08f, 0.04f, 0.90f);
            centerBg.raycastTarget = false;
            Outline centerOutline = centerGo.AddComponent<Outline>();
            centerOutline.effectColor = new Color(0.96f, 0.78f, 0.30f, 0.95f);
            centerOutline.effectDistance = new Vector2(1.5f, -1.5f);

            GameObject centerLblGo = new GameObject("Label");
            centerLblGo.transform.SetParent(centerRect, false);
            RectTransform cLblRect = centerLblGo.AddComponent<RectTransform>();
            cLblRect.anchorMin = Vector2.zero;
            cLblRect.anchorMax = Vector2.one;
            cLblRect.offsetMin = Vector2.zero;
            cLblRect.offsetMax = Vector2.zero;
            Text cLbl = centerLblGo.AddComponent<Text>();
            cLbl.font = font;
            cLbl.fontSize = 13;
            cLbl.fontStyle = FontStyle.Bold;
            cLbl.alignment = TextAnchor.MiddleCenter;
            cLbl.color = new Color(1.0f, 0.86f, 0.42f, 1f);
            cLbl.text = "CENTER";
            cLbl.raycastTarget = false;
            _centerTag = centerGo;

            // Status Pills Strip (up to 4 pooled color-coded pills above Nameplate: Freeze/Sleep/Bleed/Burn/Wet/Poison/etc.)
            for (int s = 0; s < 4; s++)
            {
                float px = (s % 2 == 0) ? -48f : 48f;
                float py = (s < 2) ? -44f : 11f;
                _statusPills.Add(CreatePillChip(rootRect, $"StatusPill_{s}", new Vector2(px, py), new Vector2(93f, 25f), font, 13));
            }

            // Keyword Pills Strip (up to 3 pooled color-coded pills near top of card art: FLYING/REACH/FIRST_STRIKE/TRAMPLE/etc.)
            for (int k = 0; k < 3; k++)
            {
                float kx = (k - 1) * 65f;
                _keywordPills.Add(CreatePillChip(rootRect, $"KeywordPill_{k}", new Vector2(kx, 68f), new Vector2(63f, 22f), font, 12));
            }

            // Floating Top Combat Status Pill (⚔ พร้อมตี / ⚔ โจมตี! #1 / 🛡 บล็อก #1)
            GameObject pillGo = new GameObject("CombatStatusPill");
            pillGo.transform.SetParent(rootRect, false);
            RectTransform pillRect = pillGo.AddComponent<RectTransform>();
            pillRect.anchoredPosition = new Vector2(0f, 146f);
            pillRect.sizeDelta = new Vector2(132f, 27f);
            _combatPillBg = pillGo.AddComponent<Image>();
            _combatPillBg.sprite = FantasyUiArt.PillSprite;
            _combatPillBg.type = Image.Type.Sliced;
            _combatPillBg.color = new Color(0.06f, 0.55f, 0.36f, 0.96f);
            _combatPillBg.raycastTarget = false;
            _combatPillRim = pillGo.AddComponent<Outline>();
            _combatPillRim.effectColor = new Color(0.95f, 0.95f, 0.95f, 0.90f);
            _combatPillRim.effectDistance = new Vector2(1.5f, -1.5f);

            GameObject pillLblGo = new GameObject("Label");
            pillLblGo.transform.SetParent(pillRect, false);
            RectTransform pillLblRect = pillLblGo.AddComponent<RectTransform>();
            pillLblRect.anchorMin = Vector2.zero;
            pillLblRect.anchorMax = Vector2.one;
            pillLblRect.offsetMin = Vector2.zero;
            pillLblRect.offsetMax = Vector2.zero;
            _combatPillText = pillLblGo.AddComponent<Text>();
            _combatPillText.font = font;
            _combatPillText.fontSize = 13;
            _combatPillText.fontStyle = FontStyle.Bold;
            _combatPillText.alignment = TextAnchor.MiddleCenter;
            _combatPillText.color = Color.white;
            _combatPillText.resizeTextForBestFit = true;
            _combatPillText.resizeTextMinSize = 9;
            _combatPillText.resizeTextMaxSize = 13;
            _combatPillText.raycastTarget = false;
            _combatPillGo = pillGo;
            _combatPillGo.SetActive(false);

            // Combat Pair Number Badge (#1, #2, ...) at top-left
            _pairBadgeText = CreateCornerBadge(rootRect, "CombatPairBadge", new Vector2(-74f, 114f), new Vector2(36f, 36f),
                new Color(1.0f, 0.78f, 0.14f, 0.98f), new Color(0.08f, 0.06f, 0.04f, 1f), font, 17);
            _pairBadgeGo = _pairBadgeText.transform.parent.gameObject;
            _pairBadgeBg = _pairBadgeGo.GetComponent<Image>();
            _pairBadgeGo.SetActive(false);

            // Summoning sickness Zzz badge
            Text zzzLbl = CreateCornerBadge(rootRect, "ZzzBadge", new Vector2(-72f, 112f), new Vector2(44f, 24f),
                new Color(0.12f, 0.16f, 0.28f, 0.94f), new Color(0.62f, 0.78f, 1f, 0.95f), font, 13);
            zzzLbl.text = "Zzz";
            _zzzBadgeGo = zzzLbl.transform.parent.gameObject;
            _zzzBadgeGo.SetActive(false);

            // Activated Ability Ready badge (bottom-center between ATK & HP, never overlaps Status/Combat pills)
            BadgePill abilityPill = CreatePillChip(rootRect, "AbilityReadyPill", new Vector2(0f, -114f), new Vector2(86f, 25f), font, 13);
            ApplyPill(abilityPill, "⚡ สกิล", new Color(0.32f, 0.14f, 0.56f, 0.96f),
                new Color(1.0f, 0.84f, 0.28f, 1f), new Color(1.0f, 0.94f, 0.64f, 1f));
            _abilityPillGo = abilityPill.Go;
            _abilityPillGo.SetActive(false);
        }

        private static BadgePill CreatePillChip(
            RectTransform parent,
            string name,
            Vector2 anchoredPos,
            Vector2 size,
            Font font,
            int fontSize)
        {
            GameObject go = new GameObject(name);
            go.transform.SetParent(parent, false);
            RectTransform rect = go.AddComponent<RectTransform>();
            rect.anchoredPosition = anchoredPos;
            rect.sizeDelta = size;

            Image bg = go.AddComponent<Image>();
            bg.sprite = FantasyUiArt.PillSprite;
            bg.type = Image.Type.Sliced;
            bg.color = new Color(0.10f, 0.12f, 0.18f, 0.95f);
            bg.raycastTarget = false;

            Outline rim = go.AddComponent<Outline>();
            rim.effectColor = new Color(0.85f, 0.85f, 0.85f, 0.9f);
            rim.effectDistance = new Vector2(1.4f, -1.4f);

            GameObject lblGo = new GameObject("Label");
            lblGo.transform.SetParent(rect, false);
            RectTransform lblRect = lblGo.AddComponent<RectTransform>();
            lblRect.anchorMin = Vector2.zero;
            lblRect.anchorMax = Vector2.one;
            lblRect.offsetMin = new Vector2(4f, 1f);
            lblRect.offsetMax = new Vector2(-4f, -1f);

            Text label = lblGo.AddComponent<Text>();
            label.font = font;
            label.fontSize = fontSize;
            label.fontStyle = FontStyle.Bold;
            label.alignment = TextAnchor.MiddleCenter;
            label.color = Color.white;
            label.resizeTextForBestFit = true;
            label.resizeTextMinSize = 8;
            label.resizeTextMaxSize = fontSize;
            label.raycastTarget = false;

            Outline txtOut = lblGo.AddComponent<Outline>();
            txtOut.effectColor = new Color(0f, 0f, 0f, 0.92f);
            txtOut.effectDistance = new Vector2(1.1f, -1.1f);

            go.SetActive(false);
            return new BadgePill { Go = go, Bg = bg, Rim = rim, Label = label };
        }

        private void ApplyManaBadge(EngineCardDefinition def)
        {
            if (!_costText || def == null) return;
            var badge = _costText.transform.parent.GetComponent<Image>();
            badge.sprite = PaintedCardFace.ManaGem(def);
            badge.color = Color.white;
            if (badge.TryGetComponent<Outline>(out var border)) border.enabled = false;
        }

        private static Text CreateCornerBadge(
            RectTransform parent,
            string name,
            Vector2 anchoredPos,
            Vector2 size,
            Color bgCol,
            Color borderCol,
            Font font,
            int fontSize)
        {
            GameObject go = new GameObject(name);
            go.transform.SetParent(parent, false);
            RectTransform rect = go.AddComponent<RectTransform>();
            rect.anchoredPosition = anchoredPos;
            rect.sizeDelta = size;

            Image bg = go.AddComponent<Image>();
            bg.sprite = FantasyUiArt.CircleSprite;
            bg.type = Image.Type.Simple;
            bg.color = bgCol;
            bg.raycastTarget = false;

            Outline rim = go.AddComponent<Outline>();
            rim.effectColor = borderCol;
            rim.effectDistance = new Vector2(2f, -2f);

            GameObject txtGo = new GameObject("Value");
            txtGo.transform.SetParent(rect, false);
            RectTransform txtRect = txtGo.AddComponent<RectTransform>();
            txtRect.anchorMin = Vector2.zero;
            txtRect.anchorMax = Vector2.one;
            txtRect.offsetMin = Vector2.zero;
            txtRect.offsetMax = Vector2.zero;

            Text txt = txtGo.AddComponent<Text>();
            txt.font = font;
            txt.fontSize = fontSize;
            txt.fontStyle = FontStyle.Bold;
            txt.alignment = TextAnchor.MiddleCenter;
            txt.color = Color.white;
            txt.raycastTarget = false;

            Outline txtOutline = txtGo.AddComponent<Outline>();
            txtOutline.effectColor = new Color(0f, 0f, 0f, 0.92f);
            txtOutline.effectDistance = new Vector2(1.5f, -1.5f);

            return txt;
        }

        public void SyncFromServer(ServerMinionInstance minion, ProjectedEffectiveStatsDto effStats)
        {
            ServerMinion = minion;
            if (minion == null) return;

            EngineCardDefinition def = StreamingCardCatalog.GetCard(minion.cardId);
            int atk = effStats != null ? effStats.attack : minion.attack;
            int hp = effStats != null ? effStats.health : minion.health;
            int armor = effStats != null ? effStats.armor : minion.armor;

            if (_costText != null)
                _costText.text = def != null ? def.cost.ToString() : "0";
            ApplyManaBadge(def);

            if (_nameText != null)
                _nameText.text = def != null ? (string.IsNullOrEmpty(def.name) ? def.nameEn : def.name) : minion.cardId;

            if (_attackText != null)
            {
                _attackText.text = atk.ToString();
                _attackText.color = atk > minion.baseAttack
                    ? new Color(0.45f, 1.0f, 0.56f, 1f)
                    : (atk < minion.baseAttack ? new Color(1.0f, 0.56f, 0.42f, 1f) : Color.white);
            }

            if (_healthText != null)
            {
                _healthText.text = hp.ToString();
                if (hp < minion.maxHealth)
                    _healthText.color = new Color(1.0f, 0.46f, 0.46f, 1f);
                else if (hp > minion.baseHealth)
                    _healthText.color = new Color(0.45f, 1.0f, 0.56f, 1f);
                else
                    _healthText.color = Color.white;
            }

            if (_armorBadge != null && _armorText != null)
            {
                _armorBadge.SetActive(armor > 0);
                if (armor > 0) _armorText.text = armor.ToString();
            }

            if (_centerTag != null)
                _centerTag.SetActive(minion.slotIndex == 3);

            _isTapped = minion.tapped;
            if (_bobPhase == 0f)
                _bobPhase = Mathf.Abs((minion.instanceId ?? minion.cardId ?? "card").GetHashCode() % 100) * 0.0628f;

            RefreshKeywordsDisplay(minion, effStats);
            RefreshStatusesDisplay(minion);
        }

        private void RefreshKeywordsDisplay(ServerMinionInstance minion, ProjectedEffectiveStatsDto effStats)
        {
            var kwSet = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            if (effStats?.keywords != null && effStats.keywords.Count > 0)
            {
                for (int i = 0; i < effStats.keywords.Count; i++)
                    if (!string.IsNullOrEmpty(effStats.keywords[i])) kwSet.Add(effStats.keywords[i]);
            }
            else
            {
                if (minion.keywords != null)
                    for (int i = 0; i < minion.keywords.Count; i++)
                        if (!string.IsNullOrEmpty(minion.keywords[i])) kwSet.Add(minion.keywords[i]);
                if (minion.tempKeywords != null)
                    for (int i = 0; i < minion.tempKeywords.Count; i++)
                        if (!string.IsNullOrEmpty(minion.tempKeywords[i])) kwSet.Add(minion.tempKeywords[i]);
            }

            _isFlying = kwSet.Contains("FLYING");

            // Order most tactical keywords first so up to 3 always fit legibly
            string[] priorityOrder =
            {
                "FLYING", "REACH", "FIRST_STRIKE", "TRAMPLE", "DEATHTOUCH",
                "LIFELINK", "VIGILANCE", "ARMOR_PIERCE", "HASTE", "WALL", "UNTIRING", "HEALING"
            };

            int idx = 0;
            for (int p = 0; p < priorityOrder.Length && idx < _keywordPills.Count; p++)
            {
                string kw = priorityOrder[p];
                if (!kwSet.Contains(kw)) continue;
                if (TryGetKeywordBadgeStyle(kw, out string label, out Color bg, out Color rim))
                {
                    ApplyPill(_keywordPills[idx++], label, bg, rim, Color.white);
                }
            }

            for (int i = idx; i < _keywordPills.Count; i++)
                _keywordPills[i].Go.SetActive(false);

            // Re-center active keyword pills cleanly along y=68
            if (idx == 1)
                _keywordPills[0].Go.GetComponent<RectTransform>().anchoredPosition = new Vector2(0f, 68f);
            else if (idx == 2)
            {
                _keywordPills[0].Go.GetComponent<RectTransform>().anchoredPosition = new Vector2(-33f, 68f);
                _keywordPills[1].Go.GetComponent<RectTransform>().anchoredPosition = new Vector2(33f, 68f);
            }
            else if (idx >= 3)
            {
                _keywordPills[0].Go.GetComponent<RectTransform>().anchoredPosition = new Vector2(-63f, 68f);
                _keywordPills[1].Go.GetComponent<RectTransform>().anchoredPosition = new Vector2(0f, 68f);
                _keywordPills[2].Go.GetComponent<RectTransform>().anchoredPosition = new Vector2(63f, 68f);
            }
        }

        private void RefreshStatusesDisplay(ServerMinionInstance minion)
        {
            StatusEffectsDto st = minion?.statuses;
            _isFrozen = st != null && (st.freeze > 0 || st.innateFreeze);
            bool showSleep = st != null && st.sleep > 0 && !_suppressSleepVisual;
            _isAsleep = showSleep;
            _hasBurn = st != null && st.burn > 0;
            _hasBleed = st != null && (st.bleeding > 0 || st.laceration > 0);
            _hasPoison = st != null && st.poison > 0;
            _hasWet = st != null && st.wet > 0;

            int idx = 0;
            if (st != null)
            {
                if (_isFrozen && idx < _statusPills.Count)
                {
                    string lbl = st.innateFreeze && st.freeze == 0 ? "❄ แช่แข็งถาวร" : (st.freeze > 1 ? $"❄ แช่แข็ง x{st.freeze}" : "❄ แช่แข็ง");
                    ApplyPill(_statusPills[idx++], lbl, new Color(0.06f, 0.36f, 0.62f, 0.96f), new Color(0.54f, 0.94f, 1.0f, 1f), Color.white);
                }
                if (showSleep && idx < _statusPills.Count)
                {
                    string lbl = st.sleep > 1 ? $"Zzz หลับ x{st.sleep}" : "Zzz หลับ";
                    ApplyPill(_statusPills[idx++], lbl, new Color(0.26f, 0.12f, 0.52f, 0.96f), new Color(0.76f, 0.60f, 1.0f, 1f), Color.white);
                }
                if (st.bleeding > 0 && idx < _statusPills.Count)
                {
                    ApplyPill(_statusPills[idx++], $"♦ เลือดไหล {st.bleeding}", new Color(0.56f, 0.06f, 0.10f, 0.96f), new Color(1.0f, 0.42f, 0.42f, 1f), Color.white);
                }
                if (st.laceration > 0 && idx < _statusPills.Count)
                {
                    ApplyPill(_statusPills[idx++], $"✕ ฉีกขาด {st.laceration}", new Color(0.48f, 0.04f, 0.18f, 0.96f), new Color(1.0f, 0.34f, 0.56f, 1f), Color.white);
                }
                if (st.burn > 0 && idx < _statusPills.Count)
                {
                    ApplyPill(_statusPills[idx++], $"▲ เผา {st.burn}", new Color(0.66f, 0.22f, 0.04f, 0.96f), new Color(1.0f, 0.72f, 0.22f, 1f), Color.white);
                }
                if (st.poison > 0 && idx < _statusPills.Count)
                {
                    ApplyPill(_statusPills[idx++], $"☠ พิษ {st.poison}", new Color(0.08f, 0.38f, 0.14f, 0.96f), new Color(0.44f, 1.0f, 0.50f, 1f), Color.white);
                }
                if (st.wet > 0 && idx < _statusPills.Count)
                {
                    ApplyPill(_statusPills[idx++], $"~ เปียก {st.wet}", new Color(0.06f, 0.30f, 0.58f, 0.96f), new Color(0.42f, 0.84f, 1.0f, 1f), Color.white);
                }
                if ((st.vulnerable > 0 || st.innateVulnerable) && idx < _statusPills.Count)
                {
                    string lbl = st.vulnerable > 1 ? $"! เปราะบาง {st.vulnerable}" : "! เปราะบาง";
                    ApplyPill(_statusPills[idx++], lbl, new Color(0.54f, 0.34f, 0.04f, 0.96f), new Color(1.0f, 0.86f, 0.32f, 1f), Color.white);
                }
                if (st.weakened > 0 && idx < _statusPills.Count)
                {
                    ApplyPill(_statusPills[idx++], $"▼ อ่อนแรง {st.weakened}", new Color(0.24f, 0.28f, 0.34f, 0.96f), new Color(0.76f, 0.82f, 0.90f, 1f), Color.white);
                }
            }

            if (minion != null)
            {
                if ((minion.souls ?? 0) > 0 && idx < _statusPills.Count)
                    ApplyPill(_statusPills[idx++], $"★{minion.souls} วิญญาณ", new Color(0.30f, 0.14f, 0.48f, 0.96f), new Color(0.86f, 0.68f, 1f, 1f), Color.white);
                if (minion.edenStatsLocked && idx < _statusPills.Count)
                    ApplyPill(_statusPills[idx++], "● ล็อกพลัง", new Color(0.32f, 0.26f, 0.10f, 0.96f), new Color(1f, 0.88f, 0.44f, 1f), Color.white);
                if ((minion.whiteDomeCharges ?? 0) > 0 && idx < _statusPills.Count)
                    ApplyPill(_statusPills[idx++], $"🛡 โดม {minion.whiteDomeCharges}", new Color(0.18f, 0.34f, 0.54f, 0.96f), new Color(0.72f, 0.92f, 1f, 1f), Color.white);
                if (minion.timeDragonAwake && idx < _statusPills.Count)
                    ApplyPill(_statusPills[idx++], "★ ตื่นแล้ว", new Color(0.24f, 0.30f, 0.46f, 0.96f), new Color(0.84f, 0.92f, 1f, 1f), Color.white);
                if ((minion.emberPactThroughTurn ?? 0) > 0 && idx < _statusPills.Count)
                    ApplyPill(_statusPills[idx++], "▲ พันธะไฟ", new Color(0.60f, 0.18f, 0.06f, 0.96f), new Color(1f, 0.62f, 0.24f, 1f), Color.white);
            }

            for (int i = idx; i < _statusPills.Count; i++)
                _statusPills[i].Go.SetActive(false);

            // Center single pill in row 1 nicely
            if (idx == 1)
                _statusPills[0].Go.GetComponent<RectTransform>().anchoredPosition = new Vector2(0f, -44f);
            else if (idx >= 2)
            {
                _statusPills[0].Go.GetComponent<RectTransform>().anchoredPosition = new Vector2(-48f, -44f);
                _statusPills[1].Go.GetComponent<RectTransform>().anchoredPosition = new Vector2(48f, -44f);
            }
            if (idx == 3)
                _statusPills[2].Go.GetComponent<RectTransform>().anchoredPosition = new Vector2(0f, -16f);
            else if (idx >= 4)
            {
                _statusPills[2].Go.GetComponent<RectTransform>().anchoredPosition = new Vector2(-48f, -16f);
                _statusPills[3].Go.GetComponent<RectTransform>().anchoredPosition = new Vector2(48f, -16f);
            }

            UpdateStatusVeil();
        }

        private void UpdateStatusVeil()
        {
            if (_statusVeilOverlay == null) return;
            if (_isDying)
            {
                _statusVeilOverlay.color = new Color(0.90f, 0.10f, 0.12f, 0.34f);
                return;
            }
            if (_isFrozen)
                _statusVeilOverlay.color = new Color(0.36f, 0.86f, 1.0f, 0.18f);
            else if (_isAsleep)
                _statusVeilOverlay.color = new Color(0.28f, 0.14f, 0.62f, 0.22f);
            else if (_hasBurn)
                _statusVeilOverlay.color = new Color(1.0f, 0.36f, 0.06f, 0.14f);
            else if (_hasBleed)
                _statusVeilOverlay.color = new Color(0.84f, 0.06f, 0.12f, 0.14f);
            else if (_hasPoison)
                _statusVeilOverlay.color = new Color(0.16f, 0.80f, 0.24f, 0.13f);
            else if (_hasWet)
                _statusVeilOverlay.color = new Color(0.12f, 0.60f, 0.98f, 0.12f);
            else
                _statusVeilOverlay.color = Color.clear;
        }

        private static void ApplyPill(BadgePill pill, string text, Color bg, Color rim, Color fg)
        {
            if (pill.Go == null) return;
            pill.Go.SetActive(true);
            pill.Bg.color = bg;
            pill.Rim.effectColor = rim;
            pill.Label.text = text;
            pill.Label.color = fg;
        }

        private static bool TryGetKeywordBadgeStyle(string kw, out string label, out Color bg, out Color rim)
        {
            switch (kw)
            {
                case "FLYING":
                    label = "✦ บิน"; bg = new Color(0.06f, 0.36f, 0.56f, 0.96f); rim = new Color(0.48f, 0.92f, 1.0f, 1f); return true;
                case "REACH":
                    label = "▲ กันบิน"; bg = new Color(0.24f, 0.38f, 0.08f, 0.96f); rim = new Color(0.72f, 0.96f, 0.34f, 1f); return true;
                case "FIRST_STRIKE":
                    label = "⚡ ตีก่อน"; bg = new Color(0.56f, 0.38f, 0.04f, 0.96f); rim = new Color(1.0f, 0.88f, 0.28f, 1f); return true;
                case "TRAMPLE":
                    label = "» ทะลุ"; bg = new Color(0.56f, 0.22f, 0.06f, 0.96f); rim = new Color(1.0f, 0.62f, 0.24f, 1f); return true;
                case "DEATHTOUCH":
                    label = "☠ มรณะ"; bg = new Color(0.10f, 0.34f, 0.16f, 0.96f); rim = new Color(0.42f, 0.96f, 0.52f, 1f); return true;
                case "LIFELINK":
                    label = "♥ ดูดเลือด"; bg = new Color(0.52f, 0.10f, 0.28f, 0.96f); rim = new Color(1.0f, 0.52f, 0.72f, 1f); return true;
                case "VIGILANCE":
                    label = "★ ไม่หัน"; bg = new Color(0.42f, 0.36f, 0.12f, 0.96f); rim = new Color(1.0f, 0.90f, 0.54f, 1f); return true;
                case "ARMOR_PIERCE":
                    label = "⚔ เจาะเกราะ"; bg = new Color(0.46f, 0.14f, 0.18f, 0.96f); rim = new Color(1.0f, 0.56f, 0.52f, 1f); return true;
                case "HASTE":
                    label = "» เร่ง"; bg = new Color(0.06f, 0.42f, 0.28f, 0.96f); rim = new Color(0.38f, 1.0f, 0.72f, 1f); return true;
                case "WALL":
                    label = "■ กำแพง"; bg = new Color(0.24f, 0.28f, 0.36f, 0.96f); rim = new Color(0.74f, 0.80f, 0.92f, 1f); return true;
                case "UNTIRING":
                    label = "★ ไม่เหนื่อย"; bg = new Color(0.46f, 0.32f, 0.06f, 0.96f); rim = new Color(1.0f, 0.82f, 0.34f, 1f); return true;
                case "HEALING":
                    label = "✚ ฮีล"; bg = new Color(0.08f, 0.42f, 0.26f, 0.96f); rim = new Color(0.44f, 1.0f, 0.68f, 1f); return true;
                default:
                    label = null; bg = Color.clear; rim = Color.clear; return false;
            }
        }

        public void SetHasValidAbility(bool hasValidAbility)
        {
            if (_isDying) return;
            _hasValidAbility = hasValidAbility;
            if (_abilityPillGo != null)
                _abilityPillGo.SetActive(hasValidAbility);
        }

        public void SetSuppressSleepVisual(bool suppress)
        {
            if (_suppressSleepVisual == suppress) return;
            _suppressSleepVisual = suppress;
            if (ServerMinion != null)
                RefreshStatusesDisplay(ServerMinion);
        }

        public void SetCombatFlags(
            bool attackable,
            bool declaredAttacker,
            bool declaredBlocker,
            bool blockable = false,
            bool dimInactive = false,
            bool showZzz = false)
        {
            if (_isDying) return;
            _isAttackable = attackable;
            _isDeclaredAttacker = declaredAttacker;
            _isDeclaredBlocker = declaredBlocker;
            _isBlockable = blockable;
            _dimInactive = dimInactive;

            if (_inactiveDimOverlay != null)
                _inactiveDimOverlay.color = (_dimInactive || _dimmedForBlockSelection)
                    ? new Color(0.02f, 0.03f, 0.06f, _dimmedForBlockSelection ? 0.52f : 0.42f)
                    : Color.clear;

            if (_zzzBadgeGo != null)
                _zzzBadgeGo.SetActive(showZzz && _combatPairNumber <= 0 && !attackable && !declaredAttacker);

            RefreshCombatPill();
        }

        public void SetBlockerTargetVisual(bool isValidBlockTarget, bool dimInvalid)
        {
            if (_isDying) return;
            _isValidBlockTarget = isValidBlockTarget;
            _dimmedForBlockSelection = dimInvalid;

            if (_inactiveDimOverlay != null)
                _inactiveDimOverlay.color = (_dimInactive || _dimmedForBlockSelection)
                    ? new Color(0.02f, 0.03f, 0.06f, _dimmedForBlockSelection ? 0.52f : 0.42f)
                    : Color.clear;
        }

        public void SetCombatPairBadge(int pairNumber, Color pairColor, bool isAttacker)
        {
            if (_isDying) return;
            _combatPairNumber = pairNumber;
            _combatPairColor = pairColor;

            if (_pairBadgeGo != null && _pairBadgeBg != null && _pairBadgeText != null)
            {
                if (pairNumber > 0)
                {
                    _pairBadgeGo.SetActive(true);
                    _pairBadgeBg.color = pairColor;
                    _pairBadgeText.text = $"#{pairNumber}";
                    _pairBadgeText.color = Color.white;
                    if (_zzzBadgeGo != null) _zzzBadgeGo.SetActive(false);
                }
                else
                {
                    _pairBadgeGo.SetActive(false);
                }
            }

            RefreshCombatPill();
        }

        private void RefreshCombatPill()
        {
            if (_combatPillGo == null || _combatPillText == null || _combatPillBg == null || _isDying) return;

            if (_isDeclaredAttacker)
            {
                _combatPillGo.SetActive(true);
                _combatPillBg.color = _combatPairNumber > 0
                    ? Color.Lerp(new Color(0.76f, 0.14f, 0.14f, 0.98f), _combatPairColor * 0.72f, 0.38f)
                    : new Color(0.84f, 0.16f, 0.14f, 0.98f);
                if (_combatPillRim != null)
                    _combatPillRim.effectColor = _combatPairNumber > 0 ? _combatPairColor : new Color(1f, 0.78f, 0.72f, 0.95f);
                _combatPillText.text = _combatPairNumber > 0 ? $"⚔ โจมตี #{_combatPairNumber}" : "⚔ โจมตี!";
                _combatPillText.color = Color.white;
            }
            else if (_isDeclaredBlocker)
            {
                _combatPillGo.SetActive(true);
                _combatPillBg.color = _combatPairNumber > 0
                    ? Color.Lerp(new Color(0.08f, 0.36f, 0.68f, 0.98f), _combatPairColor * 0.72f, 0.42f)
                    : new Color(0.12f, 0.50f, 0.88f, 0.98f);
                if (_combatPillRim != null)
                    _combatPillRim.effectColor = _combatPairNumber > 0 ? _combatPairColor : new Color(0.62f, 0.92f, 1f, 0.95f);
                _combatPillText.text = _combatPairNumber > 0 ? $"🛡 บล็อก #{_combatPairNumber}" : "🛡 บล็อก";
                _combatPillText.color = Color.white;
            }
            else if (_isAttackable)
            {
                _combatPillGo.SetActive(true);
                _combatPillBg.color = new Color(0.06f, 0.62f, 0.40f, 0.98f);
                if (_combatPillRim != null) _combatPillRim.effectColor = new Color(0.70f, 1f, 0.84f, 0.92f);
                _combatPillText.text = "⚔ พร้อมตี";
                _combatPillText.color = new Color(0.96f, 1f, 0.94f, 1f);
            }
            else if (_isBlockable)
            {
                _combatPillGo.SetActive(true);
                _combatPillBg.color = new Color(0.14f, 0.48f, 0.72f, 0.95f);
                if (_combatPillRim != null) _combatPillRim.effectColor = new Color(0.62f, 0.90f, 1f, 0.92f);
                _combatPillText.text = "🛡 บล็อกได้";
                _combatPillText.color = Color.white;
            }
            else
            {
                _combatPillGo.SetActive(false);
            }
        }

        public void MoveRestPosition(Vector3 slotWorldPos)
        {
            _restPosition = new Vector3(slotWorldPos.x, 0.052f, slotWorldPos.z);
            if (!_isBusyAnimating)
                transform.position = _restPosition;
        }

        static readonly List<BoardCard3DView> visibleCards = new List<BoardCard3DView>();
        FlightPlumes wings;
        void OnEnable() => visibleCards.Add(this);
        void OnDisable()
        {
            visibleCards.Remove(this);
            if (wings) wings.gameObject.SetActive(false);
        }

        void LateUpdate()
        {
            if (!_isFlying || _isFrozen || _isAsleep || _isDying || !_visualRoot)
            {
                if (wings && wings.gameObject.activeSelf) wings.gameObject.SetActive(false);
                return;
            }
            if (!wings) wings = FlightPlumes.Attach(_visualRoot, StreamingCardCatalog.GetCard(CardId), CardId);
            bool left = true, right = true;
            foreach (var other in visibleCards)
            {
                if (!other || other == this || other.transform.parent != transform.parent) continue;
                var delta = other.RestPosition - RestPosition;
                if (Mathf.Abs(delta.z) > .55f || Mathf.Abs(delta.x) > 1.55f) continue;
                if (delta.x < 0) left = false;
                else right = false;
            }
            wings.Pose(left, right, _isTapped);
        }

        private void Update()
        {
            if (_visualRoot != null && !_isBusyAnimating && !_isDying)
            {
                float flyingOffset = (_isFlying && !_isFrozen && !_isAsleep)
                    ? 0.13f + 0.03f * Mathf.Sin(Time.time * 2.8f + _bobPhase)
                    : 0f;
                float liftY = (_isSelected || _isDeclaredAttacker ? 0.20f : (_isHovered ? 0.18f : (_isAttackable || _isBlockable ? 0.055f : 0f))) + flyingOffset;
                float stepZ = _isDeclaredAttacker ? (IsPlayerOwner ? 0.24f : -0.24f) : (_isDeclaredBlocker ? (IsPlayerOwner ? 0.10f : -0.10f) : 0f);
                Vector3 targetLocalPos = new Vector3(0f, liftY, stepZ);
                float tiltX = (_isHovered || _isSelected || _isDeclaredAttacker) ? -10f : (_isAttackable ? -3.5f : (_isFlying && !_isFrozen && !_isAsleep ? -2.5f : 0f));
                float tapYaw = _isTapped ? -18f : 0f;
                Quaternion targetRot = Quaternion.Euler(tiltX, tapYaw, 0f);
                Vector3 targetScale = Vector3.one * (_isSelected || _isDeclaredAttacker ? 1.07f : (_isHovered ? 1.05f : 1.0f));

                float k = 1f - Mathf.Exp(-14f * Time.deltaTime);
                _visualRoot.localPosition = Vector3.Lerp(_visualRoot.localPosition, targetLocalPos, k);
                _visualRoot.localRotation = Quaternion.Slerp(_visualRoot.localRotation, targetRot, k);
                _visualRoot.localScale = Vector3.Lerp(_visualRoot.localScale, targetScale, k);

                if (_boxCollider != null)
                {
                    Vector3 lp = _visualRoot.localPosition;
                    _boxCollider.center = new Vector3(lp.x, lp.y + 0.04f, lp.z);
                }
            }

            UpdateAuraColor();
        }

        private void UpdateAuraColor()
        {
            Color auraCol;
            Color rimCol = Color.clear;

            if (_isDying)
            {
                float pulse = 0.65f + 0.35f * Mathf.Sin(Time.time * 18f);
                auraCol = new Color(1.0f, 0.12f, 0.12f, 0.96f * pulse);
                rimCol = new Color(1.0f, 0.18f, 0.14f, 0.98f * pulse);
            }
            else if (_isSelected)
            {
                float pulse = 0.85f + 0.15f * Mathf.Sin(Time.time * 6f);
                auraCol = new Color(1.0f * pulse, 0.82f * pulse, 0.24f * pulse, 0.95f);
                rimCol = new Color(1.0f, 0.86f, 0.24f, 0.95f);
            }
            else if (_isValidBlockTarget)
            {
                float pulse = 0.78f + 0.22f * Mathf.Sin(Time.time * 8f);
                auraCol = Color.Lerp(new Color(0.18f, 0.90f, 1.0f, 0.98f), new Color(1.0f, 0.88f, 0.30f, 0.98f), 0.35f * pulse);
                rimCol = new Color(0.32f, 0.96f, 1.0f, 1.0f);
            }
            else if (_dimmedForBlockSelection)
            {
                auraCol = new Color(0.28f, 0.10f, 0.12f, 0.35f);
                rimCol = new Color(0.35f, 0.14f, 0.16f, 0.38f);
            }
            else if (_isDeclaredAttacker || _isAttackTarget)
            {
                float pulse = 0.72f + 0.28f * Mathf.Sin(Time.time * 7f);
                Color pairTint = _combatPairNumber > 0 ? Color.Lerp(new Color(1f, 0.22f, 0.18f, 1f), _combatPairColor, 0.65f) : new Color(1f, 0.22f, 0.18f, 1f);
                auraCol = new Color(pairTint.r * pulse, pairTint.g * pulse, pairTint.b * pulse, 0.95f);
                rimCol = new Color(pairTint.r, pairTint.g * pulse, pairTint.b, 0.98f);
            }
            else if (_isDeclaredBlocker || _isBlockable)
            {
                float pulse = 0.80f + 0.20f * Mathf.Sin(Time.time * 5f);
                Color pairTint = _combatPairNumber > 0 ? _combatPairColor : new Color(0.24f, 0.82f, 1.0f, 1f);
                auraCol = new Color(pairTint.r, pairTint.g * pulse, pairTint.b, 0.95f);
                rimCol = new Color(pairTint.r, pairTint.g, pairTint.b, 0.96f * pulse);
            }
            else if (_isBuffTarget)
            {
                float pulse = 0.75f + 0.25f * Mathf.Sin(Time.time * 5.5f);
                auraCol = new Color(0.26f, 1.0f * pulse, 0.56f, 0.92f);
                rimCol = new Color(0.26f, 1.0f, 0.54f, 0.95f * pulse);
            }
            else if (_isAttackable || (Instance != null && Instance.isPlayerOwner && Instance.canAttack && !Instance.hasAttackedThisTurn))
            {
                float pulse = 0.76f + 0.24f * Mathf.Sin(Time.time * 4.5f);
                auraCol = new Color(0.10f, 0.96f * pulse, 0.62f * pulse, 0.92f);
                rimCol = new Color(0.10f, 0.98f, 0.62f, 0.96f * pulse);
            }
            else if (_isFrozen)
            {
                float pulse = 0.80f + 0.20f * Mathf.Sin(Time.time * 3.5f);
                auraCol = new Color(0.38f, 0.88f, 1.0f, 0.82f * pulse);
                rimCol = new Color(0.52f, 0.94f, 1.0f, 0.92f * pulse);
            }
            else if (_isAsleep)
            {
                float pulse = 0.76f + 0.24f * Mathf.Sin(Time.time * 2.5f);
                auraCol = new Color(0.48f, 0.30f, 0.92f, 0.76f * pulse);
                rimCol = new Color(0.66f, 0.48f, 1.0f, 0.86f * pulse);
            }
            else if (_hasBurn)
            {
                float pulse = 0.74f + 0.26f * Mathf.Sin(Time.time * 6.5f);
                auraCol = new Color(1.0f, 0.42f, 0.08f, 0.78f * pulse);
                rimCol = new Color(1.0f, 0.54f, 0.14f, 0.88f * pulse);
            }
            else if (_hasBleed)
            {
                float pulse = 0.72f + 0.28f * Mathf.Sin(Time.time * 5.2f);
                auraCol = new Color(0.92f, 0.08f, 0.14f, 0.78f * pulse);
                rimCol = new Color(0.96f, 0.22f, 0.26f, 0.88f * pulse);
            }
            else if (_hasPoison)
            {
                float pulse = 0.76f + 0.24f * Mathf.Sin(Time.time * 4.2f);
                auraCol = new Color(0.24f, 0.92f, 0.32f, 0.76f * pulse);
                rimCol = new Color(0.36f, 0.96f, 0.42f, 0.84f * pulse);
            }
            else if (_isFlying)
            {
                float pulse = 0.78f + 0.22f * Mathf.Sin(Time.time * 3.0f + _bobPhase);
                auraCol = new Color(0.34f, 0.84f, 1.0f, 0.62f * pulse);
                rimCol = new Color(0.46f, 0.88f, 1.0f, 0.68f * pulse);
            }
            else if (_hasValidAbility)
            {
                float pulse = 0.78f + 0.22f * Mathf.Sin(Time.time * 4.0f);
                auraCol = new Color(0.68f, 0.44f, 0.96f, 0.74f * pulse);
                rimCol = new Color(1.0f, 0.84f, 0.28f, 0.88f * pulse);
            }
            else
            {
                auraCol = _dimInactive ? new Color(0.08f, 0.10f, 0.15f, 0.18f) : new Color(0.15f, 0.18f, 0.25f, 0.22f);
            }

            if (_auraRenderer != null)
            {
                if (_propBlock == null) _propBlock = new MaterialPropertyBlock();
                _auraRenderer.GetPropertyBlock(_propBlock);
                _propBlock.SetColor(BaseColorId, auraCol);
                _auraRenderer.SetPropertyBlock(_propBlock);
            }

            for (int b = 0; b < _combatBorderBars.Length; b++)
            {
                if (_combatBorderBars[b] != null)
                    _combatBorderBars[b].color = rimCol;
            }
        }

        public void ApplyVisualDamagePreview(int remainingHp)
        {
            if (_healthText == null) return;
            int clamped = Mathf.Max(0, remainingHp);
            _healthText.text = clamped.ToString();
            _healthText.color = new Color(1.0f, 0.32f, 0.32f, 1f);
        }

        public void RefreshStats()
        {
            if (ServerMinion != null)
            {
                SyncFromServer(ServerMinion, null);
                return;
            }
            if (Instance == null || Instance.def == null) return;

            if (_costText != null)
                _costText.text = Instance.def.cost.ToString();
            ApplyManaBadge(StreamingCardCatalog.GetCard(CardId));

            if (_nameText != null)
                _nameText.text = string.IsNullOrEmpty(Instance.def.name) ? Instance.def.nameEn : Instance.def.name;

            if (_attackText != null)
            {
                _attackText.text = Instance.currentAttack.ToString();
                _attackText.color = Instance.currentAttack > Instance.def.attack
                    ? new Color(0.45f, 1.0f, 0.56f, 1f)
                    : Color.white;
            }

            if (_healthText != null)
            {
                _healthText.text = Instance.currentHealth.ToString();
                if (Instance.currentHealth < Instance.maxHealth)
                    _healthText.color = new Color(1.0f, 0.48f, 0.48f, 1f);
                else if (Instance.currentHealth > Instance.def.health)
                    _healthText.color = new Color(0.45f, 1.0f, 0.56f, 1f);
                else
                    _healthText.color = Color.white;
            }

            if (_centerTag != null)
                _centerTag.SetActive(Instance.slotIndex == 3);
        }

        public void SetHover(bool hovered) => _isHovered = hovered;
        public void SetSelected(bool selected) => _isSelected = selected;
        public void SetTargetHighlight(bool isAttackTarget, bool isBuffTarget = false)
        {
            _isAttackTarget = isAttackTarget;
            _isBuffTarget = isBuffTarget;
        }

        public void PlaySummonDrop()
        {
            StartCoroutine(CoSummonDrop());
        }

        private IEnumerator CoSummonDrop()
        {
            _isBusyAnimating = true;
            float duration = 0.42f;
            float elapsed = 0f;

            while (elapsed < duration && _visualRoot != null)
            {
                elapsed += Time.deltaTime;
                float t = Mathf.Clamp01(elapsed / duration);
                float ease = 1f - Mathf.Pow(1f - t, 3f);

                _visualRoot.localPosition = new Vector3(0f, Mathf.Lerp(1.35f, 0f, ease), 0f);
                float scale = t > 0.78f ? Mathf.Lerp(1.12f, 1.0f, (t - 0.78f) / 0.22f) : Mathf.Lerp(0.85f, 1.12f, t / 0.78f);
                _visualRoot.localScale = Vector3.one * scale;
                yield return null;
            }

            if (_visualRoot != null)
            {
                _visualRoot.localPosition = Vector3.zero;
                _visualRoot.localScale = Vector3.one;
            }
            _isBusyAnimating = false;
        }

        public void PlayAttackLunge(Vector3 targetWorldPos, Action onImpact)
        {
            StartCoroutine(CoAttackLunge(targetWorldPos, onImpact));
        }

        private IEnumerator CoAttackLunge(Vector3 targetWorldPos, Action onImpact)
        {
            _isBusyAnimating = true;
            Vector3 startPos = _restPosition;
            Vector3 dir = (targetWorldPos - startPos);
            dir.y = 0f;
            Vector3 normDir = dir.sqrMagnitude > 0.001f ? dir.normalized : Vector3.forward;

            Vector3 pullBackPos = startPos - normDir * 0.28f + Vector3.up * 0.22f;
            float t1 = 0.15f;
            for (float e = 0f; e < t1; e += Time.deltaTime)
            {
                transform.position = Vector3.Lerp(startPos, pullBackPos, e / t1);
                yield return null;
            }

            Vector3 impactPos = targetWorldPos - normDir * 0.42f + Vector3.up * 0.28f;
            float t2 = 0.18f;
            for (float e = 0f; e < t2; e += Time.deltaTime)
            {
                float k = e / t2;
                transform.position = Vector3.Lerp(pullBackPos, impactPos, k * k);
                yield return null;
            }

            onImpact?.Invoke();

            for (float stop = 0f; stop < 0.06f; stop += Time.deltaTime)
                yield return null;

            float t3 = 0.28f;
            for (float e = 0f; e < t3; e += Time.deltaTime)
            {
                float k = 1f - Mathf.Pow(1f - Mathf.Clamp01(e / t3), 2f);
                transform.position = Vector3.Lerp(impactPos, startPos, k);
                yield return null;
            }

            transform.position = startPos;
            _isBusyAnimating = false;
        }

        public void PlayHitShake()
        {
            if (gameObject.activeInHierarchy)
                StartCoroutine(CoHitShake());
        }

        private IEnumerator CoHitShake()
        {
            float duration = 0.34f;
            float elapsed = 0f;
            Color flashCol = new Color(1.0f, 0.22f, 0.18f, 1f);
            Color baseCol = new Color(0.11f, 0.12f, 0.16f, 1f);

            while (elapsed < duration)
            {
                elapsed += Time.deltaTime;
                float damp = 1f - elapsed / duration;
                float ox = Mathf.Sin(elapsed * 58f) * 0.11f * damp;
                transform.position = _restPosition + new Vector3(ox, 0f, 0f);

                if (_chassisRenderer != null)
                {
                    _propBlock.SetColor(BaseColorId, Color.Lerp(baseCol, flashCol, damp));
                    _chassisRenderer.SetPropertyBlock(_propBlock);
                }
                yield return null;
            }

            transform.position = _restPosition;
            if (_chassisRenderer != null)
            {
                _propBlock.SetColor(BaseColorId, baseCol);
                _chassisRenderer.SetPropertyBlock(_propBlock);
            }
        }

        public void PlayLethalDeathSequence(Action onShatterImpact, Action onComplete)
        {
            if (_isDying) return;
            _isDying = true;
            Collider col = GetComponent<Collider>();
            if (col != null) col.enabled = false;

            if (_healthText != null)
            {
                _healthText.text = "0";
                _healthText.color = new Color(1f, 0.24f, 0.24f, 1f);
            }
            if (_combatPillGo != null && _combatPillBg != null && _combatPillText != null)
            {
                _combatPillGo.SetActive(true);
                _combatPillBg.color = new Color(0.78f, 0.08f, 0.12f, 0.98f);
                if (_combatPillRim != null) _combatPillRim.effectColor = new Color(1f, 0.56f, 0.52f, 1f);
                _combatPillText.text = "✕ ถูกทำลาย";
                _combatPillText.color = Color.white;
            }
            if (_pairBadgeGo != null) _pairBadgeGo.SetActive(false);
            if (_abilityPillGo != null) _abilityPillGo.SetActive(false);
            UpdateStatusVeil();

            if (gameObject.activeInHierarchy)
                StartCoroutine(CoLethalDeathSequence(onShatterImpact, onComplete));
            else
            {
                onShatterImpact?.Invoke();
                onComplete?.Invoke();
                Destroy(gameObject);
            }
        }

        private IEnumerator CoLethalDeathSequence(Action onShatterImpact, Action onComplete)
        {
            _isBusyAnimating = true;
            Color flashCol = new Color(1.0f, 0.14f, 0.14f, 1f);
            Color baseCol = new Color(0.11f, 0.12f, 0.16f, 1f);

            // Phase 1 (0.40s): Hit-stop & violent shake at 0 HP so players register who died
            float holdDuration = 0.40f;
            float elapsed = 0f;
            while (elapsed < holdDuration)
            {
                elapsed += Time.deltaTime;
                float damp = 1f - elapsed / holdDuration;
                float shakeX = Mathf.Sin(elapsed * 64f) * 0.08f * damp;
                transform.position = _restPosition + new Vector3(shakeX, 0.08f, 0f);
                if (_chassisRenderer != null)
                {
                    _propBlock.SetColor(BaseColorId, Color.Lerp(baseCol, flashCol, 0.55f + 0.45f * damp));
                    _chassisRenderer.SetPropertyBlock(_propBlock);
                }
                yield return null;
            }

            onShatterImpact?.Invoke();

            // Phase 2 (0.62s): Visible shatter-rise, tilt back, and shrink away
            float dissolveDuration = 0.62f;
            elapsed = 0f;
            Vector3 startPos = _visualRoot != null ? _visualRoot.localPosition : Vector3.zero;
            while (elapsed < dissolveDuration && _visualRoot != null)
            {
                elapsed += Time.deltaTime;
                float t = Mathf.Clamp01(elapsed / dissolveDuration);
                float easeIn = t * t;
                transform.position = _restPosition;
                _visualRoot.localPosition = Vector3.Lerp(startPos, new Vector3(0f, 0.34f, 0f), t);
                _visualRoot.localRotation = Quaternion.Euler(Mathf.Lerp(0f, -28f, t), Mathf.Lerp(0f, 22f, t), 0f);
                _visualRoot.localScale = Vector3.one * Mathf.Lerp(1.05f, 0.04f, easeIn);
                yield return null;
            }

            onComplete?.Invoke();
            Destroy(gameObject);
        }

        public void PlayDeathAndDestroy(Action onDone)
        {
            PlayLethalDeathSequence(null, onDone);
        }

        private static GameObject CreateChildPrimitive(
            PrimitiveType type,
            string name,
            Transform parent,
            Vector3 localPos,
            Vector3 localScale,
            Material mat)
        {
            GameObject go = GameObject.CreatePrimitive(type);
            go.name = name;
            Collider col = go.GetComponent<Collider>();
            if (col != null) Destroy(col);
            go.transform.SetParent(parent, false);
            go.transform.localPosition = localPos;
            go.transform.localScale = localScale;
            Renderer r = go.GetComponent<Renderer>();
            if (r != null && mat != null)
                r.sharedMaterial = mat;
            return go;
        }

        private void OnDestroy()
        {
            if (_artInstanceMat != null) Destroy(_artInstanceMat);
            if (_frameOverlayMat != null) Destroy(_frameOverlayMat);
        }
    }
}
