using UnityEngine;
using UnityEngine.InputSystem;

namespace ArcaneTavern.Arena
{
    /// <summary>
    /// Animates the Live Splash Lobby scene in its fixed warm golden alpine dawn look:
    /// smooth mouse parallax + gentle breathing zoom, drifting valley mist,
    /// moving volumetric sunbeams, wind-swept foreground sparkles, and distant valley birds.
    /// </summary>
    public class LobbyLiveSplashController : MonoBehaviour
    {
        private static readonly int NightBlendId = Shader.PropertyToID("_NightBlend");
        private static readonly int BaseColorId = Shader.PropertyToID("_BaseColor");
        private static readonly int ColorId = Shader.PropertyToID("_Color");

        [Header("Camera & Parallax")]
        [SerializeField] private Camera splashCamera;
        [SerializeField] private Vector3 baseCamPos = new Vector3(0f, 0f, -10f);
        [SerializeField] private float parallaxRangeX = 0.28f;
        [SerializeField] private float parallaxRangeY = 0.14f;
        [SerializeField] private float breathingZoomZ = 0.16f;
        [SerializeField] private float parallaxSmoothSpeed = 4.2f;

        [Header("Live Backdrop, Mist & Sunbeams")]
        [SerializeField] private Material backdropMaterial;
        [SerializeField] private Renderer[] mistRenderers;
        [SerializeField] private Renderer[] sunbeamRenderers;
        [SerializeField] private ParticleSystem windSparkParticles;

        [Header("Distant Valley Birds")]
        [SerializeField] private Transform[] birdTransforms;

        private MaterialPropertyBlock _propBlock;
        private Vector2 _smoothedPointer;
        private Vector3[] _beamBasePos;
        private Vector3[] _birdBasePos;

        public void Configure(
            Camera cam,
            Vector3 camPos,
            Material backdropMat,
            Renderer[] mists,
            Renderer[] beams,
            ParticleSystem windSparks,
            Transform[] birds)
        {
            splashCamera = cam;
            baseCamPos = camPos;
            backdropMaterial = backdropMat;
            mistRenderers = mists;
            sunbeamRenderers = beams;
            windSparkParticles = windSparks;
            birdTransforms = birds;
        }

        private void Awake()
        {
            _propBlock = new MaterialPropertyBlock();

            if (sunbeamRenderers != null)
            {
                _beamBasePos = new Vector3[sunbeamRenderers.Length];
                for (int i = 0; i < sunbeamRenderers.Length; i++)
                {
                    if (sunbeamRenderers[i] != null)
                        _beamBasePos[i] = sunbeamRenderers[i].transform.localPosition;
                }
            }

            if (birdTransforms != null)
            {
                _birdBasePos = new Vector3[birdTransforms.Length];
                for (int i = 0; i < birdTransforms.Length; i++)
                {
                    if (birdTransforms[i] != null)
                        _birdBasePos[i] = birdTransforms[i].localPosition;
                }
            }
        }

        private void Start()
        {
            RenderSettings.ambientMode = UnityEngine.Rendering.AmbientMode.Flat;
            RenderSettings.ambientLight = new Color(0.55f, 0.56f, 0.62f);

            if (backdropMaterial != null)
                backdropMaterial.SetFloat(NightBlendId, 0f);

            if (mistRenderers != null && _propBlock != null)
            {
                Color mistCol = new Color(0.98f, 0.94f, 0.88f, 0.34f);
                for (int i = 0; i < mistRenderers.Length; i++)
                {
                    Renderer r = mistRenderers[i];
                    if (r == null) continue;
                    r.GetPropertyBlock(_propBlock);
                    _propBlock.SetColor(BaseColorId, mistCol);
                    r.SetPropertyBlock(_propBlock);
                }
            }

            if (windSparkParticles != null)
            {
                var main = windSparkParticles.main;
                main.startColor = new Color(1.0f, 0.88f, 0.56f, 0.65f);
                if (!windSparkParticles.isPlaying)
                    windSparkParticles.Play();
            }
        }

        private void Update()
        {
            UpdateCameraParallaxAndBreathing();
            UpdateBirds(Time.time);
            UpdateSunbeams(Time.time);
        }

        private void UpdateCameraParallaxAndBreathing()
        {
            if (splashCamera == null) return;

            Vector2 targetPointer = Vector2.zero;
            if (Mouse.current != null && Screen.width > 1 && Screen.height > 1)
            {
                Vector2 mPos = Mouse.current.position.ReadValue();
                targetPointer.x = Mathf.Clamp((mPos.x / Screen.width) * 2f - 1f, -1f, 1f);
                targetPointer.y = Mathf.Clamp((mPos.y / Screen.height) * 2f - 1f, -1f, 1f);
            }

            float step = 1f - Mathf.Exp(-parallaxSmoothSpeed * Time.deltaTime);
            _smoothedPointer = Vector2.Lerp(_smoothedPointer, targetPointer, step);

            float breath = Mathf.Sin(Time.time * 0.28f) * breathingZoomZ;
            splashCamera.transform.position = new Vector3(
                baseCamPos.x + _smoothedPointer.x * parallaxRangeX,
                baseCamPos.y + _smoothedPointer.y * parallaxRangeY,
                baseCamPos.z + breath);
            splashCamera.transform.rotation = Quaternion.Euler(
                -_smoothedPointer.y * 0.45f,
                _smoothedPointer.x * 0.65f,
                0f);
        }

        private void UpdateBirds(float timeSec)
        {
            if (birdTransforms == null || _birdBasePos == null) return;
            for (int i = 0; i < birdTransforms.Length; i++)
            {
                Transform b = birdTransforms[i];
                if (b == null) continue;
                float drift = Mathf.Sin(timeSec * (0.28f + i * 0.07f) + i * 1.9f);
                float bob = Mathf.Cos(timeSec * (1.25f + i * 0.18f) + i) * 0.06f;
                b.localPosition = _birdBasePos[i] + new Vector3(drift * 0.35f, bob, 0f);
                float roll = Mathf.Sin(timeSec * 5.2f + i * 2.1f) * 12f;
                b.localRotation = Quaternion.Euler(0f, 0f, roll);
            }
        }

        private void UpdateSunbeams(float timeSec)
        {
            if (sunbeamRenderers == null || _propBlock == null) return;

            Color baseBeam = new Color(1.0f, 0.85f, 0.52f, 0.22f);
            for (int i = 0; i < sunbeamRenderers.Length; i++)
            {
                Renderer r = sunbeamRenderers[i];
                if (r == null) continue;

                float phase = i * 1.85f;
                float sway = Mathf.Sin(timeSec * 0.42f + phase) * 0.22f;
                if (_beamBasePos != null && i < _beamBasePos.Length)
                    r.transform.localPosition = _beamBasePos[i] + new Vector3(sway, 0f, 0f);

                Color c = baseBeam;
                c.a *= 0.76f + 0.24f * Mathf.Sin(timeSec * 0.85f + phase);
                r.GetPropertyBlock(_propBlock);
                _propBlock.SetColor(BaseColorId, c);
                _propBlock.SetColor(ColorId, c);
                r.SetPropertyBlock(_propBlock);
            }
        }
    }
}
