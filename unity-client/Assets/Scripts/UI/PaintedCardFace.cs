using System.Collections.Generic;
using ArcaneTavern.Cards;
using UnityEngine;
using UnityEngine.UI;

namespace ArcaneTavern.UI
{
    /// <summary>
    /// Hybrid Modular 6-Layer Card Face Architecture:
    /// 1. Layer_Artwork    — Artwork aperture (ready for Full-Art / animated shader)
    /// 2. Layer_Frame      — Painted metallic rarity frame + Foil/Tier overlay slot
    /// 3. Layer_TypeRibbon — True chamfered hexagonal mana ribbon (1-color or 2-color gradient, zero rectangular overhang)
    /// 4. Layer_Emblems    — Mana gem, Attack, Health emblems
    /// 5. Layer_GemTags    — Compact glossy rounded cut-gem keyword pills (English + icon)
    /// 6. Layer_Text       — Kanit title/type + IBM Plex Sans Thai rules
    /// </summary>
    internal sealed class PaintedCardFace
    {
        private readonly RawImage art;
        private readonly Image frame;
        private readonly Image foilOverlay;
        private readonly RawImage ribbon;
        private readonly Image manaGem;
        private readonly Text title, type, rules, attack, health;
        private readonly GameObject tagStripGo;
        private readonly TagPill[] tagPills;
        internal readonly Text Cost;
        internal bool HasLongRules { get; private set; }
        internal string FullRulesText { get; private set; } = "";
        private readonly float artAspect;

        private static readonly Dictionary<string, Texture2D> HexRibbons = new Dictionary<string, Texture2D>();
        private static readonly Dictionary<string, Sprite> Gems = new Dictionary<string, Sprite>();
        private static Sprite _cutGemPillSprite;
        private static Material _legendaryFoilMat;
        private static Material _epicFoilMat;

        internal static Material GetFoilMaterial(string rarity)
        {
            string r = (rarity ?? "").ToUpperInvariant();
            if (r == "LEGENDARY")
            {
                if (_legendaryFoilMat != null) return _legendaryFoilMat;
                Shader sh = Shader.Find("ArcaneTavern/CardFoilOverlay");
                if (sh == null) return null;
                _legendaryFoilMat = new Material(sh) { name = "CardFoil_Legendary", hideFlags = HideFlags.DontUnloadUnusedAsset };
                _legendaryFoilMat.SetColor("_Color", new Color(1.0f, 0.88f, 0.44f, 0.42f));
                _legendaryFoilMat.SetFloat("_PrismaticStrength", 0.72f);
                _legendaryFoilMat.SetFloat("_SweepSpeed", 0.72f);
                _legendaryFoilMat.SetFloat("_SweepWidth", 0.16f);
                _legendaryFoilMat.SetFloat("_SparkleStrength", 0.60f);
                _legendaryFoilMat.SetFloat("_EdgeFade", 0.055f);
                return _legendaryFoilMat;
            }
            if (r == "EPIC")
            {
                if (_epicFoilMat != null) return _epicFoilMat;
                Shader sh = Shader.Find("ArcaneTavern/CardFoilOverlay");
                if (sh == null) return null;
                _epicFoilMat = new Material(sh) { name = "CardFoil_Epic", hideFlags = HideFlags.DontUnloadUnusedAsset };
                _epicFoilMat.SetColor("_Color", new Color(0.80f, 0.56f, 1.0f, 0.28f));
                _epicFoilMat.SetFloat("_PrismaticStrength", 0.24f);
                _epicFoilMat.SetFloat("_SweepSpeed", 0.50f);
                _epicFoilMat.SetFloat("_SweepWidth", 0.19f);
                _epicFoilMat.SetFloat("_SparkleStrength", 0.14f);
                _epicFoilMat.SetFloat("_EdgeFade", 0.055f);
                return _epicFoilMat;
            }
            return null;
        }

        private sealed class TagPill
        {
            public GameObject Go;
            public Image Bg;
            public Text Label;
        }

