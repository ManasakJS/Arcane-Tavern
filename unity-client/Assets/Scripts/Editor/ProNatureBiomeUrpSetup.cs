#if UNITY_EDITOR
using UnityEditor;
using UnityEngine;

namespace ArcaneTavern.Editor
{
    /// <summary>
    /// Stages curated URP foliage/grass color variants for Pro Nature Biome Starter Pack
    /// and ensures relocated 3D wildflower materials are double-sided and properly tinted.
    /// </summary>
    public static class ProNatureBiomeUrpSetup
    {
        public const string PackRoot = "Assets/FinottiGames/Pro Nature Biome";
        public const string PrefabsDir = PackRoot + "/Prefabs";
        public const string UrpMatDir = PackRoot + "/Materials/URP";
        public const string WildflowerRoot = "Assets/Art/Vegetation/Wildflowers";
        public const string CuratedMatDir = "Assets/Art/Materials/ProNatureBiome";

        [MenuItem("Arcane Tavern/Stage Pro Nature Biome Assets (URP)")]
        public static void StageAssets()
        {
            EnsureFolder(CuratedMatDir);

            // 1. Deep emerald bush variant cloned from M_Foliage_Trees_URP.mat
            Material bushSrc = AssetDatabase.LoadAssetAtPath<Material>($"{UrpMatDir}/Foliage/M_Foliage_Trees_URP.mat");
            if (bushSrc != null)
            {
                Material bushDeep = CloneOrUpdateMaterial(bushSrc, $"{CuratedMatDir}/M_PNB_Bush_DeepEmerald.mat");
                bushDeep.SetColor("_UpperColor", new Color(0.28f, 0.50f, 0.18f, 1f));
                bushDeep.SetColor("_DownColor", new Color(0.13f, 0.27f, 0.10f, 1f));
                bushDeep.SetColor("_Noise_Color", new Color(0.20f, 0.38f, 0.14f, 1f));
                EditorUtility.SetDirty(bushDeep);

                Material treeEmerald = CloneOrUpdateMaterial(bushSrc, $"{CuratedMatDir}/M_PNB_Tree_LushEmerald.mat");
                treeEmerald.SetColor("_UpperColor", new Color(0.32f, 0.57f, 0.21f, 1f));
                treeEmerald.SetColor("_DownColor", new Color(0.15f, 0.31f, 0.12f, 1f));
                treeEmerald.SetColor("_Noise_Color", new Color(0.23f, 0.44f, 0.16f, 1f));
                EditorUtility.SetDirty(treeEmerald);
            }
            else
            {
                Debug.LogWarning($"[ProNatureBiomeUrpSetup] Missing source material: {UrpMatDir}/Foliage/M_Foliage_Trees_URP.mat");
            }

            // 2. Deep moss grass variant cloned from M_Grass_Texture_URP.mat
            Material grassSrc = AssetDatabase.LoadAssetAtPath<Material>($"{UrpMatDir}/Foliage/M_Grass_Texture_URP.mat");
            if (grassSrc != null)
            {
                Material grassDeep = CloneOrUpdateMaterial(grassSrc, $"{CuratedMatDir}/M_PNB_Grass_DeepMoss.mat");
                grassDeep.SetColor("_UpperColor", new Color(0.40f, 0.53f, 0.16f, 1f));
                grassDeep.SetColor("_DownColor", new Color(0.22f, 0.34f, 0.09f, 1f));
                grassDeep.SetColor("_Noise_Color", new Color(0.27f, 0.38f, 0.11f, 1f));
                EditorUtility.SetDirty(grassDeep);
            }
            else
            {
                Debug.LogWarning($"[ProNatureBiomeUrpSetup] Missing source material: {UrpMatDir}/Foliage/M_Grass_Texture_URP.mat");
            }

            // 3. Relocated 3D wildflower materials (double-sided URP Lit + 3 petal color variants)
            Material flowerBase = AssetDatabase.LoadAssetAtPath<Material>($"{WildflowerRoot}/Materials/UNS_Flower.mat");
            Material flowerLeaf = AssetDatabase.LoadAssetAtPath<Material>($"{WildflowerRoot}/Materials/UNS_Flower_Leaf.mat");

            if (flowerLeaf != null)
            {
                flowerLeaf.SetFloat("_Cull", 0f);
                EditorUtility.SetDirty(flowerLeaf);
            }

            if (flowerBase != null)
            {
                flowerBase.SetColor("_BaseColor", new Color(0.55f, 0.42f, 0.85f, 1f));
                flowerBase.SetFloat("_Cull", 0f);
                EditorUtility.SetDirty(flowerBase);

                Material coralRed = CloneOrUpdateMaterial(flowerBase, $"{CuratedMatDir}/M_PNB_Flower_CoralRed.mat");
                coralRed.SetColor("_BaseColor", new Color(0.88f, 0.30f, 0.26f, 1f));
                coralRed.SetFloat("_Cull", 0f);
                EditorUtility.SetDirty(coralRed);

                Material sunGold = CloneOrUpdateMaterial(flowerBase, $"{CuratedMatDir}/M_PNB_Flower_SunGold.mat");
                sunGold.SetColor("_BaseColor", new Color(0.95f, 0.80f, 0.30f, 1f));
                sunGold.SetFloat("_Cull", 0f);
                EditorUtility.SetDirty(sunGold);
            }
            else
            {
                Debug.LogWarning($"[ProNatureBiomeUrpSetup] Missing wildflower material: {WildflowerRoot}/Materials/UNS_Flower.mat");
            }

            AssetDatabase.SaveAssets();
            Debug.Log("[ProNatureBiomeUrpSetup] Staged Pro Nature Biome URP color variants & wildflower materials.");
        }

        private static Material CloneOrUpdateMaterial(Material source, string targetPath)
        {
            Material existing = AssetDatabase.LoadAssetAtPath<Material>(targetPath);
            if (existing == null)
            {
                Material clone = new Material(source);
                AssetDatabase.CreateAsset(clone, targetPath);
                return clone;
            }

            existing.CopyPropertiesFromMaterial(source);
            existing.shader = source.shader;
            return existing;
        }

        private static void EnsureFolder(string assetFolderPath)
        {
            string[] parts = assetFolderPath.Split('/');
            string current = parts[0];
            for (int i = 1; i < parts.Length; i++)
            {
                string next = current + "/" + parts[i];
                if (!AssetDatabase.IsValidFolder(next))
                    AssetDatabase.CreateFolder(current, parts[i]);
                current = next;
            }
        }
    }
}
#endif
