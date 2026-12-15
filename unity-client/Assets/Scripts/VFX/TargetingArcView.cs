using UnityEngine;
using UnityEngine.Rendering;

namespace ArcaneTavern.VFX
{
    /// <summary>
    /// High-contrast 3D URP/Unlit dark-outlined curved Bezier targeting ribbon with flowing pulse beads,
    /// an oriented 3D chevron arrowhead tip, and a pulsing Target Lock Reticle.
    /// </summary>
    public class TargetingArcView : MonoBehaviour
    {
        private const int CurvePoints = 20;
        private const int BeadCount = 6;
        private const int ReticleSegments = 32;

        [SerializeField] private Material beadMat;
        [SerializeField] private Material reticleMat;
        [SerializeField] private float apexHeight = 1.45f;

        private GameObject _visualRoot;
        private LineRenderer _outlineLine;
        private LineRenderer _coreLine;
        private Transform[] _beads;
        private Renderer[] _beadRenderers;
        private Transform _arrowheadRoot;
        private Renderer _arrowheadRenderer;
        private Transform _reticleRoot;
        private LineRenderer _reticleOutlineLine;
        private LineRenderer _reticleCoreLine;
        private Renderer _reticleGlowRenderer;
        private Renderer[] _reticleTickRenderers;

        private Material _outlineMat;
        private Material _coreMatInstance;
        private Material _tipMatInstance;
        private Mesh _arrowheadMesh;
        private MaterialPropertyBlock _propBlock;
        private bool _isVisible;

        private readonly Vector3[] _outlinePositions = new Vector3[CurvePoints];
        private readonly Vector3[] _corePositions = new Vector3[CurvePoints];

        private static readonly int BaseColorId = Shader.PropertyToID("_BaseColor");
        private RuneTrail runeTrail;

        public void Configure(Material additiveBeadMat, Material reticleRingMat)
        {
            beadMat = additiveBeadMat;
            reticleMat = reticleRingMat;
            Hide();
        }

        private void OnDestroy()
        {
            SafeDestroy(_outlineMat);
            SafeDestroy(_coreMatInstance);
            SafeDestroy(_tipMatInstance);
            SafeDestroy(_arrowheadMesh);
            _outlineMat = null;
            _coreMatInstance = null;
            _tipMatInstance = null;
            _arrowheadMesh = null;
        }

        private static void SafeDestroy(Object obj)
        {
            if (obj == null) return;
            if (Application.isPlaying) Destroy(obj);
            else DestroyImmediate(obj);
        }

        private static Material CreateTransparentUnlitMaterial(Color baseColor, int renderQueue)
        {
            Shader shader = Shader.Find("Universal Render Pipeline/Unlit");
            if (shader == null) shader = Shader.Find("Sprites/Default");
            Material mat = new Material(shader);
            mat.SetColor(BaseColorId, baseColor);
            if (mat.HasProperty("_Surface")) mat.SetFloat("_Surface", 1f);
            mat.SetOverrideTag("RenderType", "Transparent");
            if (mat.HasProperty("_SrcBlend")) mat.SetInt("_SrcBlend", (int)BlendMode.SrcAlpha);
            if (mat.HasProperty("_DstBlend")) mat.SetInt("_DstBlend", (int)BlendMode.OneMinusSrcAlpha);
            if (mat.HasProperty("_ZWrite")) mat.SetInt("_ZWrite", 0);
            mat.EnableKeyword("_SURFACE_TYPE_TRANSPARENT");
            mat.renderQueue = renderQueue;
            return mat;
        }

