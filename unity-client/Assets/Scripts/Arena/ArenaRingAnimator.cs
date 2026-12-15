using UnityEngine;

namespace ArcaneTavern.Arena
{
    /// <summary>
    /// Slowly rotates the outer and inner astrolabe ring layers flat around the world Y axis.
    /// </summary>
    public class ArenaRingAnimator : MonoBehaviour
    {
        [SerializeField] private Transform outerRing;
        [SerializeField] private Transform innerRing;
        [SerializeField] private float outerSpeed = 0f;
        [SerializeField] private float innerSpeed = -3.0f;

        public void Configure(Transform outer, Transform inner)
        {
            outerRing = outer;
            innerRing = inner;
        }

        private void Update()
        {
            float dt = Time.deltaTime;
            if (outerRing != null)
                outerRing.Rotate(Vector3.up, outerSpeed * dt, Space.World);
            if (innerRing != null)
                innerRing.Rotate(Vector3.up, innerSpeed * dt, Space.World);
        }
    }
}
