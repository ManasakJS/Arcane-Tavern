using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;

namespace ArcaneTavern.Arena
{
    /// <summary>
    /// Controls smooth real-time transitions between Day (sunlit temple) and Night (moonlit arcane temple).
    /// </summary>
    public class ArenaDayNightController : MonoBehaviour
    {
        [Header("State")]
        [SerializeField, Range(0f, 1f)] private float nightBlend;
        [SerializeField] private bool targetNight;
        [SerializeField] private float transitionSpeed = 1.6f;
        [SerializeField, Range(0.4f, 8f)] private float transitionDuration = 3.6f;

        [Header("Twilight / Dusk Mid-Phase")]
        [SerializeField] private Color twilightSunColor = new Color(1.0f, 0.48f, 0.24f);
        [SerializeField] private Color twilightAmbientSky = new Color(0.42f, 0.30f, 0.44f);
        [SerializeField] private Color twilightAmbientEquator = new Color(0.78f, 0.36f, 0.24f);
        [SerializeField] private Color twilightFogColor = new Color(0.32f, 0.22f, 0.30f);

        [Header("Dawn / Sunrise Mid-Phase")]
        [SerializeField] private Color dawnSunColor = new Color(1.0f, 0.72f, 0.48f);
        [SerializeField] private Color dawnAmbientSky = new Color(0.46f, 0.44f, 0.62f);
        [SerializeField] private Color dawnAmbientEquator = new Color(0.84f, 0.56f, 0.42f);
        [SerializeField] private Color dawnFogColor = new Color(0.56f, 0.46f, 0.50f);

        [Header("Core Lighting & Sky")]
        [SerializeField] private Light directionalLight;
        [SerializeField] private Camera targetCamera;
        [SerializeField] private Volume postProcessVolume;

        [Header("Day Lighting Settings")]
        [SerializeField] private Color daySunColor = new Color(1.00f, 0.965f, 0.915f); // Balanced sunlit marble
        [SerializeField] private float daySunIntensity = 1.80f;
        [SerializeField] private Vector3 daySunEuler = new Vector3(52f, 42f, 0f);
        [SerializeField] private Color dayAmbientSky = new Color(0.64f, 0.72f, 0.84f);
        [SerializeField] private Color dayAmbientEquator = new Color(0.68f, 0.66f, 0.63f);
        [SerializeField] private Color dayAmbientGround = new Color(0.40f, 0.38f, 0.36f);
        [SerializeField] private Color dayFogColor = new Color(0.82f, 0.86f, 0.90f);
        [SerializeField] private float dayFogDensity = 0.008f;

        [Header("Night Lighting Settings")]
        [SerializeField] private Color nightMoonColor = new Color(0.86f, 0.90f, 0.98f);
        [SerializeField] private float nightMoonIntensity = 1.28f;
        [SerializeField] private Vector3 nightMoonEuler = new Vector3(44f, -35f, 0f);
        [SerializeField] private Color nightAmbientSky = new Color(0.24f, 0.27f, 0.34f);
        [SerializeField] private Color nightAmbientEquator = new Color(0.18f, 0.21f, 0.27f);
        [SerializeField] private Color nightAmbientGround = new Color(0.10f, 0.12f, 0.16f);
        [SerializeField] private Color nightFogColor = new Color(0.06f, 0.08f, 0.12f);
        [SerializeField] private float nightFogDensity = 0.012f;

        [Header("Sky Beams & Overhead Board Illumination")]
        [SerializeField] private Light boardKeySpotLight;
        [SerializeField] private Transform lightShaftPivot;
        [SerializeField] private Renderer[] lightShaftRenderers;
        [SerializeField] private ParticleSystem atmosphericMotes;
        [SerializeField] private Vector3 daySpotPosition = new Vector3(-4.2f, 11.2f, -3.2f);
        [SerializeField] private Vector3 daySpotTarget = new Vector3(0.4f, 0f, 0.2f);
        [SerializeField] private Color daySpotColor = new Color(1.0f, 0.94f, 0.82f);
        [SerializeField] private float daySpotIntensity = 102f;
        [SerializeField] private Vector3 nightSpotPosition = new Vector3(2.6f, 11.2f, 2.4f);
        [SerializeField] private Vector3 nightSpotTarget = new Vector3(0f, 0f, -0.15f);
        [SerializeField] private Color nightSpotColor = new Color(0.90f, 0.94f, 1.0f);
        [SerializeField] private float nightSpotIntensity = 420f;
        [SerializeField] private Color dayBeamColor = new Color(1.0f, 0.91f, 0.68f);
        [SerializeField] private float dayBeamStrength = 0.22f;
        [SerializeField] private Color nightBeamColor = new Color(0.86f, 0.92f, 1.0f);
        [SerializeField] private float nightBeamStrength = 0.28f;

