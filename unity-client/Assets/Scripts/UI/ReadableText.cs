using UnityEngine;
using UnityEngine.UI;

namespace ArcaneTavern.UI
{
    internal static class ReadingOptions
    {
        const string Key = "arcane_reading_";
        internal static int Scale { get; private set; } = Mathf.Clamp(PlayerPrefs.GetInt(Key + "scale", 0), 0, 8);
        internal static int Size { get; private set; } = Mathf.Clamp(PlayerPrefs.GetInt(Key + "size", 1), 0, 3);
        internal static bool Contrast { get; private set; } = PlayerPrefs.GetInt(Key + "contrast", 1) != 0;
        internal static int Revision { get; private set; }
        internal static event System.Action Changed;

        internal static float Magnification(float pixelsPerUnit)
        {
            if (Scale != 0) return (70 + Scale * 10) * .01f;
            return Mathf.Lerp(1.26f, 1.44f, Mathf.InverseLerp(1f, .65f, pixelsPerUnit));
        }

        internal static void Set(int scale, int size, bool contrast)
        {
            Scale = scale;
            Size = size;
            Contrast = contrast;
            PlayerPrefs.SetInt(Key + "scale", Scale);
            PlayerPrefs.SetInt(Key + "size", Size);
            PlayerPrefs.SetInt(Key + "contrast", Contrast ? 1 : 0);
            PlayerPrefs.Save();
            Revision++;
            Changed?.Invoke();
        }
    }

    // Preserve uGUI's Thai font, rich text, masks and Text references. Rasterize small
    // labels at a stable higher density instead of rounding them to 7–10 pixel glyphs.
    internal sealed class ReadableText : Text
    {
        readonly UIVertex[] quad = new UIVertex[4];
        bool input;

        protected override void OnEnable()
        {
            base.OnEnable();
            input = GetComponentInParent<InputField>() != null;
            ReadingOptions.Changed += SetVerticesDirty;
        }

        protected override void OnDisable()
        {
            ReadingOptions.Changed -= SetVerticesDirty;
            base.OnDisable();
        }

        protected override void OnPopulateMesh(VertexHelper mesh)
        {
            if (input || !font || !font.dynamic || !canvas || canvas.renderMode == RenderMode.WorldSpace)
            {
                base.OnPopulateMesh(mesh);
                return;
            }

            mesh.Clear();
            Vector2 box = rectTransform.rect.size;
            if (box.x <= 0 || box.y <= 0 || string.IsNullOrEmpty(text)) return;
            var settings = GetGenerationSettings(box);
            float density = Mathf.Max(1.5f, pixelsPerUnit);
            settings.scaleFactor = density;
            bool label = box.y <= fontSize * 3.2f && !text.Contains("\n");
            m_DisableFontTextureRebuiltCallback = true;
            try
            {
                // Keep fixed labels on one line. Thai marks can extend beyond the line
                // box, so vertical truncation would sometimes hide the entire label.
                if (label && fontSize <= 32)
                {
                    float boost = Mathf.Lerp(1f, 1.24f, Mathf.InverseLerp(1f, .65f, pixelsPerUnit));
                    int target = Mathf.RoundToInt(fontSize * boost * (.87f + .13f * ReadingOptions.Size));
                    var measure = settings;
                    measure.resizeTextForBestFit = false;
                    measure.fontSize = Mathf.Min(target, Mathf.CeilToInt(box.y * .74f));
                    measure.horizontalOverflow = HorizontalWrapMode.Overflow;
                    measure.verticalOverflow = VerticalWrapMode.Overflow;
                    float width = cachedTextGeneratorForLayout.GetPreferredWidth(text, measure) / density;
                    int fit = Mathf.FloorToInt(measure.fontSize * Mathf.Clamp01((box.x - 2f) / Mathf.Max(1f, width)));
                    if (fit >= (resizeTextForBestFit ? resizeTextMinSize : fontSize * .75f))
                    {
                        settings = measure;
                        settings.fontSize = fit;
                    }
                }
                cachedTextGenerator.Populate(text, settings);
                var verts = cachedTextGenerator.verts;
                bool shadow = ReadingOptions.Contrast && label && color.grayscale > .45f;
                for (int pass = shadow ? 1 : 0; pass >= 0; pass--)
                {
                    for (int i = 0; i < verts.Count; i++)
                    {
                        var v = verts[i];
                        v.position /= density;
                        if (pass != 0)
                        {
                            v.position.y -= 1f / pixelsPerUnit;
                            v.color = new Color32(4, 7, 15, (byte)(v.color.a * .85f));
                        }
                        quad[i % 4] = v;
                        if (i % 4 == 3) mesh.AddUIVertexQuad(quad);
                    }
                }
            }
            finally { m_DisableFontTextureRebuiltCallback = false; }
        }
    }
}
