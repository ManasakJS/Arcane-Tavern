using System.IO;
using UnityEditor;
using UnityEngine;
using UnityEngine.Rendering;

namespace ArcaneTavern.Editor
{
    /// <summary>
    /// Converts Hovl Studio's Magic Effects FREE materials to URP 17,
    /// builds glowing 3D faceted crystal assets (Attack Amber-Gold, Health Ruby-Crimson, Armor Sapphire-Cyan),
    /// generates upright 256x256 Hero & Armor Crystal Gem sprites from CrystalFree1.png,
    /// and stages curated URP-ready VFX prefabs into Resources/HovlVfx/.
    /// </summary>
    public static class HovlVfxUrpSetup
    {
        private const string HovlRoot = "Assets/Hovl Studio/Magic effects pack";
        private const string HovlMatDir = HovlRoot + "/Materials";
        private const string HovlTexDir = HovlRoot + "/Textures";
        private const string HovlPrefabsDir = HovlRoot + "/Prefabs";
        private const string HovlCrystalFbxPath = HovlRoot + "/Models/Crystal1.fbx";

        private const string OutResDir = "Assets/Resources/HovlVfx";
        private const string OutPrefabsDir = OutResDir + "/Prefabs";

        public const string CrystalMeshPath = OutResDir + "/CrystalGemMesh.asset";
        public const string AttackCrystalMatPath = OutResDir + "/M_HovlCrystal_Attack.mat";
        public const string HealthCrystalMatPath = OutResDir + "/M_HovlCrystal_Health.mat";
        public const string ArmorCrystalMatPath = OutResDir + "/M_HovlCrystal_Armor.mat";
        public const string FrostFlakeMatPath = OutResDir + "/M_HovlFrostFlake.mat";

        public const string PlayerGemSpritePath = OutResDir + "/HeroGem_Player.png";
        public const string OpponentGemSpritePath = OutResDir + "/HeroGem_Opponent.png";
        public const string ArmorGemSpritePath = OutResDir + "/HeroGem_Armor.png";

        [MenuItem("Arcane Tavern/Setup Hovl Studio URP Crystals & VFX")]
        public static void RunSetupMenu()
        {
            RunSetup();
        }

        public static void RunSetup()
        {
            EnsureDir(OutResDir);
            EnsureDir(OutPrefabsDir);

            int convertedMats = ConvertHovlMaterialsToUrp();
            BuildNormalizedCrystalMesh();
            BuildThreeCrystalMaterials();
            BuildFrostFlakeMaterial();
            BuildUprightGemSprites();
            int copiedPrefabs = StageCuratedVfxPrefabs();

            AssetDatabase.SaveAssets();
            AssetDatabase.Refresh();

            Debug.Log($"[HovlVfxUrpSetup] Complete! Converted {convertedMats} Hovl materials to URP, " +
                      $"built 3D crystal mesh + 3 crystal materials, 3 upright gem sprites, and {copiedPrefabs} VFX prefabs in {OutResDir}.");
        }

