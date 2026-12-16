using Unity.Scripting.LifecycleManagement;
using UnityEngine;

namespace ArcaneTavern.UI
{
    /// <summary>
    /// Procedural anti-aliased 9-slice UI sprites & sculpted PC fantasy frames matching Arcane Tavern's Obsidian-Gold tabletop aesthetic.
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
        private static Sprite _medallionFrameSprite;

        private static Sprite EnsureSprite(ref Sprite cache, System.Func<Sprite> builder)
        {
            if (cache == null || cache.texture == null)
                cache = builder();
            return cache;
        }

        public static Sprite PillSprite => EnsureSprite(ref _pillSprite, () => BuildChamferedPlateSprite(
            "FantasyPill", 128, 22f, 3.0f, 1.0f,
            new Color(1f, 1f, 1f, 1f), new Color(0.88f, 0.90f, 0.94f, 0.96f),
            new Vector4(28f, 28f, 28f, 28f)));

        public static Sprite PanelSprite => EnsureSprite(ref _panelSprite, () => BuildChamferedPlateSprite(
            "FantasyPanel", 128, 12f, 2.8f, 0.85f,
            new Color(1f, 1f, 1f, 1f), new Color(0.84f, 0.87f, 0.92f, 0.97f),
            new Vector4(22f, 22f, 22f, 22f)));

        public static Sprite GoldButtonSprite => EnsureSprite(ref _goldButtonSprite, () => BuildChamferedPlateSprite(
            "GoldActionPill", 128, 16f, 3.6f, 1.35f,
            new Color(1f, 0.98f, 0.86f, 1f), new Color(0.92f, 0.74f, 0.36f, 1f),
            new Vector4(24f, 24f, 24f, 24f)));

        public static Sprite CircleSprite => EnsureSprite(ref _circleSprite, () => BuildCircleSprite("FantasyCircle", 128));

        public static Sprite HexSprite => EnsureSprite(ref _hexSprite, () => BuildHexSprite("FantasyHex", 128));

        public static Sprite CardBackSprite => EnsureSprite(ref _cardBackSprite, () =>
        {
            var tex = Resources.Load<Texture2D>("SevenCrestsBack");
            return tex ? Sprite.Create(tex,new Rect(0,0,tex.width,tex.height),new Vector2(.5f,.5f),
                100f,0,SpriteMeshType.FullRect) : BuildCardBackSprite("OpponentCardBack",128,180);
        });

        public static Sprite MedallionFrameSprite => EnsureSprite(ref _medallionFrameSprite, () => BuildMedallionFrameSprite("HeroMedallionFrame", 160));