        [Header("Braziers & Fire")]
        [SerializeField] private Light[] brazierLights;
        [SerializeField] private ParticleSystem[] brazierFlames;
        [SerializeField] private Renderer[] brazierEmberRenderers;
        [SerializeField] private float nightBrazierIntensity = 6.2f;
        [SerializeField] private float flickerAmount = 0.9f;
        [SerializeField] private float flickerSpeed = 7.5f;

        [Header("Arcane Center Ring")]
        [SerializeField] private Renderer[] runeRingRenderers;
        [SerializeField] private ParticleSystem[] ringParticles;
        [SerializeField] private Color dayRingColor = new Color(0.92f, 0.58f, 0.12f); // deep gilded amber-gold for white marble contrast
        [SerializeField] private float dayRingEmission = 0.88f;
        [SerializeField] private Color nightRingColor = new Color(0.68f, 0.80f, 1.0f); // crisp silver-blue arcane
        [SerializeField] private float nightRingEmission = 1.05f;

        [Header("Canal Water")]
        [SerializeField] private Renderer[] waterRenderers;
        [SerializeField] private Color dayWaterShallow = new Color(0.208f, 0.584f, 0.643f, 1f); // #3595A4
        [SerializeField] private Color dayWaterDeep = new Color(0.086f, 0.322f, 0.400f, 1f);    // #165266
        [SerializeField] private Color dayWaterSky = new Color(0.651f, 0.831f, 0.890f, 1f);     // #A6D4E3
        [SerializeField] private Color dayWaterFoam = new Color(0.784f, 0.902f, 0.925f, 1f);    // #C8E6EC
        [SerializeField] private Color nightWaterShallow = new Color(0.06f, 0.17f, 0.28f, 1f);
        [SerializeField] private Color nightWaterDeep = new Color(0.03f, 0.07f, 0.14f, 1f);
        [SerializeField] private Color nightWaterSky = new Color(0.18f, 0.30f, 0.51f, 1f);
        [SerializeField] private Color nightWaterFoam = new Color(0.29f, 0.43f, 0.60f, 1f);

        [Header("Board Slots, Foliage & UI")]
        [SerializeField] private ArenaSlotView[] cardSlots;
        [SerializeField] private ArenaDayNightUI dayNightUI;
        [SerializeField] private Renderer[] stoneSurfaceRenderers;
        [SerializeField] private Renderer[] foliageTintRenderers;
        [SerializeField] private Renderer[] vistaRenderers;
        [SerializeField] private Color dayStoneTint = new Color(0.975f, 0.97f, 0.958f);
        [SerializeField] private Color nightStoneTint = new Color(0.86f, 0.89f, 0.95f);
        [SerializeField] private Color dayFoliageTint = Color.white;
        [SerializeField] private Color nightFoliageTint = new Color(0.62f, 0.68f, 0.78f);

        private static readonly int BaseColorId = Shader.PropertyToID("_BaseColor");
        private static readonly int ColorId = Shader.PropertyToID("_Color");
        private static readonly int BaseColorUnderscoreId = Shader.PropertyToID("_Base_Color");
        private static readonly int UpperColorId = Shader.PropertyToID("_UpperColor");
        private static readonly int DownColorId = Shader.PropertyToID("_DownColor");
        private static readonly int NoiseColorId = Shader.PropertyToID("_Noise_Color");
        private static readonly int InTrunkColorId = Shader.PropertyToID("_In_Trunk_Color");
        private static readonly int SmoothnessId = Shader.PropertyToID("_Smoothness");
        private static readonly int EmissionColorId = Shader.PropertyToID("_EmissionColor");
        private static readonly int ShallowColorId = Shader.PropertyToID("_ShallowColor");
        private static readonly int DeepColorId = Shader.PropertyToID("_DeepColor");
        private static readonly int SkyReflectColorId = Shader.PropertyToID("_SkyReflectColor");
        private static readonly int FoamColorId = Shader.PropertyToID("_FoamColor");
        private static readonly int SparkleIntensityId = Shader.PropertyToID("_SparkleIntensity");
        private static readonly int NightBlendId = Shader.PropertyToID("_NightBlend");
        private static readonly int BoardPortraitNightBlendId = Shader.PropertyToID("_ArcaneBoardPortraitNightBlend");

