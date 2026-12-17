using System.Collections;
using System.Collections.Generic;
using ArcaneTavern.Arena;
using ArcaneTavern.VFX;
using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.InputSystem;

namespace ArcaneTavern.Cards
{
    /// <summary>
    /// Controls the live playable Arcane Tavern 3D match loop: curated opening board & hand,
    /// drag/click summoning, spells, creature/hero combat, AI opponent turns, and VFX orchestration.
    /// </summary>
    public class ArenaMatchController : MonoBehaviour
    {
        [Header("Scene Wiring")]
        [SerializeField] private Camera mainCamera;
        [SerializeField] private ArenaSlotView[] allSlots;
        [SerializeField] private ArenaVFXManager vfxManager;
        [SerializeField] private TargetingArcView targetingArc;
        [SerializeField] private HandControllerUI handUI;
        [SerializeField] private ArenaMatchHUD matchHUD;

        [Header("3D Card Materials")]
        [SerializeField] private Material cardFrameMat;
        [SerializeField] private Material cardArtMat;
        [SerializeField] private Material cardAuraMat;

        private readonly ArenaSlotView[] _playerSlots = new ArenaSlotView[7];
        private readonly ArenaSlotView[] _opponentSlots = new ArenaSlotView[7];
        private readonly BoardCard3DView[] _playerBoard = new BoardCard3DView[7];
        private readonly BoardCard3DView[] _opponentBoard = new BoardCard3DView[7];
        private readonly List<CardDefinition> _playerDeck = new List<CardDefinition>();
        private readonly List<CardDefinition> _opponentDeck = new List<CardDefinition>();
        private readonly List<CardInstance> _playerHand = new List<CardInstance>();

        private Transform _boardCardsRoot;
        private int _playerHp = 40;
        private int _opponentHp = 40;
        private int _turnNumber = 1;
        private int _playerMaxMana = 5;
        private int _playerMana = 5;
        private int _opponentHandCount = 4;
        private bool _isPlayerTurn = true;
        private bool _matchEnded;
        private bool _isDraggingCard;

        private CardInstance _selectedHandCard;
        private BoardCard3DView _selectedAttacker;
        private BoardCard3DView _hoveredCard;
        private ArenaSlotView _hoveredSlot;

        public int TurnNumber => _turnNumber;
        public int PlayerMana => _playerMana;
        public int PlayerMaxMana => _playerMaxMana;
        public int PlayerHp => _playerHp;
        public int OpponentHp => _opponentHp;
        public bool IsPlayerTurn => _isPlayerTurn;
        public int HandCount => _playerHand.Count;

        public void Configure(
            Camera cam,
            ArenaSlotView[] slots,
            ArenaVFXManager vfx,
            TargetingArcView arc,
            HandControllerUI hand,
            ArenaMatchHUD hud,
            Material frameMat,
            Material artMat,
            Material auraMat)
        {
            mainCamera = cam;
            allSlots = slots;
            vfxManager = vfx;
            targetingArc = arc;
            handUI = hand;
            matchHUD = hud;
            cardFrameMat = frameMat;
            cardArtMat = artMat;
            cardAuraMat = auraMat;
        }

        private void Awake()
        {
            GameObject root = new GameObject("BoardCardsRuntimeRoot");
            root.transform.SetParent(transform.parent != null ? transform.parent : transform, false);
            _boardCardsRoot = root.transform;

            IndexSlots();
            SubscribeEvents();
        }

        private void OnDestroy()
        {
            UnsubscribeEvents();
        }

        private void Start()
        {
            ResetMatch();
        }

        private void IndexSlots()
        {
            if (allSlots == null) return;
            for (int i = 0; i < allSlots.Length; i++)
            {
                ArenaSlotView s = allSlots[i];
                if (s == null || s.SlotIndex < 0 || s.SlotIndex >= 7) continue;
                if (s.IsPlayerSide)
                    _playerSlots[s.SlotIndex] = s;
                else
                    _opponentSlots[s.SlotIndex] = s;
            }
        }

        private void SubscribeEvents()
        {
            if (handUI != null)
            {
                handUI.CardClicked += HandleHandCardClicked;
                handUI.CardDragStarted += HandleHandCardBeginDrag;
                handUI.CardDragged += HandleHandCardDragged;
                handUI.CardDragEnded += HandleHandCardEndDrag;
                handUI.SelectionCancelled += ClearSelection;
            }

            if (matchHUD != null)
            {
                matchHUD.EndTurnClicked += EndPlayerTurn;
                matchHUD.OpponentHeroClicked += HandleOpponentHeroClicked;
                matchHUD.PlayerHeroClicked += HandlePlayerHeroClicked;
            }
        }

