using UnityEngine;
using UnityEngine.InputSystem;

namespace ArcaneTavern.Arena
{
    /// <summary>
    /// Controls the Ruined Observatory Vista lobby backdrop (mouse camera parallax,
    /// 3-axis celestial astrolabe gimbal rotation, volumetric god-rays, flickering braziers,
    /// and real-time Golden Twilight <-> Starlit Night sync with ArenaDayNightController).
    /// </summary>
    public class LobbyObservatoryController : MonoBehaviour
    {
        private static readonly int NightBlendId = Shader.PropertyToID("_NightBlend");
        private static readonly int BaseColorId = Shader.PropertyToID("_BaseColor");
        private static readonly int ColorId = Shader.PropertyToID("_Color");
        private static readonly int EmissionColorId = Shader.PropertyToID("_EmissionColor");

        [Header("Camera & Parallax")]
        [SerializeField] private Camera observatoryCamera;
        [SerializeField] private Vector3 baseCamPos = new Vector3(-3.6f, 2.35f, -10.8f);
        [SerializeField] private Quaternion baseCamRot = Quaternion.Euler(-11.5f, 23.0f, 0f);
        [SerializeField] private float parallaxPosX = 0.32f;
        [SerializeField] private float parallaxPosY = 0.15f;
        [SerializeField] private float parallaxYawDeg = 1.1f;
        [SerializeField] private float parallaxPitchDeg = 0.7f;
        [SerializeField] private float parallaxSmoothSpeed = 4.5f;

        [Header("Celestial Astrolabe Centerpiece")]
        [SerializeField] private Transform astrolabeRoot;
        [SerializeField] private Transform outerAstrolabeRing;
        [SerializeField] private Transform midGimbalRing;
        [SerializeField] private Transform innerGimbalRing;
        [SerializeField] private Transform runeSwirlDisc;
        [SerializeField] private Renderer[] astrolabeCoreRenderers;
        [SerializeField] private Renderer[] astrolabeRingRenderers;

        [Header("Sky, Lighting & Atmosphere")]
        [SerializeField] private Material skyboxMaterial;
        [SerializeField] private Light keyLight;
        [SerializeField] private Light rimFillLight;
        [SerializeField] private Renderer[] godRayRenderers;
        [SerializeField] private ParticleSystem arcaneMotes;

        [Header("Braziers")]
        [SerializeField] private Light[] brazierLights;
        [SerializeField] private ParticleSystem[] brazierFlames;
        [SerializeField] private Renderer[] brazierEmberRenderers;

        private ArenaDayNightController _dayNightController;
        private MaterialPropertyBlock _propBlock;
        private Vector3 _astrolabeBaseLocalPos;
        private bool _hasAstrolabeBase;
        private Vector2 _smoothedPointer;
        private float _currentBlend = -1f;
        private bool _manualBlendOverride;
        private float _manualBlend;

        public Camera ObservatoryCamera => observatoryCamera;

        public void Configure(
            Camera cam,
            Vector3 camPos,
            Quaternion camRot,
            Transform astrolabe,
            Transform outerRing,
            Transform midRing,
            Transform innerRing,
            Transform swirlDisc,
            Renderer[] coreRenderers,
            Renderer[] ringRenderers,
            Material skyMat,
            Light mainKeyLight,
            Light fillLight,
            Renderer[] rayRenderers,
            ParticleSystem motes,
            Light[] braziers,
            ParticleSystem[] flames,
            Renderer[] embers)
        {
            observatoryCamera = cam;
            baseCamPos = camPos;
            baseCamRot = camRot;
            astrolabeRoot = astrolabe;
            outerAstrolabeRing = outerRing;
            midGimbalRing = midRing;
            innerGimbalRing = innerRing;
            runeSwirlDisc = swirlDisc;
            astrolabeCoreRenderers = coreRenderers;
            astrolabeRingRenderers = ringRenderers;
            skyboxMaterial = skyMat;
            keyLight = mainKeyLight;
            rimFillLight = fillLight;
            godRayRenderers = rayRenderers;
            arcaneMotes = motes;
            brazierLights = braziers;
            brazierFlames = flames;
            brazierEmberRenderers = embers;
        }

        private void Awake()
        {
            _propBlock = new MaterialPropertyBlock();
            if (astrolabeRoot != null)
            {
                _astrolabeBaseLocalPos = astrolabeRoot.localPosition;
                _hasAstrolabeBase = true;
            }
        }

