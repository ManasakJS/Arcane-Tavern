using System.Collections.Generic;
using System.IO;
using ArcaneTavern.Arena;
using ArcaneTavern.Audio;
using ArcaneTavern.Cards;
using ArcaneTavern.Net;
using ArcaneTavern.UI;
using ArcaneTavern.VFX;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.InputSystem.UI;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;
using UnityEngine.SceneManagement;
using UnityEngine.UI;

namespace ArcaneTavern.Editor
{
    /// <summary>
    /// Builds the AAA concept-matched Temple Arena 3D scene using hybrid Asset Store props, sculpted GLB assets,
    /// custom URP shaders (water, astrolabe swirl), etched glass card slots, and ornate Day/Night HUD.
    /// </summary>
    public static class TempleArenaBuilder
    {
        private const string ScenePath = "Assets/Scenes/TempleArena.unity";
        private const string TextureDir = "Assets/Art/Textures";
        private const string PainterlyDir = "Assets/Art/Textures/Painterly";
        private const string ModelsDir = "Assets/Art/Models/Arena";
        private const string MaterialDir = "Assets/Art/Materials";
        private const string MeshDir = "Assets/Art/Meshes";
        private const string VolumeProfilePath = "Assets/Settings/TempleArenaVolumeProfile.asset";

        // Free URP Asset Store entry points
        private const string AssetStoreBrazierPrefab = "Assets/Namhansanseong/Prefabs/Props/SM_Brazier.prefab";
        private const string AssetStoreBrazierBc = "Assets/Namhansanseong/Textures/Props/T_Brazier_BC.png";
        private const string AssetStoreBrazierNm = "Assets/Namhansanseong/Textures/Props/T_Brazier_NM.png";
        private const string AssetStoreBrazierMt = "Assets/Namhansanseong/Textures/Props/T_Brazier_MT.png";
        private const string AssetStoreBushPrefab = "Assets/Stylized Trees Pack/Assets/Prefabs/Bushes/Bush 013.prefab";

        // Polytope Studio Free Lowpoly Environment assets (URP 17 upgraded)
        private const string PolytopePrefabsDir = "Assets/Polytope Studio/Lowpoly_Environments/Prefabs";
        private const string PolytopeTexturesDir = "Assets/Polytope Studio/Lowpoly_Environments/Sources/Textures";
        private const string PolytopeFallbackMatDir = "Assets/Art/Materials/Polytope";
        private const string PtTreeFruitGreen = PolytopePrefabsDir + "/Trees/PT_Fruit_Tree_01_green.prefab";
        private const string PtTreeFruitDead = PolytopePrefabsDir + "/Trees/PT_Fruit_Tree_01_dead.prefab";
        private const string PtTreePineDead = PolytopePrefabsDir + "/Trees/PT_Pine_Tree_03_dead.prefab";
        private const string PtStumpFruit = PolytopePrefabsDir + "/Trees/PT_Fruit_Tree_01_stump.prefab";
        private const string PtStumpPine = PolytopePrefabsDir + "/Trees/PT_Pine_Tree_03_stump.prefab";
        private const string PtLogsPine = PolytopePrefabsDir + "/Trees/PT_Pine_Tree_03_logs.prefab";
        private const string PtShrubGreen = PolytopePrefabsDir + "/Shrubs/PT_Generic_Shrub_01_green.prefab";
        private const string PtShrubDead = PolytopePrefabsDir + "/Shrubs/PT_Generic_Shrub_01_dead.prefab";
        private const string PtRockMenhir = PolytopePrefabsDir + "/Rocks/PT_Menhir_Rock_02.prefab";
        private const string PtRockRiverPile = PolytopePrefabsDir + "/Rocks/PT_River_Rock_Pile_02.prefab";
        private const string PtRockGeneric = PolytopePrefabsDir + "/Rocks/PT_Generic_Rock_01.prefab";
        private const string PtRockOreSplit = PolytopePrefabsDir + "/Rocks/PT_Ore_Rock_01_split.prefab";
        private const string PtGrassTuft = PolytopePrefabsDir + "/Plants/PT_Grass_02.prefab";
        private const string PtFlowerPoppy = PolytopePrefabsDir + "/Flowers/PT_Poppy_02.prefab";
        private const string PtMushroom = PolytopePrefabsDir + "/Mushrooms/PT_Caesars_Mushroom_01.prefab";

        // Entry point for build-unity-win64.ps1 when the live Editor CLI is unavailable.
        public static void BuildWindows64()
        {
            string[] args = System.Environment.GetCommandLineArgs();
            int index = System.Array.IndexOf(args, "-arcaneOutput");
            if (index < 0 || index + 1 >= args.Length)
                throw new System.ArgumentException("Missing -arcaneOutput path");

            BuildScene();
            AssetDatabase.SaveAssets();
            var scenes = new List<string>();
            foreach (var scene in EditorBuildSettings.scenes)
                if (scene.enabled) scenes.Add(scene.path);

            var report = BuildPipeline.BuildPlayer(scenes.ToArray(), args[index + 1],
                BuildTarget.StandaloneWindows64, BuildOptions.None);
            var summary = report.summary;
            if (summary.result != UnityEditor.Build.Reporting.BuildResult.Succeeded || summary.totalErrors != 0)
                throw new System.InvalidOperationException($"Win64 build {summary.result}, {summary.totalErrors} errors");
            Debug.Log($"Arcane Win64 build succeeded, {summary.totalErrors} errors, {summary.totalWarnings} warnings");
        }

        [MenuItem("Arcane Tavern/Build Temple Arena Scene")]
        public static void BuildScene()
        {
            EnsureFolder("Assets/Art");
            EnsureFolder(TextureDir);
            EnsureFolder(MaterialDir);
            EnsureFolder(MeshDir);
            EnsureFolder("Assets/Settings");
            EnsureFolder("Assets/Scenes");

            // 1. Load high-res painterly textures (Day + Night) & generate derived normal maps / VFX / UI sprites
            Texture2D paintedTabletopDay = LoadTexture($"{PainterlyDir}/stone-tabletop-day.jpg", TextureWrapMode.Clamp);
            Texture2D paintedTabletopNight = LoadTexture($"{PainterlyDir}/stone-tabletop-night.jpg", TextureWrapMode.Clamp);
            Texture2D paintedCourtyardDay = LoadTexture($"{PainterlyDir}/sunlit-courtyard-day.jpg", TextureWrapMode.Repeat);
            Texture2D paintedCourtyardNight = LoadTexture($"{PainterlyDir}/sunlit-courtyard-night.jpg", TextureWrapMode.Repeat);

            Texture2D tabletopNormal = CreateDerivedNormalMap($"{PainterlyDir}/stone-tabletop-day.jpg", $"{TextureDir}/Tabletop_DerivedNormal.png", 1.10f, TextureWrapMode.Clamp, 0.015f);
            Texture2D courtyardNormal = CreateDerivedNormalMap($"{PainterlyDir}/sunlit-courtyard-day.jpg", $"{TextureDir}/Courtyard_DerivedNormal.png", 2.8f, TextureWrapMode.Repeat, 0.05f);
            Texture2D microGrainNormal = CreateStoneMicroGrainNormal($"{TextureDir}/StoneMicroGrain_Normal.png");
            Texture2D stoneNormal = CreateStoneTileNormal($"{TextureDir}/StoneTile_Normal.png");
            Texture2D carvedSandstone = CreateCarvedSandstoneAlbedo($"{TextureDir}/CarvedSandstone_Albedo.png");
            Texture2D carvedSandstoneNormal = CreateDerivedNormalMap($"{TextureDir}/CarvedSandstone_Albedo.png", $"{TextureDir}/CarvedSandstone_Normal.png", 2.2f, TextureWrapMode.Repeat, 0.05f);
            Texture2D waterNormal = CreateWaterRippleNormal($"{TextureDir}/WaterRipple_Normal.png");
            Texture2D swirlMask = CreateAstrolabeSwirlMask($"{TextureDir}/AstrolabeSwirl_Mask.png");
            Texture2D slotPlaqueTex = CreateCardSlotPlaqueTexture($"{TextureDir}/CardSlot_Plaque.png", false);
            Texture2D slotCenterTex = CreateCardSlotPlaqueTexture($"{TextureDir}/CardSlot_CenterPlaque.png", true);
            Texture2D cardBack = CreateCardBackCompass($"{TextureDir}/CardBack_Compass.png");
            Texture2D particleGlow = CreateSoftParticleTexture($"{TextureDir}/ParticleGlow.png");
            Texture2D shockwaveRingTex = CreateShockwaveRingTexture($"{TextureDir}/VFX_ShockwaveRing.png");
            Texture2D combatSlashTex = CreateCombatSlashTexture($"{TextureDir}/VFX_CombatSlash.png");
            Texture2D leafClusterTex = CreateLeafClusterTexture($"{TextureDir}/LeafCluster_Albedo.png");
            Texture2D lightShaftTex = CreateLightShaftTexture($"{TextureDir}/LightShaft_Gradient.png");

            Sprite capsuleFrameSprite = CreateCapsuleFrameSprite($"{TextureDir}/UiCapsule_Frame.png");
            Sprite sunIconSprite = CreateSunIconSprite($"{TextureDir}/UiSunIcon.png");
            Sprite moonIconSprite = CreateMoonIconSprite($"{TextureDir}/UiMoonIcon.png");
            Sprite nodeDotSprite = CreateDiamondNodeSprite($"{TextureDir}/UiNodeDot.png");
            Sprite orbGlowSprite = CreateCircleSprite($"{TextureDir}/UiCircleOrb.png");
            Sprite sunBeadRingSprite = CreateSunBeadRingSprite($"{TextureDir}/UiSunBeadRing.png");
            Sprite finialStarSprite = CreateFinialStarSprite($"{TextureDir}/UiFinialStar.png");
            Sprite[] lunarPhaseSprites = new Sprite[5];
            for (int lp = 0; lp < 5; lp++)
                lunarPhaseSprites[lp] = CreateLunarPhaseSprite($"{TextureDir}/UiLunarPhase_{lp}.png", lp);

            Mesh leafyBushMesh = SaveMeshAsset(BuildFoliageClusterMesh("LeafyBush3D", 46, 0.72f, 0.95f, 0.68f, 101), $"{MeshDir}/LeafyBush3D.asset");
            Mesh mossyVineMesh = SaveMeshAsset(BuildFoliageClusterMesh("MossyVinePatch3D", 24, 0.85f, 0.36f, 0.56f, 202), $"{MeshDir}/MossyVinePatch3D.asset");
            Mesh minimalAstrolabeMesh = SaveMeshAsset(BuildMinimalAstrolabeMesh("MinimalAstrolabeRing"), $"{MeshDir}/MinimalAstrolabeRing.asset");

            // 2. Build URP materials (Calacatta Ivory-Gold white marble daytime; night preserved 100%)
            Color courtyardMarbleTint = new Color(0.955f, 0.945f, 0.922f, 1f);
            Material stoneCourtyardWingMat = CreateTempleStoneMaterial(
                $"{MaterialDir}/M_StoneCourtyard.mat",
                new Color(0.97f, 0.965f, 0.955f, 1f),
                paintedCourtyardDay,
                paintedCourtyardNight,
                courtyardNormal,
                microGrainNormal,
                useWorldUv: true,
                worldTileScale: 0.165f,
                bumpScale: 1.00f,
                detailScale: 0.9f,
                detailStrength: 0.24f,
                smoothnessDay: 0.46f,
                smoothnessNight: 0.50f,
                macroStrength: 0.18f,
                boardVignette: 0.0f,
                wetBankStrength: 0.85f,
                nightDesaturate: 0.65f,
                nightBrightness: 1.32f,
                dayDesaturate: 0.80f,
                dayBrightness: 1.34f,
                dayTint: courtyardMarbleTint,
                dayMarbleLift: 0.72f,
                dayMarbleVeinStrength: 0.82f,
                dayMarbleVeinScale: 0.38f);
            Material stoneCourtyardBridgeMat = CreateTempleStoneMaterial(
                $"{MaterialDir}/M_StoneCourtyardBridge.mat",
                new Color(0.97f, 0.965f, 0.955f, 1f),
                paintedCourtyardDay,
                paintedCourtyardNight,
                courtyardNormal,
                microGrainNormal,
                useWorldUv: true,
                worldTileScale: 0.165f,
                bumpScale: 1.00f,
                detailScale: 0.9f,
                detailStrength: 0.24f,
                smoothnessDay: 0.46f,
                smoothnessNight: 0.50f,
                macroStrength: 0.18f,
                boardVignette: 0.0f,
                wetBankStrength: 0.85f,
                nightDesaturate: 0.65f,
                nightBrightness: 1.32f,
                dayDesaturate: 0.80f,
                dayBrightness: 1.34f,
                dayTint: courtyardMarbleTint,
                dayMarbleLift: 0.72f,
                dayMarbleVeinStrength: 0.82f,
                dayMarbleVeinScale: 0.38f);
            Material stoneBoardTopMat = CreateTempleStoneMaterial(
                $"{MaterialDir}/M_StoneBoardTop.mat",
                new Color(0.99f, 0.988f, 0.98f, 1f),
                paintedTabletopDay,
                paintedTabletopNight,
                tabletopNormal,
                microGrainNormal,
                useWorldUv: false,
                worldTileScale: 1.0f,
                bumpScale: 0.48f,
                detailScale: 7.5f,
                detailStrength: 0.10f,
                smoothnessDay: 0.54f,
                smoothnessNight: 0.36f,
                macroStrength: 0.10f,
                boardVignette: 0.09f,
                wetBankStrength: 0.0f,
                nightDesaturate: 0.58f,
                nightBrightness: 1.48f,
                dayDesaturate: 0.85f,
                dayBrightness: 1.42f,
                dayTint: new Color(0.995f, 0.99f, 0.975f, 1f),
                dayMarbleLift: 0.82f,
                dayMarbleVeinStrength: 0.92f,
                dayMarbleVeinScale: 0.52f);
            Material carvedStoneTrimMat = CreateLitMaterial(
                $"{MaterialDir}/M_CarvedStoneTrim.mat",
                new Color(0.94f, 0.925f, 0.895f),
                carvedSandstone,
                carvedSandstoneNormal,
                0.45f,
                0.0f,
                new Vector2(3.5f, 0.45f),
                0.48f);
            Material darkStoneMat = CreateLitMaterial(
                $"{MaterialDir}/M_DarkStone.mat",
                new Color(0.24f, 0.23f, 0.22f),
                paintedCourtyardDay,
                stoneNormal,
                0.22f,
                0.05f,
                new Vector2(1.5f, 1.5f));
            Material bronzeMat = CreateLitMaterial($"{MaterialDir}/M_CarvedBronze.mat", new Color(0.78f, 0.59f, 0.28f), null, null, 0.76f, 0.86f, Vector2.one);
            Material goldMat = CreateLitMaterial($"{MaterialDir}/M_GildedGold.mat", new Color(0.98f, 0.80f, 0.36f), null, null, 0.86f, 0.92f, Vector2.one);
            Material deckEdgeMat = CreateLitMaterial($"{MaterialDir}/M_DeckEdge.mat", new Color(0.76f, 0.66f, 0.48f), null, null, 0.25f, 0.15f, Vector2.one);
            Material cardBackMat = CreateLitMaterial($"{MaterialDir}/M_CardBackCompass.mat", Color.white, cardBack, null, 0.42f, 0.12f, Vector2.one);

            Material brazierPbrMat = CreateBrazierPbrMaterial($"{MaterialDir}/M_BrazierPBR.mat", bronzeMat);
            Material waterMat = CreateWaterMaterial($"{MaterialDir}/M_CanalWater.mat", waterNormal);
            Texture2D vistaDayTex = LoadCrispVistaTexture("Assets/Art/Textures/ArenaVista/ArenaVista_Day.jpg");
            Texture2D vistaNightTex = LoadCrispVistaTexture("Assets/Art/Textures/ArenaVista/ArenaVista_Night.jpg");
            Material vistaMat = GetOrCreateMaterial($"{MaterialDir}/M_ArenaSkyVista.mat", "ArcaneTavern/ArenaSkyVista");
            if (vistaDayTex != null) vistaMat.SetTexture("_DayMap", vistaDayTex);
            if (vistaNightTex != null) vistaMat.SetTexture("_NightMap", vistaNightTex);
            vistaMat.SetFloat("_UseProceduralNight", vistaNightTex != null ? 0f : 1f);
            vistaMat.SetFloat("_NightBlend", 0f);
            vistaMat.SetFloat("_CloudSpeed", 0.30f);
            vistaMat.SetFloat("_MistStrength", 0.10f);
            vistaMat.SetFloat("_ShimmerStrength", 0.36f);
            vistaMat.SetFloat("_Sharpness", 0.34f);
            vistaMat.SetFloat("_AerialHaze", 0.12f);
            vistaMat.SetColor("_DayHazeColor", new Color(0.88f, 0.90f, 0.92f, 1f));
            vistaMat.SetColor("_NightHazeColor", new Color(0.08f, 0.12f, 0.20f, 1f));
            vistaMat.SetFloat("_DayBrightness", 1.02f);
            vistaMat.SetFloat("_DaySaturation", 1.24f);
            vistaMat.SetFloat("_DayContrast", 1.07f);
            vistaMat.SetFloat("_NightBrightness", 0.95f);
            EditorUtility.SetDirty(vistaMat);
            Material foliageMat = CreateFoliageCutoutMaterial($"{MaterialDir}/M_LeafFoliage.mat", leafClusterTex);
            Material runeSwirlMat = CreateAstrolabeSwirlMaterial($"{MaterialDir}/M_ArcaneRuneDisc.mat", swirlMask, new Color(1f, 0.70f, 0.22f, 1f));
            Material slotPlaqueMat = CreateTransparentTexturedUnlitMaterial($"{MaterialDir}/M_SlotPlaqueNormal.mat", slotPlaqueTex, new Color(0.56f, 0.38f, 0.12f, 0.96f));
            Material slotCenterMat = CreateTransparentTexturedUnlitMaterial($"{MaterialDir}/M_SlotPlaqueCenter.mat", slotCenterTex, new Color(0.08f, 0.46f, 0.66f, 0.96f));
            Material emberCoreMat = CreateEmissiveLitMaterial($"{MaterialDir}/M_BrazierEmber.mat", new Color(1.0f, 0.48f, 0.10f) * 3.2f);
            Material flameParticleMat = CreateParticleMaterial($"{MaterialDir}/M_FlameParticle.mat", particleGlow, true);
            Material wispParticleMat = CreateParticleMaterial($"{MaterialDir}/M_ArcaneWispParticle.mat", particleGlow, true);
            Material lightShaftMat = CreateDoubleSidedAdditiveUnlitMaterial($"{MaterialDir}/M_LightShaft.mat", lightShaftTex, new Color(1f, 0.9f, 0.65f, 0.22f));
            Material fallbackLitMat = CreateLitMaterial($"{MaterialDir}/M_GlbFallback.mat", new Color(0.75f, 0.70f, 0.62f), null, null, 0.35f, 0.05f, Vector2.one);
            Material vfxShockwaveMat = CreateDoubleSidedAdditiveUnlitMaterial($"{MaterialDir}/M_VfxShockwave.mat", shockwaveRingTex, Color.white);
            Material vfxSlashMat = CreateDoubleSidedAdditiveUnlitMaterial($"{MaterialDir}/M_VfxSlash.mat", combatSlashTex, Color.white);
            Material boardCardFrameMat = CreateLitMaterial($"{MaterialDir}/M_BoardCardFrame.mat", Color.white, null, null, 0.68f, 0.82f, Vector2.one);
            Material boardCardArtMat = CreateLitMaterial($"{MaterialDir}/M_BoardCardArt.mat", Color.white, null, null, 0.35f, 0.05f, Vector2.one);
            Material boardCardAuraMat = CreateDoubleSidedAdditiveUnlitMaterial($"{MaterialDir}/M_BoardCardAura.mat", slotPlaqueTex, Color.white);
            Material graveSoilMat = CreateLitMaterial($"{MaterialDir}/M_GraveSoil.mat", new Color(0.14f, 0.11f, 0.09f), paintedCourtyardDay, stoneNormal, 0.10f, 0.0f, new Vector2(2f, 2f), 0.35f);
            Material graveHeadstoneMat = CreateLitMaterial($"{MaterialDir}/M_GraveHeadstone.mat", new Color(0.42f, 0.43f, 0.46f), null, carvedSandstoneNormal, 0.22f, 0.05f, Vector2.one, 0.45f);
            Material shovelIronMat = CreateLitMaterial($"{MaterialDir}/M_ShovelIron.mat", new Color(0.26f, 0.28f, 0.31f), null, null, 0.48f, 0.78f, Vector2.one);
            Material shovelWoodMat = CreateLitMaterial($"{MaterialDir}/M_ShovelWood.mat", new Color(0.36f, 0.23f, 0.13f), null, null, 0.24f, 0.0f, Vector2.one);
            Material graveRuneMat = CreateLitMaterial($"{MaterialDir}/M_GraveRune.mat", new Color(0.26f, 0.28f, 0.32f), null, null, 0.36f, 0.12f, Vector2.one);
            graveRuneMat.SetColor("_EmissionColor", Color.black);
            graveRuneMat.EnableKeyword("_EMISSION");
            EditorUtility.SetDirty(graveRuneMat);

            // 3. Create URP Volume Profile
            VolumeProfile volumeProfile = CreateOrUpdateVolumeProfile();

            // 4. Create new clean Scene
            Scene scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);

            // Heroic 42-deg Tabletop Camera matching the concept art perspective
            GameObject camGo = new GameObject("Main Camera");
            camGo.tag = "MainCamera";
            camGo.transform.position = new Vector3(0f, 10.2f, -11.4f);
            camGo.transform.rotation = Quaternion.Euler(42.0f, 0f, 0f);
            Camera cam = camGo.AddComponent<Camera>();
            cam.fieldOfView = 36f;
            cam.nearClipPlane = 0.3f;
            cam.farClipPlane = 140f;
            cam.allowHDR = true;
            camGo.AddComponent<AudioListener>();
            var urpCamData = camGo.AddComponent<UniversalAdditionalCameraData>();
            urpCamData.renderPostProcessing = true;
            urpCamData.antialiasing = AntialiasingMode.FastApproximateAntialiasing;
            ArenaCameraShake camShake = camGo.AddComponent<ArenaCameraShake>();

            // Directional Light
            GameObject lightGo = new GameObject("Directional Light");
            Light dirLight = lightGo.AddComponent<Light>();
            dirLight.type = LightType.Directional;
            dirLight.shadows = LightShadows.Soft;
            dirLight.shadowStrength = 0.80f;

            // Global Volume
            GameObject volumeGo = new GameObject("Global Volume");
            Volume volume = volumeGo.AddComponent<Volume>();
            volume.isGlobal = true;
            volume.sharedProfile = volumeProfile;

            // Reflection Probe
            GameObject probeGo = new GameObject("ArenaReflectionProbe");
            probeGo.transform.position = new Vector3(0f, 3.8f, 0f);
            ReflectionProbe probe = probeGo.AddComponent<ReflectionProbe>();
            probe.mode = ReflectionProbeMode.Realtime;
            probe.refreshMode = ReflectionProbeRefreshMode.OnAwake;
            probe.timeSlicingMode = ReflectionProbeTimeSlicingMode.NoTimeSlicing;
            probe.resolution = 256;
            probe.size = new Vector3(30f, 14f, 22f);

            // Arena Root
            GameObject arenaRoot = new GameObject("ArenaRoot");
            List<Renderer> stoneSurfaceRenderers = new List<Renderer>();
            List<Renderer> waterRenderers = new List<Renderer>();
            List<Renderer> foliageTintRenderers = new List<Renderer>();
            List<Renderer> vistaRenderers = new List<Renderer>();

            // Courtyard + Natural Stepped Water Canals + Cliffside Living 2D Panorama Vista
            BuildCourtyardAndCanals(
                arenaRoot.transform,
                stoneCourtyardWingMat,
                stoneCourtyardBridgeMat,
                darkStoneMat,
                carvedStoneTrimMat,
                goldMat,
                waterMat,
                vistaMat,
                stoneSurfaceRenderers,
                waterRenderers,
                vistaRenderers);

            // Raised Playable Board with Painted Surface
            BuildPlayableBoard(
                arenaRoot.transform,
                stoneBoardTopMat,
                carvedStoneTrimMat,
                bronzeMat,
                goldMat,
                stoneSurfaceRenderers);

            // Sculpted GLB + Asset Store Architecture, Back Temple Ruins & 3D Foliage
            BuildDioramaProps(
                arenaRoot.transform,
                carvedStoneTrimMat,
                stoneCourtyardBridgeMat,
                bronzeMat,
                runeSwirlMat,
                wispParticleMat,
                fallbackLitMat,
                leafyBushMesh,
                mossyVineMesh,
                foliageMat,
                stoneSurfaceRenderers,
                foliageTintRenderers);

            // 3 Hybrid Asset Store Braziers (SM_Brazier + URP PBR + Lights + Flames)
            List<Light> brazierLights = new List<Light>();
            List<ParticleSystem> brazierFlames = new List<ParticleSystem>();
            List<Renderer> brazierEmbers = new List<Renderer>();
            BuildBraziers(
                arenaRoot.transform,
                carvedStoneTrimMat,
                bronzeMat,
                brazierPbrMat,
                emberCoreMat,
                flameParticleMat,
                brazierLights,
                brazierFlames,
                brazierEmbers);

            // Central Inlaid Minimalist Bronze Astrolabe Ring + Subtle Rim Track VFX
            List<Renderer> ringRenderers = new List<Renderer>();
            List<ParticleSystem> ringParticles = new List<ParticleSystem>();
            BuildCentralAstrolabe(arenaRoot.transform, runeSwirlMat, wispParticleMat, bronzeMat, minimalAstrolabeMesh, ringRenderers, ringParticles);

            // 14 Etched Stone-Glass Card Slots (7 Player + 7 Opponent, center index = 3)
            List<ArenaSlotView> slotViews = new List<ArenaSlotView>();
            BuildCardSlots(arenaRoot.transform, slotPlaqueMat, slotCenterMat, slotViews);

            // Sculpted GLB Pedestals, Crypt Trays, 3D Graveyard Monuments, and 3D Stacked Decks
            BuildDeckAndGraveyardZones(
                arenaRoot.transform, deckEdgeMat, cardBackMat, fallbackLitMat,
                graveSoilMat, graveHeadstoneMat, darkStoneMat, shovelIronMat, shovelWoodMat, graveRuneMat,
                out Transform plyFieldShrine, out Transform oppFieldShrine,
                out Transform plyDeckAnchor, out Transform oppDeckAnchor,
                out Transform plyGyAnchor, out Transform oppGyAnchor);

