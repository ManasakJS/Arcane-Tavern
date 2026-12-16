using System.Collections.Generic;
using System.IO;
using ArcaneTavern.Cards;
using UnityEditor;
using UnityEngine;
using UnityEngine.Rendering;

namespace ArcaneTavern.Editor
{
    /// <summary>
    /// Procedural 6-layer 3D Mesh, Texture & Prefab Builder for "LoRStyleCardFrame".
    /// Builds physically separated layers so each element has its own material & finish:
    /// 01_BasePlate_Obsidian -> 02_ArtWindow (crisp matte art, no foil wash) ->
    /// 03_InnerBevelLiner (dark recessed lip) -> 04_OuterMetalFrame (brushed forged metal + sheen) ->
    /// 05_CornerCaps (raised forged corner brackets) -> 06_StatsAnchors.
    /// </summary>
    public static class LoRStyleCardFrameBuilder
    {
        private const string MeshDir = "Assets/Art/Meshes";
        private const string MatDir = "Assets/Art/Materials";
        private const string TexDir = "Assets/Art/Textures";
        private const string PrefabDir = "Assets/Resources/Prefabs";

        public const string BasePlateMeshAssetPath = MeshDir + "/LoRCard_01_BasePlate.asset";
        public const string InnerLinerMeshAssetPath = MeshDir + "/LoRCard_03_InnerLiner.asset";
        public const string OuterFrameMeshAssetPath = MeshDir + "/LoRCard_04_OuterMetalFrame.asset";
        public const string CornerCapsMeshAssetPath = MeshDir + "/LoRCard_05_CornerCaps.asset";

        public const string BrushedAlbedoTexPath = TexDir + "/CardFrame_BrushedMetal_Albedo.png";
        public const string BrushedNormalTexPath = TexDir + "/CardFrame_BrushedMetal_Normal.png";
        public const string ObsidianNormalTexPath = TexDir + "/CardBase_Obsidian_Normal.png";

        public const string BaseObsidianMatPath = MatDir + "/M_LoRCard_01_BaseObsidian.mat";
        public const string InnerLinerMatPath = MatDir + "/M_LoRCard_03_InnerLiner.mat";
        public const string OuterMetalMatPath = MatDir + "/M_LoRCard_04_OuterMetalFrame.mat";
        public const string CornerCapsMatPath = MatDir + "/M_LoRCard_05_CornerCaps.mat";

        public const string PrefabAssetPath = PrefabDir + "/LoRStyleCardFrame.prefab";

        [MenuItem("Arcane Tavern/Build LoR Style Card Frame Prefab")]
        public static void BuildPrefabMenu()
        {
            BuildPrefab();
        }

