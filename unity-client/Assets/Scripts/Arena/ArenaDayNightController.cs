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

        [Header("Core Lighting & Sky")]
        [SerializeField] private Light directionalLight;
        [SerializeField] private Camera targetCamera;
        [SerializeField] private Volume postProcessVolume;

        [Header("Day Lighting Settings")]
        [SerializeField] private Color daySunColor = new Color(1.0f, 0.906f, 0.761f); // #FFE7C2
        [SerializeField] private float daySunIntensity = 1.75f;
        [SerializeField] private Vector3 daySunEuler = new Vector3(38f, 52f, 0f);
        [SerializeField] private Color dayAmbientSky = new Color(0.58f, 0.68f, 0.82f);
        [SerializeField] private Color dayAmbientEquator = new Color(0.62f, 0.56f, 0.48f);
        [SerializeField] private Color dayAmbientGround = new Color(0.28f, 0.24f, 0.20f);
        [SerializeField] private Color dayFogColor = new Color(0.80f, 0.85f, 0.90f);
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
        [SerializeField] private Color daySpotColor = new Color(1.0f, 0.902f, 0.710f); // #FFE6B5
        [SerializeField] private float daySpotIntensity = 105f;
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
        [SerializeField] private Color dayRingColor = new Color(1.0f, 0.70f, 0.22f); // warm gold
        [SerializeField] private float dayRingEmission = 0.70f;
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
        [SerializeField] private Color dayStoneTint = new Color(0.96f, 0.94f, 0.92f);
        [SerializeField] private Color nightStoneTint = new Color(0.86f, 0.89f, 0.95f);
        [SerializeField] private Color dayFoliageTint = Color.white;
        [SerializeField] private Color nightFoliageTint = new Color(0.62f, 0.68f, 0.78f);

        private static readonly int BaseColorId = Shader.PropertyToID("_BaseColor");
        private static readonly int ColorId = Shader.PropertyToID("_Color");
        private static readonly int SmoothnessId = Shader.PropertyToID("_Smoothness");
        private static readonly int EmissionColorId = Shader.PropertyToID("_EmissionColor");
        private static readonly int ShallowColorId = Shader.PropertyToID("_ShallowColor");
        private static readonly int DeepColorId = Shader.PropertyToID("_DeepColor");
        private static readonly int SkyReflectColorId = Shader.PropertyToID("_SkyReflectColor");
        private static readonly int FoamColorId = Shader.PropertyToID("_FoamColor");
        private static readonly int SparkleIntensityId = Shader.PropertyToID("_SparkleIntensity");
        private static readonly int NightBlendId = Shader.PropertyToID("_NightBlend");

        private MaterialPropertyBlock _propBlock;
        private Bloom _bloom;
        private ColorAdjustments _colorAdjustments;
        private Vignette _vignette;

        public float NightBlend => nightBlend;
        public bool IsNight => targetNight;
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
            targetNight = isNight;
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
            targetNight = nightBlend >= 0.5f;
            if (!SuppressEnvironmentApply)
                ApplyEnvironmentState(nightBlend, Time.realtimeSinceStartup);
        }

        private void Start()
        {
            if (!SuppressEnvironmentApply)
                ApplyImmediate(nightBlend);
        }

        private void Update()
        {
            float target = targetNight ? 1f : 0f;
            if (!Mathf.Approximately(nightBlend, target))
            {
                nightBlend = Mathf.MoveTowards(nightBlend, target, transitionSpeed * Time.deltaTime);
            }

            if (!SuppressEnvironmentApply)
                ApplyEnvironmentState(nightBlend, Time.time);
        }

        private void ApplyEnvironmentState(float t, float timeSeconds)
        {
            if (_propBlock == null)
                _propBlock = new MaterialPropertyBlock();

            // 1. Sun / Moon Directional Light
            if (directionalLight != null)
            {
                directionalLight.color = Color.Lerp(daySunColor, nightMoonColor, t);
                directionalLight.intensity = Mathf.Lerp(daySunIntensity, nightMoonIntensity, t);
                Quaternion dayRot = Quaternion.Euler(daySunEuler);
                Quaternion nightRot = Quaternion.Euler(nightMoonEuler);
                directionalLight.transform.rotation = Quaternion.Slerp(dayRot, nightRot, t);
            }

            // 2. Ambient, Fog & Camera Sky Fallback
            RenderSettings.ambientMode = AmbientMode.Trilight;
            RenderSettings.ambientSkyColor = Color.Lerp(dayAmbientSky, nightAmbientSky, t);
            RenderSettings.ambientEquatorColor = Color.Lerp(dayAmbientEquator, nightAmbientEquator, t);
            RenderSettings.ambientGroundColor = Color.Lerp(dayAmbientGround, nightAmbientGround, t);

            Color fogCol = Color.Lerp(dayFogColor, nightFogColor, t);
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
            ApplyVolumeOverrides(t);

            // 4. Braziers & Flame Particles
            ApplyBraziers(t, timeSeconds);

            // 5. Arcane Center Ring & Particles
            ApplyRingState(t, timeSeconds);

            // 6. Canal Water Color
            ApplyWaterState(t);

            // 6b. Sky Beams & Overhead Board Illumination
            ApplySkyBeams(t, timeSeconds);

            // 7. Card Slots, Stone Surfaces, Foliage & HUD
            if (stoneSurfaceRenderers != null)
            {
                Color stoneTint = Color.Lerp(dayStoneTint, nightStoneTint, t);
                float wetSmoothness = Mathf.Lerp(0.24f, 0.56f, t);
                for (int i = 0; i < stoneSurfaceRenderers.Length; i++)
                {
                    Renderer r = stoneSurfaceRenderers[i];
                    if (r == null) continue;
                    r.GetPropertyBlock(_propBlock);
                    _propBlock.SetColor(BaseColorId, stoneTint);
                    _propBlock.SetFloat(SmoothnessId, wetSmoothness);
                    _propBlock.SetFloat(NightBlendId, t);
                    r.SetPropertyBlock(_propBlock);
                }
            }

            if (foliageTintRenderers != null)
            {
                Color foliageTint = Color.Lerp(dayFoliageTint, nightFoliageTint, t);
                for (int i = 0; i < foliageTintRenderers.Length; i++)
                {
                    Renderer r = foliageTintRenderers[i];
                    if (r == null) continue;
                    r.GetPropertyBlock(_propBlock);
                    _propBlock.SetColor(BaseColorId, foliageTint);
                    _propBlock.SetColor(ColorId, foliageTint);
                    r.SetPropertyBlock(_propBlock);
                }
            }

            if (cardSlots != null)
            {
                for (int i = 0; i < cardSlots.Length; i++)
                {
                    if (cardSlots[i] != null)
                        cardSlots[i].SetNightBlend(t);
                }
            }

            if (dayNightUI != null)
                dayNightUI.RefreshVisual(t);
        }

        private void ApplyVolumeOverrides(float t)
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
                _bloom.intensity.value = Mathf.Lerp(0.26f, 0.78f, t);
                _bloom.threshold.overrideState = true;
                _bloom.threshold.value = Mathf.Lerp(0.96f, 0.76f, t);
            }

            if (_colorAdjustments != null)
            {
                _colorAdjustments.postExposure.overrideState = true;
                _colorAdjustments.postExposure.value = Mathf.Lerp(-0.10f, 0.12f, t);
                _colorAdjustments.colorFilter.overrideState = true;
                _colorAdjustments.colorFilter.value = Color.Lerp(
                    new Color(1.0f, 0.985f, 0.96f),
                    new Color(0.95f, 0.97f, 1.0f),
                    t);
            }

            if (_vignette != null)
            {
                _vignette.intensity.overrideState = true;
                _vignette.intensity.value = Mathf.Lerp(0.24f, 0.36f, t);
            }
        }

        private void ApplyBraziers(float t, float timeSeconds)
        {
            if (brazierLights != null)
            {
                for (int i = 0; i < brazierLights.Length; i++)
                {
                    Light l = brazierLights[i];
                    if (l == null) continue;
                    float noise = Mathf.PerlinNoise(i * 11.3f + timeSeconds * flickerSpeed, 0.5f) - 0.5f;
                    float targetIntensity = Mathf.Max(0f, nightBrazierIntensity + noise * flickerAmount * 2f) * t;
                    l.intensity = targetIntensity;
                    l.enabled = targetIntensity > 0.01f;
                }
            }

            if (brazierFlames != null)
            {
                bool shouldBurn = t > 0.08f;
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
                        if (ps.isPlaying || ps.particleCount > 0)
                            ps.Stop(true, ParticleSystemStopBehavior.StopEmittingAndClear);
                    }
                }
            }

            if (brazierEmberRenderers != null)
            {
                Color dayCoal = new Color(0.14f, 0.11f, 0.10f, 1f);
                Color nightEmber = new Color(1.0f, 0.45f, 0.08f, 1f);
                Color baseCol = Color.Lerp(dayCoal, nightEmber, t);
                Color emisCol = nightEmber * (3.6f * t);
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

        private void ApplySkyBeams(float t, float timeSeconds)
        {
            if (boardKeySpotLight != null)
            {
                Vector3 pos = Vector3.Lerp(daySpotPosition, nightSpotPosition, t);
                Vector3 target = Vector3.Lerp(daySpotTarget, nightSpotTarget, t);
                boardKeySpotLight.transform.position = pos;
                boardKeySpotLight.transform.LookAt(target);
                boardKeySpotLight.color = Color.Lerp(daySpotColor, nightSpotColor, t);
                boardKeySpotLight.intensity = Mathf.Lerp(daySpotIntensity, nightSpotIntensity, t);
                boardKeySpotLight.spotAngle = Mathf.Lerp(70f, 60f, t);
                boardKeySpotLight.innerSpotAngle = Mathf.Lerp(40f, 32f, t);
            }

            if (lightShaftPivot != null)
            {
                // Tilt shafts from upper-left sun angle in Day toward upper-right moon angle in Night
                float zAngle = Mathf.Lerp(-28f, 26f, t);
                float xAngle = Mathf.Lerp(-26f, -24f, t);
                lightShaftPivot.localRotation = Quaternion.Euler(xAngle, 0f, zAngle);
            }

            if (lightShaftRenderers != null)
            {
                Color beamCol = Color.Lerp(dayBeamColor, nightBeamColor, t);
                float baseStrength = Mathf.Lerp(dayBeamStrength, nightBeamStrength, t);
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
