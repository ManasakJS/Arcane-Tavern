using System;
using System.Collections;
using UnityEngine;

namespace ArcaneTavern.Cards
{
    /// <summary>
    /// Handles Legends of Runeterra (LoR) style board card fitting, InHand -> OnBoard aspect morphing,
    /// and weighty slam-to-board impact animation with tilt/punch rotation.
    /// </summary>
    public class BoardCardFitter : MonoBehaviour
    {
        public enum CardFormMode
        {
            InHand,
            OnBoard
        }

        [Header("Frame References")]
        [SerializeField] private Transform frameMeshTransform;
        [SerializeField] private Transform artQuadTransform;
        [SerializeField] private Transform backMeshTransform;
        [SerializeField] private Transform statsAnchorsRoot;
        [SerializeField] private Transform innerLinerTransform;
        [SerializeField] private Transform cornerCapsTransform;

        [Header("Aspect Morphing (Width : Height)")]
        [SerializeField] private Vector2 inHandAspect = new Vector2(1.0f, 1.40f);
        [SerializeField] private Vector2 onBoardAspect = new Vector2(1.0f, 1.18f);
        [SerializeField] private float morphDuration = 0.20f;

        [Header("Auto-Fit & Slam Feel")]
        [Range(0f, 0.25f)]
        [SerializeField] private float slotPadding = 0.05f;
        [SerializeField] private float boardSurfaceOffset = 0.01f;
        [SerializeField] private float slamLiftHeight = 0.42f;
        [SerializeField] private float slamDropDuration = 0.19f;
        [SerializeField] private float slamSettleDuration = 0.14f;
        [SerializeField] private float slamTiltDegrees = 7.5f;

        public event Action<BoardCardFitter> OnCardSlammedToBoard;

        public CardFormMode CurrentMode { get; private set; } = CardFormMode.InHand;
        public bool IsAnimating => _morphRoutine != null || _slamRoutine != null;

        private Coroutine _morphRoutine;
        private Coroutine _slamRoutine;
        private Vector3 _baseFrameScale = Vector3.one;
        private Vector3 _baseArtScale = Vector3.one;
        private Vector3 _baseBackScale = Vector3.one;
        private Vector3 _baseInnerLinerScale = Vector3.one;
        private Vector3 _baseCornerCapsScale = Vector3.one;
        private bool _capturedBases;
        private bool _preserveMountedScale;

        public void Configure(
            Transform frameMesh,
            Transform artQuad,
            Transform backMesh = null,
            Transform statsAnchors = null,
            Transform innerLiner = null,
            Transform cornerCaps = null,
            bool preserveMountedScale = false)
        {
            frameMeshTransform = frameMesh;
            artQuadTransform = artQuad;
            backMeshTransform = backMesh;
            statsAnchorsRoot = statsAnchors;
            innerLinerTransform = innerLiner;
            cornerCapsTransform = cornerCaps;
            _preserveMountedScale = preserveMountedScale;
            _capturedBases = false;
            CaptureBaseScales();
            if (preserveMountedScale)
                CurrentMode = CardFormMode.OnBoard;
        }

        private void Awake()
        {
            AutoResolveChildrenIfNeeded();
            CaptureBaseScales();
        }

        private void AutoResolveChildrenIfNeeded()
        {
            if (backMeshTransform == null)
                backMeshTransform = transform.Find("01_BasePlate_Obsidian") ?? transform.Find("Back_Mesh");
            if (artQuadTransform == null)
                artQuadTransform = transform.Find("02_ArtWindow") ?? transform.Find("Art_Quad");
            if (innerLinerTransform == null)
                innerLinerTransform = transform.Find("03_InnerBevelLiner");
            if (frameMeshTransform == null)
                frameMeshTransform = transform.Find("04_OuterMetalFrame") ?? transform.Find("Frame_Mesh");
            if (cornerCapsTransform == null)
                cornerCapsTransform = transform.Find("05_CornerCaps");
            if (statsAnchorsRoot == null)
                statsAnchorsRoot = transform.Find("06_StatsAnchors") ?? transform.Find("Stats_Anchors");
        }