        private static int ConvertHovlMaterialsToUrp()
        {
            if (!Directory.Exists(HovlMatDir)) return 0;

            Shader urpParticleUnlit = Shader.Find("Universal Render Pipeline/Particles/Unlit");
            Shader urpLit = Shader.Find("Universal Render Pipeline/Lit");
            if (urpParticleUnlit == null || urpLit == null)
            {
                Debug.LogWarning("[HovlVfxUrpSetup] Could not locate URP shaders.");
                return 0;
            }

            string[] matFiles = Directory.GetFiles(HovlMatDir, "*.mat", SearchOption.AllDirectories);
            int count = 0;

            foreach (string rawPath in matFiles)
            {
                string assetPath = rawPath.Replace("\\", "/");
                Material mat = AssetDatabase.LoadAssetAtPath<Material>(assetPath);
                if (mat == null) continue;

                string oldShaderName = mat.shader != null ? mat.shader.name : string.Empty;
                if (oldShaderName.StartsWith("Universal Render Pipeline/"))
                    continue;

                Texture mainTex = mat.HasProperty("_MainTex") ? mat.GetTexture("_MainTex") : null;
                Vector2 texScale = mainTex != null ? mat.GetTextureScale("_MainTex") : Vector2.one;
                Vector2 texOffset = mainTex != null ? mat.GetTextureOffset("_MainTex") : Vector2.zero;
                Color baseCol = mat.HasProperty("_Color") ? mat.GetColor("_Color") : Color.white;
                Texture bumpTex = mat.HasProperty("_BumpMap") ? mat.GetTexture("_BumpMap") : null;
                Texture metallicTex = mat.HasProperty("_MetallicGlossMap") ? mat.GetTexture("_MetallicGlossMap") : null;
                float dstBlend = mat.HasProperty("_DstBlend") ? mat.GetFloat("_DstBlend") : 10f;
                float mode = mat.HasProperty("_Mode") ? mat.GetFloat("_Mode") : 2f;

                string fileName = Path.GetFileNameWithoutExtension(assetPath);
                bool isLitMeshMat = fileName == "Crystal1" || fileName == "Floor3" ||
                                    oldShaderName.Contains("Surface") || oldShaderName == "Standard";

                if (isLitMeshMat)
                {
                    mat.shader = urpLit;
                    mat.SetColor("_BaseColor", baseCol);
                    if (mainTex != null && mat.HasProperty("_BaseMap"))
                    {
                        mat.SetTexture("_BaseMap", mainTex);
                        mat.SetTextureScale("_BaseMap", texScale);
                        mat.SetTextureOffset("_BaseMap", texOffset);
                    }
                    if (bumpTex != null && mat.HasProperty("_BumpMap"))
                    {
                        mat.SetTexture("_BumpMap", bumpTex);
                        mat.EnableKeyword("_NORMALMAP");
                    }
                    if (metallicTex != null && mat.HasProperty("_MetallicGlossMap"))
                    {
                        mat.SetTexture("_MetallicGlossMap", metallicTex);
                        mat.EnableKeyword("_METALLICSPECGLOSSMAP");
                    }
                    if (mat.HasProperty("_Smoothness"))
                        mat.SetFloat("_Smoothness", fileName == "Crystal1" ? 0.85f : 0.35f);
                    if (mat.HasProperty("_Surface"))
                        mat.SetFloat("_Surface", 0f);
                    mat.DisableKeyword("_SURFACE_TYPE_TRANSPARENT");
                    mat.SetOverrideTag("RenderType", "Opaque");
                    mat.renderQueue = (int)RenderQueue.Geometry;
                }
                else
                {
                    mat.shader = urpParticleUnlit;
                    if (fileName == "DistortionPoint")
                        baseCol.a = Mathf.Min(baseCol.a, 0.10f);

                    if (mat.HasProperty("_BaseColor"))
                        mat.SetColor("_BaseColor", baseCol);
                    if (mainTex != null && mat.HasProperty("_BaseMap"))
                    {
                        mat.SetTexture("_BaseMap", mainTex);
                        mat.SetTextureScale("_BaseMap", texScale);
                        mat.SetTextureOffset("_BaseMap", texOffset);
                    }

                    bool isAdditive = Mathf.Approximately(dstBlend, 1f) || fileName.Contains("Additive");
                    if (mat.HasProperty("_Surface")) mat.SetFloat("_Surface", 1f);
                    if (mat.HasProperty("_Blend")) mat.SetFloat("_Blend", isAdditive ? 2f : 0f);
                    if (mat.HasProperty("_SrcBlend")) mat.SetInt("_SrcBlend", (int)BlendMode.SrcAlpha);
                    if (mat.HasProperty("_DstBlend")) mat.SetInt("_DstBlend", (int)(isAdditive ? BlendMode.One : BlendMode.OneMinusSrcAlpha));
                    if (mat.HasProperty("_ZWrite")) mat.SetInt("_ZWrite", 0);
                    if (mat.HasProperty("_AlphaClip")) mat.SetFloat("_AlphaClip", 0f);
                    if (mat.HasProperty("_Cull")) mat.SetFloat("_Cull", 0f);
                    if (mode >= 1f || isAdditive || mainTex != null)
                    {
                        mat.EnableKeyword("_SURFACE_TYPE_TRANSPARENT");
                        mat.SetOverrideTag("RenderType", "Transparent");
                        mat.renderQueue = (int)RenderQueue.Transparent;
                    }
                    if (isAdditive)
                        mat.EnableKeyword("_BLENDMODE_ADD");
                    else
                        mat.DisableKeyword("_BLENDMODE_ADD");
                    mat.DisableKeyword("_ALPHABLEND_ON");
                    mat.DisableKeyword("_ALPHAPREMULTIPLY_ON");
                }

                EditorUtility.SetDirty(mat);
                count++;
            }

            return count;
        }

