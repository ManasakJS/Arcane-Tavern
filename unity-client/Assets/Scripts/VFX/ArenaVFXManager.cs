using System;
using System.Collections;
using ArcaneTavern.Arena;
using ArcaneTavern.Cards;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.UI;

namespace ArcaneTavern.VFX
{
    /// <summary>
    /// URP particle, transient point-light, shockwave, projectile, slash, and floating combat text VFX system.
    /// </summary>
    public class ArenaVFXManager : MonoBehaviour
    {
        [SerializeField] private Material additiveParticleMat;
        [SerializeField] private Material shockwaveRingMat;
        [SerializeField] private Material slashMat;
        [SerializeField] private Transform floatingTextRoot;
        [SerializeField] private Camera mainCamera;
        [SerializeField] private ArenaCameraShake cameraShake;

        private static readonly int BaseColorId = Shader.PropertyToID("_BaseColor");
        private static GameObject _cachedFreezeSinglePrefab;
        private static GameObject _cachedFreezeAoEWavePrefab;
        private static bool _freezePrefabsLookedUp;

        public void Configure(
            Material particleMat,
            Material ringMat,
            Material slashMaterial,
            Transform textRoot,
            Camera cam,
            ArenaCameraShake shake)
        {
            additiveParticleMat = particleMat;
            shockwaveRingMat = ringMat;
            slashMat = slashMaterial;
            floatingTextRoot = textRoot;
            mainCamera = cam;
            cameraShake = shake;
        }

        public void ClearEntrances()
        {
            foreach (var spell in GetComponentsInChildren<SpellCastVFX>(true))
                Destroy(spell.gameObject);
            if (!floatingTextRoot) return;
            foreach (var effect in floatingTextRoot.GetComponentsInChildren<LegendaryEntrance>(true))
                Destroy(effect.gameObject);
        }

        public void PlaySummonVFX(Vector3 pos, Color themeColor, bool isLegendary, string cardId = null)
        {
            ArcaneSigil.Emit(transform, pos, themeColor, ArcaneSigil.Phase.Summon, isLegendary);
            StartCoroutine(CoShockwaveRing(pos + Vector3.up * 0.05f, themeColor, 0.4f, isLegendary ? 3.2f : 2.2f, 0.38f));
            SpawnSparkBurst(pos + Vector3.up * 0.14f, themeColor, isLegendary ? 34 : 24, 2.8f, 0.72f);
            StartCoroutine(CoTransientLight(pos + Vector3.up * 0.65f, themeColor, isLegendary ? 14f : 10f, 6.0f, 0.55f));

            if (isLegendary)
            {
                StartCoroutine(CoCelestialPillar(pos, themeColor, 0.65f));
                StartCoroutine(CoDelayedGoldWave(pos + Vector3.up * 0.08f, 0.10f));
                if (cameraShake != null)
                    cameraShake.AddTrauma(0.34f);
                if (!LegendaryEntrance.Play(floatingTextRoot as RectTransform, mainCamera, pos, cardId, themeColor))
                    SpawnFloatingText(pos + Vector3.up * 0.65f, "★ ระดับตำนาน", new Color(1.0f, 0.86f, 0.30f, 1f));
            }
        }

        private IEnumerator CoDelayedGoldWave(Vector3 pos, float delay)
        {
            yield return new WaitForSeconds(delay);
            yield return CoShockwaveRing(pos, new Color(1.0f, 0.86f, 0.30f, 1f), 0.5f, 4.0f, 0.52f);
        }

        public void PlayCombatImpactVFX(Vector3 pos, Color slashColor, int damageAmount = 0, bool isHeroHit = false)
        {
            StartCoroutine(CoSlashArc(pos + Vector3.up * 0.35f, slashColor, 0.24f));
            SpawnSparkBurst(pos + Vector3.up * 0.28f, slashColor, damageAmount >= 5 || isHeroHit ? 34 : 24, 3.6f, 0.55f);
            StartCoroutine(CoTransientLight(pos + Vector3.up * 0.55f, slashColor, isHeroHit ? 16f : 14f, 7.0f, 0.28f));

            if (cameraShake != null)
            {
                float trauma = isHeroHit
                    ? Mathf.Lerp(0.32f, 0.50f, Mathf.Clamp01(damageAmount / 10f))
                    : (damageAmount >= 5 ? 0.36f : 0.18f);
                cameraShake.AddTrauma(trauma);
            }
        }