        private MaterialPropertyBlock _propBlock;
        private Bloom _bloom;
        private ColorAdjustments _colorAdjustments;
        private Vignette _vignette;
        private float _rawProgress;
        private float _pendingDelay;
        private bool _progressInitialized;
        private float _cycleProgress;
        private float _targetCycleProgress;
        private bool _lastTransitionToNight = true;

        public float NightBlend => nightBlend;
        public bool IsNight => targetNight;
        public bool IsTransitioning => _pendingDelay > 0f || !Mathf.Approximately(_rawProgress, targetNight ? 1f : 0f);
        public bool SuppressEnvironmentApply { get; set; }

        public void ConfigureReferences(
            Light dirLight,
            Camera cam,
            Volume volume,
            Light[] braziers,
            ParticleSystem[] flames,
            Renderer[] rings,
            ParticleSystem[] ringVfx,
            Renderer[] waters,
            ArenaSlotView[] slots)
        {
            directionalLight = dirLight;
            targetCamera = cam;
            postProcessVolume = volume;
            brazierLights = braziers;
            brazierFlames = flames;
            runeRingRenderers = rings;
            ringParticles = ringVfx;
            waterRenderers = waters;
            cardSlots = slots;
        }

        public void ToggleDayNight()
        {
            SetNightMode(!targetNight);
        }

        public void SetNightMode(bool isNight)
        {
            SetNightMode(isNight, 0f);
        }

        public void SetNightMode(bool isNight, float delaySeconds)
        {
            if (!_progressInitialized)
            {
                _rawProgress = nightBlend;
                _progressInitialized = true;
            }
            if (targetNight != isNight)
            {
                targetNight = isNight;
                _lastTransitionToNight = isNight;
                _pendingDelay = Mathf.Max(0f, delaySeconds);
            }
        }

        public void SetCycleProgress(float normalizedProgress, bool immediate = false)
        {
            _targetCycleProgress = Mathf.Clamp01(normalizedProgress);
            if (immediate)
                _cycleProgress = _targetCycleProgress;
        }

        public void SetBrazierEmberRenderers(Renderer[] renderers)
        {
            brazierEmberRenderers = renderers;
        }

        public void SetStoneSurfaceRenderers(Renderer[] renderers)
        {
            stoneSurfaceRenderers = renderers;
        }

        public void SetFoliageTintRenderers(Renderer[] renderers)
        {
            foliageTintRenderers = renderers;
        }

        public void SetVistaRenderers(Renderer[] renderers)
        {
            vistaRenderers = renderers;
        }

        public void ConfigureSkyBeams(
            Light spotLight,
            Transform shaftPivot,
            Renderer[] shaftRenderers,
            ParticleSystem motes)
        {
            boardKeySpotLight = spotLight;
            lightShaftPivot = shaftPivot;
            lightShaftRenderers = shaftRenderers;
            atmosphericMotes = motes;
        }

        public void SetDayNightUI(ArenaDayNightUI ui)
        {
            dayNightUI = ui;
            if (dayNightUI != null)
                dayNightUI.RefreshVisual(nightBlend);
        }

        public void ApplyImmediate(float blend)
        {
            nightBlend = Mathf.Clamp01(blend);
            _rawProgress = nightBlend;
            _pendingDelay = 0f;
            _progressInitialized = true;
            targetNight = nightBlend >= 0.5f;
            if (!SuppressEnvironmentApply)
                ApplyEnvironmentState(nightBlend, Time.realtimeSinceStartup);
        }

        private void Start()
        {
            _rawProgress = nightBlend;
            _progressInitialized = true;
            if (!SuppressEnvironmentApply)
                ApplyImmediate(nightBlend);
        }

