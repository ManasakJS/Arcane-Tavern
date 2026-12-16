using System;
using System.Collections.Generic;
using ArcaneTavern.Arena;
using ArcaneTavern.Cards;
using ArcaneTavern.Net;
using UnityEngine;
using UnityEngine.UI;

namespace ArcaneTavern.UI
{
    /// <summary>
    /// Diegetic 3D board overlays matching Arcane Tavern's web UI:
    /// pinned circular Deck & Graveyard counts over 3D stacks/trays,
    /// dynamic 3D deck stack height scaling, top Graveyard card art quad,
    /// and subtle etched FLANK / CENTER labels on empty creature slots.
    /// </summary>
    public class BoardDiegeticOverlay : MonoBehaviour
    {
        private static readonly int BaseColorId = Shader.PropertyToID("_BaseColor");
        private static readonly int EmissionColorId = Shader.PropertyToID("_EmissionColor");

        private static readonly Color DimRuneColor = new Color(0.26f, 0.28f, 0.32f, 1f);
        private static readonly Color ActiveRuneColor = new Color(0.62f, 0.78f, 1.0f, 1f);
        private static readonly Color ActiveRuneEmission = new Color(0.55f, 0.75f, 1.25f, 1f);

        [SerializeField] private Camera mainCamera;
        [SerializeField] private Transform hudCanvasRoot;
        [SerializeField] private Transform playerDeckAnchor;
        [SerializeField] private Transform opponentDeckAnchor;
        [SerializeField] private Transform playerGraveyardAnchor;
        [SerializeField] private Transform opponentGraveyardAnchor;
        [SerializeField] private ArenaSlotView[] allSlots;
        [SerializeField] private Material cardArtMat;

        private RectTransform _root;
        private Canvas _canvas;
        private RectTransform _canvasRect;

        private RectTransform _plyDeckBadge;
        private Text _plyDeckTxt;
        private RectTransform _oppDeckBadge;
        private Text _oppDeckTxt;

        private RectTransform _plyGyBadge;
        private Text _plyGyTxt;
        private RectTransform _oppGyBadge;
        private Text _oppGyTxt;

        private PhysicalDeckStack3D _plyDeckStack;
        private PhysicalDeckStack3D _oppDeckStack;
        private bool _firstDeckSync = true;

        private readonly List<Renderer> _plyGyRunes = new List<Renderer>(2);
        private readonly List<Renderer> _oppGyRunes = new List<Renderer>(2);
        private MaterialPropertyBlock _runePropBlock;
        private int _lastPlyGyCount = -1;
        private int _lastOppGyCount = -1;
        private int? _plyGyCountOverride;

        // Spectral Graveyard-Usable Highlight Rig (for cards/abilities activatable from graveyard)
        private GameObject _plyGyReadyRigRoot;
        private Renderer _plyGyReadyRingRenderer;
        private Material _plyGyReadyRingMat;
        private Texture2D _plyGyReadyRingTex;
        private Light _plyGyReadyLight;
        private ParticleSystem _plyGyReadyWisps;
        private Material _plyGyReadyWispMat;
        private Outline _plyGyBadgeRim;
        private bool _plyGyReadyGlowActive;
        private Color _plyGyReadyColor = new Color(0.18f, 0.94f, 0.76f, 1f);

        public bool IsGraveyardReadyGlowActive => _plyGyReadyGlowActive;

        public Vector3 PlayerGraveyardWorldPosition =>
            playerGraveyardAnchor != null ? playerGraveyardAnchor.position : new Vector3(5.8f, 0.35f, -2.5f);

        public bool TryGetPlayerDeckLocalPosition(RectTransform targetRect, out Vector2 localPos)
        {
            localPos = new Vector2(480f, 36f);
            if (targetRect == null || playerDeckAnchor == null || mainCamera == null) return false;
            Vector3 screenPos = mainCamera.WorldToScreenPoint(playerDeckAnchor.position + new Vector3(0f, 0.20f, 0f));
            if (screenPos.z <= 0.01f) return false;
            Camera uiCam = (_canvas != null && _canvas.renderMode != RenderMode.ScreenSpaceOverlay) ? _canvas.worldCamera : null;
            return RectTransformUtility.ScreenPointToLocalPointInRectangle(targetRect, screenPos, uiCam, out localPos);
        }