        private void UnsubscribeEvents()
        {
            if (handUI != null)
            {
                handUI.CardClicked -= HandleHandCardClicked;
                handUI.CardDragStarted -= HandleHandCardBeginDrag;
                handUI.CardDragged -= HandleHandCardDragged;
                handUI.CardDragEnded -= HandleHandCardEndDrag;
                handUI.SelectionCancelled -= ClearSelection;
            }

            if (matchHUD != null)
            {
                matchHUD.EndTurnClicked -= EndPlayerTurn;
                matchHUD.OpponentHeroClicked -= HandleOpponentHeroClicked;
                matchHUD.PlayerHeroClicked -= HandlePlayerHeroClicked;
            }
        }

        public void ResetMatch()
        {
            StopAllCoroutines();
            ClearBoardObjects();
            handUI?.ClearHand();
            _playerHand.Clear();
            _playerDeck.Clear();
            _opponentDeck.Clear();

            _playerHp = 40;
            _opponentHp = 40;
            _turnNumber = 1;
            _playerMaxMana = 5;
            _playerMana = 5;
            _opponentHandCount = 4;
            _isPlayerTurn = true;
            _matchEnded = false;
            _isDraggingCard = false;
            _selectedHandCard = null;
            _selectedAttacker = null;

            BuildShuffledDecks();
            SpawnShowcaseBoard();
            DealOpeningHand();
            RefreshAllUI();
            ClearSelection();
        }

        private void ClearBoardObjects()
        {
            for (int i = 0; i < 7; i++)
            {
                if (_playerBoard[i] != null)
                {
                    Destroy(_playerBoard[i].gameObject);
                    _playerBoard[i] = null;
                }
                if (_opponentBoard[i] != null)
                {
                    Destroy(_opponentBoard[i].gameObject);
                    _opponentBoard[i] = null;
                }
            }
        }

        private void BuildShuffledDecks()
        {
            IReadOnlyList<CardDefinition> catalog = CardCatalogLoader.GetAll();
            if (catalog == null || catalog.Count == 0) return;

            for (int copy = 0; copy < 2; copy++)
            {
                for (int i = 0; i < catalog.Count; i++)
                {
                    _playerDeck.Add(catalog[i]);
                    if (!catalog[i].IsSpell)
                        _opponentDeck.Add(catalog[i]);
                }
            }

            ShuffleList(_playerDeck);
            ShuffleList(_opponentDeck);
        }

        private static void ShuffleList<T>(List<T> list)
        {
            for (int i = list.Count - 1; i > 0; i--)
            {
                int j = Random.Range(0, i + 1);
                T tmp = list[i];
                list[i] = list[j];
                list[j] = tmp;
            }
        }

        private void SpawnShowcaseBoard()
        {
            CardDefinition sunblade = CardCatalogLoader.GetById("sunblade_knight");
            if (sunblade != null)
                SpawnCardOnBoard(new CardInstance(sunblade, true) { canAttack = true }, 3, false);

            CardDefinition martyr = CardCatalogLoader.GetById("abyssal_martyr");
            if (martyr != null)
                SpawnCardOnBoard(new CardInstance(martyr, false), 2, false);

            CardDefinition reaver = CardCatalogLoader.GetById("bloodflame_reaver");
            if (reaver != null)
                SpawnCardOnBoard(new CardInstance(reaver, false), 3, false);
        }

        private void DealOpeningHand()
        {
            string[] starterIds =
            {
                "dawn_squire",
                "astral_scholar",
                "blessing_of_vitality",
                "arcane_mana_blast",
                "archangel_aurelia"
            };

            for (int i = 0; i < starterIds.Length; i++)
            {
                CardDefinition def = CardCatalogLoader.GetById(starterIds[i]);
                if (def == null) continue;
                CardInstance inst = new CardInstance(def, true);
                _playerHand.Add(inst);
                handUI?.AddCard(inst, true);
            }
        }