        private void Update()
        {
            if (!_progressInitialized)
            {
                _rawProgress = nightBlend;
                _progressInitialized = true;
            }

            float target = targetNight ? 1f : 0f;
            if (_pendingDelay > 0f)
            {
                _pendingDelay = Mathf.Max(0f, _pendingDelay - Time.deltaTime);
            }
            else if (!Mathf.Approximately(_rawProgress, target))
            {
                float rate = 1f / Mathf.Max(0.25f, transitionDuration);
                _rawProgress = Mathf.MoveTowards(_rawProgress, target, rate * Time.deltaTime);
            }

            if (!Mathf.Approximately(_cycleProgress, _targetCycleProgress))
                _cycleProgress = Mathf.MoveTowards(_cycleProgress, _targetCycleProgress, (1f / 1.4f) * Time.deltaTime);

            nightBlend = SmootherStep(_rawProgress);

            if (!SuppressEnvironmentApply)
                ApplyEnvironmentState(nightBlend, Time.time);
        }

        private static float SmootherStep(float u)
        {
            u = Mathf.Clamp01(u);
            return u * u * u * (u * (u * 6f - 15f) + 10f);
        }

        private static Color EvalThreePhaseColor(Color day, Color twilight, Color night, float t)
        {
            t = Mathf.Clamp01(t);
            if (t <= 0.5f)
                return Color.Lerp(day, twilight, Mathf.SmoothStep(0f, 1f, t * 2f));
            return Color.Lerp(twilight, night, Mathf.SmoothStep(0f, 1f, (t - 0.5f) * 2f));
        }

