using System.Collections.Generic;
using System.IO;
using ArcaneTavern.Arena;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;
using UnityEngine.SceneManagement;

namespace ArcaneTavern.Editor
{
    /// <summary>
    /// Builds the dedicated additive Live Animated Splash Lobby scene (LobbyObservatory.unity):
    /// 16:9 painterly alpine key-art backdrop with moving volumetric sunbeams, drifting valley mist,
    /// wind-swept foreground sparkles, mouse parallax + breathing zoom, Day/Night crystal glow grading,
    /// and a soaring articulated winged dragon gliding over the misty peaks.
    /// </summary>
    public static class LobbyObservatoryBuilder
    {
        private const string ScenePath = "Assets/Scenes/LobbyObservatory.unity";
        private const string MatchScenePath = "Assets/Scenes/TempleArena.unity";
        private const string MaterialDir = "Assets/Art/Materials";
        private const string LobbyMatDir = "Assets/Art/Materials/Lobby";
        private const string LobbyTexDir = "Assets/Art/Textures/Lobby";
        private const string TextureDir = "Assets/Art/Textures";
        private const string MeshDir = "Assets/Art/Meshes";
        private const string VolumeProfilePath = "Assets/Settings/LobbyObservatoryVolumeProfile.asset";
        private const string BackdropTexPath = LobbyTexDir + "/LobbyKeyArt_Backdrop.png";
        private const string MistTexPath = LobbyTexDir + "/LobbyMist_Cloud.png";