        public static GameObject BuildPrefab(
            float width = 1.0f,
            float height = 1.4f,
            float thickness = 0.082f,
            float borderWidth = 0.068f,
            float bevelInset = 0.020f)
        {
            EnsureDir(MeshDir);
            EnsureDir(MatDir);
            EnsureDir(TexDir);
            EnsureDir(PrefabDir);

            // 1. Generate & import seamless brushed metal + obsidian textures
            Texture2D brushedAlbedo = GenerateBrushedMetalAlbedoTexture(BrushedAlbedoTexPath, 256);
            Texture2D brushedNormal = GenerateBrushedMetalNormalTexture(BrushedNormalTexPath, 256);
            Texture2D obsidianNormal = GenerateObsidianGrainNormalTexture(ObsidianNormalTexPath, 256);

            // 2. Generate & save 4 separate 3D layer meshes
            Mesh basePlateMesh = CreateBasePlateMesh(width, height, baseHeight: 0.044f, bevelInset: bevelInset);
            SaveOrReplaceMeshAsset(basePlateMesh, BasePlateMeshAssetPath);

            Mesh innerLinerMesh = CreateInnerLinerMesh(width, height, borderWidth, yBottom: 0.044f, yTop: 0.066f);
            SaveOrReplaceMeshAsset(innerLinerMesh, InnerLinerMeshAssetPath);

            Mesh outerFrameMesh = CreateOuterMetalFrameMesh(width, height, thickness, borderWidth, bevelInset);
            SaveOrReplaceMeshAsset(outerFrameMesh, OuterFrameMeshAssetPath);

            Mesh cornerCapsMesh = CreateCornerCapsMesh(width, height, thickness, borderWidth);
            SaveOrReplaceMeshAsset(cornerCapsMesh, CornerCapsMeshAssetPath);

            Mesh savedBasePlate = AssetDatabase.LoadAssetAtPath<Mesh>(BasePlateMeshAssetPath);
            Mesh savedInnerLiner = AssetDatabase.LoadAssetAtPath<Mesh>(InnerLinerMeshAssetPath);
            Mesh savedOuterFrame = AssetDatabase.LoadAssetAtPath<Mesh>(OuterFrameMeshAssetPath);
            Mesh savedCornerCaps = AssetDatabase.LoadAssetAtPath<Mesh>(CornerCapsMeshAssetPath);

            // 3. Create dedicated per-layer Materials
            Material baseObsidianMat = GetOrCreateUrpLitMaterial(
                BaseObsidianMatPath,
                new Color(0.085f, 0.092f, 0.125f, 1f),
                metallic: 0.16f,
                smoothness: 0.30f,
                normalMap: obsidianNormal,
                bumpScale: 0.45f,
                uvTiling: new Vector2(2f, 2.8f));

            Material innerLinerMat = GetOrCreateUrpLitMaterial(
                InnerLinerMatPath,
                new Color(0.045f, 0.050f, 0.072f, 1f),
                metallic: 0.35f,
                smoothness: 0.42f);

            Material outerMetalMat = GetOrCreateFrameMetalMaterial(
                OuterMetalMatPath,
                new Color(0.86f, 0.89f, 0.94f, 1f),
                brushedAlbedo,
                brushedNormal,
                bumpScale: 1.15f,
                metallic: 0.92f,
                smoothness: 0.80f,
                sheenColor: new Color(1.0f, 0.98f, 0.93f, 1f),
                sheenStrength: 0.62f,
                rimGloss: 0.42f);

            Material cornerCapsMat = GetOrCreateFrameMetalMaterial(
                CornerCapsMatPath,
                new Color(0.94f, 0.96f, 1.0f, 1f),
                brushedAlbedo,
                brushedNormal,
                bumpScale: 1.0f,
                metallic: 0.94f,
                smoothness: 0.84f,
                sheenColor: new Color(1.0f, 0.99f, 0.94f, 1f),
                sheenStrength: 0.78f,
                rimGloss: 0.52f);

            // 4. Assemble exact 6-Layer Prefab Hierarchy
            GameObject root = new GameObject("CardEntity_Root");
            BoardCardFitter fitter = root.AddComponent<BoardCardFitter>();

            // Layer 01: Matte Obsidian Base Plate
            GameObject baseGo = CreateMeshLayer(
                "01_BasePlate_Obsidian",
                root.transform,
                savedBasePlate,
                baseObsidianMat,
                ShadowCastingMode.On,
                receiveShadows: true);

            // Layer 02: Crisp Art Window (no foil wash, receives real shadow from upper bevel/frame)
            GameObject artGo = GameObject.CreatePrimitive(PrimitiveType.Quad);
            artGo.name = "02_ArtWindow";
            Object.DestroyImmediate(artGo.GetComponent<Collider>());
            artGo.transform.SetParent(root.transform, false);
            float artY = 0.049f;
            float artW = width - borderWidth * 2f + 0.014f;
            float artH = height - borderWidth * 2f + 0.014f;
            artGo.transform.localPosition = new Vector3(0f, artY, 0f);
            artGo.transform.localRotation = Quaternion.Euler(90f, 0f, 0f);
            artGo.transform.localScale = new Vector3(artW, artH, 1f);
            MeshRenderer artMr = artGo.GetComponent<MeshRenderer>();
            artMr.shadowCastingMode = ShadowCastingMode.Off;
            artMr.receiveShadows = true;

            // Layer 03: Recessed Dark Inner Bevel Liner
            GameObject linerGo = CreateMeshLayer(
                "03_InnerBevelLiner",
                root.transform,
                savedInnerLiner,
                innerLinerMat,
                ShadowCastingMode.On,
                receiveShadows: true);

            // Layer 04: Sculpted 45-deg Brushed Forged Metal Outer Frame
            GameObject outerFrameGo = CreateMeshLayer(
                "04_OuterMetalFrame",
                root.transform,
                savedOuterFrame,
                outerMetalMat,
                ShadowCastingMode.On,
                receiveShadows: true);

            // Layer 05: Raised Sculpted Metallic Corner Caps
            GameObject cornerCapsGo = CreateMeshLayer(
                "05_CornerCaps",
                root.transform,
                savedCornerCaps,
                cornerCapsMat,
                ShadowCastingMode.On,
                receiveShadows: true);

            // Layer 06: Protruding Attack / Health Stat Anchors
            GameObject anchorsGo = new GameObject("06_StatsAnchors");
            anchorsGo.transform.SetParent(root.transform, false);

            GameObject atkSocket = new GameObject("Attack_Socket");
            atkSocket.transform.SetParent(anchorsGo.transform, false);
            atkSocket.transform.localPosition = new Vector3(-width * 0.44f, thickness + 0.018f, -height * 0.44f);

            GameObject hpSocket = new GameObject("Health_Socket");
            hpSocket.transform.SetParent(anchorsGo.transform, false);
            hpSocket.transform.localPosition = new Vector3(width * 0.44f, thickness + 0.018f, -height * 0.44f);

            fitter.Configure(
                frameMesh: outerFrameGo.transform,
                artQuad: artGo.transform,
                backMesh: baseGo.transform,
                statsAnchors: anchorsGo.transform,
                innerLiner: linerGo.transform,
                cornerCaps: cornerCapsGo.transform);

            GameObject prefab = PrefabUtility.SaveAsPrefabAsset(root, PrefabAssetPath);
            Object.DestroyImmediate(root);
            AssetDatabase.SaveAssets();
            AssetDatabase.Refresh();

            Debug.Log($"[LoRStyleCardFrameBuilder] Built 6-layer metallic prefab at {PrefabAssetPath} " +
                      $"(Base={savedBasePlate.vertexCount}v, Liner={savedInnerLiner.vertexCount}v, " +
                      $"Outer={savedOuterFrame.vertexCount}v, Caps={savedCornerCaps.vertexCount}v).");
            return prefab;
        }