        private void ApplyEnvironmentState(float t, float timeSeconds)
        {
            Shader.SetGlobalFloat(BoardPortraitNightBlendId, t);
            if (_propBlock == null)
                _propBlock = new MaterialPropertyBlock();

            float twilight = Mathf.Sin(t * Mathf.PI);
            float twilightGlow = twilight * twilight;
            float surfaceT = Mathf.SmoothStep(0f, 1f, Mathf.InverseLerp(0.10f, 0.90f, t));
            float ringT = Mathf.SmoothStep(0f, 1f, Mathf.InverseLerp(0.24f, 0.92f, t));

            float dayWeight = 1f - Mathf.SmoothStep(0f, 1f, Mathf.InverseLerp(0.05f, 0.45f, t));
            float nightWeight = Mathf.SmoothStep(0f, 1f, Mathf.InverseLerp(0.55f, 0.95f, t));
            float sunsetApproach = dayWeight * Mathf.SmoothStep(0.35f, 1f, _cycleProgress);
            float dawnApproach = nightWeight * Mathf.SmoothStep(0.40f, 1f, _cycleProgress);

            Color midSun = _lastTransitionToNight ? twilightSunColor : dawnSunColor;
            Color midSky = _lastTransitionToNight ? twilightAmbientSky : dawnAmbientSky;
            Color midEq = _lastTransitionToNight ? twilightAmbientEquator : dawnAmbientEquator;
            Color midFog = _lastTransitionToNight ? twilightFogColor : dawnFogColor;

            // 1. Sun / Moon Directional Light (living horizon sunset/sunrise arcs + dusk/dawn warmth)
            if (directionalLight != null)
            {
                Color baseSunCol = EvalThreePhaseColor(daySunColor, midSun, nightMoonColor, t);
                baseSunCol = Color.Lerp(baseSunCol, twilightSunColor, 0.42f * sunsetApproach);
                baseSunCol = Color.Lerp(baseSunCol, dawnSunColor, 0.28f * dawnApproach);
                directionalLight.color = baseSunCol;

                float breath = 1f + 0.025f * Mathf.Sin(timeSeconds * 0.45f);
                float approachDim = 1f - 0.14f * sunsetApproach + 0.06f * dawnApproach;
                directionalLight.intensity = Mathf.Lerp(daySunIntensity, nightMoonIntensity, t) * (1f - 0.34f * twilightGlow) * approachDim * breath;

                float dayPitch = Mathf.Lerp(daySunEuler.x + 4f, 19f, sunsetApproach);
                float dayYaw = Mathf.Lerp(daySunEuler.y + 10f, daySunEuler.y - 34f, _cycleProgress * dayWeight);
                float nightPitch = Mathf.Lerp(nightMoonEuler.x, 24f, dawnApproach);
                float nightYaw = Mathf.Lerp(nightMoonEuler.y, nightMoonEuler.y + 22f, _cycleProgress * nightWeight);

                float smoothPitch = Mathf.Lerp(dayPitch, nightPitch, t);
                smoothPitch = Mathf.Lerp(smoothPitch, 9f, twilightGlow * 0.85f);
                float sweepYaw = Mathf.LerpAngle(dayYaw, nightYaw, t);
                float smoothZ = Mathf.LerpAngle(daySunEuler.z, nightMoonEuler.z, t);
                directionalLight.transform.rotation = Quaternion.Euler(smoothPitch, sweepYaw, smoothZ);
            }

            // 2. Ambient, Fog & Camera Sky Fallback
            RenderSettings.ambientMode = AmbientMode.Trilight;
            Color skyCol = EvalThreePhaseColor(dayAmbientSky, midSky, nightAmbientSky, t);
            skyCol = Color.Lerp(skyCol, twilightAmbientSky, 0.36f * sunsetApproach);
            skyCol = Color.Lerp(skyCol, dawnAmbientSky, 0.32f * dawnApproach);
            RenderSettings.ambientSkyColor = skyCol;

            Color eqCol = EvalThreePhaseColor(dayAmbientEquator, midEq, nightAmbientEquator, t);
            eqCol = Color.Lerp(eqCol, twilightAmbientEquator, 0.44f * sunsetApproach);
            eqCol = Color.Lerp(eqCol, dawnAmbientEquator, 0.38f * dawnApproach);
            RenderSettings.ambientEquatorColor = eqCol;
            RenderSettings.ambientGroundColor = Color.Lerp(dayAmbientGround, nightAmbientGround, t);

            Color fogCol = EvalThreePhaseColor(dayFogColor, midFog, nightFogColor, t);
            fogCol = Color.Lerp(fogCol, twilightFogColor, 0.34f * sunsetApproach);
            fogCol = Color.Lerp(fogCol, dawnFogColor, 0.30f * dawnApproach);
            RenderSettings.fog = true;
            RenderSettings.fogMode = FogMode.ExponentialSquared;
            RenderSettings.fogColor = fogCol;
            RenderSettings.fogDensity = Mathf.Lerp(dayFogDensity, nightFogDensity, t);

            if (targetCamera != null)
            {
                targetCamera.clearFlags = CameraClearFlags.SolidColor;
                targetCamera.backgroundColor = fogCol;
            }

            // 3. URP Post-Processing Volume
            ApplyVolumeOverrides(t, twilightGlow, sunsetApproach, dawnApproach);

            // 4. Braziers & Flame Particles (staged ember glow then full ignition)
            ApplyBraziers(t, timeSeconds, sunsetApproach);

            // 5. Arcane Center Ring & Particles (staged shift)
            ApplyRingState(ringT, timeSeconds);

            // 6. Canal Water Color (staged shift)
            ApplyWaterState(surfaceT);

            // 6b. Sky Beams & Overhead Board Illumination
            ApplySkyBeams(t, timeSeconds, midSun, twilightGlow, sunsetApproach, dawnApproach);

            // 7. Card Slots, Stone Surfaces, Foliage & HUD
            if (stoneSurfaceRenderers != null)
            {
                Color stoneTint = Color.Lerp(dayStoneTint, nightStoneTint, surfaceT);
                float wetSmoothness = Mathf.Lerp(0.52f, 0.56f, surfaceT);
                for (int i = 0; i < stoneSurfaceRenderers.Length; i++)
                {
                    Renderer r = stoneSurfaceRenderers[i];
                    if (r == null) continue;
                    r.GetPropertyBlock(_propBlock);
                    _propBlock.SetColor(BaseColorId, stoneTint);
                    _propBlock.SetFloat(SmoothnessId, wetSmoothness);
                    _propBlock.SetFloat(NightBlendId, surfaceT);
                    r.SetPropertyBlock(_propBlock);
                }
            }

            if (foliageTintRenderers != null)
            {
                Color foliageTint = Color.Lerp(dayFoliageTint, nightFoliageTint, surfaceT);
                for (int i = 0; i < foliageTintRenderers.Length; i++)
                {
                    Renderer r = foliageTintRenderers[i];
                    if (r == null) continue;
                    Material[] mats = r.sharedMaterials;
                    int matCount = mats != null ? mats.Length : 0;
                    for (int m = 0; m < matCount; m++)
                    {
                        Material shared = mats[m];
                        if (shared == null) continue;
                        r.GetPropertyBlock(_propBlock, m);
                        if (shared.HasProperty(UpperColorId))
                        {
                            _propBlock.SetColor(UpperColorId, shared.GetColor(UpperColorId) * foliageTint);
                            if (shared.HasProperty(DownColorId))
                                _propBlock.SetColor(DownColorId, shared.GetColor(DownColorId) * foliageTint);
                            if (shared.HasProperty(NoiseColorId))
                                _propBlock.SetColor(NoiseColorId, shared.GetColor(NoiseColorId) * foliageTint);
                            if (shared.HasProperty(BaseColorUnderscoreId))
                                _propBlock.SetColor(BaseColorUnderscoreId, shared.GetColor(BaseColorUnderscoreId) * foliageTint);
                            if (shared.HasProperty(InTrunkColorId))
                                _propBlock.SetColor(InTrunkColorId, shared.GetColor(InTrunkColorId) * foliageTint);
                        }
                        else
                        {
                            Color matBase = Color.white;
                            if (shared.HasProperty(BaseColorId)) matBase = shared.GetColor(BaseColorId);
                            else if (shared.HasProperty(ColorId)) matBase = shared.GetColor(ColorId);
                            Color finalTint = matBase * foliageTint;
                            _propBlock.SetColor(BaseColorId, finalTint);
                            _propBlock.SetColor(ColorId, finalTint);
                        }
                        r.SetPropertyBlock(_propBlock, m);
                    }
                }
            }

            if (vistaRenderers != null)
            {
                for (int i = 0; i < vistaRenderers.Length; i++)
                {
                    Renderer r = vistaRenderers[i];
                    if (r == null) continue;
                    r.GetPropertyBlock(_propBlock);
                    _propBlock.SetFloat(NightBlendId, t);
                    r.SetPropertyBlock(_propBlock);
                }
            }

            if (cardSlots != null)
            {
                for (int i = 0; i < cardSlots.Length; i++)
                {
                    if (cardSlots[i] != null)
                        cardSlots[i].SetNightBlend(surfaceT);
                }
            }

            if (dayNightUI != null)
                dayNightUI.RefreshVisual(t);
        }