        private void Start()
        {
            _dayNightController = FindAnyObjectByType<ArenaDayNightController>(FindObjectsInactive.Include);
            float initialBlend = _dayNightController != null ? _dayNightController.NightBlend : 0f;
            ApplyBlendImmediate(initialBlend);

            if (brazierFlames != null)
            {
                for (int i = 0; i < brazierFlames.Length; i++)
                {
                    if (brazierFlames[i] != null && !brazierFlames[i].isPlaying)
                        brazierFlames[i].Play();
                }
            }
            if (arcaneMotes != null && !arcaneMotes.isPlaying)
                arcaneMotes.Play();
        }

        public void ApplyBlendImmediate(float blend)
        {
            _manualBlendOverride = false;
            ApplyAtmosphere(Mathf.Clamp01(blend), Time.realtimeSinceStartup, true);
        }

        public void OverrideBlendForPreview(float blend)
        {
            _manualBlendOverride = true;
            _manualBlend = Mathf.Clamp01(blend);
            ApplyAtmosphere(_manualBlend, Time.realtimeSinceStartup, true);
        }

        public void ClearPreviewOverride()
        {
            _manualBlendOverride = false;
        }

        private void Update()
        {
            UpdateParallaxCamera();
            UpdateAstrolabeMotion();

            float targetBlend = _manualBlendOverride
                ? _manualBlend
                : (_dayNightController != null ? _dayNightController.NightBlend : 0f);
            ApplyAtmosphere(targetBlend, Time.time, false);
        }

        private void UpdateParallaxCamera()
        {
            if (observatoryCamera == null) return;

            Vector2 targetPointer = Vector2.zero;
            if (Mouse.current != null && Screen.width > 1 && Screen.height > 1)
            {
                Vector2 mPos = Mouse.current.position.ReadValue();
                float nx = Mathf.Clamp((mPos.x / Screen.width) * 2f - 1f, -1f, 1f);
                float ny = Mathf.Clamp((mPos.y / Screen.height) * 2f - 1f, -1f, 1f);
                targetPointer = new Vector2(nx, ny);
            }

            float lerpStep = 1f - Mathf.Exp(-parallaxSmoothSpeed * Time.deltaTime);
            _smoothedPointer = Vector2.Lerp(_smoothedPointer, targetPointer, lerpStep);

            Vector3 right = baseCamRot * Vector3.right;
            Vector3 up = baseCamRot * Vector3.up;
            observatoryCamera.transform.position = baseCamPos
                + right * (_smoothedPointer.x * parallaxPosX)
                + up * (_smoothedPointer.y * parallaxPosY);

            Quaternion parallaxOffset = Quaternion.Euler(
                -_smoothedPointer.y * parallaxPitchDeg,
                _smoothedPointer.x * parallaxYawDeg,
                0f);
            observatoryCamera.transform.rotation = baseCamRot * parallaxOffset;
        }

        private void UpdateAstrolabeMotion()
        {
            float dt = Time.deltaTime;
            float t = Time.time;

            if (astrolabeRoot != null && _hasAstrolabeBase)
            {
                astrolabeRoot.localPosition = _astrolabeBaseLocalPos + new Vector3(0f, Mathf.Sin(t * 0.75f) * 0.09f, 0f);
            }

            if (outerAstrolabeRing != null)
                outerAstrolabeRing.Rotate(Vector3.up, 7.5f * dt, Space.Self);
            if (midGimbalRing != null)
                midGimbalRing.Rotate(new Vector3(0.45f, 1f, 0.25f).normalized, -12.5f * dt, Space.Self);
            if (innerGimbalRing != null)
                innerGimbalRing.Rotate(new Vector3(1f, 0.25f, 0.6f).normalized, 19.0f * dt, Space.Self);
            if (runeSwirlDisc != null)
                runeSwirlDisc.Rotate(Vector3.forward, -14.0f * dt, Space.Self);
        }

