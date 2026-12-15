using System.Collections.Generic;
using ArcaneTavern.Cards;
using ArcaneTavern.Net;
using UnityEngine;
using UnityEngine.Rendering;

namespace ArcaneTavern.VFX
{
    /// <summary>
    /// Renders high-contrast 3D Bezier combat ribbons with dark outlines, animated directional pulse beads,
    /// endpoint markers, and midpoint clash diamonds between attackers and blockers (or enemy hero).
    /// </summary>
    public class CombatLinksOverlay3D : MonoBehaviour
    {
        private const int CurvePoints = 20;
        private const int BeadsPerLink = 4;

        private static readonly Color[] PairPalette =
        {
            new Color(1.00f, 0.78f, 0.14f, 1f), // #1 Gold-Amber
            new Color(0.14f, 0.84f, 1.00f, 1f), // #2 Electric Cyan
            new Color(0.96f, 0.34f, 0.92f, 1f), // #3 Vivid Magenta
            new Color(0.22f, 0.96f, 0.52f, 1f), // #4 Bright Emerald
            new Color(1.00f, 0.48f, 0.14f, 1f), // #5 Flame Orange
            new Color(0.68f, 0.54f, 1.00f, 1f), // #6 Violet
        };

        private sealed class LinkVisual
        {
            public GameObject Root;
            public LineRenderer OutlineLine;
            public RuneTrail Trail;
            public LineRenderer CoreLine;
            public Material CoreMatInstance;
            public GameObject ClashDiamond;
            public Renderer ClashRenderer;
            public GameObject StartMarker;
            public Renderer StartRenderer;
            public GameObject EndMarker;
            public Renderer EndRenderer;
            public readonly GameObject[] Beads = new GameObject[BeadsPerLink];
            public readonly Renderer[] BeadRenderers = new Renderer[BeadsPerLink];
        }

        [SerializeField] private Material beadMat;

        private readonly List<LinkVisual> _pool = new List<LinkVisual>();
        private readonly Vector3[] _curvePositions = new Vector3[CurvePoints];
        private readonly Vector3[] _outlinePositions = new Vector3[CurvePoints];

        private Material _outlineMat;
        private Material _coreMat;
        private Material _solidMarkerMat;
        private MaterialPropertyBlock _propBlock;
        private static readonly int BaseColorId = Shader.PropertyToID("_BaseColor");

        public static Color GetPairColor(int oneBasedPairNumber)
        {
            if (oneBasedPairNumber <= 0) return new Color(1.0f, 0.30f, 0.24f, 1f);
            return PairPalette[(oneBasedPairNumber - 1) % PairPalette.Length];
        }

        public void Configure(Material additiveBeadMat)
        {
            beadMat = additiveBeadMat;
            _propBlock = new MaterialPropertyBlock();
        }

        private void OnDestroy()
        {
            for (int i = 0; i < _pool.Count; i++)
            {
                if (_pool[i]?.CoreMatInstance != null) Destroy(_pool[i].CoreMatInstance);
            }
            if (_outlineMat != null) Destroy(_outlineMat);
            if (_coreMat != null) Destroy(_coreMat);
            if (_solidMarkerMat != null) Destroy(_solidMarkerMat);
        }