        private static GameObject CreateMeshLayer(
            string name,
            Transform parent,
            Mesh mesh,
            Material mat,
            ShadowCastingMode shadowCasting,
            bool receiveShadows)
        {
            GameObject go = new GameObject(name);
            go.transform.SetParent(parent, false);
            MeshFilter mf = go.AddComponent<MeshFilter>();
            mf.sharedMesh = mesh;
            MeshRenderer mr = go.AddComponent<MeshRenderer>();
            mr.sharedMaterial = mat;
            mr.shadowCastingMode = shadowCasting;
            mr.receiveShadows = receiveShadows;
            return go;
        }

        /// <summary>
        /// Layer 01: Solid matte obsidian base plate (y = 0 .. baseHeight) with bottom chamfer.
        /// </summary>
        public static Mesh CreateBasePlateMesh(float width, float height, float baseHeight, float bevelInset)
        {
            float hw = width * 0.5f;
            float hh = height * 0.5f;

            Vector3[] rBottom = MakeRectRing(hw - bevelInset * 0.55f, hh - bevelInset * 0.55f, 0f);
            Vector3[] rMid = MakeRectRing(hw - 0.004f, hh - 0.004f, baseHeight * 0.42f);
            Vector3[] rTop = MakeRectRing(hw - 0.008f, hh - 0.008f, baseHeight);

            var verts = new List<Vector3>(96);
            var uvs = new List<Vector2>(96);
            var tris = new List<int>(144);

            AddRingStrip(verts, uvs, tris, rBottom, rMid, width, height);
            AddRingStrip(verts, uvs, tris, rMid, rTop, width, height);
            AddQuad(verts, uvs, tris, rTop[0], rTop[1], rTop[2], rTop[3], width, height);
            AddQuad(verts, uvs, tris, rBottom[3], rBottom[2], rBottom[1], rBottom[0], width, height);

            return FinalizeMesh("LoRCard_01_BasePlate", verts, uvs, tris);
        }