        private void CaptureBaseScales()
        {
            if (_capturedBases) return;
            _capturedBases = true;
            if (frameMeshTransform != null) _baseFrameScale = frameMeshTransform.localScale;
            if (artQuadTransform != null) _baseArtScale = artQuadTransform.localScale;
            if (backMeshTransform != null) _baseBackScale = backMeshTransform.localScale;
            if (innerLinerTransform != null) _baseInnerLinerScale = innerLinerTransform.localScale;
            if (cornerCapsTransform != null) _baseCornerCapsScale = cornerCapsTransform.localScale;
        }

        /// <summary>
        /// Auto-scales this card so its 3D Frame_Mesh fits cleanly inside the target board slot's BoxCollider bounds with padding.
        /// </summary>
        public void FitToSlotBounds(BoxCollider slotCollider, float? paddingOverride = null)
        {
            if (slotCollider == null) return;
            FitToWorldBounds(slotCollider.bounds, paddingOverride);
        }

        /// <summary>
        /// Auto-scales this card so its 3D Frame_Mesh fits cleanly inside the target board slot's Renderer bounds with padding.
        /// </summary>
        public void FitToSlotRenderer(Renderer slotRenderer, float? paddingOverride = null)
        {
            if (slotRenderer == null) return;
            FitToWorldBounds(slotRenderer.bounds, paddingOverride);
        }

        public void FitToWorldBounds(Bounds slotBounds, float? paddingOverride = null)
        {
            AutoResolveChildrenIfNeeded();
            float pad = Mathf.Clamp(paddingOverride ?? slotPadding, 0f, 0.4f);
            float availW = Mathf.Max(0.05f, slotBounds.size.x * (1f - pad * 2f));
            float availD = Mathf.Max(0.05f, slotBounds.size.z * (1f - pad * 2f));

            Renderer frameRend = frameMeshTransform != null ? frameMeshTransform.GetComponent<Renderer>() : GetComponentInChildren<Renderer>();
            if (frameRend == null) return;

            Vector3 prevScale = transform.localScale;
            transform.localScale = Vector3.one;
            Bounds cardBounds = frameRend.bounds;
            float cardW = Mathf.Max(0.05f, cardBounds.size.x);
            float cardD = Mathf.Max(0.05f, cardBounds.size.z);

            float uniformScale = Mathf.Min(availW / cardW, availD / cardD);
            transform.localScale = Vector3.one * uniformScale;
        }

        /// <summary>
        /// Smoothly morphs the card's aspect ratio between InHand (tall 1:1.4) and OnBoard (compact LoR 1:1.18).
        /// </summary>
        public void SetFormMode(CardFormMode targetMode, bool immediate = false)
        {
            AutoResolveChildrenIfNeeded();
            CaptureBaseScales();
            CurrentMode = targetMode;

            if (_preserveMountedScale)
                return;

            float targetZRatio = targetMode == CardFormMode.OnBoard
                ? (onBoardAspect.y / Mathf.Max(0.01f, inHandAspect.y))
                : 1.0f;

            if (_morphRoutine != null)
            {
                StopCoroutine(_morphRoutine);
                _morphRoutine = null;
            }

            if (immediate || !gameObject.activeInHierarchy || morphDuration <= 0.001f)
            {
                ApplyMorphRatio(targetZRatio);
                return;
            }

            _morphRoutine = StartCoroutine(CoMorphAspect(targetZRatio, morphDuration));
        }

        private void ApplyMorphRatio(float zRatio)
        {
            if (frameMeshTransform != null)
            {
                frameMeshTransform.localScale = new Vector3(_baseFrameScale.x, _baseFrameScale.y, _baseFrameScale.z * zRatio);
            }
            if (artQuadTransform != null)
            {
                // Art_Quad / 02_ArtWindow is rotated 90 deg on X so its local Y corresponds to world Z length
                artQuadTransform.localScale = new Vector3(_baseArtScale.x, _baseArtScale.y * zRatio, _baseArtScale.z);
            }
            if (backMeshTransform != null)
            {
                backMeshTransform.localScale = new Vector3(_baseBackScale.x, _baseBackScale.y, _baseBackScale.z * zRatio);
            }
            if (innerLinerTransform != null)
            {
                innerLinerTransform.localScale = new Vector3(_baseInnerLinerScale.x, _baseInnerLinerScale.y, _baseInnerLinerScale.z * zRatio);
            }
            if (cornerCapsTransform != null)
            {
                cornerCapsTransform.localScale = new Vector3(_baseCornerCapsScale.x, _baseCornerCapsScale.y, _baseCornerCapsScale.z * zRatio);
            }
        }