        public void PlaySpellProjectileVFX(Vector3 from, Vector3 to, Color coreColor, Action onImpact)
        {
            ArcaneSigil.Emit(transform, from, coreColor, ArcaneSigil.Phase.Cast);
            StartCoroutine(CoSpellProjectile(from, to, coreColor, onImpact));
        }

        public void PlayEnemySpellTargetLineVFX(Vector3 fromWorldPos, Vector3 targetWorldPos, Color spellColor, float duration = 1.35f)
        {
            StartCoroutine(CoEnemySpellTargetLine(fromWorldPos, targetWorldPos, spellColor, Mathf.Max(0.45f, duration)));
        }

        private IEnumerator CoEnemySpellTargetLine(Vector3 fromWorldPos, Vector3 targetWorldPos, Color spellColor, float duration)
        {
            Color brightCol = Color.Lerp(spellColor, Color.white, 0.35f);
            Shader unlitShader = Shader.Find("Universal Render Pipeline/Unlit") ?? Shader.Find("Sprites/Default");

            Material lineMat = new Material(unlitShader);
            lineMat.SetColor(BaseColorId, brightCol);
            if (lineMat.HasProperty("_Surface")) lineMat.SetFloat("_Surface", 1f);
            lineMat.SetOverrideTag("RenderType", "Transparent");
            if (lineMat.HasProperty("_SrcBlend")) lineMat.SetInt("_SrcBlend", (int)BlendMode.SrcAlpha);
            if (lineMat.HasProperty("_DstBlend")) lineMat.SetInt("_DstBlend", (int)BlendMode.One);
            if (lineMat.HasProperty("_ZWrite")) lineMat.SetInt("_ZWrite", 0);
            lineMat.EnableKeyword("_SURFACE_TYPE_TRANSPARENT");
            lineMat.renderQueue = (int)RenderQueue.Transparent + 18;

            GameObject lineGo = new GameObject("VFX_EnemySpellTargetLine");
            LineRenderer lr = lineGo.AddComponent<LineRenderer>();
            const int pointCount = 24;
            lr.positionCount = pointCount;
            lr.startWidth = 0.095f;
            lr.endWidth = 0.055f;
            lr.numCapVertices = 4;
            lr.useWorldSpace = true;
            lr.shadowCastingMode = ShadowCastingMode.Off;
            lr.receiveShadows = false;
            lr.sharedMaterial = lineMat;

            Vector3 midPos = (fromWorldPos + targetWorldPos) * 0.5f + Vector3.up * 1.65f;
            for (int i = 0; i < pointCount; i++)
            {
                float u = i / (float)(pointCount - 1);
                float inv = 1f - u;
                Vector3 pt = inv * inv * fromWorldPos + 2f * inv * u * midPos + u * u * targetWorldPos;
                lr.SetPosition(i, pt);
            }

            // Target reticle ring pulsing on the targeted creature/hero
            GameObject reticleGo = null;
            Renderer reticleRend = null;
            Material reticleMat = null;
            Texture2D ringTex = null;
            if (shockwaveRingMat != null)
            {
                reticleGo = GameObject.CreatePrimitive(PrimitiveType.Quad);
                reticleGo.name = "VFX_EnemySpellReticle";
                Destroy(reticleGo.GetComponent<Collider>());
                reticleGo.transform.position = targetWorldPos + Vector3.up * 0.07f;
                reticleGo.transform.rotation = Quaternion.Euler(90f, 0f, 0f);
                reticleGo.transform.localScale = Vector3.one * 1.35f;
                reticleRend = reticleGo.GetComponent<Renderer>();
                reticleRend.shadowCastingMode = ShadowCastingMode.Off;
                reticleRend.receiveShadows = false;
                reticleMat = new Material(shockwaveRingMat);
                reticleMat.SetColor(BaseColorId, brightCol);
                reticleRend.sharedMaterial = reticleMat;
            }
            else
            {
                const int n = 64;
                ringTex = new Texture2D(n, n, TextureFormat.RGBA32, false);
                var px = new Color32[n * n];
                float half = n * 0.5f;
                for (int y = 0; y < n; y++)
                {
                    float ny = ((y + 0.5f) - half) / half;
                    for (int x = 0; x < n; x++)
                    {
                        float nx = ((x + 0.5f) - half) / half;
                        float r = Mathf.Sqrt(nx * nx + ny * ny);
                        float ring = Mathf.Exp(-Mathf.Pow((r - 0.78f) / 0.08f, 2f)) * Mathf.Clamp01((1f - r) * 8f);
                        px[y * n + x] = new Color(1f, 1f, 1f, ring);
                    }
                }
                ringTex.SetPixels32(px);
                ringTex.Apply(false, true);

                reticleGo = GameObject.CreatePrimitive(PrimitiveType.Quad);
                reticleGo.name = "VFX_EnemySpellReticle";
                Destroy(reticleGo.GetComponent<Collider>());
                reticleGo.transform.position = targetWorldPos + Vector3.up * 0.07f;
                reticleGo.transform.rotation = Quaternion.Euler(90f, 0f, 0f);
                reticleGo.transform.localScale = Vector3.one * 1.35f;
                reticleRend = reticleGo.GetComponent<Renderer>();
                reticleRend.shadowCastingMode = ShadowCastingMode.Off;
                reticleRend.receiveShadows = false;
                reticleMat = new Material(lineMat);
                reticleMat.SetTexture(Shader.PropertyToID("_BaseMap"), ringTex);
                reticleMat.SetColor(BaseColorId, brightCol);
                reticleRend.sharedMaterial = reticleMat;
            }

            // Bright traveling orb gliding along the curve from enemy cast origin to target
            GameObject orbGo = GameObject.CreatePrimitive(PrimitiveType.Sphere);
            orbGo.name = "VFX_EnemySpellOrb";
            Destroy(orbGo.GetComponent<Collider>());
            orbGo.transform.localScale = Vector3.one * 0.22f;
            Renderer orbRend = orbGo.GetComponent<Renderer>();
            orbRend.shadowCastingMode = ShadowCastingMode.Off;
            orbRend.receiveShadows = false;
            Material orbMat = new Material(lineMat);
            orbMat.SetColor(BaseColorId, Color.Lerp(brightCol, Color.white, 0.5f));
            orbRend.sharedMaterial = orbMat;

            float elapsed = 0f;
            float fadeWindow = Mathf.Min(0.30f, duration * 0.3f);
            while (elapsed < duration)
            {
                elapsed += Time.deltaTime;
                float t = Mathf.Clamp01(elapsed / duration);
                float fadeOut = elapsed > (duration - fadeWindow)
                    ? Mathf.Clamp01((duration - elapsed) / fadeWindow)
                    : 1f;
                float pulse = 0.78f + 0.22f * Mathf.Sin(elapsed * 10f);

                Color cLine = new Color(brightCol.r, brightCol.g, brightCol.b, 0.92f * fadeOut * pulse);
                lineMat.SetColor(BaseColorId, cLine);

                if (reticleGo != null && reticleMat != null)
                {
                    float rScale = 1.25f + 0.16f * Mathf.Sin(elapsed * 7f);
                    reticleGo.transform.localScale = new Vector3(rScale, rScale, 1f);
                    reticleGo.transform.rotation = Quaternion.Euler(90f, elapsed * 65f, 0f);
                    reticleMat.SetColor(BaseColorId, new Color(brightCol.r, brightCol.g, brightCol.b, 0.95f * fadeOut * pulse));
                }

                if (orbGo != null)
                {
                    float orbU = Mathf.Clamp01(t / 0.62f);
                    float inv = 1f - orbU;
                    orbGo.transform.position = inv * inv * fromWorldPos + 2f * inv * orbU * midPos + orbU * orbU * targetWorldPos;
                    float orbS = orbU < 1f ? Mathf.Lerp(0.24f, 0.16f, orbU) : 0.22f * fadeOut;
                    orbGo.transform.localScale = Vector3.one * orbS;
                    orbMat.SetColor(BaseColorId, new Color(1f, 1f, 1f, fadeOut));
                }

                yield return null;
            }

            if (lineGo != null) Destroy(lineGo);
            if (reticleGo != null) Destroy(reticleGo);
            if (orbGo != null) Destroy(orbGo);
            if (lineMat != null) Destroy(lineMat);
            if (reticleMat != null) Destroy(reticleMat);
            if (orbMat != null) Destroy(orbMat);
            if (ringTex != null) Destroy(ringTex);
        }