        private void EnsureCreated()
        {
            if (_visualRoot != null) return;

            _propBlock = new MaterialPropertyBlock();

            Color darkObsidian = new Color(0.03f, 0.04f, 0.07f, 0.92f);
            _outlineMat = CreateTransparentUnlitMaterial(darkObsidian, (int)RenderQueue.Transparent + 20);
            _coreMatInstance = CreateTransparentUnlitMaterial(Color.white, (int)RenderQueue.Transparent + 22);
            _tipMatInstance = CreateTransparentUnlitMaterial(Color.white, (int)RenderQueue.Transparent + 24);

            _visualRoot = new GameObject("TargetingArcVisualRoot");
            _visualRoot.transform.SetParent(transform, false);

            // 1. Dark-outlined curved Bezier ribbon
            _outlineLine = CreateRibbonLine("OutlineLine", _visualRoot.transform, _outlineMat, 1, CurvePoints);
            _outlineLine.startWidth = 0.17f;
            _outlineLine.endWidth = 0.17f;
            _outlineLine.startColor = darkObsidian;
            _outlineLine.endColor = darkObsidian;

            _coreLine = CreateRibbonLine("CoreLine", _visualRoot.transform, _coreMatInstance, 2, CurvePoints);
            _coreLine.startWidth = 0.095f;
            _coreLine.endWidth = 0.095f;

            // 2. 6 flowing directional pulse beads
            _beads = new Transform[BeadCount];
            _beadRenderers = new Renderer[BeadCount];
            for (int i = 0; i < BeadCount; i++)
            {
                GameObject sphere = CreateMarkerPrimitive(PrimitiveType.Sphere, $"TargetingBead_{i}", _visualRoot.transform, _tipMatInstance);
                _beads[i] = sphere.transform;
                _beadRenderers[i] = sphere.GetComponent<Renderer>();
            }

            // 3. Oriented 3D Chevron Arrowhead Tip + dark outline shell
            _arrowheadMesh = BuildChevronMesh();
            GameObject arrowGo = new GameObject("TargetingArrowhead");
            arrowGo.transform.SetParent(_visualRoot.transform, false);
            _arrowheadRoot = arrowGo.transform;

            GameObject arrowOutlineGo = new GameObject("ArrowheadOutline");
            arrowOutlineGo.transform.SetParent(_arrowheadRoot, false);
            arrowOutlineGo.transform.localPosition = new Vector3(0f, -0.015f, -0.01f);
            arrowOutlineGo.transform.localScale = new Vector3(1.28f, 1.15f, 1.24f);
            arrowOutlineGo.AddComponent<MeshFilter>().sharedMesh = _arrowheadMesh;
            MeshRenderer outlineMr = arrowOutlineGo.AddComponent<MeshRenderer>();
            outlineMr.sharedMaterial = _outlineMat;
            outlineMr.shadowCastingMode = ShadowCastingMode.Off;
            outlineMr.receiveShadows = false;

            GameObject arrowCoreGo = new GameObject("ArrowheadCore");
            arrowCoreGo.transform.SetParent(_arrowheadRoot, false);
            arrowCoreGo.AddComponent<MeshFilter>().sharedMesh = _arrowheadMesh;
            MeshRenderer coreMr = arrowCoreGo.AddComponent<MeshRenderer>();
            coreMr.sharedMaterial = _tipMatInstance;
            coreMr.shadowCastingMode = ShadowCastingMode.Off;
            coreMr.receiveShadows = false;
            _arrowheadRenderer = coreMr;

            // 4. Target Lock Reticle (high-contrast URP/Unlit outlined ring + cardinal ticks + optional glow quad)
            GameObject reticleGo = new GameObject("TargetingReticle");
            reticleGo.transform.SetParent(_visualRoot.transform, false);
            _reticleRoot = reticleGo.transform;

            _reticleOutlineLine = CreateReticleCircle("ReticleOutlineRing", _reticleRoot, _outlineMat, 1, 0.50f, 0.095f);
            _reticleOutlineLine.startColor = darkObsidian;
            _reticleOutlineLine.endColor = darkObsidian;

            _reticleCoreLine = CreateReticleCircle("ReticleCoreRing", _reticleRoot, _tipMatInstance, 2, 0.50f, 0.050f);

            _reticleTickRenderers = new Renderer[4];
            Vector3[] tickOffsets =
            {
                new Vector3(0f, 0.01f, 0.56f),
                new Vector3(0f, 0.01f, -0.56f),
                new Vector3(0.56f, 0.01f, 0f),
                new Vector3(-0.56f, 0.01f, 0f),
            };
            for (int t = 0; t < 4; t++)
            {
                GameObject tick = CreateMarkerPrimitive(PrimitiveType.Cube, $"ReticleTick_{t}", _reticleRoot, _tipMatInstance);
                tick.transform.localPosition = tickOffsets[t];
                tick.transform.localRotation = Quaternion.Euler(0f, 45f, 0f);
                tick.transform.localScale = new Vector3(0.11f, 0.035f, 0.11f);
                _reticleTickRenderers[t] = tick.GetComponent<Renderer>();
            }

            if (reticleMat != null)
            {
                GameObject glowQuad = CreateMarkerPrimitive(PrimitiveType.Quad, "ReticleInnerGlow", _reticleRoot, reticleMat);
                glowQuad.transform.localPosition = new Vector3(0f, -0.01f, 0f);
                glowQuad.transform.localRotation = Quaternion.Euler(90f, 0f, 0f);
                glowQuad.transform.localScale = new Vector3(1.15f, 1.15f, 1f);
                _reticleGlowRenderer = glowQuad.GetComponent<Renderer>();
            }
        }