        /// <summary>
        /// Layer 03: Hollow dark inner bevel liner framing the artwork perimeter cleanly.
        /// </summary>
        public static Mesh CreateInnerLinerMesh(float width, float height, float borderWidth, float yBottom, float yTop)
        {
            float hw = width * 0.5f;
            float hh = height * 0.5f;

            float innerX = hw - borderWidth;
            float innerZ = hh - borderWidth;
            float outerX = innerX + 0.026f;
            float outerZ = innerZ + 0.026f;

            Vector3[] rOutBot = MakeRectRing(outerX, outerZ, yBottom);
            Vector3[] rOutTop = MakeRectRing(outerX, outerZ, yTop);
            Vector3[] rInTop = MakeRectRing(innerX + 0.011f, innerZ + 0.011f, yTop);
            Vector3[] rInLip = MakeRectRing(innerX, innerZ, yBottom + 0.003f);

            var verts = new List<Vector3>(128);
            var uvs = new List<Vector2>(128);
            var tris = new List<int>(192);

            AddRingStrip(verts, uvs, tris, rOutBot, rOutTop, width, height);
            AddRingStrip(verts, uvs, tris, rOutTop, rInTop, width, height);
            AddRingStrip(verts, uvs, tris, rInTop, rInLip, width, height);
            AddRingStrip(verts, uvs, tris, rInLip, rOutBot, width, height);

            return FinalizeMesh("LoRCard_03_InnerLiner", verts, uvs, tris);
        }

        /// <summary>
        /// Layer 04: Hollow sculpted 45-deg chamfered metallic outer frame (open center window, no center floor).
        /// </summary>
        public static Mesh CreateOuterMetalFrameMesh(
            float width,
            float height,
            float thickness,
            float borderWidth,
            float bevelInset)
        {
            float hw = width * 0.5f;
            float hh = height * 0.5f;

            Vector3[] rBottomOuter = MakeRectRing(hw - bevelInset * 0.25f, hh - bevelInset * 0.25f, 0.036f);
            Vector3[] rMidOuter = MakeRectRing(hw, hh, 0.058f);
            Vector3[] rTopOuter = MakeRectRing(hw - bevelInset, hh - bevelInset, thickness);
            Vector3[] rTopInner = MakeRectRing(hw - borderWidth + bevelInset * 0.65f, hh - borderWidth + bevelInset * 0.65f, thickness);
            Vector3[] rInnerLip = MakeRectRing(hw - borderWidth + 0.010f, hh - borderWidth + 0.010f, 0.064f);
            Vector3[] rBottomInner = MakeRectRing(hw - borderWidth + 0.020f, hh - borderWidth + 0.020f, 0.040f);

            var verts = new List<Vector3>(192);
            var uvs = new List<Vector2>(192);
            var tris = new List<int>(288);

            AddRingStrip(verts, uvs, tris, rBottomOuter, rMidOuter, width, height);
            AddRingStrip(verts, uvs, tris, rMidOuter, rTopOuter, width, height);
            AddRingStrip(verts, uvs, tris, rTopOuter, rTopInner, width, height);
            AddRingStrip(verts, uvs, tris, rTopInner, rInnerLip, width, height);
            AddRingStrip(verts, uvs, tris, rInnerLip, rBottomInner, width, height);
            AddRingStrip(verts, uvs, tris, rBottomInner, rBottomOuter, width, height);

            return FinalizeMesh("LoRCard_04_OuterMetalFrame", verts, uvs, tris);
        }

