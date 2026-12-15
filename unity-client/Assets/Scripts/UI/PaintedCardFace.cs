using System.Collections.Generic;
using ArcaneTavern.Cards;
using UnityEngine;
using UnityEngine.UI;

namespace ArcaneTavern.UI
{
    // Geometry follows the web's 482 x 764 painted frames. Art is behind the transparent
    // aperture. Only the parchment and ribbon receive the mana wash, never the metal.
    internal sealed class PaintedCardFace
    {
        private readonly RawImage art, paper, ribbon;
        private readonly Image frame;
        private readonly Image manaGem;
        private readonly Text title, type, rules, attack, health, detail;
        internal readonly Text Cost;
        private readonly float artAspect;
        private static readonly Dictionary<string, Texture2D> Washes = new Dictionary<string, Texture2D>();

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

        internal static Texture2D Wash(EngineCardDefinition def)
        {
            var colors = def.colors;
            string left = colors != null && colors.Count > 0 ? colors[0] : def.color;
            string right = colors != null && colors.Count > 1 ? colors[1] : left;
            string key = left + "/" + right;
            if (Washes.TryGetValue(key, out var cached) && cached) return cached;
            const int n = 64;
            var tex = new Texture2D(n, n, TextureFormat.RGBA32, false)
            {
                name = "Mana wash " + key, wrapMode = TextureWrapMode.Clamp,
                hideFlags = HideFlags.HideAndDontSave
            };
            Color a = Ink(left), b = Ink(right);
            if (left != right)
            {
                if (left == "WHITE") a = Ink("GRAY");
                if (right == "WHITE") b = Ink("GRAY");
            }
            var pixels = new Color32[n*n];
            for (int y = 0; y < n; ++y)
            for (int x = 0; x < n; ++x)
            {
                float u = x / 63f, v = y / 63f;
                Color c = Color.Lerp(a, b, Mathf.SmoothStep(0, 1, u));
                float edge = Mathf.Abs(u - .5f) * 2;
                float shade = left == "WHITE" && right == left ? 1f : .62f + .34f*v - .12f*edge;
                pixels[y*n+x] = new Color(c.r*shade, c.g*shade, c.b*shade, .94f);
            }
            tex.SetPixels32(pixels);
            tex.Apply(false, true);
            Washes[key] = tex;
            return tex;
        }

        private static readonly Dictionary<string, Sprite> Gems = new Dictionary<string, Sprite>();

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
                name = "Mana gem " + key, wrapMode = TextureWrapMode.Clamp
            };
            Color a = Ink(left), b = Ink(right);
            var pixels = new Color32[n*n];
            for (int y = 0; y < n; ++y)
            for (int x = 0; x < n; ++x)
            {
                float u = (2*x+1f)/n-1, v = (2*y+1f)/n-1;
                float radius = Mathf.Sqrt(u*u+v*v);
                float facet = Mathf.Cos(8*Mathf.Atan2(v,u));
                float edge = radius*(1.04f-.04f*facet);
                Color hue = Color.Lerp(a,b,Mathf.SmoothStep(0,1,(u+.12f)/.24f));
                Color c = hue * (.38f+.36f*radius);
                if (edge > .61f) c = hue * (1.25f+.48f*facet+.28f*v);
                if (edge > .77f) c = new Color(.17f,.08f,.04f);
                if (edge > .81f) c = Color.Lerp(new Color(.54f,.28f,.08f),
                    new Color(1,.94f,.65f), Mathf.Clamp01(.47f+.34f*v-.2f*u+.3f*facet));
                if (edge > .94f) c = new Color(.18f,.09f,.04f);
                c.a = Mathf.Clamp01((1-edge)*45);
                pixels[y*n+x] = c;
            }
            tex.SetPixels32(pixels);
            tex.Apply(true,true);
            gem = Sprite.Create(tex,new Rect(0,0,n,n),new Vector2(.5f,.5f),100,0,SpriteMeshType.FullRect);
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
            T Layer<T>(string name, float x, float y, float w, float h) where T : Graphic
            {
                var go = new GameObject(name, typeof(RectTransform));
                var r = (RectTransform)go.transform;
                r.SetParent(panel, false);
                r.anchorMin = new Vector2(x, y);
                r.anchorMax = new Vector2(x+w, y+h);
                r.offsetMin = r.offsetMax = Vector2.zero;
                T g = go.AddComponent<T>();
                g.raycastTarget = false;
                return g;
            }
            Text Label(string name, float x, float y, float w, float h, int px, Color color)
            {
                var t = Layer<Text>(name, x, y, w, h);
                t.font = font;
                t.fontStyle = FontStyle.Bold;
                t.alignment = TextAnchor.MiddleCenter;
                t.color = color;
                t.resizeTextForBestFit = true;
                t.resizeTextMinSize = Mathf.Min(px, height < 320 ? 7 : 10);
                t.fontSize = t.resizeTextMaxSize = px;
                return t;
            }