        private static void BuildNormalizedCrystalMesh()
        {
            Mesh src = AssetDatabase.LoadAssetAtPath<Mesh>(HovlCrystalFbxPath);
            if (src == null)
            {
                // Fallback if FBX root contains child Mesh sub-asset
                Object[] subAssets = AssetDatabase.LoadAllAssetsAtPath(HovlCrystalFbxPath);
                for (int i = 0; i < subAssets.Length; i++)
                {
                    if (subAssets[i] is Mesh m)
                    {
                        src = m;
                        break;
                    }
                }
            }
            if (src == null)
            {
                Debug.LogWarning($"[HovlVfxUrpSetup] Could not find Mesh in {HovlCrystalFbxPath}");
                return;
            }

            Vector3[] srcVerts = src.vertices;
            Vector3[] srcNorms = src.normals;
            Vector2[] srcUvs = src.uv;
            int[] srcTris = src.triangles;

            Bounds b = src.bounds;
            Vector3 center = b.center;
            Vector3 sz = b.size;
            float maxDim = Mathf.Max(0.0001f, Mathf.Max(sz.x, Mathf.Max(sz.y, sz.z)));

            // Orient longest crystal axis along Y (upright gem)
            Quaternion alignRot = Quaternion.identity;
            if (sz.x >= sz.y && sz.x >= sz.z)
                alignRot = Quaternion.Euler(0f, 0f, 90f);
            else if (sz.z >= sz.y && sz.z >= sz.x)
                alignRot = Quaternion.Euler(90f, 0f, 0f);

            Vector3[] verts = new Vector3[srcVerts.Length];
            Vector3[] norms = new Vector3[srcNorms.Length];
            for (int i = 0; i < srcVerts.Length; i++)
            {
                verts[i] = alignRot * ((srcVerts[i] - center) / maxDim);
                if (i < srcNorms.Length)
                    norms[i] = (alignRot * srcNorms[i]).normalized;
            }

            Mesh normalized = new Mesh { name = "CrystalGemMesh" };
            normalized.vertices = verts;
            if (norms.Length == verts.Length) normalized.normals = norms;
            if (srcUvs != null && srcUvs.Length == verts.Length) normalized.uv = srcUvs;
            normalized.triangles = srcTris;
            if (norms.Length != verts.Length) normalized.RecalculateNormals();
            normalized.RecalculateTangents();
            normalized.RecalculateBounds();

            Mesh existing = AssetDatabase.LoadAssetAtPath<Mesh>(CrystalMeshPath);
            if (existing != null)
            {
                existing.Clear();
                EditorUtility.CopySerialized(normalized, existing);
                EditorUtility.SetDirty(existing);
                Object.DestroyImmediate(normalized);
            }
            else
            {
                AssetDatabase.CreateAsset(normalized, CrystalMeshPath);
            }
        }

        private static void BuildThreeCrystalMaterials()
        {
            Texture2D baseTex = AssetDatabase.LoadAssetAtPath<Texture2D>($"{HovlTexDir}/Crystal1_Base.png");
            Texture2D normalTex = AssetDatabase.LoadAssetAtPath<Texture2D>($"{HovlTexDir}/Crystal1_Normal.png");
            Texture2D msTex = AssetDatabase.LoadAssetAtPath<Texture2D>($"{HovlTexDir}/Crystal1_MS.png");

            CreateCrystalMaterial(
                AttackCrystalMatPath,
                baseTex, normalTex, msTex,
                baseColor: new Color(1.00f, 0.70f, 0.16f, 1f),
                emissionColor: new Color(0.95f, 0.52f, 0.08f, 1f) * 1.15f);

            CreateCrystalMaterial(
                HealthCrystalMatPath,
                baseTex, normalTex, msTex,
                baseColor: new Color(0.96f, 0.14f, 0.24f, 1f),
                emissionColor: new Color(0.88f, 0.10f, 0.18f, 1f) * 1.15f);

            CreateCrystalMaterial(
                ArmorCrystalMatPath,
                baseTex, normalTex, msTex,
                baseColor: new Color(0.24f, 0.72f, 1.00f, 1f),
                emissionColor: new Color(0.16f, 0.54f, 0.96f, 1f) * 1.10f);
        }