        private BoardCard3DView SpawnCardOnBoard(CardInstance instance, int slotIndex, bool playDropAndVfx)
        {
            if (instance == null || slotIndex < 0 || slotIndex >= 7) return null;
            ArenaSlotView[] targetSlots = instance.isPlayerOwner ? _playerSlots : _opponentSlots;
            BoardCard3DView[] targetBoard = instance.isPlayerOwner ? _playerBoard : _opponentBoard;

            ArenaSlotView slot = targetSlots[slotIndex];
            if (slot == null || targetBoard[slotIndex] != null) return null;

            instance.slotIndex = slotIndex;
            BoardCard3DView cardView = BoardCard3DView.Create(
                instance,
                slot.transform.position,
                _boardCardsRoot,
                cardFrameMat,
                cardArtMat,
                cardAuraMat);

            targetBoard[slotIndex] = cardView;

            if (playDropAndVfx)
            {
                cardView.PlaySummonDrop();
                if (vfxManager != null)
                    vfxManager.PlaySummonVFX(slot.transform.position, instance.def.GetAccentColor(), instance.def.IsLegendary, instance.def.id);
            }
            return cardView;
        }

        private void Update()
        {
            Keyboard kb = Keyboard.current;
            if (kb != null)
            {
                if (kb.rKey.wasPressedThisFrame)
                {
                    ResetMatch();
                    return;
                }
                if (kb.escapeKey.wasPressedThisFrame)
                    ClearSelection();
            }

            if (_matchEnded || mainCamera == null) return;

            Mouse mouse = Mouse.current;
            if (mouse == null) return;
            Vector2 mousePos = mouse.position.ReadValue();

            if (mouse.rightButton.wasPressedThisFrame)
            {
                ClearSelection();
                return;
            }

            UpdateBoardHover(mousePos);
            UpdateTargetingArcVisual(mousePos);

            if (mouse.leftButton.wasPressedThisFrame && !_isDraggingCard)
            {
                bool overUi = EventSystem.current != null && EventSystem.current.IsPointerOverGameObject();
                if (!overUi)
                    HandleBoardLeftClick();
            }
        }

        private void UpdateBoardHover(Vector2 mousePos)
        {
            BoardCard3DView nextCard = null;
            ArenaSlotView nextSlot = null;

            bool overUi = EventSystem.current != null && EventSystem.current.IsPointerOverGameObject();
            if (!overUi || _isDraggingCard)
            {
                Ray ray = mainCamera.ScreenPointToRay(mousePos);
                if (Physics.Raycast(ray, out RaycastHit hit, 120f))
                {
                    nextCard = hit.collider.GetComponentInParent<BoardCard3DView>();
                    nextSlot = hit.collider.GetComponentInParent<ArenaSlotView>();
                }
            }

            if (_hoveredCard != nextCard)
            {
                if (_hoveredCard != null) _hoveredCard.SetHover(false);
                _hoveredCard = nextCard;
                if (_hoveredCard != null) _hoveredCard.SetHover(true);
            }

            if (_hoveredSlot != nextSlot)
            {
                if (_hoveredSlot != null) _hoveredSlot.SetHovered(false);
                _hoveredSlot = nextSlot;
                if (_hoveredSlot != null) _hoveredSlot.SetHovered(true);
            }
        }

        private void UpdateTargetingArcVisual(Vector2 mousePos)
        {
            if (targetingArc == null) return;

            if (_selectedAttacker != null)
            {
                Vector3 endWorld = _hoveredCard != null && !_hoveredCard.Instance.isPlayerOwner
                    ? _hoveredCard.RestPosition
                    : ScreenPointToBoardPoint(mousePos);
                targetingArc.ShowArc(_selectedAttacker.RestPosition, endWorld, new Color(1.0f, 0.30f, 0.24f, 1f));
                return;
            }

            if (_selectedHandCard != null)
            {
                Vector3 startWorld = new Vector3(0f, 0.2f, -3.55f);
                Vector3 endWorld = _hoveredSlot != null
                    ? _hoveredSlot.transform.position
                    : (_hoveredCard != null ? _hoveredCard.RestPosition : ScreenPointToBoardPoint(mousePos));

                Color arcTint = _selectedHandCard.def.IsSpell
                    ? (_selectedHandCard.def.id == "blessing_of_vitality"
                        ? new Color(0.32f, 0.96f, 0.56f, 1f)
                        : new Color(0.38f, 0.78f, 1.0f, 1f))
                    : new Color(1.0f, 0.82f, 0.28f, 1f);
                targetingArc.ShowArc(startWorld, endWorld, arcTint);
                return;
            }

            targetingArc.Hide();
        }