        public void PlayHealBuffVFX(Vector3 pos)
        {
            Color healGreen = new Color(0.32f, 0.96f, 0.56f, 1f);
            Color goldAccent = new Color(1.0f, 0.88f, 0.42f, 1f);
            StartCoroutine(CoShockwaveRing(pos + Vector3.up * 0.06f, healGreen, 0.35f, 2.0f, 0.42f));
            SpawnSparkBurst(pos + Vector3.up * 0.12f, Color.Lerp(healGreen, goldAccent, 0.35f), 24, 2.1f, 0.82f);
            StartCoroutine(CoTransientLight(pos + Vector3.up * 0.6f, healGreen, 8.5f, 5.5f, 0.45f));
        }

        public void PlayCardDestroyVFX(Vector3 pos, Color themeColor)
        {
            ArcaneSigil.Emit(transform, pos, themeColor, ArcaneSigil.Phase.Depart);
            Color shatterCol = Color.Lerp(themeColor, new Color(1.0f, 0.36f, 0.18f, 1f), 0.55f);
            StartCoroutine(CoShockwaveRing(pos + Vector3.up * 0.08f, shatterCol, 0.35f, 2.4f, 0.34f));
            SpawnSparkBurst(pos + Vector3.up * 0.20f, shatterCol, 36, 3.8f, 0.65f);
            StartCoroutine(CoTransientLight(pos + Vector3.up * 0.6f, shatterCol, 12f, 6.2f, 0.38f));

            if (cameraShake != null)
                cameraShake.AddTrauma(0.20f);
        }

