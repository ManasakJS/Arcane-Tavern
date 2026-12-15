using System;
using UnityEngine;
using UnityEngine.UI;

namespace ArcaneTavern.Cards
{
    /// <summary>
    /// Controls top opponent bar, player HP & 10-pip Mana bar, golden End Turn button, and status prompts.
    /// </summary>
    public class ArenaMatchHUD : MonoBehaviour
    {
        [Header("Top Opponent Bar")]
        [SerializeField] private Text turnPhaseText;
        [SerializeField] private Button opponentHeroButton;
        [SerializeField] private Image opponentHeroGlow;
        [SerializeField] private Text opponentHpText;
        [SerializeField] private Text opponentCountText;

        [Header("Bottom Player Panel")]
        [SerializeField] private Button playerHeroButton;
        [SerializeField] private Image playerHeroGlow;
        [SerializeField] private Text playerHpText;
        [SerializeField] private Text playerManaText;
        [SerializeField] private Image[] manaPips;

        [Header("End Turn & Prompt")]
        [SerializeField] private Button endTurnButton;
        [SerializeField] private Text endTurnLabel;
        [SerializeField] private GameObject promptBanner;
        [SerializeField] private Text promptText;

        public event Action EndTurnClicked;
        public event Action OpponentHeroClicked;
        public event Action PlayerHeroClicked;

        private bool _opponentTargetHighlight;
        private bool _playerTargetHighlight;

        public void Configure(
            Text turnPhase,
            Button oppHeroBtn,
            Image oppHeroGlowImg,
            Text oppHp,
            Text oppCounts,
            Button plyHeroBtn,
            Image plyHeroGlowImg,
            Text plyHp,
            Text plyMana,
            Image[] crystalPips,
            Button endTurnBtn,
            Text endTurnLbl,
            GameObject promptObj,
            Text promptLbl)
        {
            turnPhaseText = turnPhase;
            opponentHeroButton = oppHeroBtn;
            opponentHeroGlow = oppHeroGlowImg;
            opponentHpText = oppHp;
            opponentCountText = oppCounts;
            playerHeroButton = plyHeroBtn;
            playerHeroGlow = plyHeroGlowImg;
            playerHpText = plyHp;
            playerManaText = plyMana;
            manaPips = crystalPips;
            endTurnButton = endTurnBtn;
            endTurnLabel = endTurnLbl;
            promptBanner = promptObj;
            promptText = promptLbl;
        }

        private void Awake()
        {
            ApplyThaiFonts();

            if (endTurnButton != null)
                endTurnButton.onClick.AddListener(HandleEndTurn);
            if (opponentHeroButton != null)
                opponentHeroButton.onClick.AddListener(HandleOpponentHero);
            if (playerHeroButton != null)
                playerHeroButton.onClick.AddListener(HandlePlayerHero);
        }

        private void OnDestroy()
        {
            if (endTurnButton != null)
                endTurnButton.onClick.RemoveListener(HandleEndTurn);
            if (opponentHeroButton != null)
                opponentHeroButton.onClick.RemoveListener(HandleOpponentHero);
            if (playerHeroButton != null)
                playerHeroButton.onClick.RemoveListener(HandlePlayerHero);
        }

        private void ApplyThaiFonts()
        {
            Font font = ArenaFontProvider.GetFont();
            if (font == null) return;
            Text[] allTexts = GetComponentsInChildren<Text>(true);
            for (int i = 0; i < allTexts.Length; i++)
                allTexts[i].font = font;
        }