        public void SetPlayerGraveyardCountOverride(int? count)
        {
            _plyGyCountOverride = count;
            if (count.HasValue)
            {
                int val = Mathf.Max(0, count.Value);
                if (_plyGyTxt != null) _plyGyTxt.text = val.ToString();
                if (val != _lastPlyGyCount)
                {
                    _lastPlyGyCount = val;
                    UpdateGraveyardRuneGlow(_plyGyRunes, val);
                }
            }
        }

        private readonly List<RectTransform> _slotTagRects = new List<RectTransform>();
        private readonly List<Text> _slotTagTexts = new List<Text>();
        private readonly List<Vector3> _slotWorldCenters = new List<Vector3>();
        private readonly bool[] _plyOccupied = new bool[7];
        private readonly bool[] _oppOccupied = new bool[7];
        private readonly List<int> _slotMapIndices = new List<int>();
        private readonly List<bool> _slotMapIsPlayer = new List<bool>();

        public event Action<bool> OnGraveyardClicked;

        public void Configure(
            Camera cam,
            Transform canvasRoot,
            Transform plyDeck,
            Transform oppDeck,
            Transform plyGy,
            Transform oppGy,
            ArenaSlotView[] slots,
            Material artMat)
        {
            mainCamera = cam;
            hudCanvasRoot = canvasRoot;
            playerDeckAnchor = plyDeck;
            opponentDeckAnchor = oppDeck;
            playerGraveyardAnchor = plyGy;
            opponentGraveyardAnchor = oppGy;
            allSlots = slots;
            cardArtMat = artMat;
        }

        private void Awake()
        {
            EnsureBuilt();
        }

        private void OnDestroy()
        {
            _plyGyRunes.Clear();
            _oppGyRunes.Clear();
            if (_plyGyReadyRingMat != null) Destroy(_plyGyReadyRingMat);
            if (_plyGyReadyRingTex != null) Destroy(_plyGyReadyRingTex);
            if (_plyGyReadyWispMat != null) Destroy(_plyGyReadyWispMat);
        }