            // Sky Light Beams (Board Spot Light + Volumetric Light Shafts + Atmospheric Motes)
            List<Renderer> lightShaftRenderers = new List<Renderer>();
            BuildSkyLightBeams(
                arenaRoot.transform,
                lightShaftMat,
                wispParticleMat,
                out Light boardSpotLight,
                out Transform lightShaftPivot,
                lightShaftRenderers,
                out ParticleSystem atmosphericMotes);

            // Controllers
            GameObject controllersGo = new GameObject("ArenaControllers");
            ArenaDayNightController dayNight = controllersGo.AddComponent<ArenaDayNightController>();
            dayNight.ConfigureReferences(
                dirLight,
                cam,
                volume,
                brazierLights.ToArray(),
                brazierFlames.ToArray(),
                ringRenderers.ToArray(),
                ringParticles.ToArray(),
                waterRenderers.ToArray(),
                slotViews.ToArray());
            dayNight.SetBrazierEmberRenderers(brazierEmbers.ToArray());
            dayNight.SetStoneSurfaceRenderers(stoneSurfaceRenderers.ToArray());
            dayNight.SetFoliageTintRenderers(foliageTintRenderers.ToArray());
            dayNight.SetVistaRenderers(vistaRenderers.ToArray());
            dayNight.ConfigureSkyBeams(boardSpotLight, lightShaftPivot, lightShaftRenderers.ToArray(), atmosphericMotes);

            // Frameless Celestial Dial HUD + EventSystem + Phase 3 1:1 HUD + Modals + WebSocket + RemoteMatchController
            ArenaDayNightUI ui = BuildDayNightHUD(dayNight, capsuleFrameSprite, orbGlowSprite, sunIconSprite, moonIconSprite, nodeDotSprite, lunarPhaseSprites, sunBeadRingSprite, finialStarSprite, out Transform hudCanvasTransform);
            dayNight.SetDayNightUI(ui);
            dayNight.ApplyImmediate(0f);

            BuildPhase3OnlineMatchSystems(
                hudCanvasTransform,
                controllersGo,
                dayNight,
                ui,
                cam,
                camShake,
                slotViews.ToArray(),
                wispParticleMat,
                vfxShockwaveMat,
                vfxSlashMat,
                boardCardFrameMat,
                boardCardArtMat,
                boardCardAuraMat,
                orbGlowSprite,
                plyFieldShrine,
                oppFieldShrine,
                plyDeckAnchor,
                oppDeckAnchor,
                plyGyAnchor,
                oppGyAnchor);

            EditorSceneManager.SaveScene(scene, ScenePath);
            SetBuildScene(ScenePath);
            AssetDatabase.SaveAssets();
            AssetDatabase.Refresh();
            Debug.Log("[TempleArenaBuilder] Built AAA Concept Fidelity TempleArena scene successfully.");
        }

        private static void BuildCourtyardAndCanals(
            Transform parent,
            Material courtyardWingMat,
            Material courtyardBridgeMat,
            Material darkStoneMat,
            Material curbStoneMat,
            Material goldMat,
            Material waterMat,
            Material vistaMat,
            List<Renderer> stoneSurfaceRenderers,
            List<Renderer> waterRenderers,
            List<Renderer> vistaRenderers)
        {
            GameObject env = new GameObject("CourtyardAndCanals");
            env.transform.SetParent(parent, false);

            // Cut rear courtyard cleanly at z = +4.42 behind the back balustrades to open a cliffside vista
            GameObject centerSlab = CreatePrimitive(PrimitiveType.Cube, "CenterCourtyardSlab", env.transform, new Vector3(0f, -0.45f, -3.79f), new Vector3(13.2f, 0.5f, 16.42f), courtyardBridgeMat);
            GameObject frontWing = CreatePrimitive(PrimitiveType.Cube, "FrontCourtyardWing", env.transform, new Vector3(0f, -0.45f, -7.8f), new Vector3(36f, 0.5f, 11.4f), courtyardWingMat);
            GameObject backWing = CreatePrimitive(PrimitiveType.Cube, "BackCourtyardWing", env.transform, new Vector3(0f, -0.45f, 3.66f), new Vector3(36f, 0.5f, 1.52f), courtyardWingMat);
            GameObject rearCliffRim = CreatePrimitive(PrimitiveType.Cube, "RearCliffTerraceRim", env.transform, new Vector3(0f, -0.22f, 4.46f), new Vector3(36f, 0.36f, 0.28f), curbStoneMat);
            CreatePrimitive(PrimitiveType.Cube, "RearCliffGoldTrim", env.transform, new Vector3(0f, -0.035f, 4.46f), new Vector3(36f, 0.03f, 0.09f), goldMat);
            stoneSurfaceRenderers.Add(centerSlab.GetComponent<Renderer>());
            stoneSurfaceRenderers.Add(frontWing.GetComponent<Renderer>());
            stoneSurfaceRenderers.Add(backWing.GetComponent<Renderer>());
            stoneSurfaceRenderers.Add(rearCliffRim.GetComponent<Renderer>());

            // Living 2D Panoramic Sky & Citadel Vista angled perpendicular to the 42-deg Main Camera
            GameObject vistaQuad = GameObject.CreatePrimitive(PrimitiveType.Quad);
            vistaQuad.name = "ArenaSkyVistaBackdrop";
            vistaQuad.transform.SetParent(env.transform, false);
            vistaQuad.transform.position = new Vector3(0f, -4.70f, 12.86f);
            vistaQuad.transform.rotation = Quaternion.Euler(42f, 0f, 0f);
            vistaQuad.transform.localScale = new Vector3(34.5f, 10.8f, 1f);
            Collider vistaCol = vistaQuad.GetComponent<Collider>();
            if (vistaCol != null) Object.DestroyImmediate(vistaCol);
            Renderer vistaRenderer = vistaQuad.GetComponent<Renderer>();
            if (vistaRenderer != null)
            {
                vistaRenderer.sharedMaterial = vistaMat;
                vistaRenderer.shadowCastingMode = ShadowCastingMode.Off;
                vistaRenderer.receiveShadows = false;
                vistaRenderers.Add(vistaRenderer);
            }

            // Canal recessed beds
            CreatePrimitive(PrimitiveType.Cube, "LeftCanalBed", env.transform, new Vector3(-11.8f, -0.95f, 0.4f), new Vector3(10.8f, 0.3f, 6.2f), darkStoneMat);
            CreatePrimitive(PrimitiveType.Cube, "RightCanalBed", env.transform, new Vector3(11.8f, -0.95f, 0.4f), new Vector3(10.8f, 0.3f, 6.2f), darkStoneMat);

            // Stepped 2-tier natural canal stone curbs
            CreatePrimitive(PrimitiveType.Cube, "LeftCanalCurbFront", env.transform, new Vector3(-11.4f, -0.22f, -2.15f), new Vector3(10.2f, 0.28f, 0.50f), curbStoneMat);
            CreatePrimitive(PrimitiveType.Cube, "LeftCanalCurbFrontLower", env.transform, new Vector3(-11.4f, -0.42f, -1.92f), new Vector3(10.2f, 0.22f, 0.32f), darkStoneMat);
            CreatePrimitive(PrimitiveType.Cube, "LeftCanalCurbBack", env.transform, new Vector3(-11.4f, -0.22f, 2.95f), new Vector3(10.2f, 0.28f, 0.50f), curbStoneMat);
            CreatePrimitive(PrimitiveType.Cube, "LeftCanalCurbBackLower", env.transform, new Vector3(-11.4f, -0.42f, 2.72f), new Vector3(10.2f, 0.22f, 0.32f), darkStoneMat);

            CreatePrimitive(PrimitiveType.Cube, "RightCanalCurbFront", env.transform, new Vector3(11.4f, -0.22f, -2.15f), new Vector3(10.2f, 0.28f, 0.50f), curbStoneMat);
            CreatePrimitive(PrimitiveType.Cube, "RightCanalCurbFrontLower", env.transform, new Vector3(11.4f, -0.42f, -1.92f), new Vector3(10.2f, 0.22f, 0.32f), darkStoneMat);
            CreatePrimitive(PrimitiveType.Cube, "RightCanalCurbBack", env.transform, new Vector3(11.4f, -0.22f, 2.95f), new Vector3(10.2f, 0.28f, 0.50f), curbStoneMat);
            CreatePrimitive(PrimitiveType.Cube, "RightCanalCurbBackLower", env.transform, new Vector3(11.4f, -0.42f, 2.72f), new Vector3(10.2f, 0.22f, 0.32f), darkStoneMat);

            // Gilded gold inlay trim along the ivory canal curbs
            CreatePrimitive(PrimitiveType.Cube, "LeftCanalGoldFront", env.transform, new Vector3(-11.4f, -0.072f, -2.15f), new Vector3(10.15f, 0.022f, 0.075f), goldMat);
            CreatePrimitive(PrimitiveType.Cube, "LeftCanalGoldBack", env.transform, new Vector3(-11.4f, -0.072f, 2.95f), new Vector3(10.15f, 0.022f, 0.075f), goldMat);
            CreatePrimitive(PrimitiveType.Cube, "RightCanalGoldFront", env.transform, new Vector3(11.4f, -0.072f, -2.15f), new Vector3(10.15f, 0.022f, 0.075f), goldMat);
            CreatePrimitive(PrimitiveType.Cube, "RightCanalGoldBack", env.transform, new Vector3(11.4f, -0.072f, 2.95f), new Vector3(10.15f, 0.022f, 0.075f), goldMat);

            // Animated river water surfaces
            GameObject leftWater = CreatePrimitive(PrimitiveType.Plane, "LeftCanalWater", env.transform, new Vector3(-11.4f, -0.34f, 0.4f), new Vector3(1.02f, 1f, 0.52f), waterMat, false);
            GameObject rightWater = CreatePrimitive(PrimitiveType.Plane, "RightCanalWater", env.transform, new Vector3(11.4f, -0.34f, 0.4f), new Vector3(1.02f, 1f, 0.52f), waterMat, false);
            waterRenderers.Add(leftWater.GetComponent<Renderer>());
            waterRenderers.Add(rightWater.GetComponent<Renderer>());
        }

        private static void BuildPlayableBoard(
            Transform parent,
            Material boardTopMat,
            Material trimStoneMat,
            Material bronzeMat,
            Material goldMat,
            List<Renderer> stoneSurfaceRenderers)
        {
            GameObject board = new GameObject("PlayableBoard");
            board.transform.SetParent(parent, false);

            GameObject slab = CreatePrimitive(PrimitiveType.Cube, "BoardSlab", board.transform, new Vector3(0f, -0.15f, 0f), new Vector3(11.4f, 0.28f, 7.0f), trimStoneMat);
            GameObject plinth = CreatePrimitive(PrimitiveType.Cube, "BoardPlinth", board.transform, new Vector3(0f, -0.24f, 0f), new Vector3(12.0f, 0.16f, 7.6f), trimStoneMat);
            stoneSurfaceRenderers.Add(slab.GetComponent<Renderer>());
            stoneSurfaceRenderers.Add(plinth.GetComponent<Renderer>());

            GameObject topQuad = CreatePrimitive(PrimitiveType.Quad, "BoardTopSurface", board.transform, new Vector3(0f, -0.004f, 0f), new Vector3(11.4f, 7.0f, 1f), boardTopMat, false);
            topQuad.transform.rotation = Quaternion.Euler(90f, 0f, 0f);
            stoneSurfaceRenderers.Add(topQuad.GetComponent<Renderer>());

            // Inner gilded gold trim rails framing the dark-slate tabletop
            CreatePrimitive(PrimitiveType.Cube, "TrimNorth", board.transform, new Vector3(0f, 0.01f, 3.46f), new Vector3(11.4f, 0.042f, 0.09f), goldMat);
            CreatePrimitive(PrimitiveType.Cube, "TrimSouth", board.transform, new Vector3(0f, 0.01f, -3.46f), new Vector3(11.4f, 0.042f, 0.09f), goldMat);
            CreatePrimitive(PrimitiveType.Cube, "TrimWest", board.transform, new Vector3(-5.66f, 0.01f, 0f), new Vector3(0.09f, 0.042f, 7.0f), goldMat);
            CreatePrimitive(PrimitiveType.Cube, "TrimEast", board.transform, new Vector3(5.66f, 0.01f, 0f), new Vector3(0.09f, 0.042f, 7.0f), goldMat);

            // Outer gilded gold border along the ivory board plinth
            CreatePrimitive(PrimitiveType.Cube, "PlinthGoldNorth", board.transform, new Vector3(0f, -0.152f, 3.77f), new Vector3(12.02f, 0.026f, 0.06f), goldMat);
            CreatePrimitive(PrimitiveType.Cube, "PlinthGoldSouth", board.transform, new Vector3(0f, -0.152f, -3.77f), new Vector3(12.02f, 0.026f, 0.06f), goldMat);
            CreatePrimitive(PrimitiveType.Cube, "PlinthGoldWest", board.transform, new Vector3(-5.97f, -0.152f, 0f), new Vector3(0.06f, 0.026f, 7.60f), goldMat);
            CreatePrimitive(PrimitiveType.Cube, "PlinthGoldEast", board.transform, new Vector3(5.97f, -0.152f, 0f), new Vector3(0.06f, 0.026f, 7.60f), goldMat);

            // Center divider line stopping cleanly around the central astrolabe ring
            CreatePrimitive(PrimitiveType.Cube, "CenterLineLeft", board.transform, new Vector3(-3.735f, 0.012f, 0f), new Vector3(3.33f, 0.018f, 0.045f), goldMat);
            CreatePrimitive(PrimitiveType.Cube, "CenterLineRight", board.transform, new Vector3(3.735f, 0.012f, 0f), new Vector3(3.33f, 0.018f, 0.045f), goldMat);

            GameObject leftDiamond = CreatePrimitive(PrimitiveType.Cube, "CenterDiamondLeft", board.transform, new Vector3(-5.42f, 0.016f, 0f), new Vector3(0.16f, 0.024f, 0.16f), goldMat);
            leftDiamond.transform.rotation = Quaternion.Euler(0f, 45f, 0f);
            GameObject rightDiamond = CreatePrimitive(PrimitiveType.Cube, "CenterDiamondRight", board.transform, new Vector3(5.42f, 0.016f, 0f), new Vector3(0.16f, 0.024f, 0.16f), goldMat);
            rightDiamond.transform.rotation = Quaternion.Euler(0f, 45f, 0f);
        }

        private static void BuildDioramaProps(
            Transform parent,
            Material stonePierMat,
            Material courtyardStepMat,
            Material bronzeMat,
            Material runeSwirlMat,
            Material wispMat,
            Material fallbackMat,
            Mesh leafyBushMesh,
            Mesh mossyVineMesh,
            Material foliageMat,
            List<Renderer> stoneSurfaceRenderers,
            List<Renderer> foliageTintRenderers)
        {
            GameObject arch = new GameObject("SculptedTempleDiorama");
            arch.transform.SetParent(parent, false);

            // 4 Board Corner Ornaments
            float cx = 5.75f;
            float cz = 3.55f;
            ApplyWhiteMarblePropOverride(InstantiateFittedModel($"{ModelsDir}/board_corner_ornament.glb", "CornerOrnament_NW", arch.transform, new Vector3(-cx, -0.02f, cz), new Vector3(0.75f, 0.28f, 0.75f), 0f, fallbackMat), "CornerOrnament", stoneSurfaceRenderers);
            ApplyWhiteMarblePropOverride(InstantiateFittedModel($"{ModelsDir}/board_corner_ornament.glb", "CornerOrnament_NE", arch.transform, new Vector3(cx, -0.02f, cz), new Vector3(0.75f, 0.28f, 0.75f), 90f, fallbackMat), "CornerOrnament", stoneSurfaceRenderers);
            ApplyWhiteMarblePropOverride(InstantiateFittedModel($"{ModelsDir}/board_corner_ornament.glb", "CornerOrnament_SE", arch.transform, new Vector3(cx, -0.02f, -cz), new Vector3(0.75f, 0.28f, 0.75f), 180f, fallbackMat), "CornerOrnament", stoneSurfaceRenderers);
            ApplyWhiteMarblePropOverride(InstantiateFittedModel($"{ModelsDir}/board_corner_ornament.glb", "CornerOrnament_SW", arch.transform, new Vector3(-cx, -0.02f, -cz), new Vector3(0.75f, 0.28f, 0.75f), -90f, fallbackMat), "CornerOrnament", stoneSurfaceRenderers);

            // 2 Tall Left Colonnade Columns seated on stepped stone piers
            GameObject pier1 = CreatePrimitive(PrimitiveType.Cube, "ColumnPier_LeftFront", arch.transform, new Vector3(-6.95f, -0.35f, -1.95f), new Vector3(1.85f, 0.35f, 1.85f), stonePierMat);
            GameObject pier2 = CreatePrimitive(PrimitiveType.Cube, "ColumnPier_LeftMid", arch.transform, new Vector3(-7.35f, -0.35f, 1.05f), new Vector3(1.90f, 0.35f, 1.90f), stonePierMat);
            stoneSurfaceRenderers.Add(pier1.GetComponent<Renderer>());
            stoneSurfaceRenderers.Add(pier2.GetComponent<Renderer>());

            ApplyWhiteMarblePropOverride(InstantiateFittedModel($"{ModelsDir}/temple_column_tall.glb", "Column_Tall_LeftFront", arch.transform, new Vector3(-6.95f, -0.18f, -1.95f), new Vector3(1.38f, 4.65f, 1.38f), -12f, fallbackMat), "ColumnTall", stoneSurfaceRenderers);
            ApplyWhiteMarblePropOverride(InstantiateFittedModel($"{ModelsDir}/temple_column_tall.glb", "Column_Tall_LeftMid", arch.transform, new Vector3(-7.35f, -0.18f, 1.05f), new Vector3(1.42f, 4.95f, 1.42f), 24f, fallbackMat), "ColumnTall", stoneSurfaceRenderers);

            // Broken Fluted Pillars (bottom-right, back-left) + Tall Marble Column (back-right, balancing left colonnade)
            ApplyWhiteMarblePropOverride(InstantiateFittedModel($"{ModelsDir}/temple_pillar_broken.glb", "Pillar_Broken_FrontRight", arch.transform, new Vector3(6.75f, -0.20f, -2.55f), new Vector3(1.35f, 1.55f, 1.35f), 14f, fallbackMat), "PillarBroken", stoneSurfaceRenderers);
            ApplyWhiteMarblePropOverride(InstantiateFittedModel($"{ModelsDir}/temple_pillar_broken.glb", "Pillar_Broken_BackLeft", arch.transform, new Vector3(-6.35f, -0.20f, 3.85f), new Vector3(1.25f, 1.75f, 1.25f), 20f, fallbackMat), "PillarBroken", stoneSurfaceRenderers);
            GameObject pierBackRight = CreatePrimitive(PrimitiveType.Cube, "ColumnPier_BackRight", arch.transform, new Vector3(6.55f, -0.35f, 3.75f), new Vector3(1.75f, 0.35f, 1.75f), stonePierMat);
            stoneSurfaceRenderers.Add(pierBackRight.GetComponent<Renderer>());
            ApplyWhiteMarblePropOverride(InstantiateFittedModel($"{ModelsDir}/temple_column_tall.glb", "Column_Tall_BackRight", arch.transform, new Vector3(6.55f, -0.18f, 3.75f), new Vector3(1.38f, 4.75f, 1.38f), -22f, fallbackMat), "ColumnTall", stoneSurfaceRenderers);

            // Balustrade Railings along back & side edges
            ApplyWhiteMarblePropOverride(InstantiateFittedModel($"{ModelsDir}/temple_balustrade.glb", "Balustrade_BackLeft", arch.transform, new Vector3(-3.35f, -0.18f, 3.92f), new Vector3(3.15f, 1.05f, 0.45f), 0f, fallbackMat), "Balustrade", stoneSurfaceRenderers);
            ApplyWhiteMarblePropOverride(InstantiateFittedModel($"{ModelsDir}/temple_balustrade.glb", "Balustrade_BackCenter", arch.transform, new Vector3(0f, -0.18f, 3.92f), new Vector3(3.15f, 1.05f, 0.45f), 0f, fallbackMat), "Balustrade", stoneSurfaceRenderers);
            ApplyWhiteMarblePropOverride(InstantiateFittedModel($"{ModelsDir}/temple_balustrade.glb", "Balustrade_BackRight", arch.transform, new Vector3(3.35f, -0.18f, 3.92f), new Vector3(3.15f, 1.05f, 0.45f), 0f, fallbackMat), "Balustrade", stoneSurfaceRenderers);
            ApplyWhiteMarblePropOverride(InstantiateFittedModel($"{ModelsDir}/temple_balustrade.glb", "Balustrade_RightBack", arch.transform, new Vector3(6.22f, -0.18f, 1.95f), new Vector3(2.90f, 1.05f, 0.45f), 90f, fallbackMat), "Balustrade", stoneSurfaceRenderers);
            ApplyWhiteMarblePropOverride(InstantiateFittedModel($"{ModelsDir}/temple_balustrade.glb", "Balustrade_RightFront", arch.transform, new Vector3(6.22f, -0.18f, -0.85f), new Vector3(2.70f, 1.05f, 0.45f), 90f, fallbackMat), "Balustrade", stoneSurfaceRenderers);
            ApplyWhiteMarblePropOverride(InstantiateFittedModel($"{ModelsDir}/temple_balustrade.glb", "Balustrade_LeftSide", arch.transform, new Vector3(-6.22f, -0.18f, 0.75f), new Vector3(3.10f, 1.05f, 0.45f), 90f, fallbackMat), "Balustrade", stoneSurfaceRenderers);

            // Heraldic Compass Banner (back-left) framing the open cliffside vista
            InstantiateFittedModel($"{ModelsDir}/heraldic_compass_banner.glb", "HeraldicBanner_Left", arch.transform, new Vector3(-5.85f, -0.18f, 2.75f), new Vector3(1.15f, 3.35f, 0.85f), 16f, fallbackMat);

            // Pro Nature Biome 3-Tier Pine & Broadleaf Forest Canopy + Layered 3D Overgrowth
            BuildProNatureForestAndOvergrowth(arch.transform, fallbackMat, foliageTintRenderers);
        }

