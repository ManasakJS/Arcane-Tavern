using System;
using System.Collections.Generic;
using ArcaneTavern.Net;
using UnityEngine;
using UnityEngine.EventSystems;

namespace ArcaneTavern.Cards
{
    /// <summary>
    /// Manages the curved interactive TCG fan hand at the bottom center of the screen
    /// for both offline showcase cards and live ServerCardInstance hand sync.
    /// </summary>
    public class HandControllerUI : MonoBehaviour
    {
        [SerializeField] private RectTransform fanContainer;

        public event Action<CardInstance> CardClicked;
        public event Action<CardInstance, Vector2> CardDragStarted;
        public event Action<CardInstance, Vector2> CardDragged;
        public event Action<CardInstance, Vector2> CardDragEnded;

        public event Action<ServerCardInstance> ServerCardClicked;
        public event Action<ServerCardInstance, bool> ServerCardHovered;
        public event Action<ServerCardInstance, Vector2> ServerCardDragStarted;
        public event Action<ServerCardInstance, Vector2> ServerCardDragged;
        public event Action<ServerCardInstance, Vector2> ServerCardDragEnded;

        public event Action SelectionCancelled;

        private readonly List<HandCardUI> _cards = new List<HandCardUI>();
        private readonly HashSet<string> _arrowDragIds = new HashSet<string>();
        private CardInstance _selectedCard;
        private string _selectedServerInstanceId;
        private HandCardUI _hoveredCard;
        private int _currentMana;
        private bool _isPlayerTurn = true;
        private bool _hasSyncedServerHandOnce;
        private Vector2 _deckSpawnLocalPos = new Vector2(480f, 36f);

        public int CardCount => _cards.Count;
        public IReadOnlyList<HandCardUI> Cards => _cards;
        public RectTransform FanContainer => fanContainer;
        public bool InteractionLocked { get; set; }

        public void SetDeckSpawnLocalPosition(Vector2 localPos) => _deckSpawnLocalPos = localPos;

        public void Configure(RectTransform container)
        {
            fanContainer = container;
        }

        public void ClearHand()
        {
            for (int i = 0; i < _cards.Count; i++)
            {
                if (_cards[i] != null)
                    Destroy(_cards[i].gameObject);
            }
            _cards.Clear();
            _arrowDragIds.Clear();
            _hoveredCard = null;
            _selectedCard = null;
            _selectedServerInstanceId = null;
            _hasSyncedServerHandOnce = false;
        }

        public HandCardUI AddCard(CardInstance instance, bool snapImmediately = false)
        {
            if (fanContainer == null || instance == null) return null;
            HandCardUI ui = HandCardUI.Create(instance, fanContainer, this);
            ui.AnchorCardDuringDrag = !string.IsNullOrEmpty(ui.InstanceId) && _arrowDragIds.Contains(ui.InstanceId);
            _cards.Add(ui);
            UpdateFanLayout(snapImmediately);
            RefreshPlayableStates(_currentMana, _isPlayerTurn);
            return ui;
        }

        public void RemoveCard(CardInstance instance)
        {
            if (instance == null) return;
            for (int i = _cards.Count - 1; i >= 0; i--)
            {
                if (_cards[i] != null && _cards[i].Instance == instance)
                {
                    if (_hoveredCard == _cards[i]) _hoveredCard = null;
                    Destroy(_cards[i].gameObject);
                    _cards.RemoveAt(i);
                }
            }
            if (_selectedCard == instance)
                _selectedCard = null;
            UpdateFanLayout(false);
        }