        private Vector3 ScreenPointToBoardPoint(Vector2 screenPos)
        {
            Ray ray = mainCamera.ScreenPointToRay(screenPos);
            Plane boardPlane = new Plane(Vector3.up, new Vector3(0f, 0.05f, 0f));
            if (boardPlane.Raycast(ray, out float enter))
                return ray.GetPoint(enter);
            return Vector3.zero;
        }

        private void HandleHandCardClicked(CardInstance card)
        {
            if (!_isPlayerTurn || _matchEnded || card == null) return;
            if (_playerMana < card.def.cost)
            {
                if (vfxManager != null)
                    vfxManager.SpawnFloatingText(new Vector3(0f, 0.5f, -3.2f), "มานาไม่พอ!", new Color(1f, 0.42f, 0.38f, 1f));
                return;
            }

            if (_selectedHandCard == card)
            {
                ClearSelection();
                return;
            }

            SelectHandCard(card);
        }

        private void HandleHandCardBeginDrag(CardInstance card, Vector2 screenPos)
        {
            if (!_isPlayerTurn || _matchEnded || card == null || _playerMana < card.def.cost) return;
            _isDraggingCard = true;
            SelectHandCard(card);
        }

        private void HandleHandCardDragged(CardInstance card, Vector2 screenPos)
        {
            UpdateBoardHover(screenPos);
        }

        private void HandleHandCardEndDrag(CardInstance card, Vector2 screenPos)
        {
            _isDraggingCard = false;
            if (!_isPlayerTurn || _matchEnded || card == null)
            {
                ClearSelection();
                return;
            }

            if (card.def.IsSpell)
            {
                if (card.def.id == "blessing_of_vitality")
                {
                    if (_hoveredCard != null && _hoveredCard.Instance.isPlayerOwner)
                    {
                        TryPlayCardToSlot(card, _hoveredCard.Instance.slotIndex, true);
                        return;
                    }
                    if (matchHUD != null && (matchHUD.IsScreenPointOverPlayerHero(screenPos) || screenPos.y > Screen.height * 0.25f))
                    {
                        TryCastSpellOnHero(card, false);
                        return;
                    }
                }
                else
                {
                    if (_hoveredCard != null && !_hoveredCard.Instance.isPlayerOwner)
                    {
                        TryPlayCardToSlot(card, _hoveredCard.Instance.slotIndex, false);
                        return;
                    }
                    if (matchHUD != null && matchHUD.IsScreenPointOverOpponentHero(screenPos))
                    {
                        TryCastSpellOnHero(card, true);
                        return;
                    }
                }
            }
            else
            {
                Ray ray = mainCamera.ScreenPointToRay(screenPos);
                if (Physics.Raycast(ray, out RaycastHit hit, 120f))
                {
                    ArenaSlotView slot = hit.collider.GetComponentInParent<ArenaSlotView>();
                    if (slot != null && slot.IsPlayerSide && _playerBoard[slot.SlotIndex] == null)
                    {
                        TryPlayCardToSlot(card, slot.SlotIndex, true);
                        return;
                    }
                }
            }

            ClearSelection();
        }

        private void SelectHandCard(CardInstance card)
        {
            ClearSelection();
            _selectedHandCard = card;
            handUI?.SetSelectedCard(card);

            if (card.def.IsSpell)
            {
                if (card.def.id == "blessing_of_vitality")
                {
                    for (int i = 0; i < 7; i++)
                    {
                        if (_playerBoard[i] != null)
                            _playerBoard[i].SetTargetHighlight(false, true);
                    }
                    matchHUD?.SetHeroTargetHighlights(false, true);
                    matchHUD?.SetPrompt("เลือกมอนสเตอร์ฝ่ายคุณ (+2/+2) หรือคลิกฮีโร่ฝ่ายคุณ (+4 HP)");
                }
                else
                {
                    for (int i = 0; i < 7; i++)
                    {
                        if (_opponentBoard[i] != null)
                            _opponentBoard[i].SetTargetHighlight(true, false);
                    }
                    matchHUD?.SetHeroTargetHighlights(true, false);
                    matchHUD?.SetPrompt("เลือกศัตรูหรือฮีโร่คู่ต่อสู้เพื่อยิงเวท (3 ดาเมจ)");
                }
            }
            else
            {
                for (int i = 0; i < 7; i++)
                {
                    if (_playerSlots[i] != null && _playerBoard[i] == null)
                        _playerSlots[i].SetTargetHighlight(SlotHighlightMode.ValidSummon);
                }
                matchHUD?.SetPrompt($"เลือกช่องฝ่ายคุณเพื่ออัญเชิญ {card.def.name}");
            }
        }