        public void ShowArc(Vector3 startWorld, Vector3 endWorld, Color tint, bool lockedOnTarget = false)
        {
            if (!runeTrail) runeTrail = RuneTrail.Create(transform, true);
            if (runeTrail.IsReady)
            {
                _isVisible = true;
                if (_visualRoot) _visualRoot.SetActive(false);
                var mode = tint.r > .9f && tint.g < .5f ? RuneTrail.Kind.Attack
                    : tint.b > .8f && tint.r < .35f ? RuneTrail.Kind.Block : RuneTrail.Kind.Choose;
                runeTrail.Set(startWorld + Vector3.up * .25f, endWorld + Vector3.up * .10f,
                    mode, apexHeight, lockedOnTarget, 1f, 1f);
                return;
            }
            EnsureCreated();
            _isVisible = true;
            _visualRoot.SetActive(true);

            Vector3 p0 = startWorld + Vector3.up * 0.25f;
            Vector3 p2 = endWorld + Vector3.up * 0.10f;
            float dist = Vector3.Distance(p0, p2);
            float effectiveApex = Mathf.Lerp(0.55f, apexHeight, Mathf.Clamp01(dist / 3.2f));
            Vector3 p1 = (p0 + p2) * 0.5f + Vector3.up * effectiveApex;

            Color darkObsidian = new Color(0.03f, 0.04f, 0.07f, 0.92f);
            Color lockShimmer = Color.Lerp(
                new Color(0.18f, 1.0f, 0.58f, 1f),
                new Color(1.0f, 0.88f, 0.24f, 1f),
                0.35f + 0.30f * Mathf.Sin(Time.time * 8f));

            Color coreColor = lockedOnTarget
                ? lockShimmer
                : Color.Lerp(tint, Color.white, 0.18f);
            coreColor.a = 0.98f;

            Color tipColor = lockedOnTarget
                ? Color.Lerp(lockShimmer, Color.white, 0.22f)
                : Color.Lerp(tint, Color.white, 0.30f);
            tipColor.a = 1f;

            _coreMatInstance.SetColor(BaseColorId, coreColor);
            _tipMatInstance.SetColor(BaseColorId, tipColor);

            // Evaluate 20-point Bezier up to t = 0.94 so the ribbon terminates cleanly inside the arrowhead base
            const float ribbonMaxT = 0.94f;
            for (int i = 0; i < CurvePoints; i++)
            {
                float t = (i / (float)(CurvePoints - 1)) * ribbonMaxT;
                Vector3 pt = EvaluateBezier(p0, p1, p2, t);
                _corePositions[i] = pt;
                _outlinePositions[i] = pt - Vector3.up * 0.015f;
            }

            _outlineLine.startWidth = 0.17f;
            _outlineLine.endWidth = 0.17f;
            _outlineLine.startColor = darkObsidian;
            _outlineLine.endColor = darkObsidian;
            _outlineLine.SetPositions(_outlinePositions);

            _coreLine.startWidth = 0.095f;
            _coreLine.endWidth = 0.095f;
            _coreLine.startColor = coreColor;
            _coreLine.endColor = coreColor;
            _coreLine.SetPositions(_corePositions);

            // 6 flowing pulse beads along the curve
            float speed = lockedOnTarget ? 1.15f : 0.82f;
            float baseOffset = (Time.time * speed) % 1f;
            Color beadColor = Color.Lerp(tipColor, Color.white, 0.35f);
            for (int i = 0; i < BeadCount; i++)
            {
                float u = (baseOffset + i / (float)BeadCount) % 1f;
                float t = u * 0.92f;
                Vector3 pos = EvaluateBezier(p0, p1, p2, t) + Vector3.up * 0.02f;
                float size = Mathf.Lerp(0.10f, 0.165f, Mathf.Sin(u * Mathf.PI));
                if (lockedOnTarget) size *= 1.12f;

                _beads[i].gameObject.SetActive(true);
                _beads[i].position = pos;
                _beads[i].localScale = Vector3.one * size;

                _propBlock.SetColor(BaseColorId, beadColor);
                _beadRenderers[i].SetPropertyBlock(_propBlock);
            }

            // Oriented 3D Arrowhead Tip aligned with Bezier tangent at t = 0.96
            if (_arrowheadRoot != null)
            {
                const float tipT = 0.96f;
                Vector3 tipPos = EvaluateBezier(p0, p1, p2, tipT);
                Vector3 tangent = 2f * (1f - tipT) * (p1 - p0) + 2f * tipT * (p2 - p1);
                if (tangent.sqrMagnitude < 0.0001f)
                    tangent = (p2 - p0).sqrMagnitude > 0.0001f ? (p2 - p0) : Vector3.forward;

                _arrowheadRoot.gameObject.SetActive(true);
                _arrowheadRoot.position = tipPos;
                _arrowheadRoot.rotation = Quaternion.LookRotation(tangent.normalized, Vector3.up);
                float tipScale = lockedOnTarget
                    ? (1.22f + 0.08f * Mathf.Sin(Time.time * 9f))
                    : 1.08f;
                _arrowheadRoot.localScale = Vector3.one * tipScale;
                if (_arrowheadRenderer != null)
                {
                    _propBlock.SetColor(BaseColorId, tipColor);
                    _arrowheadRenderer.SetPropertyBlock(_propBlock);
                }
            }

            // Pulsing Target Lock Reticle
            if (_reticleRoot != null)
            {
                _reticleRoot.gameObject.SetActive(true);
                _reticleRoot.position = endWorld + Vector3.up * 0.06f;

                float spinSpeed = lockedOnTarget ? 125f : 48f;
                _reticleRoot.rotation = Quaternion.Euler(0f, Time.time * spinSpeed, 0f);

                float reticleScale = lockedOnTarget
                    ? (0.84f + 0.06f * Mathf.Sin(Time.time * 9f))
                    : (1.18f + 0.10f * Mathf.Sin(Time.time * 4.5f));
                _reticleRoot.localScale = Vector3.one * reticleScale;

                _reticleCoreLine.startColor = tipColor;
                _reticleCoreLine.endColor = tipColor;

                if (_reticleTickRenderers != null)
                {
                    for (int t = 0; t < _reticleTickRenderers.Length; t++)
                    {
                        if (_reticleTickRenderers[t] == null) continue;
                        _propBlock.SetColor(BaseColorId, tipColor);
                        _reticleTickRenderers[t].SetPropertyBlock(_propBlock);
                    }
                }

                if (_reticleGlowRenderer != null)
                {
                    Color glowHdr = new Color(tipColor.r * 1.6f, tipColor.g * 1.6f, tipColor.b * 1.6f, lockedOnTarget ? 0.92f : 0.55f);
                    _propBlock.SetColor(BaseColorId, glowHdr);
                    _reticleGlowRenderer.SetPropertyBlock(_propBlock);
                }
            }
        }