        public void SyncServerHand(
            IReadOnlyList<ServerCardInstance> serverHand,
            IReadOnlyDictionary<string, HandCardAvailability> availabilityById,
            string selectedInstanceId,
            Dictionary<string, int> effectiveCostById = null)
        {
            if (fanContainer == null) return;
            _selectedServerInstanceId = selectedInstanceId;

            if (serverHand == null)
            {
                ClearHand();
                return;
            }

            // Rebuild incrementally keeping existing cards in matching order so fan springs feel smooth
            var byId = new Dictionary<string, HandCardUI>();
            for (int i = 0; i < _cards.Count; i++)
            {
                HandCardUI ui = _cards[i];
                if (ui != null && ui.ServerCard != null)
                    byId[ui.ServerCard.instanceId] = ui;
                else if (ui != null)
                    Destroy(ui.gameObject);
            }

            var nextList = new List<HandCardUI>(serverHand.Count);
            var newlyDrawn = new List<HandCardUI>();
            var kept = new HashSet<string>();

            for (int i = 0; i < serverHand.Count; i++)
            {
                ServerCardInstance c = serverHand[i];
                if (c == null) continue;
                kept.Add(c.instanceId);

                HandCardUI ui;
                if (byId.TryGetValue(c.instanceId, out ui) && ui != null && ui.CardId == c.cardId)
                {
                    nextList.Add(ui);
                }
                else
                {
                    if (ui != null) Destroy(ui.gameObject);
                    ui = HandCardUI.CreateFromServer(c, fanContainer, this);
                    nextList.Add(ui);
                    if (_hasSyncedServerHandOnce)
                        newlyDrawn.Add(ui);
                }

                var availability = HandCardAvailability.Pending;
                if (availabilityById != null && availabilityById.TryGetValue(c.instanceId, out var known))
                    availability = known;
                bool isSel = !string.IsNullOrEmpty(selectedInstanceId) && selectedInstanceId == c.instanceId;
                ui.SetAvailability(availability, isSel);
                if (effectiveCostById != null && effectiveCostById.TryGetValue(c.instanceId, out int effCost))
                    ui.SetEffectiveCost(effCost);
                else
                    ui.SetEffectiveCost(null);
                ui.AnchorCardDuringDrag = _arrowDragIds.Contains(c.instanceId);
            }

            foreach (var kv in byId)
            {
                if (!kept.Contains(kv.Key) && kv.Value != null)
                {
                    if (_hoveredCard == kv.Value) _hoveredCard = null;
                    Destroy(kv.Value.gameObject);
                }
            }

            _cards.Clear();
            _cards.AddRange(nextList);
            UpdateFanLayout(false);

            for (int i = 0; i < newlyDrawn.Count; i++)
                newlyDrawn[i].PlayDrawFlightFrom(_deckSpawnLocalPos, i * 0.08f, 0.30f);

            _hasSyncedServerHandOnce = true;
        }

        public void UpdateServerSelection(string selectedInstanceId)
        {
            _selectedServerInstanceId = selectedInstanceId;
            for (int i = 0; i < _cards.Count; i++)
            {
                HandCardUI ui = _cards[i];
                if (ui == null || ui.ServerCard == null) continue;
                bool isSel = !string.IsNullOrEmpty(selectedInstanceId) && selectedInstanceId == ui.ServerCard.instanceId;
                ui.SetSelection(isSel);
            }
        }

        public void RefreshPlayableStates(int currentMana, bool isPlayerTurn)
        {
            _currentMana = currentMana;
            _isPlayerTurn = isPlayerTurn;
            for (int i = 0; i < _cards.Count; i++)
            {
                HandCardUI ui = _cards[i];
                if (ui == null || ui.Instance == null) continue;
                bool canPay = isPlayerTurn && currentMana >= ui.Instance.def.cost;
                bool isSel = _selectedCard == ui.Instance;
                ui.SetPlayableState(canPay, isSel);
            }
        }

        public void SetSelectedCard(CardInstance selected)
        {
            _selectedCard = selected;
            RefreshPlayableStates(_currentMana, _isPlayerTurn);
        }

