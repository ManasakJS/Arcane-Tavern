using UnityEngine;

namespace ArcaneTavern.Arena
{
    /// <summary>
    /// Animates flowing canal water UVs for base and normal maps in real time.
    /// </summary>
    public class ArenaWaterAnimator : MonoBehaviour
    {
        [SerializeField] private Renderer[] waterRenderers;
        [SerializeField] private Vector2 primaryScrollSpeed = new Vector2(0.03f, 0.015f);
        [SerializeField] private Vector2 secondaryNormalSpeed = new Vector2(-0.02f, 0.025f);

        private static readonly int BaseMapStId = Shader.PropertyToID("_BaseMap_ST");
        private static readonly int BumpMapStId = Shader.PropertyToID("_BumpMap_ST");

        private MaterialPropertyBlock _propBlock;
        private Vector2 _uvPrimary;
        private Vector2 _uvSecondary;

        public void SetWaterRenderers(Renderer[] renderers)
        {
            waterRenderers = renderers;
        }

        private void Update()
        {
            if (waterRenderers == null || waterRenderers.Length == 0)
                return;

            if (_propBlock == null)
                _propBlock = new MaterialPropertyBlock();

            _uvPrimary += primaryScrollSpeed * Time.deltaTime;
            _uvSecondary += secondaryNormalSpeed * Time.deltaTime;
            _uvPrimary.x = Mathf.Repeat(_uvPrimary.x, 1f);
            _uvPrimary.y = Mathf.Repeat(_uvPrimary.y, 1f);
            _uvSecondary.x = Mathf.Repeat(_uvSecondary.x, 1f);
            _uvSecondary.y = Mathf.Repeat(_uvSecondary.y, 1f);

            Vector4 baseSt = new Vector4(3f, 2f, _uvPrimary.x, _uvPrimary.y);
            Vector4 bumpSt = new Vector4(4f, 3f, _uvSecondary.x, _uvSecondary.y);

            for (int i = 0; i < waterRenderers.Length; i++)
            {
                Renderer r = waterRenderers[i];
                if (r == null) continue;
                r.GetPropertyBlock(_propBlock);
                _propBlock.SetVector(BaseMapStId, baseSt);
                _propBlock.SetVector(BumpMapStId, bumpSt);
                r.SetPropertyBlock(_propBlock);
            }
        }
    }
}