            art = Layer<RawImage>("Artwork", .037f,.457f,.926f,.42f);
            artAspect = width * .926f / (height * .42f);
            frame = Layer<Image>("PaintedFrame",0,0,1,1);
            paper = Layer<RawImage>("ManaPaper", .068f,.143f,.864f,.25f);
            ribbon = Layer<RawImage>("ManaRibbon", .17f,.419f,.66f,.048f);
            Color ivory = new Color(1,.95f,.81f);
            title = Label("Title", .222f,.866f,.585f,.083f,Size(.055f,12,22),ivory);
            manaGem = Layer<Image>("ManaGem", .817f,.859f,.132f,.089f);
            manaGem.preserveAspect = true;
            Cost = Label("Mana", .831f,.872f,.104f,.061f,Size(.05f,11,23),Color.white);
            type = Label("TypeAndTribe", .156f,.413f,.688f,.061f,Size(.036f,10,17),ivory);
            rules = Label("Rules", .093f,.15f,.814f,.213f,Size(.043f,10,17),Color.white);
            rules.fontStyle = FontStyle.Normal;
            rules.horizontalOverflow = HorizontalWrapMode.Wrap;
            detail = Label("Detail",.105f,.328f,.79f,.061f,Size(.035f,9,15),ivory);
            attack = Label("Attack",.128f,.049f,.102f,.087f,Size(.050f,11,21),Color.white);
            health = Label("Health",.774f,.049f,.102f,.087f,Size(.050f,11,21),Color.white);
            foreach (var t in new[] {attack, health, Cost, type})
            {
                var rim = t.gameObject.AddComponent<Outline>();
                rim.effectColor = new Color(0,0,0,.78f);
                rim.effectDistance = new Vector2(1,-1);
            }
        }

        internal void ClearArt()
        {
            art.texture = null;
            art.transform.parent.gameObject.SetActive(false);
        }

        internal void Bind(EngineCardDefinition def, int? atk = null, int? hp = null, int? armor = null,
            List<string> keywords = null, Texture2D artwork = null, int? costOverride = null)
        {
            if (def == null) return;
            art.transform.parent.gameObject.SetActive(true);
            frame.sprite = StreamingCardCatalog.GetPaintedFrameSprite(def.rarity, def.IsCreature);
            frame.enabled = frame.sprite != null;
            art.texture = artwork != null ? artwork : StreamingCardCatalog.GetCardArtTexture(def.id);
            art.color = art.texture ? Color.white : def.GetAccentColor();
            float ratio = art.texture ? (float)art.texture.width / art.texture.height : 1;
            float w = Mathf.Min(1, artAspect / ratio), h = Mathf.Min(1, ratio / artAspect);
            art.uvRect = new Rect((1-w)/2, (1-h)/2, w, h);
            ribbon.texture = Wash(def);
            paper.texture = null;
            paper.color = Color.clear;
            ribbon.color = new Color(.48f,.48f,.48f,1);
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
            var tags = keywords ?? def.keywords;
            string info = tags == null ? "" : string.Join(" • ", tags);
            if (def.IsField && !string.IsNullOrEmpty(def.fieldBiome)) info = def.fieldBiome + " " + info;
            int shield = armor ?? def.baseArmor;
            if (shield > 0) info = ArcaneLocale.T("เกราะ ", "Armor ") + shield + "  " + info;
            detail.text = info.Trim();
            string text = ArcaneLocale.GetCardDescription(def);
            if (!string.IsNullOrEmpty(def.activatedAbility?.description))
                text += "\n" + ArcaneLocale.T("สกิล ", "Ability ") + def.activatedAbility.description;
            rules.text = text;
            rules.rectTransform.anchorMax = new Vector2(.907f, detail.text.Length == 0 ? .386f : .326f);
            rules.color = frame.enabled || def.color == "WHITE" ? new Color(.15f,.095f,.07f) : Color.white;
            detail.color = frame.enabled || def.color == "WHITE" ? new Color(.32f,.18f,.075f) : new Color(1,.92f,.68f);
        }
    }
}