        public void SetArrowDragIds(HashSet<string> arrowDragInstanceIds)
        {
            _arrowDragIds.Clear();
            if (arrowDragInstanceIds != null)
            {
                foreach (string id in arrowDragInstanceIds)
                {
                    if (!string.IsNullOrEmpty(id))
                        _arrowDragIds.Add(id);
                }
            }

            for (int i = 0; i < _cards.Count; i++)
            {
                HandCardUI ui = _cards[i];
                if (ui == null) continue;
                string id = ui.InstanceId;
                ui.AnchorCardDuringDrag = !string.IsNullOrEmpty(id) && _arrowDragIds.Contains(id);
            }
        }

        public bool TryGetCardTopScreenPosition(string instanceId, out Vector2 screenPos)
        {
            if (!string.IsNullOrEmpty(instanceId))
            {
                for (int i = 0; i < _cards.Count; i++)
                {
                    HandCardUI ui = _cards[i];
                    if (ui != null && ui.InstanceId == instanceId)
                    {
                        screenPos = ui.GetTopCenterScreenPosition();
                        return true;
                    }
                }
            }

            screenPos = Vector2.zero;
            return false;
        }

        private int _kind, _rank;
        private string _shade;
        private static readonly string[] Grades = { "", "COMMON", "RARE", "EPIC", "LEGENDARY" };

        public void FocusCards(int kind, int rank, string shade)
        {
            _kind = kind;
            _rank = rank;
            _shade = shade;
            foreach (var ui in _cards) if (ui) ApplyFocus(ui);
        }

        private void ApplyFocus(HandCardUI ui)
        {
            if (_kind == 0 && _rank == 0 && _shade == null) { ui.SetDim(false); return; }
            var d = StreamingCardCatalog.GetCard(ui.CardId);
            bool match = d == null || ((_kind == 0 || (_kind == 1 && d.IsCreature) ||
                (_kind == 2 && d.IsSpell && !d.IsField) || (_kind == 3 && d.IsField)) &&
                (_rank == 0 || d.rarity == Grades[_rank]) &&
                (_shade == null || d.color == _shade || (d.colors != null && d.colors.Contains(_shade))));
            ui.SetDim(!match);
        }

        private float _battleFanWidth;

        internal void SetBattleFanWidth(float width)
        {
            if (Mathf.Abs(width - _battleFanWidth) < .5f) return;
            _battleFanWidth = width;
            UpdateFanLayout(false);
        }

        public void UpdateFanLayout(bool snapImmediately)
        {
            int count = _cards.Count;
            if (count == 0) return;

            bool battle = _battleFanWidth > 0f;
            int focus = battle && _hoveredCard != null ? _cards.IndexOf(_hoveredCard) : -1;
            float restingScale = count > 5 ? .88f : .94f;
            if (battle) restingScale *= Mathf.Clamp(_battleFanWidth / 640f, .57f, 1f);
            // Reserve the lifted-card width, with room for the neighbor gap on either edge.
            float space = battle ? Mathf.Max(0f, _battleFanWidth - 234f) : 860f;
            float spacing = Mathf.Min(138f, space / Mathf.Max(1, battle ? count - 1 : count));
            float totalWidth = (count - 1) * spacing;
            float maxTilt = Mathf.Min(10f, count * 1.9f);
            if (battle) maxTilt = Mathf.Lerp(maxTilt, 2f, Mathf.InverseLerp(11f, 28f, count));

            for (int i = 0; i < count; i++)
            {
                HandCardUI ui = _cards[i];
                if (ui == null) continue;

                float norm = count > 1 ? ((float)i / (count - 1)) * 2f - 1f : 0f;
                float x = norm * (totalWidth * 0.5f);
                // Keep the selected pointer target fixed; spread only adjacent cards.
                if (focus >= 0 && i != focus && count > 10)
                {
                    int distance = i - focus;
                    float separation = Mathf.Min(17f, spacing * .57f);
                    x += Mathf.Sign(distance) * separation * Mathf.Exp(-.35f * (Mathf.Abs(distance) - 1));
                    x = Mathf.Clamp(x, -totalWidth * .5f - 11f, totalWidth * .5f + 11f);
                }
                float y = (battle ? 127f : 142f) - norm * norm * (battle && count > 10 ? 7f : 12f);
                float rotZ = -norm * maxTilt;
                float scale = restingScale;

                ApplyFocus(ui);
                ui.SetLayoutTarget(new Vector2(x, y), rotZ, scale);
                ui.transform.SetSiblingIndex(i);
                if (snapImmediately)
                    ui.SnapToLayoutTarget();
            }

            if (_hoveredCard != null)
                _hoveredCard.transform.SetAsLastSibling();
        }