        private IEnumerator CoMorphAspect(float targetZRatio, float duration)
        {
            float startZRatio = (frameMeshTransform != null && _baseFrameScale.z > 0.0001f)
                ? (frameMeshTransform.localScale.z / _baseFrameScale.z)
                : 1.0f;

            float elapsed = 0f;
            while (elapsed < duration)
            {
                elapsed += Time.deltaTime;
                float t = Mathf.Clamp01(elapsed / duration);
                // Smooth cubic ease-out
                float ease = 1f - Mathf.Pow(1f - t, 3f);
                ApplyMorphRatio(Mathf.Lerp(startZRatio, targetZRatio, ease));
                yield return null;
            }

            ApplyMorphRatio(targetZRatio);
            _morphRoutine = null;
        }

        /// <summary>
        /// Plays the signature LoR summon slam: brief hover-lift + morph to OnBoard + heavy slam onto the slot
        /// (offset by boardSurfaceOffset to prevent Z-fighting) + subtle punch-tilt settle + OnCardSlammedToBoard event.
        /// </summary>
        public void PlayLoRSummonSlam(Vector3 slotWorldPos, Action onImpact = null)
        {
            if (!gameObject.activeInHierarchy)
            {
                transform.position = slotWorldPos + Vector3.up * boardSurfaceOffset;
                SetFormMode(CardFormMode.OnBoard, immediate: true);
                onImpact?.Invoke();
                OnCardSlammedToBoard?.Invoke(this);
                return;
            }

            if (_slamRoutine != null)
                StopCoroutine(_slamRoutine);

            SetFormMode(CardFormMode.OnBoard, immediate: false);
            _slamRoutine = StartCoroutine(CoPlayLoRSummonSlam(slotWorldPos, onImpact));
        }

        private IEnumerator CoPlayLoRSummonSlam(Vector3 slotWorldPos, Action onImpact)
        {
            Vector3 restPos = slotWorldPos + Vector3.up * boardSurfaceOffset;
            Vector3 liftPos = restPos + Vector3.up * slamLiftHeight;
            Quaternion baseRot = transform.localRotation;
            Quaternion tiltRot = baseRot * Quaternion.Euler(-slamTiltDegrees, 0f, UnityEngine.Random.Range(-3.2f, 3.2f));

            // 1. Accelerate downward from raised hover into board slot
            transform.position = liftPos;
            transform.localRotation = tiltRot;

            float elapsed = 0f;
            while (elapsed < slamDropDuration)
            {
                elapsed += Time.deltaTime;
                float t = Mathf.Clamp01(elapsed / slamDropDuration);
                float accel = t * t * t; // heavy gravity feel
                transform.position = Vector3.Lerp(liftPos, restPos, accel);
                transform.localRotation = Quaternion.Slerp(tiltRot, baseRot, accel);
                yield return null;
            }

            transform.position = restPos;
            onImpact?.Invoke();
            OnCardSlammedToBoard?.Invoke(this);

            // 2. Micro-bounce / punch-tilt settle on impact
            Quaternion punchRot = baseRot * Quaternion.Euler(slamTiltDegrees * 0.45f, 0f, 0f);
            elapsed = 0f;
            while (elapsed < slamSettleDuration)
            {
                elapsed += Time.deltaTime;
                float t = Mathf.Clamp01(elapsed / slamSettleDuration);
                float damp = Mathf.Sin(t * Mathf.PI) * (1f - t);
                transform.position = restPos + Vector3.up * (0.045f * damp);
                transform.localRotation = Quaternion.Slerp(baseRot, punchRot, damp);
                yield return null;
            }

            transform.position = restPos;
            transform.localRotation = baseRot;
            _slamRoutine = null;
        }
    }
}
