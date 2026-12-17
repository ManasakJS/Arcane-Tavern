using System;
using System.Collections;
using UnityEngine;
using UnityEngine.UI;

namespace ArcaneTavern.VFX
{
    [Unity.Scripting.LifecycleManagement.AutoStaticsCleanup]
    public sealed partial class LegendaryEntrance : MonoBehaviour
    {
        [Serializable] class Clip
        {
            public string id, atlas;
            public Vector4[] frames;
            public string motion;
        }

        [Serializable] class Catalog { public Clip[] entries; }

        const string Folder = "LegendaryEntrances/";
        static Catalog catalog;
        static readonly int[] Keys = { 12, 20, 30, 36, 41, 49 };
        Material material;
        Clip clip;
        float started;
        int lastFrame = -1;

        public static bool Play(RectTransform root, Camera camera, Vector3 position, string id, Color color)
        {
            if (!root || !root.gameObject.activeInHierarchy || !camera || string.IsNullOrEmpty(id)) return false;
            if (catalog == null)
            {
                var index = Resources.Load<TextAsset>(Folder + "Catalog");
                if (!index) return false;
                catalog = JsonUtility.FromJson<Catalog>(index.text);
            }
            var entry = Array.Find(catalog.entries, c => c.id == id);
            if (entry == null) return false;
            var shader = Resources.Load<Shader>("LegendaryEntrance");
            if (!shader || !shader.isSupported) return false;

            var screen = camera.WorldToScreenPoint(position);
            var canvas = root.GetComponentInParent<Canvas>();
            var uiCamera = canvas && canvas.renderMode != RenderMode.ScreenSpaceOverlay ? canvas.worldCamera : null;
            if (screen.z <= 0 || !RectTransformUtility.ScreenPointToLocalPointInRectangle(root, screen, uiCamera, out var point))
                return false;

            var go = new GameObject("Entrance " + id, typeof(RectTransform), typeof(RawImage));
            var image = go.GetComponent<RawImage>();
            image.enabled = false;
            image.raycastTarget = false;
            var rect = image.rectTransform;
            rect.SetParent(root, false);
            var bounds = root.rect;
            float size = Mathf.Min(bounds.height * .62f, bounds.width * .54f);
            rect.sizeDelta = Vector2.one * size;
            float margin = size * .4f;
            rect.localPosition = new Vector3(Mathf.Clamp(point.x, bounds.xMin + margin, bounds.xMax - margin),
                Mathf.Clamp(point.y + size * .25f, bounds.yMin + margin, bounds.yMax - margin), 0);

            var effect = go.AddComponent<LegendaryEntrance>();
            effect.clip = entry;
            effect.material = new Material(shader);
            effect.material.SetColor("_Theme", color);
            effect.material.SetVector("_Style", new Vector4(
                entry.motion == "strike" ? 1 : 0, entry.motion == "stomp" ? 1 : 0,
                entry.motion == "dive" ? 1 : 0, entry.motion == "cast" ? 1 : 0));
            effect.StartCoroutine(effect.LoadSheet(image));
            return true;
        }

        IEnumerator LoadSheet(RawImage image)
        {
            var request = Resources.LoadAsync<Texture2D>(Folder + clip.atlas);
            yield return request;
            if (!(request.asset is Texture2D sheet)) { Destroy(gameObject); yield break; }
            image.texture = sheet;
            image.material = material;
            started = Time.unscaledTime;
            Draw(0);
            image.enabled = true;
        }

        void Update()
        {
            if (lastFrame < 0) return;
            int frame = Mathf.FloorToInt((Time.unscaledTime - started) * 24);
            if (frame >= 96) Destroy(gameObject);
            else if (frame != lastFrame) Draw(frame);
        }

        void Draw(int frame)
        {
            lastFrame = frame;
            int i = 0;
            while (i < 5 && frame >= Keys[i + 1]) ++i;
            int next = Mathf.Min(i + 1, 5);
            // Keep the silhouette readable between short pose transitions.
            float mix = Mathf.SmoothStep(0, 1, Mathf.InverseLerp(Keys[next] - 4, Keys[next], frame));
            material.SetVector("_PoseA", clip.frames[i]);
            material.SetVector("_PoseB", clip.frames[next]);
            float t = frame / 24f;
            float windup = Mathf.SmoothStep(0, 1, (t - .65f) / .58f);
            float hit = Mathf.SmoothStep(0, 1, (t - 1.23f) / .27f);
            float settle = Mathf.Exp(-4f * Mathf.Max(0, t - 1.5f));
            float lift = .008f * Mathf.Sin(4 * t);
            float shift = 0;
            switch (clip.motion)
            {
                case "dive": lift += .08f * (windup - hit) - .025f * hit * settle; break;
                case "strike": shift = -.04f * (windup - hit) + .06f * hit * settle; break;
                case "stomp": lift += .045f * (windup - hit) - .05f * hit * settle; break;
                case "cast": lift += .04f * windup * settle; break;
            }
            material.SetVector("_Beat", new Vector4(t, mix, shift, lift));
        }

        void OnDisable() { Destroy(gameObject); }
        void OnDestroy() { if (material) Destroy(material); }
    }
}