        [MenuItem("Arcane Tavern/Build Lobby Observatory Scene")]
        public static void BuildScene()
        {
            string previousScenePath = SceneManager.GetActiveScene().path;

            EnsureFolder("Assets/Art");
            EnsureFolder(TextureDir);
            EnsureFolder(LobbyTexDir);
            EnsureFolder(MaterialDir);
            EnsureFolder(LobbyMatDir);
            EnsureFolder(MeshDir);
            EnsureFolder("Assets/Settings");
            EnsureFolder("Assets/Scenes");

            // 1. Import high-res Key Art PNG & generate seamless valley mist cloud texture
            Texture2D backdropTex = ImportKeyArtTexture(BackdropTexPath);
            Texture2D mistTex = CreateProceduralMistTexture(MistTexPath);
            Texture2D lightShaftTex = AssetDatabase.LoadAssetAtPath<Texture2D>($"{TextureDir}/LightShaft_Gradient.png");
            Material wispMat = AssetDatabase.LoadAssetAtPath<Material>($"{MaterialDir}/M_ArcaneWispParticle.mat")
                               ?? new Material(Shader.Find("Universal Render Pipeline/Particles/Unlit"));

            // 2. Materials & meshes (also ensure reusable Observatory Shrine gimbal/core assets exist for TempleArenaBuilder)
            Material backdropMat = CreateSplashBackdropMaterial($"{LobbyMatDir}/M_LobbyLiveSplash.mat", backdropTex);
            Material mistMat = CreateMistMaterial($"{LobbyMatDir}/M_LobbyMist.mat", mistTex);
            Material godRayMat = CreateDoubleSidedAdditiveMat($"{LobbyMatDir}/M_LobbyGodRay.mat", lightShaftTex, new Color(1.0f, 0.85f, 0.52f, 0.22f));
            Material birdMat = CreateSilhouetteMaterial($"{LobbyMatDir}/M_LobbyBirdSilhouette.mat");
            CreateEmissiveLitMat($"{LobbyMatDir}/M_LobbyAstrolabeCore.mat", new Color(1.0f, 0.86f, 0.48f, 1f), 2.5f);
            CreateAstrolabeGimbalMat($"{LobbyMatDir}/M_LobbyAstrolabeRing.mat");
            SaveMeshAsset(CreateTorusMesh(1.0f, 0.042f, 56, 14), $"{MeshDir}/LobbyAstrolabeGimbal.asset");

            DeleteAssetIfExists($"{MeshDir}/LobbyDragonBody.asset");
            DeleteAssetIfExists($"{MeshDir}/LobbyDragonWing.asset");
            DeleteAssetIfExists($"{MeshDir}/LobbyDragonTail.asset");
            DeleteAssetIfExists($"{LobbyMatDir}/M_LobbyDragonSilhouette.mat");
            Mesh birdMesh = SaveMeshAsset(CreateBirdMesh(), $"{MeshDir}/LobbyBirdSilhouette.asset");

            VolumeProfile volumeProfile = CreateOrUpdateVolumeProfile();

            // 3. Create clean additive Live Splash scene
            Scene scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
            RenderSettings.ambientMode = AmbientMode.Flat;
            RenderSettings.ambientLight = new Color(0.55f, 0.56f, 0.62f);

            GameObject root = new GameObject("LobbyObservatoryRoot");

            Vector3 camPos = new Vector3(0f, 0f, -10f);
            GameObject camGo = new GameObject("LobbyObservatoryCamera");
            camGo.transform.SetParent(root.transform, false);
            camGo.tag = "Untagged"; // Keep TempleArena Main Camera & AudioListener unambiguous
            camGo.transform.position = camPos;
            camGo.transform.rotation = Quaternion.identity;

            Camera splashCam = camGo.AddComponent<Camera>();
            splashCam.fieldOfView = 38f;
            splashCam.nearClipPlane = 0.2f;
            splashCam.farClipPlane = 40f;
            splashCam.clearFlags = CameraClearFlags.SolidColor;
            splashCam.backgroundColor = new Color(0.05f, 0.07f, 0.12f, 1f);
            splashCam.allowHDR = true;
            var urpCam = camGo.AddComponent<UniversalAdditionalCameraData>();
            urpCam.renderPostProcessing = true;
            urpCam.antialiasing = AntialiasingMode.FastApproximateAntialiasing;

            GameObject volGo = new GameObject("LobbyGlobalVolume");
            volGo.transform.SetParent(root.transform, false);
            Volume volume = volGo.AddComponent<Volume>();
            volume.isGlobal = true;
            volume.priority = 10f;
            volume.sharedProfile = volumeProfile;

            // 4. Overscaled 16:9 Live Splash Backdrop Quad at z = 2.0 (1.12x camera frustum for parallax overscan)
            GameObject backdropGo = CreatePrimitive(PrimitiveType.Quad, "LiveSplashBackdrop", root.transform,
                new Vector3(0f, 0f, 2.0f), Vector3.zero, new Vector3(16.45f, 9.26f, 1f), backdropMat);
            if (backdropTex != null)
                backdropMat.SetTexture("_BaseMap", backdropTex);

            // 5. Scrolling Valley Mist Layers over lower-left cliff chasm & lower-right mountain valley
            Renderer[] mistRenderers =
            {
                CreatePrimitive(PrimitiveType.Quad, "ValleyMist_LowerLeft", root.transform,
                    new Vector3(-2.8f, -2.55f, -0.35f), Vector3.zero, new Vector3(10.5f, 3.2f, 1f), mistMat).GetComponent<Renderer>(),
                CreatePrimitive(PrimitiveType.Quad, "ValleyMist_MidRight", root.transform,
                    new Vector3(3.4f, -1.75f, 0.55f), Vector3.zero, new Vector3(11.0f, 3.6f, 1f), mistMat).GetComponent<Renderer>(),
                CreatePrimitive(PrimitiveType.Quad, "ValleyMist_FarRightCliff", root.transform,
                    new Vector3(4.9f, -0.45f, 0.80f), Vector3.zero, new Vector3(8.5f, 2.6f, 1f), mistMat).GetComponent<Renderer>()
            };

            // 6. Moving Diagonal Sunbeams radiating from left-center sunrise gap across the peaks
            GameObject beamsRoot = new GameObject("LiveSplashSunbeams");
            beamsRoot.transform.SetParent(root.transform, false);
            beamsRoot.transform.position = new Vector3(-0.6f, 1.35f, 0.15f);
            beamsRoot.transform.rotation = Quaternion.Euler(0f, 0f, -34f);
            Renderer[] beamRenderers =
            {
                CreatePrimitive(PrimitiveType.Quad, "Sunbeam_1", beamsRoot.transform, new Vector3(-0.8f, 0.2f, 0f), Vector3.zero, new Vector3(2.2f, 9.5f, 1f), godRayMat).GetComponent<Renderer>(),
                CreatePrimitive(PrimitiveType.Quad, "Sunbeam_2", beamsRoot.transform, new Vector3(1.1f, -0.1f, 0f), Vector3.zero, new Vector3(2.8f, 10.5f, 1f), godRayMat).GetComponent<Renderer>(),
                CreatePrimitive(PrimitiveType.Quad, "Sunbeam_3", beamsRoot.transform, new Vector3(2.9f, -0.4f, 0f), Vector3.zero, new Vector3(1.9f, 8.8f, 1f), godRayMat).GetComponent<Renderer>()
            };

            // 7. Distant Valley Birds
            Transform[] birds = BuildDistantBirds(root.transform, birdMesh, birdMat);

            // 8. Foreground Wind-Swept Arcane Sparkles (blowing gently left -> right)
            ParticleSystem sparksPs = BuildWindSparks(root.transform, wispMat);

            // 9. Attach & configure Live Splash Controller
            GameObject ctrlGo = new GameObject("LobbyLiveSplashController");
            ctrlGo.transform.SetParent(root.transform, false);
            LobbyLiveSplashController controller = ctrlGo.AddComponent<LobbyLiveSplashController>();
            controller.Configure(
                splashCam, camPos, backdropMat,
                mistRenderers, beamRenderers, sparksPs,
                birds);

            // 10. Save LobbyObservatory.unity, register Build Settings, and restore TempleArena.unity
            EditorSceneManager.SaveScene(scene, ScenePath);
            RegisterBuildScenes();
            AssetDatabase.SaveAssets();
            AssetDatabase.Refresh();

            if (!string.IsNullOrEmpty(previousScenePath) && File.Exists(previousScenePath))
                EditorSceneManager.OpenScene(previousScenePath, OpenSceneMode.Single);
            else if (AssetDatabase.LoadAssetAtPath<SceneAsset>(MatchScenePath) != null)
                EditorSceneManager.OpenScene(MatchScenePath, OpenSceneMode.Single);

            Debug.Log("[LobbyObservatoryBuilder] Built Live Animated Key-Art Splash LobbyObservatory.unity successfully.");
        }