        internal static bool TryGetKeywordBadgeStyle(string kw, out string label, out Color bg, out Color rim)
        {
            if (string.IsNullOrEmpty(kw))
            {
                label = null; bg = Color.clear; rim = Color.clear; return false;
            }
            switch (kw.ToUpperInvariant())
            {
                case "FLYING":
                    label = "✦ Flying"; bg = new Color(0.05f, 0.42f, 0.68f, 0.98f); rim = new Color(0.48f, 0.90f, 1.0f, 1f); return true;
                case "TITAN":
                    label = "Titan"; bg = new Color(.15f, .29f, .50f, .98f); rim = new Color(.64f, .87f, 1f, 1f); return true;
                case "REACH":
                    label = "▲ Reach"; bg = new Color(0.18f, 0.46f, 0.14f, 0.98f); rim = new Color(0.68f, 0.96f, 0.36f, 1f); return true;
                case "FIRST_STRIKE":
                    label = "⚡ First Strike"; bg = new Color(0.62f, 0.38f, 0.04f, 0.98f); rim = new Color(1.0f, 0.86f, 0.28f, 1f); return true;
                case "TRAMPLE":
                    label = "» Trample"; bg = new Color(0.12f, 0.46f, 0.22f, 0.98f); rim = new Color(0.46f, 0.96f, 0.56f, 1f); return true;
                case "DEATHTOUCH":
                    label = "☠ Deathtouch"; bg = new Color(0.10f, 0.38f, 0.18f, 0.98f); rim = new Color(0.42f, 0.98f, 0.54f, 1f); return true;
                case "LIFELINK":
                    label = "♥ Lifelink"; bg = new Color(0.62f, 0.10f, 0.32f, 0.98f); rim = new Color(1.0f, 0.54f, 0.74f, 1f); return true;
                case "VIGILANCE":
                    label = "★ Vigilance"; bg = new Color(0.12f, 0.30f, 0.68f, 0.98f); rim = new Color(0.58f, 0.82f, 1.0f, 1f); return true;
                case "ARMOR_PIERCE":
                    label = "⚔ Pierce"; bg = new Color(0.52f, 0.14f, 0.20f, 0.98f); rim = new Color(1.0f, 0.56f, 0.52f, 1f); return true;
                case "HASTE":
                    label = "» Haste"; bg = new Color(0.62f, 0.16f, 0.12f, 0.98f); rim = new Color(1.0f, 0.56f, 0.46f, 1f); return true;
                case "CHARGE":
                    label = "» Charge"; bg = new Color(0.70f, 0.20f, 0.10f, 0.98f); rim = new Color(1.0f, 0.68f, 0.42f, 1f); return true;
                case "WALL":
                    label = "■ Wall"; bg = new Color(0.24f, 0.30f, 0.40f, 0.98f); rim = new Color(0.74f, 0.82f, 0.94f, 1f); return true;
                case "UNTIRING":
                    label = "★ Untiring"; bg = new Color(0.06f, 0.40f, 0.54f, 0.98f); rim = new Color(0.46f, 0.92f, 1.0f, 1f); return true;
                case "UNTAPPABLE":
                    label = "★ Untappable"; bg = new Color(0.20f, 0.22f, 0.58f, 0.98f); rim = new Color(0.68f, 0.74f, 1.0f, 1f); return true;
                case "HEALING":
                    label = "✚ Healing"; bg = new Color(0.58f, 0.34f, 0.10f, 0.98f); rim = new Color(1.0f, 0.80f, 0.46f, 1f); return true;
                case "ETB":
                    label = "✦ ETB"; bg = new Color(0.38f, 0.16f, 0.66f, 0.98f); rim = new Color(0.80f, 0.70f, 1.0f, 1f); return true;
                case "FINAL_TRIGGER":
                    label = "✦ Final Trigger"; bg = new Color(0.46f, 0.12f, 0.62f, 0.98f); rim = new Color(0.92f, 0.56f, 1.0f, 1f); return true;
                case "INFLICT_BLEED":
                    label = "◆ Bleeding"; bg = new Color(0.44f, 0.08f, 0.18f, 0.98f); rim = new Color(0.98f, 0.46f, 0.58f, 1f); return true;
                case "INFLICT_POISON":
                    label = "☠ Poison"; bg = new Color(0.10f, 0.38f, 0.20f, 0.98f); rim = new Color(0.40f, 0.94f, 0.56f, 1f); return true;
                default:
                    label = kw.Replace('_', ' ');
                    bg = new Color(0.26f, 0.26f, 0.34f, 0.96f);
                    rim = new Color(0.76f, 0.76f, 0.86f, 1f);
                    return true;
            }
        }

