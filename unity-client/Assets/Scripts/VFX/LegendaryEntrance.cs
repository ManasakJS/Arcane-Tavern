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
            public Vector4[] frames, anchors;
            public int motionRow, motionRows;
            public string motion;
        }

        [Serializable] class Catalog { public Clip[] entries; }

        const string Folder = "LegendaryEntrances/";
        static Catalog catalog;
        Material material;
        LegendaryEntranceMotion.Track track;
        Clip clip;
        float started;
        Texture2D motionSheet;
        Color theme;
        bool playing;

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
            if (entry == null || entry.frames == null || entry.frames.Length != 6) return false;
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
            effect.track = new LegendaryEntranceMotion.Track(entry.anchors);
            effect.theme = color;
            effect.StartCoroutine(effect.LoadSheet(image));
            return true;
        }

        IEnumerator LoadSheet(RawImage image)
        {
            var request = Resources.LoadAsync<Texture2D>(Folder + clip.atlas);
            var motionReq = clip.motionRows > 0 && clip.atlas != "Qingling" ? Resources.LoadAsync<Texture2D>(Folder + "Motion" + clip.atlas) : null;
            yield return request;
            if (!(request.asset is Texture2D sheet)) { Destroy(gameObject); yield break; }
            if (motionReq != null) { yield return motionReq; motionSheet = motionReq.asset as Texture2D; }

            LegendaryEntranceMotion.Configure(material, theme, clip.motion, motionSheet);
            image.texture = sheet;
            image.material = material;
            started = Time.unscaledTime;
            playing = true;
            Draw(0);
            image.enabled = true;
        }

        void Update()
        {
            if (!playing) return;
            float elapsed = Time.unscaledTime - started;
            if (elapsed >= LegendaryEntranceMotion.Duration) Destroy(gameObject);
            else Draw(elapsed);
        }

        void Draw(float t) => LegendaryEntranceMotion.Apply(material, t, clip.frames, clip.motion,
            motionSheet, clip.motionRow, clip.motionRows, track);

        void OnDisable() { Destroy(gameObject); }
        void OnDestroy() { if (material) Destroy(material); }
    }
}