        private void HandleBoardLeftClick()
        {
            if (!_isPlayerTurn || _matchEnded) return;

            // 1. Resolving a selected Hand card
            if (_selectedHandCard != null)
            {
                if (_selectedHandCard.def.IsSpell)
                {
                    if (_selectedHandCard.def.id == "blessing_of_vitality" && _hoveredCard != null && _hoveredCard.Instance.isPlayerOwner)
                    {
                        TryPlayCardToSlot(_selectedHandCard, _hoveredCard.Instance.slotIndex, true);
                        return;
                    }
                    if (_selectedHandCard.def.id != "blessing_of_vitality" && _hoveredCard != null && !_hoveredCard.Instance.isPlayerOwner)
                    {
                        TryPlayCardToSlot(_selectedHandCard, _hoveredCard.Instance.slotIndex, false);
                        return;
                    }
                }
                else
                {
                    if (_hoveredSlot != null && _hoveredSlot.IsPlayerSide && _playerBoard[_hoveredSlot.SlotIndex] == null)
                    {
                        TryPlayCardToSlot(_selectedHandCard, _hoveredSlot.SlotIndex, true);
                        return;
                    }
                }

                ClearSelection();
                return;
            }

            // 2. Resolving a selected Attacker creature
            if (_selectedAttacker != null)
            {
                if (_hoveredCard != null && !_hoveredCard.Instance.isPlayerOwner)
                {
                    TryAttackCreature(_selectedAttacker, _hoveredCard);
                    return;
                }
                if (_hoveredCard == _selectedAttacker)
                {
                    ClearSelection();
                    return;
                }
                ClearSelection();
                return;
            }

            // 3. Selecting a ready Player board creature to attack
            if (_hoveredCard != null && _hoveredCard.Instance.isPlayerOwner)
            {
                if (_hoveredCard.Instance.canAttack && !_hoveredCard.Instance.hasAttackedThisTurn)
                {
                    SelectAttacker(_hoveredCard);
                }
                else if (vfxManager != null)
                {
                    vfxManager.SpawnFloatingText(_hoveredCard.RestPosition + Vector3.up * 0.45f, "ยังไม่พร้อมโจมตี", new Color(0.82f, 0.86f, 0.94f, 1f));
                }
            }
        }

        private void SelectAttacker(BoardCard3DView attacker)
        {
            ClearSelection();
            _selectedAttacker = attacker;
            _selectedAttacker.SetSelected(true);

            for (int i = 0; i < 7; i++)
            {
                if (_opponentBoard[i] != null)
                    _opponentBoard[i].SetTargetHighlight(true, false);
                if (_opponentSlots[i] != null && _opponentBoard[i] != null)
                    _opponentSlots[i].SetTargetHighlight(SlotHighlightMode.ValidAttackTarget);
            }

            matchHUD?.SetHeroTargetHighlights(true, false);
            matchHUD?.SetPrompt("เลือกมอนสเตอร์คู่ต่อสู้ หรือคลิก HP คู่ต่อสู้ด้านบนเพื่อโจมตี");
        }

        private void HandleOpponentHeroClicked()
        {
            if (!_isPlayerTurn || _matchEnded) return;

            if (_selectedAttacker != null)
            {
                TryAttackOpponentHero(_selectedAttacker);
                return;
            }

            if (_selectedHandCard != null && _selectedHandCard.def.IsSpell && _selectedHandCard.def.id != "blessing_of_vitality")
                TryCastSpellOnHero(_selectedHandCard, true);
        }

        private void HandlePlayerHeroClicked()
        {
            if (!_isPlayerTurn || _matchEnded) return;

            if (_selectedHandCard != null && _selectedHandCard.def.IsSpell && _selectedHandCard.def.id == "blessing_of_vitality")
                TryCastSpellOnHero(_selectedHandCard, false);
        }