        public void Hide()
        {
            if (runeTrail) runeTrail.gameObject.SetActive(false);
            if (!_isVisible && _visualRoot == null) return;
            _isVisible = false;

            if (_visualRoot != null)
                _visualRoot.SetActive(false);
        }

        private static Vector3 EvaluateBezier(Vector3 p0, Vector3 p1, Vector3 p2, float t)
        {
            float inv = 1f - t;
            return inv * inv * p0 + 2f * inv * t * p1 + t * t * p2;
        }

        private static LineRenderer CreateRibbonLine(string name, Transform parent, Material mat, int sortingOrder, int pointCount)
        {
            GameObject go = new GameObject(name);
            go.transform.SetParent(parent, false);
            LineRenderer lr = go.AddComponent<LineRenderer>();
            lr.useWorldSpace = true;
            lr.positionCount = pointCount;
            lr.numCapVertices = 4;
            lr.numCornerVertices = 4;
            lr.alignment = LineAlignment.View;
            lr.textureMode = LineTextureMode.Stretch;
            lr.shadowCastingMode = ShadowCastingMode.Off;
            lr.receiveShadows = false;
            lr.sortingOrder = sortingOrder;
            lr.sharedMaterial = mat;
            return lr;
        }

        private static LineRenderer CreateReticleCircle(string name, Transform parent, Material mat, int sortingOrder, float radius, float width)
        {
            LineRenderer lr = CreateRibbonLine(name, parent, mat, sortingOrder, ReticleSegments);
            lr.useWorldSpace = false;
            lr.loop = true;
            lr.startWidth = width;
            lr.endWidth = width;

            Vector3[] pts = new Vector3[ReticleSegments];
            for (int i = 0; i < ReticleSegments; i++)
            {
                float angle = (i / (float)ReticleSegments) * Mathf.PI * 2f;
                pts[i] = new Vector3(Mathf.Cos(angle) * radius, 0f, Mathf.Sin(angle) * radius);
            }
            lr.SetPositions(pts);
            return lr;
        }