        internal static string GetKeywordGlossarySummary(IReadOnlyList<string> keywords)
        {
            if (keywords == null || keywords.Count == 0) return string.Empty;
            var seen = new HashSet<string>(System.StringComparer.OrdinalIgnoreCase);
            var sb = new System.Text.StringBuilder(160);
            for (int i = 0; i < keywords.Count; i++)
            {
                string raw = keywords[i];
                if (string.IsNullOrEmpty(raw)) continue;
                string key = raw.ToUpperInvariant();
                if (!seen.Add(key)) continue;

                string line = key switch
                {
                    "FLYING" => ArcaneLocale.T("<color=#7BE3FF><b>• Flying:</b></color> บล็อกได้เฉพาะ Flying หรือ Reach", "<color=#7BE3FF><b>• Flying:</b></color> Can only be blocked by Flying or Reach"),
                    "REACH" => ArcaneLocale.T("<color=#B0F566><b>• Reach:</b></color> สามารถบล็อกครีเชอร์ที่มี Flying ได้", "<color=#B0F566><b>• Reach:</b></color> Can block creatures with Flying"),
                    "FIRST_STRIKE" => ArcaneLocale.T("<color=#FFD95C><b>• First Strike:</b></color> โจมตีก่อนครีเชอร์ปกติในคอมแบต", "<color=#FFD95C><b>• First Strike:</b></color> Deals combat damage before normal creatures"),
                    "TRAMPLE" => ArcaneLocale.T("<color=#78F596><b>• Trample:</b></color> ดาเมจเกินจากการฆ่าตัวบล็อกจะทะลุเข้าฮีโร่", "<color=#78F596><b>• Trample:</b></color> Excess combat damage hits the defending hero"),
                    "DEATHTOUCH" => ArcaneLocale.T("<color=#6FFFA0><b>• Deathtouch:</b></color> สร้างดาเมจ ≥ 1 สังหารครีเชอร์เป้าหมายทันที", "<color=#6FFFA0><b>• Deathtouch:</b></color> Any damage dealt destroys the damaged creature"),
                    "LIFELINK" => ArcaneLocale.T("<color=#FF8AB8><b>• Lifelink:</b></color> ฟื้นฟู HP ฮีโร่เท่ากับดาเมจที่ทำได้", "<color=#FF8AB8><b>• Lifelink:</b></color> Heals your hero equal to damage dealt"),
                    "VIGILANCE" => ArcaneLocale.T("<color=#94C9FF><b>• Vigilance:</b></color> โจมตีโดยไม่ติดสถานะ Tap (ยังใช้บล็อกต่อได้)", "<color=#94C9FF><b>• Vigilance:</b></color> Attacking does not tap this creature"),
                    "ARMOR_PIERCE" => ArcaneLocale.T("<color=#FF9088><b>• Pierce:</b></color> ดาเมจทะลุข้ามเกราะของเป้าหมาย", "<color=#FF9088><b>• Pierce:</b></color> Damage ignores target Armor"),
                    "HASTE" => ArcaneLocale.T("<color=#FF8C7A><b>• Haste:</b></color> โจมตีหรือใช้สกิลได้ทันทีในเทิร์นที่ลงสนาม", "<color=#FF8C7A><b>• Haste:</b></color> Can attack immediately on the turn it enters"),
                    "CHARGE" => ArcaneLocale.T("<color=#FFAD6E><b>• Charge:</b></color> เข้าสนามพร้อมโจมตีทันที", "<color=#FFAD6E><b>• Charge:</b></color> Ready to attack immediately on summon"),
                    "WALL" => ArcaneLocale.T("<color=#BDCEF2><b>• Wall:</b></color> โจมตีไม่ได้ แต่ใช้ตั้งรับบล็อกได้", "<color=#BDCEF2><b>• Wall:</b></color> Cannot attack, blocks normally"),
                    "UNTIRING" => ArcaneLocale.T("<color=#75EBFF><b>• Untiring:</b></color> ไม่เหนื่อยล้าหลังจบการต่อสู้", "<color=#75EBFF><b>• Untiring:</b></color> Does not tap or exhaust after combat"),
                    "UNTAPPABLE" => ArcaneLocale.T("<color=#ADBAFF><b>• Untappable:</b></color> ไม่ถูกบังคับ Tap จากเอฟเฟคศัตรู", "<color=#ADBAFF><b>• Untappable:</b></color> Cannot be tapped by enemy effects"),
                    "HEALING" => ArcaneLocale.T("<color=#FFD175><b>• Healing:</b></color> ฟื้นฟูพลังชีวิตเมื่อลงสนามหรือจบเทิร์น", "<color=#FFD175><b>• Healing:</b></color> Restores health via trigger"),
                    "ETB" => ArcaneLocale.T("<color=#CBB3FF><b>• ETB:</b></color> ทำงานทันทีเมื่อลงสนาม", "<color=#CBB3FF><b>• ETB:</b></color> Triggers when entering the battlefield"),
                    "FINAL_TRIGGER" => ArcaneLocale.T("<color=#EA94FF><b>• Final Trigger:</b></color> ทำงานเมื่อครีเชอร์ตายลงสุสาน", "<color=#EA94FF><b>• Final Trigger:</b></color> Triggers when destroyed and sent to graveyard"),
                    "INFLICT_BLEED" => ArcaneLocale.T("<color=#FF7596><b>• Bleeding:</b></color> ติดสถานะเลือดไหล ลดเลือดต่อเนื่อง", "<color=#FF7596><b>• Bleeding:</b></color> Inflicts Bleeding stacks on hit"),
                    "INFLICT_POISON" => ArcaneLocale.T("<color=#66F090><b>• Poison:</b></color> สะสมพิษ ครบกำหนดสังหารครีเชอร์", "<color=#66F090><b>• Poison:</b></color> Inflicts Poison stacks on hit"),
                    _ => null
                };

                if (string.IsNullOrEmpty(line)) continue;
                if (sb.Length > 0) sb.Append('\n');
                sb.Append(line);
            }
            return sb.ToString();
        }

        private static float SmoothRange(float edge0, float edge1, float x)
        {
            float t = Mathf.Clamp01((x - edge0) / (edge1 - edge0));
            return t * t * (3f - 2f * t);
        }