        public bool TryPlayCardToSlot(CardInstance handCard, int slotIndex, bool isPlayerTarget)
        {
            if (!_isPlayerTurn || _matchEnded || handCard == null || _playerMana < handCard.def.cost)
                return false;
            if (slotIndex < 0 || slotIndex >= 7) return false;

            if (!handCard.def.IsSpell)
            {
                if (!isPlayerTarget || _playerBoard[slotIndex] != null) return false;
                _playerMana -= handCard.def.cost;
                _playerHand.Remove(handCard);
                handUI?.RemoveCard(handCard);

                handCard.canAttack = false;
                handCard.hasAttackedThisTurn = false;
                SpawnCardOnBoard(handCard, slotIndex, true);

                ClearSelection();
                RefreshAllUI();
                return true;
            }

            // Spell targeting a board creature
            BoardCard3DView targetView = isPlayerTarget ? _playerBoard[slotIndex] : _opponentBoard[slotIndex];
            if (targetView == null) return false;

            _playerMana -= handCard.def.cost;
            _playerHand.Remove(handCard);
            handUI?.RemoveCard(handCard);
            ClearSelection();
            RefreshAllUI();

            if (handCard.def.id == "blessing_of_vitality")
            {
                targetView.Instance.currentAttack += 2;
                targetView.Instance.currentHealth += 2;
                targetView.Instance.maxHealth += 2;
                targetView.RefreshStats();
                vfxManager?.PlayHealBuffVFX(targetView.RestPosition);
                vfxManager?.SpawnFloatingText(targetView.RestPosition + Vector3.up * 0.55f, "+2 / +2", new Color(0.36f, 0.98f, 0.58f, 1f));
            }
            else
            {
                Vector3 from = new Vector3(0f, 0.6f, -3.6f);
                Vector3 to = targetView.RestPosition + Vector3.up * 0.25f;
                vfxManager?.PlaySpellProjectileVFX(from, to, handCard.def.GetAccentColor(), () =>
                {
                    if (targetView != null)
                        ApplyDamageToCreature(targetView, 3);
                });
            }

            return true;
        }

        public bool TryCastSpellOnHero(CardInstance handCard, bool targetOpponentHero)
        {
            if (!_isPlayerTurn || _matchEnded || handCard == null || !handCard.def.IsSpell) return false;
            if (_playerMana < handCard.def.cost) return false;

            _playerMana -= handCard.def.cost;
            _playerHand.Remove(handCard);
            handUI?.RemoveCard(handCard);
            ClearSelection();
            RefreshAllUI();

            if (targetOpponentHero)
            {
                Vector3 from = new Vector3(0f, 0.6f, -3.6f);
                Vector3 to = matchHUD != null ? matchHUD.GetOpponentHeroWorldTarget(mainCamera) : new Vector3(0f, 0.45f, 4.15f);
                vfxManager?.PlaySpellProjectileVFX(from, to, handCard.def.GetAccentColor(), () =>
                {
                    DamageHero(false, 3, to);
                });
            }
            else
            {
                Vector3 pos = matchHUD != null ? matchHUD.GetPlayerHeroWorldTarget(mainCamera) : new Vector3(0f, 0.45f, -4.15f);
                _playerHp = Mathf.Min(40, _playerHp + 4);
                vfxManager?.PlayHealBuffVFX(pos);
                vfxManager?.SpawnFloatingText(pos + Vector3.up * 0.5f, "+4 HP", new Color(0.36f, 0.98f, 0.58f, 1f));
                RefreshAllUI();
            }

            return true;
        }

        public bool TryAttackCreature(BoardCard3DView attacker, BoardCard3DView defender)
        {
            if (_matchEnded || attacker == null || defender == null) return false;
            if (!attacker.Instance.canAttack || attacker.Instance.hasAttackedThisTurn) return false;
            if (attacker.Instance.isPlayerOwner == defender.Instance.isPlayerOwner) return false;

            attacker.Instance.hasAttackedThisTurn = true;
            ClearSelection();

            Vector3 impactPos = defender.RestPosition + Vector3.up * 0.25f;
            attacker.PlayAttackLunge(defender.RestPosition, () =>
            {
                vfxManager?.PlayCombatImpactVFX(impactPos, attacker.Instance.def.GetAccentColor());
                int dmgToDefender = attacker.Instance.currentAttack;
                int dmgToAttacker = defender.Instance.currentAttack;
                ApplyDamageToCreature(defender, dmgToDefender);
                ApplyDamageToCreature(attacker, dmgToAttacker);
            });

            return true;
        }