        private static void BuildProNatureForestAndOvergrowth(
            Transform parent,
            Material fallbackMat,
            List<Renderer> foliageTintRenderers)
        {
            ProNatureBiomeUrpSetup.StageAssets();

            GameObject vegRoot = new GameObject("ProNatureForestOvergrowth");
            vegRoot.transform.SetParent(parent, false);

            string prefabsDir = ProNatureBiomeUrpSetup.PrefabsDir;
            string treeGreenPrefab = $"{prefabsDir}/Trees/Trees/ST_Tree_01_LOD0.prefab";
            string treePinePrefab = $"{prefabsDir}/Trees/Pines/ST_Pine_01_LOD0.prefab";
            string bushPrefab = $"{prefabsDir}/Bushes/ST_Bush_01_LOD0.prefab";
            string grassPrefab = $"{prefabsDir}/Grass/Grass_03.prefab";
            string flowerPrefab = $"{ProNatureBiomeUrpSetup.WildflowerRoot}/Prefabs/UNS_Flower.prefab";
            string[] rockPrefabs =
            {
                $"{prefabsDir}/Rocks/ST_Rock_02_LOD0.prefab",
                $"{prefabsDir}/Rocks/ST_Rock_03_LOD0.prefab",
                $"{prefabsDir}/Rocks/ST_Rock_04_LOD0.prefab",
                $"{prefabsDir}/Rocks/ST_Rock_05_LOD0.prefab",
                $"{prefabsDir}/Rocks/ST_Rock_06_LOD0.prefab",
            };

            Material treeEmeraldMat = AssetDatabase.LoadAssetAtPath<Material>($"{ProNatureBiomeUrpSetup.CuratedMatDir}/M_PNB_Tree_LushEmerald.mat");
            Material bushDeepMat = AssetDatabase.LoadAssetAtPath<Material>($"{ProNatureBiomeUrpSetup.CuratedMatDir}/M_PNB_Bush_DeepEmerald.mat");
            Material grassDeepMat = AssetDatabase.LoadAssetAtPath<Material>($"{ProNatureBiomeUrpSetup.CuratedMatDir}/M_PNB_Grass_DeepMoss.mat");
            Material[] flowerMats =
            {
                AssetDatabase.LoadAssetAtPath<Material>($"{ProNatureBiomeUrpSetup.WildflowerRoot}/Materials/UNS_Flower.mat"),
                AssetDatabase.LoadAssetAtPath<Material>($"{ProNatureBiomeUrpSetup.CuratedMatDir}/M_PNB_Flower_CoralRed.mat"),
                AssetDatabase.LoadAssetAtPath<Material>($"{ProNatureBiomeUrpSetup.CuratedMatDir}/M_PNB_Flower_SunGold.mat"),
            };

            // 1. Tier 1 — Optical-Illusion Camera Canopy (inner/middle trees removed; near-camera side trees pulled outward so trunks barely peek)
            SpawnCameraCanopyTree(treeGreenPrefab, "Canopy_TopLeft_Upper", vegRoot.transform, -1.04f, 0.85f, 10.2f, new Vector3(4.6f, 5.2f, 4.6f), new Vector3(8f, 24f, -18f), fallbackMat, foliageTintRenderers, treeEmeraldMat);
            SpawnCameraCanopyTree(treeGreenPrefab, "Canopy_TopLeft_Edge", vegRoot.transform, -1.16f, 0.36f, 10.8f, new Vector3(4.4f, 5.0f, 4.4f), new Vector3(5f, -48f, -16f), fallbackMat, foliageTintRenderers, treeEmeraldMat);

            SpawnCameraCanopyTree(treeGreenPrefab, "Canopy_TopRight_Upper", vegRoot.transform, +1.03f, 0.85f, 10.2f, new Vector3(4.7f, 5.3f, 4.7f), new Vector3(8f, -28f, +18f), fallbackMat, foliageTintRenderers, treeEmeraldMat);
            SpawnCameraCanopyTree(treeGreenPrefab, "Canopy_TopRight_Edge", vegRoot.transform, +1.15f, 0.36f, 10.8f, new Vector3(4.5f, 5.1f, 4.5f), new Vector3(5f, 58f, +16f), fallbackMat, foliageTintRenderers, treeEmeraldMat);

            // 2. Tier 2 — Grounded Perimeter Temple Grove (all lush emerald green, outside left/right canals so Column_Tall_BackRight & Graveyard stay 100% open)
            var groveTrees = new (string prefab, string name, Vector3 pos, Vector3 size, float rotY)[]
            {
                (treeGreenPrefab, "Grove_Left_Broadleaf",  new Vector3(-9.60f, -0.24f,  3.35f), new Vector3(4.2f, 4.8f, 4.2f),  28f),
                (treePinePrefab,  "Grove_Left_Pine",       new Vector3(-9.85f, -0.30f, -2.55f), new Vector3(3.6f, 6.2f, 3.6f),  15f),
                (treeGreenPrefab, "Grove_Right_Broadleaf", new Vector3( 9.55f, -0.24f,  3.35f), new Vector3(4.3f, 4.9f, 4.3f), -35f),
                (treePinePrefab,  "Grove_Right_Pine",      new Vector3( 9.80f, -0.30f, -2.55f), new Vector3(3.6f, 6.2f, 3.6f), -22f),
            };
            for (int i = 0; i < groveTrees.Length; i++)
            {
                var gt = groveTrees[i];
                GameObject tree = InstantiateFittedModel(gt.prefab, gt.name, vegRoot.transform, gt.pos, gt.size, gt.rotY, fallbackMat, true);
                if (tree != null)
                    PrepareProNatureInstance(tree, foliageTintRenderers, treeEmeraldMat);
            }

            // 3. Tier 3 — Natural Layered 3D Overgrowth Clusters
            // 3a. Sculpted Rocks anchored at column piers, canal curbs & balustrade joints
            var rocks = new (int idx, Vector3 pos, Vector3 size, float rotY)[]
            {
                (0, new Vector3(-7.65f, -0.26f, -1.65f), new Vector3(0.95f, 0.58f, 0.85f),  18f),
                (1, new Vector3(-8.05f, -0.26f,  1.45f), new Vector3(1.05f, 0.62f, 0.92f), -42f),
                (2, new Vector3(-6.75f, -0.22f,  3.55f), new Vector3(0.82f, 0.55f, 0.78f),  72f),
                (3, new Vector3(-7.90f, -0.22f,  3.10f), new Vector3(0.95f, 0.60f, 0.88f), -18f),
                (4, new Vector3(-8.20f, -0.22f, -2.25f), new Vector3(1.00f, 0.62f, 0.90f), 110f),
                (0, new Vector3( 7.50f, -0.22f,  3.10f), new Vector3(0.98f, 0.60f, 0.88f), -65f),
                (1, new Vector3( 6.85f, -0.22f,  3.60f), new Vector3(0.80f, 0.55f, 0.76f),  35f),
                (2, new Vector3( 8.20f, -0.22f, -2.25f), new Vector3(1.02f, 0.64f, 0.92f), -95f),
                (3, new Vector3( 7.20f, -0.24f, -2.75f), new Vector3(0.85f, 0.56f, 0.80f),  48f),
                (4, new Vector3( 6.35f, -0.22f,  0.55f), new Vector3(0.68f, 0.55f, 0.68f), 130f),
                (1, new Vector3(-6.35f, -0.22f, -0.45f), new Vector3(0.65f, 0.55f, 0.65f), -30f),
                (4, new Vector3( 7.65f, -0.24f, -3.45f), new Vector3(0.90f, 0.58f, 0.84f),  12f),
            };
            for (int i = 0; i < rocks.Length; i++)
            {
                var rk = rocks[i];
                GameObject rock = InstantiateFittedModel(rockPrefabs[rk.idx % rockPrefabs.Length], $"PNB_Rock_{i + 1}", vegRoot.transform, rk.pos, rk.size, rk.rotY, fallbackMat, false);
                if (rock != null)
                    PrepareProNatureInstance(rock, null);
            }

            // 3b. Fluffy 3D Bushes (alternating sunlit green & deep emerald)
            var bushes = new (Vector3 pos, float scale, float rotY, bool deep)[]
            {
                (new Vector3( 7.35f, -0.20f,  3.50f), 1.38f,  15f, false),
                (new Vector3( 8.35f, -0.20f,  3.10f), 1.15f, -52f, true),
                (new Vector3( 6.95f, -0.20f,  2.75f), 0.92f, 118f, false),
                (new Vector3(-6.85f, -0.20f,  3.65f), 1.24f,  44f, true),
                (new Vector3(-7.75f, -0.20f,  3.25f), 1.12f, -24f, false),
                (new Vector3(-6.25f, -0.20f, -2.10f), 1.08f,  68f, true),
                (new Vector3(-7.45f, -0.20f, -3.15f), 1.42f,  25f, false),
                (new Vector3(-8.25f, -0.20f, -2.85f), 1.05f, -78f, true),
                (new Vector3(-6.45f, -0.20f,  1.25f), 1.10f, -40f, false),
                (new Vector3(-7.35f, -0.20f,  0.85f), 0.88f,  95f, true),
                (new Vector3( 7.45f, -0.20f, -3.15f), 1.38f, -30f, false),
                (new Vector3( 8.20f, -0.20f, -2.85f), 1.05f,  58f, true),
                (new Vector3( 6.30f, -0.20f, -1.95f), 1.12f, 110f, true),
                (new Vector3( 6.45f, -0.20f,  1.45f), 0.82f, -64f, false),
                (new Vector3(-4.85f, -0.20f,  3.92f), 0.68f,  82f, true),
                (new Vector3(-1.75f, -0.20f,  3.94f), 0.65f, -18f, false),
                (new Vector3( 1.85f, -0.20f,  3.92f), 0.68f,  34f, true),
                (new Vector3( 4.95f, -0.20f,  3.92f), 0.70f, -52f, false),
            };
            for (int i = 0; i < bushes.Length; i++)
            {
                var bs = bushes[i];
                Vector3 sz = new Vector3(bs.scale, bs.scale * 0.92f, bs.scale);
                GameObject bush = InstantiateFittedModel(bushPrefab, $"PNB_Bush_{i + 1}", vegRoot.transform, bs.pos, sz, bs.rotY, fallbackMat, true);
                if (bush != null)
                    PrepareProNatureInstance(bush, foliageTintRenderers, bs.deep ? bushDeepMat : null);
            }

            // 3c. Dense 3D Grass Clump Ribbons (~48 clumps in organic clusters outside playable board)
            var grasses = new (Vector3 pos, float scale, float rotY, bool deep)[]
            {
                // Back balustrade base & stone seams (z = 3.82..4.18, flanking vista)
                (new Vector3(-5.15f, -0.20f, 3.88f), 0.85f,  12f, false),
                (new Vector3(-4.60f, -0.20f, 4.10f), 0.98f,  58f, true),
                (new Vector3(-3.95f, -0.20f, 3.96f), 0.78f, -34f, false),
                (new Vector3(-3.30f, -0.20f, 4.14f), 0.90f,  88f, true),
                (new Vector3(-2.55f, -0.20f, 4.02f), 0.74f, -62f, false),
                (new Vector3(-1.90f, -0.20f, 4.12f), 0.86f,  25f, true),
                (new Vector3(-1.45f, -0.20f, 3.86f), 0.70f, -15f, false),
                (new Vector3( 1.45f, -0.20f, 3.88f), 0.72f,  42f, true),
                (new Vector3( 2.05f, -0.20f, 4.12f), 0.88f, -72f, false),
                (new Vector3( 2.75f, -0.20f, 3.98f), 0.78f,  18f, true),
                (new Vector3( 3.45f, -0.20f, 4.14f), 0.92f, -45f, false),
                (new Vector3( 4.15f, -0.20f, 3.96f), 0.84f,  66f, true),
                (new Vector3( 4.75f, -0.20f, 4.10f), 0.96f, -22f, false),
                (new Vector3( 5.25f, -0.20f, 3.88f), 0.88f,  95f, true),
                // Left balustrade base & column piers
                (new Vector3(-6.12f, -0.20f,  3.25f), 0.92f,  18f, false),
                (new Vector3(-6.15f, -0.20f,  2.35f), 0.98f, -55f, true),
                (new Vector3(-6.18f, -0.20f,  1.55f), 0.86f,  74f, false),
                (new Vector3(-6.15f, -0.20f,  0.45f), 0.80f, -14f, true),
                (new Vector3(-6.16f, -0.20f, -0.55f), 0.90f,  38f, false),
                (new Vector3(-6.12f, -0.20f, -1.45f), 0.84f, -66f, true),
                (new Vector3(-6.75f, -0.20f, -2.75f), 1.08f,  22f, false),
                (new Vector3(-6.95f, -0.20f, -3.20f), 0.95f, -84f, true),
                // Right balustrade base & column piers
                (new Vector3( 6.14f, -0.20f,  3.20f), 0.94f, -28f, true),
                (new Vector3( 6.16f, -0.20f,  2.40f), 1.00f,  64f, false),
                (new Vector3( 6.15f, -0.20f,  1.45f), 0.84f, -42f, true),
                (new Vector3( 6.18f, -0.20f,  0.40f), 0.78f,  16f, false),
                (new Vector3( 6.16f, -0.20f, -0.65f), 0.92f, -84f, true),
                (new Vector3( 6.14f, -0.20f, -1.55f), 0.88f,  52f, false),
                (new Vector3( 6.80f, -0.20f, -2.85f), 1.06f, -18f, true),
                (new Vector3( 7.05f, -0.20f, -3.35f), 0.94f,  77f, false),
                // Left & right canal stone curbs (|x| in [6.8, 9.4], z near -2.10 & +2.92)
                (new Vector3(-7.25f, -0.20f,  2.95f), 1.04f,  14f, false),
                (new Vector3(-8.15f, -0.20f,  2.90f), 1.12f, -48f, true),
                (new Vector3(-8.95f, -0.20f,  2.98f), 0.98f,  86f, false),
                (new Vector3(-7.50f, -0.20f, -2.12f), 1.05f, -32f, true),
                (new Vector3(-8.45f, -0.20f, -2.08f), 1.15f,  44f, false),
                (new Vector3(-9.25f, -0.20f, -2.15f), 0.96f, -75f, true),
                (new Vector3( 7.20f, -0.20f,  2.92f), 1.08f, -25f, false),
                (new Vector3( 8.10f, -0.20f,  2.96f), 1.15f,  58f, true),
                (new Vector3( 9.00f, -0.20f,  2.88f), 1.00f, -64f, false),
                (new Vector3( 7.55f, -0.20f, -2.10f), 1.04f,  35f, true),
                (new Vector3( 8.45f, -0.20f, -2.14f), 1.12f, -52f, false),
                (new Vector3( 9.25f, -0.20f, -2.06f), 0.95f,  92f, true),
                // Outer front courtyard stone cracks (cleanly outside BoardPlinth)
                (new Vector3(-5.10f, -0.20f, -3.98f), 0.62f,  15f, false),
                (new Vector3(-4.65f, -0.20f, -4.06f), 0.56f, -48f, true),
                (new Vector3( 5.10f, -0.20f, -3.98f), 0.62f,  68f, true),
                (new Vector3( 4.65f, -0.20f, -4.06f), 0.56f, -22f, false),
                (new Vector3(-7.60f, -0.20f, -3.70f), 0.92f,  88f, true),
                (new Vector3( 7.60f, -0.20f, -3.70f), 0.92f, -38f, false),
            };
            for (int i = 0; i < grasses.Length; i++)
            {
                var gr = grasses[i];
                float jx = gr.scale * (0.92f + ((i * 19) % 5) * 0.04f);
                float jy = gr.scale * (0.85f + ((i * 13) % 4) * 0.06f);
                float jz = gr.scale * (0.92f + ((i * 23) % 5) * 0.04f);
                GameObject grass = InstantiateFittedModel(grassPrefab, $"PNB_Grass_{i + 1}", vegRoot.transform, gr.pos, new Vector3(jx, jy, jz), gr.rotY, fallbackMat, false);
                if (grass != null)
                    PrepareProNatureInstance(grass, foliageTintRenderers, gr.deep ? grassDeepMat : null);
            }

            // 3d. 3D Wildflower Accents (cycling Lavender, Coral-Red, and Sun-Gold)
            var flowers = new (Vector3 pos, float scale, float rotY)[]
            {
                (new Vector3(-6.05f, -0.20f, -2.35f), 0.52f,  20f),
                (new Vector3(-6.95f, -0.20f, -3.45f), 0.62f, -45f),
                (new Vector3(-7.85f, -0.20f, -2.75f), 0.56f,  72f),
                (new Vector3(-6.05f, -0.20f,  1.65f), 0.48f,  65f),
                (new Vector3(-7.55f, -0.20f,  3.15f), 0.58f, -70f),
                (new Vector3(-6.55f, -0.20f,  3.78f), 0.54f,  33f),
                (new Vector3(-4.85f, -0.20f,  3.82f), 0.46f, -15f),
                (new Vector3(-3.15f, -0.20f,  3.96f), 0.44f,  84f),
                (new Vector3(-1.55f, -0.20f,  3.88f), 0.46f,  40f),
                (new Vector3( 1.95f, -0.20f,  3.86f), 0.48f, -60f),
                (new Vector3( 3.65f, -0.20f,  3.96f), 0.45f,  14f),
                (new Vector3( 5.05f, -0.20f,  3.82f), 0.50f,  28f),
                (new Vector3( 7.15f, -0.20f,  3.35f), 0.64f, -32f),
                (new Vector3( 8.05f, -0.20f,  2.85f), 0.58f,  92f),
                (new Vector3( 6.08f, -0.20f,  0.95f), 0.46f,  75f),
                (new Vector3( 6.08f, -0.20f, -1.65f), 0.52f, -25f),
                (new Vector3( 7.15f, -0.20f, -3.40f), 0.60f,  52f),
                (new Vector3( 7.95f, -0.20f, -2.75f), 0.55f, -88f),
                (new Vector3(-5.05f, -0.20f, -3.96f), 0.42f,  18f),
                (new Vector3( 5.05f, -0.20f, -3.96f), 0.42f, -44f),
            };
            for (int i = 0; i < flowers.Length; i++)
            {
                var fl = flowers[i];
                GameObject flower = InstantiateFittedModel(flowerPrefab, $"PNB_Flower_{i + 1}", vegRoot.transform, fl.pos, Vector3.one * fl.scale, fl.rotY, fallbackMat, true);
                if (flower != null)
                    PrepareProNatureInstance(flower, foliageTintRenderers, flowerMats[i % flowerMats.Length], addRigidSway: true, swayAmp: 1.25f, swayPhase: i * 0.77f);
            }
        }

        private static void SpawnCameraCanopyTree(
            string prefabPath,
            string name,
            Transform parent,
            float ndcX,
            float ndcY,
            float depth,
            Vector3 targetSize,
            Vector3 eulerDeg,
            Material fallbackMat,
            List<Renderer> foliageTintRenderers,
            Material foliageOverrideMat = null)
        {
            Vector3 camPos = new Vector3(0f, 10.2f, -11.4f);
            Quaternion camRot = Quaternion.Euler(42f, 0f, 0f);
            float tanHalfV = Mathf.Tan(18f * Mathf.Deg2Rad);
            float tanHalfH = tanHalfV * (16f / 9f);
            Vector3 targetCrownWorld = camPos + camRot * new Vector3(ndcX * depth * tanHalfH, ndcY * depth * tanHalfV, depth);

            GameObject tree = InstantiateFittedModel(prefabPath, name, parent, Vector3.zero, targetSize, 0f, fallbackMat, true);
            if (tree == null) return;

            // Spin around vertical trunk first, then lean crown in world space so trunks always stay off-screen
            tree.transform.rotation = Quaternion.Euler(eulerDeg.x, 0f, eulerDeg.z) * Quaternion.Euler(0f, eulerDeg.y, 0f);
            Renderer[] rs = tree.GetComponentsInChildren<Renderer>(true);
            if (rs.Length > 0)
            {
                Bounds b = CalculateWorldBounds(rs);
                Vector3 crownCenter = Vector3.Lerp(b.center, new Vector3(b.center.x, b.max.y, b.center.z), 0.42f);
                tree.transform.position += (targetCrownWorld - crownCenter);
            }

            PrepareProNatureInstance(tree, foliageTintRenderers, foliageOverrideMat);
        }

        private static void PrepareProNatureInstance(
            GameObject go,
            List<Renderer> foliageTintRenderers,
            Material foliageOverrideMat = null,
            bool addRigidSway = false,
            float swayAmp = 1.0f,
            float swayPhase = 0f)
        {
            if (go == null) return;

            Collider[] cols = go.GetComponentsInChildren<Collider>(true);
            for (int i = 0; i < cols.Length; i++)
                Object.DestroyImmediate(cols[i]);

            Transform[] allTransforms = go.GetComponentsInChildren<Transform>(true);
            for (int i = 0; i < allTransforms.Length; i++)
            {
                GameObjectEntityClearStatic(allTransforms[i].gameObject);
            }

            LODGroup lodGroup = go.GetComponentInChildren<LODGroup>(true);
            if (lodGroup != null)
            {
                LOD[] lods = lodGroup.GetLODs();
                if (lods.Length > 0)
                {
                    lods[lods.Length - 1].screenRelativeTransitionHeight = 0.001f;
                    lodGroup.SetLODs(lods);
                }
            }

            Renderer[] rs = go.GetComponentsInChildren<Renderer>(true);
            for (int i = 0; i < rs.Length; i++)
            {
                Renderer r = rs[i];
                r.shadowCastingMode = ShadowCastingMode.On;
                r.receiveShadows = true;

                if (foliageOverrideMat != null)
                {
                    Material[] mats = r.sharedMaterials;
                    if (mats.Length == 1)
                    {
                        mats[0] = foliageOverrideMat;
                        r.sharedMaterials = mats;
                    }
                    else
                    {
                        bool replaced = false;
                        for (int m = 0; m < mats.Length; m++)
                        {
                            Material sm = mats[m];
                            if (sm == null) continue;
                            bool isPetalSlot = sm.name.IndexOf("Flower", System.StringComparison.OrdinalIgnoreCase) >= 0 &&
                                               sm.name.IndexOf("Leaf", System.StringComparison.OrdinalIgnoreCase) < 0;
                            bool isTreeLeafSlot = sm.name.IndexOf("Foliage", System.StringComparison.OrdinalIgnoreCase) >= 0 ||
                                                  sm.name.IndexOf("Autumn", System.StringComparison.OrdinalIgnoreCase) >= 0;
                            if (isPetalSlot || isTreeLeafSlot)
                            {
                                mats[m] = foliageOverrideMat;
                                replaced = true;
                            }
                        }
                        if (replaced)
                            r.sharedMaterials = mats;
                    }
                }

                if (foliageTintRenderers != null)
                    foliageTintRenderers.Add(r);
            }

            if (addRigidSway)
            {
                ArenaFoliageSway sway = go.AddComponent<ArenaFoliageSway>();
                sway.Configure(swayAmp, 1.15f, swayPhase);
            }
        }

        private static void GameObjectEntityClearStatic(GameObject go)
        {
            go.isStatic = false;
            GameObjectUtility.SetStaticEditorFlags(go, 0);
        }

        private static void BuildUpperRightObservatoryShrine(
            Transform parent,
            Material courtyardMat,
            Material trimMat,
            Material bronzeMat,
            Material runeSwirlMat,
            Material wispMat,
            Material fallbackMat,
            List<Renderer> stoneSurfaceRenderers)
        {
            GameObject shrine = new GameObject("UpperRightObservatoryShrine");
            shrine.transform.SetParent(parent, false);
            Vector3 shrineCenter = new Vector3(7.85f, -0.20f, 6.15f);
            shrine.transform.position = shrineCenter;

            // Stepped stone terrace plinth (world-UV stone surfaces added for Day/Night tinting)
            GameObject baseStep = CreatePrimitive(PrimitiveType.Cube, "ObservatoryShrine_Step1", shrine.transform, new Vector3(0f, 0.08f, 0f), new Vector3(2.85f, 0.16f, 2.75f), courtyardMat);
            GameObject midStep = CreatePrimitive(PrimitiveType.Cube, "ObservatoryShrine_Step2", shrine.transform, new Vector3(0f, 0.22f, 0f), new Vector3(1.85f, 0.14f, 1.85f), trimMat);
            midStep.transform.localRotation = Quaternion.Euler(0f, 45f, 0f);
            stoneSurfaceRenderers.Add(baseStep.GetComponent<Renderer>());
            stoneSurfaceRenderers.Add(midStep.GetComponent<Renderer>());

            // Sculpted altar pedestal base + broken temple pillar flanks
            InstantiateFittedModel($"{ModelsDir}/field_shrine_pedestal.glb", "ObservatoryShrine_Pedestal", shrine.transform, shrineCenter + new Vector3(0f, 0.29f, 0f), new Vector3(1.15f, 0.24f, 1.15f), 25f, fallbackMat);
            ApplyWhiteMarblePropOverride(InstantiateFittedModel($"{ModelsDir}/temple_pillar_broken.glb", "ObservatoryShrine_PillarBack", shrine.transform, shrineCenter + new Vector3(0.95f, 0.16f, 0.95f), new Vector3(0.75f, 1.55f, 0.75f), -32f, fallbackMat), "PillarBroken", stoneSurfaceRenderers);
            ApplyWhiteMarblePropOverride(InstantiateFittedModel($"{ModelsDir}/sun_obelisk_marker.glb", "ObservatoryShrine_Obelisk", shrine.transform, shrineCenter + new Vector3(-1.05f, 0.16f, 0.85f), new Vector3(0.55f, 1.75f, 0.55f), 22f, fallbackMat), "SunObelisk", stoneSurfaceRenderers);

            // Floating 3-axis Celestial Astrolabe Gimbal above the altar
            Mesh gimbalMesh = AssetDatabase.LoadAssetAtPath<Mesh>("Assets/Art/Meshes/LobbyAstrolabeGimbal.asset");
            Material gimbalMat = AssetDatabase.LoadAssetAtPath<Material>("Assets/Art/Materials/Lobby/M_LobbyAstrolabeRing.mat") ?? bronzeMat;
            Material coreMat = AssetDatabase.LoadAssetAtPath<Material>("Assets/Art/Materials/Lobby/M_LobbyAstrolabeCore.mat") ?? bronzeMat;

            GameObject astroRoot = new GameObject("ObservatoryShrine_Astrolabe");
            astroRoot.transform.SetParent(shrine.transform, false);
            astroRoot.transform.localPosition = new Vector3(0f, 1.48f, 0f);
            astroRoot.transform.localRotation = Quaternion.Euler(20f, -24f, 6f);

            Transform outerT = null;
            Transform midT = null;
            Transform innerT = null;
            List<Renderer> ringRends = new List<Renderer>();
            if (gimbalMesh != null)
            {
                outerT = CreateShrineMeshObj("OuterRing", astroRoot.transform, gimbalMesh, bronzeMat, Vector3.one * 0.88f, new Vector3(90f, 0f, 0f)).transform;
                midT = CreateShrineMeshObj("MidGimbal", astroRoot.transform, gimbalMesh, gimbalMat, Vector3.one * 0.67f, new Vector3(52f, 24f, 0f)).transform;
                innerT = CreateShrineMeshObj("InnerGimbal", astroRoot.transform, gimbalMesh, gimbalMat, Vector3.one * 0.46f, new Vector3(-38f, 64f, 28f)).transform;
                ringRends.Add(outerT.GetComponent<Renderer>());
                ringRends.Add(midT.GetComponent<Renderer>());
                ringRends.Add(innerT.GetComponent<Renderer>());
            }

            GameObject swirlObj = CreatePrimitive(PrimitiveType.Quad, "ObservatoryShrine_Swirl", astroRoot.transform, Vector3.zero, new Vector3(1.65f, 1.65f, 1f), runeSwirlMat, false);
            ringRends.Add(swirlObj.GetComponent<Renderer>());

            GameObject coreOrb = CreatePrimitive(PrimitiveType.Sphere, "ObservatoryShrine_CoreOrb", astroRoot.transform, Vector3.zero, new Vector3(0.30f, 0.30f, 0.30f), coreMat, false);

            // Calm rising arcane starlight motes over the shrine
            GameObject motesGo = new GameObject("ObservatoryShrine_Motes");
            motesGo.transform.SetParent(shrine.transform, false);
            motesGo.transform.localPosition = new Vector3(0f, 1.35f, 0f);
            ParticleSystem ps = motesGo.AddComponent<ParticleSystem>();
            var main = ps.main;
            main.duration = 5f;
            main.loop = true;
            main.startLifetime = new ParticleSystem.MinMaxCurve(2.2f, 3.8f);
            main.startSpeed = new ParticleSystem.MinMaxCurve(0.10f, 0.28f);
            main.startSize = new ParticleSystem.MinMaxCurve(0.04f, 0.09f);
            main.startColor = new ParticleSystem.MinMaxGradient(new Color(1.0f, 0.84f, 0.45f, 0.55f), new Color(0.75f, 0.88f, 1.0f, 0.45f));
            main.simulationSpace = ParticleSystemSimulationSpace.World;
            main.playOnAwake = true;
            var emission = ps.emission;
            emission.rateOverTime = 8f;
            var shape = ps.shape;
            shape.shapeType = ParticleSystemShapeType.Sphere;
            shape.radius = 1.25f;
            var psRend = motesGo.GetComponent<ParticleSystemRenderer>();
            psRend.sharedMaterial = wispMat;
            psRend.renderMode = ParticleSystemRenderMode.Billboard;

            ArenaObservatoryShrineAnimator anim = shrine.AddComponent<ArenaObservatoryShrineAnimator>();
            anim.Configure(
                astroRoot.transform,
                outerT, midT, innerT, swirlObj.transform,
                new[] { coreOrb.GetComponent<Renderer>() },
                ringRends.ToArray());
        }

        private static GameObject CreateShrineMeshObj(string name, Transform parent, Mesh mesh, Material mat, Vector3 scale, Vector3 euler)
        {
            GameObject go = new GameObject(name);
            go.transform.SetParent(parent, false);
            go.transform.localScale = scale;
            go.transform.localRotation = Quaternion.Euler(euler);
            MeshFilter mf = go.AddComponent<MeshFilter>();
            mf.sharedMesh = mesh;
            MeshRenderer mr = go.AddComponent<MeshRenderer>();
            mr.sharedMaterial = mat;
            mr.shadowCastingMode = ShadowCastingMode.Off;
            mr.receiveShadows = true;
            return go;
        }

        private static void SpawnAssetStoreBush(
            string name,
            Transform parent,
            Vector3 basePos,
            Vector3 targetSize,
            float yRotDeg,
            Material fallbackMat,
            List<Renderer> tintRenderers)
        {
            GameObject bush = InstantiateFittedModel(AssetStoreBushPrefab, name, parent, basePos, targetSize, yRotDeg, fallbackMat, true);
            if (bush == null) return;

            ArenaFoliageSway sway = bush.AddComponent<ArenaFoliageSway>();
            sway.Configure(1.1f, 1.15f, yRotDeg * 0.05f);

            Renderer[] renderers = bush.GetComponentsInChildren<Renderer>(true);
            for (int i = 0; i < renderers.Length; i++)
                tintRenderers.Add(renderers[i]);
        }