        /// <summary>
        /// Procedural 9-slice glossy rounded-bevel gem pill sprite (compact rounded capsule with
        /// crisp luminous highlight rim and soft top specular sheen — scales cleanly at any pill height).
        /// </summary>
        internal static Sprite GetCutGemPillSprite()
        {
            if (_cutGemPillSprite != null) return _cutGemPillSprite;

            const int w = 64;
            const int h = 28;
            var tex = new Texture2D(w, h, TextureFormat.RGBA32, false)
            {
                name = "Card_GlossyGemPill",
                wrapMode = TextureWrapMode.Clamp,
                filterMode = FilterMode.Bilinear,
                hideFlags = HideFlags.DontUnloadUnusedAsset
            };

            var pixels = new Color32[w * h];
            float halfW = w * 0.5f;
            float halfH = h * 0.5f;
            float radius = 8.5f;
            float boxW = halfW - 1.5f - radius;
            float boxH = halfH - 1.5f - radius;

            for (int y = 0; y < h; y++)
            {
                float dy = (y + 0.5f) - halfH;
                float vNorm = (y + 0.5f) / h;

                for (int x = 0; x < w; x++)
                {
                    float dx = (x + 0.5f) - halfW;
                    float px = Mathf.Abs(dx) - boxW;
                    float py = Mathf.Abs(dy) - boxH;
                    float ox = Mathf.Max(px, 0f);
                    float oy = Mathf.Max(py, 0f);
                    float sdf = Mathf.Sqrt(ox * ox + oy * oy) + Mathf.Min(Mathf.Max(px, py), 0f) - radius;

                    float alpha = Mathf.Clamp01(0.5f - sdf * 1.25f);
                    if (alpha <= 0.002f)
                    {
                        pixels[y * w + x] = new Color32(0, 0, 0, 0);
                        continue;
                    }

                    float innerDist = -sdf;
                    // Rich glossy gem fill: subtle top specular sheen + brighter jewel rim
                    float bodyShade = Mathf.Lerp(0.76f, 1.04f, SmoothRange(0.08f, 0.92f, vNorm));
                    float sheen = SmoothRange(0.52f, 0.88f, vNorm) * 0.22f;
                    float rimMask = SmoothRange(0.0f, 1.4f, innerDist) * (1f - SmoothRange(1.8f, 3.4f, innerDist));
                    float lum = Mathf.Clamp01(bodyShade + sheen + rimMask * 0.36f);
                    float highlightBlend = Mathf.Clamp01(sheen * 0.50f + rimMask * 0.60f);
                    float c = Mathf.Lerp(lum, 1.0f, highlightBlend);
                    pixels[y * w + x] = new Color(c, c, c, alpha);
                }
            }

            tex.SetPixels32(pixels);
            tex.Apply(false, true);
            _cutGemPillSprite = Sprite.Create(
                tex,
                new Rect(0, 0, w, h),
                new Vector2(0.5f, 0.5f),
                100f,
                0,
                SpriteMeshType.FullRect,
                new Vector4(10f, 8f, 10f, 8f));
            _cutGemPillSprite.hideFlags = HideFlags.DontUnloadUnusedAsset;
            return _cutGemPillSprite;
        }

        private static Color Ink(string key)
        {
            return key switch
            {
                "RED" => new Color32(151, 31, 31, 255),
                "BLUE" => new Color32(15, 76, 144, 255),
                "GREEN" => new Color32(14, 102, 61, 255),
                "BLACK" => new Color32(81, 34, 117, 255),
                "GRAY" => new Color32(69, 82, 104, 255),
                "YELLOW" => new Color32(160, 102, 12, 255),
                "WHITE" => new Color32(239, 233, 216, 255),
                _ => new Color32(89, 70, 55, 255)
            };
        }