        public void PlayFinalTriggerVFX(Vector3 pos, Color accentColor)
        {
            Color soulCol = Color.Lerp(accentColor, new Color(0.68f, 0.32f, 1.0f, 1f), 0.55f);
            StartCoroutine(CoShockwaveRing(pos + Vector3.up * 0.08f, soulCol, 0.35f, 2.8f, 0.45f));
            SpawnSparkBurst(pos + Vector3.up * 0.24f, soulCol, 28, 2.6f, 0.78f);
            StartCoroutine(CoTransientLight(pos + Vector3.up * 0.65f, soulCol, 11f, 5.8f, 0.45f));
            SpawnFloatingText(pos + Vector3.up * 0.72f, "✦ Final Trigger!", new Color(0.92f, 0.78f, 1.0f, 1f));
        }

        public void PlayPhaseSleepWaveVFX(Vector3 centerPos, bool isNight)
        {
            Color waveCol = isNight
                ? new Color(0.46f, 0.34f, 0.96f, 1f)
                : new Color(0.72f, 0.58f, 0.96f, 1f);
            StartCoroutine(CoShockwaveRing(centerPos + Vector3.up * 0.12f, waveCol, 0.6f, 10.5f, 0.78f));
            SpawnSparkBurst(centerPos + Vector3.up * 0.26f, waveCol, 26, 3.4f, 0.95f);
            StartCoroutine(CoTransientLight(centerPos + Vector3.up * 1.4f, waveCol, 8.5f, 10f, 0.70f));
        }

        public void PlayCreatureSleepVFX(Vector3 pos, bool isNight)
        {
            Color dreamCol = isNight
                ? new Color(0.56f, 0.42f, 1.0f, 1f)
                : new Color(0.74f, 0.58f, 1.0f, 1f);
            StartCoroutine(CoShockwaveRing(pos + Vector3.up * 0.08f, dreamCol, 0.25f, 1.85f, 0.48f));
            SpawnSparkBurst(pos + Vector3.up * 0.26f, dreamCol, 18, 1.4f, 0.95f);
            StartCoroutine(CoTransientLight(pos + Vector3.up * 0.65f, dreamCol, 7.5f, 4.2f, 0.48f));
            SpawnFloatingText(pos + Vector3.up * 0.76f, "Zzz หลับไหล!", new Color(0.78f, 0.64f, 1.0f, 1f));
        }

        private static void EnsureFreezePrefabsLoaded()
        {
            if (_freezePrefabsLookedUp) return;
            _freezePrefabsLookedUp = true;
            _cachedFreezeSinglePrefab = Resources.Load<GameObject>("HovlVfx/Prefabs/Vfx_Freeze_SingleBurst");
            _cachedFreezeAoEWavePrefab = Resources.Load<GameObject>("HovlVfx/Prefabs/Vfx_Freeze_SnowAoE");
        }