        /// <summary>
        /// Layer 05: Four raised chamfered metallic L-corner ornament caps sitting cleanly over the outer corners.
        /// </summary>
        public static Mesh CreateCornerCapsMesh(float width, float height, float thickness, float borderWidth)
        {
            float hw = width * 0.5f;
            float hh = height * 0.5f;

            float rimSpan = borderWidth * 0.86f;
            float armLength = 0.165f;
            float yBot = thickness - 0.010f;
            float yTop = thickness + 0.008f;
            float bevel = 0.008f;

            var verts = new List<Vector3>(384);
            var uvs = new List<Vector2>(384);
            var tris = new List<int>(576);

            for (int sx = -1; sx <= 1; sx += 2)
            {
                for (int sz = -1; sz <= 1; sz += 2)
                {
                    float outX = sx * (hw + 0.004f);
                    float inRimX = sx * (hw - rimSpan);
                    float wingEndX = sx * (hw - armLength);

                    float outZ = sz * (hh + 0.004f);
                    float inRimZ = sz * (hh - rimSpan);
                    float wingEndZ = sz * (hh - armLength);

                    // Horizontal L-arm (includes corner hub)
                    AddBeveledPrism(
                        verts, uvs, tris,
                        Mathf.Min(outX, wingEndX), Mathf.Max(outX, wingEndX),
                        Mathf.Min(outZ, inRimZ), Mathf.Max(outZ, inRimZ),
                        yBot, yTop, bevel, width, height);

                    // Vertical L-arm (starts neatly inside inRimZ so there is zero coplanar overlap)
                    AddBeveledPrism(
                        verts, uvs, tris,
                        Mathf.Min(outX, inRimX), Mathf.Max(outX, inRimX),
                        Mathf.Min(inRimZ, wingEndZ), Mathf.Max(inRimZ, wingEndZ),
                        yBot, yTop, bevel, width, height);
                }
            }

            return FinalizeMesh("LoRCard_05_CornerCaps", verts, uvs, tris);
        }

        private static void AddBeveledPrism(
            List<Vector3> verts,
            List<Vector2> uvs,
            List<int> tris,
            float minX,
            float maxX,
            float minZ,
            float maxZ,
            float yBot,
            float yTop,
            float bevel,
            float totalW,
            float totalH)
        {
            Vector3[] bot =
            {
                new Vector3(minX, yBot, minZ),
                new Vector3(minX, yBot, maxZ),
                new Vector3(maxX, yBot, maxZ),
                new Vector3(maxX, yBot, minZ),
            };
            float yMid = Mathf.Lerp(yBot, yTop, 0.55f);
            Vector3[] mid =
            {
                new Vector3(minX - bevel * 0.25f, yMid, minZ - bevel * 0.25f),
                new Vector3(minX - bevel * 0.25f, yMid, maxZ + bevel * 0.25f),
                new Vector3(maxX + bevel * 0.25f, yMid, maxZ + bevel * 0.25f),
                new Vector3(maxX + bevel * 0.25f, yMid, minZ - bevel * 0.25f),
            };
            Vector3[] top =
            {
                new Vector3(minX + bevel, yTop, minZ + bevel),
                new Vector3(minX + bevel, yTop, maxZ - bevel),
                new Vector3(maxX - bevel, yTop, maxZ - bevel),
                new Vector3(maxX - bevel, yTop, minZ + bevel),
            };

            AddRingStrip(verts, uvs, tris, bot, mid, totalW, totalH);
            AddRingStrip(verts, uvs, tris, mid, top, totalW, totalH);
            AddQuad(verts, uvs, tris, top[0], top[1], top[2], top[3], totalW, totalH);
            AddQuad(verts, uvs, tris, bot[3], bot[2], bot[1], bot[0], totalW, totalH);
        }

        private static Mesh FinalizeMesh(string meshName, List<Vector3> verts, List<Vector2> uvs, List<int> tris)
        {
            Mesh mesh = new Mesh { name = meshName };
            mesh.SetVertices(verts);
            mesh.SetUVs(0, uvs);
            mesh.SetTriangles(tris, 0);
            mesh.RecalculateNormals();
            mesh.RecalculateTangents();
            mesh.RecalculateBounds();
            return mesh;
        }

        private static Vector3[] MakeRectRing(float halfX, float halfZ, float y)
        {
            return new[]
            {
                new Vector3(-halfX, y, -halfZ),
                new Vector3(-halfX, y,  halfZ),
                new Vector3( halfX, y,  halfZ),
                new Vector3( halfX, y, -halfZ),
            };
        }

        private static void AddRingStrip(
            List<Vector3> verts,
            List<Vector2> uvs,
            List<int> tris,
            Vector3[] ringA,
            Vector3[] ringB,
            float w,
            float h)
        {
            for (int i = 0; i < 4; i++)
            {
                int next = (i + 1) % 4;
                AddQuad(verts, uvs, tris, ringA[i], ringA[next], ringB[next], ringB[i], w, h);
            }
        }