        /// <summary>
        /// True chamfered hexagonal mana ribbon texture (45-degree angled left/right ends,
        /// subtle inner bevel + top sheen, 1-color or 2-color mana gradient) that seats cleanly
        /// inside the painted metallic bezel with zero rectangular corner overhang.
        /// </summary>
        internal static Texture2D Wash(EngineCardDefinition def)
        {
            var colors = def.colors;
            string left = colors != null && colors.Count > 0 ? colors[0] : def.color;
            string right = colors != null && colors.Count > 1 ? colors[1] : left;
            string key = "hex_" + left + "/" + right;
            if (HexRibbons.TryGetValue(key, out var cached) && cached) return cached;

            const int w = 256;
            const int h = 40;
            var tex = new Texture2D(w, h, TextureFormat.RGBA32, false)
            {
                name = "HexRibbon " + key,
                wrapMode = TextureWrapMode.Clamp,
                filterMode = FilterMode.Bilinear,
                hideFlags = HideFlags.HideAndDontSave
            };

            Color a = Ink(left), b = Ink(right);
            if (left != right)
            {
                if (left == "WHITE") a = Ink("GRAY");
                if (right == "WHITE") b = Ink("GRAY");
            }
            bool isMonoWhite = left == "WHITE" && right == left;

            var pixels = new Color32[w * h];
            float halfW = w * 0.5f;
            float halfH = h * 0.5f;
            float maxX = halfW - 1.5f;
            float maxY = halfH - 1.5f;
            float chamfer = maxY * 0.96f; // crisp 45-degree hexagonal ends

            for (int y = 0; y < h; ++y)
            {
                float v = (y + 0.5f) / h;
                float ay = Mathf.Abs((y + 0.5f) - halfH);

                for (int x = 0; x < w; ++x)
                {
                    float u = (x + 0.5f) / w;
                    float ax = Mathf.Abs((x + 0.5f) - halfW);

                    // Signed distance to chamfered hexagon
                    float dX = ax - maxX;
                    float dY = ay - maxY;
                    float dDiag = ((ax - (maxX - chamfer)) + ay) * 0.70710678f - chamfer * 0.70710678f;
                    float sdf = Mathf.Max(Mathf.Max(dX, dY), dDiag);

                    float alpha = Mathf.Clamp01(0.5f - sdf * 1.35f);
                    if (alpha <= 0.002f)
                    {
                        pixels[y * w + x] = new Color32(0, 0, 0, 0);
                        continue;
                    }

                    Color c = Color.Lerp(a, b, SmoothRange(0.18f, 0.82f, u));
                    float centerFactor = 1f - Mathf.Abs(u - 0.5f) * 2f;
                    float shade = isMonoWhite
                        ? Mathf.Lerp(0.76f, 0.96f, v)
                        : (0.48f + 0.30f * v + 0.14f * centerFactor);

                    // Subtle top satin sheen & recessed inner edge shadow
                    float innerDist = -sdf;
                    float edgeShadow = SmoothRange(0f, 3.2f, innerDist);
                    float topSheen = SmoothRange(0.55f, 0.92f, v) * 0.10f * edgeShadow;
                    float hairlineRim = SmoothRange(0.4f, 1.8f, innerDist) * (1f - SmoothRange(1.8f, 3.4f, innerDist)) * 0.20f;

                    float r = Mathf.Clamp01(c.r * shade * Mathf.Lerp(0.62f, 1f, edgeShadow) + topSheen + hairlineRim);
                    float g = Mathf.Clamp01(c.g * shade * Mathf.Lerp(0.62f, 1f, edgeShadow) + topSheen + hairlineRim);
                    float bl = Mathf.Clamp01(c.b * shade * Mathf.Lerp(0.62f, 1f, edgeShadow) + topSheen + hairlineRim);

                    pixels[y * w + x] = new Color(r, g, bl, alpha * 0.97f);
                }
            }

            tex.SetPixels32(pixels);
            tex.Apply(false, true);
            HexRibbons[key] = tex;
            return tex;
        }

        internal static Sprite ManaGem(EngineCardDefinition def)
        {
            var colors = def?.colors;
            string left = colors != null && colors.Count > 0 ? colors[0] : def?.color ?? "BLUE";
            string right = colors != null && colors.Count > 1 ? colors[1] : left;
            string key = left + "/" + right;
            if (Gems.TryGetValue(key, out var gem) && gem) return gem;

            const int n = 96;
            var tex = new Texture2D(n, n, TextureFormat.RGBA32, true)
            {
                name = "Mana gem " + key,
                wrapMode = TextureWrapMode.Clamp
            };
            Color a = Ink(left), b = Ink(right);
            var pixels = new Color32[n * n];
            for (int y = 0; y < n; ++y)
            for (int x = 0; x < n; ++x)
            {
                float u = (2 * x + 1f) / n - 1, v = (2 * y + 1f) / n - 1;
                float radius = Mathf.Sqrt(u * u + v * v);
                float facet = Mathf.Cos(8 * Mathf.Atan2(v, u));
                float edge = radius * (1.04f - .04f * facet);
                Color hue = Color.Lerp(a, b, Mathf.SmoothStep(0, 1, (u + .12f) / .24f));
                Color c = hue * (.38f + .36f * radius);
                if (edge > .61f) c = hue * (1.25f + .48f * facet + .28f * v);
                if (edge > .77f) c = new Color(.17f, .08f, .04f);
                if (edge > .81f) c = Color.Lerp(new Color(.54f, .28f, .08f),
                    new Color(1, .94f, .65f), Mathf.Clamp01(.47f + .34f * v - .2f * u + .3f * facet));
                if (edge > .94f) c = new Color(.18f, .09f, .04f);
                c.a = Mathf.Clamp01((1 - edge) * 45);
                pixels[y * n + x] = c;
            }
            tex.SetPixels32(pixels);
            tex.Apply(true, true);
            gem = Sprite.Create(tex, new Rect(0, 0, n, n), new Vector2(.5f, .5f), 100, 0, SpriteMeshType.FullRect);
            Gems[key] = gem;
            return gem;
        }

        internal static string TypeLine(EngineCardDefinition def)
        {
            if (!def.IsCreature) return def.type;
            return string.IsNullOrWhiteSpace(def.tribe) ? "Creature" : "Creature • " + def.tribe;
        }

