using UnityEngine;

namespace ArcaneTavern.Arena
{
    public enum SlotHighlightMode
    {
        None,
        ValidSummon,
        ValidAttackTarget
    }

    /// <summary>
    /// Represents a frosted etched stone-glass card slot plaque on the temple arena board.
    /// </summary>
    public class ArenaSlotView : MonoBehaviour
    {
        [SerializeField] private int slotIndex;
        [SerializeField] private bool isPlayerSide;
        [SerializeField] private bool isCenterSlot;
        [SerializeField] private Renderer plaqueRenderer;

        [Header("Day / Night Plaque Palette")]
        [SerializeField] private Color dayPlaqueColor = new Color(0.92f, 0.76f, 0.42f, 0.86f);
        [SerializeField] private Color nightPlaqueColor = new Color(0.56f, 0.78f, 0.98f, 0.88f);
        [SerializeField] private Color dayCenterColor = new Color(0.42f, 0.84f, 0.94f, 0.92f);
        [SerializeField] private Color nightCenterColor = new Color(0.54f, 0.90f, 1.0f, 0.96f);

        private static readonly int BaseColorId = Shader.PropertyToID("_BaseColor");

        private MaterialPropertyBlock _propBlock;
        private float _currentNightBlend;
        private bool _isHovered;
        private bool _titanLocked;
        private SlotHighlightMode _highlightMode = SlotHighlightMode.None;

        public int SlotIndex => slotIndex;
        public bool IsPlayerSide => isPlayerSide;
        public bool IsCenterSlot => isCenterSlot;

        public void Configure(int index, bool playerSide, bool center, Renderer plaque)
        {
            slotIndex = index;
            isPlayerSide = playerSide;
            isCenterSlot = center;
            plaqueRenderer = plaque;
            SetNightBlend(_currentNightBlend);
        }

        public void SetTitanLocked(bool locked)
        {
            if (_titanLocked == locked) return;
            _titanLocked = locked;
            SetNightBlend(_currentNightBlend);
        }

        public void SetHovered(bool hovered)
        {
            if (_isHovered == hovered) return;
            _isHovered = hovered;
            SetNightBlend(_currentNightBlend);
        }

        public void SetTargetHighlight(SlotHighlightMode mode)
        {
            if (_highlightMode == mode) return;
            _highlightMode = mode;
            SetNightBlend(_currentNightBlend);
        }

        private void Update()
        {
            if (_highlightMode != SlotHighlightMode.None)
                SetNightBlend(_currentNightBlend);
        }

        public void SetNightBlend(float nightBlend)
        {
            _currentNightBlend = Mathf.Clamp01(nightBlend);
            if (plaqueRenderer == null) return;

            if (_propBlock == null)
                _propBlock = new MaterialPropertyBlock();

            Color col = isCenterSlot
                ? Color.Lerp(dayCenterColor, nightCenterColor, _currentNightBlend)
                : Color.Lerp(dayPlaqueColor, nightPlaqueColor, _currentNightBlend);

            if (_titanLocked) col = new Color(.20f, .39f, .54f, .96f);

            if (_highlightMode == SlotHighlightMode.ValidSummon)
            {
                float pulse = 0.5f + 0.5f * Mathf.Sin(Time.time * 4.5f);
                Color summonTint = Color.Lerp(new Color(0.28f, 0.92f, 0.88f, 1.0f), new Color(1.0f, 0.85f, 0.34f, 1.0f), pulse * 0.45f);
                col = Color.Lerp(col, summonTint, 0.78f);
            }
            else if (_highlightMode == SlotHighlightMode.ValidAttackTarget)
            {
                float pulse = 0.5f + 0.5f * Mathf.Sin(Time.time * 6.0f);
                Color attackTint = new Color(1.0f, 0.28f + pulse * 0.14f, 0.24f, 1.0f);
                col = Color.Lerp(col, attackTint, 0.82f);
            }

            if (_isHovered)
            {
                col.r = Mathf.Min(1.35f, col.r * 1.25f);
                col.g = Mathf.Min(1.35f, col.g * 1.25f);
                col.b = Mathf.Min(1.35f, col.b * 1.25f);
                col.a = Mathf.Min(1.0f, col.a + 0.14f);
            }

            plaqueRenderer.GetPropertyBlock(_propBlock);
            _propBlock.SetColor(BaseColorId, col);
            plaqueRenderer.SetPropertyBlock(_propBlock);
        }
    }
}