        public void EnsureBuilt()
        {
            if (_root != null || hudCanvasRoot == null) return;

            if (mainCamera == null) mainCamera = Camera.main;
            _canvas = hudCanvasRoot.GetComponentInParent<Canvas>();
            _canvasRect = hudCanvasRoot as RectTransform ?? (_canvas != null ? _canvas.GetComponent<RectTransform>() : null);

            GameObject go = new GameObject("DiegeticBoardOverlayRoot");
            go.transform.SetParent(hudCanvasRoot, false);
            go.transform.SetAsFirstSibling();
            _root = go.AddComponent<RectTransform>();
            _root.anchorMin = Vector2.zero;
            _root.anchorMax = Vector2.one;
            _root.offsetMin = Vector2.zero;
            _root.offsetMax = Vector2.zero;

            Font font = ArenaFontProvider.GetFont();

            _plyDeckBadge = CreateCountBadge("PlyDeckBadge", font, "35", new Color(0.11f, 0.14f, 0.22f, 0.96f), out _plyDeckTxt, null);
            _oppDeckBadge = CreateCountBadge("OppDeckBadge", font, "36", new Color(0.11f, 0.14f, 0.22f, 0.96f), out _oppDeckTxt, null);
            _plyGyBadge = CreateCountBadge("PlyGyBadge", font, "0", new Color(0.16f, 0.12f, 0.22f, 0.96f), out _plyGyTxt, () => OnGraveyardClicked?.Invoke(true));
            _plyGyBadgeRim = _plyGyBadge != null ? _plyGyBadge.GetComponent<Outline>() : null;
            _oppGyBadge = CreateCountBadge("OppDeckGyBadge", font, "0", new Color(0.16f, 0.12f, 0.22f, 0.96f), out _oppGyTxt, () => OnGraveyardClicked?.Invoke(false));

            BuildPlayerGraveyardReadyGlowRig();

            if (playerDeckAnchor != null) _plyDeckStack = playerDeckAnchor.GetComponent<PhysicalDeckStack3D>();
            if (opponentDeckAnchor != null) _oppDeckStack = opponentDeckAnchor.GetComponent<PhysicalDeckStack3D>();

            _runePropBlock = new MaterialPropertyBlock();
            CollectGraveyardRuneRenderers(playerGraveyardAnchor, _plyGyRunes);
            CollectGraveyardRuneRenderers(opponentGraveyardAnchor, _oppGyRunes);
            UpdateGraveyardRuneGlow(_plyGyRunes, 0);
            UpdateGraveyardRuneGlow(_oppGyRunes, 0);

            if (allSlots != null)
            {
                for (int i = 0; i < allSlots.Length; i++)
                {
                    ArenaSlotView s = allSlots[i];
                    if (s == null) continue;
                    string label = s.SlotIndex == 3 ? "CENTER" : ((s.SlotIndex == 0 || s.SlotIndex == 6) ? "FLANK" : "");
                    if (string.IsNullOrEmpty(label)) continue;

                    Text txt = UiFactory.CreateFixedText(_root, $"SlotTag_{(s.IsPlayerSide ? "P" : "E")}{s.SlotIndex}",
                        font, 11, FontStyle.Bold, TextAnchor.MiddleCenter,
                        new Color(0.84f, 0.72f, 0.44f, 0.55f), label,
                        new Vector2(0.5f, 0.5f), Vector2.zero, new Vector2(84f, 18f));
                    _slotTagRects.Add(txt.GetComponent<RectTransform>());
                    _slotTagTexts.Add(txt);
                    _slotWorldCenters.Add(s.transform.position + Vector3.up * 0.03f);
                    _slotMapIndices.Add(s.SlotIndex);
                    _slotMapIsPlayer.Add(s.IsPlayerSide);
                }
            }

            SetVisible(false);
        }

        public void SetVisible(bool visible)
        {
            if (_root != null) _root.gameObject.SetActive(visible);
        }

        public void SyncState(ServerGameState state)
        {
            EnsureBuilt();
            if (state == null || state.players == null) return;
            SetVisible(state.phase != "MULLIGAN");

            Array.Clear(_plyOccupied, 0, _plyOccupied.Length);
            Array.Clear(_oppOccupied, 0, _oppOccupied.Length);

            if (state.players.TryGetValue("player", out ServerPlayerState ply))
            {
                int deckCount = ply.deck?.Count ?? 0;
                int gyCount = _plyGyCountOverride ?? (ply.graveyard?.Count ?? 0);
                if (_plyDeckTxt != null) _plyDeckTxt.text = deckCount.ToString();
                if (_plyGyTxt != null) _plyGyTxt.text = gyCount.ToString();
                _plyDeckStack?.SetCount(deckCount, _firstDeckSync);
                if (gyCount != _lastPlyGyCount)
                {
                    _lastPlyGyCount = gyCount;
                    UpdateGraveyardRuneGlow(_plyGyRunes, gyCount);
                }

                if (ply.board != null)
                {
                    for (int i = 0; i < ply.board.Count; i++)
                    {
                        if (ply.board[i] == null) continue;
                        int s = ply.board[i].slotIndex;
                        if (s >= 0 && s < 7) _plyOccupied[s] = true;
                    }
                }
            }

            if (state.players.TryGetValue("ai", out ServerPlayerState ai))
            {
                int deckCount = ai.deck?.Count ?? 0;
                int gyCount = ai.graveyard?.Count ?? 0;
                if (_oppDeckTxt != null) _oppDeckTxt.text = deckCount.ToString();
                if (_oppGyTxt != null) _oppGyTxt.text = gyCount.ToString();
                _oppDeckStack?.SetCount(deckCount, _firstDeckSync);
                if (gyCount != _lastOppGyCount)
                {
                    _lastOppGyCount = gyCount;
                    UpdateGraveyardRuneGlow(_oppGyRunes, gyCount);
                }

                if (ai.board != null)
                {
                    for (int i = 0; i < ai.board.Count; i++)
                    {
                        if (ai.board[i] == null) continue;
                        int s = ai.board[i].slotIndex;
                        if (s >= 0 && s < 7) _oppOccupied[s] = true;
                    }
                }
            }

            _firstDeckSync = false;

            for (int i = 0; i < _slotTagTexts.Count; i++)
            {
                int idx = _slotMapIndices[i];
                bool occupied = idx >= 0 && idx < 7 && (_slotMapIsPlayer[i] ? _plyOccupied[idx] : _oppOccupied[idx]);
                if (_slotTagTexts[i] != null)
                    _slotTagTexts[i].gameObject.SetActive(!occupied);
            }
        }