        internal PaintedCardFace(RectTransform root, Font font)
        {
            float height = Mathf.Max(1, root.rect.height);
            float width = Mathf.Max(1, root.rect.width);
            float scale = Mathf.Min(width / 482f, height / 764f);
            width = scale * 482f;
            height = scale * 764f;

            var holder = new GameObject("CardFace", typeof(RectTransform));
            var panel = (RectTransform)holder.transform;
            panel.SetParent(root, false);
            panel.sizeDelta = new Vector2(width, height);
            holder.SetActive(false);

            int Size(float fraction, int min, int max) =>
                Mathf.Clamp(Mathf.RoundToInt(height * fraction), min, max);

            RectTransform MakeLayerGroup(string groupName)
            {
                var go = new GameObject(groupName, typeof(RectTransform));
                var r = (RectTransform)go.transform;
                r.SetParent(panel, false);
                r.anchorMin = Vector2.zero;
                r.anchorMax = Vector2.one;
                r.offsetMin = r.offsetMax = Vector2.zero;
                return r;
            }

            T Layer<T>(Transform parent, string name, float x, float y, float w, float h) where T : Graphic
            {
                var go = new GameObject(name, typeof(RectTransform));
                var r = (RectTransform)go.transform;
                r.SetParent(parent, false);
                r.anchorMin = new Vector2(x, y);
                r.anchorMax = new Vector2(x + w, y + h);
                r.offsetMin = r.offsetMax = Vector2.zero;
                T g = go.AddComponent<T>();
                g.raycastTarget = false;
                return g;
            }

            Font titleFont = ArenaFontProvider.GetTitleFont();
            Font bodyFont = font != null ? font : ArenaFontProvider.GetFont();

            Text Label(Transform parent, string name, float x, float y, float w, float h, int px, Color color, Font useFont, int minPx)
            {
                var t = Layer<Text>(parent, name, x, y, w, h);
                t.font = useFont;
                t.fontStyle = FontStyle.Bold;
                t.alignment = TextAnchor.MiddleCenter;
                t.color = color;
                t.resizeTextForBestFit = true;
                t.resizeTextMinSize = Mathf.Min(px, minPx);
                t.fontSize = t.resizeTextMaxSize = px;
                t.verticalOverflow = VerticalWrapMode.Truncate;
                return t;
            }

            // 1. Artwork Layer
            RectTransform artLayer = MakeLayerGroup("Layer_Artwork");
            art = Layer<RawImage>(artLayer, "Artwork", .037f, .457f, .926f, .42f);
            artAspect = width * .926f / (height * .42f);

            // 2. Metallic Frame & Future Foil/Tier Upgrade Layer
            RectTransform frameLayer = MakeLayerGroup("Layer_Frame");
            frame = Layer<Image>(frameLayer, "PaintedFrame", 0, 0, 1, 1);
            foilOverlay = Layer<Image>(frameLayer, "FoilUpgradeSlot", 0, 0, 1, 1);
            foilOverlay.color = Color.clear;
            foilOverlay.enabled = false;

            // 3. True Chamfered Hexagonal Type Ribbon Layer (seats inside painted bezel cleanly)
            RectTransform ribbonLayer = MakeLayerGroup("Layer_TypeRibbon");
            ribbon = Layer<RawImage>(ribbonLayer, "HexManaRibbon", .178f, .421f, .644f, .045f);

            // 4. Emblems Layer (Mana Gem, Cost, Attack, Health)
            RectTransform emblemLayer = MakeLayerGroup("Layer_Emblems");
            manaGem = Layer<Image>(emblemLayer, "ManaGem", .817f, .859f, .132f, .089f);
            manaGem.preserveAspect = true;
            Cost = Label(emblemLayer, "Mana", .831f, .872f, .104f, .061f, Size(.048f, 10, 22), Color.white, titleFont, 9);
            attack = Label(emblemLayer, "Attack", .128f, .049f, .102f, .087f, Size(.048f, 10, 20), Color.white, titleFont, 9);
            health = Label(emblemLayer, "Health", .812f, .049f, .102f, .087f, Size(.048f, 10, 20), Color.white, titleFont, 9);

            // 5. Compact Glossy Gem Keyword Tags Layer
            RectTransform tagLayer = MakeLayerGroup("Layer_GemTags");
            tagStripGo = new GameObject("GemTagStrip", typeof(RectTransform));
            var stripRect = (RectTransform)tagStripGo.transform;
            stripRect.SetParent(tagLayer, false);
            stripRect.anchorMin = new Vector2(.088f, .322f);
            stripRect.anchorMax = new Vector2(.912f, .386f);
            stripRect.offsetMin = stripRect.offsetMax = Vector2.zero;
            var hlg = tagStripGo.AddComponent<HorizontalLayoutGroup>();
            hlg.childAlignment = TextAnchor.MiddleCenter;
            hlg.spacing = Mathf.Max(3f, width * 0.018f);
            hlg.padding = new RectOffset(2, 2, 1, 1);
            hlg.childControlWidth = true;
            hlg.childControlHeight = true;
            hlg.childForceExpandWidth = false;
            hlg.childForceExpandHeight = false;

            Sprite gemPillSprite = GetCutGemPillSprite();
            int pillFontPx = Size(.028f, 8, 12);
            float pillHeight = Mathf.Max(14f, height * 0.052f);
            int padH = Mathf.Clamp(Mathf.RoundToInt(width * 0.036f), 6, 11);
            tagPills = new TagPill[4];
            for (int i = 0; i < tagPills.Length; i++)
            {
                var pGo = new GameObject($"GemTag_{i}", typeof(RectTransform));
                pGo.transform.SetParent(stripRect, false);
                var bg = pGo.AddComponent<Image>();
                bg.sprite = gemPillSprite;
                bg.type = Image.Type.Sliced;
                bg.raycastTarget = false;

                var pLe = pGo.AddComponent<LayoutElement>();
                pLe.preferredHeight = pillHeight;
                pLe.minHeight = pillHeight;

                var pillShadow = pGo.AddComponent<Shadow>();
                pillShadow.effectColor = new Color(0f, 0f, 0f, 0.36f);
                pillShadow.effectDistance = new Vector2(0f, -1.0f);

                var pLayout = pGo.AddComponent<HorizontalLayoutGroup>();
                pLayout.childAlignment = TextAnchor.MiddleCenter;
                pLayout.padding = new RectOffset(padH, padH, 0, 0);
                pLayout.childControlWidth = true;
                pLayout.childControlHeight = true;
                pLayout.childForceExpandWidth = false;
                pLayout.childForceExpandHeight = true;

                var csf = pGo.AddComponent<ContentSizeFitter>();
                csf.horizontalFit = ContentSizeFitter.FitMode.PreferredSize;
                csf.verticalFit = ContentSizeFitter.FitMode.Unconstrained;

                var lblGo = new GameObject("Text", typeof(RectTransform));
                lblGo.transform.SetParent(pGo.transform, false);
                var lbl = lblGo.AddComponent<Text>();
                lbl.font = titleFont;
                lbl.fontStyle = FontStyle.Bold;
                lbl.alignment = TextAnchor.MiddleCenter;
                lbl.color = Color.white;
                lbl.raycastTarget = false;
                lbl.resizeTextForBestFit = false;
                lbl.fontSize = pillFontPx;
                lbl.horizontalOverflow = HorizontalWrapMode.Overflow;
                lbl.verticalOverflow = VerticalWrapMode.Overflow;
                var textShadow = lblGo.AddComponent<Shadow>();
                textShadow.effectColor = new Color(0f, 0f, 0f, 0.78f);
                textShadow.effectDistance = new Vector2(0.8f, -0.8f);

                pGo.SetActive(false);
                tagPills[i] = new TagPill { Go = pGo, Bg = bg, Label = lbl };
            }

            // 6. Typography Layer (Title, Type, Rules)
            RectTransform textLayer = MakeLayerGroup("Layer_Text");
            Color ivory = new Color(1, .95f, .81f);
            int smallMin = height < 240 ? 6 : 8;
            title = Label(textLayer, "Title", .218f, .864f, .592f, .086f, Size(.044f, 9, 17), ivory, titleFont, smallMin);
            title.lineSpacing = 0.88f;
            title.horizontalOverflow = HorizontalWrapMode.Wrap;
            type = Label(textLayer, "TypeAndTribe", .188f, .418f, .624f, .051f, Size(.031f, 8, 14), ivory, titleFont, smallMin);
            rules = Label(textLayer, "Rules", .090f, .148f, .820f, .218f, Size(.035f, 8, 14), Color.white, bodyFont, smallMin);
            rules.fontStyle = FontStyle.Normal;
            rules.lineSpacing = 0.94f;
            rules.horizontalOverflow = HorizontalWrapMode.Wrap;

            foreach (var t in new[] { attack, health, Cost, type })
            {
                var rim = t.gameObject.AddComponent<Outline>();
                rim.effectColor = new Color(0, 0, 0, .78f);
                rim.effectDistance = new Vector2(1, -1);
            }
        }