        private void ApplyVolumeOverrides(float t, float twilightGlow, float sunsetApproach, float dawnApproach)
        {
            if (postProcessVolume == null) return;
            VolumeProfile profile = Application.isPlaying ? postProcessVolume.profile : postProcessVolume.sharedProfile;
            if (profile == null) return;

            if (_bloom == null) profile.TryGet(out _bloom);
            if (_colorAdjustments == null) profile.TryGet(out _colorAdjustments);
            if (_vignette == null) profile.TryGet(out _vignette);

            if (_bloom != null)
            {
                _bloom.intensity.overrideState = true;
                _bloom.intensity.value = Mathf.Lerp(0.24f, 0.78f, t);
                _bloom.threshold.overrideState = true;
                _bloom.threshold.value = Mathf.Lerp(1.02f, 0.76f, t);
            }

            if (_colorAdjustments != null)
            {
                _colorAdjustments.postExposure.overrideState = true;
                _colorAdjustments.postExposure.value = Mathf.Lerp(0.06f, 0.12f, t);
                _colorAdjustments.colorFilter.overrideState = true;
                Color baseFilter = Color.Lerp(
                    new Color(1.0f, 0.99f, 0.974f),
                    new Color(0.95f, 0.97f, 1.0f),
                    t);
                float goldenWeight = Mathf.Clamp01(0.22f * twilightGlow + 0.18f * sunsetApproach + 0.14f * dawnApproach);
                Color goldenFilter = _lastTransitionToNight
                    ? new Color(1.0f, 0.88f, 0.76f)
                    : new Color(1.0f, 0.92f, 0.84f);
                _colorAdjustments.colorFilter.value = Color.Lerp(baseFilter, goldenFilter, goldenWeight);
            }

            if (_vignette != null)
            {
                _vignette.intensity.overrideState = true;
                _vignette.intensity.value = Mathf.Lerp(0.13f, 0.36f, t);
            }
        }