        public void SetGraveyardReadyGlow(bool active, Color? accentOverride = null)
        {
            if (accentOverride.HasValue)
                _plyGyReadyColor = accentOverride.Value;

            if (_plyGyReadyRigRoot == null && active)
                BuildPlayerGraveyardReadyGlowRig();

            _plyGyReadyGlowActive = active;
            if (_plyGyReadyRigRoot != null)
                _plyGyReadyRigRoot.SetActive(active);

            if (_plyGyReadyWisps != null)
            {
                if (active && !_plyGyReadyWisps.isPlaying) _plyGyReadyWisps.Play();
                else if (!active && _plyGyReadyWisps.isPlaying) _plyGyReadyWisps.Stop(true, ParticleSystemStopBehavior.StopEmittingAndClear);
            }

            if (_plyGyBadgeRim != null)
            {
                _plyGyBadgeRim.effectColor = active
                    ? _plyGyReadyColor
                    : new Color(0.92f, 0.78f, 0.42f, 0.92f);
            }
        }

        private void BuildPlayerGraveyardReadyGlowRig()
        {
            if (_plyGyReadyRigRoot != null || playerGraveyardAnchor == null) return;

            _plyGyReadyRigRoot = new GameObject("PlayerGraveyardReadyGlowRig");
            _plyGyReadyRigRoot.transform.SetParent(playerGraveyardAnchor, false);
            _plyGyReadyRigRoot.transform.localPosition = Vector3.zero;

            // 1. Procedural glowing spectral ring texture (emerald-cyan outer aura + crisp inner rune ring)
            const int n = 128;
            _plyGyReadyRingTex = new Texture2D(n, n, TextureFormat.RGBA32, false)
            {
                name = "GraveyardReadyRing_Tex",
                wrapMode = TextureWrapMode.Clamp,
                filterMode = FilterMode.Bilinear
            };
            var px = new Color32[n * n];
            float half = n * 0.5f;
            for (int y = 0; y < n; y++)
            {
                float ny = ((y + 0.5f) - half) / half;
                for (int x = 0; x < n; x++)
                {
                    float nx = ((x + 0.5f) - half) / half;
                    float r = Mathf.Sqrt(nx * nx + ny * ny);
                    float ang = Mathf.Atan2(ny, nx);
                    float outerRing = Mathf.Exp(-Mathf.Pow((r - 0.78f) / 0.065f, 2f));
                    float innerRing = Mathf.Exp(-Mathf.Pow((r - 0.54f) / 0.032f, 2f)) * (0.55f + 0.45f * Mathf.Cos(ang * 8f));
                    float softHalo = Mathf.Exp(-Mathf.Pow((r - 0.72f) / 0.22f, 2f)) * 0.42f;
                    float edgeFade = Mathf.Clamp01((1.0f - r) * 8f);
                    float a = Mathf.Clamp01((outerRing * 0.92f + innerRing * 0.58f + softHalo) * edgeFade);
                    px[y * n + x] = new Color(1f, 1f, 1f, a);
                }
            }
            _plyGyReadyRingTex.SetPixels32(px);
            _plyGyReadyRingTex.Apply(false, true);

            GameObject ringGo = GameObject.CreatePrimitive(PrimitiveType.Quad);
            ringGo.name = "PlayerGraveyardReadyRing";
            Destroy(ringGo.GetComponent<Collider>());
            ringGo.transform.SetParent(_plyGyReadyRigRoot.transform, false);
            ringGo.transform.localPosition = new Vector3(0f, 0.055f, 0f);
            ringGo.transform.localRotation = Quaternion.Euler(90f, 0f, 0f);
            ringGo.transform.localScale = new Vector3(1.52f, 1.52f, 1f);
            _plyGyReadyRingRenderer = ringGo.GetComponent<Renderer>();
            _plyGyReadyRingRenderer.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
            _plyGyReadyRingRenderer.receiveShadows = false;

            Shader unlitShader = Shader.Find("Universal Render Pipeline/Unlit") ?? Shader.Find("Sprites/Default");
            _plyGyReadyRingMat = new Material(unlitShader);
            _plyGyReadyRingMat.SetTexture(BaseColorId == 0 ? Shader.PropertyToID("_BaseMap") : Shader.PropertyToID("_BaseMap"), _plyGyReadyRingTex);
            _plyGyReadyRingMat.SetColor(BaseColorId, _plyGyReadyColor);
            if (_plyGyReadyRingMat.HasProperty("_Surface")) _plyGyReadyRingMat.SetFloat("_Surface", 1f);
            _plyGyReadyRingMat.SetOverrideTag("RenderType", "Transparent");
            if (_plyGyReadyRingMat.HasProperty("_SrcBlend")) _plyGyReadyRingMat.SetInt("_SrcBlend", (int)UnityEngine.Rendering.BlendMode.SrcAlpha);
            if (_plyGyReadyRingMat.HasProperty("_DstBlend")) _plyGyReadyRingMat.SetInt("_DstBlend", (int)UnityEngine.Rendering.BlendMode.One);
            if (_plyGyReadyRingMat.HasProperty("_ZWrite")) _plyGyReadyRingMat.SetInt("_ZWrite", 0);
            _plyGyReadyRingMat.EnableKeyword("_SURFACE_TYPE_TRANSPARENT");
            _plyGyReadyRingMat.renderQueue = (int)UnityEngine.Rendering.RenderQueue.Transparent + 2;
            _plyGyReadyRingRenderer.sharedMaterial = _plyGyReadyRingMat;

            // 2. Soft Spectral Point Light illuminating the 3D headstone & shovel
            GameObject lightGo = new GameObject("PlayerGraveyardReadyLight");
            lightGo.transform.SetParent(_plyGyReadyRigRoot.transform, false);
            lightGo.transform.localPosition = new Vector3(0f, 0.52f, 0f);
            _plyGyReadyLight = lightGo.AddComponent<Light>();
            _plyGyReadyLight.type = LightType.Point;
            _plyGyReadyLight.color = _plyGyReadyColor;
            _plyGyReadyLight.range = 2.4f;
            _plyGyReadyLight.intensity = 1.6f;
            _plyGyReadyLight.shadows = LightShadows.None;

            // 3. Rising Spectral Soul Wisps ParticleSystem
            GameObject psGo = new GameObject("PlayerGraveyardReadyWisps");
            psGo.transform.SetParent(_plyGyReadyRigRoot.transform, false);
            psGo.transform.localPosition = new Vector3(0f, 0.12f, 0f);
            _plyGyReadyWisps = psGo.AddComponent<ParticleSystem>();
            var main = _plyGyReadyWisps.main;
            main.loop = true;
            main.playOnAwake = false;
            main.startLifetime = new ParticleSystem.MinMaxCurve(1.1f, 1.85f);
            main.startSpeed = new ParticleSystem.MinMaxCurve(0.28f, 0.56f);
            main.startSize = new ParticleSystem.MinMaxCurve(0.06f, 0.14f);
            main.startColor = new ParticleSystem.MinMaxGradient(_plyGyReadyColor, new Color(0.68f, 1.0f, 0.94f, 0.92f));
            main.maxParticles = 28;
            main.simulationSpace = ParticleSystemSimulationSpace.World;

            var emission = _plyGyReadyWisps.emission;
            emission.rateOverTime = 11f;

            var shape = _plyGyReadyWisps.shape;
            shape.shapeType = ParticleSystemShapeType.Circle;
            shape.radius = 0.44f;
            shape.rotation = new Vector3(-90f, 0f, 0f);

            var colLife = _plyGyReadyWisps.colorOverLifetime;
            colLife.enabled = true;
            Gradient g = new Gradient();
            g.SetKeys(
                new[] { new GradientColorKey(_plyGyReadyColor, 0f), new GradientColorKey(new Color(0.75f, 1f, 0.96f), 1f) },
                new[] { new GradientAlphaKey(0f, 0f), new GradientAlphaKey(0.9f, 0.22f), new GradientAlphaKey(0f, 1f) });
            colLife.color = new ParticleSystem.MinMaxGradient(g);

            var psRend = psGo.GetComponent<ParticleSystemRenderer>();
            Shader pShader = Shader.Find("Universal Render Pipeline/Particles/Unlit") ?? Shader.Find("Particles/Standard Unlit") ?? unlitShader;
            _plyGyReadyWispMat = new Material(pShader);
            if (_plyGyReadyWispMat.HasProperty("_BaseColor")) _plyGyReadyWispMat.SetColor("_BaseColor", Color.white);
            if (_plyGyReadyWispMat.HasProperty("_Surface")) _plyGyReadyWispMat.SetFloat("_Surface", 1f);
            if (_plyGyReadyWispMat.HasProperty("_SrcBlend")) _plyGyReadyWispMat.SetInt("_SrcBlend", (int)UnityEngine.Rendering.BlendMode.SrcAlpha);
            if (_plyGyReadyWispMat.HasProperty("_DstBlend")) _plyGyReadyWispMat.SetInt("_DstBlend", (int)UnityEngine.Rendering.BlendMode.One);
            if (_plyGyReadyWispMat.HasProperty("_ZWrite")) _plyGyReadyWispMat.SetInt("_ZWrite", 0);
            psRend.sharedMaterial = _plyGyReadyWispMat;

            _plyGyReadyRigRoot.SetActive(false);
        }