        private void SpawnOneShotHovlVfx(
            GameObject prefab,
            Vector3 worldPos,
            Quaternion worldRot,
            Vector3 scale,
            float lifetimeSeconds,
            float simSpeed = 1.15f)
        {
            if (prefab == null) return;
            GameObject go = Instantiate(prefab, worldPos, worldRot);
            go.transform.localScale = scale;
            go.transform.SetParent(transform, true);

            ParticleSystem[] systems = go.GetComponentsInChildren<ParticleSystem>(true);
            for (int i = 0; i < systems.Length; i++)
            {
                ParticleSystem ps = systems[i];
                var main = ps.main;
                main.loop = false;
                main.scalingMode = ParticleSystemScalingMode.Hierarchy;
                main.simulationSpeed = Mathf.Max(main.simulationSpeed, simSpeed);
                ps.Clear(true);
                ps.Play(true);
            }

            Destroy(go, Mathf.Max(0.8f, lifetimeSeconds));
        }

        /// <summary>
        /// Single-target Freeze VFX using Hovl Studio's radial ice crystal burst (Crystals crossfade).
        /// </summary>
        public void PlayFreezeSingleVFX(Vector3 pos, bool dealsDamage = false)
        {
            EnsureFreezePrefabsLoaded();
            Color iceCyan = new Color(0.28f, 0.86f, 1.0f, 1f);

            if (_cachedFreezeSinglePrefab != null)
            {
                Quaternion rot = Quaternion.Euler(0f, UnityEngine.Random.Range(0f, 360f), 0f);
                SpawnOneShotHovlVfx(
                    _cachedFreezeSinglePrefab,
                    pos + Vector3.up * 0.06f,
                    rot,
                    Vector3.one * 0.46f,
                    lifetimeSeconds: 2.2f,
                    simSpeed: 1.2f);
            }
            else
            {
                StartCoroutine(CoShockwaveRing(pos + Vector3.up * 0.08f, iceCyan, 0.30f, 2.0f, 0.42f));
                SpawnSparkBurst(pos + Vector3.up * 0.24f, iceCyan, 24, 2.6f, 0.65f);
            }

            StartCoroutine(CoTransientLight(pos + Vector3.up * 0.60f, iceCyan, dealsDamage ? 11.5f : 8.5f, 5.4f, 0.48f));
            if (cameraShake != null)
                cameraShake.AddTrauma(dealsDamage ? 0.22f : 0.14f);
        }

        /// <summary>
        /// AoE Freeze / Blue AoE Frost Damage VFX using Hovl Studio's Snow AOE blizzard.
        /// Single affected row spawns centered over that row; both rows spawn one unified blizzard at board center.
        /// </summary>
        public void PlayFreezeAoEWaveVFX(bool hitsOpponentRow, bool hitsPlayerRow, bool dealsDamage = false)
        {
            EnsureFreezePrefabsLoaded();
            Color iceCyan = new Color(0.26f, 0.85f, 1.0f, 1f);

            if (!hitsOpponentRow && !hitsPlayerRow)
                hitsOpponentRow = true;

            bool hitsBoth = hitsOpponentRow && hitsPlayerRow;
            Vector3 centerPos = hitsBoth
                ? new Vector3(0f, 0.08f, 0f)
                : (hitsOpponentRow ? new Vector3(0f, 0.08f, 1.25f) : new Vector3(0f, 0.08f, -1.25f));
            Vector3 blizzardScale = Vector3.one * (hitsBoth ? 1.05f : 0.72f);

            if (_cachedFreezeAoEWavePrefab != null)
            {
                SpawnOneShotHovlVfx(
                    _cachedFreezeAoEWavePrefab,
                    centerPos,
                    Quaternion.identity,
                    blizzardScale,
                    lifetimeSeconds: 3.1f,
                    simSpeed: 1.85f);
            }
            else
            {
                StartCoroutine(CoShockwaveRing(centerPos + Vector3.up * 0.04f, iceCyan, 0.6f, hitsBoth ? 9.5f : 6.8f, 0.65f));
                SpawnSparkBurst(centerPos + Vector3.up * 0.18f, iceCyan, 36, 4.2f, 0.85f);
            }

            Vector3 lightPos = centerPos + Vector3.up * (hitsBoth ? 1.4f : 1.15f);
            StartCoroutine(CoTransientLight(lightPos, iceCyan, dealsDamage ? 15f : 12f, hitsBoth ? 11.5f : 8.5f, 0.70f));

            if (cameraShake != null)
                cameraShake.AddTrauma(dealsDamage ? 0.36f : 0.26f);
        }