        private static Sprite BuildChamferedPlateSprite(
            string name,
            int size,
            float chamferPx,
            float bevelRimPx,
            float innerLineAlpha,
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
            float boxHalf = half - 2.0f;
            float ch = Mathf.Min(chamferPx, boxHalf * 0.45f);

            for (int y = 0; y < size; y++)
            {
                float t = (float)y / (size - 1);
                Color bodyTint = Color.Lerp(bottomTint, topTint, t);

                for (int x = 0; x < size; x++)
                {
                    float ax = Mathf.Abs(x - half);
                    float ay = Mathf.Abs(y - half);

                    // Octagonal chamfered plate SDF (sharp 45-deg bevel corners)
                    float rectDist = Mathf.Max(ax - boxHalf, ay - boxHalf);
                    float diagDist = (ax + ay - (2f * boxHalf - ch)) * 0.70710678f;
                    float dist = Mathf.Max(rectDist, diagDist);

                    float alpha = Mathf.Clamp01(0.5f - dist);
                    if (alpha <= 0.001f)
                    {
                        pixels[y * size + x] = Color.clear;
                        continue;
                    }

                    // Crisp outer bevel + inner engraved hairline
                    float rim = Mathf.SmoothStep(0f, 1f, Mathf.Clamp01((dist + bevelRimPx) / bevelRimPx));
                    float innerLine = Mathf.Exp(-Mathf.Pow((dist + 7.5f) * 0.9f, 2f)) * 0.18f * innerLineAlpha;
                    float topSheen = Mathf.SmoothStep(0.55f, 1.0f, t) * 0.08f;
                    float highlight = Mathf.Lerp(1.0f, 1.20f, rim * (0.55f + 0.45f * t)) + innerLine + topSheen;

                    pixels[y * size + x] = new Color(
                        Mathf.Min(1f, bodyTint.r * highlight),
                        Mathf.Min(1f, bodyTint.g * highlight),
                        Mathf.Min(1f, bodyTint.b * highlight),
                        alpha);
                }
            }

            tex.SetPixels(pixels);
            tex.Apply(false, true);
            tex.hideFlags = HideFlags.DontUnloadUnusedAsset;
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
            float radius = half - 2.0f;

            for (int y = 0; y < size; y++)
            {
                float t = (float)y / (size - 1);
                for (int x = 0; x < size; x++)
                {
                    float dx = x - half;
                    float dy = y - half;
                    float r = Mathf.Sqrt(dx * dx + dy * dy);
                    float dist = r - radius;
                    float alpha = Mathf.Clamp01(0.5f - dist);
                    if (alpha <= 0.001f)
                    {
                        pixels[y * size + x] = Color.clear;
                        continue;
                    }

                    // Faceted crystal sheen + beveled edge rim
                    float rimBoost = dist > -5.0f ? 1.22f : Mathf.Lerp(0.84f, 1.08f, t);
                    float spec = Mathf.Exp(-Mathf.Pow((dx + radius * 0.28f) / (radius * 0.42f), 2f)
                                           - Mathf.Pow((dy - radius * 0.34f) / (radius * 0.36f), 2f)) * 0.18f;
                    float val = Mathf.Min(1f, rimBoost + spec);
                    pixels[y * size + x] = new Color(val, val, val, alpha);
                }
            }

            tex.SetPixels(pixels);
            tex.Apply(false, true);
            tex.hideFlags = HideFlags.DontUnloadUnusedAsset;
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
            float radius = half - 3f;

            for (int y = 0; y < size; y++)
            {
                float t = (float)y / (size - 1);
                for (int x = 0; x < size; x++)
                {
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

                    bool isBorder = distPx > -4.8f;
                    float innerFacet = Mathf.Exp(-Mathf.Pow((distPx + 10f) * 0.55f, 2f)) * 0.14f;
                    float v = (isBorder ? 1.22f : Mathf.Lerp(0.80f, 1.06f, t)) + innerFacet;
                    pixels[y * size + x] = new Color(Mathf.Min(1f, v), Mathf.Min(1f, v), Mathf.Min(1f, v), alpha);
                }
            }

            tex.SetPixels(pixels);
            tex.Apply(false, true);
            tex.hideFlags = HideFlags.DontUnloadUnusedAsset;
            return Sprite.Create(tex, new Rect(0, 0, size, size), new Vector2(0.5f, 0.5f), 100f);
        }