        private static Transform[] BuildDistantBirds(Transform parent, Mesh birdMesh, Material mat)
        {
            Vector3[] positions =
            {
                new Vector3(4.2f, -0.15f, 0.92f),
                new Vector3(4.55f, -0.02f, 0.94f),
                new Vector3(4.78f, -0.22f, 0.91f),
                new Vector3(2.15f, 1.05f, 0.95f)
            };
            Transform[] arr = new Transform[positions.Length];
            for (int i = 0; i < positions.Length; i++)
            {
                GameObject b = CreateMeshObj($"DistantBird_{i + 1}", parent, birdMesh, mat, Vector3.one * (0.14f + (i % 2) * 0.03f));
                b.transform.localPosition = positions[i];
                arr[i] = b.transform;
            }
            return arr;
        }

        private static ParticleSystem BuildWindSparks(Transform parent, Material wispMat)
        {
            GameObject go = new GameObject("WindArcaneSparks");
            go.transform.SetParent(parent, false);
            go.transform.position = new Vector3(-3.5f, -0.8f, -1.6f);

            ParticleSystem ps = go.AddComponent<ParticleSystem>();
            var main = ps.main;
            main.duration = 6f;
            main.loop = true;
            main.startLifetime = new ParticleSystem.MinMaxCurve(3.5f, 5.5f);
            main.startSpeed = new ParticleSystem.MinMaxCurve(0.45f, 0.95f);
            main.startSize = new ParticleSystem.MinMaxCurve(0.035f, 0.095f);
            main.startColor = new Color(1.0f, 0.88f, 0.56f, 0.65f);
            main.simulationSpace = ParticleSystemSimulationSpace.World;
            main.playOnAwake = true;

            var emission = ps.emission;
            emission.rateOverTime = 22f;

            var shape = ps.shape;
            shape.shapeType = ParticleSystemShapeType.Box;
            shape.scale = new Vector3(11f, 6.2f, 1.5f);

            var vel = ps.velocityOverLifetime;
            vel.enabled = true;
            vel.space = ParticleSystemSimulationSpace.World;
            vel.x = new ParticleSystem.MinMaxCurve(0.45f, 0.95f);
            vel.y = new ParticleSystem.MinMaxCurve(0.06f, 0.24f);
            vel.z = new ParticleSystem.MinMaxCurve(0f, 0f);

            var psRenderer = go.GetComponent<ParticleSystemRenderer>();
            psRenderer.sharedMaterial = wispMat;
            psRenderer.renderMode = ParticleSystemRenderMode.Billboard;
            return ps;
        }

