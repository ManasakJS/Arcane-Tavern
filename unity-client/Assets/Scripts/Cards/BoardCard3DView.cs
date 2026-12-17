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
        private static readonly int SheenColorId = Shader.PropertyToID("_SheenColor");
        private static readonly int SheenStrengthId = Shader.PropertyToID("_SheenStrength");
        private static readonly int PrismaticStrengthId = Shader.PropertyToID("_PrismaticStrength");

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
        private Renderer _cornerCapsRenderer;
        private Renderer _frameOverlayRenderer;
        private Renderer _artRenderer;
        private Renderer _auraRenderer;
        private Renderer _readyHaloRenderer;
        private Material _readyHaloMat;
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
            public Image Icon;
            public Text Label;
        }

        private static readonly Dictionary<string, Sprite> _statusIconCache = new Dictionary<string, Sprite>();
        private static Material _bezelMetalMat;
        private static GameObject _cachedLoRFramePrefab;
        private static Sprite _sculptedShieldSprite;
        private static Mesh _cachedCrystalGemMesh;
        private static Material _cachedAttackCrystalMat;
        private static Material _cachedHealthCrystalMat;
        private static Material _cachedFrostCrystalMat;
        private static Material _cachedFrostFlakeMat;
        private static Sprite _cachedArmorGemSprite;
        private BoardCardFitter _cardFitter;
        private bool _has3DCrystalStats;
        private GameObject _frozenFrostRig;
        private ParticleSystem _frozenSnowflakesPs;

        private static Sprite GetSculptedShieldSprite()
        {
            if (_sculptedShieldSprite != null) return _sculptedShieldSprite;

            const int n = 64;
            var tex = new Texture2D(n, n, TextureFormat.RGBA32, false)
            {
                name = "BoardCard_SculptedLoRShield",
                wrapMode = TextureWrapMode.Clamp,
                filterMode = FilterMode.Bilinear,
                hideFlags = HideFlags.DontUnloadUnusedAsset
            };
            var px = new Color32[n * n];
            float half = n * 0.5f;
            for (int y = 0; y < n; y++)
            {
                float ny = ((y + 0.5f) - half) / (half - 3f); // -1 bottom .. +1 top
                float vNorm = (y + 0.5f) / n;
                for (int x = 0; x < n; x++)
                {
                    float nx = Mathf.Abs(((x + 0.5f) - half) / (half - 3f));
                    // Sculpted chamfered crest shield (wide top, tapered heraldic bottom point)
                    float topCut = ny - 0.88f;
                    float sideCut = nx - Mathf.Lerp(0.42f, 0.88f, Mathf.Clamp01((ny + 0.85f) / 1.45f));
                    float diagBot = (nx * 0.86f - ny * 0.72f) - 0.68f;
                    float cornerTop = (nx + ny) - 1.56f;
                    float sdf = Mathf.Max(Mathf.Max(topCut, sideCut), Mathf.Max(diagBot, cornerTop));
                    float alpha = Mathf.Clamp01(0.5f - sdf * 14f);
                    if (alpha <= 0.002f)
                    {
                        px[y * n + x] = new Color32(0, 0, 0, 0);
                        continue;
                    }
                    float inner = -sdf;
                    float bevel = Mathf.Lerp(0.70f, 1.12f, Mathf.Clamp01(vNorm));
                    float gloss = Mathf.Clamp01((vNorm - 0.52f) / 0.36f) * 0.24f;
                    float rimHi = (inner < 0.14f) ? 0.38f : 0f;
                    float lum = Mathf.Clamp01(bevel + gloss + rimHi);
                    px[y * n + x] = new Color(lum, lum, lum, alpha);
                }
            }
            tex.SetPixels32(px);
            tex.Apply(false, true);
            _sculptedShieldSprite = Sprite.Create(tex, new Rect(0, 0, n, n), new Vector2(0.5f, 0.5f), 100f);
            _sculptedShieldSprite.hideFlags = HideFlags.DontUnloadUnusedAsset;
            return _sculptedShieldSprite;
        }

        private static GameObject GetCachedLoRFramePrefab()
        {
            if (_cachedLoRFramePrefab == null)
                _cachedLoRFramePrefab = Resources.Load<GameObject>("Prefabs/LoRStyleCardFrame");
            return _cachedLoRFramePrefab;
        }

        private static Material GetBezelMetalMaterial()
        {
            if (_bezelMetalMat != null) return _bezelMetalMat;
            Shader shader = Shader.Find("ArcaneTavern/CardFrameMetalSheen")
                            ?? Shader.Find("Universal Render Pipeline/Lit")
                            ?? Shader.Find("Standard");
            _bezelMetalMat = new Material(shader)
            {
                name = "BoardCard_ForgedSilverMetal",
                hideFlags = HideFlags.DontUnloadUnusedAsset
            };
            _bezelMetalMat.SetColor(BaseColorId, Color.white);
            if (_bezelMetalMat.HasProperty("_Metallic")) _bezelMetalMat.SetFloat("_Metallic", 0.90f);
            if (_bezelMetalMat.HasProperty("_Smoothness")) _bezelMetalMat.SetFloat("_Smoothness", 0.80f);
            return _bezelMetalMat;
        }

        private static void GetRarityMetalProfile(
            string rarity,
            out Color metalTint,
            out Color capTint,
            out Color sheenColor,
            out float sheenStrength,
            out float prismaticStrength)
        {
            switch ((rarity ?? "").ToUpperInvariant())
            {
                case "LEGENDARY":
                    metalTint = new Color(1.00f, 0.84f, 0.40f, 1f);
                    capTint = new Color(1.00f, 0.93f, 0.64f, 1f);
                    sheenColor = new Color(1.00f, 0.92f, 0.56f, 1f);
                    sheenStrength = 1.08f;
                    prismaticStrength = 0.55f;
                    break;
                case "EPIC":
                    metalTint = new Color(0.84f, 0.72f, 0.98f, 1f);
                    capTint = new Color(0.94f, 0.85f, 1.00f, 1f);
                    sheenColor = new Color(0.94f, 0.80f, 1.00f, 1f);
                    sheenStrength = 0.84f;
                    prismaticStrength = 0.35f;
                    break;
                case "RARE":
                    metalTint = new Color(0.68f, 0.84f, 1.00f, 1f);
                    capTint = new Color(0.82f, 0.92f, 1.00f, 1f);
                    sheenColor = new Color(0.74f, 0.92f, 1.00f, 1f);
                    sheenStrength = 0.68f;
                    prismaticStrength = 0.08f;
                    break;
                default:
                    metalTint = new Color(0.86f, 0.89f, 0.94f, 1f);
                    capTint = new Color(0.95f, 0.97f, 1.00f, 1f);
                    sheenColor = new Color(1.00f, 0.99f, 0.96f, 1f);
                    sheenStrength = 0.52f;
                    prismaticStrength = 0.0f;
                    break;
            }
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
        private GameObject _lethalSkullGo;
        private bool _isLethalPreview;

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

            // 1-5. Stacked 6-Layer 3D Physical Card Frame (BasePlate -> ArtWindow -> InnerLiner -> OuterMetalFrame -> CornerCaps -> StatsAnchors)
            GetRarityMetalProfile(
                rarity,
                out Color metalTint,
                out Color capTint,
                out Color sheenColor,
                out float sheenStrength,
                out float prismaticStrength);

            GameObject framePrefab = GetCachedLoRFramePrefab();
            float canvasY = 0.072f;
            _cardFitter = GetComponent<BoardCardFitter>();
            if (_cardFitter == null) _cardFitter = gameObject.AddComponent<BoardCardFitter>();

            if (framePrefab != null)
            {
                GameObject cardFrameGo = Instantiate(framePrefab, _visualRoot);
                cardFrameGo.name = "LoRCard_LayeredFrame";
                cardFrameGo.transform.localPosition = new Vector3(0f, -0.022f, 0f);
                cardFrameGo.transform.localRotation = Quaternion.identity;
                // Morph 1.0 x 1.4 base prefab proportions into compact LoR 1.02 x 1.24 board tile
                cardFrameGo.transform.localScale = new Vector3(1.02f, 1.0f, 1.24f / 1.40f);

                BoardCardFitter childFitter = cardFrameGo.GetComponent<BoardCardFitter>();
                if (childFitter != null)
                    Destroy(childFitter);

                Transform baseTf = cardFrameGo.transform.Find("01_BasePlate_Obsidian") ?? cardFrameGo.transform.Find("Back_Mesh");
                Transform artTf = cardFrameGo.transform.Find("02_ArtWindow") ?? cardFrameGo.transform.Find("Art_Quad");
                Transform linerTf = cardFrameGo.transform.Find("03_InnerBevelLiner");
                Transform outerTf = cardFrameGo.transform.Find("04_OuterMetalFrame") ?? cardFrameGo.transform.Find("Frame_Mesh");
                Transform capsTf = cardFrameGo.transform.Find("05_CornerCaps");
                Transform anchorsTf = cardFrameGo.transform.Find("06_StatsAnchors") ?? cardFrameGo.transform.Find("Stats_Anchors");

                _chassisRenderer = baseTf != null ? baseTf.GetComponent<Renderer>() : null;
                _trimRenderer = outerTf != null ? outerTf.GetComponent<Renderer>() : null;
                _cornerCapsRenderer = capsTf != null ? capsTf.GetComponent<Renderer>() : null;
                _artRenderer = artTf != null ? artTf.GetComponent<Renderer>() : null;

                // Apply brushed metallic finish + diagonal metallic sheen strictly to the outer metallic frame & corner caps
                if (_trimRenderer != null)
                {
                    _propBlock.Clear();
                    _propBlock.SetColor(BaseColorId, metalTint);
                    _propBlock.SetColor(SheenColorId, sheenColor);
                    _propBlock.SetFloat(SheenStrengthId, sheenStrength);
                    _propBlock.SetFloat(PrismaticStrengthId, prismaticStrength);
                    _trimRenderer.SetPropertyBlock(_propBlock);
                }

                if (_cornerCapsRenderer != null)
                {
                    _propBlock.Clear();
                    _propBlock.SetColor(BaseColorId, capTint);
                    _propBlock.SetColor(SheenColorId, sheenColor);
                    _propBlock.SetFloat(SheenStrengthId, sheenStrength * 1.18f);
                    _propBlock.SetFloat(PrismaticStrengthId, prismaticStrength);
                    _cornerCapsRenderer.SetPropertyBlock(_propBlock);
                }

                // Bind crisp, unobstructed artwork cleanly onto 02_ArtWindow (NO foil glare over the portrait)
                if (_artRenderer != null)
                {
                    _artRenderer.shadowCastingMode = ShadowCastingMode.Off;
                    _artRenderer.receiveShadows = true;
                    if (artBaseMat != null)
                    {
                        _artInstanceMat = new Material(artBaseMat);
                        ApplyArtTextureToMaterial(_artInstanceMat, artTex, accentCol, quadAspect: 0.791f);
                        _artRenderer.sharedMaterial = _artInstanceMat;
                    }
                }

                _cardFitter.Configure(
                    frameMesh: outerTf,
                    artQuad: artTf,
                    backMesh: baseTf,
                    statsAnchors: anchorsTf,
                    innerLiner: linerTf,
                    cornerCaps: capsTf,
                    preserveMountedScale: true);
            }
            else
            {
                Material metalMat = GetBezelMetalMaterial();
                GameObject chassis = CreateChildPrimitive(PrimitiveType.Cube, "Chassis", _visualRoot, Vector3.zero, new Vector3(1.00f, 0.056f, 1.22f), frameBaseMat);
                _chassisRenderer = chassis.GetComponent<Renderer>();
                _propBlock.Clear();
                _propBlock.SetColor(BaseColorId, new Color(0.09f, 0.10f, 0.14f, 1f));
                _chassisRenderer.SetPropertyBlock(_propBlock);

                GameObject trim = CreateChildPrimitive(PrimitiveType.Cube, "GoldTrimFrame", _visualRoot, new Vector3(0f, -0.008f, 0f), new Vector3(1.05f, 0.036f, 1.27f), metalMat);
                _trimRenderer = trim.GetComponent<Renderer>();
                _propBlock.Clear();
                _propBlock.SetColor(BaseColorId, metalTint * 0.88f);
                _propBlock.SetColor(SheenColorId, sheenColor);
                _propBlock.SetFloat(SheenStrengthId, sheenStrength);
                _propBlock.SetFloat(PrismaticStrengthId, prismaticStrength);
                _trimRenderer.SetPropertyBlock(_propBlock);

                float bezelY = 0.035f;
                float bezelH = 0.026f;
                GameObject[] bezelParts =
                {
                    CreateChildPrimitive(PrimitiveType.Cube, "BezelNorth", _visualRoot, new Vector3(0f, bezelY, 0.595f), new Vector3(1.02f, bezelH, 0.052f), metalMat),
                    CreateChildPrimitive(PrimitiveType.Cube, "BezelSouth", _visualRoot, new Vector3(0f, bezelY, -0.595f), new Vector3(1.02f, bezelH, 0.052f), metalMat),
                    CreateChildPrimitive(PrimitiveType.Cube, "BezelWest", _visualRoot, new Vector3(-0.485f, bezelY, 0f), new Vector3(0.052f, bezelH, 1.22f), metalMat),
                    CreateChildPrimitive(PrimitiveType.Cube, "BezelEast", _visualRoot, new Vector3(0.485f, bezelY, 0f), new Vector3(0.052f, bezelH, 1.22f), metalMat),
                };
                _propBlock.Clear();
                _propBlock.SetColor(BaseColorId, metalTint);
                _propBlock.SetColor(SheenColorId, sheenColor);
                _propBlock.SetFloat(SheenStrengthId, sheenStrength);
                _propBlock.SetFloat(PrismaticStrengthId, prismaticStrength);
                for (int i = 0; i < bezelParts.Length; i++)
                    bezelParts[i].GetComponent<Renderer>().SetPropertyBlock(_propBlock);

                GameObject artGo = CreateChildPrimitive(PrimitiveType.Quad, "ArtworkQuad", _visualRoot, new Vector3(0f, 0.030f, 0f), new Vector3(0.90f, 1.12f, 1f), artBaseMat);
                artGo.transform.localRotation = Quaternion.Euler(90f, 0f, 0f);
                _artRenderer = artGo.GetComponent<Renderer>();
                _artRenderer.shadowCastingMode = ShadowCastingMode.Off;
                _artRenderer.receiveShadows = true;
                if (artBaseMat != null)
                {
                    _artInstanceMat = new Material(artBaseMat);
                    ApplyArtTextureToMaterial(_artInstanceMat, artTex, accentCol, quadAspect: 0.90f / 1.12f);
                    _artRenderer.sharedMaterial = _artInstanceMat;
                }

                canvasY = 0.064f;
                _cardFitter.Configure(chassis.transform, artGo.transform, preserveMountedScale: true);
            }

            // 5. Flat additive status aura under the card
            GameObject auraGo = CreateChildPrimitive(PrimitiveType.Quad, "StatusAuraQuad", _visualRoot, new Vector3(0f, -0.015f, 0f), new Vector3(1.20f, 1.50f, 1f), auraBaseMat);
            auraGo.transform.localRotation = Quaternion.Euler(90f, 0f, 0f);
            _auraRenderer = auraGo.GetComponent<Renderer>();
            _auraRenderer.shadowCastingMode = ShadowCastingMode.Off;
            _auraRenderer.receiveShadows = false;

            // 5b. Soft rounded pearl-white "ready to attack" halo under the 3D frame (matching HandCardUI playable glow)
            Sprite haloSprite = HandCardUI.GetRoundedGlowSprite();
            if (haloSprite != null && haloSprite.texture != null)
            {
                GameObject haloGo = CreateChildPrimitive(PrimitiveType.Quad, "ReadyWhiteHalo", _visualRoot, new Vector3(0f, -0.020f, 0f), new Vector3(1.24f, 1.46f, 1f), null);
                haloGo.transform.localRotation = Quaternion.Euler(90f, 0f, 0f);
                _readyHaloRenderer = haloGo.GetComponent<Renderer>();
                _readyHaloRenderer.shadowCastingMode = ShadowCastingMode.Off;
                _readyHaloRenderer.receiveShadows = false;
                Shader sh = Shader.Find("Universal Render Pipeline/Unlit") ?? Shader.Find("Sprites/Default");
                _readyHaloMat = new Material(sh);
                _readyHaloMat.SetTexture(BaseMapId, haloSprite.texture);
                _readyHaloMat.SetColor(BaseColorId, new Color(1f, 0.99f, 0.95f, 0f));
                if (_readyHaloMat.HasProperty("_Surface")) _readyHaloMat.SetFloat("_Surface", 1f);
                _readyHaloMat.SetOverrideTag("RenderType", "Transparent");
                if (_readyHaloMat.HasProperty("_SrcBlend")) _readyHaloMat.SetInt("_SrcBlend", (int)BlendMode.SrcAlpha);
                if (_readyHaloMat.HasProperty("_DstBlend")) _readyHaloMat.SetInt("_DstBlend", (int)BlendMode.OneMinusSrcAlpha);
                if (_readyHaloMat.HasProperty("_ZWrite")) _readyHaloMat.SetInt("_ZWrite", 0);
                _readyHaloMat.EnableKeyword("_SURFACE_TYPE_TRANSPARENT");
                _readyHaloMat.renderQueue = (int)RenderQueue.Transparent - 2;
                _readyHaloRenderer.sharedMaterial = _readyHaloMat;
                _readyHaloRenderer.enabled = false;
            }

            // 5c. 3D Faceted Hovl Crystal Gems for Attack (Amber-Gold) & Health (Ruby-Crimson) at bottom corners
            if (_cachedCrystalGemMesh == null) _cachedCrystalGemMesh = Resources.Load<Mesh>("HovlVfx/CrystalGemMesh");
            if (_cachedAttackCrystalMat == null) _cachedAttackCrystalMat = Resources.Load<Material>("HovlVfx/M_HovlCrystal_Attack");
            if (_cachedHealthCrystalMat == null) _cachedHealthCrystalMat = Resources.Load<Material>("HovlVfx/M_HovlCrystal_Health");

            _has3DCrystalStats = _cachedCrystalGemMesh != null && _cachedAttackCrystalMat != null && _cachedHealthCrystalMat != null;
            if (_has3DCrystalStats)
            {
                SpawnCornerCrystal3D("AttackCrystal3D", new Vector3(-0.37f, 0.044f, -0.52f), Quaternion.Euler(74f, 0f, 8f), _cachedAttackCrystalMat);
                SpawnCornerCrystal3D("HealthCrystal3D", new Vector3(0.37f, 0.044f, -0.52f), Quaternion.Euler(74f, 0f, -8f), _cachedHealthCrystalMat);
                canvasY = Mathf.Max(canvasY, 0.084f);
            }

            BuildWorldStatCanvas(canvasY);
        }

        private void BuildWorldStatCanvas(float canvasLocalY = 0.064f)
        {
            GameObject canvasGo = new GameObject("WorldStatCanvas");
            canvasGo.transform.SetParent(_visualRoot, false);
            canvasGo.transform.localPosition = new Vector3(0f, canvasLocalY, 0f);
            canvasGo.transform.localRotation = Quaternion.Euler(90f, 0f, 0f);
            canvasGo.transform.localScale = Vector3.one * 0.005f;

            Canvas canvas = canvasGo.AddComponent<Canvas>();
            canvas.renderMode = RenderMode.WorldSpace;
            canvas.sortingOrder = 2;

            RectTransform rootRect = canvasGo.GetComponent<RectTransform>();
            rootRect.sizeDelta = new Vector2(204f, 248f);

            Font font = ArenaFontProvider.GetFont();
            Font titleFont = ArenaFontProvider.GetTitleFont();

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

            // LoR Full-Art Tile: no nameplate covering the artwork (hover reveals full card details)
            _nameText = null;

            _costText = CreateCornerBadge(rootRect, "ManaBadge", new Vector2(78f, 108f), new Vector2(36f, 36f),
                new Color(0.11f, 0.28f, 0.64f, 0.98f), new Color(0.92f, 0.76f, 0.34f, 1f), titleFont, 20);

            _attackText = CreateCornerBadge(rootRect, "AttackBadge", new Vector2(-74f, -104f), new Vector2(52f, 52f),
                new Color(0.82f, 0.44f, 0.06f, 0.99f), new Color(1.0f, 0.88f, 0.38f, 1f), titleFont, 23);

            _healthText = CreateCornerBadge(rootRect, "HealthBadge", new Vector2(74f, -104f), new Vector2(52f, 52f),
                new Color(0.72f, 0.11f, 0.16f, 0.99f), new Color(1.0f, 0.86f, 0.42f, 1f), titleFont, 23);

            _armorText = CreateCornerBadge(rootRect, "ArmorBadge", new Vector2(82f, -54f), new Vector2(36f, 36f),
                new Color(0.20f, 0.30f, 0.46f, 0.98f), new Color(0.78f, 0.90f, 1.0f, 1f), titleFont, 16);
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

            // Status Icon+Stack Badges Strip (up to 3 large frameless HD icons + 1 overflow "+N" badge along right card edge)
            Font statusNumFont = ArenaFontProvider.GetTitleFont();
            for (int s = 0; s < 4; s++)
            {
                float py = 46f - s * 40f;
                _statusPills.Add(CreateStatusIconBadge(rootRect, $"StatusBadge_{s}", new Vector2(82f, py), new Vector2(38f, 38f), statusNumFont));
            }

            // Keyword Pills Strip (up to 3 pooled glossy cut-gem English pills cleanly along top-center bezel)
            Sprite cutGemSprite = PaintedCardFace.GetCutGemPillSprite();
            for (int k = 0; k < 3; k++)
            {
                float kx = (k - 1) * 68f;
                BadgePill kp = CreatePillChip(rootRect, $"KeywordPill_{k}", new Vector2(kx, 92f), new Vector2(70f, 22f), titleFont, 11);
                if (kp.Bg != null && cutGemSprite != null)
                {
                    kp.Bg.sprite = cutGemSprite;
                    kp.Bg.type = Image.Type.Sliced;
                }
                if (kp.Rim != null) kp.Rim.enabled = false;
                _keywordPills.Add(kp);
            }

            // Combat Lethal Preview Skull Badge (top-left, shown during attacker/blocker planning when unit will die)
            GameObject skullGo = new GameObject("LethalSkullBadge");
            skullGo.transform.SetParent(rootRect, false);
            RectTransform skullRect = skullGo.AddComponent<RectTransform>();
            skullRect.anchoredPosition = new Vector2(-78f, 108f);
            skullRect.sizeDelta = new Vector2(40f, 40f);
            Image skullBg = skullGo.AddComponent<Image>();
            skullBg.sprite = FantasyUiArt.CircleSprite;
            skullBg.color = new Color(0.46f, 0.05f, 0.08f, 0.96f);
            skullBg.raycastTarget = false;
            Outline skullRim = skullGo.AddComponent<Outline>();
            skullRim.effectColor = new Color(1.0f, 0.34f, 0.30f, 1f);
            skullRim.effectDistance = new Vector2(1.8f, -1.8f);

            GameObject skullLblGo = new GameObject("SkullText");
            skullLblGo.transform.SetParent(skullRect, false);
            RectTransform skullLblRect = skullLblGo.AddComponent<RectTransform>();
            skullLblRect.anchorMin = Vector2.zero;
            skullLblRect.anchorMax = Vector2.one;
            skullLblRect.offsetMin = Vector2.zero;
            skullLblRect.offsetMax = Vector2.zero;
            Text skullLbl = skullLblGo.AddComponent<Text>();
            skullLbl.font = titleFont;
            skullLbl.fontSize = 22;
            skullLbl.fontStyle = FontStyle.Bold;
            skullLbl.alignment = TextAnchor.MiddleCenter;
            skullLbl.color = Color.white;
            skullLbl.text = "☠";
            skullLbl.raycastTarget = false;
            skullGo.SetActive(false);
            _lethalSkullGo = skullGo;

            // Floating Top Combat Status Pill (⚔ โจมตี! #1 / 🛡 บล็อก #1)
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

        private static BadgePill CreateStatusIconBadge(
            RectTransform parent,
            string name,
            Vector2 anchoredPos,
            Vector2 size,
            Font font)
        {
            GameObject go = new GameObject(name);
            go.transform.SetParent(parent, false);
            RectTransform rect = go.AddComponent<RectTransform>();
            rect.anchoredPosition = anchoredPos;
            rect.sizeDelta = size;

            // Background kept disabled for normal HD icons (enabled only for "+N" overflow chip)
            Image bg = go.AddComponent<Image>();
            bg.sprite = FantasyUiArt.CircleSprite;
            bg.type = Image.Type.Simple;
            bg.color = new Color(0.10f, 0.09f, 0.14f, 0.94f);
            bg.raycastTarget = false;
            bg.enabled = false;

            Outline rim = go.AddComponent<Outline>();
            rim.effectColor = new Color(0.95f, 0.78f, 0.36f, 0.96f);
            rim.effectDistance = new Vector2(1.4f, -1.4f);
            rim.enabled = false;

            GameObject iconGo = new GameObject("Icon");
            iconGo.transform.SetParent(rect, false);
            RectTransform iconRect = iconGo.AddComponent<RectTransform>();
            iconRect.anchorMin = Vector2.zero;
            iconRect.anchorMax = Vector2.one;
            iconRect.offsetMin = Vector2.zero;
            iconRect.offsetMax = Vector2.zero;
            Image iconImg = iconGo.AddComponent<Image>();
            iconImg.raycastTarget = false;
            iconImg.preserveAspect = true;
            Shadow iconShadow = iconGo.AddComponent<Shadow>();
            iconShadow.effectColor = new Color(0f, 0f, 0f, 0.72f);
            iconShadow.effectDistance = new Vector2(1.5f, -1.5f);

            GameObject lblGo = new GameObject("Stack");
            lblGo.transform.SetParent(rect, false);
            RectTransform lblRect = lblGo.AddComponent<RectTransform>();
            lblRect.anchorMin = Vector2.zero;
            lblRect.anchorMax = Vector2.one;
            lblRect.offsetMin = new Vector2(6f, -3f);
            lblRect.offsetMax = new Vector2(4f, -12f);

            Text label = lblGo.AddComponent<Text>();
            label.font = font;
            label.fontSize = 18;
            label.fontStyle = FontStyle.Bold;
            label.alignment = TextAnchor.LowerRight;
            label.color = Color.white;
            label.verticalOverflow = VerticalWrapMode.Overflow;
            label.horizontalOverflow = HorizontalWrapMode.Overflow;
            label.raycastTarget = false;

            Outline numOutline = lblGo.AddComponent<Outline>();
            numOutline.effectColor = new Color(0f, 0f, 0f, 0.96f);
            numOutline.effectDistance = new Vector2(1.5f, -1.5f);

            Shadow shadow = lblGo.AddComponent<Shadow>();
            shadow.effectColor = new Color(0f, 0f, 0f, 0.90f);
            shadow.effectDistance = new Vector2(1.2f, -1.2f);

            go.SetActive(false);
            return new BadgePill { Go = go, Bg = bg, Rim = rim, Icon = iconImg, Label = label };
        }

        private static Sprite GetStatusIconSprite(string kind, out bool isFullColorArt)
        {
            isFullColorArt = false;
            if (_statusIconCache.TryGetValue(kind, out Sprite cached) && cached != null)
            {
                isFullColorArt = cached.texture != null && cached.texture.width >= 64;
                return cached;
            }

            // Prefer curated HD Magic Spells icons bundled in Resources/StatusIcons/
            Texture2D hdTex = Resources.Load<Texture2D>("StatusIcons/" + kind);
            if (hdTex != null)
            {
                Sprite hdSprite = Sprite.Create(hdTex, new Rect(0, 0, hdTex.width, hdTex.height), new Vector2(0.5f, 0.5f), 100f);
                hdSprite.hideFlags = HideFlags.DontUnloadUnusedAsset;
                _statusIconCache[kind] = hdSprite;
                isFullColorArt = true;
                return hdSprite;
            }

            const int n = 32;
            var tex = new Texture2D(n, n, TextureFormat.RGBA32, false)
            {
                name = "StatusIcon_" + kind,
                wrapMode = TextureWrapMode.Clamp,
                filterMode = FilterMode.Bilinear,
                hideFlags = HideFlags.DontUnloadUnusedAsset
            };
            var px = new Color32[n * n];

            for (int y = 0; y < n; y++)
            {
                float ny = ((y + 0.5f) / n) * 2f - 1f;
                for (int x = 0; x < n; x++)
                {
                    float nx = ((x + 0.5f) / n) * 2f - 1f;
                    float a = 0f;
                    switch (kind)
                    {
                        case "burn":
                        {
                            float widthAtY = Mathf.Lerp(0.68f, 0.04f, Mathf.Clamp01((ny + 0.65f) / 1.55f));
                            float sway = Mathf.Sin((ny + 0.5f) * 2.2f) * 0.10f * Mathf.Clamp01(ny + 0.4f);
                            float dx = (nx - sway) / Mathf.Max(0.06f, widthAtY);
                            float baseCircle = Mathf.Sqrt(nx * nx + (ny + 0.35f) * (ny + 0.35f)) - 0.58f;
                            float upperFlame = Mathf.Max(Mathf.Abs(dx) - 1f, ny - 0.88f);
                            float outer = ny < -0.30f ? baseCircle : Mathf.Min(baseCircle, upperFlame * 0.48f);
                            float innerCut = Mathf.Sqrt((nx - 0.03f) * (nx - 0.03f) + (ny + 0.48f) * (ny + 0.48f)) - 0.24f;
                            a = Mathf.Clamp01(0.5f - outer * 7f) * (1f - Mathf.Clamp01(0.5f - innerCut * 7f) * 0.55f);
                            break;
                        }
                        case "freeze":
                        {
                            float r = Mathf.Sqrt(nx * nx + ny * ny);
                            float ang = Mathf.Atan2(ny, nx);
                            float sector = Mathf.Abs(Mathf.Repeat(ang + Mathf.PI / 6f, Mathf.PI / 3f) - Mathf.PI / 6f);
                            float spoke = Mathf.Sin(sector) * r;
                            float arm = Mathf.Clamp01((0.11f - spoke) * 14f) * Mathf.Clamp01((0.86f - r) * 10f);
                            float core = Mathf.Clamp01((0.26f - r) * 10f);
                            a = Mathf.Clamp01(Mathf.Max(arm, core));
                            break;
                        }
                        case "bleed":
                        case "wet":
                        {
                            float wY = Mathf.Lerp(0.56f, 0.02f, Mathf.Clamp01((ny + 0.45f) / 1.32f));
                            float bot = Mathf.Sqrt(nx * nx + (ny + 0.30f) * (ny + 0.30f)) - 0.54f;
                            float tip = Mathf.Max(Mathf.Abs(nx) / Mathf.Max(0.04f, wY) - 1f, ny - 0.86f);
                            float d = ny < -0.26f ? bot : Mathf.Min(bot, tip * 0.42f);
                            a = Mathf.Clamp01(0.5f - d * 8f);
                            break;
                        }
                        case "poison":
                        {
                            float head = Mathf.Sqrt(nx * nx + (ny - 0.16f) * (ny - 0.16f)) - 0.62f;
                            float jaw = Mathf.Max(Mathf.Abs(nx) - 0.34f, Mathf.Abs(ny + 0.46f) - 0.26f);
                            float shape = Mathf.Min(head, jaw);
                            float eL = Mathf.Sqrt((nx + 0.24f) * (nx + 0.24f) + (ny - 0.14f) * (ny - 0.14f)) - 0.15f;
                            float eR = Mathf.Sqrt((nx - 0.24f) * (nx - 0.24f) + (ny - 0.14f) * (ny - 0.14f)) - 0.15f;
                            float body = Mathf.Clamp01(0.5f - shape * 8f);
                            float eyes = Mathf.Max(Mathf.Clamp01(0.5f - eL * 10f), Mathf.Clamp01(0.5f - eR * 10f));
                            a = Mathf.Clamp01(body * (1f - eyes));
                            break;
                        }
                        case "sleep":
                        {
                            float c1 = Mathf.Sqrt(nx * nx + ny * ny) - 0.72f;
                            float c2 = Mathf.Sqrt((nx - 0.32f) * (nx - 0.32f) + (ny - 0.18f) * (ny - 0.18f)) - 0.62f;
                            float moon = Mathf.Max(c1, -c2);
                            a = Mathf.Clamp01(0.5f - moon * 8f);
                            break;
                        }
                        case "vulnerable":
                        {
                            float d = (Mathf.Abs(nx) + Mathf.Abs(ny)) - 0.78f;
                            float body = Mathf.Clamp01(0.5f - d * 8f);
                            bool bar = Mathf.Abs(nx) < 0.11f && ny > -0.10f && ny < 0.46f;
                            bool dot = Mathf.Sqrt(nx * nx + (ny + 0.34f) * (ny + 0.34f)) < 0.12f;
                            a = (bar || dot) ? body * 0.20f : body;
                            break;
                        }
                        case "weakened":
                        {
                            float chev = Mathf.Abs((ny + 0.18f) + Mathf.Abs(nx) * 0.85f) - 0.20f;
                            float mask = Mathf.Max(Mathf.Abs(nx) - 0.72f, Mathf.Abs(ny) - 0.72f);
                            a = Mathf.Clamp01(0.5f - Mathf.Max(chev, mask) * 8f);
                            break;
                        }
                        case "dome":
                        {
                            float top = Mathf.Max(Mathf.Abs(nx) - 0.62f, ny - 0.74f);
                            float taper = Mathf.Abs(nx) * 1.15f - (ny + 0.82f) * 0.85f;
                            float d = Mathf.Max(top, Mathf.Max(taper, -ny - 0.78f));
                            a = Mathf.Clamp01(0.5f - d * 8f);
                            break;
                        }
                        default:
                        {
                            float star = (Mathf.Pow(Mathf.Abs(nx), 0.65f) + Mathf.Pow(Mathf.Abs(ny), 0.65f)) - 0.76f;
                            a = Mathf.Clamp01(0.5f - star * 8f);
                            break;
                        }
                    }
                    px[y * n + x] = new Color(1f, 1f, 1f, a);
                }
            }

            tex.SetPixels32(px);
            tex.Apply(false, true);
            Sprite sp = Sprite.Create(tex, new Rect(0, 0, n, n), new Vector2(0.5f, 0.5f), 100f);
            sp.hideFlags = HideFlags.DontUnloadUnusedAsset;
            _statusIconCache[kind] = sp;
            return sp;
        }

        private static void ApplyStatusIconBadge(BadgePill pill, string iconKey, string stackText, Color bg, Color rim, Color iconColor)
        {
            pill.Go.SetActive(true);
            bool hasIcon = !string.IsNullOrEmpty(iconKey);

            // Frameless HD icon mode vs circular "+N" overflow chip
            if (pill.Bg != null)
            {
                pill.Bg.enabled = !hasIcon;
                if (!hasIcon) pill.Bg.color = bg;
            }
            if (pill.Rim != null)
            {
                pill.Rim.enabled = !hasIcon;
                if (!hasIcon) pill.Rim.effectColor = rim;
            }
            if (pill.Icon != null)
            {
                pill.Icon.gameObject.SetActive(hasIcon);
                if (hasIcon)
                {
                    pill.Icon.sprite = GetStatusIconSprite(iconKey, out bool isFullColor);
                    pill.Icon.color = isFullColor ? Color.white : iconColor;
                }
            }
            if (pill.Label != null)
            {
                RectTransform lRect = pill.Label.rectTransform;
                if (hasIcon)
                {
                    lRect.offsetMin = new Vector2(6f, -3f);
                    lRect.offsetMax = new Vector2(4f, -12f);
                    pill.Label.alignment = TextAnchor.LowerRight;
                    pill.Label.fontSize = 18;
                }
                else
                {
                    lRect.offsetMin = Vector2.zero;
                    lRect.offsetMax = Vector2.zero;
                    pill.Label.alignment = TextAnchor.MiddleCenter;
                    pill.Label.fontSize = 15;
                }
                pill.Label.text = stackText;
                pill.Label.color = Color.white;
            }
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

        private Text CreateCornerBadge(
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
            bool isStatCrystal = name == "AttackBadge" || name == "HealthBadge";
            if (name == "ArmorBadge")
            {
                if (_cachedArmorGemSprite == null) _cachedArmorGemSprite = Resources.Load<Sprite>("HovlVfx/HeroGem_Armor");
                bg.sprite = _cachedArmorGemSprite != null ? _cachedArmorGemSprite : GetSculptedShieldSprite();
                bg.color = _cachedArmorGemSprite != null ? Color.white : bgCol;
                bg.preserveAspect = _cachedArmorGemSprite != null;
            }
            else if (isStatCrystal && _has3DCrystalStats)
            {
                // Soft dark translucent radial contrast behind digits so the 3D amber/ruby crystal facets shine underneath
                bg.sprite = FantasyUiArt.CircleSprite;
                bg.color = new Color(0.04f, 0.03f, 0.05f, 0.42f);
            }
            else
            {
                bg.sprite = name.Contains("Mana") ? FantasyUiArt.CircleSprite : GetSculptedShieldSprite();
                bg.color = bgCol;
            }
            bg.type = Image.Type.Simple;
            bg.raycastTarget = false;

            if (!(isStatCrystal && _has3DCrystalStats) && !(name == "ArmorBadge" && _cachedArmorGemSprite != null))
            {
                Outline rim = go.AddComponent<Outline>();
                rim.effectColor = borderCol;
                rim.effectDistance = new Vector2(2f, -2f);
            }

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
                "LIFELINK", "VIGILANCE", "ARMOR_PIERCE", "HASTE", "CHARGE",
                "WALL", "UNTIRING", "UNTAPPABLE", "HEALING",
                "FINAL_TRIGGER", "INFLICT_BLEED", "INFLICT_POISON", "ETB"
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

            // Re-center active keyword pills cleanly along top-center bezel (y=92)
            if (idx == 1)
                _keywordPills[0].Go.GetComponent<RectTransform>().anchoredPosition = new Vector2(0f, 92f);
            else if (idx == 2)
            {
                _keywordPills[0].Go.GetComponent<RectTransform>().anchoredPosition = new Vector2(-36f, 92f);
                _keywordPills[1].Go.GetComponent<RectTransform>().anchoredPosition = new Vector2(36f, 92f);
            }
            else if (idx >= 3)
            {
                _keywordPills[0].Go.GetComponent<RectTransform>().anchoredPosition = new Vector2(-66f, 92f);
                _keywordPills[1].Go.GetComponent<RectTransform>().anchoredPosition = new Vector2(0f, 92f);
                _keywordPills[2].Go.GetComponent<RectTransform>().anchoredPosition = new Vector2(66f, 92f);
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

            // Collect all active statuses so we can display top 3 as Icon+Stack badges and "+N" overflow if >3
            var activeStatuses = new List<(string icon, string count, Color bg, Color rim, Color iconCol)>(6);
            if (st != null)
            {
                if (st.burn > 0)
                    activeStatuses.Add(("burn", st.burn.ToString(), new Color(0.28f, 0.11f, 0.04f, 0.95f), new Color(1.0f, 0.68f, 0.20f, 1f), new Color(1.0f, 0.62f, 0.18f, 1f)));
                if (_isFrozen)
                    activeStatuses.Add(("freeze", st.innateFreeze && st.freeze == 0 ? "∞" : st.freeze.ToString(), new Color(0.06f, 0.22f, 0.36f, 0.95f), new Color(0.48f, 0.92f, 1.0f, 1f), new Color(0.62f, 0.95f, 1.0f, 1f)));
                if (st.bleeding > 0)
                    activeStatuses.Add(("bleed", st.bleeding.ToString(), new Color(0.32f, 0.05f, 0.08f, 0.95f), new Color(1.0f, 0.38f, 0.42f, 1f), new Color(1.0f, 0.30f, 0.36f, 1f)));
                if (st.laceration > 0)
                    activeStatuses.Add(("bleed", st.laceration.ToString(), new Color(0.30f, 0.04f, 0.16f, 0.95f), new Color(1.0f, 0.34f, 0.62f, 1f), new Color(1.0f, 0.38f, 0.66f, 1f)));
                if (st.poison > 0)
                    activeStatuses.Add(("poison", st.poison.ToString(), new Color(0.06f, 0.24f, 0.10f, 0.95f), new Color(0.40f, 0.98f, 0.50f, 1f), new Color(0.46f, 1.0f, 0.54f, 1f)));
                if (st.wet > 0)
                    activeStatuses.Add(("wet", st.wet.ToString(), new Color(0.05f, 0.18f, 0.36f, 0.95f), new Color(0.38f, 0.82f, 1.0f, 1f), new Color(0.44f, 0.86f, 1.0f, 1f)));
                if (showSleep)
                    activeStatuses.Add(("sleep", st.sleep.ToString(), new Color(0.18f, 0.09f, 0.34f, 0.95f), new Color(0.76f, 0.58f, 1.0f, 1f), new Color(0.84f, 0.70f, 1.0f, 1f)));
                if (st.vulnerable > 0 || st.innateVulnerable)
                    activeStatuses.Add(("vulnerable", st.vulnerable > 0 ? st.vulnerable.ToString() : "x2", new Color(0.32f, 0.20f, 0.04f, 0.95f), new Color(1.0f, 0.84f, 0.28f, 1f), new Color(1.0f, 0.84f, 0.28f, 1f)));
                if (st.weakened > 0)
                    activeStatuses.Add(("weakened", st.weakened.ToString(), new Color(0.16f, 0.19f, 0.26f, 0.95f), new Color(0.74f, 0.82f, 0.92f, 1f), new Color(0.78f, 0.86f, 0.96f, 1f)));
            }

            if (minion != null)
            {
                if ((minion.souls ?? 0) > 0)
                    activeStatuses.Add(("star", minion.souls.ToString(), new Color(0.22f, 0.10f, 0.34f, 0.95f), new Color(0.86f, 0.64f, 1f, 1f), new Color(0.90f, 0.72f, 1f, 1f)));
                if ((minion.whiteDomeCharges ?? 0) > 0)
                    activeStatuses.Add(("dome", minion.whiteDomeCharges.ToString(), new Color(0.12f, 0.22f, 0.36f, 0.95f), new Color(0.72f, 0.92f, 1f, 1f), new Color(0.78f, 0.96f, 1f, 1f)));
                if (minion.edenStatsLocked)
                    activeStatuses.Add(("dome", "L", new Color(0.24f, 0.19f, 0.08f, 0.95f), new Color(1f, 0.86f, 0.42f, 1f), new Color(1f, 0.88f, 0.46f, 1f)));
                if (minion.timeDragonAwake)
                    activeStatuses.Add(("star", "★", new Color(0.16f, 0.22f, 0.36f, 0.95f), new Color(0.84f, 0.92f, 1f, 1f), new Color(0.90f, 0.96f, 1f, 1f)));
                if ((minion.emberPactThroughTurn ?? 0) > 0)
                    activeStatuses.Add(("burn", "★", new Color(0.34f, 0.12f, 0.04f, 0.95f), new Color(1f, 0.62f, 0.24f, 1f), new Color(1f, 0.66f, 0.26f, 1f)));
            }

            int total = activeStatuses.Count;
            int visibleIcons = total > 4 ? 3 : Mathf.Min(total, _statusPills.Count);
            for (int i = 0; i < visibleIcons; i++)
            {
                var item = activeStatuses[i];
                ApplyStatusIconBadge(_statusPills[i], item.icon, item.count, item.bg, item.rim, item.iconCol);
            }
            if (total > 4 && _statusPills.Count >= 4)
            {
                int overflowCount = total - 3;
                ApplyStatusIconBadge(_statusPills[3], null, $"+{overflowCount}",
                    new Color(0.14f, 0.12f, 0.16f, 0.96f),
                    new Color(0.92f, 0.78f, 0.42f, 1f),
                    Color.white);
                visibleIcons = 4;
            }
            for (int i = visibleIcons; i < _statusPills.Count; i++)
                _statusPills[i].Go.SetActive(false);

            SyncEdges(st);
            UpdateStatusVeil();
            SetFrozenFrostRigActive(_isFrozen && !_isDying);
        }

        private void SetFrozenFrostRigActive(bool active)
        {
            if (!active)
            {
                if (_frozenFrostRig != null && _frozenFrostRig.activeSelf)
                {
                    if (_frozenSnowflakesPs != null)
                        _frozenSnowflakesPs.Stop(true, ParticleSystemStopBehavior.StopEmittingAndClear);
                    _frozenFrostRig.SetActive(false);
                }
                return;
            }

            if (_frozenFrostRig == null)
                BuildFrozenFrostRig();

            if (_frozenFrostRig != null && !_frozenFrostRig.activeSelf)
            {
                _frozenFrostRig.SetActive(true);
                if (_frozenSnowflakesPs != null)
                {
                    _frozenSnowflakesPs.Clear(true);
                    _frozenSnowflakesPs.Play(true);
                }
            }
        }

        private void BuildFrozenFrostRig()
        {
            if (_visualRoot == null) return;

            if (_cachedCrystalGemMesh == null) _cachedCrystalGemMesh = Resources.Load<Mesh>("HovlVfx/CrystalGemMesh");
            if (_cachedFrostCrystalMat == null) _cachedFrostCrystalMat = Resources.Load<Material>("HovlVfx/M_HovlCrystal_Armor");
            if (_cachedFrostFlakeMat == null) _cachedFrostFlakeMat = Resources.Load<Material>("HovlVfx/M_HovlFrostFlake");

            _frozenFrostRig = new GameObject("FrozenFrostRig");
            _frozenFrostRig.transform.SetParent(_visualRoot, false);
            _frozenFrostRig.transform.localPosition = Vector3.zero;
            _frozenFrostRig.transform.localRotation = Quaternion.identity;
            _frozenFrostRig.transform.localScale = Vector3.one;

            // 1. Small 3D ice crystal shards clinging to the outer metallic frame (leaving art & ATK/HP clear)
            if (_cachedCrystalGemMesh != null && _cachedFrostCrystalMat != null)
            {
                var shards = new (Vector3 pos, Vector3 euler, Vector3 scale)[]
                {
                    // Top-left frost cluster
                    (new Vector3(-0.48f, 0.055f, 0.56f), new Vector3(48f, -35f, 28f), new Vector3(0.14f, 0.22f, 0.14f)),
                    (new Vector3(-0.42f, 0.050f, 0.59f), new Vector3(62f, -18f, 12f), new Vector3(0.10f, 0.16f, 0.10f)),
                    // Left edge frost rime
                    (new Vector3(-0.50f, 0.050f, 0.14f), new Vector3(58f, -72f, 20f), new Vector3(0.11f, 0.17f, 0.11f)),
                    (new Vector3(-0.50f, 0.048f, -0.18f), new Vector3(64f, -108f, -16f), new Vector3(0.10f, 0.15f, 0.10f)),
                    // Top-right & right-edge subtle crystal shards (below mana badge)
                    (new Vector3(0.49f, 0.052f, 0.30f), new Vector3(55f, 68f, -22f), new Vector3(0.11f, 0.17f, 0.11f)),
                    (new Vector3(0.16f, 0.048f, 0.60f), new Vector3(66f, 12f, -10f), new Vector3(0.10f, 0.15f, 0.10f)),
                };

                for (int i = 0; i < shards.Length; i++)
                {
                    GameObject shardGo = new GameObject($"FrostShard_{i}");
                    shardGo.transform.SetParent(_frozenFrostRig.transform, false);
                    shardGo.transform.localPosition = shards[i].pos;
                    shardGo.transform.localRotation = Quaternion.Euler(shards[i].euler);
                    shardGo.transform.localScale = shards[i].scale;

                    MeshFilter mf = shardGo.AddComponent<MeshFilter>();
                    mf.sharedMesh = _cachedCrystalGemMesh;

                    MeshRenderer mr = shardGo.AddComponent<MeshRenderer>();
                    mr.sharedMaterial = _cachedFrostCrystalMat;
                    mr.shadowCastingMode = ShadowCastingMode.Off;
                    mr.receiveShadows = false;
                }
            }

            // 2. Gentle clinging snowflakes drifting softly along the card perimeter
            GameObject psGo = new GameObject("FrozenSnowflakes");
            psGo.transform.SetParent(_frozenFrostRig.transform, false);
            psGo.transform.localPosition = new Vector3(0f, 0.09f, 0f);
            psGo.transform.localRotation = Quaternion.identity;

            ParticleSystem ps = psGo.AddComponent<ParticleSystem>();
            var main = ps.main;
            main.loop = true;
            main.playOnAwake = true;
            main.simulationSpace = ParticleSystemSimulationSpace.Local;
            main.scalingMode = ParticleSystemScalingMode.Hierarchy;
            main.startLifetime = new ParticleSystem.MinMaxCurve(0.95f, 1.55f);
            main.startSpeed = new ParticleSystem.MinMaxCurve(0.03f, 0.09f);
            main.startSize = new ParticleSystem.MinMaxCurve(0.065f, 0.115f);
            main.startRotation = new ParticleSystem.MinMaxCurve(0f, Mathf.PI * 2f);
            main.startColor = new ParticleSystem.MinMaxGradient(
                new Color(0.68f, 0.94f, 1.0f, 0.80f),
                new Color(0.92f, 0.99f, 1.0f, 0.92f));
            main.maxParticles = 20;

            var emission = ps.emission;
            emission.enabled = true;
            emission.rateOverTime = 2.5f;

            var shape = ps.shape;
            shape.enabled = true;
            shape.shapeType = ParticleSystemShapeType.BoxShell;
            shape.scale = new Vector3(1.06f, 0.06f, 1.26f);

            var vel = ps.velocityOverLifetime;
            vel.enabled = true;
            vel.space = ParticleSystemSimulationSpace.Local;
            vel.y = new ParticleSystem.MinMaxCurve(0.08f, 0.18f);

            var rot = ps.rotationOverLifetime;
            rot.enabled = true;
            rot.z = new ParticleSystem.MinMaxCurve(-1.2f, 1.2f);

            var colOverLife = ps.colorOverLifetime;
            colOverLife.enabled = true;
            Gradient grad = new Gradient();
            grad.SetKeys(
                new[]
                {
                    new GradientColorKey(new Color(0.75f, 0.96f, 1.0f), 0f),
                    new GradientColorKey(Color.white, 0.5f),
                    new GradientColorKey(new Color(0.45f, 0.88f, 1.0f), 1f)
                },
                new[]
                {
                    new GradientAlphaKey(0f, 0f),
                    new GradientAlphaKey(0.78f, 0.22f),
                    new GradientAlphaKey(0.62f, 0.72f),
                    new GradientAlphaKey(0f, 1f)
                });
            colOverLife.color = new ParticleSystem.MinMaxGradient(grad);

            ParticleSystemRenderer psr = psGo.GetComponent<ParticleSystemRenderer>();
            psr.renderMode = ParticleSystemRenderMode.Billboard;
            psr.shadowCastingMode = ShadowCastingMode.Off;
            psr.receiveShadows = false;
            if (_cachedFrostFlakeMat != null)
                psr.sharedMaterial = _cachedFrostFlakeMat;

            _frozenSnowflakesPs = ps;
            _frozenFrostRig.SetActive(false);
        }

        private readonly Image[] _edgeMarks = new Image[3];
        private static readonly Sprite[] EdgeArt = new Sprite[8];
        private int _edgeCount;

        private void EdgeMark(int index)
        {
            if (_edgeCount >= _edgeMarks.Length || _isDying) return;
            if (!EdgeArt[index])
            {
                var tex = Resources.Load<Texture2D>("BattleConditions");
                if (!tex) return;
                EdgeArt[index] = Sprite.Create(tex,new Rect(128*index,0,128,192),
                    new Vector2(.5f,.5f),100,0,SpriteMeshType.FullRect);
            }
            var mark = _edgeMarks[_edgeCount];
            if (!mark)
            {
                var go = new GameObject("ConditionEdge",typeof(RectTransform),typeof(Image));
                mark = _edgeMarks[_edgeCount] = go.GetComponent<Image>();
                mark.raycastTarget = false;
                var rt = mark.rectTransform;
                rt.SetParent(_statusVeilOverlay.transform.parent,false);
                rt.SetSiblingIndex(_statusVeilOverlay.transform.GetSiblingIndex()+1);
                rt.sizeDelta = new Vector2(35,52);
                rt.anchoredPosition = new Vector2(-92,48-48*_edgeCount);
            }
            mark.sprite = EdgeArt[index];
            mark.gameObject.SetActive(true);
            _edgeCount++;
        }

        private void SyncEdges(StatusEffectsDto st)
        {
            _edgeCount = 0;
            if (_statusVeilOverlay && st != null && !_isDying)
            {
                if (_hasBurn) EdgeMark(0);
                if (_isFrozen) EdgeMark(1);
                if (_hasPoison) EdgeMark(2);
                if (_hasBleed) EdgeMark(3);
                if (_hasWet) EdgeMark(4);
                if (_isAsleep) EdgeMark(5);
                if (st.vulnerable > 0 || st.innateVulnerable) EdgeMark(6);
                if (st.weakened > 0) EdgeMark(7);
            }
            for (int i = _edgeCount; i < _edgeMarks.Length; i++)
                if (_edgeMarks[i]) _edgeMarks[i].gameObject.SetActive(false);
        }


        private void UpdateStatusVeil()
        {
            if (_statusVeilOverlay == null) return;
            bool showReadyWhiteHalo = false;
            float readyHaloAlpha = 0f;
            if (_isDying)
            {
                _statusVeilOverlay.color = new Color(0.90f, 0.10f, 0.12f, 0.34f);
                SetFrozenFrostRigActive(false);
                return;
            }
            if (_isFrozen)
                _statusVeilOverlay.color = new Color(0.36f, 0.86f, 1.0f, 0.065f);
            else if (_isAsleep)
                _statusVeilOverlay.color = new Color(0.28f, 0.14f, 0.62f, 0.065f);
            else if (_hasBurn)
                _statusVeilOverlay.color = new Color(1.0f, 0.36f, 0.06f, 0.065f);
            else if (_hasBleed)
                _statusVeilOverlay.color = new Color(0.84f, 0.06f, 0.12f, 0.065f);
            else if (_hasPoison)
                _statusVeilOverlay.color = new Color(0.16f, 0.80f, 0.24f, 0.065f);
            else if (_hasWet)
                _statusVeilOverlay.color = new Color(0.12f, 0.60f, 0.98f, 0.065f);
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
            return ArcaneTavern.UI.PaintedCardFace.TryGetKeywordBadgeStyle(kw, out label, out bg, out rim);
        }

        public void SetHasValidAbility(bool hasValidAbility)
        {
            bool showReadyWhiteHalo = false;
            float readyHaloAlpha = 0f;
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

        public void SetLethalPreview(bool isLethal)
        {
            if (_isDying) isLethal = false;
            _isLethalPreview = isLethal;
            if (_lethalSkullGo != null && _lethalSkullGo.activeSelf != isLethal)
                _lethalSkullGo.SetActive(isLethal);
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
            bool showReadyWhiteHalo = false;
            float readyHaloAlpha = 0f;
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
        FlightPlumes flightEffect;
        void OnEnable() => visibleCards.Add(this);
        void OnDisable()
        {
            visibleCards.Remove(this);
            if (flightEffect) flightEffect.gameObject.SetActive(false);
        }

        void LateUpdate()
        {
            if (_edgeCount > 0 && _hasBurn && !_isDying)
            {
                float heat = Time.time * 5f + _bobPhase;
                _edgeMarks[0].rectTransform.localScale = new Vector3(1,1+.06f*Mathf.Sin(heat)+.025f*Mathf.Sin(heat*2.3f),1);
            }
            else if (_edgeMarks[0]) _edgeMarks[0].rectTransform.localScale = Vector3.one;
            if (!_isFlying || _isFrozen || _isAsleep || _isDying || !_visualRoot)
            {
                if (flightEffect && flightEffect.gameObject.activeSelf) flightEffect.gameObject.SetActive(false);
                return;
            }
            if (!flightEffect) flightEffect = FlightPlumes.Attach(_visualRoot, StreamingCardCatalog.GetCard(CardId), CardId);
            bool left = true, right = true;
            foreach (var other in visibleCards)
            {
                if (!other || other == this || other.transform.parent != transform.parent) continue;
                var delta = other.RestPosition - RestPosition;
                if (Mathf.Abs(delta.z) > .55f || Mathf.Abs(delta.x) > 1.55f) continue;
                if (delta.x < 0) left = false;
                else right = false;
            }
            flightEffect.Pose(left, right, _isTapped);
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

            if (_isLethalPreview && _lethalSkullGo != null && _lethalSkullGo.activeSelf)
            {
                float skullScale = 1.0f + 0.08f * Mathf.Sin(Time.time * 6.5f);
                _lethalSkullGo.transform.localScale = new Vector3(skullScale, skullScale, 1f);
            }

            UpdateAuraColor();
        }

        private void UpdateAuraColor()
        {
            Color auraCol;
            Color rimCol = Color.clear;

            bool showReadyWhiteHalo = false;
            float readyHaloAlpha = 0f;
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
                float pulse = 0.76f + 0.24f * Mathf.Sin(Time.time * 3.0f);
                // Soft rounded pearl-white glow matching HandCardUI (no harsh green box rim or text pill)
                auraCol = new Color(0.98f, 0.96f, 0.90f, 0.34f * pulse);
                rimCol = Color.clear;
                showReadyWhiteHalo = true;
                readyHaloAlpha = 0.94f * pulse;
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

            if (_readyHaloRenderer != null && _readyHaloMat != null)
            {
                _readyHaloRenderer.enabled = showReadyWhiteHalo;
                if (showReadyWhiteHalo)
                    _readyHaloMat.SetColor(BaseColorId, new Color(1.0f, 0.99f, 0.95f, readyHaloAlpha));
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
            if (_cardFitter != null && gameObject.activeInHierarchy)
            {
                _cardFitter.PlayLoRSummonSlam(_restPosition);
                return;
            }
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
            float t1 = 0.10f;
            for (float e = 0f; e < t1; e += Time.deltaTime)
            {
                transform.position = Vector3.Lerp(startPos, pullBackPos, e / t1);
                yield return null;
            }

            Vector3 impactPos = targetWorldPos - normDir * 0.42f + Vector3.up * 0.28f;
            float t2 = 0.13f;
            for (float e = 0f; e < t2; e += Time.deltaTime)
            {
                float k = e / t2;
                transform.position = Vector3.Lerp(pullBackPos, impactPos, k * k);
                yield return null;
            }

            onImpact?.Invoke();

            for (float stop = 0f; stop < 0.05f; stop += Time.deltaTime)
                yield return null;

            float t3 = 0.19f;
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
                    _propBlock.Clear();
                    _propBlock.SetColor(BaseColorId, Color.Lerp(baseCol, flashCol, damp));
                    _chassisRenderer.SetPropertyBlock(_propBlock);
                }
                yield return null;
            }

            transform.position = _restPosition;
            if (_chassisRenderer != null)
            {
                _propBlock.Clear();
                _propBlock.SetColor(BaseColorId, baseCol);
                _chassisRenderer.SetPropertyBlock(_propBlock);
            }
        }

        public void PlayLethalDeathSequence(Action onShatterImpact, Action onComplete)
        {
            bool showReadyWhiteHalo = false;
            float readyHaloAlpha = 0f;
            if (_isDying) return;
            _isDying = true;
            SyncEdges(null);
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
                    _propBlock.Clear();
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

        private void SpawnCornerCrystal3D(string crystalName, Vector3 localPos, Quaternion localRot, Material mat)
        {
            GameObject go = new GameObject(crystalName);
            go.transform.SetParent(_visualRoot, false);
            go.transform.localPosition = localPos;
            go.transform.localRotation = localRot;
            go.transform.localScale = new Vector3(0.20f, 0.27f, 0.07f);

            MeshFilter mf = go.AddComponent<MeshFilter>();
            mf.sharedMesh = _cachedCrystalGemMesh;
            MeshRenderer mr = go.AddComponent<MeshRenderer>();
            mr.sharedMaterial = mat;
            mr.shadowCastingMode = ShadowCastingMode.On;
            mr.receiveShadows = false;
        }

        private static void ApplyArtTextureToMaterial(Material mat, Texture2D artTex, Color accentCol, float quadAspect)
        {
            if (mat == null) return;
            if (artTex != null)
            {
                mat.SetTexture(BaseMapId, artTex);
                mat.SetColor(BaseColorId, Color.white);
                float texAspect = (float)artTex.width / Mathf.Max(1, artTex.height);
                float scaleX = texAspect > quadAspect ? (quadAspect / texAspect) : 1f;
                float scaleY = texAspect < quadAspect ? (texAspect / quadAspect) : 1f;
                mat.SetTextureScale(BaseMapId, new Vector2(scaleX, scaleY));
                mat.SetTextureOffset(BaseMapId, new Vector2((1f - scaleX) * 0.5f, (1f - scaleY) * 0.5f));
            }
            else
            {
                mat.SetColor(BaseColorId, accentCol);
            }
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
            if (_readyHaloMat != null) Destroy(_readyHaloMat);
        }
    }
}