        private void LateUpdate()
        {
            if (_plyGyReadyGlowActive && _plyGyReadyRigRoot != null)
            {
                float pulse = 0.72f + 0.28f * Mathf.Sin(Time.time * 3.1f);
                if (_plyGyReadyRingRenderer != null)
                    _plyGyReadyRingRenderer.transform.localRotation = Quaternion.Euler(90f, Time.time * 18f, 0f);
                if (_plyGyReadyRingMat != null)
                    _plyGyReadyRingMat.SetColor(BaseColorId, new Color(_plyGyReadyColor.r, _plyGyReadyColor.g, _plyGyReadyColor.b, 0.88f * pulse));
                if (_plyGyReadyLight != null)
                {
                    _plyGyReadyLight.color = _plyGyReadyColor;
                    _plyGyReadyLight.intensity = 1.15f + 0.85f * pulse;
                }
            }

            if (_root == null || !_root.gameObject.activeSelf || mainCamera == null || _canvasRect == null) return;

            PositionBadge(playerDeckAnchor, new Vector3(0.40f, 0.22f, -0.46f), _plyDeckBadge);
            PositionBadge(opponentDeckAnchor, new Vector3(0.40f, 0.22f, -0.46f), _oppDeckBadge);
            PositionBadge(playerGraveyardAnchor, new Vector3(0.42f, 0.04f, -0.48f), _plyGyBadge);
            PositionBadge(opponentGraveyardAnchor, new Vector3(0.42f, 0.04f, -0.48f), _oppGyBadge);

            for (int i = 0; i < _slotTagRects.Count; i++)
            {
                if (_slotTagTexts[i] == null || !_slotTagTexts[i].gameObject.activeSelf) continue;
                ProjectWorldToCanvas(_slotWorldCenters[i], _slotTagRects[i]);
            }
        }

