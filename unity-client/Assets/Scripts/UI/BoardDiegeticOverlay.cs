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
            _oppGyBadge = CreateCountBadge("OppGyBadge", font, "0", new Color(0.16f, 0.12f, 0.22f, 0.96f), out _oppGyTxt, () => OnGraveyardClicked?.Invoke(false));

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
                int gyCount = ply.graveyard?.Count ?? 0;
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

        private void LateUpdate()
        {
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