        private static void AddQuad(
            List<Vector3> verts,
            List<Vector2> uvs,
            List<int> tris,
            Vector3 a,
            Vector3 b,
            Vector3 c,
            Vector3 d,
            float w,
            float h)
        {
            int idx = verts.Count;
            verts.Add(a);
            verts.Add(b);
            verts.Add(c);
            verts.Add(d);

            uvs.Add(new Vector2(a.x / w + 0.5f, a.z / h + 0.5f));
            uvs.Add(new Vector2(b.x / w + 0.5f, b.z / h + 0.5f));
            uvs.Add(new Vector2(c.x / w + 0.5f, c.z / h + 0.5f));
            uvs.Add(new Vector2(d.x / w + 0.5f, d.z / h + 0.5f));

            tris.Add(idx);
            tris.Add(idx + 1);
            tris.Add(idx + 2);
            tris.Add(idx);
            tris.Add(idx + 2);
            tris.Add(idx + 3);
        }

        private static float EvalBrushedHeight(int ix, int iy, int size)
        {
            int wx = ((ix % size) + size) % size;
            int wy = ((iy % size) + size) % size;

            // Seamless horizontal + slight diagonal brushed metal striations
            float u = (float)wx / size;
            float v = (float)wy / size;

            float rowSeed = Mathf.Sin(wy * 0.73f) * 0.5f + Mathf.Cos(wy * 2.11f) * 0.35f + Mathf.Sin(wy * 4.87f) * 0.15f;
            float rowBand = Mathf.Sin((v + 0.08f * u) * Mathf.PI * 64f + rowSeed * 3.2f) * 0.34f;
            float fineStreak = Mathf.Sin(v * Mathf.PI * 192f + Mathf.Sin(u * Mathf.PI * 2f) * 1.6f) * 0.24f;
            float microHash = Mathf.Abs(Mathf.Sin(wx * 12.9898f + wy * 78.233f) * 43758.5453f) % 1.0f;
            float macroWave = Mathf.Sin(u * Mathf.PI * 4f + v * Mathf.PI * 2f) * 0.10f;

            return Mathf.Clamp01(0.5f + rowBand * 0.42f + fineStreak * 0.35f + (microHash - 0.5f) * 0.14f + macroWave);
        }

        private static Texture2D GenerateBrushedMetalAlbedoTexture(string assetPath, int size)
        {
            Texture2D tex = new Texture2D(size, size, TextureFormat.RGBA32, false);
            Color32[] pixels = new Color32[size * size];

            for (int y = 0; y < size; y++)
            {
                for (int x = 0; x < size; x++)
                {
                    float h = EvalBrushedHeight(x, y, size);
                    // High-value metallic albedo range [0.80..1.00] so _BaseColor tints accurately without darkening
                    float val = Mathf.Lerp(0.80f, 1.00f, h);
                    byte r = (byte)Mathf.RoundToInt(Mathf.Clamp01(val * 0.985f) * 255f);
                    byte g = (byte)Mathf.RoundToInt(Mathf.Clamp01(val * 0.995f) * 255f);
                    byte b = (byte)Mathf.RoundToInt(Mathf.Clamp01(val * 1.000f) * 255f);
                    pixels[y * size + x] = new Color32(r, g, b, 255);
                }
            }

            tex.SetPixels32(pixels);
            tex.Apply(false, false);
            SavePngAsset(tex, assetPath, isNormalMap: false, aniso: 8);
            Object.DestroyImmediate(tex);
            return AssetDatabase.LoadAssetAtPath<Texture2D>(assetPath);
        }