        private static void CreateCrystalMaterial(
            string matPath,
            Texture2D baseTex,
            Texture2D normalTex,
            Texture2D msTex,
            Color baseColor,
            Color emissionColor)
        {
            Shader shader = Shader.Find("Universal Render Pipeline/Lit") ?? Shader.Find("Standard");
            Material mat = AssetDatabase.LoadAssetAtPath<Material>(matPath);
            if (mat == null)
            {
                mat = new Material(shader);
                AssetDatabase.CreateAsset(mat, matPath);
            }
            else if (mat.shader != shader)
            {
                mat.shader = shader;
            }

            // White-tint over Crystal1_Base grayscale? Crystal1_Base is blue-tinted, so blend bright luminance via strong base tint + emission
            mat.SetColor("_BaseColor", baseColor);
            if (baseTex != null && mat.HasProperty("_BaseMap"))
                mat.SetTexture("_BaseMap", baseTex);
            if (normalTex != null && mat.HasProperty("_BumpMap"))
            {
                mat.SetTexture("_BumpMap", normalTex);
                if (mat.HasProperty("_BumpScale")) mat.SetFloat("_BumpScale", 1.15f);
                mat.EnableKeyword("_NORMALMAP");
            }
            if (msTex != null && mat.HasProperty("_MetallicGlossMap"))
            {
                mat.SetTexture("_MetallicGlossMap", msTex);
                mat.EnableKeyword("_METALLICSPECGLOSSMAP");
            }
            if (mat.HasProperty("_Metallic")) mat.SetFloat("_Metallic", 0.22f);
            if (mat.HasProperty("_Smoothness")) mat.SetFloat("_Smoothness", 0.92f);
            if (mat.HasProperty("_EmissionColor"))
            {
                mat.SetColor("_EmissionColor", emissionColor);
                mat.EnableKeyword("_EMISSION");
            }

            EditorUtility.SetDirty(mat);
        }

        private static void BuildUprightGemSprites()
        {
            Texture2D srcCrystal = AssetDatabase.LoadAssetAtPath<Texture2D>($"{HovlTexDir}/CrystalFree1.png");
            Texture2D readable = srcCrystal != null ? BlitToReadable(srcCrystal) : null;

            GenerateGemPng(
                PlayerGemSpritePath,
                readable,
                deepShadow: new Color(0.01f, 0.14f, 0.06f),
                midBody: new Color(0.06f, 0.72f, 0.30f),
                brightEdge: new Color(0.76f, 1.00f, 0.86f),
                glowAura: new Color(0.14f, 0.96f, 0.46f));

            GenerateGemPng(
                OpponentGemSpritePath,
                readable,
                deepShadow: new Color(0.16f, 0.01f, 0.03f),
                midBody: new Color(0.78f, 0.06f, 0.12f),
                brightEdge: new Color(1.00f, 0.76f, 0.78f),
                glowAura: new Color(0.98f, 0.16f, 0.24f));

            GenerateGemPng(
                ArmorGemSpritePath,
                readable,
                deepShadow: new Color(0.01f, 0.10f, 0.24f),
                midBody: new Color(0.08f, 0.56f, 0.96f),
                brightEdge: new Color(0.78f, 0.96f, 1.00f),
                glowAura: new Color(0.22f, 0.76f, 1.00f));

            if (readable != null)
                Object.DestroyImmediate(readable);
        }

        private static Texture2D BlitToReadable(Texture2D source)
        {
            RenderTexture rt = RenderTexture.GetTemporary(source.width, source.height, 0, RenderTextureFormat.ARGB32, RenderTextureReadWrite.sRGB);
            Graphics.Blit(source, rt);
            RenderTexture prev = RenderTexture.active;
            RenderTexture.active = rt;
            Texture2D copy = new Texture2D(source.width, source.height, TextureFormat.RGBA32, false);
            copy.ReadPixels(new Rect(0, 0, source.width, source.height), 0, 0);
            copy.Apply();
            RenderTexture.active = prev;
            RenderTexture.ReleaseTemporary(rt);
            return copy;
        }