        /// <summary>
        /// Lightweight cyan frost impact sparkle used on targets hit by frost/freeze damage instead of orange/red slash.
        /// </summary>
        public void PlayFrostImpactHitVFX(Vector3 pos, int damageAmount = 0, bool isHeroHit = false)
        {
            Color iceCyan = new Color(0.36f, 0.88f, 1.0f, 1f);
            SpawnSparkBurst(pos + Vector3.up * 0.26f, iceCyan, damageAmount >= 4 || isHeroHit ? 22 : 14, 2.8f, 0.48f);
            StartCoroutine(CoShockwaveRing(pos + Vector3.up * 0.08f, iceCyan, 0.22f, isHeroHit ? 2.1f : 1.55f, 0.32f));
            if (isHeroHit && cameraShake != null)
                cameraShake.AddTrauma(Mathf.Lerp(0.24f, 0.40f, Mathf.Clamp01(damageAmount / 10f)));
        }

        public void SpawnFloatingText(Vector3 worldPos, string text, Color color)
        {
            if (floatingTextRoot == null || mainCamera == null) return;

            Vector3 screenPos = mainCamera.WorldToScreenPoint(worldPos);
            if (screenPos.z < 0f) return;

            GameObject go = new GameObject("FloatingCombatText");
            go.transform.SetParent(floatingTextRoot, false);
            RectTransform rect = go.AddComponent<RectTransform>();
            rect.position = screenPos;
            rect.sizeDelta = new Vector2(300f, 64f);

            Text label = go.AddComponent<Text>();
            label.font = ArenaFontProvider.GetFont();
            label.fontSize = 30;
            label.fontStyle = FontStyle.Bold;
            label.alignment = TextAnchor.MiddleCenter;
            label.color = color;
            label.text = text;
            label.raycastTarget = false;

            Outline outline = go.AddComponent<Outline>();
            outline.effectColor = new Color(0.03f, 0.03f, 0.05f, 0.92f);
            outline.effectDistance = new Vector2(2f, -2f);

            StartCoroutine(CoFloatText(rect, label, screenPos));
        }

        private IEnumerator CoFloatText(RectTransform rect, Text label, Vector3 startScreenPos)
        {
            float duration = 0.95f;
            float elapsed = 0f;
            Color baseColor = label.color;

            while (elapsed < duration && rect != null)
            {
                elapsed += Time.deltaTime;
                float t = Mathf.Clamp01(elapsed / duration);
                float ease = 1f - Mathf.Pow(1f - t, 3f);

                rect.position = startScreenPos + new Vector3(0f, 85f * ease, 0f);
                float punchScale = t < 0.16f ? Mathf.Lerp(0.65f, 1.22f, t / 0.16f) : Mathf.Lerp(1.22f, 1.0f, (t - 0.16f) / 0.84f);
                rect.localScale = Vector3.one * punchScale;

                Color c = baseColor;
                c.a = t > 0.65f ? Mathf.Lerp(1f, 0f, (t - 0.65f) / 0.35f) : 1f;
                label.color = c;
                yield return null;
            }

            if (rect != null)
                Destroy(rect.gameObject);
        }

        private IEnumerator CoShockwaveRing(Vector3 pos, Color color, float startScale, float endScale, float duration)
        {
            if (shockwaveRingMat == null) yield break;

            GameObject quad = GameObject.CreatePrimitive(PrimitiveType.Quad);
            quad.name = "VFX_ShockwaveRing";
            Destroy(quad.GetComponent<Collider>());
            quad.transform.position = pos;
            quad.transform.rotation = Quaternion.Euler(90f, UnityEngine.Random.Range(0f, 360f), 0f);

            Renderer rend = quad.GetComponent<Renderer>();
            rend.sharedMaterial = shockwaveRingMat;
            rend.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
            rend.receiveShadows = false;

            MaterialPropertyBlock propBlock = new MaterialPropertyBlock();
            float elapsed = 0f;
            while (elapsed < duration && quad != null)
            {
                elapsed += Time.deltaTime;
                float t = Mathf.Clamp01(elapsed / duration);
                float ease = 1f - Mathf.Pow(1f - t, 2.4f);
                float s = Mathf.Lerp(startScale, endScale, ease);
                quad.transform.localScale = new Vector3(s, s, 1f);

                float alpha = (1f - t) * (1f - t);
                propBlock.SetColor(BaseColorId, new Color(color.r * 1.6f, color.g * 1.6f, color.b * 1.6f, alpha));
                rend.SetPropertyBlock(propBlock);
                yield return null;
            }

            if (quad != null)
                Destroy(quad);
        }