        private static Texture2D GenerateBrushedMetalNormalTexture(string assetPath, int size)
        {
            Texture2D tex = new Texture2D(size, size, TextureFormat.RGBA32, false);
            Color32[] pixels = new Color32[size * size];
            const float strength = 2.4f;

            for (int y = 0; y < size; y++)
            {
                for (int x = 0; x < size; x++)
                {
                    float hL = EvalBrushedHeight(x - 1, y, size);
                    float hR = EvalBrushedHeight(x + 1, y, size);
                    float hD = EvalBrushedHeight(x, y - 1, size);
                    float hU = EvalBrushedHeight(x, y + 1, size);

                    Vector3 n = new Vector3((hL - hR) * strength, (hD - hU) * strength, 1.0f).normalized;
                    pixels[y * size + x] = new Color32(
                        (byte)Mathf.RoundToInt((n.x * 0.5f + 0.5f) * 255f),
                        (byte)Mathf.RoundToInt((n.y * 0.5f + 0.5f) * 255f),
                        (byte)Mathf.RoundToInt((n.z * 0.5f + 0.5f) * 255f),
                        255);
                }
            }

            tex.SetPixels32(pixels);
            tex.Apply(false, false);
            SavePngAsset(tex, assetPath, isNormalMap: true, aniso: 8);
            Object.DestroyImmediate(tex);
            return AssetDatabase.LoadAssetAtPath<Texture2D>(assetPath);
        }

        private static float EvalObsidianGrain(int ix, int iy, int size)
        {
            int wx = ((ix % size) + size) % size;
            int wy = ((iy % size) + size) % size;
            float u = (float)wx / size;
            float v = (float)wy / size;

            float wave1 = Mathf.Sin(u * Mathf.PI * 12f + v * Mathf.PI * 8f) * 0.25f;
            float wave2 = Mathf.Cos(u * Mathf.PI * 24f - v * Mathf.PI * 20f) * 0.15f;
            float grain = Mathf.Abs(Mathf.Sin(wx * 27.13f + wy * 61.97f) * 19381.41f) % 1.0f;
            return Mathf.Clamp01(0.5f + wave1 * 0.22f + wave2 * 0.18f + (grain - 0.5f) * 0.35f);
        }

        private static Texture2D GenerateObsidianGrainNormalTexture(string assetPath, int size)
        {
            Texture2D tex = new Texture2D(size, size, TextureFormat.RGBA32, false);
            Color32[] pixels = new Color32[size * size];
            const float strength = 1.4f;

            for (int y = 0; y < size; y++)
            {
                for (int x = 0; x < size; x++)
                {
                    float hL = EvalObsidianGrain(x - 1, y, size);
                    float hR = EvalObsidianGrain(x + 1, y, size);
                    float hD = EvalObsidianGrain(x, y - 1, size);
                    float hU = EvalObsidianGrain(x, y + 1, size);

                    Vector3 n = new Vector3((hL - hR) * strength, (hD - hU) * strength, 1.0f).normalized;
                    pixels[y * size + x] = new Color32(
                        (byte)Mathf.RoundToInt((n.x * 0.5f + 0.5f) * 255f),
                        (byte)Mathf.RoundToInt((n.y * 0.5f + 0.5f) * 255f),
                        (byte)Mathf.RoundToInt((n.z * 0.5f + 0.5f) * 255f),
                        255);
                }
            }

            tex.SetPixels32(pixels);
            tex.Apply(false, false);
            SavePngAsset(tex, assetPath, isNormalMap: true, aniso: 4);
            Object.DestroyImmediate(tex);
            return AssetDatabase.LoadAssetAtPath<Texture2D>(assetPath);
        }

        private static void SavePngAsset(Texture2D tex, string assetPath, bool isNormalMap, int aniso)
        {
            File.WriteAllBytes(assetPath, tex.EncodeToPNG());
            AssetDatabase.ImportAsset(assetPath, ImportAssetOptions.ForceUpdate);
            TextureImporter importer = AssetImporter.GetAtPath(assetPath) as TextureImporter;
            if (importer != null)
            {
                importer.textureType = isNormalMap ? TextureImporterType.NormalMap : TextureImporterType.Default;
                importer.sRGBTexture = !isNormalMap;
                importer.wrapMode = TextureWrapMode.Repeat;
                importer.filterMode = FilterMode.Bilinear;
                importer.anisoLevel = aniso;
                importer.SaveAndReimport();
            }
        }