        public void OnCardHovered(HandCardUI card, bool entered)
        {
            if (entered)
            {
                _hoveredCard = card;
                if (_battleFanWidth > 0f && _cards.Count > 10) UpdateFanLayout(false);
                card.transform.SetAsLastSibling();
                if (card.ServerCard != null)
                    ServerCardHovered?.Invoke(card.ServerCard, true);
            }
            else
            {
                if (_hoveredCard == card)
                {
                    _hoveredCard = null;
                    UpdateFanLayout(false);
                }
                if (card != null && card.ServerCard != null)
                    ServerCardHovered?.Invoke(card.ServerCard, false);
            }
        }

        public HandCardUI AddTemporaryPreviewCard(ServerCardInstance card, Vector2? spawnAnchoredPos = null)
        {
            if (fanContainer == null || card == null) return null;
            HandCardUI ui = HandCardUI.CreateFromServer(card, fanContainer, this);
            ui.SetAvailability(HandCardAvailability.Pending, false);
            _cards.Add(ui);
            UpdateFanLayout(false);
            ui.PlayDrawFlightFrom(spawnAnchoredPos ?? _deckSpawnLocalPos, 0f, 0.24f);
            return ui;
        }

        public bool AnimateDiscardTemporaryCard(string instanceId, float duration = 0.24f)
        {
            if (string.IsNullOrEmpty(instanceId)) return false;
            for (int i = 0; i < _cards.Count; i++)
            {
                HandCardUI ui = _cards[i];
                if (ui != null && ui.InstanceId == instanceId)
                {
                    if (_hoveredCard == ui) _hoveredCard = null;
                    _cards.RemoveAt(i);
                    ui.transform.SetAsLastSibling();
                    ui.PlayDiscardAnimation(new Vector2(640f, 190f), duration);
                    UpdateFanLayout(false);
                    return true;
                }
            }
            return false;
        }

        public void OnCardClicked(HandCardUI card, PointerEventData.InputButton button)
        {
            if (InteractionLocked) return;
            if (button == PointerEventData.InputButton.Right)
            {
                SelectionCancelled?.Invoke();
                return;
            }
            if (button == PointerEventData.InputButton.Left && card != null)
            {
                if (card.ServerCard != null) ServerCardClicked?.Invoke(card.ServerCard);
                else CardClicked?.Invoke(card.Instance);
            }
        }

        public void OnCardBeginDrag(HandCardUI card, Vector2 screenPos)
        {
            if (InteractionLocked) return;
            if (card == null) return;
            if (card.ServerCard != null) ServerCardDragStarted?.Invoke(card.ServerCard, screenPos);
            else CardDragStarted?.Invoke(card.Instance, screenPos);
        }

        public void OnCardDrag(HandCardUI card, Vector2 screenPos)
        {
            if (card == null) return;
            if (card.ServerCard != null) ServerCardDragged?.Invoke(card.ServerCard, screenPos);
            else CardDragged?.Invoke(card.Instance, screenPos);
        }

        public void OnCardEndDrag(HandCardUI card, Vector2 screenPos)
        {
            if (card != null)
            {
                if (card.ServerCard != null) ServerCardDragEnded?.Invoke(card.ServerCard, screenPos);
                else CardDragEnded?.Invoke(card.Instance, screenPos);
            }
            UpdateFanLayout(false);
        }
    }
}