        private static void SpawnFoliageMesh(
            string name,
            Transform parent,
            Vector3 pos,
            Vector3 scale,
            float yRotDeg,
            Mesh mesh,
            Material mat,
            float swayAmp,
            float phase,
            List<Renderer> tintRenderers)
        {
            GameObject go = new GameObject(name);
            go.transform.SetParent(parent, false);
            go.transform.position = pos;
            go.transform.rotation = Quaternion.Euler(0f, yRotDeg, 0f);
            go.transform.localScale = scale;

            MeshFilter mf = go.AddComponent<MeshFilter>();
            mf.sharedMesh = mesh;
            MeshRenderer mr = go.AddComponent<MeshRenderer>();
            mr.sharedMaterial = mat;
            mr.shadowCastingMode = ShadowCastingMode.On;
            mr.receiveShadows = true;

            ArenaFoliageSway sway = go.AddComponent<ArenaFoliageSway>();
            sway.Configure(swayAmp, 1.25f, phase);

            tintRenderers.Add(mr);
        }

        private readonly struct PolytopePlacement
        {
            public readonly string PrefabPath;
            public readonly string Name;
            public readonly Vector3 BasePos;
            public readonly Vector3 TargetSize;
            public readonly Vector3 Euler;
            public readonly bool UniformScale;
            public readonly float SwayAmp;

            public PolytopePlacement(string prefabPath, string name, Vector3 basePos, Vector3 targetSize, Vector3 euler, bool uniformScale = true, float swayAmp = 0f)
            {
                PrefabPath = prefabPath;
                Name = name;
                BasePos = basePos;
                TargetSize = targetSize;
                Euler = euler;
                UniformScale = uniformScale;
                SwayAmp = swayAmp;
            }
        }

        private static void BuildPolytopeAbandonedNature(Transform parent, Material fallbackMat, List<Renderer> foliageTintRenderers)
        {
            GameObject natureRoot = new GameObject("PolytopeAbandonedNature");
            natureRoot.transform.SetParent(parent, false);
            EnsureFolder(PolytopeFallbackMatDir);

            PolytopePlacement[] placements =
            {
                // 1. Outer perimeter trees & weathered standing Menhirs (frame background cleanly inside viewport without blocking HUD bars)
                new PolytopePlacement(PtTreeFruitGreen, "PT_Tree_FruitGreen_BackLeft", new Vector3(-7.75f, -0.20f, 5.95f), new Vector3(3.15f, 3.85f, 3.15f), new Vector3(0f, 22f, 0f)),
                new PolytopePlacement(PtTreePineDead, "PT_Tree_PineDead_BackRight", new Vector3(9.80f, -0.20f, 6.85f), new Vector3(2.45f, 3.75f, 2.45f), new Vector3(0f, -38f, 0f)),
                new PolytopePlacement(PtTreeFruitDead, "PT_Tree_FruitDead_MidLeft", new Vector3(-9.15f, -0.20f, 4.35f), new Vector3(2.75f, 3.45f, 2.75f), new Vector3(0f, 64f, 0f)),
                new PolytopePlacement(PtRockMenhir, "PT_Menhir_BackLeft", new Vector3(-6.45f, -0.24f, 6.85f), new Vector3(1.10f, 2.20f, 1.00f), new Vector3(0f, 28f, 5f)),
                new PolytopePlacement(PtRockMenhir, "PT_Menhir_BackRight", new Vector3(6.20f, -0.24f, 4.75f), new Vector3(1.00f, 1.90f, 0.90f), new Vector3(0f, -32f, -6f)),

                // 2. Weathered stumps & fallen logs on outer ruins
                new PolytopePlacement(PtStumpFruit, "PT_Stump_BackCenterRight", new Vector3(1.55f, 0.18f, 6.95f), new Vector3(0.95f, 0.58f, 0.95f), new Vector3(0f, 15f, 0f)),
                new PolytopePlacement(PtLogsPine, "PT_FallenLogs_BackLeft", new Vector3(-4.45f, 0.00f, 5.55f), new Vector3(1.65f, 0.52f, 0.85f), new Vector3(0f, 24f, 0f), uniformScale: false),
                new PolytopePlacement(PtStumpPine, "PT_Stump_RightOuter", new Vector3(8.45f, -0.20f, 4.35f), new Vector3(0.85f, 0.50f, 0.85f), new Vector3(0f, -44f, 0f)),

                // 3. Balanced green + dead shrubs with gentle wind sway
                new PolytopePlacement(PtShrubGreen, "PT_ShrubGreen_BackLeft", new Vector3(-5.75f, 0.00f, 5.25f), new Vector3(1.10f, 0.84f, 1.10f), new Vector3(0f, 18f, 0f), swayAmp: 1.05f),
                new PolytopePlacement(PtShrubGreen, "PT_ShrubGreen_BackMid", new Vector3(0.85f, 0.18f, 6.45f), new Vector3(1.05f, 0.80f, 1.05f), new Vector3(0f, -42f, 0f), swayAmp: 0.95f),
                new PolytopePlacement(PtShrubGreen, "PT_ShrubGreen_BackRight", new Vector3(7.95f, -0.20f, 3.85f), new Vector3(1.12f, 0.84f, 1.12f), new Vector3(0f, 75f, 0f), swayAmp: 1.05f),
                new PolytopePlacement(PtShrubDead, "PT_ShrubDead_BackRight", new Vector3(6.05f, 0.18f, 6.25f), new Vector3(1.00f, 0.78f, 1.00f), new Vector3(0f, -24f, 0f), swayAmp: 0.85f),
                new PolytopePlacement(PtShrubDead, "PT_ShrubDead_LeftWing", new Vector3(-7.85f, -0.20f, 4.35f), new Vector3(1.04f, 0.80f, 1.04f), new Vector3(0f, 52f, 0f), swayAmp: 0.85f),
                new PolytopePlacement(PtShrubDead, "PT_ShrubDead_RightFront", new Vector3(8.10f, -0.20f, -2.55f), new Vector3(0.96f, 0.75f, 0.96f), new Vector3(0f, -68f, 0f), swayAmp: 0.80f),

                // 4. River rock piles & weathered stone rubble (no glowing ore)
                new PolytopePlacement(PtRockRiverPile, "PT_RiverRocks_LeftBank", new Vector3(-7.65f, -0.20f, 3.05f), new Vector3(1.15f, 0.45f, 0.98f), new Vector3(0f, 14f, 0f), uniformScale: false),
                new PolytopePlacement(PtRockRiverPile, "PT_RiverRocks_RightBank", new Vector3(7.35f, -0.20f, 3.08f), new Vector3(1.15f, 0.45f, 0.98f), new Vector3(0f, -36f, 0f), uniformScale: false),
                new PolytopePlacement(PtRockRiverPile, "PT_RiverRocks_LowerLeft", new Vector3(-8.45f, -0.20f, -2.25f), new Vector3(1.18f, 0.46f, 0.96f), new Vector3(0f, 62f, 0f), uniformScale: false),
                new PolytopePlacement(PtRockRiverPile, "PT_RiverRocks_BackStep", new Vector3(3.55f, 0.00f, 4.78f), new Vector3(1.10f, 0.42f, 0.92f), new Vector3(0f, -18f, 0f), uniformScale: false),
                new PolytopePlacement(PtRockGeneric, "PT_RockGeneric_LeftCorner", new Vector3(-5.95f, -0.20f, 4.45f), new Vector3(0.90f, 0.52f, 0.85f), new Vector3(0f, 41f, 0f)),
                new PolytopePlacement(PtRockGeneric, "PT_RockGeneric_BackRight", new Vector3(5.95f, 0.00f, 5.10f), new Vector3(0.88f, 0.50f, 0.82f), new Vector3(0f, -55f, 0f)),

                // 5. Crack-sprouting grass tufts along balustrade seams, steps, and solid canal curbs (none in water)
                new PolytopePlacement(PtGrassTuft, "PT_Grass_BackSeam_1", new Vector3(-4.85f, -0.20f, 4.18f), new Vector3(0.76f, 0.38f, 0.76f), new Vector3(0f, 12f, 0f), swayAmp: 1.35f),
                new PolytopePlacement(PtGrassTuft, "PT_Grass_BackSeam_2", new Vector3(-1.65f, -0.20f, 4.22f), new Vector3(0.68f, 0.34f, 0.68f), new Vector3(0f, 48f, 0f), swayAmp: 1.40f),
                new PolytopePlacement(PtGrassTuft, "PT_Grass_BackSeam_3", new Vector3(1.65f, -0.20f, 4.20f), new Vector3(0.72f, 0.36f, 0.72f), new Vector3(0f, -28f, 0f), swayAmp: 1.30f),
                new PolytopePlacement(PtGrassTuft, "PT_Grass_BackSeam_4", new Vector3(4.85f, -0.20f, 4.18f), new Vector3(0.74f, 0.37f, 0.74f), new Vector3(0f, 84f, 0f), swayAmp: 1.35f),
                new PolytopePlacement(PtGrassTuft, "PT_Grass_Step_Left", new Vector3(-3.25f, 0.00f, 5.75f), new Vector3(0.82f, 0.40f, 0.82f), new Vector3(0f, -15f, 0f), swayAmp: 1.25f),
                new PolytopePlacement(PtGrassTuft, "PT_Grass_Step_Right", new Vector3(2.35f, 0.00f, 5.45f), new Vector3(0.74f, 0.36f, 0.74f), new Vector3(0f, 36f, 0f), swayAmp: 1.35f),
                new PolytopePlacement(PtGrassTuft, "PT_Grass_Step_Top", new Vector3(0.20f, 0.18f, 6.75f), new Vector3(0.78f, 0.38f, 0.78f), new Vector3(0f, -62f, 0f), swayAmp: 1.25f),
                new PolytopePlacement(PtGrassTuft, "PT_Grass_LeftPier", new Vector3(-5.95f, -0.20f, -1.65f), new Vector3(0.66f, 0.33f, 0.66f), new Vector3(0f, 24f, 0f), swayAmp: 1.45f),
                new PolytopePlacement(PtGrassTuft, "PT_Grass_LeftBank", new Vector3(-7.95f, -0.20f, 3.25f), new Vector3(0.72f, 0.35f, 0.72f), new Vector3(0f, -45f, 0f), swayAmp: 1.35f),
                new PolytopePlacement(PtGrassTuft, "PT_Grass_RightBank", new Vector3(7.45f, -0.20f, 3.35f), new Vector3(0.70f, 0.35f, 0.70f), new Vector3(0f, 68f, 0f), swayAmp: 1.35f),

                // 6. Subtle poppy flower accents (sparse splashes of natural color)
                new PolytopePlacement(PtFlowerPoppy, "PT_Poppy_BackLeft", new Vector3(-5.45f, 0.00f, 5.05f), new Vector3(0.54f, 0.44f, 0.54f), new Vector3(0f, 18f, 0f), swayAmp: 1.50f),
                new PolytopePlacement(PtFlowerPoppy, "PT_Poppy_BackRight", new Vector3(2.75f, 0.00f, 5.35f), new Vector3(0.50f, 0.40f, 0.50f), new Vector3(0f, -34f, 0f), swayAmp: 1.45f),
                new PolytopePlacement(PtFlowerPoppy, "PT_Poppy_LowerLeft", new Vector3(-7.55f, -0.20f, -2.65f), new Vector3(0.52f, 0.42f, 0.52f), new Vector3(0f, 52f, 0f), swayAmp: 1.40f),
                new PolytopePlacement(PtFlowerPoppy, "PT_Poppy_CanalRight", new Vector3(7.65f, -0.20f, 3.55f), new Vector3(0.50f, 0.40f, 0.50f), new Vector3(0f, -72f, 0f), swayAmp: 1.40f),

                // 7. Woodland mushrooms in damp stone corners
                new PolytopePlacement(PtMushroom, "PT_Mushroom_BackLog", new Vector3(-4.15f, 0.00f, 5.25f), new Vector3(0.44f, 0.30f, 0.44f), new Vector3(0f, 25f, 0f)),
                new PolytopePlacement(PtMushroom, "PT_Mushroom_LeftPier", new Vector3(-6.18f, -0.20f, -1.55f), new Vector3(0.40f, 0.27f, 0.40f), new Vector3(0f, -48f, 0f)),
                new PolytopePlacement(PtMushroom, "PT_Mushroom_RuinsPlinth", new Vector3(4.85f, 0.495f, 6.15f), new Vector3(0.42f, 0.28f, 0.42f), new Vector3(0f, 64f, 0f)),
                new PolytopePlacement(PtMushroom, "PT_Mushroom_RightFront", new Vector3(7.25f, -0.20f, -2.45f), new Vector3(0.42f, 0.28f, 0.42f), new Vector3(0f, -18f, 0f))
            };

            for (int i = 0; i < placements.Length; i++)
            {
                if (placements[i].BasePos.z > 4.32f) continue;
                SpawnPolytopeProp(placements[i], natureRoot.transform, fallbackMat, i * 0.73f, foliageTintRenderers);
            }
        }

        private static void SpawnPolytopeProp(
            in PolytopePlacement placement,
            Transform parent,
            Material fallbackMat,
            float swayPhase,
            List<Renderer> foliageTintRenderers)
        {
            GameObject instance = InstantiateFittedModel(
                placement.PrefabPath,
                placement.Name,
                parent,
                placement.BasePos,
                placement.TargetSize,
                placement.Euler.y,
                fallbackMat,
                placement.UniformScale);
            if (instance == null) return;

            // Strip any imported mesh/box colliders so decorative nature never blocks card or board raycasts
            Collider[] colliders = instance.GetComponentsInChildren<Collider>(true);
            for (int i = 0; i < colliders.Length; i++)
            {
                if (colliders[i] != null)
                    Object.DestroyImmediate(colliders[i]);
            }

            if (Mathf.Abs(placement.Euler.x) > 0.01f || Mathf.Abs(placement.Euler.z) > 0.01f)
            {
                instance.transform.rotation = Quaternion.Euler(placement.Euler.x, placement.Euler.y, placement.Euler.z);
                Renderer[] tiltedRenderers = instance.GetComponentsInChildren<Renderer>(true);
                if (tiltedRenderers.Length > 0)
                {
                    Bounds b = CalculateWorldBounds(tiltedRenderers);
                    instance.transform.position += new Vector3(0f, placement.BasePos.y - b.min.y, 0f);
                }
            }

            SanitizePolytopeMaterials(instance, foliageTintRenderers);

            if (placement.SwayAmp > 0.01f)
            {
                ArenaFoliageSway sway = instance.AddComponent<ArenaFoliageSway>();
                sway.Configure(placement.SwayAmp, 1.15f, swayPhase);
            }
        }

        private static void SanitizePolytopeMaterials(GameObject instance, List<Renderer> foliageTintRenderers)
        {
            Renderer[] renderers = instance.GetComponentsInChildren<Renderer>(true);
            for (int rIdx = 0; rIdx < renderers.Length; rIdx++)
            {
                Renderer r = renderers[rIdx];
                if (r == null) continue;

                Material[] mats = r.sharedMaterials;
                bool changed = false;
                bool addedSimpleTintRenderer = false;

                for (int mIdx = 0; mIdx < mats.Length; mIdx++)
                {
                    Material mat = mats[mIdx];
                    bool needsFallback = mat == null || mat.shader == null || !mat.shader.isSupported || mat.shader.name == "Hidden/InternalErrorShader";
                    if (!needsFallback && mat.shader.name.StartsWith("Polytope Studio/", System.StringComparison.Ordinal))
                    {
                        Shader sh = mat.shader;
                        int sub = sh.subshaderCount;
                        bool hasUrpTag = false;
                        for (int s = 0; s < sub; s++)
                        {
                            string rp = sh.FindSubshaderTagValue(s, new ShaderTagId("RenderPipeline")).name;
                            if (rp == "UniversalPipeline")
                            {
                                hasUrpTag = true;
                                break;
                            }
                        }
                        if (!hasUrpTag)
                            needsFallback = true;
                    }

                    if (needsFallback)
                    {
                        mats[mIdx] = GetOrCreatePolytopeUrpFallbackMaterial(mat);
                        changed = true;
                        mat = mats[mIdx];
                    }
                    else if (mat != null && mat.HasProperty("_CUSTOMCOLORSTINTING") &&
                             (mat.name.Contains("Grass") || mat.name.Contains("Generic_Leaf") || mat.name.Contains("Generic_Tree_Leaves")))
                    {
                        // Mute vivid cartoon green into weathered olive-moss temple foliage without altering source Polytope assets
                        Material tuned = GetOrCreateTunedPolytopeVegetationMaterial(mat);
                        if (tuned != null)
                        {
                            mats[mIdx] = tuned;
                            changed = true;
                            mat = tuned;
                        }
                    }

                    // Only bind standard URP Lit fallbacks to foliageTintRenderers; Polytope custom shaders stay lit via scene lights cleanly
                    if (!addedSimpleTintRenderer && mat != null && mat.shader != null && mat.shader.name == "Universal Render Pipeline/Lit")
                    {
                        foliageTintRenderers.Add(r);
                        addedSimpleTintRenderer = true;
                    }
                }

                if (changed)
                    r.sharedMaterials = mats;
            }
        }

        private static Material GetOrCreatePolytopeUrpFallbackMaterial(Material sourceMat)
        {
            string matName = sourceMat != null ? sourceMat.name : "PT_Default";
            string fallbackPath = $"{PolytopeFallbackMatDir}/M_{matName}_URP.mat";
            Material existing = AssetDatabase.LoadAssetAtPath<Material>(fallbackPath);
            if (existing != null)
                return existing;

            bool isFoliageCutout = matName.Contains("Grass") || matName.Contains("Leaf") || matName.Contains("Leaves") || matName.Contains("Foliage") || matName.Contains("Poppy");
            Texture tex = sourceMat != null && sourceMat.HasProperty("_BaseTexture")
                ? sourceMat.GetTexture("_BaseTexture")
                : (sourceMat != null && sourceMat.HasProperty("_MainTex") ? sourceMat.GetTexture("_MainTex") : null);

            if (tex == null && matName.Contains("Grass")) tex = AssetDatabase.LoadAssetAtPath<Texture2D>($"{PolytopeTexturesDir}/PT_Grass_01.png");
            if (tex == null && matName.Contains("Poppy")) tex = AssetDatabase.LoadAssetAtPath<Texture2D>($"{PolytopeTexturesDir}/PT_Poppy_01.png");
            if (tex == null && matName.Contains("Rock")) tex = AssetDatabase.LoadAssetAtPath<Texture2D>($"{PolytopeTexturesDir}/PT_Rocks_01.png");
            if (tex == null && matName.Contains("Mushroom")) tex = AssetDatabase.LoadAssetAtPath<Texture2D>($"{PolytopeTexturesDir}/PT_Mushrooms_01.png");

            Material fallback = new Material(Shader.Find("Universal Render Pipeline/Lit"));
            fallback.SetTexture("_BaseMap", tex);
            fallback.SetColor("_BaseColor", isFoliageCutout ? new Color(0.92f, 0.94f, 0.88f, 1f) : Color.white);
            fallback.SetFloat("_Smoothness", isFoliageCutout ? 0.08f : 0.16f);
            fallback.SetFloat("_Metallic", 0f);
            if (isFoliageCutout)
            {
                fallback.SetFloat("_AlphaClip", 1f);
                fallback.SetFloat("_Cutoff", 0.45f);
                fallback.SetFloat("_Cull", 0f);
                fallback.EnableKeyword("_ALPHATEST_ON");
            }
            AssetDatabase.CreateAsset(fallback, fallbackPath);
            EditorUtility.SetDirty(fallback);
            return fallback;
        }

        private static Material GetOrCreateTunedPolytopeVegetationMaterial(Material sourceMat)
        {
            if (sourceMat == null) return null;
            string tunedPath = $"{PolytopeFallbackMatDir}/M_{sourceMat.name}_TempleMoss.mat";
            Material tuned = AssetDatabase.LoadAssetAtPath<Material>(tunedPath);
            if (tuned == null)
            {
                tuned = new Material(sourceMat);
                AssetDatabase.CreateAsset(tuned, tunedPath);
            }

            tuned.SetFloat("_CUSTOMCOLORSTINTING", 1f);
            tuned.SetColor("_TopColor", new Color(0.28f, 0.37f, 0.19f, 1f));
            tuned.SetColor("_GroundColor", new Color(0.13f, 0.18f, 0.09f, 1f));
            if (tuned.HasProperty("_Gradient")) tuned.SetFloat("_Gradient", 1.2f);
            EditorUtility.SetDirty(tuned);
            return tuned;
        }

        private static void BuildBraziers(
            Transform parent,
            Material stoneMat,
            Material bronzeMat,
            Material brazierPbrMat,
            Material emberMat,
            Material flameMat,
            List<Light> outLights,
            List<ParticleSystem> outFlames,
            List<Renderer> outEmbers)
        {
            GameObject root = new GameObject("Braziers");
            root.transform.SetParent(parent, false);

            GameObject brazierPrefab = AssetDatabase.LoadAssetAtPath<GameObject>(AssetStoreBrazierPrefab);

            Vector3[] positions =
            {
                new Vector3(-6.25f, 0.35f, 1.50f),
                new Vector3(-5.65f, 0.25f, 3.65f),
                new Vector3(8.25f, -0.18f, 3.35f)
            };

            for (int i = 0; i < positions.Length; i++)
            {
                GameObject brazier = new GameObject($"Brazier_{i + 1}");
                brazier.transform.SetParent(root.transform, false);
                brazier.transform.position = positions[i];

                float emberLocalY = 0.72f;
                if (brazierPrefab != null)
                {
                    // Seat sculpted SM_Brazier onto a solid carved stone temple pedestal
                    CreatePrimitive(PrimitiveType.Cube, "AltarStonePedestal", brazier.transform, new Vector3(0f, 0.16f, 0f), new Vector3(0.68f, 0.32f, 0.68f), stoneMat);
                    Vector3 modelBasePos = positions[i] + new Vector3(0f, 0.32f, 0f);
                    GameObject model = InstantiateFittedModel(
                        AssetStoreBrazierPrefab,
                        "SculptedBrazierModel",
                        brazier.transform,
                        modelBasePos,
                        new Vector3(0.88f, 0.85f, 0.88f),
                        i * 42f,
                        brazierPbrMat,
                        true);

                    if (model != null)
                    {
                        Renderer[] rs = model.GetComponentsInChildren<Renderer>(true);
                        for (int r = 0; r < rs.Length; r++)
                        {
                            Material[] mats = new Material[rs[r].sharedMaterials.Length];
                            for (int m = 0; m < mats.Length; m++)
                                mats[m] = brazierPbrMat;
                            rs[r].sharedMaterials = mats;
                        }
                        Bounds b = CalculateWorldBounds(rs);
                        emberLocalY = Mathf.Max(0.45f, (b.max.y - positions[i].y) * 0.86f);
                    }
                }
                else
                {
                    CreatePrimitive(PrimitiveType.Cube, "BasePlinth", brazier.transform, new Vector3(0f, 0.08f, 0f), new Vector3(0.56f, 0.16f, 0.56f), stoneMat);
                    CreatePrimitive(PrimitiveType.Cylinder, "ColumnStem", brazier.transform, new Vector3(0f, 0.30f, 0f), new Vector3(0.32f, 0.20f, 0.32f), stoneMat);
                    CreatePrimitive(PrimitiveType.Cylinder, "FireBowl", brazier.transform, new Vector3(0f, 0.58f, 0f), new Vector3(0.74f, 0.10f, 0.74f), bronzeMat);
                    emberLocalY = 0.65f;
                }

                GameObject ember = CreatePrimitive(PrimitiveType.Sphere, "EmberCore", brazier.transform, new Vector3(0f, emberLocalY, 0f), new Vector3(0.42f, 0.14f, 0.42f), emberMat, false);
                outEmbers.Add(ember.GetComponent<Renderer>());

                GameObject lightObj = new GameObject("FireLight");
                lightObj.transform.SetParent(brazier.transform, false);
                lightObj.transform.localPosition = new Vector3(0f, emberLocalY + 0.42f, 0f);
                Light fireLight = lightObj.AddComponent<Light>();
                fireLight.type = LightType.Point;
                fireLight.color = new Color(1.0f, 0.56f, 0.20f);
                fireLight.range = 12.0f;
                fireLight.intensity = 0f;
                fireLight.shadows = LightShadows.None;
                outLights.Add(fireLight);

                GameObject fxObj = new GameObject("FlameParticles");
                fxObj.transform.SetParent(brazier.transform, false);
                fxObj.transform.localPosition = new Vector3(0f, emberLocalY + 0.08f, 0f);
                ParticleSystem ps = ConfigureFlameParticleSystem(fxObj, flameMat);
                outFlames.Add(ps);
            }
        }

        private static ParticleSystem ConfigureFlameParticleSystem(GameObject target, Material mat)
        {
            ParticleSystem ps = target.AddComponent<ParticleSystem>();
            var main = ps.main;
            main.duration = 2.0f;
            main.loop = true;
            main.startLifetime = new ParticleSystem.MinMaxCurve(0.55f, 0.95f);
            main.startSpeed = new ParticleSystem.MinMaxCurve(0.95f, 1.85f);
            main.startSize = new ParticleSystem.MinMaxCurve(0.38f, 0.68f);
            main.startColor = new ParticleSystem.MinMaxGradient(new Color(1.0f, 0.75f, 0.25f, 0.9f), new Color(1.0f, 0.35f, 0.08f, 0.85f));
            main.simulationSpace = ParticleSystemSimulationSpace.World;
            main.playOnAwake = false;

            var emission = ps.emission;
            emission.rateOverTime = 24f;

            var shape = ps.shape;
            shape.shapeType = ParticleSystemShapeType.Cone;
            shape.angle = 14f;
            shape.radius = 0.16f;

            var sizeOverLifetime = ps.sizeOverLifetime;
            sizeOverLifetime.enabled = true;
            AnimationCurve sizeCurve = new AnimationCurve(
                new Keyframe(0f, 0.7f),
                new Keyframe(0.35f, 1.0f),
                new Keyframe(1f, 0.0f));
            sizeOverLifetime.size = new ParticleSystem.MinMaxCurve(1f, sizeCurve);

            var colorOverLifetime = ps.colorOverLifetime;
            colorOverLifetime.enabled = true;
            Gradient grad = new Gradient();
            grad.SetKeys(
                new[]
                {
                    new GradientColorKey(new Color(1.0f, 0.85f, 0.35f), 0f),
                    new GradientColorKey(new Color(1.0f, 0.42f, 0.10f), 0.55f),
                    new GradientColorKey(new Color(0.55f, 0.12f, 0.05f), 1f)
                },
                new[]
                {
                    new GradientAlphaKey(0.95f, 0f),
                    new GradientAlphaKey(0.75f, 0.5f),
                    new GradientAlphaKey(0f, 1f)
                });
            colorOverLifetime.color = new ParticleSystem.MinMaxGradient(grad);

            var renderer = target.GetComponent<ParticleSystemRenderer>();
            renderer.sharedMaterial = mat;
            renderer.renderMode = ParticleSystemRenderMode.Billboard;

            return ps;
        }