        private static Texture2D ImportKeyArtTexture(string assetPath)
        {
            AssetDatabase.ImportAsset(assetPath, ImportAssetOptions.ForceUpdate);
            TextureImporter importer = AssetImporter.GetAtPath(assetPath) as TextureImporter;
            if (importer != null)
            {
                importer.textureType = TextureImporterType.Default;
                importer.sRGBTexture = true;
                importer.wrapMode = TextureWrapMode.Clamp;
                importer.mipmapEnabled = false;
                importer.maxTextureSize = 2048;
                importer.textureCompression = TextureImporterCompression.CompressedHQ;
                importer.SaveAndReimport();
            }
            return AssetDatabase.LoadAssetAtPath<Texture2D>(assetPath);
        }

        private static Texture2D CreateProceduralMistTexture(string assetPath)
        {
            const int w = 512;
            const int h = 256;
            Texture2D tex = new Texture2D(w, h, TextureFormat.RGBA32, false);

            for (int y = 0; y < h; y++)
            {
                float ny = (float)y / (h - 1);
                float vertMask = Mathf.Sin(ny * Mathf.PI);
                vertMask *= vertMask;

                for (int x = 0; x < w; x++)
                {
                    // Horizontally periodic noise for seamless scrolling
                    float ang = ((float)x / w) * Mathf.PI * 2f;
                    float cx = Mathf.Cos(ang) * 1.4f + 4.2f;
                    float sx = Mathf.Sin(ang) * 1.4f + 4.2f;
                    float n1 = Mathf.PerlinNoise(cx + ny * 1.3f, sx + ny * 0.9f);
                    float n2 = Mathf.PerlinNoise(cx * 2.3f + 7.1f, sx * 2.3f + ny * 2.6f);
                    float cloud = Mathf.SmoothStep(0.28f, 0.78f, n1 * 0.65f + n2 * 0.35f) * vertMask;
                    tex.SetPixel(x, y, new Color(1f, 1f, 1f, Mathf.Clamp01(cloud)));
                }
            }
            tex.Apply();
            File.WriteAllBytes(assetPath, tex.EncodeToPNG());
            Object.DestroyImmediate(tex);
            AssetDatabase.ImportAsset(assetPath, ImportAssetOptions.ForceUpdate);
            TextureImporter importer = AssetImporter.GetAtPath(assetPath) as TextureImporter;
            if (importer != null)
            {
                importer.wrapMode = TextureWrapMode.Repeat;
                importer.alphaSource = TextureImporterAlphaSource.FromInput;
                importer.mipmapEnabled = false;
                importer.SaveAndReimport();
            }
            return AssetDatabase.LoadAssetAtPath<Texture2D>(assetPath);
        }

        private static void DeleteAssetIfExists(string assetPath)
        {
            if (AssetDatabase.LoadAssetAtPath<Object>(assetPath) != null)
                AssetDatabase.DeleteAsset(assetPath);
        }

        private static Mesh CreateBirdMesh()
        {
            Mesh mesh = new Mesh { name = "LobbyBirdSilhouette" };
            mesh.vertices = new[]
            {
                new Vector3(0f, 0f, 0.28f),
                new Vector3(0f, 0f, -0.18f),
                new Vector3(-0.95f, 0.22f, -0.10f),
                new Vector3(0.95f, 0.22f, -0.10f)
            };
            mesh.triangles = new[]
            {
                0, 1, 2,
                0, 3, 1
            };
            mesh.RecalculateNormals();
            mesh.RecalculateBounds();
            return mesh;
        }

        private static GameObject CreatePrimitive(PrimitiveType type, string name, Transform parent, Vector3 localPos, Vector3 localEuler, Vector3 localScale, Material mat)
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
            r.shadowCastingMode = ShadowCastingMode.Off;
            r.receiveShadows = false;
            return go;
        }

        private static GameObject CreateMeshObj(string name, Transform parent, Mesh mesh, Material mat, Vector3 scale)
        {
            GameObject go = new GameObject(name);
            go.transform.SetParent(parent, false);
            go.transform.localScale = scale;
            MeshFilter mf = go.AddComponent<MeshFilter>();
            mf.sharedMesh = mesh;
            MeshRenderer mr = go.AddComponent<MeshRenderer>();
            mr.sharedMaterial = mat;
            mr.shadowCastingMode = ShadowCastingMode.Off;
            mr.receiveShadows = false;
            return go;
        }