        private void ApplyBraziers(float t, float timeSeconds, float sunsetApproach)
        {
            float emberT = Mathf.Clamp01(Mathf.SmoothStep(0f, 1f, Mathf.InverseLerp(0.28f, 0.85f, t)) + 0.25f * sunsetApproach);
            float brazierT = Mathf.SmoothStep(0f, 1f, Mathf.InverseLerp(0.38f, 0.96f, t));

            if (brazierLights != null)
            {
                for (int i = 0; i < brazierLights.Length; i++)
                {
                    Light l = brazierLights[i];
                    if (l == null) continue;
                    float noise = Mathf.PerlinNoise(i * 11.3f + timeSeconds * flickerSpeed, 0.5f) - 0.5f;
                    float targetIntensity = Mathf.Max(0f, nightBrazierIntensity + noise * flickerAmount * 2f) * brazierT;
                    l.intensity = targetIntensity;
                    l.enabled = targetIntensity > 0.01f;
                }
            }

            if (brazierFlames != null)
            {
                bool shouldBurn = brazierT > 0.06f;
                for (int i = 0; i < brazierFlames.Length; i++)
                {
                    ParticleSystem ps = brazierFlames[i];
                    if (ps == null) continue;

                    if (shouldBurn)
                    {
                        if (!Application.isPlaying)
                        {
                            ps.Simulate(0.65f, true, true);
                        }
                        else if (!ps.isPlaying)
                        {
                            ps.Play();
                        }
                    }
                    else
                    {
                        if (Application.isPlaying)
                        {
                            if (ps.isPlaying)
                                ps.Stop(true, ParticleSystemStopBehavior.StopEmitting);
                        }
                        else if (ps.isPlaying || ps.particleCount > 0)
                        {
                            ps.Stop(true, ParticleSystemStopBehavior.StopEmittingAndClear);
                        }
                    }
                }
            }

            if (brazierEmberRenderers != null)
            {
                Color dayCoal = new Color(0.14f, 0.11f, 0.10f, 1f);
                Color nightEmber = new Color(1.0f, 0.45f, 0.08f, 1f);
                Color baseCol = Color.Lerp(dayCoal, nightEmber, emberT);
                Color emisCol = nightEmber * (3.6f * emberT);
                for (int i = 0; i < brazierEmberRenderers.Length; i++)
                {
                    Renderer r = brazierEmberRenderers[i];
                    if (r == null) continue;
                    r.GetPropertyBlock(_propBlock);
                    _propBlock.SetColor(BaseColorId, baseCol);
                    _propBlock.SetColor(EmissionColorId, emisCol);
                    r.SetPropertyBlock(_propBlock);
                }
            }
        }

        private void ApplyRingState(float t, float timeSeconds)
        {
            Color ringColor = Color.Lerp(dayRingColor, nightRingColor, t);
            float pulse = 1.0f + Mathf.Sin(timeSeconds * 1.4f) * 0.06f;
            float emissionIntensity = Mathf.Lerp(dayRingEmission, nightRingEmission, t) * pulse;

            if (runeRingRenderers != null)
            {
                Color hdrRingColor = new Color(
                    ringColor.r * emissionIntensity,
                    ringColor.g * emissionIntensity,
                    ringColor.b * emissionIntensity,
                    1f);
                for (int i = 0; i < runeRingRenderers.Length; i++)
                {
                    Renderer r = runeRingRenderers[i];
                    if (r == null) continue;
                    r.GetPropertyBlock(_propBlock);
                    _propBlock.SetColor(BaseColorId, hdrRingColor);
                    _propBlock.SetColor(EmissionColorId, hdrRingColor);
                    r.SetPropertyBlock(_propBlock);
                }
            }

            if (ringParticles != null)
            {
                for (int i = 0; i < ringParticles.Length; i++)
                {
                    ParticleSystem ps = ringParticles[i];
                    if (ps == null) continue;
                    var main = ps.main;
                    Color particleTint = ringColor;
                    particleTint.a = Mathf.Lerp(0.55f, 0.85f, t);
                    main.startColor = particleTint;
                    if (!Application.isPlaying)
                        ps.Simulate(0.8f, true, true);
                }
            }
        }