        private static void BuildCentralAstrolabe(
            Transform parent,
            Material runeSwirlMat,
            Material wispMat,
            Material bronzeMat,
            Mesh astrolabeMesh,
            List<Renderer> ringRenderers,
            List<ParticleSystem> ringParticles)
        {
            GameObject root = new GameObject("CentralAstrolabeRing");
            root.transform.SetParent(parent, false);
            root.transform.position = new Vector3(0f, 0.001f, 0f);

            // Sleek inlaid beveled bronze astrolabe ring flush with the stone board
            GameObject inlayRing = new GameObject("AstrolabeInlayRing");
            inlayRing.transform.SetParent(root.transform, false);
            inlayRing.transform.localPosition = Vector3.zero;
            MeshFilter ringMf = inlayRing.AddComponent<MeshFilter>();
            ringMf.sharedMesh = astrolabeMesh;
            MeshRenderer ringMr = inlayRing.AddComponent<MeshRenderer>();
            ringMr.sharedMaterial = bronzeMat;
            ringMr.shadowCastingMode = ShadowCastingMode.Off;
            ringMr.receiveShadows = true;

            // Level pivot so ArcaneRuneDisc rotates flat in world XZ plane around world Y, below card slots
            GameObject runeDiscPivot = new GameObject("RuneDiscPivot");
            runeDiscPivot.transform.SetParent(root.transform, false);
            runeDiscPivot.transform.localPosition = new Vector3(0f, 0.020f, 0f);
            runeDiscPivot.transform.localRotation = Quaternion.identity;

            // Subtle rim glow track gliding calmly along the inlaid bronze ring
            GameObject runeDisc = CreatePrimitive(PrimitiveType.Quad, "ArcaneRuneDisc", runeDiscPivot.transform, Vector3.zero, new Vector3(4.32f, 4.32f, 1f), runeSwirlMat, false);
            runeDisc.transform.localRotation = Quaternion.Euler(90f, 0f, 0f);
            ringRenderers.Add(runeDisc.GetComponent<Renderer>());

            ArenaRingAnimator ringAnim = root.AddComponent<ArenaRingAnimator>();
            ringAnim.Configure(null, runeDiscPivot.transform);

            // Sparse calm arcane wisp motes along the ring perimeter
            GameObject wispGo = new GameObject("ArcaneRingWisps");
            wispGo.transform.SetParent(root.transform, false);
            wispGo.transform.localPosition = new Vector3(0f, 0.03f, 0f);
            ParticleSystem ps = wispGo.AddComponent<ParticleSystem>();
            var main = ps.main;
            main.duration = 4f;
            main.loop = true;
            main.startLifetime = new ParticleSystem.MinMaxCurve(1.4f, 2.2f);
            main.startSpeed = new ParticleSystem.MinMaxCurve(0.20f, 0.42f);
            main.startSize = new ParticleSystem.MinMaxCurve(0.05f, 0.10f);
            main.startColor = new Color(1.0f, 0.78f, 0.30f, 0.40f);
            main.simulationSpace = ParticleSystemSimulationSpace.World;
            main.playOnAwake = true;

            var emission = ps.emission;
            emission.rateOverTime = 4f;

            var shape = ps.shape;
            shape.shapeType = ParticleSystemShapeType.Circle;
            shape.radius = 1.92f;
            shape.radiusThickness = 0.10f;
            shape.rotation = new Vector3(-90f, 0f, 0f);

            var psRenderer = wispGo.GetComponent<ParticleSystemRenderer>();
            psRenderer.sharedMaterial = wispMat;
            ringParticles.Add(ps);
        }

        private static void BuildCardSlots(
            Transform parent,
            Material normalPlaqueMat,
            Material centerPlaqueMat,
            List<ArenaSlotView> outSlots)
        {
            GameObject root = new GameObject("CardSlots");
            root.transform.SetParent(parent, false);

            // 7 columns per row matching Arcane Tavern rules & arenaSlotCoords.ts (index 3 is CENTER)
            float[] xCoords = { -3.9f, -2.6f, -1.3f, 0f, 1.3f, 2.6f, 3.9f };
            float[] zRows = { -1.04f, 1.04f };

            for (int row = 0; row < 2; row++)
            {
                bool isPlayer = row == 0;
                string sideLabel = isPlayer ? "Player" : "Opponent";

                for (int col = 0; col < xCoords.Length; col++)
                {
                    bool isCenter = col == 3;
                    GameObject slotGo = new GameObject($"Slot_{sideLabel}_{col}");
                    slotGo.transform.SetParent(root.transform, false);
                    slotGo.transform.position = new Vector3(xCoords[col], 0.028f, zRows[row]);

                    BoxCollider slotCol = slotGo.AddComponent<BoxCollider>();
                    slotCol.center = new Vector3(0f, 0.01f, 0f);
                    slotCol.size = new Vector3(1.06f, 0.08f, 1.36f);

                    GameObject plaque = CreatePrimitive(
                        PrimitiveType.Quad,
                        "EtchedPlaque",
                        slotGo.transform,
                        Vector3.zero,
                        new Vector3(1.06f, 1.36f, 1f),
                        isCenter ? centerPlaqueMat : normalPlaqueMat,
                        false);
                    plaque.transform.rotation = Quaternion.Euler(90f, 0f, 0f);

                    ArenaSlotView view = slotGo.AddComponent<ArenaSlotView>();
                    view.Configure(col, isPlayer, isCenter, plaque.GetComponent<Renderer>());
                    outSlots.Add(view);
                }
            }
        }

        private static void BuildDeckAndGraveyardZones(
            Transform parent,
            Material deckEdgeMat,
            Material cardBackMat,
            Material fallbackMat,
            Material graveSoilMat,
            Material graveHeadstoneMat,
            Material darkStoneMat,
            Material shovelIronMat,
            Material shovelWoodMat,
            Material graveRuneMat,
            out Transform playerFieldAnchor,
            out Transform opponentFieldAnchor,
            out Transform playerDeckAnchor,
            out Transform opponentDeckAnchor,
            out Transform playerGyAnchor,
            out Transform opponentGyAnchor)
        {
            GameObject root = new GameObject("DeckAndGraveyardZones");
            root.transform.SetParent(parent, false);

            // Player side (bottom-right back row cleanly separated from Slot 5/6)
            InstantiateFittedModel($"{ModelsDir}/field_shrine_pedestal.glb", "PlayerFieldShrineModel", root.transform, new Vector3(2.45f, -0.01f, -2.84f), new Vector3(1.12f, 0.14f, 1.06f), 0f, fallbackMat, false);
            playerFieldAnchor = CreateZoneCollider(root.transform, "PlayerFieldShrine", new Vector3(2.45f, 0.04f, -2.84f), new Vector3(1.12f, 0.24f, 1.06f));
            InstantiateFittedModel($"{ModelsDir}/deck_pedestal_cradle.glb", "PlayerDeckCradle", root.transform, new Vector3(3.70f, -0.01f, -2.84f), new Vector3(1.02f, 0.14f, 1.28f), 0f, fallbackMat, false);
            playerDeckAnchor = CreateDynamicDeckAnchor("PlayerDeckCards", root.transform, new Vector3(3.70f, 0.065f, -2.84f), deckEdgeMat, cardBackMat, true);
            InstantiateFittedModel($"{ModelsDir}/graveyard_crypt_tray.glb", "PlayerGraveyardTrayModel", root.transform, new Vector3(4.88f, -0.01f, -2.84f), new Vector3(1.00f, 0.14f, 1.28f), 0f, fallbackMat, false);
            playerGyAnchor = CreateZoneCollider(root.transform, "PlayerGraveyardTray", new Vector3(4.88f, 0.24f, -2.84f), new Vector3(1.06f, 0.56f, 1.32f));
            BuildGraveyardMonument(playerGyAnchor, true, graveSoilMat, graveHeadstoneMat, darkStoneMat, shovelIronMat, shovelWoodMat, graveRuneMat);

            // Opponent side (top-right back row cleanly separated from Slot 5/6)
            InstantiateFittedModel($"{ModelsDir}/field_shrine_pedestal.glb", "OpponentFieldShrineModel", root.transform, new Vector3(2.45f, -0.01f, 2.84f), new Vector3(1.12f, 0.14f, 1.06f), 180f, fallbackMat, false);
            opponentFieldAnchor = CreateZoneCollider(root.transform, "OpponentFieldShrine", new Vector3(2.45f, 0.04f, 2.84f), new Vector3(1.12f, 0.24f, 1.06f));
            InstantiateFittedModel($"{ModelsDir}/deck_pedestal_cradle.glb", "OpponentDeckCradle", root.transform, new Vector3(3.70f, -0.01f, 2.84f), new Vector3(1.02f, 0.14f, 1.28f), 180f, fallbackMat, false);
            opponentDeckAnchor = CreateDynamicDeckAnchor("OpponentDeckCards", root.transform, new Vector3(3.70f, 0.065f, 2.84f), deckEdgeMat, cardBackMat, false);
            InstantiateFittedModel($"{ModelsDir}/graveyard_crypt_tray.glb", "OpponentGraveyardTrayModel", root.transform, new Vector3(4.88f, -0.01f, 2.84f), new Vector3(1.00f, 0.14f, 1.28f), 180f, fallbackMat, false);
            opponentGyAnchor = CreateZoneCollider(root.transform, "OpponentGraveyardTray", new Vector3(4.88f, 0.24f, 2.84f), new Vector3(1.06f, 0.56f, 1.32f));
            BuildGraveyardMonument(opponentGyAnchor, false, graveSoilMat, graveHeadstoneMat, darkStoneMat, shovelIronMat, shovelWoodMat, graveRuneMat);
        }

        private static GameObject CreateNoColliderPrimitive(PrimitiveType type, string name, Transform parent, Vector3 localPos, Vector3 localEuler, Vector3 localScale, Material mat, bool castShadows = true)
        {
            GameObject go = GameObject.CreatePrimitive(type);
            go.name = name;
            Object.DestroyImmediate(go.GetComponent<Collider>());
            go.transform.SetParent(parent, false);
            go.transform.localPosition = localPos;
            go.transform.localRotation = Quaternion.Euler(localEuler);
            go.transform.localScale = localScale;
            Renderer r = go.GetComponent<Renderer>();
            if (mat != null) r.sharedMaterial = mat;
            r.shadowCastingMode = castShadows ? ShadowCastingMode.On : ShadowCastingMode.Off;
            r.receiveShadows = true;
            return go;
        }

        private static void BuildGraveyardMonument(
            Transform anchor,
            bool isPlayer,
            Material soilMat,
            Material headstoneMat,
            Material darkStoneMat,
            Material ironMat,
            Material woodMat,
            Material runeMat)
        {
            // 1. Soil mound nestled inside the stone crypt tray + soil clods
            CreateNoColliderPrimitive(PrimitiveType.Sphere, "SoilMound", anchor,
                new Vector3(0f, -0.17f, 0.02f), Vector3.zero, new Vector3(0.64f, 0.12f, 0.86f), soilMat);
            CreateNoColliderPrimitive(PrimitiveType.Sphere, "SoilClodA", anchor,
                new Vector3(-0.20f, -0.145f, -0.22f), new Vector3(6f, 25f, -8f), new Vector3(0.14f, 0.06f, 0.12f), soilMat);
            CreateNoColliderPrimitive(PrimitiveType.Sphere, "SoilClodB", anchor,
                new Vector3(0.14f, -0.145f, -0.18f), new Vector3(-4f, -18f, 9f), new Vector3(0.12f, 0.055f, 0.11f), soilMat);

            // 2. Carved Stone Headstone facing toward the camera (-Z) on both sides
            GameObject headstoneRoot = new GameObject("HeadstoneRoot");
            headstoneRoot.transform.SetParent(anchor, false);
            headstoneRoot.transform.localPosition = new Vector3(-0.04f, -0.15f, 0.14f);
            headstoneRoot.transform.localRotation = Quaternion.Euler(-10f, isPlayer ? -8f : 8f, 0f);

            // Stepped plinth base
            CreateNoColliderPrimitive(PrimitiveType.Cube, "HeadstonePlinth", headstoneRoot.transform,
                new Vector3(0f, 0.03f, 0f), Vector3.zero, new Vector3(0.46f, 0.06f, 0.20f), darkStoneMat);
            // Main upright stone slab
            CreateNoColliderPrimitive(PrimitiveType.Cube, "HeadstoneSlab", headstoneRoot.transform,
                new Vector3(0f, 0.23f, 0f), Vector3.zero, new Vector3(0.38f, 0.36f, 0.095f), headstoneMat);
            // Arched stone top cap (cylinder rotated 90 deg on X; radius 0.19, height/depth 0.095 -> half-scale Y = 0.0475)
            CreateNoColliderPrimitive(PrimitiveType.Cylinder, "HeadstoneArch", headstoneRoot.transform,
                new Vector3(0f, 0.41f, 0f), new Vector3(90f, 0f, 0f), new Vector3(0.38f, 0.0475f, 0.38f), headstoneMat);
            // Recessed stone frame & carved rune sigil cross on front face (-Z)
            CreateNoColliderPrimitive(PrimitiveType.Cube, "HeadstoneBevel", headstoneRoot.transform,
                new Vector3(0f, 0.24f, -0.045f), Vector3.zero, new Vector3(0.30f, 0.28f, 0.018f), darkStoneMat);
            CreateNoColliderPrimitive(PrimitiveType.Cube, "GraveRuneSigil_Vert", headstoneRoot.transform,
                new Vector3(0f, 0.26f, -0.055f), Vector3.zero, new Vector3(0.036f, 0.17f, 0.016f), runeMat, false);
            CreateNoColliderPrimitive(PrimitiveType.Cube, "GraveRuneSigil_Horiz", headstoneRoot.transform,
                new Vector3(0f, 0.30f, -0.055f), Vector3.zero, new Vector3(0.11f, 0.034f, 0.016f), runeMat, false);

            // 3. Planted Iron & Wood Shovel leaning beside the mound
            GameObject shovelRoot = new GameObject("ShovelRoot");
            shovelRoot.transform.SetParent(anchor, false);
            shovelRoot.transform.localPosition = new Vector3(0.25f, -0.15f, -0.08f);
            shovelRoot.transform.localRotation = Quaternion.Euler(14f, -20f, -24f);

            // Spade iron blade + tapered buried tip + ferrule collar
            CreateNoColliderPrimitive(PrimitiveType.Cube, "ShovelBladeBody", shovelRoot.transform,
                new Vector3(0f, 0.08f, 0f), Vector3.zero, new Vector3(0.15f, 0.18f, 0.016f), ironMat);
            CreateNoColliderPrimitive(PrimitiveType.Cube, "ShovelBladeTip", shovelRoot.transform,
                new Vector3(0f, -0.01f, 0f), new Vector3(0f, 0f, 45f), new Vector3(0.095f, 0.095f, 0.015f), ironMat);
            CreateNoColliderPrimitive(PrimitiveType.Cylinder, "ShovelFerrule", shovelRoot.transform,
                new Vector3(0f, 0.19f, 0f), Vector3.zero, new Vector3(0.050f, 0.045f, 0.050f), ironMat);
            // Wooden shaft + T-grip handle crossbar
            CreateNoColliderPrimitive(PrimitiveType.Cylinder, "ShovelShaft", shovelRoot.transform,
                new Vector3(0f, 0.44f, 0f), Vector3.zero, new Vector3(0.036f, 0.25f, 0.036f), woodMat);
            CreateNoColliderPrimitive(PrimitiveType.Cylinder, "ShovelTGrip", shovelRoot.transform,
                new Vector3(0f, 0.69f, 0f), new Vector3(0f, 0f, 90f), new Vector3(0.028f, 0.065f, 0.028f), woodMat);
        }

        private static Transform CreateZoneCollider(Transform parent, string name, Vector3 pos, Vector3 size)
        {
            GameObject go = new GameObject(name);
            go.transform.SetParent(parent, false);
            go.transform.position = pos;
            BoxCollider col = go.AddComponent<BoxCollider>();
            col.size = size;
            return go.transform;
        }

        private static Transform CreateDynamicDeckAnchor(string name, Transform parent, Vector3 pos, Material edgeMat, Material topMat, bool isPlayer)
        {
            GameObject go = new GameObject(name);
            go.transform.SetParent(parent, false);
            go.transform.position = pos;
            PhysicalDeckStack3D stack = go.AddComponent<PhysicalDeckStack3D>();
            stack.Configure(edgeMat, topMat, isPlayer);
            return go.transform;
        }

        private static GameObject InstantiateFittedModel(
            string assetPath,
            string name,
            Transform parent,
            Vector3 basePos,
            Vector3 targetSize,
            float yRotDeg,
            Material fallbackMat,
            bool uniformScale = true)
        {
            GameObject prefab = AssetDatabase.LoadAssetAtPath<GameObject>(assetPath);
            if (prefab == null)
            {
                Debug.LogWarning($"[TempleArenaBuilder] Missing model prefab at {assetPath}");
                return null;
            }

            GameObject instance = (GameObject)PrefabUtility.InstantiatePrefab(prefab, parent);
            instance.name = name;
            instance.transform.position = Vector3.zero;
            instance.transform.rotation = Quaternion.Euler(0f, yRotDeg, 0f);
            instance.transform.localScale = Vector3.one;

            Renderer[] renderers = instance.GetComponentsInChildren<Renderer>(true);
            if (renderers.Length == 0)
            {
                instance.transform.position = basePos;
                return instance;
            }

            for (int i = 0; i < renderers.Length; i++)
            {
                Renderer r = renderers[i];
                r.shadowCastingMode = ShadowCastingMode.On;
                r.receiveShadows = true;

                Material[] mats = r.sharedMaterials;
                bool changed = false;
                for (int m = 0; m < mats.Length; m++)
                {
                    if (mats[m] == null || mats[m].shader == null || mats[m].shader.name == "Hidden/InternalErrorShader")
                    {
                        mats[m] = fallbackMat;
                        changed = true;
                    }
                }
                if (changed)
                    r.sharedMaterials = mats;
            }

            Bounds bounds = CalculateWorldBounds(renderers);
            Vector3 size = bounds.size;
            float sx = size.x > 0.0001f ? targetSize.x / size.x : 1f;
            float sy = size.y > 0.0001f ? targetSize.y / size.y : 1f;
            float sz = size.z > 0.0001f ? targetSize.z / size.z : 1f;

            if (uniformScale)
            {
                float u = Mathf.Min(sx, Mathf.Min(sy, sz));
                if (sy > 0.0001f && Mathf.Abs(targetSize.y - size.y * u) > targetSize.y * 0.25f)
                    u = sy;
                instance.transform.localScale = Vector3.one * u;
            }
            else
            {
                instance.transform.localScale = new Vector3(sx, Mathf.Min(sy, Mathf.Max(sx, sz) * 1.4f), sz);
            }

            bounds = CalculateWorldBounds(renderers);
            Vector3 offset = new Vector3(
                basePos.x - bounds.center.x,
                basePos.y - bounds.min.y,
                basePos.z - bounds.center.z);
            instance.transform.position += offset;

            return instance;
        }

        private static void ApplyWhiteMarblePropOverride(GameObject go, string propKey, List<Renderer> stoneSurfaceRenderers)
        {
            if (go == null) return;
            Texture2D microGrainNormal = AssetDatabase.LoadAssetAtPath<Texture2D>($"{TextureDir}/StoneMicroGrain_Normal.png");
            Renderer[] renderers = go.GetComponentsInChildren<Renderer>(true);
            for (int i = 0; i < renderers.Length; i++)
            {
                Renderer r = renderers[i];
                if (r == null) continue;
                Material[] mats = r.sharedMaterials;
                bool anyReplaced = false;
                for (int m = 0; m < mats.Length; m++)
                {
                    Material src = mats[m];
                    if (src == null) continue;

                    // Preserve metallic gilded gold/bronze accents on sculpted GLB props
                    if (src.HasProperty("_Metallic") && src.GetFloat("_Metallic") >= 0.45f)
                        continue;

                    Texture2D baseTex = null;
                    if (src.HasProperty("_BaseMap")) baseTex = src.GetTexture("_BaseMap") as Texture2D;
                    if (baseTex == null && src.HasProperty("_MainTex")) baseTex = src.GetTexture("_MainTex") as Texture2D;
                    if (baseTex == null && src.HasProperty("baseColorTexture")) baseTex = src.GetTexture("baseColorTexture") as Texture2D;

                    Texture2D bumpTex = null;
                    if (src.HasProperty("_BumpMap")) bumpTex = src.GetTexture("_BumpMap") as Texture2D;
                    if (bumpTex == null && src.HasProperty("normalTexture")) bumpTex = src.GetTexture("normalTexture") as Texture2D;

                    string matPath = $"{MaterialDir}/M_MarbleProp_{propKey}_{m}.mat";
                    Material marbleMat = CreateTempleStoneMaterial(
                        matPath,
                        new Color(0.97f, 0.965f, 0.955f, 1f),
                        baseTex,
                        baseTex,
                        bumpTex,
                        microGrainNormal,
                        useWorldUv: false,
                        worldTileScale: 1.0f,
                        bumpScale: bumpTex != null ? 0.95f : 0.0f,
                        detailScale: 5.0f,
                        detailStrength: 0.14f,
                        smoothnessDay: 0.46f,
                        smoothnessNight: 0.44f,
                        macroStrength: 0.12f,
                        boardVignette: 0.0f,
                        wetBankStrength: 0.0f,
                        nightDesaturate: 0.58f,
                        nightBrightness: 1.22f,
                        dayDesaturate: 0.92f,
                        dayBrightness: 1.40f,
                        dayTint: new Color(0.985f, 0.980f, 0.968f, 1f),
                        dayMarbleLift: 0.86f,
                        dayMarbleVeinStrength: 0.45f,
                        dayMarbleVeinScale: 0.45f,
                        dayPreserveGold: 0.0f);

                    mats[m] = marbleMat;
                    anyReplaced = true;
                }

                if (anyReplaced)
                {
                    r.sharedMaterials = mats;
                    if (stoneSurfaceRenderers != null && !stoneSurfaceRenderers.Contains(r))
                        stoneSurfaceRenderers.Add(r);
                }
            }
        }

        private static Bounds CalculateWorldBounds(Renderer[] renderers)
        {
            Bounds bounds = renderers[0].bounds;
            for (int i = 1; i < renderers.Length; i++)
                bounds.Encapsulate(renderers[i].bounds);
            return bounds;
        }

        private static void BuildSkyLightBeams(
            Transform parent,
            Material lightShaftMat,
            Material motesMat,
            out Light boardSpotLight,
            out Transform lightShaftPivot,
            List<Renderer> shaftRenderers,
            out ParticleSystem motesPs)
        {
            GameObject root = new GameObject("SkyLightBeams");
            root.transform.SetParent(parent, false);

            GameObject spotGo = new GameObject("BoardKeySpotLight");
            spotGo.transform.SetParent(root.transform, false);
            spotGo.transform.position = new Vector3(-4.2f, 11.2f, -3.2f);
            spotGo.transform.LookAt(new Vector3(0.4f, 0f, 0.2f));
            boardSpotLight = spotGo.AddComponent<Light>();
            boardSpotLight.type = LightType.Spot;
            boardSpotLight.range = 32f;
            boardSpotLight.spotAngle = 70f;
            boardSpotLight.innerSpotAngle = 40f;
            boardSpotLight.intensity = 105f;
            boardSpotLight.shadows = LightShadows.None;

            GameObject pivotGo = new GameObject("LightShaftPivot");
            pivotGo.transform.SetParent(root.transform, false);
            pivotGo.transform.position = new Vector3(0f, 4.6f, 0.2f);
            lightShaftPivot = pivotGo.transform;

            Vector3[] shaftPositions =
            {
                new Vector3(-2.8f, 0.3f, -0.4f),
                new Vector3(0.0f, 0.5f, 0.1f),
                new Vector3(2.8f, 0.2f, 0.4f)
            };
            Vector3[] shaftScales =
            {
                new Vector3(2.9f, 13.5f, 1f),
                new Vector3(3.6f, 14.0f, 1f),
                new Vector3(2.8f, 13.5f, 1f)
            };
            float[] yRotations = { -12f, 0f, 12f };

            for (int i = 0; i < shaftPositions.Length; i++)
            {
                GameObject shaft = CreatePrimitive(
                    PrimitiveType.Quad,
                    $"LightShaft_{i + 1}",
                    lightShaftPivot,
                    shaftPositions[i],
                    shaftScales[i],
                    lightShaftMat,
                    false);
                shaft.transform.localRotation = Quaternion.Euler(0f, yRotations[i], 0f);
                Renderer r = shaft.GetComponent<Renderer>();
                r.shadowCastingMode = ShadowCastingMode.Off;
                r.receiveShadows = false;
                shaftRenderers.Add(r);
            }

            GameObject motesGo = new GameObject("AtmosphericMotes");
            motesGo.transform.SetParent(root.transform, false);
            motesGo.transform.position = new Vector3(0f, 2.6f, 0f);
            motesPs = motesGo.AddComponent<ParticleSystem>();
            var main = motesPs.main;
            main.duration = 6f;
            main.loop = true;
            main.startLifetime = new ParticleSystem.MinMaxCurve(3.5f, 5.5f);
            main.startSpeed = new ParticleSystem.MinMaxCurve(0.08f, 0.22f);
            main.startSize = new ParticleSystem.MinMaxCurve(0.05f, 0.11f);
            main.startColor = new Color(1.0f, 0.89f, 0.62f, 0.52f);
            main.simulationSpace = ParticleSystemSimulationSpace.World;
            main.playOnAwake = true;

            var emission = motesPs.emission;
            emission.rateOverTime = 12f;

            var shape = motesPs.shape;
            shape.shapeType = ParticleSystemShapeType.Box;
            shape.scale = new Vector3(12f, 4.2f, 7f);

            var psRenderer = motesGo.GetComponent<ParticleSystemRenderer>();
            psRenderer.sharedMaterial = motesMat;
        }