        private static void SaveOrReplaceMeshAsset(Mesh mesh, string path)
        {
            Mesh existing = AssetDatabase.LoadAssetAtPath<Mesh>(path);
            if (existing != null)
            {
                existing.Clear();
                EditorUtility.CopySerialized(mesh, existing);
                EditorUtility.SetDirty(existing);
            }
            else
            {
                AssetDatabase.CreateAsset(mesh, path);
            }
        }

        private static Material GetOrCreateUrpLitMaterial(
            string path,
            Color color,
            float metallic,
            float smoothness,
            Texture2D normalMap = null,
            float bumpScale = 1.0f,
            Vector2? uvTiling = null)
        {
            Material mat = AssetDatabase.LoadAssetAtPath<Material>(path);
            Shader shader = Shader.Find("Universal Render Pipeline/Lit") ?? Shader.Find("Standard");
            if (mat == null)
            {
                mat = new Material(shader);
                AssetDatabase.CreateAsset(mat, path);
            }
            else if (mat.shader != shader)
            {
                mat.shader = shader;
            }

            mat.SetColor("_BaseColor", color);
            if (mat.HasProperty("_Metallic")) mat.SetFloat("_Metallic", metallic);
            if (mat.HasProperty("_Smoothness")) mat.SetFloat("_Smoothness", smoothness);
            if (normalMap != null && mat.HasProperty("_BumpMap"))
            {
                mat.SetTexture("_BumpMap", normalMap);
                if (mat.HasProperty("_BumpScale")) mat.SetFloat("_BumpScale", bumpScale);
                if (uvTiling.HasValue) mat.SetTextureScale("_BumpMap", uvTiling.Value);
                mat.EnableKeyword("_NORMALMAP");
            }
            EditorUtility.SetDirty(mat);
            return mat;
        }

        private static Material GetOrCreateFrameMetalMaterial(
            string path,
            Color baseColor,
            Texture2D brushedAlbedo,
            Texture2D brushedNormal,
            float bumpScale,
            float metallic,
            float smoothness,
            Color sheenColor,
            float sheenStrength,
            float rimGloss)
        {
            Material mat = AssetDatabase.LoadAssetAtPath<Material>(path);
            Shader shader = Shader.Find("ArcaneTavern/CardFrameMetalSheen")
                            ?? Shader.Find("Universal Render Pipeline/Lit")
                            ?? Shader.Find("Standard");
            if (mat == null)
            {
                mat = new Material(shader);
                AssetDatabase.CreateAsset(mat, path);
            }
            else if (mat.shader != shader)
            {
                mat.shader = shader;
            }

            mat.SetColor("_BaseColor", baseColor);
            if (brushedAlbedo != null && mat.HasProperty("_BaseMap"))
            {
                mat.SetTexture("_BaseMap", brushedAlbedo);
                mat.SetTextureScale("_BaseMap", new Vector2(3f, 3f));
            }
            if (brushedNormal != null && mat.HasProperty("_BumpMap"))
            {
                mat.SetTexture("_BumpMap", brushedNormal);
                mat.SetTextureScale("_BumpMap", new Vector2(3f, 3f));
            }
            if (mat.HasProperty("_BumpScale")) mat.SetFloat("_BumpScale", bumpScale);
            if (mat.HasProperty("_Metallic")) mat.SetFloat("_Metallic", metallic);
            if (mat.HasProperty("_Smoothness")) mat.SetFloat("_Smoothness", smoothness);
            if (mat.HasProperty("_SheenColor")) mat.SetColor("_SheenColor", sheenColor);
            if (mat.HasProperty("_SheenStrength")) mat.SetFloat("_SheenStrength", sheenStrength);
            if (mat.HasProperty("_SheenSpeed")) mat.SetFloat("_SheenSpeed", 0.72f);
            if (mat.HasProperty("_SheenWidth")) mat.SetFloat("_SheenWidth", 0.14f);
            if (mat.HasProperty("_PrismaticStrength")) mat.SetFloat("_PrismaticStrength", 0.0f);
            if (mat.HasProperty("_RimGloss")) mat.SetFloat("_RimGloss", rimGloss);

            EditorUtility.SetDirty(mat);
            return mat;
        }

        private static void EnsureDir(string dir)
        {
            if (!Directory.Exists(dir))
                Directory.CreateDirectory(dir);
        }
    }
}