        private static void GenerateGemPng(
            string assetPath,
            Texture2D hovlCrystalReadable,
            Color deepShadow,
            Color midBody,
            Color brightEdge,
            Color glowAura)
        {
            const int size = 256;
            Texture2D tex = new Texture2D(size, size, TextureFormat.RGBA32, false);
            Color32[] pixels = new Color32[size * size];

            for (int y = 0; y < size; y++)
            {
                float ny = ((y + 0.5f) / size - 0.5f) * 2.0f; // -1..+1
                for (int x = 0; x < size; x++)
                {
                    float nx = ((x + 0.5f) / size - 0.5f) * 2.0f;

                    // Crisp elongated Hovl diamond silhouette (taller than wide)
                    float diamondSdf = (Mathf.Abs(nx) / 0.54f) + (Mathf.Abs(ny) / 0.86f) - 1.0f;
                    // Subtle top/bottom bevel facets
                    float facetLine = Mathf.Min(
                        Mathf.Abs(nx * 0.82f - ny * 0.28f),
                        Mathf.Abs(nx * 0.82f + ny * 0.34f));

                    float bodyAlpha = Mathf.Clamp01(0.5f - diamondSdf * 36f);
                    float outerGlow = Mathf.Exp(-Mathf.Max(0f, diamondSdf) * 7.5f) * 0.42f;

                    if (bodyAlpha <= 0.005f && outerGlow <= 0.01f)
                    {
                        pixels[y * size + x] = new Color32(0, 0, 0, 0);
                        continue;
                    }

                    // Sample internal crystal fractures from CrystalFree1.png rotated upright
                    float texLum = 0.45f;
                    if (hovlCrystalReadable != null)
                    {
                        float u = Mathf.Clamp01(0.5f + ny * 0.42f);
                        float v = Mathf.Clamp01(0.5f - nx * 0.38f);
                        Color sc = hovlCrystalReadable.GetPixelBilinear(u, v);
                        texLum = Mathf.Clamp01(sc.r * 0.25f + sc.g * 0.45f + sc.b * 0.65f);
                    }

                    // Rich crystal facet shading: deep jewel facets + razor-sharp crystal edges & internal fractures
                    float dirShade = Mathf.Clamp01(0.42f + (-nx * 0.48f + ny * 0.44f));
                    float fracT = Mathf.InverseLerp(0.55f, 0.92f, texLum);
                    float fractureHi = fracT * fracT * (3f - 2f * fracT);
                    float ridgeHi = Mathf.Pow(Mathf.Clamp01(1.0f - facetLine * 28f), 2.0f) * 0.62f;
                    float rimHi = Mathf.Pow(Mathf.Clamp01(1.0f - Mathf.Max(0f, -diamondSdf) * 11f), 2.2f) * 0.85f;
                    float sheen = Mathf.Clamp01(fractureHi * 0.55f + ridgeHi + rimHi);

                    Color col = Color.Lerp(deepShadow, midBody, Mathf.Clamp01(dirShade * 0.80f + texLum * 0.28f));
                    col = Color.Lerp(col, brightEdge, sheen);

                    // Subtle dark depth in center so white HP digits pop crisply against jewel facets
                    float centerSoft = Mathf.Exp(-(nx * nx / 0.18f + ny * ny / 0.24f)) * 0.30f;
                    col = Color.Lerp(col, deepShadow, centerSoft);

                    Color finalCol = Color.Lerp(glowAura, col, bodyAlpha);
                    finalCol.a = Mathf.Clamp01(Mathf.Max(bodyAlpha, outerGlow * 0.85f));
                    pixels[y * size + x] = finalCol;
                }
            }

            tex.SetPixels32(pixels);
            tex.Apply(false, false);
            File.WriteAllBytes(assetPath, tex.EncodeToPNG());
            Object.DestroyImmediate(tex);

            AssetDatabase.ImportAsset(assetPath, ImportAssetOptions.ForceUpdate);
            TextureImporter importer = AssetImporter.GetAtPath(assetPath) as TextureImporter;
            if (importer != null)
            {
                importer.textureType = TextureImporterType.Sprite;
                importer.spriteImportMode = SpriteImportMode.Single;
                importer.sRGBTexture = true;
                importer.alphaIsTransparency = true;
                importer.mipmapEnabled = false;
                importer.filterMode = FilterMode.Bilinear;
                importer.SaveAndReimport();
            }
        }