        private static ArenaDayNightUI BuildDayNightHUD(
            ArenaDayNightController controller,
            Sprite capsuleFrameSprite,
            Sprite orbGlowSprite,
            Sprite sunIconSprite,
            Sprite moonIconSprite,
            Sprite nodeDotSprite,
            Sprite[] lunarPhaseSprites,
            Sprite sunBeadRingSprite,
            Sprite finialStarSprite,
            out Transform hudCanvasTransform)
        {
            GameObject canvasGo = new GameObject("HUDCanvas");
            Canvas canvas = canvasGo.AddComponent<Canvas>();
            hudCanvasTransform = canvasGo.transform;
            canvas.renderMode = RenderMode.ScreenSpaceOverlay;
            canvas.sortingOrder = 10;

            CanvasScaler scaler = canvasGo.AddComponent<CanvasScaler>();
            scaler.uiScaleMode = CanvasScaler.ScaleMode.ScaleWithScreenSize;
            scaler.referenceResolution = new Vector2(1920f, 1080f);
            scaler.matchWidthOrHeight = 0.5f;
            canvasGo.AddComponent<GraphicRaycaster>();

            GameObject eventGo = new GameObject("EventSystem");
            eventGo.AddComponent<EventSystem>();
            eventGo.AddComponent<InputSystemUIInputModule>();

            // Frameless soft-halo floating SunMoonDial matching SunMoonDial.tsx
            GameObject pillGo = new GameObject("DayNightCapsuleButton");
            pillGo.transform.SetParent(canvasGo.transform, false);
            RectTransform pillRect = pillGo.AddComponent<RectTransform>();
            pillRect.anchorMin = new Vector2(1f, 0.5f);
            pillRect.anchorMax = new Vector2(1f, 0.5f);
            pillRect.pivot = new Vector2(1f, 0.5f);
            pillRect.anchoredPosition = new Vector2(-54f, 22f);
            pillRect.sizeDelta = new Vector2(126f, 348f);

            Image pillBg = pillGo.AddComponent<Image>();
            pillBg.sprite = capsuleFrameSprite;
            pillBg.color = new Color(0.08f, 0.06f, 0.04f, 0.52f);

            Button button = pillGo.AddComponent<Button>();
            button.targetGraphic = pillBg;
            ColorBlock cb = button.colors;
            cb.normalColor = Color.white;
            cb.highlightedColor = new Color(1.08f, 1.08f, 1.08f, 1f);
            cb.pressedColor = new Color(0.9f, 0.9f, 0.9f, 1f);
            button.colors = cb;

            // Legacy spine/nodes kept hidden when runtime hybrid dial builds
            GameObject trackGo = new GameObject("SpineTrackLine");
            trackGo.transform.SetParent(pillGo.transform, false);
            RectTransform trackRect = trackGo.AddComponent<RectTransform>();
            trackRect.anchoredPosition = new Vector2(0f, 2f);
            trackRect.sizeDelta = new Vector2(1.8f, 104f);
            Image trackImg = trackGo.AddComponent<Image>();
            trackImg.color = new Color(0.99f, 0.83f, 0.30f, 0.45f);
            trackImg.raycastTarget = false;

            float[] nodeYs = { 46f, 24f, 2f, -20f, -42f };
            for (int i = 0; i < nodeYs.Length; i++)
            {
                GameObject nodeGo = new GameObject($"ConstellationNode_{i + 1}");
                nodeGo.transform.SetParent(pillGo.transform, false);
                RectTransform nodeRect = nodeGo.AddComponent<RectTransform>();
                nodeRect.anchoredPosition = new Vector2(0f, nodeYs[i]);
                nodeRect.sizeDelta = new Vector2(12f, 12f);
                Image nodeImg = nodeGo.AddComponent<Image>();
                nodeImg.sprite = nodeDotSprite;
                nodeImg.color = new Color(0.92f, 0.80f, 0.50f, 0.72f);
                nodeImg.raycastTarget = false;
            }

            // Sliding glowing orb container (+15% Sun size)
            GameObject orbGo = new GameObject("SunMoonOrb");
            orbGo.transform.SetParent(pillGo.transform, false);
            RectTransform orbRect = orbGo.AddComponent<RectTransform>();
            orbRect.anchoredPosition = new Vector2(0f, 110f);
            orbRect.sizeDelta = new Vector2(99f, 99f);
            Image orbGlowImg = orbGo.AddComponent<Image>();
            orbGlowImg.sprite = orbGlowSprite;
            orbGlowImg.color = new Color(1.0f, 0.80f, 0.28f, 0.58f);
            orbGlowImg.raycastTarget = false;

            // Sunburst Icon (16-ray SunHeroSvg port)
            GameObject sunGo = new GameObject("SunIcon");
            sunGo.transform.SetParent(orbGo.transform, false);
            RectTransform sunRect = sunGo.AddComponent<RectTransform>();
            sunRect.anchoredPosition = Vector2.zero;
            sunRect.sizeDelta = new Vector2(89f, 89f);
            Image sunIconImg = sunGo.AddComponent<Image>();
            sunIconImg.sprite = sunIconSprite;
            sunIconImg.color = Color.white;
            sunIconImg.raycastTarget = false;

            // Crescent Moon + Twinkling Stars Icon (MoonHeroSvg port, +15% Moon size)
            GameObject moonGo = new GameObject("MoonIcon");
            moonGo.transform.SetParent(orbGo.transform, false);
            RectTransform moonRect = moonGo.AddComponent<RectTransform>();
            moonRect.anchoredPosition = Vector2.zero;
            moonRect.sizeDelta = new Vector2(85f, 85f);
            Image moonIconImg = moonGo.AddComponent<Image>();
            moonIconImg.sprite = moonIconSprite;
            moonIconImg.color = new Color(1f, 1f, 1f, 0f);
            moonIconImg.raycastTarget = false;

            // Legacy ModeLabel kept disabled for frameless clean look
            GameObject labelGo = new GameObject("ModeLabel");
            labelGo.transform.SetParent(pillGo.transform, false);
            RectTransform labelRect = labelGo.AddComponent<RectTransform>();
            labelRect.anchorMin = new Vector2(0f, 0f);
            labelRect.anchorMax = new Vector2(1f, 0f);
            labelRect.pivot = new Vector2(0.5f, 0f);
            labelRect.anchoredPosition = new Vector2(0f, 12f);
            labelRect.sizeDelta = new Vector2(0f, 20f);

            Text labelText = labelGo.AddComponent<Text>();
            labelText.font = Resources.GetBuiltinResource<Font>("LegacyRuntime.ttf");
            labelText.fontSize = 12;
            labelText.fontStyle = FontStyle.Bold;
            labelText.alignment = TextAnchor.MiddleCenter;
            labelText.color = new Color(0.95f, 0.90f, 0.78f, 1f);
            labelText.text = "DAY";
            labelText.raycastTarget = false;
            labelGo.SetActive(false);

            ArenaDayNightUI ui = pillGo.AddComponent<ArenaDayNightUI>();
            ui.Configure(controller, button, orbRect, orbGlowImg, sunIconImg, moonIconImg, pillBg, labelText);
            ui.ConfigureCelestialSprites(lunarPhaseSprites, sunBeadRingSprite, finialStarSprite);
            return ui;
        }

        private static void BuildPhase3OnlineMatchSystems(
            Transform hudCanvas,
            GameObject controllersGo,
            ArenaDayNightController dayNight,
            ArenaDayNightUI dayNightUI,
            Camera cam,
            ArenaCameraShake camShake,
            ArenaSlotView[] slotViews,
            Material additiveParticleMat,
            Material shockwaveMat,
            Material slashMat,
            Material cardFrameMat,
            Material cardArtMat,
            Material cardAuraMat,
            Sprite orbGlowSprite,
            Transform plyFieldShrine,
            Transform oppFieldShrine,
            Transform plyDeckAnchor,
            Transform oppDeckAnchor,
            Transform plyGyAnchor,
            Transform oppGyAnchor)
        {
            // 1. Floating Combat Text Root (above board, non-blocking)
            GameObject floatRootGo = new GameObject("FloatingCombatTextRoot");
            floatRootGo.transform.SetParent(hudCanvas, false);
            RectTransform floatRootRect = floatRootGo.AddComponent<RectTransform>();
            floatRootRect.anchorMin = Vector2.zero;
            floatRootRect.anchorMax = Vector2.one;
            floatRootRect.offsetMin = Vector2.zero;
            floatRootRect.offsetMax = Vector2.zero;

            // 2. Curved Fan Hand Container (centered cleanly between BottomLeft & BottomRight HUD)
            GameObject handGo = new GameObject("HandFanContainer");
            handGo.transform.SetParent(hudCanvas, false);
            RectTransform handRect = handGo.AddComponent<RectTransform>();
            handRect.anchorMin = new Vector2(0.5f, 0f);
            handRect.anchorMax = new Vector2(0.5f, 0f);
            handRect.pivot = new Vector2(0.5f, 0f);
            handRect.anchoredPosition = Vector2.zero;
            handRect.sizeDelta = new Vector2(840f, 250f);
            HandControllerUI handUI = handGo.AddComponent<HandControllerUI>();
            handUI.Configure(handRect);

            // 3. Diegetic 3D Deck/Graveyard Overlay + Floating Pills HUD + Modals + Lobby + Auto-Local Server
            BoardDiegeticOverlay diegeticOverlay = hudCanvas.gameObject.AddComponent<BoardDiegeticOverlay>();
            diegeticOverlay.Configure(cam, hudCanvas, plyDeckAnchor, oppDeckAnchor, plyGyAnchor, oppGyAnchor, slotViews, cardArtMat);

            ExactMatchHUD exactHud = hudCanvas.gameObject.AddComponent<ExactMatchHUD>();
            exactHud.Configure(hudCanvas, orbGlowSprite);

            MatchChoiceModalsUI modals = hudCanvas.gameObject.AddComponent<MatchChoiceModalsUI>();
            modals.Configure(hudCanvas);

            ArcaneWsClient wsClient = controllersGo.AddComponent<ArcaneWsClient>();
            LocalServerBootstrap serverBootstrap = controllersGo.AddComponent<LocalServerBootstrap>();
            serverBootstrap.Configure(wsClient, true, 3001);

            LobbyCameraController lobbyCam = cam.gameObject.AddComponent<LobbyCameraController>();
            lobbyCam.Configure(cam, cam.transform.position, cam.transform.rotation);

            // 4. Audio Manager, Lobby UI, VFX Manager, Targeting Arc & 3D Combat Links
            ArenaAudioManager audioMgr = controllersGo.AddComponent<ArenaAudioManager>();

            LobbyScreenUI lobbyUI = hudCanvas.gameObject.AddComponent<LobbyScreenUI>();
            lobbyUI.Configure(hudCanvas, wsClient.ServerUrl, audioMgr, dayNight, lobbyCam);

            ArenaVFXManager vfxMgr = controllersGo.AddComponent<ArenaVFXManager>();
            vfxMgr.Configure(additiveParticleMat, shockwaveMat, slashMat, floatRootRect, cam, camShake);

            GameObject arcGo = new GameObject("TargetingArcView");
            arcGo.transform.SetParent(controllersGo.transform, false);
            TargetingArcView arcView = arcGo.AddComponent<TargetingArcView>();
            arcView.Configure(additiveParticleMat, shockwaveMat);

            GameObject linksGo = new GameObject("CombatLinksOverlay3D");
            linksGo.transform.SetParent(controllersGo.transform, false);
            CombatLinksOverlay3D combatLinks = linksGo.AddComponent<CombatLinksOverlay3D>();
            combatLinks.Configure(additiveParticleMat);

            // 5. Remote Match Controller (Server-Authoritative Sync)
            RemoteMatchController remoteCtrl = controllersGo.AddComponent<RemoteMatchController>();
            remoteCtrl.Configure(
                wsClient, cam, slotViews, dayNight, vfxMgr, arcView, combatLinks,
                audioMgr, diegeticOverlay,
                handUI, exactHud, null, modals,
                cardFrameMat, cardArtMat, cardAuraMat,
                plyFieldShrine, oppFieldShrine,
                dnUi: dayNightUI, lobby: lobbyUI, lobbyCam: lobbyCam);
        }

        private static Text CreateHudText(
            RectTransform parent,
            string name,
            Font font,
            int fontSize,
            FontStyle style,
            TextAnchor align,
            Color color,
            string initialText,
            Vector2 anchoredPos,
            Vector2 size,
            Vector2 anchor)
        {
            GameObject go = new GameObject(name);
            go.transform.SetParent(parent, false);
            RectTransform rect = go.AddComponent<RectTransform>();
            rect.anchorMin = anchor;
            rect.anchorMax = anchor;
            rect.pivot = anchor;
            rect.anchoredPosition = anchoredPos;
            rect.sizeDelta = size;
            Text txt = go.AddComponent<Text>();
            txt.font = font;
            txt.fontSize = fontSize;
            txt.fontStyle = style;
            txt.alignment = align;
            txt.color = color;
            txt.text = initialText;
            txt.raycastTarget = false;
            return txt;
        }

        private static void CreateHeroMedallion(
            RectTransform parent,
            string name,
            Vector2 anchoredPos,
            Vector2 anchor,
            Color fillCol,
            Color rimCol,
            Sprite orbSprite,
            Font font,
            string initialHp,
            out Button button,
            out Image glowImg,
            out Text hpText)
        {
            GameObject rootGo = new GameObject(name);
            rootGo.transform.SetParent(parent, false);
            RectTransform rootRect = rootGo.AddComponent<RectTransform>();
            rootRect.anchorMin = anchor;
            rootRect.anchorMax = anchor;
            rootRect.pivot = new Vector2(0.5f, 0.5f);
            rootRect.anchoredPosition = anchoredPos;
            rootRect.sizeDelta = new Vector2(64f, 64f);

            GameObject glowGo = new GameObject("TargetGlow");
            glowGo.transform.SetParent(rootRect, false);
            RectTransform glowRect = glowGo.AddComponent<RectTransform>();
            glowRect.anchorMin = Vector2.zero;
            glowRect.anchorMax = Vector2.one;
            glowRect.offsetMin = new Vector2(-10f, -10f);
            glowRect.offsetMax = new Vector2(10f, 10f);
            glowImg = glowGo.AddComponent<Image>();
            glowImg.sprite = orbSprite;
            glowImg.color = new Color(1f, 0.3f, 0.25f, 0f);
            glowImg.raycastTarget = false;

            Image bg = rootGo.AddComponent<Image>();
            bg.sprite = orbSprite;
            bg.color = fillCol;
            Outline rim = rootGo.AddComponent<Outline>();
            rim.effectColor = rimCol;
            rim.effectDistance = new Vector2(2f, -2f);

            button = rootGo.AddComponent<Button>();
            button.targetGraphic = bg;

            hpText = CreateHudText(rootRect, "HPValue", font, 24, FontStyle.Bold, TextAnchor.MiddleCenter,
                Color.white, initialHp, Vector2.zero, new Vector2(60f, 40f), new Vector2(0.5f, 0.5f));
            Outline hpOutline = hpText.gameObject.AddComponent<Outline>();
            hpOutline.effectColor = new Color(0f, 0f, 0f, 0.92f);
            hpOutline.effectDistance = new Vector2(1.5f, -1.5f);
        }

        private static VolumeProfile CreateOrUpdateVolumeProfile()
        {
            if (AssetDatabase.LoadAssetAtPath<VolumeProfile>(VolumeProfilePath) != null)
                AssetDatabase.DeleteAsset(VolumeProfilePath);

            VolumeProfile profile = ScriptableObject.CreateInstance<VolumeProfile>();
            AssetDatabase.CreateAsset(profile, VolumeProfilePath);

            Tonemapping tonemapping = AddVolumeComponent<Tonemapping>(profile);
            tonemapping.mode.overrideState = true;
            tonemapping.mode.value = TonemappingMode.ACES;

            Bloom bloom = AddVolumeComponent<Bloom>(profile);
            bloom.intensity.overrideState = true;
            bloom.intensity.value = 0.24f;
            bloom.threshold.overrideState = true;
            bloom.threshold.value = 1.02f;
            bloom.scatter.overrideState = true;
            bloom.scatter.value = 0.62f;

            ColorAdjustments colorAdj = AddVolumeComponent<ColorAdjustments>(profile);
            colorAdj.postExposure.overrideState = true;
            colorAdj.postExposure.value = 0.06f;
            colorAdj.contrast.overrideState = true;
            colorAdj.contrast.value = 13f;
            colorAdj.saturation.overrideState = true;
            colorAdj.saturation.value = 8f;
            colorAdj.colorFilter.overrideState = true;
            colorAdj.colorFilter.value = new Color(1.0f, 0.99f, 0.974f);

            Vignette vignette = AddVolumeComponent<Vignette>(profile);
            vignette.intensity.overrideState = true;
            vignette.intensity.value = 0.13f;
            vignette.smoothness.overrideState = true;
            vignette.smoothness.value = 0.46f;

            EditorUtility.SetDirty(profile);
            AssetDatabase.SaveAssets();
            return profile;
        }

        private static T AddVolumeComponent<T>(VolumeProfile profile) where T : VolumeComponent
        {
            T comp = profile.Add<T>(true);
            comp.hideFlags = HideFlags.HideInInspector | HideFlags.HideInHierarchy;
            AssetDatabase.AddObjectToAsset(comp, profile);
            EditorUtility.SetDirty(comp);
            return comp;
        }

        private static Texture2D LoadTexture(string path, TextureWrapMode wrapMode)
        {
            TextureImporter importer = AssetImporter.GetAtPath(path) as TextureImporter;
            if (importer != null)
            {
                bool needsReimport = importer.wrapMode != wrapMode ||
                                     importer.maxTextureSize < 2048 ||
                                     importer.filterMode != FilterMode.Trilinear ||
                                     importer.anisoLevel < 8;
                if (needsReimport)
                {
                    importer.wrapMode = wrapMode;
                    importer.maxTextureSize = 2048;
                    importer.filterMode = FilterMode.Trilinear;
                    importer.anisoLevel = 8;
                    importer.SaveAndReimport();
                }
            }
            return AssetDatabase.LoadAssetAtPath<Texture2D>(path);
        }

        private static Texture2D LoadCrispVistaTexture(string path)
        {
            TextureImporter importer = AssetImporter.GetAtPath(path) as TextureImporter;
            if (importer != null)
            {
                bool needsReimport = importer.wrapMode != TextureWrapMode.Clamp ||
                                     importer.maxTextureSize < 4096 ||
                                     importer.mipmapEnabled ||
                                     importer.npotScale != TextureImporterNPOTScale.None ||
                                     importer.textureCompression != TextureImporterCompression.Uncompressed ||
                                     importer.filterMode != FilterMode.Bilinear;
                if (needsReimport)
                {
                    importer.wrapMode = TextureWrapMode.Clamp;
                    importer.maxTextureSize = 4096;
                    importer.mipmapEnabled = false;
                    importer.npotScale = TextureImporterNPOTScale.None;
                    importer.textureCompression = TextureImporterCompression.Uncompressed;
                    importer.filterMode = FilterMode.Bilinear;
                    importer.SaveAndReimport();
                }
            }
            return AssetDatabase.LoadAssetAtPath<Texture2D>(path);
        }

        private static Texture2D LoadNormalTexture(string path)
        {
            TextureImporter importer = AssetImporter.GetAtPath(path) as TextureImporter;
            if (importer != null && importer.textureType != TextureImporterType.NormalMap)
            {
                importer.textureType = TextureImporterType.NormalMap;
                importer.SaveAndReimport();
            }
            return AssetDatabase.LoadAssetAtPath<Texture2D>(path);
        }

        private static GameObject CreatePrimitive(
            PrimitiveType type,
            string name,
            Transform parent,
            Vector3 localPos,
            Vector3 localScale,
            Material mat,
            bool withCollider = true)
        {
            GameObject go = GameObject.CreatePrimitive(type);
            go.name = name;
            go.transform.SetParent(parent, false);
            go.transform.localPosition = localPos;
            go.transform.localScale = localScale;
            if (!withCollider)
            {
                Collider col = go.GetComponent<Collider>();
                if (col != null) Object.DestroyImmediate(col);
            }
            Renderer r = go.GetComponent<Renderer>();
            if (r != null && mat != null)
                r.sharedMaterial = mat;
            return go;
        }

        private static Mesh SaveMeshAsset(Mesh mesh, string assetPath)
        {
            Mesh existing = AssetDatabase.LoadAssetAtPath<Mesh>(assetPath);
            if (existing != null)
                AssetDatabase.DeleteAsset(assetPath);
            AssetDatabase.CreateAsset(mesh, assetPath);
            return mesh;
        }

        private static Material CreateTempleStoneMaterial(
            string path,
            Color baseColor,
            Texture2D dayMap,
            Texture2D nightMap,
            Texture2D normalMap,
            Texture2D detailNormalMap,
            bool useWorldUv,
            float worldTileScale,
            float bumpScale,
            float detailScale,
            float detailStrength,
            float smoothnessDay,
            float smoothnessNight,
            float macroStrength,
            float boardVignette,
            float wetBankStrength,
            float nightDesaturate,
            float nightBrightness,
            float dayDesaturate = 0f,
            float dayBrightness = 1f,
            Color? dayTint = null,
            float dayMarbleLift = 0f,
            float dayMarbleVeinStrength = 0f,
            float dayMarbleVeinScale = 0.42f,
            float dayPreserveGold = 0f)
        {
            Material mat = GetOrCreateMaterial(path, "ArcaneTavern/TempleStonePBR");
            mat.SetColor("_BaseColor", baseColor);
            mat.SetTexture("_DayMap", dayMap);
            mat.SetTexture("_NightMap", nightMap);
            mat.SetTexture("_BumpMap", normalMap);
            mat.SetTexture("_DetailBumpMap", detailNormalMap);
            mat.SetFloat("_UseWorldUV", useWorldUv ? 1f : 0f);
            mat.SetFloat("_WorldTileScale", worldTileScale);
            mat.SetFloat("_BumpScale", bumpScale);
            mat.SetFloat("_DetailScale", detailScale);
            mat.SetFloat("_DetailStrength", detailStrength);
            mat.SetFloat("_Smoothness", smoothnessDay);
            mat.SetFloat("_NightSmoothness", smoothnessNight);
            mat.SetFloat("_Metallic", 0f);
            mat.SetFloat("_MacroStrength", macroStrength);
            mat.SetFloat("_BoardVignette", boardVignette);
            mat.SetFloat("_WetBankStrength", wetBankStrength);
            mat.SetFloat("_DayDesaturate", dayDesaturate);
            mat.SetFloat("_DayBrightness", dayBrightness);
            mat.SetColor("_DayTint", dayTint ?? Color.white);
            mat.SetFloat("_DayMarbleLift", dayMarbleLift);
            mat.SetFloat("_DayMarbleVeinStrength", dayMarbleVeinStrength);
            mat.SetFloat("_DayMarbleVeinScale", dayMarbleVeinScale);
            mat.SetFloat("_DayPreserveGold", dayPreserveGold);
            mat.SetFloat("_NightDesaturate", nightDesaturate);
            mat.SetFloat("_NightBrightness", nightBrightness);
            mat.SetFloat("_NightBlend", 0f);
            EditorUtility.SetDirty(mat);
            return mat;
        }

        private static Material CreateLitMaterial(string path, Color baseColor, Texture2D albedo, Texture2D normal, float smoothness, float metallic, Vector2 tiling, float bumpScale = 0.65f)
        {
            Material mat = GetOrCreateMaterial(path, "Universal Render Pipeline/Lit");
            mat.SetColor("_BaseColor", baseColor);
            mat.SetTexture("_BaseMap", albedo);
            mat.SetTextureScale("_BaseMap", tiling);
            mat.SetFloat("_Smoothness", smoothness);
            mat.SetFloat("_Metallic", metallic);
            if (normal != null)
            {
                mat.SetTexture("_BumpMap", normal);
                mat.SetTextureScale("_BumpMap", tiling);
                mat.SetFloat("_BumpScale", bumpScale);
                mat.EnableKeyword("_NORMALMAP");
            }
            EditorUtility.SetDirty(mat);
            return mat;
        }

        private static Material CreateBrazierPbrMaterial(string path, Material fallbackBronze)
        {
            Texture2D bc = AssetDatabase.LoadAssetAtPath<Texture2D>(AssetStoreBrazierBc);
            Texture2D nm = LoadNormalTexture(AssetStoreBrazierNm);
            Texture2D mt = AssetDatabase.LoadAssetAtPath<Texture2D>(AssetStoreBrazierMt);
            if (bc == null) return fallbackBronze;

            Material mat = GetOrCreateMaterial(path, "Universal Render Pipeline/Lit");
            mat.SetColor("_BaseColor", new Color(0.90f, 0.84f, 0.76f, 1f));
            mat.SetTexture("_BaseMap", bc);
            mat.SetFloat("_Smoothness", 0.42f);
            mat.SetFloat("_Metallic", mt != null ? 0.65f : 0.4f);
            if (mt != null)
            {
                mat.SetTexture("_MetallicGlossMap", mt);
                mat.EnableKeyword("_METALLICSPECGLOSSMAP");
            }
            if (nm != null)
            {
                mat.SetTexture("_BumpMap", nm);
                mat.SetFloat("_BumpScale", 1.1f);
                mat.EnableKeyword("_NORMALMAP");
            }
            EditorUtility.SetDirty(mat);
            return mat;
        }

        private static Material CreateEmissiveLitMaterial(string path, Color emissionColor)
        {
            Material mat = GetOrCreateMaterial(path, "Universal Render Pipeline/Lit");
            mat.SetColor("_BaseColor", new Color(emissionColor.r, emissionColor.g, emissionColor.b, 1f));
            mat.SetColor("_EmissionColor", emissionColor);
            mat.EnableKeyword("_EMISSION");
            mat.SetFloat("_Smoothness", 0.5f);
            EditorUtility.SetDirty(mat);
            return mat;
        }

        private static Material CreateWaterMaterial(string path, Texture2D normalMap)
        {
            Material mat = GetOrCreateMaterial(path, "ArcaneTavern/TempleCanalWater");
            mat.SetColor("_ShallowColor", new Color(0.208f, 0.584f, 0.643f, 1f));
            mat.SetColor("_DeepColor", new Color(0.086f, 0.322f, 0.400f, 1f));
            mat.SetColor("_FoamColor", new Color(0.784f, 0.902f, 0.925f, 1f));
            mat.SetColor("_SkyReflectColor", new Color(0.651f, 0.831f, 0.890f, 1f));
            mat.SetTexture("_RippleNormalMap", normalMap);
            mat.SetFloat("_WaveScale", 0.22f);
            mat.SetFloat("_WaveSpeed", 0.032f);
            mat.SetFloat("_NormalStrength", 0.48f);
            mat.SetFloat("_SparkleIntensity", 0.95f);
            mat.SetFloat("_SparklePower", 180.0f);
            mat.SetFloat("_CausticStrength", 0.045f);
            mat.SetFloat("_FoamWidth", 0.06f);
            mat.SetFloat("_NightBlend", 0.0f);
            EditorUtility.SetDirty(mat);
            return mat;
        }