        private IEnumerator CoSlashArc(Vector3 pos, Color color, float duration)
        {
            if (slashMat == null) yield break;

            GameObject quad = GameObject.CreatePrimitive(PrimitiveType.Quad);
            quad.name = "VFX_CombatSlash";
            Destroy(quad.GetComponent<Collider>());
            quad.transform.position = pos;
            quad.transform.rotation = Quaternion.Euler(52f, UnityEngine.Random.Range(-40f, 40f), UnityEngine.Random.Range(-35f, 35f));

            Renderer rend = quad.GetComponent<Renderer>();
            rend.sharedMaterial = slashMat;
            rend.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
            rend.receiveShadows = false;

            MaterialPropertyBlock propBlock = new MaterialPropertyBlock();
            float elapsed = 0f;
            while (elapsed < duration && quad != null)
            {
                elapsed += Time.deltaTime;
                float t = Mathf.Clamp01(elapsed / duration);
                float s = Mathf.Lerp(0.95f, 2.35f, 1f - Mathf.Pow(1f - t, 2f));
                quad.transform.localScale = new Vector3(s, s * 0.72f, 1f);
                quad.transform.Rotate(0f, 0f, 190f * Time.deltaTime, Space.Self);

                float alpha = Mathf.Sin(t * Mathf.PI);
                propBlock.SetColor(BaseColorId, new Color(color.r * 1.9f, color.g * 1.9f, color.b * 1.9f, alpha));
                rend.SetPropertyBlock(propBlock);
                yield return null;
            }

            if (quad != null)
                Destroy(quad);
        }

        private IEnumerator CoCelestialPillar(Vector3 pos, Color color, float duration)
        {
            if (additiveParticleMat == null) yield break;

            GameObject pillar = GameObject.CreatePrimitive(PrimitiveType.Quad);
            pillar.name = "VFX_CelestialPillar";
            Destroy(pillar.GetComponent<Collider>());
            pillar.transform.position = pos + Vector3.up * 2.2f;
            if (mainCamera != null)
            {
                Vector3 lookDir = pillar.transform.position - mainCamera.transform.position;
                lookDir.y = 0f;
                if (lookDir.sqrMagnitude > 0.001f)
                    pillar.transform.rotation = Quaternion.LookRotation(lookDir);
            }

            Renderer rend = pillar.GetComponent<Renderer>();
            rend.sharedMaterial = additiveParticleMat;
            rend.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
            rend.receiveShadows = false;

            MaterialPropertyBlock propBlock = new MaterialPropertyBlock();
            float elapsed = 0f;
            while (elapsed < duration && pillar != null)
            {
                elapsed += Time.deltaTime;
                float t = Mathf.Clamp01(elapsed / duration);
                float width = Mathf.Lerp(1.65f, 0.25f, t);
                pillar.transform.localScale = new Vector3(width, 5.2f, 1f);

                float alpha = (1f - t) * 0.85f;
                propBlock.SetColor(BaseColorId, new Color(color.r * 1.8f, color.g * 1.8f, color.b * 1.8f, alpha));
                rend.SetPropertyBlock(propBlock);
                yield return null;
            }

            if (pillar != null)
                Destroy(pillar);
        }