        private static void BuildFrostFlakeMaterial()
        {
            Shader urpParticleUnlit = Shader.Find("Universal Render Pipeline/Particles/Unlit");
            if (urpParticleUnlit == null) return;

            Texture2D flakeTex = AssetDatabase.LoadAssetAtPath<Texture2D>($"{HovlTexDir}/Snowflake.png");
            Material mat = AssetDatabase.LoadAssetAtPath<Material>(FrostFlakeMatPath);
            if (mat == null)
            {
                mat = new Material(urpParticleUnlit);
                AssetDatabase.CreateAsset(mat, FrostFlakeMatPath);
            }
            else
            {
                mat.shader = urpParticleUnlit;
            }

            if (flakeTex != null && mat.HasProperty("_BaseMap"))
                mat.SetTexture("_BaseMap", flakeTex);
            if (mat.HasProperty("_BaseColor"))
                mat.SetColor("_BaseColor", new Color(0.72f, 0.94f, 1.0f, 0.92f));
            if (mat.HasProperty("_Surface")) mat.SetFloat("_Surface", 1f);
            if (mat.HasProperty("_Blend")) mat.SetFloat("_Blend", 2f);
            if (mat.HasProperty("_SrcBlend")) mat.SetInt("_SrcBlend", (int)BlendMode.SrcAlpha);
            if (mat.HasProperty("_DstBlend")) mat.SetInt("_DstBlend", (int)BlendMode.One);
            if (mat.HasProperty("_ZWrite")) mat.SetInt("_ZWrite", 0);
            if (mat.HasProperty("_Cull")) mat.SetFloat("_Cull", 0f);
            mat.EnableKeyword("_SURFACE_TYPE_TRANSPARENT");
            mat.EnableKeyword("_BLENDMODE_ADD");
            mat.SetOverrideTag("RenderType", "Transparent");
            mat.renderQueue = (int)RenderQueue.Transparent + 12;
            EditorUtility.SetDirty(mat);
        }

        private static int StageCuratedVfxPrefabs()
        {
            string obsoleteWave = $"{OutPrefabsDir}/Vfx_Freeze_AoEWave.prefab";
            if (File.Exists(obsoleteWave))
                AssetDatabase.DeleteAsset(obsoleteWave);

            var mapping = new (string src, string dst)[]
            {
                ($"{HovlPrefabsDir}/Hits and explosions/Holy hit.prefab", $"{OutPrefabsDir}/Vfx_Hit_Holy.prefab"),
                ($"{HovlPrefabsDir}/Hits and explosions/Electro hit.prefab", $"{OutPrefabsDir}/Vfx_Hit_Electro.prefab"),
                ($"{HovlPrefabsDir}/Hits and explosions/Explosion.prefab", $"{OutPrefabsDir}/Vfx_Destroy_Explosion.prefab"),
                ($"{HovlPrefabsDir}/Magic circles/Healing circle.prefab", $"{OutPrefabsDir}/Vfx_Heal_Circle.prefab"),
                ($"{HovlPrefabsDir}/Magic circles/Magic circle.prefab", $"{OutPrefabsDir}/Vfx_Summon_Circle.prefab"),
                ($"{HovlPrefabsDir}/Magic circles/Freeze circle.prefab", $"{OutPrefabsDir}/Vfx_Sleep_FreezeCircle.prefab"),
                ($"{HovlPrefabsDir}/AoE effects/Snow AOE.prefab", $"{OutPrefabsDir}/Vfx_Freeze_SnowAoE.prefab"),
                ($"{HovlPrefabsDir}/AoE effects/Crystals crossfade.prefab", $"{OutPrefabsDir}/Vfx_Freeze_SingleBurst.prefab"),
            };

            int copied = 0;
            for (int i = 0; i < mapping.Length; i++)
            {
                string src = mapping[i].src;
                string dst = mapping[i].dst;
                if (!File.Exists(src)) continue;
                if (File.Exists(dst)) AssetDatabase.DeleteAsset(dst);
                if (AssetDatabase.CopyAsset(src, dst))
                    copied++;
            }
            return copied;
        }

        private static void EnsureDir(string dir)
        {
            if (!Directory.Exists(dir))
                Directory.CreateDirectory(dir);
        }
    }
}