        private void ApplyAtmosphere(float blend, float timeSec, bool forceUpdate)
        {
            if (_propBlock == null)
                _propBlock = new MaterialPropertyBlock();

            if (skyboxMaterial != null)
            {
                if (RenderSettings.skybox != skyboxMaterial)
                    RenderSettings.skybox = skyboxMaterial;
                skyboxMaterial.SetFloat(NightBlendId, blend);
            }

            bool blendChanged = forceUpdate || !Mathf.Approximately(_currentBlend, blend);
            _currentBlend = blend;

            if (blendChanged)
            {
                RenderSettings.ambientMode = UnityEngine.Rendering.AmbientMode.Trilight;
                RenderSettings.ambientSkyColor = Color.Lerp(new Color(0.24f, 0.20f, 0.34f), new Color(0.11f, 0.16f, 0.28f), blend);
                RenderSettings.ambientEquatorColor = Color.Lerp(new Color(0.42f, 0.29f, 0.26f), new Color(0.12f, 0.17f, 0.26f), blend);
                RenderSettings.ambientGroundColor = Color.Lerp(new Color(0.14f, 0.10f, 0.12f), new Color(0.05f, 0.07f, 0.12f), blend);

                Color fogCol = Color.Lerp(new Color(0.34f, 0.25f, 0.36f), new Color(0.05f, 0.07f, 0.13f), blend);
                RenderSettings.fog = true;
                RenderSettings.fogMode = FogMode.ExponentialSquared;
                RenderSettings.fogColor = fogCol;
                RenderSettings.fogDensity = Mathf.Lerp(0.011f, 0.013f, blend);

                if (keyLight != null)
                {
                    keyLight.color = Color.Lerp(new Color(1.0f, 0.74f, 0.44f), new Color(0.86f, 0.91f, 1.0f), blend);
                    keyLight.intensity = Mathf.Lerp(1.85f, 1.25f, blend);
                    keyLight.transform.rotation = Quaternion.Slerp(
                        Quaternion.Euler(22f, 208f, 0f),
                        Quaternion.Euler(30f, 202f, 0f),
                        blend);
                }

                if (rimFillLight != null)
                {
                    rimFillLight.color = Color.Lerp(new Color(0.48f, 0.56f, 0.86f), new Color(0.54f, 0.68f, 0.96f), blend);
                    rimFillLight.intensity = Mathf.Lerp(0.46f, 0.54f, blend);
                }

                if (godRayRenderers != null)
                {
                    Color rayCol = Color.Lerp(new Color(1.0f, 0.76f, 0.42f, 0.16f), new Color(0.76f, 0.88f, 1.0f, 0.18f), blend);
                    for (int i = 0; i < godRayRenderers.Length; i++)
                    {
                        Renderer r = godRayRenderers[i];
                        if (r == null) continue;
                        r.GetPropertyBlock(_propBlock);
                        _propBlock.SetColor(BaseColorId, rayCol);
                        _propBlock.SetColor(ColorId, rayCol);
                        r.SetPropertyBlock(_propBlock);
                    }
                }
            }

            // Astrolabe core + ring gentle pulse
            float astrolabePulse = 1.0f + Mathf.Sin(timeSec * 1.8f) * 0.10f;
            if (astrolabeCoreRenderers != null)
            {
                Color coreBase = Color.Lerp(new Color(1.0f, 0.86f, 0.48f, 1f), new Color(0.74f, 0.90f, 1.0f, 1f), blend);
                Color coreEmis = coreBase * (2.6f * astrolabePulse);
                for (int i = 0; i < astrolabeCoreRenderers.Length; i++)
                {
                    Renderer r = astrolabeCoreRenderers[i];
                    if (r == null) continue;
                    r.GetPropertyBlock(_propBlock);
                    _propBlock.SetColor(BaseColorId, coreBase);
                    _propBlock.SetColor(EmissionColorId, coreEmis);
                    r.SetPropertyBlock(_propBlock);
                }
            }

            if (astrolabeRingRenderers != null)
            {
                Color ringEmis = Color.Lerp(new Color(0.95f, 0.66f, 0.22f, 1f), new Color(0.48f, 0.72f, 1.0f, 1f), blend)
                                 * (0.85f * astrolabePulse);
                for (int i = 0; i < astrolabeRingRenderers.Length; i++)
                {
                    Renderer r = astrolabeRingRenderers[i];
                    if (r == null) continue;
                    r.GetPropertyBlock(_propBlock);
                    _propBlock.SetColor(EmissionColorId, ringEmis);
                    r.SetPropertyBlock(_propBlock);
                }
            }

            // Flanking brazier flicker (subtle at twilight, stronger at night)
            float baseBrazier = Mathf.Lerp(3.8f, 6.8f, blend);
            if (brazierLights != null)
            {
                for (int i = 0; i < brazierLights.Length; i++)
                {
                    Light l = brazierLights[i];
                    if (l == null) continue;
                    float noise = Mathf.PerlinNoise(i * 9.7f + timeSec * 6.8f, 0.4f) - 0.5f;
                    l.intensity = Mathf.Max(0.4f, baseBrazier + noise * 1.4f);
                }
            }

            if (brazierEmberRenderers != null)
            {
                Color ember = new Color(1.0f, 0.48f, 0.10f, 1f) * Mathf.Lerp(2.4f, 4.0f, blend);
                for (int i = 0; i < brazierEmberRenderers.Length; i++)
                {
                    Renderer r = brazierEmberRenderers[i];
                    if (r == null) continue;
                    r.GetPropertyBlock(_propBlock);
                    _propBlock.SetColor(EmissionColorId, ember);
                    r.SetPropertyBlock(_propBlock);
                }
            }
        }
    }
}