        private void PositionBadge(Transform anchor, Vector3 offset, RectTransform badge)
        {
            if (anchor == null || badge == null) return;
            ProjectWorldToCanvas(anchor.position + offset, badge);
        }

        private void ProjectWorldToCanvas(Vector3 worldPos, RectTransform target)
        {
            Vector3 screenPos = mainCamera.WorldToScreenPoint(worldPos);
            if (screenPos.z < 0.1f)
            {
                target.gameObject.SetActive(false);
                return;
            }
            if (!target.gameObject.activeSelf) target.gameObject.SetActive(true);

            Camera uiCam = _canvas != null && _canvas.renderMode != RenderMode.ScreenSpaceOverlay ? mainCamera : null;
            if (RectTransformUtility.ScreenPointToLocalPointInRectangle(_canvasRect, screenPos, uiCam, out Vector2 localPt))
                target.anchoredPosition = localPt;
        }

        private RectTransform CreateCountBadge(string name, Font font, string initial, Color fill, out Text lbl, Action onClick)
        {
            RectTransform rect = UiFactory.CreatePanel(
                _root, name,
                new Vector2(0.5f, 0.5f), new Vector2(0.5f, 0.5f), new Vector2(0.5f, 0.5f),
                Vector2.zero, new Vector2(30f, 30f),
                fill, new Color(0.95f, 0.78f, 0.34f, 0.95f), onClick != null);

            Image img = rect.GetComponent<Image>();
            img.sprite = FantasyUiArt.CircleSprite;
            img.type = Image.Type.Simple;

            if (onClick != null)
            {
                Button btn = rect.gameObject.AddComponent<Button>();
                btn.targetGraphic = img;
                btn.onClick.AddListener(() => onClick());
            }

            lbl = UiFactory.CreateText(rect, "Val", font, 13, FontStyle.Bold, TextAnchor.MiddleCenter,
                new Color(1f, 0.94f, 0.80f, 1f), initial, Vector2.zero, Vector2.one, Vector2.zero, Vector2.zero);
            return rect;
        }