        private void ApplySkyBeams(float t, float timeSeconds, Color midSun, float twilightGlow, float sunsetApproach, float dawnApproach)
        {
            if (boardKeySpotLight != null)
            {
                Vector3 pos = Vector3.Lerp(daySpotPosition, nightSpotPosition, t);
                Vector3 target = Vector3.Lerp(daySpotTarget, nightSpotTarget, t);
                boardKeySpotLight.transform.position = pos;
                boardKeySpotLight.transform.LookAt(target);
                Color spotCol = EvalThreePhaseColor(daySpotColor, midSun, nightSpotColor, t);
                spotCol = Color.Lerp(spotCol, twilightSunColor, 0.35f * sunsetApproach);
                spotCol = Color.Lerp(spotCol, dawnSunColor, 0.28f * dawnApproach);
                boardKeySpotLight.color = spotCol;
                boardKeySpotLight.intensity = Mathf.Lerp(daySpotIntensity, nightSpotIntensity, t) * (1f - 0.18f * twilightGlow);
                boardKeySpotLight.spotAngle = Mathf.Lerp(70f, 60f, t);
                boardKeySpotLight.innerSpotAngle = Mathf.Lerp(40f, 32f, t);
            }

            if (lightShaftPivot != null)
            {
                // Tilt shafts from upper-left sun angle in Day toward upper-right moon angle in Night, drifting gently with turn progress
                float zAngle = Mathf.Lerp(-28f, 26f, t) + Mathf.Lerp(0f, -8f, sunsetApproach) + Mathf.Lerp(0f, 6f, dawnApproach);
                float xAngle = Mathf.Lerp(-26f, -24f, t);
                lightShaftPivot.localRotation = Quaternion.Euler(xAngle, 0f, zAngle);
            }

            if (lightShaftRenderers != null)
            {
                Color beamCol = EvalThreePhaseColor(dayBeamColor, midSun, nightBeamColor, t);
                beamCol = Color.Lerp(beamCol, twilightSunColor, 0.38f * sunsetApproach);
                beamCol = Color.Lerp(beamCol, dawnSunColor, 0.32f * dawnApproach);
                float baseStrength = Mathf.Lerp(dayBeamStrength, nightBeamStrength, t) * (1f - 0.35f * twilightGlow);
                for (int i = 0; i < lightShaftRenderers.Length; i++)
                {
                    Renderer r = lightShaftRenderers[i];
                    if (r == null) continue;
                    float shimmer = 0.90f + 0.10f * Mathf.Sin(timeSeconds * 1.15f + i * 1.7f);
                    Color c = beamCol;
                    c.a = baseStrength * shimmer;
                    r.GetPropertyBlock(_propBlock);
                    _propBlock.SetColor(BaseColorId, c);
                    r.SetPropertyBlock(_propBlock);
                }
            }

            if (atmosphericMotes != null)
            {
                var main = atmosphericMotes.main;
                Color moteColor = Color.Lerp(
                    new Color(1.0f, 0.89f, 0.62f, 0.52f),
                    new Color(0.68f, 0.84f, 1.0f, 0.65f),
                    t);
                main.startColor = moteColor;
                if (!Application.isPlaying)
                {
                    atmosphericMotes.Simulate(1.2f, true, true);
                }
                else if (!atmosphericMotes.isPlaying)
                {
                    atmosphericMotes.Play();
                }
            }
        }

        private void ApplyWaterState(float t)
        {
            if (waterRenderers == null) return;
            Color shallowCol = Color.Lerp(dayWaterShallow, nightWaterShallow, t);
            Color deepCol = Color.Lerp(dayWaterDeep, nightWaterDeep, t);
            Color skyCol = Color.Lerp(dayWaterSky, nightWaterSky, t);
            Color foamCol = Color.Lerp(dayWaterFoam, nightWaterFoam, t);
            float sparkle = Mathf.Lerp(0.95f, 1.55f, t);

            for (int i = 0; i < waterRenderers.Length; i++)
            {
                Renderer r = waterRenderers[i];
                if (r == null) continue;
                r.GetPropertyBlock(_propBlock);
                _propBlock.SetColor(ShallowColorId, shallowCol);
                _propBlock.SetColor(DeepColorId, deepCol);
                _propBlock.SetColor(SkyReflectColorId, skyCol);
                _propBlock.SetColor(FoamColorId, foamCol);
                _propBlock.SetFloat(SparkleIntensityId, sparkle);
                _propBlock.SetFloat(NightBlendId, t);
                r.SetPropertyBlock(_propBlock);
            }
        }
    }
}