        private static Mesh CreateTorusMesh(float majorRadius, float minorRadius, int majorSegments, int minorSegments)
        {
            Mesh mesh = new Mesh { name = "LobbyAstrolabeGimbal" };
            int vCount = (majorSegments + 1) * (minorSegments + 1);
            Vector3[] verts = new Vector3[vCount];
            Vector3[] norms = new Vector3[vCount];
            Vector2[] uvs = new Vector2[vCount];
            int[] tris = new int[majorSegments * minorSegments * 6];

            int vi = 0;
            for (int i = 0; i <= majorSegments; i++)
            {
                float u = (float)i / majorSegments;
                float phi = u * Mathf.PI * 2f;
                Vector3 ringCenter = new Vector3(Mathf.Cos(phi) * majorRadius, 0f, Mathf.Sin(phi) * majorRadius);
                Vector3 radial = new Vector3(Mathf.Cos(phi), 0f, Mathf.Sin(phi));

                for (int j = 0; j <= minorSegments; j++)
                {
                    float v = (float)j / minorSegments;
                    float theta = v * Mathf.PI * 2f;
                    Vector3 n = (radial * Mathf.Cos(theta) + Vector3.up * Mathf.Sin(theta)).normalized;
                    verts[vi] = ringCenter + n * minorRadius;
                    norms[vi] = n;
                    uvs[vi] = new Vector2(u * 4f, v);
                    vi++;
                }
            }

            int ti = 0;
            int ringStride = minorSegments + 1;
            for (int i = 0; i < majorSegments; i++)
            {
                for (int j = 0; j < minorSegments; j++)
                {
                    int a = i * ringStride + j;
                    int b = (i + 1) * ringStride + j;
                    int c = (i + 1) * ringStride + (j + 1);
                    int d = i * ringStride + (j + 1);

                    tris[ti++] = a;
                    tris[ti++] = d;
                    tris[ti++] = b;
                    tris[ti++] = b;
                    tris[ti++] = d;
                    tris[ti++] = c;
                }
            }

            mesh.vertices = verts;
            mesh.normals = norms;
            mesh.uv = uvs;
            mesh.triangles = tris;
            mesh.RecalculateBounds();
            return mesh;
        }

        private static Mesh SaveMeshAsset(Mesh mesh, string assetPath)
        {
            if (AssetDatabase.LoadAssetAtPath<Mesh>(assetPath) != null)
                AssetDatabase.DeleteAsset(assetPath);
            AssetDatabase.CreateAsset(mesh, assetPath);
            return mesh;
        }

        private static Material CreateSplashBackdropMaterial(string path, Texture2D tex)
        {
            Shader sh = Shader.Find("ArcaneTavern/LobbyLiveSplash");
            Material mat = AssetDatabase.LoadAssetAtPath<Material>(path);
            if (mat == null)
            {
                mat = new Material(sh);
                AssetDatabase.CreateAsset(mat, path);
            }
            else if (sh != null) mat.shader = sh;
            mat.SetTexture("_BaseMap", tex);
            mat.SetFloat("_NightBlend", 0f);
            mat.SetFloat("_DawnPulse", 0.35f);
            EditorUtility.SetDirty(mat);
            return mat;
        }

        private static Material CreateMistMaterial(string path, Texture2D mistTex)
        {
            Shader sh = Shader.Find("ArcaneTavern/LobbyMistScroll");
            Material mat = AssetDatabase.LoadAssetAtPath<Material>(path);
            if (mat == null)
            {
                mat = new Material(sh);
                AssetDatabase.CreateAsset(mat, path);
            }
            else if (sh != null) mat.shader = sh;
            mat.SetTexture("_BaseMap", mistTex);
            mat.SetColor("_BaseColor", new Color(0.98f, 0.94f, 0.88f, 0.34f));
            mat.SetFloat("_ScrollSpeed", 0.022f);
            mat.SetFloat("_FadeEdges", 0.26f);
            EditorUtility.SetDirty(mat);
            return mat;
        }

        private static Material CreateSilhouetteMaterial(string path)
        {
            Shader sh = Shader.Find("Universal Render Pipeline/Unlit");
            Material mat = AssetDatabase.LoadAssetAtPath<Material>(path);
            if (mat == null)
            {
                mat = new Material(sh);
                AssetDatabase.CreateAsset(mat, path);
            }
            else mat.shader = sh;
            mat.SetColor("_BaseColor", new Color(0.28f, 0.31f, 0.40f, 1f));
            mat.SetFloat("_Cull", 0f);
            EditorUtility.SetDirty(mat);
            return mat;
        }