        public bool TryAttackOpponentHero(BoardCard3DView attacker)
        {
            if (_matchEnded || attacker == null) return false;
            if (!attacker.Instance.isPlayerOwner || !attacker.Instance.canAttack || attacker.Instance.hasAttackedThisTurn)
                return false;

            attacker.Instance.hasAttackedThisTurn = true;
            ClearSelection();

            Vector3 heroPos = matchHUD != null ? matchHUD.GetOpponentHeroWorldTarget(mainCamera) : new Vector3(0f, 0.45f, 4.15f);
            attacker.PlayAttackLunge(heroPos, () =>
            {
                vfxManager?.PlayCombatImpactVFX(heroPos, attacker.Instance.def.GetAccentColor());
                DamageHero(false, attacker.Instance.currentAttack, heroPos);
            });

            return true;
        }

        private void ApplyDamageToCreature(BoardCard3DView target, int amount)
        {
            if (target == null || target.Instance == null || amount <= 0) return;

            target.Instance.currentHealth -= amount;
            target.RefreshStats();
            vfxManager?.SpawnFloatingText(target.RestPosition + Vector3.up * 0.55f, $"-{amount}", new Color(1.0f, 0.34f, 0.28f, 1f));

            if (target.Instance.currentHealth <= 0)
            {
                int slot = target.Instance.slotIndex;
                if (slot >= 0 && slot < 7)
                {
                    if (target.Instance.isPlayerOwner && _playerBoard[slot] == target)
                        _playerBoard[slot] = null;
                    else if (!target.Instance.isPlayerOwner && _opponentBoard[slot] == target)
                        _opponentBoard[slot] = null;
                }

                vfxManager?.PlayCardDestroyVFX(target.RestPosition, target.Instance.def.GetAccentColor());
                target.PlayDeathAndDestroy(null);
            }
            else
            {
                target.PlayHitShake();
            }
        }

        private void DamageHero(bool damagePlayerHero, int amount, Vector3 vfxWorldPos)
        {
            if (damagePlayerHero)
                _playerHp = Mathf.Max(0, _playerHp - amount);
            else
                _opponentHp = Mathf.Max(0, _opponentHp - amount);

            vfxManager?.SpawnFloatingText(vfxWorldPos + Vector3.up * 0.6f, $"-{amount}", new Color(1.0f, 0.30f, 0.24f, 1f));
            CheckMatchOutcome();
            RefreshAllUI();
        }

        private void CheckMatchOutcome()
        {
            if (_playerHp <= 0)
            {
                _matchEnded = true;
                matchHUD?.SetPrompt("พ่ายแพ้... กด R เพื่อเริ่มแมตช์ใหม่");
            }
            else if (_opponentHp <= 0)
            {
                _matchEnded = true;
                matchHUD?.SetPrompt("ชัยชนะ! กด R เพื่อเล่นแมตช์ใหม่");
            }
        }

        public void EndPlayerTurn()
        {
            if (!_isPlayerTurn || _matchEnded) return;
            ClearSelection();
            _isPlayerTurn = false;
            RefreshAllUI();
            StartCoroutine(CoOpponentTurn());
        }