        internal void EmphasizeOpeningCost(bool inHand = false)
        {
            // The next card covers the right edge of a tight fan. Mulligan cards
            // are separate and keep their original top-right gem.
            foreach (var badge in new[] { manaGem.rectTransform, Cost.rectTransform })
            {
                badge.SetParent(badge.parent.parent, false);
                badge.anchorMin = badge.anchorMax = inHand ? Vector2.up : Vector2.one;
                badge.pivot = new Vector2(.5f, .5f);
                badge.anchoredPosition = inHand ? new Vector2(17, -17) : new Vector2(-17, -17);
                badge.sizeDelta = (badge == Cost.rectTransform ? new Vector2(30, 28) : new Vector2(36, 36))
                    * (inHand ? 1.2f : 1f);
                badge.GetComponent<Graphic>().raycastTarget = false;
            }
            Cost.resizeTextForBestFit = true;
            Cost.resizeTextMinSize = 10;
            Cost.resizeTextMaxSize = Cost.fontSize = inHand ? 23 : 18;
            Cost.horizontalOverflow = HorizontalWrapMode.Wrap;
            Cost.verticalOverflow = VerticalWrapMode.Overflow;
        }

        /// <summary>Future upgrade hook for Foil / Holo / Alternate Tier overlays.</summary>
        internal void SetFoilOverlay(Sprite overlaySprite, Color tint)
        {
            if (foilOverlay == null) return;
            foilOverlay.sprite = overlaySprite;
            foilOverlay.color = tint;
            foilOverlay.enabled = overlaySprite != null && tint.a > 0.001f;
        }

