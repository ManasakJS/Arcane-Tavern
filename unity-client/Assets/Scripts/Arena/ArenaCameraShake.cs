using UnityEngine;

namespace ArcaneTavern.Arena
{
    /// <summary>
    /// Decaying Perlin-noise micro camera shake driven by combat impacts and spell bursts.
    /// </summary>
    public class ArenaCameraShake : MonoBehaviour
    {
        [SerializeField] private float maxOffset = 0.24f;
        [SerializeField] private float frequency = 28f;
        [SerializeField] private float traumaDecay = 1.9f;

        private Vector3 _restLocalPos;
        private float _trauma;
        private float _seed;

        private void Awake()
        {
            _restLocalPos = transform.localPosition;
            _seed = Random.Range(0f, 100f);
        }

        public void AddTrauma(float amount)
        {
            _trauma = Mathf.Clamp01(_trauma + amount);
        }

        private void LateUpdate()
        {
            if (_trauma <= 0.0001f)
            {
                if (transform.localPosition != _restLocalPos)
                    transform.localPosition = _restLocalPos;
                _trauma = 0f;
                return;
            }

            float shake = _trauma * _trauma;
            float time = Time.unscaledTime * frequency;
            float ox = (Mathf.PerlinNoise(_seed, time) - 0.5f) * 2f * maxOffset * shake;
            float oy = (Mathf.PerlinNoise(_seed + 17.3f, time) - 0.5f) * 2f * maxOffset * shake;
            float oz = (Mathf.PerlinNoise(_seed + 39.7f, time) - 0.5f) * 1.4f * maxOffset * shake;

            transform.localPosition = _restLocalPos + new Vector3(ox, oy, oz);
            _trauma = Mathf.Max(0f, _trauma - traumaDecay * Time.unscaledDeltaTime);
        }
    }
}