        private static Material CreateFoliageCutoutMaterial(string path, Texture2D leafTex)
        {
            Material mat = GetOrCreateMaterial(path, "Universal Render Pipeline/Lit");
            mat.SetTexture("_BaseMap", leafTex);
            mat.SetColor("_BaseColor", Color.white);
            mat.SetFloat("_Smoothness", 0.24f);
            mat.SetFloat("_Metallic", 0.0f);
            mat.SetFloat("_AlphaClip", 1.0f);
            mat.SetFloat("_Cutoff", 0.40f);
            mat.SetFloat("_Cull", 0.0f);
            mat.EnableKeyword("_ALPHATEST_ON");
            mat.SetOverrideTag("RenderType", "TransparentCutout");
            mat.renderQueue = (int)RenderQueue.AlphaTest;
            EditorUtility.SetDirty(mat);
            return mat;
        }

        private static Material CreateTransparentTexturedUnlitMaterial(string path, Texture2D tex, Color color)
        {
            Material mat = GetOrCreateMaterial(path, "Universal Render Pipeline/Unlit");
            mat.SetTexture("_BaseMap", tex);
            mat.SetColor("_BaseColor", color);
            mat.SetFloat("_Surface", 1f);
            mat.SetFloat("_Blend", 0f);
            mat.SetOverrideTag("RenderType", "Transparent");
            mat.SetInt("_SrcBlend", (int)BlendMode.SrcAlpha);
            mat.SetInt("_DstBlend", (int)BlendMode.OneMinusSrcAlpha);
            mat.SetInt("_ZWrite", 0);
            mat.EnableKeyword("_SURFACE_TYPE_TRANSPARENT");
            mat.renderQueue = (int)RenderQueue.Transparent;
            EditorUtility.SetDirty(mat);
            return mat;
        }

        private static Material CreateAstrolabeSwirlMaterial(string path, Texture2D swirlMask, Color tint)
        {
            Material mat = GetOrCreateMaterial(path, "ArcaneTavern/AstrolabeSwirlVFX");
            mat.SetTexture("_BaseMap", swirlMask);
            mat.SetColor("_BaseColor", tint * 1.15f);
            mat.SetFloat("_SwirlSpeed", 0.08f);
            mat.SetFloat("_RingRadiusMin", 0.78f);
            mat.SetFloat("_RingRadiusMax", 0.97f);
            EditorUtility.SetDirty(mat);
            return mat;
        }

        private static Material CreateDoubleSidedAdditiveUnlitMaterial(string path, Texture2D maskTex, Color tint)
        {
            Material mat = GetOrCreateMaterial(path, "Universal Render Pipeline/Unlit");
            mat.SetTexture("_BaseMap", maskTex);
            mat.SetColor("_BaseColor", tint);
            mat.SetFloat("_Surface", 1f);
            mat.SetFloat("_Blend", 2f);
            mat.SetFloat("_Cull", 0f);
            mat.SetOverrideTag("RenderType", "Transparent");
            mat.SetInt("_SrcBlend", (int)BlendMode.SrcAlpha);
            mat.SetInt("_DstBlend", (int)BlendMode.One);
            mat.SetInt("_ZWrite", 0);
            mat.EnableKeyword("_SURFACE_TYPE_TRANSPARENT");
            mat.renderQueue = (int)RenderQueue.Transparent;
            EditorUtility.SetDirty(mat);
            return mat;
        }

        private static Material CreateParticleMaterial(string path, Texture2D glowTex, bool additive)
        {
            Material mat = GetOrCreateMaterial(path, "Universal Render Pipeline/Particles/Unlit");
            mat.SetTexture("_BaseMap", glowTex);
            mat.SetColor("_BaseColor", Color.white);
            mat.SetFloat("_Surface", 1f);
            mat.SetFloat("_Blend", additive ? 2f : 0f);
            mat.SetOverrideTag("RenderType", "Transparent");
            mat.SetInt("_SrcBlend", (int)BlendMode.SrcAlpha);
            mat.SetInt("_DstBlend", additive ? (int)BlendMode.One : (int)BlendMode.OneMinusSrcAlpha);
            mat.SetInt("_ZWrite", 0);
            mat.EnableKeyword("_SURFACE_TYPE_TRANSPARENT");
            mat.renderQueue = (int)RenderQueue.Transparent;
            EditorUtility.SetDirty(mat);
            return mat;
        }

        private static Material GetOrCreateMaterial(string path, string shaderName)
        {
            Shader shader = Shader.Find(shaderName);
            Material mat = AssetDatabase.LoadAssetAtPath<Material>(path);
            if (mat == null)
            {
                mat = new Material(shader);
                AssetDatabase.CreateAsset(mat, path);
            }
            else if (mat.shader != shader && shader != null)
            {
                mat.shader = shader;
            }
            return mat;
        }

        private static Texture2D CreateAstrolabeSwirlMask(string path)
        {
            const int size = 512;
            Texture2D tex = new Texture2D(size, size, TextureFormat.RGBA32, false);
            Vector2 center = new Vector2(size * 0.5f, size * 0.5f);

            for (int y = 0; y < size; y++)
            {
                for (int x = 0; x < size; x++)
                {
                    Vector2 d = (new Vector2(x, y) - center) / (size * 0.5f);
                    float r = d.magnitude;
                    float a = Mathf.Atan2(d.y, d.x);

                    // Clean minimalist ring track leaving the central play area completely unobstructed
                    float trackHairline = Mathf.Exp(-Mathf.Pow((r - 0.88f) * 95f, 2f)) * 0.65f;
                    float softBand = Mathf.Exp(-Mathf.Pow((r - 0.88f) * 18f, 2f)) * 0.22f;

                    float alpha = Mathf.Clamp01(trackHairline + softBand);
                    if (r > 0.98f || r < 0.76f) alpha = 0f;
                    tex.SetPixel(x, y, new Color(1f, 1f, 1f, alpha));
                }
            }

            tex.Apply();
            return SaveTextureAndImport(tex, path, false, TextureWrapMode.Clamp);
        }

        private static Texture2D CreateCardSlotPlaqueTexture(string path, bool isCenter)
        {
            const int w = 512;
            const int h = 768;
            Texture2D tex = new Texture2D(w, h, TextureFormat.RGBA32, false);

            float halfW = w * 0.5f - 18f;
            float halfH = h * 0.5f - 18f;
            float cornerR = 28f;

            for (int y = 0; y < h; y++)
            {
                for (int x = 0; x < w; x++)
                {
                    float px = Mathf.Abs(x - w * 0.5f);
                    float py = Mathf.Abs(y - h * 0.5f);

                    Vector2 q = new Vector2(px - (halfW - cornerR), py - (halfH - cornerR));
                    float sdf = Mathf.Sqrt(Mathf.Max(q.x, 0f) * Mathf.Max(q.x, 0f) + Mathf.Max(q.y, 0f) * Mathf.Max(q.y, 0f))
                              + Mathf.Min(Mathf.Max(q.x, q.y), 0f) - cornerR;

                    if (sdf > 4f)
                    {
                        tex.SetPixel(x, y, Color.clear);
                        continue;
                    }

                    // Reference-matched translucent glass well:
                    // Normal/FLANK = dark transparent smoky glass letting smooth dark flagstones show through
                    // CENTER = frosted cyan-tinted glass well
                    float wellMask = Mathf.Clamp01((-sdf) * 0.45f);
                    float edgeShadow = Mathf.Exp(-Mathf.Pow(Mathf.Max(0f, -sdf) / 22f, 1.5f)) * 0.16f;
                    float insideAlpha = wellMask * ((isCenter ? 0.36f : 0.24f) + edgeShadow);

                    // Crisp thin metallic filigree border + subtle corner brackets
                    float outerBorder = Mathf.Exp(-Mathf.Pow(sdf * 0.44f, 2f)) * (isCenter ? 0.96f : 0.90f);
                    float innerHairline = Mathf.Exp(-Mathf.Pow((sdf + 12f) * 0.52f, 2f)) * (isCenter ? 0.52f : 0.30f);

                    bool nearCorner = px > halfW - 52f && py > halfH - 52f;
                    float cornerAccent = (nearCorner && sdf > -12f && sdf <= 1.8f) ? 0.88f : 0f;

                    // Minimalist emblem in center (subtle shield/diamond for normal, compass/4-star ring for CENTER)
                    Vector2 d = new Vector2((x - w * 0.5f) / 86f, (y - h * 0.5f) / 86f);
                    float dr = d.magnitude;
                    float diamond = Mathf.Abs(d.x) + Mathf.Abs(d.y);
                    float emblem = isCenter
                        ? Mathf.Exp(-Mathf.Pow((dr - 0.56f) * 15f, 2f)) * 0.84f
                          + Mathf.Exp(-Mathf.Pow((diamond - 0.30f) * 16f, 2f)) * 0.72f
                        : Mathf.Exp(-Mathf.Pow((diamond - 0.28f) * 16f, 2f)) * 0.58f;

                    float trim = Mathf.Clamp01(outerBorder + innerHairline + cornerAccent + emblem);
                    float alpha = Mathf.Clamp01(Mathf.Max(insideAlpha, trim));
                    float shade = Mathf.Lerp(isCenter ? 0.58f : 0.14f, 1.0f, trim);
                    tex.SetPixel(x, y, new Color(shade, shade, shade, alpha));
                }
            }

            tex.Apply();
            return SaveTextureAndImport(tex, path, false, TextureWrapMode.Clamp);
        }

        private static Sprite CreateCapsuleFrameSprite(string path)
        {
            const int w = 192;
            const int h = 576;
            Texture2D tex = new Texture2D(w, h, TextureFormat.RGBA32, false);
            float cx = (w - 1) * 0.5f;
            float cy = (h - 1) * 0.5f;

            // Soft frameless feathered vertical ambient halo (no hard pill/box border)
            for (int y = 0; y < h; y++)
            {
                float ny = (y - cy) / (h * 0.46f);
                for (int x = 0; x < w; x++)
                {
                    float nx = (x - cx) / (w * 0.40f);
                    float d2 = nx * nx + Mathf.Pow(Mathf.Max(0f, Mathf.Abs(ny) - 0.55f) / 0.45f, 2f);
                    float alpha = Mathf.Exp(-d2 * 2.2f) * 0.92f;
                    if (Mathf.Abs(nx) > 1.05f || Mathf.Abs(ny) > 1.05f) alpha = 0f;
                    tex.SetPixel(x, y, new Color(1f, 1f, 1f, Mathf.Clamp01(alpha)));
                }
            }
            return SaveSpriteAndImport(tex, path);
        }

        private static float SmoothMask(float edge0, float edge1, float value)
        {
            float t = Mathf.InverseLerp(edge0, edge1, value);
            return t * t * (3f - 2f * t);
        }

        private static Sprite CreateSunIconSprite(string path)
        {
            // Port of SunHeroSvg from SunMoonDial.tsx (256x256)
            const int size = 256;
            Texture2D tex = new Texture2D(size, size, TextureFormat.RGBA32, false);
            Vector2 c = new Vector2(size * 0.5f, size * 0.5f);
            float scale = size / 64f;

            for (int y = 0; y < size; y++)
            {
                for (int x = 0; x < size; x++)
                {
                    Vector2 p = (new Vector2(x, y) - c) / scale;
                    float r = p.magnitude;
                    float a = Mathf.Atan2(p.y, p.x);

                    // Luminous core disc (r <= 11.2) + golden concentric filigree rings (r = 13, 15.5, 20.5)
                    float discMask = Mathf.Clamp01((11.4f - r) * 1.4f);
                    float softHalo = Mathf.Exp(-(r * r) / (19f * 19f)) * 0.34f * SmoothMask(31.0f, 21.0f, r);
                    float ring1 = Mathf.Exp(-Mathf.Pow((r - 13.0f) * 1.6f, 2f)) * 0.72f;
                    float ring2 = Mathf.Exp(-Mathf.Pow((r - 15.5f) * 1.5f, 2f)) * 0.90f;
                    float dashedPhase = Mathf.Sin(a * 24f) * 0.5f + 0.5f;
                    float ringOuterDashed = Mathf.Exp(-Mathf.Pow((r - 20.5f) * 1.8f, 2f)) * SmoothMask(0.30f, 0.70f, dashedPhase) * 0.72f;

                    // 8 long rays + 8 short intermediate rays
                    float sectorLong = Mathf.Repeat(a + Mathf.PI / 8f, Mathf.PI / 4f) - Mathf.PI / 8f;
                    float longWidth = Mathf.Lerp(2.4f, 0.0f, Mathf.Clamp01((r - 14.5f) / 15.5f));
                    float longRay = (r >= 14.0f && r <= 30.0f)
                        ? Mathf.Clamp01((longWidth - Mathf.Abs(Mathf.Sin(sectorLong) * r)) * 1.8f) * 0.98f
                        : 0f;

                    float sectorShort = Mathf.Repeat(a, Mathf.PI / 4f) - Mathf.PI / 8f;
                    float shortWidth = Mathf.Lerp(1.5f, 0.0f, Mathf.Clamp01((r - 14.0f) / 9.5f));
                    float shortRay = (r >= 14.0f && r <= 23.5f)
                        ? Mathf.Clamp01((shortWidth - Mathf.Abs(Mathf.Sin(sectorShort) * r)) * 1.8f) * 0.88f
                        : 0f;

                    // 4 cardinal diamond ticks at r = 20.4
                    float cardA = Mathf.Repeat(a + Mathf.PI / 4f, Mathf.PI / 2f) - Mathf.PI / 4f;
                    float tickD = Mathf.Abs(r - 20.4f) * 0.7f + Mathf.Abs(Mathf.Sin(cardA) * r) * 1.1f;
                    float ticks = Mathf.Clamp01((2.2f - tickD) * 1.6f) * 0.95f;

                    float alpha = Mathf.Clamp01(Mathf.Max(discMask, Mathf.Max(longRay, shortRay)) + ring1 + ring2 + ringOuterDashed + ticks + softHalo)
                        * SmoothMask(31.5f, 29.0f, r);
                    Color coreCol = Color.Lerp(new Color(1.0f, 0.98f, 0.88f, 1f), new Color(0.98f, 0.68f, 0.12f, 1f), Mathf.Clamp01(r / 11.2f));
                    Color rayCol = Color.Lerp(new Color(1.0f, 0.94f, 0.68f, 1f), new Color(0.90f, 0.52f, 0.06f, 1f), Mathf.Clamp01((r - 14f) / 16f));
                    Color rgb = r < 11.8f ? coreCol : rayCol;
                    rgb.a = alpha;
                    tex.SetPixel(x, y, rgb);
                }
            }
            return SaveSpriteAndImport(tex, path);
        }

        private static Sprite CreateMoonIconSprite(string path)
        {
            // Port of MoonHeroSvg from SunMoonDial.tsx (256x256)
            const int size = 256;
            Texture2D tex = new Texture2D(size, size, TextureFormat.RGBA32, false);
            float scale = size / 64f;
            Vector2 c1 = new Vector2(31f, 32f) * scale;
            Vector2 c2 = new Vector2(39.5f, 35.5f) * scale;
            float r1 = 17.5f * scale;
            float r2 = 14.5f * scale;

            float EvaluateTwinkleStar(Vector2 p, Vector2 center, float radius)
            {
                float u = Mathf.Abs(p.x - center.x) / radius;
                float v = Mathf.Abs(p.y - center.y) / radius;
                float sdf = Mathf.Pow(u, 0.56f) + Mathf.Pow(v, 0.56f);
                float spikes = Mathf.Clamp01((1.0f - sdf) * 3.8f);
                float coreGlow = Mathf.Exp(-(u * u + v * v) * 14f) * 0.72f;
                return Mathf.Clamp01(spikes + coreGlow);
            }

            Vector2 star1 = new Vector2(46f, 40f) * scale;
            Vector2 star2 = new Vector2(41f, 24f) * scale;
            Vector2 star3 = new Vector2(49f, 30f) * scale;

            for (int y = 0; y < size; y++)
            {
                for (int x = 0; x < size; x++)
                {
                    Vector2 p = new Vector2(x, y);
                    float dCenter = Vector2.Distance(p, new Vector2(32f, 32f) * scale) / scale;
                    float ang = Mathf.Atan2(p.y - 32f * scale, p.x - 32f * scale);

                    float d1 = Vector2.Distance(p, c1);
                    float d2 = Vector2.Distance(p, c2);
                    float outerMask = Mathf.Clamp01((r1 - d1) * 0.65f + 0.5f);
                    float cutMask = Mathf.Clamp01((d2 - r2) * 0.65f + 0.5f);
                    float crescent = Mathf.Clamp01(outerMask * cutMask);

                    // Soft celestial halo + dashed filigree starlight ring (r = 21)
                    float halo = Mathf.Exp(-(dCenter * dCenter) / (21f * 21f)) * 0.22f * SmoothMask(31.0f, 21.0f, dCenter);
                    float dashedPhase = Mathf.Sin(ang * 24f) * 0.5f + 0.5f;
                    float starRing = Mathf.Exp(-Mathf.Pow((dCenter - 21f) * 2.0f, 2f)) * SmoothMask(0.35f, 0.65f, dashedPhase) * 0.45f;

                    float stars = Mathf.Max(
                        EvaluateTwinkleStar(p, star1, 5.2f * scale),
                        Mathf.Max(
                            EvaluateTwinkleStar(p, star2, 3.2f * scale),
                            EvaluateTwinkleStar(p, star3, 1.5f * scale)));

                    float alpha = Mathf.Clamp01(crescent + stars + starRing + halo) * SmoothMask(31.5f, 29.0f, dCenter);
                    Color col = Color.Lerp(new Color(0.65f, 0.86f, 1.0f, 1f), new Color(0.96f, 0.99f, 1.0f, 1f), Mathf.Clamp01(crescent + stars));
                    col.a = alpha;
                    tex.SetPixel(x, y, col);
                }
            }
            return SaveSpriteAndImport(tex, path);
        }

        private static Sprite CreateLunarPhaseSprite(string path, int phaseIndex)
        {
            // Port of 5 progressive lunar phase beads from SunMoonDial.tsx (cutOffsets = [4.2, 6.2, 8.2, 10.8, 16])
            const int size = 64;
            Texture2D tex = new Texture2D(size, size, TextureFormat.RGBA32, false);
            float scale = size / 20f;
            float[] cutOffsets = { 4.2f, 6.2f, 8.2f, 10.8f, 16f };
            float cutOffset = cutOffsets[Mathf.Clamp(phaseIndex, 0, cutOffsets.Length - 1)];

            Vector2 center = new Vector2(10f, 10f) * scale;
            Vector2 cutCenter = new Vector2(10f + cutOffset, 10f) * scale;
            float moonR = 6.8f * scale;
            float cutR = 6.0f * scale;

            for (int y = 0; y < size; y++)
            {
                for (int x = 0; x < size; x++)
                {
                    Vector2 p = new Vector2(x, y);
                    float dMoon = Vector2.Distance(p, center);
                    float outerMask = Mathf.Clamp01((moonR - dMoon) * 0.85f + 0.5f);
                    float cutMask = phaseIndex < 4
                        ? Mathf.Clamp01((Vector2.Distance(p, cutCenter) - cutR) * 0.85f + 0.5f)
                        : 1f;
                    float alpha = Mathf.Clamp01(outerMask * cutMask);
                    tex.SetPixel(x, y, new Color(1f, 1f, 1f, alpha));
                }
            }
            return SaveSpriteAndImport(tex, path);
        }

        private static Sprite CreateSunBeadRingSprite(string path)
        {
            const int size = 64;
            Texture2D tex = new Texture2D(size, size, TextureFormat.RGBA32, false);
            Vector2 c = new Vector2(size * 0.5f, size * 0.5f);
            float outerR = size * 0.44f;
            float innerR = size * 0.30f;

            for (int y = 0; y < size; y++)
            {
                for (int x = 0; x < size; x++)
                {
                    float r = Vector2.Distance(new Vector2(x, y), c);
                    float outerMask = Mathf.Clamp01((outerR - r) * 0.85f + 0.5f);
                    float innerMask = Mathf.Clamp01((r - innerR) * 0.85f + 0.5f);
                    tex.SetPixel(x, y, new Color(1f, 1f, 1f, Mathf.Clamp01(outerMask * innerMask)));
                }
            }
            return SaveSpriteAndImport(tex, path);
        }

        private static Sprite CreateFinialStarSprite(string path)
        {
            const int size = 64;
            Texture2D tex = new Texture2D(size, size, TextureFormat.RGBA32, false);
            Vector2 c = new Vector2(size * 0.5f, size * 0.5f);
            float radius = size * 0.46f;

            for (int y = 0; y < size; y++)
            {
                for (int x = 0; x < size; x++)
                {
                    float u = Mathf.Abs(x - c.x) / radius;
                    float v = Mathf.Abs(y - c.y) / radius;
                    float sdf = Mathf.Pow(u, 0.52f) + Mathf.Pow(v, 0.52f);
                    float alpha = Mathf.Clamp01((1.0f - sdf) * 4.5f);
                    tex.SetPixel(x, y, new Color(1f, 1f, 1f, alpha));
                }
            }
            return SaveSpriteAndImport(tex, path);
        }

        private static Sprite CreateDiamondNodeSprite(string path)
        {
            const int size = 32;
            Texture2D tex = new Texture2D(size, size, TextureFormat.RGBA32, false);
            for (int y = 0; y < size; y++)
            {
                for (int x = 0; x < size; x++)
                {
                    float dx = Mathf.Abs(x - size * 0.5f) / (size * 0.44f);
                    float dy = Mathf.Abs(y - size * 0.5f) / (size * 0.44f);
                    float alpha = Mathf.Clamp01((1f - (dx + dy)) * 6f);
                    tex.SetPixel(x, y, new Color(1f, 1f, 1f, alpha));
                }
            }
            return SaveSpriteAndImport(tex, path);
        }

        private static Sprite SaveSpriteAndImport(Texture2D tex, string path)
        {
            tex.Apply();
            string fullPath = Path.GetFullPath(path);
            File.WriteAllBytes(fullPath, tex.EncodeToPNG());
            Object.DestroyImmediate(tex);

            AssetDatabase.ImportAsset(path, ImportAssetOptions.ForceUpdate);
            TextureImporter importer = AssetImporter.GetAtPath(path) as TextureImporter;
            if (importer != null)
            {
                importer.textureType = TextureImporterType.Sprite;
                importer.spriteImportMode = SpriteImportMode.Single;
                importer.alphaIsTransparency = true;
                importer.wrapMode = TextureWrapMode.Clamp;
                importer.filterMode = FilterMode.Bilinear;
                TextureImporterSettings settings = new TextureImporterSettings();
                importer.ReadTextureSettings(settings);
                settings.spriteMode = (int)SpriteImportMode.Single;
                settings.spriteAlignment = (int)SpriteAlignment.Center;
                settings.spritePivot = new Vector2(0.5f, 0.5f);
                importer.SetTextureSettings(settings);
                importer.SaveAndReimport();
            }
            return AssetDatabase.LoadAssetAtPath<Sprite>(path);
        }

        private static Texture2D CreateDerivedNormalMap(string sourceImagePath, string outputNormalPath, float strength, TextureWrapMode wrapMode, float microGrainAmp = 0.05f)
        {
            byte[] bytes = File.ReadAllBytes(Path.GetFullPath(sourceImagePath));
            Texture2D src = new Texture2D(2, 2, TextureFormat.RGBA32, false);
            ImageConversion.LoadImage(src, bytes, false);

            int w = src.width;
            int h = src.height;
            Color32[] pixels = src.GetPixels32();
            Object.DestroyImmediate(src);

            float[] lum = new float[w * h];
            for (int i = 0; i < pixels.Length; i++)
            {
                Color32 p = pixels[i];
                float baseLum = (p.r * 0.299f + p.g * 0.587f + p.b * 0.114f) / 255f;
                int x = i % w;
                int y = i / w;
                float microGrain = (Mathf.PerlinNoise(x * 0.22f, y * 0.22f) - 0.5f) * microGrainAmp;
                lum[i] = baseLum + microGrain;
            }

            Texture2D normalTex = new Texture2D(w, h, TextureFormat.RGBA32, false);
            Color32[] outPixels = new Color32[w * h];
            for (int y = 0; y < h; y++)
            {
                int ym = (y - 1 + h) % h;
                int yp = (y + 1) % h;
                for (int x = 0; x < w; x++)
                {
                    int xm = (x - 1 + w) % w;
                    int xp = (x + 1) % w;

                    float tl = lum[ym * w + xm];
                    float t  = lum[ym * w + x];
                    float tr = lum[ym * w + xp];
                    float l  = lum[y * w + xm];
                    float r  = lum[y * w + xp];
                    float bl = lum[yp * w + xm];
                    float b  = lum[yp * w + x];
                    float br = lum[yp * w + xp];

                    float dx = (tr + 2f * r + br) - (tl + 2f * l + bl);
                    float dy = (bl + 2f * b + br) - (tl + 2f * t + tr);
                    Vector3 n = new Vector3(-dx * strength, -dy * strength, 1f).normalized;
                    outPixels[y * w + x] = new Color32(
                        (byte)Mathf.Clamp(Mathf.RoundToInt((n.x * 0.5f + 0.5f) * 255f), 0, 255),
                        (byte)Mathf.Clamp(Mathf.RoundToInt((n.y * 0.5f + 0.5f) * 255f), 0, 255),
                        (byte)Mathf.Clamp(Mathf.RoundToInt((n.z * 0.5f + 0.5f) * 255f), 0, 255),
                        255);
                }
            }

            normalTex.SetPixels32(outPixels);
            normalTex.Apply();

            string fullPath = Path.GetFullPath(outputNormalPath);
            File.WriteAllBytes(fullPath, normalTex.EncodeToPNG());
            Object.DestroyImmediate(normalTex);

            AssetDatabase.ImportAsset(outputNormalPath, ImportAssetOptions.ForceUpdate);
            TextureImporter importer = AssetImporter.GetAtPath(outputNormalPath) as TextureImporter;
            if (importer != null)
            {
                importer.textureType = TextureImporterType.NormalMap;
                importer.wrapMode = wrapMode;
                importer.maxTextureSize = 2048;
                importer.filterMode = FilterMode.Trilinear;
                importer.anisoLevel = 8;
                importer.SaveAndReimport();
            }
            return AssetDatabase.LoadAssetAtPath<Texture2D>(outputNormalPath);
        }