        private IEnumerator CoSpellProjectile(Vector3 from, Vector3 to, Color coreColor, Action onImpact)
        {
            GameObject orb = GameObject.CreatePrimitive(PrimitiveType.Sphere);
            orb.name = "VFX_SpellProjectile";
            Destroy(orb.GetComponent<Collider>());
            orb.transform.position = from;
            orb.transform.localScale = Vector3.one * 0.28f;

            Renderer rend = orb.GetComponent<Renderer>();
            if (additiveParticleMat != null)
                rend.sharedMaterial = additiveParticleMat;
            rend.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
            rend.receiveShadows = false;

            MaterialPropertyBlock propBlock = new MaterialPropertyBlock();
            propBlock.SetColor(BaseColorId, new Color(coreColor.r * 2.2f, coreColor.g * 2.2f, coreColor.b * 2.2f, 1f));
            rend.SetPropertyBlock(propBlock);

            Light flyLight = orb.AddComponent<Light>();
            flyLight.type = LightType.Point;
            flyLight.color = coreColor;
            flyLight.range = 6.5f;
            flyLight.intensity = 10f;
            flyLight.shadows = LightShadows.None;

            Vector3 mid = (from + to) * 0.5f + Vector3.up * 1.85f;
            float duration = 0.36f;
            float elapsed = 0f;
            float nextTrailTime = 0f;

            while (elapsed < duration && orb != null)
            {
                elapsed += Time.deltaTime;
                float t = Mathf.Clamp01(elapsed / duration);
                float inv = 1f - t;
                Vector3 pos = inv * inv * from + 2f * inv * t * mid + t * t * to;
                orb.transform.position = pos;

                if (elapsed >= nextTrailTime)
                {
                    nextTrailTime += 0.045f;
                    SpawnSparkBurst(pos, coreColor, 4, 0.65f, 0.28f);
                }
                yield return null;
            }

            if (orb != null)
                Destroy(orb);

            StartCoroutine(CoShockwaveRing(to + Vector3.up * 0.06f, coreColor, 0.45f, 2.8f, 0.35f));
            SpawnSparkBurst(to + Vector3.up * 0.2f, coreColor, 36, 4.2f, 0.65f);
            StartCoroutine(CoTransientLight(to + Vector3.up * 0.65f, coreColor, 16f, 8.0f, 0.36f));

            if (cameraShake != null)
                cameraShake.AddTrauma(0.32f);

            onImpact?.Invoke();
        }

        private IEnumerator CoTransientLight(Vector3 pos, Color color, float peakIntensity, float range, float duration)
        {
            GameObject go = new GameObject("VFX_FlashLight");
            go.transform.position = pos;
            Light l = go.AddComponent<Light>();
            l.type = LightType.Point;
            l.color = color;
            l.range = range;
            l.intensity = peakIntensity;
            l.shadows = LightShadows.None;

            float elapsed = 0f;
            while (elapsed < duration && go != null)
            {
                elapsed += Time.deltaTime;
                float t = Mathf.Clamp01(elapsed / duration);
                l.intensity = Mathf.Lerp(peakIntensity, 0f, t * t);
                yield return null;
            }

            if (go != null)
                Destroy(go);
        }

        private void SpawnSparkBurst(Vector3 pos, Color color, int count, float speed, float lifetime)
        {
            if (additiveParticleMat == null) return;

            GameObject fx = new GameObject("VFX_SparkBurst");
            fx.transform.position = pos;

            ParticleSystem ps = fx.AddComponent<ParticleSystem>();
            ps.Stop(true, ParticleSystemStopBehavior.StopEmittingAndClear);
            var main = ps.main;
            main.playOnAwake = false;
            main.duration = lifetime;
            main.loop = false;
            main.startLifetime = new ParticleSystem.MinMaxCurve(lifetime * 0.55f, lifetime);
            main.startSpeed = new ParticleSystem.MinMaxCurve(speed * 0.45f, speed);
            main.startSize = new ParticleSystem.MinMaxCurve(0.08f, 0.22f);
            main.startColor = new Color(color.r * 1.4f, color.g * 1.4f, color.b * 1.4f, 0.95f);
            main.gravityModifier = 0.25f;
            main.simulationSpace = ParticleSystemSimulationSpace.World;
            main.stopAction = ParticleSystemStopAction.Destroy;

            var emission = ps.emission;
            emission.enabled = true;
            emission.rateOverTime = 0f;
            emission.SetBursts(new[] { new ParticleSystem.Burst(0f, (short)count) });

            var shape = ps.shape;
            shape.shapeType = ParticleSystemShapeType.Sphere;
            shape.radius = 0.22f;

            var sizeOverLifetime = ps.sizeOverLifetime;
            sizeOverLifetime.enabled = true;
            sizeOverLifetime.size = new ParticleSystem.MinMaxCurve(1f, new AnimationCurve(
                new Keyframe(0f, 1f),
                new Keyframe(1f, 0f)));

            ParticleSystemRenderer psRend = fx.GetComponent<ParticleSystemRenderer>();
            psRend.sharedMaterial = additiveParticleMat;
            psRend.renderMode = ParticleSystemRenderMode.Billboard;

            ps.Play();
        }
    }
}
