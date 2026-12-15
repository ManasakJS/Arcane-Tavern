using Unity.Scripting.LifecycleManagement;
using UnityEngine;

namespace ArcaneTavern.UI
{
    /// <summary>
    /// Procedural anti-aliased 9-slice UI sprites & fantasy emblems matching Arcane Tavern's Obsidian-Gold LoR look.
    /// Cached cleanly across play sessions via [AutoStaticsCleanup].
    /// </summary>
    [AutoStaticsCleanup]
    public static partial class FantasyUiArt
    {
        private static Sprite _pillSprite;
        private static Sprite _panelSprite;
        private static Sprite _hexSprite;
        private static Sprite _circleSprite;
        private static Sprite _goldButtonSprite;
        private static Sprite _cardBackSprite;

        public static Sprite PillSprite => _pillSprite ??= BuildRoundedBoxSprite("FantasyPill", 64, 22f, 2.2f,
            new Color(1f, 1f, 1f, 1f), new Color(1f, 1f, 1f, 0.92f), new Vector4(24f, 24f, 24f, 24f));

        public static Sprite PanelSprite => _panelSprite ??= BuildRoundedBoxSprite("FantasyPanel", 64, 12f, 1.8f,
            new Color(1f, 1f, 1f, 1f), new Color(1f, 1f, 1f, 0.94f), new Vector4(14f, 14f, 14f, 14f));

        public static Sprite GoldButtonSprite => _goldButtonSprite ??= BuildRoundedBoxSprite("GoldActionPill", 64, 16f, 2.5f,
            new Color(1f, 0.96f, 0.84f, 1f), new Color(1f, 0.88f, 0.56f, 1f), new Vector4(18f, 18f, 18f, 18f));

        public static Sprite CircleSprite => _circleSprite ??= BuildCircleSprite("FantasyCircle", 64);

        public static Sprite HexSprite => _hexSprite ??= BuildHexSprite("FantasyHex", 64);

        public static Sprite CardBackSprite => _cardBackSprite ??= BuildCardBackSprite("OpponentCardBack", 96, 136);

        private static Sprite BuildRoundedBoxSprite(
            string name,
            int size,
            float cornerRadius,
            float bevelRimPx,
            Color topTint,
            Color bottomTint,
            Vector4 sliceBorder)
        {
            Texture2D tex = new Texture2D(size, size, TextureFormat.RGBA32, false)
            {
                name = name,
                filterMode = FilterMode.Bilinear,
                wrapMode = TextureWrapMode.Clamp
            };

            Color[] pixels = new Color[size * size];
            float half = (size - 1) * 0.5f;
            float r = Mathf.Min(cornerRadius, half - 2f);

            for (int y = 0; y < size; y++)
            {
                float t = (float)y / (size - 1);
                Color bodyTint = Color.Lerp(bottomTint, topTint, t);

                for (int x = 0; x < size; x++)
                {
                    float dx = Mathf.Max(Mathf.Abs(x - half) - (half - 1.5f - r), 0f);
                    float dy = Mathf.Max(Mathf.Abs(y - half) - (half - 1.5f - r), 0f);
                    float dist = Mathf.Sqrt(dx * dx + dy * dy) - r;

                    float alpha = Mathf.Clamp01(0.5f - dist);
                    if (alpha <= 0.001f)
                    {
                        pixels[y * size + x] = Color.clear;
                        continue;
                    }

                    // Inner rim bevel near edge for crisp LoR obsidian-gold sheen
                    float edgeFactor = Mathf.SmoothStep(0f, 1f, Mathf.Clamp01((dist + bevelRimPx) / bevelRimPx));
                    float highlight = Mathf.Lerp(1.0f, 1.16f, edgeFactor * t);
                    pixels[y * size + x] = new Color(
                        Mathf.Min(1f, bodyTint.r * highlight),
                        Mathf.Min(1f, bodyTint.g * highlight),
                        Mathf.Min(1f, bodyTint.b * highlight),
                        alpha);
                }
            }

            tex.SetPixels(pixels);
            tex.Apply(false, true);
            return Sprite.Create(tex, new Rect(0, 0, size, size), new Vector2(0.5f, 0.5f), 100f, 0, SpriteMeshType.FullRect, sliceBorder);
        }