        private void EnsureMaterials()
        {
            if (_propBlock == null)
                _propBlock = new MaterialPropertyBlock();

            if (_outlineMat == null)
                _outlineMat = CreateTransparentUnlitMaterial(new Color(0.03f, 0.04f, 0.07f, 0.88f), (int)RenderQueue.Transparent + 10);

            if (_coreMat == null)
                _coreMat = CreateTransparentUnlitMaterial(Color.white, (int)RenderQueue.Transparent + 12);

            if (_solidMarkerMat == null)
                _solidMarkerMat = CreateTransparentUnlitMaterial(Color.white, (int)RenderQueue.Transparent + 13);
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

        public void SyncCombat(
            ServerCombatState combat,
            IReadOnlyDictionary<string, BoardCard3DView> boardByInstanceId,
            Vector3 opponentHeroPos,
            Vector3 playerHeroPos,
            IReadOnlyDictionary<string, BoardCard3DView> dyingByInstanceId = null,
            bool defendingPlayerChoosingBlockers = false,
            bool activelyAimingBlocker = false)
        {
            EnsureMaterials();

            if (combat == null || combat.attackers == null || combat.attackers.Count == 0 || boardByInstanceId == null)
            {
                HideAll(0);
                return;
            }

            int used = 0;
            bool enemyAttacking = combat.attackingPlayer == "ai";
            Vector3 heroDest = enemyAttacking ? playerHeroPos : opponentHeroPos;

            for (int a = 0; a < combat.attackers.Count; a++)
            {
                string attackerId = combat.attackers[a];
                if (!TryResolveView(attackerId, boardByInstanceId, dyingByInstanceId, out BoardCard3DView attackerView))
                    continue;

                int pairNum = a + 1;
                Color pairCol = GetPairColor(pairNum);
                Vector3 attPos = attackerView.RestPosition + Vector3.up * 0.24f;

                List<string> blockerIds = null;
                combat.blockers?.TryGetValue(attackerId, out blockerIds);

                if (blockerIds != null && blockerIds.Count > 0)
                {
                    for (int b = 0; b < blockerIds.Count; b++)
                    {
                        if (!TryResolveView(blockerIds[b], boardByInstanceId, dyingByInstanceId, out BoardCard3DView blockerView))
                            continue;

                        // Draw directional link FROM blocker -> attacker so defender's intercept path reads clearly
                        Vector3 blkPos = blockerView.RestPosition + Vector3.up * 0.24f;
                        DrawLink(used++, blkPos, attPos, pairCol, isBlockedPair: true, arcHeight: 0.72f, alphaScale: 1f, widthScale: 1f);
                    }
                }
                else
                {
                    // Bold crimson arc from unblocked attacker -> enemy Hero (softened while defender picks blockers)
                    Color crimson = new Color(1.0f, 0.24f, 0.20f, 1f);
                    float unblockedAlpha = defendingPlayerChoosingBlockers ? (activelyAimingBlocker ? 0.26f : 0.48f) : 1f;
                    float unblockedWidth = defendingPlayerChoosingBlockers ? 0.65f : 1f;
                    DrawLink(used++, attPos, heroDest, crimson, isBlockedPair: false, arcHeight: 0.88f, alphaScale: unblockedAlpha, widthScale: unblockedWidth);
                }
            }

            HideAll(used);
        }

        private static bool TryResolveView(
            string id,
            IReadOnlyDictionary<string, BoardCard3DView> live,
            IReadOnlyDictionary<string, BoardCard3DView> dying,
            out BoardCard3DView view)
        {
            if (!string.IsNullOrEmpty(id))
            {
                if (live != null && live.TryGetValue(id, out view) && view != null) return true;
                if (dying != null && dying.TryGetValue(id, out view) && view != null) return true;
            }
            view = null;
            return false;
        }

        private void DrawLink(int poolIndex, Vector3 p0, Vector3 p2, Color tint, bool isBlockedPair, float arcHeight, float alphaScale = 1f, float widthScale = 1f)
        {
            LinkVisual link = GetOrCreateLink(poolIndex);
            link.Root.SetActive(true);
            if (link.Trail && link.Trail.IsReady)
            {
                link.Trail.Set(p0, p2, isBlockedPair ? RuneTrail.Kind.Block : RuneTrail.Kind.Attack,
                    arcHeight, true, alphaScale, widthScale);
                return;
            }


            Vector3 p1 = (p0 + p2) * 0.5f + Vector3.up * arcHeight;
            for (int i = 0; i < CurvePoints; i++)
            {
                float t = i / (float)(CurvePoints - 1);
                float inv = 1f - t;
                Vector3 pt = inv * inv * p0 + 2f * inv * t * p1 + t * t * p2;
                _curvePositions[i] = pt;
                _outlinePositions[i] = pt - Vector3.up * 0.015f;
            }

            float outlineWidth = (isBlockedPair ? 0.185f : 0.175f) * widthScale;
            float coreWidth = (isBlockedPair ? 0.105f : 0.095f) * widthScale;

            Color outlineCol = new Color(0.03f, 0.04f, 0.07f, 0.92f * alphaScale);
            link.OutlineLine.startWidth = outlineWidth;
            link.OutlineLine.endWidth = outlineWidth * 0.88f;
            link.OutlineLine.startColor = outlineCol;
            link.OutlineLine.endColor = outlineCol;
            link.OutlineLine.SetPositions(_outlinePositions);

            Color coreCol = Color.Lerp(tint, Color.white, 0.15f);
            coreCol.a = 0.98f * alphaScale;
            if (link.CoreMatInstance != null)
                link.CoreMatInstance.SetColor(BaseColorId, coreCol);
            link.CoreLine.startWidth = coreWidth;
            link.CoreLine.endWidth = coreWidth * 0.92f;
            link.CoreLine.startColor = coreCol;
            link.CoreLine.endColor = coreCol;
            link.CoreLine.SetPositions(_curvePositions);

            // Animated directional pulse beads moving from p0 -> p2
            float speed = isBlockedPair ? 0.72f : 0.85f;
            float baseOffset = (Time.time * speed) % 1f;
            Color beadCol = Color.Lerp(tint, Color.white, 0.35f);
            beadCol.a *= alphaScale;
            for (int b = 0; b < BeadsPerLink; b++)
            {
                float t = (baseOffset + b / (float)BeadsPerLink) % 1f;
                float inv = 1f - t;
                Vector3 beadPos = inv * inv * p0 + 2f * inv * t * p1 + t * t * p2 + Vector3.up * 0.02f;
                link.Beads[b].transform.position = beadPos;
                float s = Mathf.Lerp(0.11f, 0.16f, Mathf.Sin(t * Mathf.PI)) * Mathf.Lerp(0.75f, 1f, widthScale);
                link.Beads[b].transform.localScale = Vector3.one * s;

                _propBlock.SetColor(BaseColorId, beadCol);
                link.BeadRenderers[b].SetPropertyBlock(_propBlock);
            }

            // Midpoint Clash Diamond (pulsing at apex of blocked arcs)
            float pulse = 1.0f + 0.14f * Mathf.Sin(Time.time * 6.5f);
            Vector3 apex = 0.25f * p0 + 0.5f * p1 + 0.25f * p2 + Vector3.up * 0.04f;
            link.ClashDiamond.SetActive(isBlockedPair);
            if (isBlockedPair)
            {
                link.ClashDiamond.transform.position = apex;
                link.ClashDiamond.transform.rotation = Quaternion.Euler(45f, Time.time * 85f, 45f);
                link.ClashDiamond.transform.localScale = Vector3.one * (0.20f * pulse);
                _propBlock.SetColor(BaseColorId, Color.Lerp(tint, Color.white, 0.25f));
                link.ClashRenderer.SetPropertyBlock(_propBlock);
            }

            // Endpoints (Start Anchor & Target Impact Disc)
            Color startCol = tint;
            startCol.a *= alphaScale;
            link.StartMarker.transform.position = p0;
            link.StartMarker.transform.localScale = new Vector3(0.22f * widthScale, 0.04f, 0.22f * widthScale);
            _propBlock.SetColor(BaseColorId, startCol);
            link.StartRenderer.SetPropertyBlock(_propBlock);

            Color endCol = Color.Lerp(tint, Color.white, 0.25f);
            endCol.a *= alphaScale;
            link.EndMarker.transform.position = p2 + Vector3.up * 0.02f;
            link.EndMarker.transform.localScale = new Vector3(0.28f * pulse * widthScale, 0.05f, 0.28f * pulse * widthScale);
            _propBlock.SetColor(BaseColorId, endCol);
            link.EndRenderer.SetPropertyBlock(_propBlock);
        }

        private LinkVisual GetOrCreateLink(int idx)
        {
            while (_pool.Count <= idx)
            {
                int linkId = _pool.Count;
                GameObject root = new GameObject($"CombatLink_{linkId}");
                root.transform.SetParent(transform, false);

                LineRenderer outline = CreateLineChild("OutlineRibbon", root.transform, _outlineMat, 1);
                Material coreMatInst = new Material(_coreMat);
                LineRenderer core = CreateLineChild("CoreRibbon", root.transform, coreMatInst, 2);

                GameObject diamond = CreateMarkerPrimitive(PrimitiveType.Cube, "ClashDiamond", root.transform, _solidMarkerMat);
                GameObject startM = CreateMarkerPrimitive(PrimitiveType.Cylinder, "StartMarker", root.transform, _solidMarkerMat);
                GameObject endM = CreateMarkerPrimitive(PrimitiveType.Cylinder, "EndMarker", root.transform, _solidMarkerMat);

                var lv = new LinkVisual
                {
                    Root = root,
                    OutlineLine = outline,
                    CoreLine = core,
                    CoreMatInstance = coreMatInst,
                    ClashDiamond = diamond,
                    ClashRenderer = diamond.GetComponent<Renderer>(),
                    StartMarker = startM,
                    StartRenderer = startM.GetComponent<Renderer>(),
                    EndMarker = endM,
                    EndRenderer = endM.GetComponent<Renderer>(),
                };

                Material beadMaterial = beadMat != null ? beadMat : _solidMarkerMat;
                lv.Trail = RuneTrail.Create(root.transform, false);
                for (int b = 0; b < BeadsPerLink; b++)
                {
                    GameObject bead = CreateMarkerPrimitive(PrimitiveType.Sphere, $"PulseBead_{b}", root.transform, beadMaterial);
                    lv.Beads[b] = bead;
                    lv.BeadRenderers[b] = bead.GetComponent<Renderer>();
                }

                root.SetActive(false);
                if (lv.Trail.IsReady)
                {
                    outline.enabled = core.enabled = false;
                    diamond.SetActive(false);
                    startM.SetActive(false);
                    endM.SetActive(false);
                    foreach (var bead in lv.Beads) bead.SetActive(false);
                }

                _pool.Add(lv);
            }
            return _pool[idx];
        }

        private static LineRenderer CreateLineChild(string name, Transform parent, Material mat, int sortingOrder)
        {
            GameObject go = new GameObject(name);
            go.transform.SetParent(parent, false);
            LineRenderer lr = go.AddComponent<LineRenderer>();
            lr.useWorldSpace = true;
            lr.positionCount = CurvePoints;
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

        private static GameObject CreateMarkerPrimitive(PrimitiveType type, string name, Transform parent, Material mat)
        {
            GameObject go = GameObject.CreatePrimitive(type);
            go.name = name;
            Collider col = go.GetComponent<Collider>();
            if (col != null)
            {
                if (Application.isPlaying) Destroy(col);
                else DestroyImmediate(col);
            }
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

        private void HideAll(int fromIndex)
        {
            for (int i = fromIndex; i < _pool.Count; i++)
            {
                if (_pool[i]?.Root != null && _pool[i].Root.activeSelf)
                    _pool[i].Root.SetActive(false);
            }
        }
    }
}