        private static Material CreateDoubleSidedAdditiveMat(string path, Texture2D maskTex, Color tint)
        {
            Shader sh = Shader.Find("Universal Render Pipeline/Unlit");
            Material mat = AssetDatabase.LoadAssetAtPath<Material>(path);
            if (mat == null)
            {
                mat = new Material(sh);
                AssetDatabase.CreateAsset(mat, path);
            }
            else mat.shader = sh;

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

        private static Material CreateEmissiveLitMat(string path, Color baseColor, float intensity)
        {
            Shader sh = Shader.Find("Universal Render Pipeline/Lit");
            Material mat = AssetDatabase.LoadAssetAtPath<Material>(path);
            if (mat == null)
            {
                mat = new Material(sh);
                AssetDatabase.CreateAsset(mat, path);
            }
            else mat.shader = sh;

            mat.SetColor("_BaseColor", baseColor);
            mat.SetColor("_EmissionColor", baseColor * intensity);
            mat.EnableKeyword("_EMISSION");
            mat.SetFloat("_Smoothness", 0.72f);
            EditorUtility.SetDirty(mat);
            return mat;
        }

        private static Material CreateAstrolabeGimbalMat(string path)
        {
            Shader sh = Shader.Find("Universal Render Pipeline/Lit");
            Material mat = AssetDatabase.LoadAssetAtPath<Material>(path);
            if (mat == null)
            {
                mat = new Material(sh);
                AssetDatabase.CreateAsset(mat, path);
            }
            else mat.shader = sh;

            mat.SetColor("_BaseColor", new Color(0.86f, 0.68f, 0.30f, 1f));
            mat.SetFloat("_Metallic", 0.88f);
            mat.SetFloat("_Smoothness", 0.80f);
            mat.SetColor("_EmissionColor", new Color(0.95f, 0.66f, 0.22f, 1f) * 0.75f);
            mat.EnableKeyword("_EMISSION");
            EditorUtility.SetDirty(mat);
            return mat;
        }

        private static VolumeProfile CreateOrUpdateVolumeProfile()
        {
            if (AssetDatabase.LoadAssetAtPath<VolumeProfile>(VolumeProfilePath) != null)
                AssetDatabase.DeleteAsset(VolumeProfilePath);

            VolumeProfile profile = ScriptableObject.CreateInstance<VolumeProfile>();
            AssetDatabase.CreateAsset(profile, VolumeProfilePath);

            Tonemapping tonemapping = profile.Add<Tonemapping>(true);
            tonemapping.mode.overrideState = true;
            tonemapping.mode.value = TonemappingMode.ACES;

            Bloom bloom = profile.Add<Bloom>(true);
            bloom.intensity.overrideState = true;
            bloom.intensity.value = 0.44f;
            bloom.threshold.overrideState = true;
            bloom.threshold.value = 0.88f;
            bloom.scatter.overrideState = true;
            bloom.scatter.value = 0.62f;

            Vignette vignette = profile.Add<Vignette>(true);
            vignette.intensity.overrideState = true;
            vignette.intensity.value = 0.18f;

            EditorUtility.SetDirty(profile);
            return profile;
        }

        private static void RegisterBuildScenes()
        {
            List<EditorBuildSettingsScene> list = new List<EditorBuildSettingsScene>();
            bool hasMatch = false;
            bool hasLobby = false;

            if (AssetDatabase.LoadAssetAtPath<SceneAsset>(MatchScenePath) != null)
            {
                list.Add(new EditorBuildSettingsScene(MatchScenePath, true));
                hasMatch = true;
            }

            foreach (var existing in EditorBuildSettings.scenes)
            {
                if (existing.path == MatchScenePath && hasMatch) continue;
                if (existing.path == ScenePath)
                {
                    list.Add(new EditorBuildSettingsScene(ScenePath, true));
                    hasLobby = true;
                }
                else
                {
                    list.Add(existing);
                }
            }

            if (!hasLobby)
                list.Add(new EditorBuildSettingsScene(ScenePath, true));

            EditorBuildSettings.scenes = list.ToArray();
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