        private static Sprite BuildCircleSprite(string name, int size)
        {
            Texture2D tex = new Texture2D(size, size, TextureFormat.RGBA32, false)
            {
                name = name,
                filterMode = FilterMode.Bilinear,
                wrapMode = TextureWrapMode.Clamp
            };

            Color[] pixels = new Color[size * size];
            float half = (size - 1) * 0.5f;
            float radius = half - 1.5f;

            for (int y = 0; y < size; y++)
            {
                float t = (float)y / (size - 1);
                for (int x = 0; x < size; x++)
                {
                    float dx = x - half;
                    float dy = y - half;
                    float dist = Mathf.Sqrt(dx * dx + dy * dy) - radius;
                    float alpha = Mathf.Clamp01(0.5f - dist);
                    if (alpha <= 0.001f)
                    {
                        pixels[y * size + x] = Color.clear;
                        continue;
                    }

                    float rimBoost = dist > -3.2f ? 1.18f : Mathf.Lerp(0.88f, 1.08f, t);
                    pixels[y * size + x] = new Color(Mathf.Min(1f, rimBoost), Mathf.Min(1f, rimBoost), Mathf.Min(1f, rimBoost), alpha);
                }
            }

            tex.SetPixels(pixels);
            tex.Apply(false, true);
            return Sprite.Create(tex, new Rect(0, 0, size, size), new Vector2(0.5f, 0.5f), 100f);
        }

        private static Sprite BuildHexSprite(string name, int size)
        {
            Texture2D tex = new Texture2D(size, size, TextureFormat.RGBA32, false)
            {
                name = name,
                filterMode = FilterMode.Bilinear,
                wrapMode = TextureWrapMode.Clamp
            };

            Color[] pixels = new Color[size * size];
            float half = (size - 1) * 0.5f;
            float radius = half - 2f;

            for (int y = 0; y < size; y++)
            {
                float t = (float)y / (size - 1);
                for (int x = 0; x < size; x++)
                {
                    // Pointy-top hexagon signed distance
                    float px = Mathf.Abs(x - half) / radius;
                    float py = Mathf.Abs(y - half) / radius;
                    float hex = Mathf.Max(px * 0.8660254f + py * 0.5f, py);
                    float distPx = (hex - 0.92f) * radius;

                    float alpha = Mathf.Clamp01(0.5f - distPx);
                    if (alpha <= 0.001f)
                    {
                        pixels[y * size + x] = Color.clear;
                        continue;
                    }

                    bool isBorder = distPx > -3.0f;
                    float v = isBorder ? 1.18f : Mathf.Lerp(0.84f, 1.05f, t);
                    pixels[y * size + x] = new Color(Mathf.Min(1f, v), Mathf.Min(1f, v), Mathf.Min(1f, v), alpha);
                }
            }

            tex.SetPixels(pixels);
            tex.Apply(false, true);
            return Sprite.Create(tex, new Rect(0, 0, size, size), new Vector2(0.5f, 0.5f), 100f);
        }

        private static Sprite BuildCardBackSprite(string name, int w, int h)
        {
            Texture2D tex = new Texture2D(w, h, TextureFormat.RGBA32, false)
            {
                name = name,
                filterMode = FilterMode.Bilinear,
                wrapMode = TextureWrapMode.Clamp
            };

            Color[] pixels = new Color[w * h];
            Color outerGold = new Color(0.88f, 0.70f, 0.28f, 1f);
            Color crimsonTop = new Color(0.44f, 0.12f, 0.18f, 1f);
            Color crimsonBot = new Color(0.14f, 0.04f, 0.07f, 1f);
            Color runeGold = new Color(0.96f, 0.80f, 0.38f, 0.96f);

            float cx = (w - 1) * 0.5f;
            float cy = (h - 1) * 0.5f;

            for (int y = 0; y < h; y++)
            {
                float ty = (float)y / (h - 1);
                for (int x = 0; x < w; x++)
                {
                    float edge = Mathf.Min(Mathf.Min(x, w - 1 - x), Mathf.Min(y, h - 1 - y));
                    if (edge < 1.2f)
                    {
                        pixels[y * w + x] = Color.clear;
                        continue;
                    }

                    Color col = Color.Lerp(crimsonBot, crimsonTop, ty);
                    if (edge < 4.8f || (edge > 8.0f && edge < 9.8f))
                        col = outerGold;

                    float dx = x - cx;
                    float dy = y - cy;
                    float dist = Mathf.Sqrt(dx * dx + dy * dy);
                    if (Mathf.Abs(dist - 20f) < 1.8f || Mathf.Abs(dist - 10f) < 1.4f)
                        col = runeGold;
                    if (dist < 22f && (Mathf.Abs(dx) < 1.4f || Mathf.Abs(dy) < 1.4f))
                        col = runeGold;

                    pixels[y * w + x] = col;
                }
            }

            tex.SetPixels(pixels);
            tex.Apply(false, true);
            return Sprite.Create(tex, new Rect(0, 0, w, h), new Vector2(0.5f, 0.5f), 100f);
        }
    }
}