        internal void ClearArt()
        {
            art.texture = null;
            art.transform.parent.parent.gameObject.SetActive(false);
            HasLongRules = false;
            FullRulesText = "";
        }

        internal void Bind(EngineCardDefinition def, int? atk = null, int? hp = null, int? armor = null,
            List<string> keywords = null, Texture2D artwork = null, int? costOverride = null)
        {
            if (def == null) return;
            art.transform.parent.parent.gameObject.SetActive(true);
            frame.sprite = StreamingCardCatalog.GetPaintedFrameSprite(def.rarity, def.IsCreature);
            frame.enabled = frame.sprite != null;
            Material foilMat = GetFoilMaterial(def.rarity);
            if (foilOverlay != null)
            {
                foilOverlay.material = foilMat;
                foilOverlay.color = foilMat != null ? Color.white : Color.clear;
                foilOverlay.enabled = foilMat != null;
            }
            art.texture = artwork != null ? artwork : StreamingCardCatalog.GetCardArtTexture(def.id);
            art.color = art.texture ? Color.white : def.GetAccentColor();
            float ratio = art.texture ? (float)art.texture.width / art.texture.height : 1;
            float w = Mathf.Min(1, artAspect / ratio), h = Mathf.Min(1, ratio / artAspect);
            art.uvRect = new Rect((1 - w) / 2, (1 - h) / 2, w, h);

            ribbon.texture = Wash(def);
            ribbon.color = Color.white;

            title.text = ArcaneLocale.GetCardName(def);
            manaGem.sprite = ManaGem(def);
            int shownCost = costOverride ?? def.cost;
            Cost.text = shownCost.ToString();
            if (costOverride.HasValue && costOverride.Value < def.cost)
                Cost.color = new Color(0.42f, 1.0f, 0.56f, 1f);
            else if (costOverride.HasValue && costOverride.Value > def.cost)
                Cost.color = new Color(1.0f, 0.48f, 0.42f, 1f);
            else
                Cost.color = Color.white;

            type.text = TypeLine(def);
            attack.text = def.IsCreature ? (atk ?? def.attack).ToString() : "";
            health.text = def.IsCreature ? (hp ?? def.health).ToString() : "";

            // Populate compact glossy cut-gem keyword / armor / biome pills
            int pillIdx = 0;
            int shield = armor ?? def.baseArmor;
            if (shield > 0 && pillIdx < tagPills.Length)
            {
                ApplyTagPill(tagPills[pillIdx++],
                    $"■ ARMOR {shield}",
                    new Color(0.16f, 0.34f, 0.58f, 0.98f));
            }
            if (def.IsField && !string.IsNullOrEmpty(def.fieldBiome) && pillIdx < tagPills.Length)
            {
                ApplyTagPill(tagPills[pillIdx++],
                    $"◈ {def.fieldBiome.ToUpperInvariant()}",
                    new Color(0.12f, 0.42f, 0.40f, 0.98f));
            }
            var tags = keywords ?? def.keywords;
            if (tags != null)
            {
                for (int i = 0; i < tags.Count && pillIdx < tagPills.Length; i++)
                {
                    if (TryGetKeywordBadgeStyle(tags[i], out string lbl, out Color bg, out _))
                        ApplyTagPill(tagPills[pillIdx++], lbl, bg);
                }
            }
            for (int i = pillIdx; i < tagPills.Length; i++)
                tagPills[i].Go.SetActive(false);
            tagStripGo.SetActive(pillIdx > 0);
            if (pillIdx > 0)
                LayoutRebuilder.ForceRebuildLayoutImmediate((RectTransform)tagStripGo.transform);

            string text = ArcaneLocale.GetCardDescription(def) ?? "";
            if (!string.IsNullOrEmpty(def.activatedAbility?.description))
                text = string.IsNullOrEmpty(text)
                    ? ArcaneLocale.T("สกิล: ", "Ability: ") + def.activatedAbility.description
                    : text + "\n" + ArcaneLocale.T("สกิล: ", "Ability: ") + def.activatedAbility.description;
            FullRulesText = text.Trim();
            HasLongRules = FullRulesText.Length > 74 || (FullRulesText.Contains("\n") && FullRulesText.Length > 52);
            rules.text = FullRulesText;
            rules.rectTransform.anchorMax = new Vector2(.910f, pillIdx == 0 ? .386f : .328f);
            rules.color = frame.enabled || def.color == "WHITE" ? new Color(.15f, .095f, .07f) : Color.white;
        }

        private static void ApplyTagPill(TagPill pill, string label, Color bg)
        {
            pill.Go.SetActive(true);
            pill.Bg.color = bg;
            pill.Label.text = label;
        }
    }
}
