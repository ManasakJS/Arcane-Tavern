using System.Collections;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

namespace ArcaneTavern.Cards
{
    /// <summary>
    /// Decoupled physical 3D deck stack made of thin individual card layers (0..40) that shrink
    /// dynamically as cards are drawn and animate a top card lifting off toward hand when deck count drops.
    /// </summary>
    public class PhysicalDeckStack3D : MonoBehaviour
    {
        private const int MaxLayers = 40;
        private const float CardWidth = 0.78f;
        private const float CardDepth = 1.06f;
        private const float LayerThickness = 0.0068f;

        [SerializeField] private Material cardEdgeMat;
        [SerializeField] private Material cardBackMat;
        [SerializeField] private bool isPlayerSide = true;

        private readonly List<Transform> _layers = new List<Transform>(MaxLayers);
        private readonly List<GameObject> _activeTransientFlyers = new List<GameObject>();
        private Transform _topCardQuad;
        private int _currentCount = -1;
        private bool _built;

        public void Configure(Material edgeMat, Material backMat, bool playerSide)
        {
            cardEdgeMat = edgeMat;
            cardBackMat = backMat;
            if (_topCardQuad) DressBack(_topCardQuad.GetComponent<Renderer>());
            isPlayerSide = playerSide;
        }

        private void DressBack(Renderer target)
        {
            if (cardBackMat) target.sharedMaterial = cardBackMat;
            var tex = Resources.Load<Texture2D>("SevenCrestsBack");
            if (!tex || !target.sharedMaterial) return;
            var props = new MaterialPropertyBlock();
            target.GetPropertyBlock(props);
            props.SetTexture("_BaseMap",tex);
            props.SetTexture("_MainTex",tex);
            target.SetPropertyBlock(props);
        }

        private void Awake()
        {
            EnsureBuilt();
        }

        private void OnDestroy()
        {
            for (int i = 0; i < _activeTransientFlyers.Count; i++)
            {
                if (_activeTransientFlyers[i] != null) Destroy(_activeTransientFlyers[i]);
            }
            _activeTransientFlyers.Clear();
        }

        private void EnsureBuilt()
        {
            if (_built) return;
            _built = true;

            for (int i = 0; i < MaxLayers; i++)
            {
                GameObject slice = GameObject.CreatePrimitive(PrimitiveType.Cube);
                slice.name = $"CardLayer_{i:00}";
                Destroy(slice.GetComponent<Collider>());
                slice.transform.SetParent(transform, false);

                float jx = Mathf.Sin(i * 1.91f) * 0.008f;
                float jz = Mathf.Cos(i * 2.37f) * 0.008f;
                float yaw = Mathf.Sin(i * 3.13f) * 1.25f;

                slice.transform.localPosition = new Vector3(jx, (i + 0.5f) * LayerThickness, jz);
                slice.transform.localRotation = Quaternion.Euler(0f, yaw, 0f);
                slice.transform.localScale = new Vector3(CardWidth, LayerThickness * 0.94f, CardDepth);

                Renderer r = slice.GetComponent<Renderer>();
                if (cardEdgeMat != null) r.sharedMaterial = cardEdgeMat;
                r.shadowCastingMode = i == MaxLayers - 1 || i == 0 ? ShadowCastingMode.On : ShadowCastingMode.Off;
                _layers.Add(slice.transform);
            }

            GameObject topGo = GameObject.CreatePrimitive(PrimitiveType.Quad);
            topGo.name = "TopCardBackOverlay";
            Destroy(topGo.GetComponent<Collider>());
            topGo.transform.SetParent(transform, false);
            topGo.transform.localRotation = Quaternion.Euler(90f, isPlayerSide ? 0f : 180f, 0f);
            topGo.transform.localScale = new Vector3(CardWidth * 0.99f, CardDepth * 0.99f, 1f);
            Renderer topRend = topGo.GetComponent<Renderer>();
            DressBack(topRend);
            topRend.shadowCastingMode = ShadowCastingMode.Off;
            _topCardQuad = topGo.transform;

            SetCount(35, true);
        }

        public void SetCount(int deckCount, bool snapImmediate = false)
        {
            EnsureBuilt();
            int clamped = Mathf.Clamp(deckCount, 0, MaxLayers);
            int prev = _currentCount;
            _currentCount = clamped;

            for (int i = 0; i < MaxLayers; i++)
            {
                if (_layers[i] != null)
                    _layers[i].gameObject.SetActive(i < clamped);
            }

            if (_topCardQuad != null)
            {
                if (clamped <= 0)
                {
                    _topCardQuad.gameObject.SetActive(false);
                }
                else
                {
                    _topCardQuad.gameObject.SetActive(true);
                    Transform topLayer = _layers[clamped - 1];
                    _topCardQuad.localPosition = new Vector3(
                        topLayer.localPosition.x,
                        clamped * LayerThickness + 0.002f,
                        topLayer.localPosition.z);
                    _topCardQuad.localRotation = Quaternion.Euler(90f, topLayer.localEulerAngles.y + (isPlayerSide ? 0f : 180f), 0f);
                }
            }

            if (!snapImmediate && prev > clamped && gameObject.activeInHierarchy)
                StartCoroutine(CoDrawLiftAnimation(prev * LayerThickness));
        }

        private IEnumerator CoDrawLiftAnimation(float startY)
        {
            GameObject cardGo = new GameObject("DrawnCardFlyer");
            cardGo.transform.SetParent(transform, false);
            _activeTransientFlyers.Add(cardGo);

            GameObject body = GameObject.CreatePrimitive(PrimitiveType.Cube);
            Destroy(body.GetComponent<Collider>());
            body.transform.SetParent(cardGo.transform, false);
            body.transform.localScale = new Vector3(CardWidth, 0.012f, CardDepth);
            if (cardEdgeMat != null) body.GetComponent<Renderer>().sharedMaterial = cardEdgeMat;

            GameObject top = GameObject.CreatePrimitive(PrimitiveType.Quad);
            Destroy(top.GetComponent<Collider>());
            top.transform.SetParent(cardGo.transform, false);
            top.transform.localPosition = new Vector3(0f, 0.007f, 0f);
            top.transform.localRotation = Quaternion.Euler(90f, 0f, 0f);
            top.transform.localScale = new Vector3(CardWidth * 0.98f, CardDepth * 0.98f, 1f);
            DressBack(top.GetComponent<Renderer>());

            Vector3 startLocal = new Vector3(0f, startY + 0.02f, 0f);
            Vector3 endLocal = isPlayerSide ? new Vector3(-2.4f, 1.35f, -1.6f) : new Vector3(-2.4f, 1.35f, 1.8f);
            float dur = 0.34f;
            float t = 0f;

            while (t < dur && cardGo != null)
            {
                t += Time.deltaTime;
                float u = Mathf.Clamp01(t / dur);
                float ease = 1f - Mathf.Pow(1f - u, 3f);

                Vector3 pos = Vector3.Lerp(startLocal, endLocal, ease);
                pos.y += Mathf.Sin(u * Mathf.PI) * 0.45f;
                cardGo.transform.localPosition = pos;
                cardGo.transform.localRotation = Quaternion.Euler(-24f * ease, 10f * ease, -8f * ease);
                cardGo.transform.localScale = Vector3.one * Mathf.Lerp(1f, 0.55f, u * u);
                yield return null;
            }

            if (cardGo != null)
            {
                _activeTransientFlyers.Remove(cardGo);
                Destroy(cardGo);
            }
        }
    }
}