        private static void UpdateDeckHeight(Transform deck, Vector3 baseScale, int count)
        {
            if (deck == null) return;
            if (count <= 0)
            {
                deck.gameObject.SetActive(false);
                return;
            }
            deck.gameObject.SetActive(true);
            float ratio = Mathf.Clamp(count / 40f, 0.12f, 1.0f);
            deck.localScale = new Vector3(baseScale.x, baseScale.y * ratio, baseScale.z);
        }

        private static void CollectGraveyardRuneRenderers(Transform anchor, List<Renderer> target)
        {
            target.Clear();
            if (anchor == null) return;
            Renderer[] all = anchor.GetComponentsInChildren<Renderer>(true);
            for (int i = 0; i < all.Length; i++)
            {
                if (all[i] != null && all[i].gameObject.name.StartsWith("GraveRuneSigil", StringComparison.Ordinal))
                    target.Add(all[i]);
            }
        }

        private void UpdateGraveyardRuneGlow(List<Renderer> runes, int gyCount)
        {
            if (runes == null || runes.Count == 0 || _runePropBlock == null) return;

            bool hasCards = gyCount > 0;
            float scale = hasCards ? Mathf.Lerp(1.0f, 1.45f, Mathf.Clamp01(gyCount / 8f)) : 0f;
            Color baseCol = hasCards ? ActiveRuneColor : DimRuneColor;
            Color emissiveCol = hasCards ? ActiveRuneEmission * scale : Color.black;

            for (int i = 0; i < runes.Count; i++)
            {
                Renderer r = runes[i];
                if (r == null) continue;
                r.GetPropertyBlock(_runePropBlock);
                _runePropBlock.SetColor(BaseColorId, baseCol);
                _runePropBlock.SetColor(EmissionColorId, emissiveCol);
                r.SetPropertyBlock(_runePropBlock);
            }
        }
    }
}