        public void UpdateMatchState(
            int turnNumber,
            bool isPlayerTurn,
            int playerHp,
            int opponentHp,
            int mana,
            int maxMana,
            int opponentDeckCount,
            int opponentHandCount)
        {
            if (turnPhaseText != null)
                turnPhaseText.text = isPlayerTurn ? $"รอบ {turnNumber}  •  ตาคุณ" : $"รอบ {turnNumber}  •  ตาคู่ต่อสู้";

            if (playerHpText != null)
                playerHpText.text = Mathf.Max(0, playerHp).ToString();

            if (opponentHpText != null)
                opponentHpText.text = Mathf.Max(0, opponentHp).ToString();

            if (opponentCountText != null)
                opponentCountText.text = $"เด็ค {opponentDeckCount}  •  มือ {opponentHandCount}";

            if (playerManaText != null)
                playerManaText.text = $"{mana} / {maxMana}";

            if (manaPips != null)
            {
                for (int i = 0; i < manaPips.Length; i++)
                {
                    if (manaPips[i] == null) continue;
                    if (i < mana)
                        manaPips[i].color = new Color(0.28f, 0.80f, 1.0f, 1f);
                    else if (i < maxMana)
                        manaPips[i].color = new Color(0.16f, 0.22f, 0.34f, 0.90f);
                    else
                        manaPips[i].color = new Color(0.08f, 0.09f, 0.14f, 0.45f);
                }
            }

            if (endTurnButton != null)
                endTurnButton.interactable = isPlayerTurn;

            if (endTurnLabel != null)
                endTurnLabel.text = isPlayerTurn ? "จบเทิร์น" : "รอคู่ต่อสู้...";
        }

        public void SetHeroTargetHighlights(bool highlightOpponentHero, bool highlightPlayerHero)
        {
            _opponentTargetHighlight = highlightOpponentHero;
            _playerTargetHighlight = highlightPlayerHero;
            if (opponentHeroGlow != null && !highlightOpponentHero)
                opponentHeroGlow.color = new Color(0.90f, 0.28f, 0.22f, 0f);
            if (playerHeroGlow != null && !highlightPlayerHero)
                playerHeroGlow.color = new Color(0.28f, 0.95f, 0.56f, 0f);
        }

        public void SetPrompt(string message)
        {
            if (promptBanner == null || promptText == null) return;
            bool show = !string.IsNullOrEmpty(message);
            promptBanner.SetActive(show);
            if (show)
                promptText.text = message;
        }

        public Vector3 GetOpponentHeroWorldTarget(Camera cam)
        {
            if (cam == null) return new Vector3(0f, 0.4f, 4.4f);
            return new Vector3(0f, 0.45f, 4.15f);
        }

        public Vector3 GetPlayerHeroWorldTarget(Camera cam)
        {
            if (cam == null) return new Vector3(0f, 0.4f, -4.4f);
            return new Vector3(0f, 0.45f, -4.15f);
        }

        public bool IsScreenPointOverOpponentHero(Vector2 screenPos)
        {
            if (opponentHeroButton == null) return false;
            return RectTransformUtility.RectangleContainsScreenPoint(opponentHeroButton.GetComponent<RectTransform>(), screenPos);
        }

        public bool IsScreenPointOverPlayerHero(Vector2 screenPos)
        {
            if (playerHeroButton == null) return false;
            return RectTransformUtility.RectangleContainsScreenPoint(playerHeroButton.GetComponent<RectTransform>(), screenPos);
        }

        private void Update()
        {
            if (opponentHeroGlow != null && _opponentTargetHighlight)
            {
                float pulse = 0.55f + 0.45f * Mathf.Sin(Time.time * 6.5f);
                opponentHeroGlow.color = new Color(1.0f, 0.26f, 0.22f, 0.90f * pulse);
            }
            if (playerHeroGlow != null && _playerTargetHighlight)
            {
                float pulse = 0.55f + 0.45f * Mathf.Sin(Time.time * 5.5f);
                playerHeroGlow.color = new Color(0.28f, 0.98f, 0.58f, 0.88f * pulse);
            }
        }

        private void HandleEndTurn() => EndTurnClicked?.Invoke();
        private void HandleOpponentHero() => OpponentHeroClicked?.Invoke();
        private void HandlePlayerHero() => PlayerHeroClicked?.Invoke();
    }
}