        private static GameObject CreateMarkerPrimitive(PrimitiveType type, string name, Transform parent, Material mat)
        {
            GameObject go = GameObject.CreatePrimitive(type);
            go.name = name;
            SafeDestroy(go.GetComponent<Collider>());
            go.transform.SetParent(parent, false);
            Renderer r = go.GetComponent<Renderer>();
            if (r != null)
            {
                if (mat != null) r.sharedMaterial = mat;
                r.shadowCastingMode = ShadowCastingMode.Off;
                r.receiveShadows = false;
            }
            return go;
        }

        private static Mesh BuildChevronMesh()
        {
            Mesh mesh = new Mesh { name = "TargetingChevronArrowhead" };

            Vector3 top = new Vector3(0f, 0.055f, 0.04f);
            Vector3 bottom = new Vector3(0f, -0.035f, 0.04f);
            Vector3 nose = new Vector3(0f, 0f, 0.36f);
            Vector3 left = new Vector3(-0.24f, 0f, -0.18f);
            Vector3 right = new Vector3(0.24f, 0f, -0.18f);
            Vector3 tail = new Vector3(0f, 0f, -0.06f);

            mesh.vertices = new[] { top, bottom, nose, left, right, tail };
            mesh.triangles = new[]
            {
                // Top 4 faces (+Y outward normals in Unity left-handed coords)
                0, 3, 2,
                0, 2, 4,
                0, 5, 3,
                0, 4, 5,
                // Bottom 4 faces (-Y outward normals)
                1, 2, 3,
                1, 4, 2,
                1, 3, 5,
                1, 5, 4
            };
            mesh.RecalculateNormals();
            mesh.RecalculateBounds();
            return mesh;
        }
    }
}
