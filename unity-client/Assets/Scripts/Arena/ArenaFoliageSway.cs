using UnityEngine;

namespace ArcaneTavern.Arena
{
    /// <summary>
    /// Applies a subtle organic wind sway to 3D temple foliage bushes and mossy vine clusters.
    /// </summary>
    public class ArenaFoliageSway : MonoBehaviour
    {
        [SerializeField] private float swayAmplitude = 1.6f;
        [SerializeField] private float swaySpeed = 1.35f;
        [SerializeField] private float phaseOffset;

        private Quaternion _baseRotation;

        public void Configure(float amplitude, float speed, float phase)
        {
            swayAmplitude = amplitude;
            swaySpeed = speed;
            phaseOffset = phase;
        }

        private void Awake()
        {
            _baseRotation = transform.localRotation;
        }

        private void Update()
        {
            float t = Time.time * swaySpeed + phaseOffset;
            float pitch = Mathf.Sin(t) * swayAmplitude;
            float roll = Mathf.Cos(t * 0.77f) * (swayAmplitude * 0.7f);
            transform.localRotation = _baseRotation * Quaternion.Euler(pitch, 0f, roll);
        }
    }
}