        private IEnumerator CoOpponentTurn()
        {
            yield return new WaitForSeconds(0.55f);

            // Opponent summons 1 creature from deck onto a free slot
            if (!_matchEnded && _opponentDeck.Count > 0)
            {
                int freeSlot = FindFirstFreeSlot(_opponentBoard);
                if (freeSlot >= 0)
                {
                    CardDefinition nextDef = _opponentDeck[0];
                    _opponentDeck.RemoveAt(0);
                    _opponentHandCount = Mathf.Max(1, _opponentHandCount);
                    CardInstance inst = new CardInstance(nextDef, false) { canAttack = false };
                    SpawnCardOnBoard(inst, freeSlot, true);
                    yield return new WaitForSeconds(0.65f);
                }
            }

            // Ready opponent creatures attack player board or hero
            for (int i = 0; i < 7; i++)
            {
                if (_matchEnded) yield break;
                BoardCard3DView enemy = _opponentBoard[i];
                if (enemy == null || !enemy.Instance.canAttack) continue;

                BoardCard3DView targetPlayerCreature = FindFirstActiveCreature(_playerBoard);
                if (targetPlayerCreature != null)
                {
                    TryAttackCreature(enemy, targetPlayerCreature);
                }
                else
                {
                    enemy.Instance.hasAttackedThisTurn = true;
                    Vector3 playerHeroPos = matchHUD != null ? matchHUD.GetPlayerHeroWorldTarget(mainCamera) : new Vector3(0f, 0.45f, -4.15f);
                    enemy.PlayAttackLunge(playerHeroPos, () =>
                    {
                        vfxManager?.PlayCombatImpactVFX(playerHeroPos, enemy.Instance.def.GetAccentColor());
                        DamageHero(true, enemy.Instance.currentAttack, playerHeroPos);
                    });
                }

                yield return new WaitForSeconds(0.62f);
            }

            if (_matchEnded) yield break;

            // Next Player Turn
            _turnNumber++;
            _playerMaxMana = Mathf.Min(10, _playerMaxMana + 1);
            _playerMana = _playerMaxMana;
            _isPlayerTurn = true;

            for (int i = 0; i < 7; i++)
            {
                if (_playerBoard[i] != null)
                {
                    _playerBoard[i].Instance.canAttack = true;
                    _playerBoard[i].Instance.hasAttackedThisTurn = false;
                }
                if (_opponentBoard[i] != null)
                {
                    _opponentBoard[i].Instance.canAttack = true;
                    _opponentBoard[i].Instance.hasAttackedThisTurn = false;
                }
            }

            // Draw 1 card up to 7 in hand
            if (_playerHand.Count < 7 && _playerDeck.Count > 0)
            {
                CardDefinition drawn = _playerDeck[0];
                _playerDeck.RemoveAt(0);
                CardInstance inst = new CardInstance(drawn, true);
                _playerHand.Add(inst);
                handUI?.AddCard(inst, false);
            }

            RefreshAllUI();
        }

        public void ClearSelection()
        {
            _selectedHandCard = null;
            if (_selectedAttacker != null)
            {
                _selectedAttacker.SetSelected(false);
                _selectedAttacker = null;
            }

            handUI?.SetSelectedCard(null);
            targetingArc?.Hide();
            matchHUD?.SetHeroTargetHighlights(false, false);

            if (!_matchEnded)
                matchHUD?.SetPrompt(null);

            for (int i = 0; i < 7; i++)
            {
                if (_playerSlots[i] != null) _playerSlots[i].SetTargetHighlight(SlotHighlightMode.None);
                if (_opponentSlots[i] != null) _opponentSlots[i].SetTargetHighlight(SlotHighlightMode.None);
                if (_playerBoard[i] != null) _playerBoard[i].SetTargetHighlight(false, false);
                if (_opponentBoard[i] != null) _opponentBoard[i].SetTargetHighlight(false, false);
            }
        }

        private void RefreshAllUI()
        {
            matchHUD?.UpdateMatchState(
                _turnNumber,
                _isPlayerTurn,
                _playerHp,
                _opponentHp,
                _playerMana,
                _playerMaxMana,
                _opponentDeck.Count,
                _opponentHandCount);

            handUI?.RefreshPlayableStates(_playerMana, _isPlayerTurn);
        }

        public int GetBoardCardCount(bool isPlayerSide)
        {
            BoardCard3DView[] arr = isPlayerSide ? _playerBoard : _opponentBoard;
            int count = 0;
            for (int i = 0; i < arr.Length; i++)
            {
                if (arr[i] != null) count++;
            }
            return count;
        }

        public BoardCard3DView GetBoardCard(bool isPlayerSide, int slotIndex)
        {
            if (slotIndex < 0 || slotIndex >= 7) return null;
            return isPlayerSide ? _playerBoard[slotIndex] : _opponentBoard[slotIndex];
        }

        private static int FindFirstFreeSlot(BoardCard3DView[] board)
        {
            int[] order = { 3, 2, 4, 1, 5, 0, 6 };
            for (int i = 0; i < order.Length; i++)
            {
                if (board[order[i]] == null) return order[i];
            }
            return -1;
        }

        private static BoardCard3DView FindFirstActiveCreature(BoardCard3DView[] board)
        {
            int[] order = { 3, 2, 4, 1, 5, 0, 6 };
            for (int i = 0; i < order.Length; i++)
            {
                if (board[order[i]] != null) return board[order[i]];
            }
            return null;
        }
    }
}
