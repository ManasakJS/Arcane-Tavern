using UnityEngine;

namespace ArcaneTavern.Arena
{
    /// <summary>
    /// Animates the 3D Ruined Observatory Astrolabe Shrine perched in the far upper-right
    /// courtyard of TempleArena, syncing ring & core luminescence with Day/Night state.
    /// </summary>
    public class ArenaObservatoryShrineAnimator : MonoBehaviour
    {
        private static readonly int BaseColorId = Shader.PropertyToID("_BaseColor");
        private static readonly int EmissionColorId = Shader.PropertyToID("_EmissionColor");

        [SerializeField] private Transform astrolabeRoot;
        [SerializeField] private Transform outerRing;
        [SerializeField] private Transform midRing;
        [SerializeField] private Transform innerRing;
        [SerializeField] private Transform runeSwirlDisc;
        [SerializeField] private Renderer[] coreRenderers;
        [SerializeField] private Renderer[] ringRenderers;

        private ArenaDayNightController _dayNightController;
        private MaterialPropertyBlock _propBlock;
        private Vector3 _baseLocalPos;
        private bool _hasBasePos;

        public void Configure(
            Transform astrolabe,
            Transform outer,
            Transform mid,
            Transform inner,
            Transform swirl,
            Renderer[] cores,
            Renderer[] rings)
        {
            astrolabeRoot = astrolabe;
            outerRing = outer;
            midRing = mid;
            innerRing = inner;
            runeSwirlDisc = swirl;
            coreRenderers = cores;
            ringRenderers = rings;
        }

        private void Awake()
        {
            _propBlock = new MaterialPropertyBlock();
            if (astrolabeRoot != null)
            {
                _baseLocalPos = astrolabeRoot.localPosition;
                _hasBasePos = true;
            }
        }

        private void Start()
        {
            _dayNightController = FindAnyObjectByType<ArenaDayNightController>(FindObjectsInactive.Include);
        }

        private void Update()
        {
            float dt = Time.deltaTime;
            float t = Time.time;

            if (astrolabeRoot != null && _hasBasePos)
                astrolabeRoot.localPosition = _baseLocalPos + new Vector3(0f, Mathf.Sin(t * 0.85f) * 0.055f, 0f);

            if (outerRing != null)
                outerRing.Rotate(Vector3.up, 8.0f * dt, Space.Self);
            if (midRing != null)
                midRing.Rotate(new Vector3(0.45f, 1f, 0.25f).normalized, -13.0f * dt, Space.Self);
            if (innerRing != null)
                innerRing.Rotate(new Vector3(1f, 0.25f, 0.6f).normalized, 19.5f * dt, Space.Self);
            if (runeSwirlDisc != null)
                runeSwirlDisc.Rotate(Vector3.forward, -15.0f * dt, Space.Self);

            if (_propBlock == null) return;
            float blend = _dayNightController != null ? _dayNightController.NightBlend : 0f;
            float pulse = 1.0f + Mathf.Sin(t * 1.9f) * 0.12f;

            if (coreRenderers != null)
            {
                Color coreBase = Color.Lerp(new Color(1.0f, 0.85f, 0.45f, 1f), new Color(0.72f, 0.90f, 1.0f, 1f), blend);
                Color coreEmis = coreBase * (2.4f * pulse);
                for (int i = 0; i < coreRenderers.Length; i++)
                {
                    Renderer r = coreRenderers[i];
                    if (r == null) continue;
                    r.GetPropertyBlock(_propBlock);
                    _propBlock.SetColor(BaseColorId, coreBase);
                    _propBlock.SetColor(EmissionColorId, coreEmis);
                    r.SetPropertyBlock(_propBlock);
                }
            }

            if (ringRenderers != null)
            {
                Color ringEmis = Color.Lerp(new Color(0.95f, 0.66f, 0.22f, 1f), new Color(0.50f, 0.76f, 1.0f, 1f), blend)
                                 * (0.85f * pulse);
                for (int i = 0; i < ringRenderers.Length; i++)
                {
                    Renderer r = ringRenderers[i];
                    if (r == null) continue;
                    r.GetPropertyBlock(_propBlock);
                    _propBlock.SetColor(EmissionColorId, ringEmis);
                    r.SetPropertyBlock(_propBlock);
                }
            }
        }
    }
}