        private static Texture2D CreateLeafClusterTexture(string path)
        {
            const int size = 256;
            Texture2D tex = new Texture2D(size, size, TextureFormat.RGBA32, false);
            Color32[] clear = new Color32[size * size];
            tex.SetPixels32(clear);

            System.Random rng = new System.Random(42);
            for (int i = 0; i < 18; i++)
            {
                float angle = Mathf.Lerp(-2.4f, 2.4f, i / 17f) + ((float)rng.NextDouble() - 0.5f) * 0.35f;
                float dist = Mathf.Lerp(26f, 88f, (i % 3) / 2f) + (float)rng.NextDouble() * 14f;
                Vector2 leafPos = new Vector2(size * 0.5f + Mathf.Sin(angle) * dist, size * 0.36f + Mathf.Cos(angle * 0.65f) * dist * 0.85f);
                float leafLen = Mathf.Lerp(40f, 64f, (float)rng.NextDouble());
                float leafWid = leafLen * 0.44f;
                float shade = Mathf.Lerp(0.55f, 1.05f, (float)rng.NextDouble());
                Color darkGreen = new Color(0.11f * shade, 0.25f * shade, 0.09f * shade, 1f);
                Color brightGreen = new Color(0.26f * shade, 0.48f * shade, 0.16f * shade, 1f);
                PaintLeaf(tex, size, leafPos, angle, leafLen, leafWid, darkGreen, brightGreen);
            }

            Vector2[] flowers = { new Vector2(96, 152), new Vector2(162, 146), new Vector2(128, 192) };
            for (int f = 0; f < flowers.Length; f++)
            {
                PaintBlossom(tex, size, flowers[f], 7f, new Color(0.88f, 0.90f, 0.96f, 1f));
            }

            tex.Apply();
            string fullPath = Path.GetFullPath(path);
            File.WriteAllBytes(fullPath, tex.EncodeToPNG());
            Object.DestroyImmediate(tex);

            AssetDatabase.ImportAsset(path, ImportAssetOptions.ForceUpdate);
            TextureImporter importer = AssetImporter.GetAtPath(path) as TextureImporter;
            if (importer != null)
            {
                importer.textureType = TextureImporterType.Default;
                importer.alphaIsTransparency = true;
                importer.wrapMode = TextureWrapMode.Clamp;
                importer.filterMode = FilterMode.Trilinear;
                importer.SaveAndReimport();
            }
            return AssetDatabase.LoadAssetAtPath<Texture2D>(path);
        }

        private static void PaintLeaf(Texture2D tex, int size, Vector2 center, float angleRad, float length, float width, Color baseCol, Color tipCol)
        {
            float cos = Mathf.Cos(angleRad);
            float sin = Mathf.Sin(angleRad);
            int minX = Mathf.Max(0, Mathf.FloorToInt(center.x - length));
            int maxX = Mathf.Min(size - 1, Mathf.CeilToInt(center.x + length));
            int minY = Mathf.Max(0, Mathf.FloorToInt(center.y - length));
            int maxY = Mathf.Min(size - 1, Mathf.CeilToInt(center.y + length));

            for (int y = minY; y <= maxY; y++)
            {
                for (int x = minX; x <= maxX; x++)
                {
                    float dx = x - center.x;
                    float dy = y - center.y;
                    float lx = dx * cos - dy * sin;
                    float ly = dx * sin + dy * cos;
                    float u = ly / (length * 0.5f);
                    if (u < -1f || u > 1f) continue;

                    float halfW = (width * 0.5f) * Mathf.Sqrt(Mathf.Max(0f, 1f - u * u)) * (1f - u * 0.25f);
                    if (Mathf.Abs(lx) <= halfW)
                    {
                        float vein = Mathf.Exp(-Mathf.Abs(lx) * 0.45f) * 0.14f;
                        Color c = Color.Lerp(baseCol, tipCol, u * 0.5f + 0.5f);
                        c.r = Mathf.Clamp01(c.r + vein * 0.6f);
                        c.g = Mathf.Clamp01(c.g + vein);
                        c.b = Mathf.Clamp01(c.b + vein * 0.4f);
                        tex.SetPixel(x, y, c);
                    }
                }
            }
        }

        private static void PaintBlossom(Texture2D tex, int size, Vector2 center, float radius, Color color)
        {
            int minX = Mathf.Max(0, Mathf.FloorToInt(center.x - radius));
            int maxX = Mathf.Min(size - 1, Mathf.CeilToInt(center.x + radius));
            int minY = Mathf.Max(0, Mathf.FloorToInt(center.y - radius));
            int maxY = Mathf.Min(size - 1, Mathf.CeilToInt(center.y + radius));
            for (int y = minY; y <= maxY; y++)
            {
                for (int x = minX; x <= maxX; x++)
                {
                    if (Vector2.Distance(new Vector2(x, y), center) <= radius)
                        tex.SetPixel(x, y, color);
                }
            }
        }

        private static Mesh BuildFoliageClusterMesh(string name, int cardCount, float radiusXZ, float heightY, float cardScale, int seed)
        {
            Mesh mesh = new Mesh { name = name };
            List<Vector3> verts = new List<Vector3>();
            List<Vector3> norms = new List<Vector3>();
            List<Vector2> uvs = new List<Vector2>();
            List<int> tris = new List<int>();

            System.Random rng = new System.Random(seed);
            Vector3 canopyCenter = new Vector3(0f, heightY * 0.28f, 0f);

            for (int i = 0; i < cardCount; i++)
            {
                float t = (float)i / Mathf.Max(1, cardCount - 1);
                float azimuth = i * 2.3999632f + ((float)rng.NextDouble() - 0.5f) * 0.4f;
                float rFrac = Mathf.Sqrt(t);
                float r = rFrac * radiusXZ * Mathf.Lerp(0.55f, 1.0f, (float)rng.NextDouble());
                float y = (1f - rFrac * 0.72f) * heightY * Mathf.Lerp(0.45f, 1.0f, (float)rng.NextDouble());

                Vector3 pos = new Vector3(Mathf.Cos(azimuth) * r, y, Mathf.Sin(azimuth) * r);
                Quaternion rot = Quaternion.Euler(
                    Mathf.Lerp(-38f, 38f, (float)rng.NextDouble()),
                    azimuth * Mathf.Rad2Deg + Mathf.Lerp(-35f, 35f, (float)rng.NextDouble()),
                    Mathf.Lerp(-30f, 30f, (float)rng.NextDouble()));

                float s = cardScale * Mathf.Lerp(0.75f, 1.25f, (float)rng.NextDouble());
                Vector3[] corners =
                {
                    new Vector3(-0.5f * s, 0f, 0f),
                    new Vector3( 0.5f * s, 0f, 0f),
                    new Vector3( 0.5f * s, 1.0f * s, 0f),
                    new Vector3(-0.5f * s, 1.0f * s, 0f)
                };
                Vector2[] quadUvs =
                {
                    new Vector2(0f, 0f),
                    new Vector2(1f, 0f),
                    new Vector2(1f, 1f),
                    new Vector2(0f, 1f)
                };

                int baseIdx = verts.Count;
                for (int c = 0; c < 4; c++)
                {
                    Vector3 wp = pos + rot * corners[c];
                    verts.Add(wp);
                    Vector3 radialNorm = (wp - canopyCenter).normalized;
                    if (radialNorm.sqrMagnitude < 0.001f) radialNorm = Vector3.up;
                    norms.Add(Vector3.Slerp(radialNorm, Vector3.up, 0.35f).normalized);
                    uvs.Add(quadUvs[c]);
                }

                tris.Add(baseIdx); tris.Add(baseIdx + 2); tris.Add(baseIdx + 1);
                tris.Add(baseIdx); tris.Add(baseIdx + 3); tris.Add(baseIdx + 2);
            }

            mesh.SetVertices(verts);
            mesh.SetNormals(norms);
            mesh.SetUVs(0, uvs);
            mesh.SetTriangles(tris, 0);
            mesh.RecalculateBounds();
            return mesh;
        }

        private static Mesh BuildMinimalAstrolabeMesh(string meshName)
        {
            Mesh mesh = new Mesh { name = meshName };
            List<Vector3> verts = new List<Vector3>();
            List<Vector2> uvs = new List<Vector2>();
            List<int> tris = new List<int>();

            const int segments = 72;
            AddBeveledRingBand(verts, uvs, tris, 1.97f, 2.07f, 0.020f, 0.018f, segments);
            AddBeveledRingBand(verts, uvs, tris, 1.71f, 1.76f, 0.012f, 0.013f, segments);

            // 4 subtle cardinal compass diamonds spanning the inlaid track
            for (int c = 0; c < 4; c++)
            {
                float ang = c * (Mathf.PI * 0.5f);
                Vector3 radDir = new Vector3(Mathf.Cos(ang), 0f, Mathf.Sin(ang));
                Vector3 tanDir = new Vector3(-Mathf.Sin(ang), 0f, Mathf.Cos(ang));

                Vector3 peak = radDir * 1.89f + new Vector3(0f, 0.020f, 0f);
                Vector3 pInner = radDir * 1.69f;
                Vector3 pOuter = radDir * 2.09f;
                Vector3 pLeft = radDir * 1.89f - tanDir * 0.11f;
                Vector3 pRight = radDir * 1.89f + tanDir * 0.11f;

                AddFacetedTriangle(verts, uvs, tris, peak, pInner, pRight);
                AddFacetedTriangle(verts, uvs, tris, peak, pRight, pOuter);
                AddFacetedTriangle(verts, uvs, tris, peak, pOuter, pLeft);
                AddFacetedTriangle(verts, uvs, tris, peak, pLeft, pInner);
            }

            mesh.SetVertices(verts);
            mesh.SetUVs(0, uvs);
            mesh.SetTriangles(tris, 0);
            mesh.RecalculateNormals();
            mesh.RecalculateBounds();
            return mesh;
        }

        private static void AddBeveledRingBand(
            List<Vector3> verts,
            List<Vector2> uvs,
            List<int> tris,
            float innerR,
            float outerR,
            float bevelInset,
            float heightY,
            int segments)
        {
            int baseIdx = verts.Count;
            float[] radii = { innerR, innerR + bevelInset, outerR - bevelInset, outerR };
            float[] heights = { 0f, heightY, heightY, 0f };

            for (int i = 0; i <= segments; i++)
            {
                float u = (float)i / segments;
                float theta = u * Mathf.PI * 2f;
                float cos = Mathf.Cos(theta);
                float sin = Mathf.Sin(theta);

                for (int p = 0; p < 4; p++)
                {
                    verts.Add(new Vector3(radii[p] * cos, heights[p], radii[p] * sin));
                    uvs.Add(new Vector2(u * 8f, p / 3f));
                }
            }

            for (int i = 0; i < segments; i++)
            {
                int row0 = baseIdx + i * 4;
                int row1 = baseIdx + (i + 1) * 4;
                for (int p = 0; p < 3; p++)
                {
                    int v00 = row0 + p;
                    int v01 = row0 + p + 1;
                    int v10 = row1 + p;
                    int v11 = row1 + p + 1;

                    tris.Add(v00); tris.Add(v10); tris.Add(v11);
                    tris.Add(v00); tris.Add(v11); tris.Add(v01);
                }
            }
        }

        private static void AddFacetedTriangle(
            List<Vector3> verts,
            List<Vector2> uvs,
            List<int> tris,
            Vector3 a,
            Vector3 b,
            Vector3 c)
        {
            int idx = verts.Count;
            verts.Add(a);
            verts.Add(b);
            verts.Add(c);
            uvs.Add(new Vector2(0.5f, 1f));
            uvs.Add(new Vector2(0f, 0f));
            uvs.Add(new Vector2(1f, 0f));
            tris.Add(idx);
            tris.Add(idx + 1);
            tris.Add(idx + 2);
        }

        private static Texture2D CreateStoneTileNormal(string path)
        {
            const int size = 512;
            Texture2D tex = new Texture2D(size, size, TextureFormat.RGBA32, false);
            int cols = 4;
            int rows = 4;
            int cellW = size / cols;
            int cellH = size / rows;

            float[,] h = new float[size, size];
            for (int y = 0; y < size; y++)
            {
                int row = y / cellH;
                int localY = y % cellH;
                int xOffset = (row % 2 == 1) ? cellW / 2 : 0;
                for (int x = 0; x < size; x++)
                {
                    int sx = (x + xOffset) % size;
                    int localX = sx % cellW;
                    int edgeDist = Mathf.Min(Mathf.Min(localX, cellW - 1 - localX), Mathf.Min(localY, cellH - 1 - localY));
                    float bevel = Mathf.Clamp01(edgeDist / 7f);
                    float bump = Mathf.PerlinNoise(x * 0.08f, y * 0.08f) * 0.15f;
                    h[x, y] = bevel * 0.85f + bump;
                }
            }

            for (int y = 0; y < size; y++)
            {
                for (int x = 0; x < size; x++)
                {
                    float dx = h[(x + 1) % size, y] - h[(x - 1 + size) % size, y];
                    float dy = h[x, (y + 1) % size] - h[x, (y - 1 + size) % size];
                    Vector3 n = new Vector3(-dx * 2.2f, -dy * 2.2f, 1f).normalized;
                    tex.SetPixel(x, y, new Color(n.x * 0.5f + 0.5f, n.y * 0.5f + 0.5f, n.z * 0.5f + 0.5f, 1f));
                }
            }

            tex.Apply();
            return SaveTextureAndImport(tex, path, true);
        }

        private static Texture2D CreateStoneMicroGrainNormal(string path)
        {
            const int size = 512;
            Texture2D tex = new Texture2D(size, size, TextureFormat.RGBA32, false);
            float[,] h = new float[size, size];
            for (int y = 0; y < size; y++)
            {
                float ny = (float)y / size;
                for (int x = 0; x < size; x++)
                {
                    float nx = (float)x / size;
                    float v = PeriodicValueNoise(nx * 16f, ny * 16f, 16) * 0.42f
                            + PeriodicValueNoise(nx * 32f, ny * 32f, 32) * 0.33f
                            + PeriodicValueNoise(nx * 64f, ny * 64f, 64) * 0.25f;
                    h[x, y] = v;
                }
            }
            for (int y = 0; y < size; y++)
            {
                for (int x = 0; x < size; x++)
                {
                    float dx = h[(x + 1) % size, y] - h[(x - 1 + size) % size, y];
                    float dy = h[x, (y + 1) % size] - h[x, (y - 1 + size) % size];
                    Vector3 n = new Vector3(-dx * 2.6f, -dy * 2.6f, 1f).normalized;
                    tex.SetPixel(x, y, new Color(n.x * 0.5f + 0.5f, n.y * 0.5f + 0.5f, n.z * 0.5f + 0.5f, 1f));
                }
            }
            tex.Apply();
            return SaveTextureAndImport(tex, path, true);
        }

        private static Texture2D CreateCarvedSandstoneAlbedo(string path)
        {
            const int size = 512;
            Texture2D tex = new Texture2D(size, size, TextureFormat.RGBA32, false);
            for (int y = 0; y < size; y++)
            {
                float rowY = (y % 128) / 128f;
                float bevelY = Mathf.Clamp01(Mathf.Min(rowY, 1f - rowY) * 14f);
                float seamY = (y % 128 < 4 || y % 128 >= 124) ? 0.72f : Mathf.Lerp(0.84f, 1.0f, bevelY);
                int rowIdx = y / 128;
                int offset = (rowIdx % 2) * 64;
                for (int x = 0; x < size; x++)
                {
                    int sx = (x + offset) % size;
                    int cellX = sx % 128;
                    float bevelX = Mathf.Clamp01(Mathf.Min(cellX, 127 - cellX) / 9f);
                    bool blockJoint = cellX < 3 || cellX >= 125;
                    float jointShade = blockJoint ? 0.72f : Mathf.Lerp(0.86f, 1.0f, bevelX);
                    float grain = PeriodicValueNoise((float)x / size * 16f, (float)y / size * 16f, 16) * 0.08f
                                + PeriodicValueNoise((float)x / size * 48f, (float)y / size * 48f, 48) * 0.04f;
                    float v = (0.90f + grain - 0.03f) * seamY * jointShade;
                    tex.SetPixel(x, y, new Color(v * 0.995f, v * 0.978f, v * 0.935f, 1f));
                }
            }
            tex.Apply();
            return SaveTextureAndImport(tex, path, false);
        }

        private static Texture2D CreateWaterRippleNormal(string path)
        {
            const int size = 512;
            Texture2D tex = new Texture2D(size, size, TextureFormat.RGBA32, false);
            float[,] h = new float[size, size];
            for (int y = 0; y < size; y++)
            {
                float ny = (float)y / size;
                for (int x = 0; x < size; x++)
                {
                    float nx = (float)x / size;
                    float v = PeriodicValueNoise(nx * 6f, ny * 6f, 6) * 0.50f
                            + PeriodicValueNoise(nx * 12f, ny * 12f, 12) * 0.28f
                            + PeriodicValueNoise(nx * 24f, ny * 24f, 24) * 0.14f
                            + PeriodicValueNoise(nx * 48f, ny * 48f, 48) * 0.08f;
                    h[x, y] = v;
                }
            }
            for (int y = 0; y < size; y++)
            {
                for (int x = 0; x < size; x++)
                {
                    float dx = h[(x + 1) % size, y] - h[(x - 1 + size) % size, y];
                    float dy = h[x, (y + 1) % size] - h[x, (y - 1 + size) % size];
                    Vector3 n = new Vector3(-dx * 2.1f, -dy * 2.1f, 1f).normalized;
                    tex.SetPixel(x, y, new Color(n.x * 0.5f + 0.5f, n.y * 0.5f + 0.5f, n.z * 0.5f + 0.5f, 1f));
                }
            }
            tex.Apply();
            return SaveTextureAndImport(tex, path, true);
        }

        private static float PeriodicValueNoise(float x, float y, int period)
        {
            int x0 = Mathf.FloorToInt(x);
            int y0 = Mathf.FloorToInt(y);
            float fx = x - x0;
            float fy = y - y0;
            float sx = fx * fx * (3f - 2f * fx);
            float sy = fy * fy * (3f - 2f * fy);

            int ix0 = ((x0 % period) + period) % period;
            int iy0 = ((y0 % period) + period) % period;
            int ix1 = (ix0 + 1) % period;
            int iy1 = (iy0 + 1) % period;

            float v00 = Hash2D(ix0, iy0, period);
            float v10 = Hash2D(ix1, iy0, period);
            float v01 = Hash2D(ix0, iy1, period);
            float v11 = Hash2D(ix1, iy1, period);

            return Mathf.Lerp(Mathf.Lerp(v00, v10, sx), Mathf.Lerp(v01, v11, sx), sy);
        }

        private static float Hash2D(int x, int y, int salt)
        {
            float n = Mathf.Sin(x * 127.1f + y * 311.7f + salt * 74.7f) * 43758.5453123f;
            return n - Mathf.Floor(n);
        }

        private static Texture2D CreateCardBackCompass(string path)
        {
            const int w = 256;
            const int h = 384;
            Texture2D tex = new Texture2D(w, h, TextureFormat.RGBA32, false);
            for (int y = 0; y < h; y++)
            {
                for (int x = 0; x < w; x++)
                {
                    bool border = x < 14 || x >= w - 14 || y < 14 || y >= h - 14;
                    bool innerLine = (x >= 22 && x <= 26 || x >= w - 27 && x <= w - 23 || y >= 22 && y <= 26 || y >= h - 27 && y <= h - 23) && !border;

                    Vector2 d = new Vector2((x - w * 0.5f) / 86f, (y - h * 0.5f) / 86f);
                    float r = d.magnitude;
                    float ang = Mathf.Atan2(d.y, d.x);
                    float circle = Mathf.Exp(-Mathf.Pow((r - 0.75f) * 18f, 2f));
                    float star = (r < 0.95f) ? Mathf.Pow(Mathf.Abs(Mathf.Cos(ang * 2f)), 14f) * (1f - r * 0.4f) : 0f;

                    Color navy = new Color(0.08f, 0.13f, 0.24f, 1f);
                    Color gold = new Color(0.86f, 0.70f, 0.32f, 1f);
                    Color c = border ? new Color(0.18f, 0.16f, 0.14f, 1f) : Color.Lerp(navy, gold, Mathf.Clamp01((innerLine ? 1f : 0f) + circle + star));
                    tex.SetPixel(x, y, c);
                }
            }
            tex.Apply();
            return SaveTextureAndImport(tex, path, false);
        }

        private static Texture2D CreateLightShaftTexture(string path)
        {
            const int size = 256;
            Texture2D tex = new Texture2D(size, size, TextureFormat.RGBA32, false);
            for (int y = 0; y < size; y++)
            {
                float v = (float)y / (size - 1);
                float verticalFade = Mathf.Sin(v * Mathf.PI);
                verticalFade = Mathf.Pow(Mathf.Clamp01(verticalFade), 1.35f) * Mathf.Lerp(0.45f, 1.0f, v);

                for (int x = 0; x < size; x++)
                {
                    float u = (float)x / (size - 1);
                    float centerDist = (u - 0.5f) * 2.0f;
                    float horizFade = Mathf.Exp(-centerDist * centerDist * 3.8f);
                    float edgeClamp = Mathf.SmoothStep(0f, 1f, Mathf.Clamp01((1f - Mathf.Abs(centerDist)) * 4f));
                    float rays = 0.72f + 0.28f * Mathf.Sin(u * Mathf.PI * 5f + 0.4f) * Mathf.Cos(u * Mathf.PI * 3f);

                    float alpha = Mathf.Clamp01(verticalFade * horizFade * edgeClamp * rays);
                    tex.SetPixel(x, y, new Color(1f, 1f, 1f, alpha));
                }
            }
            tex.Apply();
            return SaveTextureAndImport(tex, path, false, TextureWrapMode.Clamp);
        }

        private static Texture2D CreateShockwaveRingTexture(string path)
        {
            const int size = 128;
            Texture2D tex = new Texture2D(size, size, TextureFormat.RGBA32, false);
            Vector2 c = new Vector2(size * 0.5f, size * 0.5f);
            for (int y = 0; y < size; y++)
            {
                for (int x = 0; x < size; x++)
                {
                    float r = Vector2.Distance(new Vector2(x, y), c) / (size * 0.5f);
                    float mainRing = Mathf.Exp(-Mathf.Pow((r - 0.78f) * 16f, 2f));
                    float innerSoft = Mathf.Exp(-Mathf.Pow((r - 0.58f) * 8f, 2f)) * 0.35f;
                    float alpha = Mathf.Clamp01(mainRing + innerSoft);
                    if (r > 0.98f) alpha = 0f;
                    tex.SetPixel(x, y, new Color(1f, 1f, 1f, alpha));
                }
            }
            tex.Apply();
            return SaveTextureAndImport(tex, path, false, TextureWrapMode.Clamp);
        }

        private static Texture2D CreateCombatSlashTexture(string path)
        {
            const int size = 128;
            Texture2D tex = new Texture2D(size, size, TextureFormat.RGBA32, false);
            Vector2 c = new Vector2(size * 0.5f, size * 0.5f);
            for (int y = 0; y < size; y++)
            {
                for (int x = 0; x < size; x++)
                {
                    Vector2 d = (new Vector2(x, y) - c) / (size * 0.5f);
                    float r = d.magnitude;
                    float a = Mathf.Atan2(d.y, d.x);
                    float angularMask = Mathf.Clamp01(1f - Mathf.Abs(a) / 1.45f);
                    float thickness = Mathf.Lerp(14f, 42f, 1f - angularMask);
                    float arcBand = Mathf.Exp(-Mathf.Pow((r - 0.66f) * thickness, 2f));
                    float alpha = Mathf.Clamp01(arcBand * Mathf.Pow(angularMask, 0.65f));
                    if (r > 0.98f) alpha = 0f;
                    tex.SetPixel(x, y, new Color(1f, 1f, 1f, alpha));
                }
            }
            tex.Apply();
            return SaveTextureAndImport(tex, path, false, TextureWrapMode.Clamp);
        }

        private static Texture2D CreateSoftParticleTexture(string path)
        {
            const int size = 128;
            Texture2D tex = new Texture2D(size, size, TextureFormat.RGBA32, false);
            Vector2 c = new Vector2(size * 0.5f, size * 0.5f);
            for (int y = 0; y < size; y++)
            {
                for (int x = 0; x < size; x++)
                {
                    float dist = Vector2.Distance(new Vector2(x, y), c) / (size * 0.5f);
                    float alpha = Mathf.Pow(Mathf.Clamp01(1f - dist), 2.2f);
                    tex.SetPixel(x, y, new Color(1f, 1f, 1f, alpha));
                }
            }
            tex.Apply();
            return SaveTextureAndImport(tex, path, false);
        }

        private static Sprite CreateCircleSprite(string path)
        {
            const int size = 128;
            Texture2D tex = new Texture2D(size, size, TextureFormat.RGBA32, false);
            Vector2 c = new Vector2(size * 0.5f, size * 0.5f);
            float radius = size * 0.48f;
            for (int y = 0; y < size; y++)
            {
                for (int x = 0; x < size; x++)
                {
                    float dist = Vector2.Distance(new Vector2(x, y), c) / radius;
                    float alpha = Mathf.Exp(-dist * dist * 3.4f) * Mathf.Clamp01((1.0f - dist) * 3.0f);
                    tex.SetPixel(x, y, new Color(1f, 1f, 1f, Mathf.Clamp01(alpha)));
                }
            }
            return SaveSpriteAndImport(tex, path);
        }

        private static Texture2D SaveTextureAndImport(Texture2D tex, string assetPath, bool isNormalMap, TextureWrapMode wrapMode = TextureWrapMode.Repeat)
        {
            string fullPath = Path.GetFullPath(assetPath);
            File.WriteAllBytes(fullPath, tex.EncodeToPNG());
            Object.DestroyImmediate(tex);

            AssetDatabase.ImportAsset(assetPath, ImportAssetOptions.ForceUpdate);
            TextureImporter importer = AssetImporter.GetAtPath(assetPath) as TextureImporter;
            if (importer != null)
            {
                importer.textureType = isNormalMap ? TextureImporterType.NormalMap : TextureImporterType.Default;
                importer.wrapMode = wrapMode;
                importer.filterMode = FilterMode.Trilinear;
                importer.anisoLevel = 8;
                importer.SaveAndReimport();
            }

            return AssetDatabase.LoadAssetAtPath<Texture2D>(assetPath);
        }

        private static void SetBuildScene(string scenePath)
        {
            List<EditorBuildSettingsScene> scenes = new List<EditorBuildSettingsScene>(EditorBuildSettings.scenes);
            bool found = false;
            for (int i = 0; i < scenes.Count; i++)
            {
                if (scenes[i].path == scenePath)
                {
                    scenes[i].enabled = true;
                    found = true;
                }
            }
            if (!found)
                scenes.Insert(0, new EditorBuildSettingsScene(scenePath, true));
            EditorBuildSettings.scenes = scenes.ToArray();
        }

        private static void EnsureFolder(string folderPath)
        {
            if (AssetDatabase.IsValidFolder(folderPath)) return;
            string parent = Path.GetDirectoryName(folderPath)?.Replace("\\", "/");
            string name = Path.GetFileName(folderPath);
            if (!string.IsNullOrEmpty(parent))
                AssetDatabase.CreateFolder(parent, name);
        }
    }
}