        private static Sprite BuildMedallionFrameSprite(string name, int size)
        {
            Texture2D tex = new Texture2D(size, size, TextureFormat.RGBA32, false)
            {
                name = name,
                filterMode = FilterMode.Bilinear,
                wrapMode = TextureWrapMode.Clamp
            };

            Color[] pixels = new Color[size * size];
            float half = (size - 1) * 0.5f;
            float outerR = half - 4f;
            float innerR = outerR - 10f;

            Color darkBronze = new Color(0.42f, 0.30f, 0.12f, 1f);
            Color brightGold = new Color(1.0f, 0.86f, 0.44f, 1f);

            for (int y = 0; y < size; y++)
            {
                float ty = (float)y / (size - 1);
                for (int x = 0; x < size; x++)
                {
                    float dx = x - half;
                    float dy = y - half;
                    float r = Mathf.Sqrt(dx * dx + dy * dy);

                    // Beveled metallic ring
                    float outerMask = Mathf.Clamp01(0.5f - (r - outerR));
                    float innerMask = Mathf.Clamp01(0.5f + (r - innerR));
                    float ringAlpha = outerMask * innerMask;

                    // Four cardinal diamond clasps on the bezel
                    float midR = (outerR + innerR) * 0.5f;
                    float claspN = Mathf.Abs(dx) + Mathf.Abs(dy - midR);
                    float claspS = Mathf.Abs(dx) + Mathf.Abs(dy + midR);
                    float claspE = Mathf.Abs(dx - midR) + Mathf.Abs(dy);
                    float claspW = Mathf.Abs(dx + midR) + Mathf.Abs(dy);
                    float minClasp = Mathf.Min(Mathf.Min(claspN, claspS), Mathf.Min(claspE, claspW));
                    float claspAlpha = Mathf.Clamp01((8.5f - minClasp) * 0.7f);

                    float alpha = Mathf.Clamp01(Mathf.Max(ringAlpha, claspAlpha));
                    if (alpha <= 0.001f)
                    {
                        pixels[y * size + x] = Color.clear;
                        continue;
                    }

                    float ringProfile = 1f - Mathf.Abs((r - midR) / ((outerR - innerR) * 0.5f));
                    float sheen = Mathf.Lerp(0.35f, 1.0f, Mathf.Clamp01(ringProfile)) * Mathf.Lerp(0.78f, 1.12f, ty);
                    Color c = Color.Lerp(darkBronze, brightGold, Mathf.Clamp01(sheen + claspAlpha * 0.5f));
                    c.a = alpha;
                    pixels[y * size + x] = c;
                }
            }

            tex.SetPixels(pixels);
            tex.Apply(false, true);
            tex.hideFlags = HideFlags.DontUnloadUnusedAsset;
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
            Color outerGold = new Color(0.92f, 0.74f, 0.32f, 1f);
            Color obsidianEdge = new Color(0.08f, 0.06f, 0.09f, 1f);
            Color crimsonTop = new Color(0.46f, 0.11f, 0.17f, 1f);
            Color crimsonBot = new Color(0.11f, 0.03f, 0.06f, 1f);
            Color runeGold = new Color(0.98f, 0.84f, 0.42f, 0.98f);

            float cx = (w - 1) * 0.5f;
            float cy = (h - 1) * 0.5f;

            for (int y = 0; y < h; y++)
            {
                float ty = (float)y / (h - 1);
                for (int x = 0; x < w; x++)
                {
                    float edge = Mathf.Min(Mathf.Min(x, w - 1 - x), Mathf.Min(y, h - 1 - y));
                    if (edge < 1.4f)
                    {
                        pixels[y * w + x] = Color.clear;
                        continue;
                    }

                    Color col = Color.Lerp(crimsonBot, crimsonTop, ty);
                    if (edge < 3.5f)
                        col = obsidianEdge;
                    else if (edge < 6.4f || (edge > 10.5f && edge < 12.8f))
                        col = outerGold;

                    float dx = x - cx;
                    float dy = y - cy;
                    float dist = Mathf.Sqrt(dx * dx + dy * dy);
                    if (Mathf.Abs(dist - 27f) < 2.1f || Mathf.Abs(dist - 14f) < 1.6f)
                        col = runeGold;
                    if (dist < 30f && (Mathf.Abs(dx) < 1.6f || Mathf.Abs(dy) < 1.6f))
                        col = runeGold;

                    pixels[y * w + x] = col;
                }
            }

            tex.SetPixels(pixels);
            tex.Apply(false, true);
            tex.hideFlags = HideFlags.DontUnloadUnusedAsset;
            return Sprite.Create(tex, new Rect(0, 0, w, h), new Vector2(0.5f, 0.5f), 100f);
        }
    }
}
