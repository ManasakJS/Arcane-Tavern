using System.Collections.Generic;
using UnityEngine;
using UnityEngine.UI;

namespace ArcaneTavern.UI
{
    // Only mounted on LobbyScreenRoot. Match canvases use the original UiFactory visuals.
    public sealed class LobbyHudSkin : MonoBehaviour
    {
        private readonly List<Sprite> owned = new List<Sprite>();
        private RectTransform root, canvasRect, compass, homePanel;
        private Vector2 lastSize;
        private Sprite resting, selected;
        private readonly Dictionary<Image, Image> runes = new Dictionary<Image, Image>();
        private CanvasGroup entering;
        private float elapsed;

        private static readonly HashSet<string> Frames = new HashSet<string>
        {
            "LobbyTopHeader", "HomeLeftPanel", "OnlinePvpCard", "VsAiCard", "ActiveDeckBanner",
            "ExitCard", "PvpSubModalCard", "DecksLeftColumn", "DecksCenterColumn", "DecksRightColumn",
            "CollectionMainPanel", "CollectionPreviewPanel", "SettingsPanelWrap",
            "AudioVisualSettingsCard", "GameplaySettingsCard", "BuilderTopBar",
            "BuilderCardPickerPanel", "BuilderDraftPanel", "DeckCodeModalCard",
            "PackShopTopBar", "PackRevealCard", "AuthModalCard", "PveTopBar",
            "PveChaptersPanel", "PveStagesPanel", "PveDetailPanel"
        };

        // Atlas coordinates are measured from the top left at twice the canvas resolution.
        private Sprite Slice(Texture2D atlas, int x, int y, int w, int h, int border = 0)
        {
            var sprite = Sprite.Create(atlas, new Rect(x, atlas.height - y - h, w, h),
                new Vector2(.5f, .5f), 200f, 0, SpriteMeshType.FullRect, Vector4.one * border);
            owned.Add(sprite);
            return sprite;
        }

        private static RectTransform Ornament(Transform parent, Sprite art, Vector2 anchor,
            float x, float y, float w, float h)
        {
            var go = new GameObject("ObservatoryArt", typeof(RectTransform), typeof(CanvasRenderer), typeof(Image));
            var image = go.GetComponent<Image>();
            image.raycastTarget = false;
            image.sprite = art;
            var r = image.rectTransform;
            r.SetParent(parent, false);
            r.anchorMin = r.anchorMax = anchor;
            r.sizeDelta = new Vector2(w, h);
            r.anchoredPosition = new Vector2(x, y);
            return r;
        }

        internal void Install(Button[] tabs)
        {
            root = (RectTransform)transform;
            canvasRect = root.parent as RectTransform;
            homePanel = root.Find("LobbyContentRegion/LobbyPage_home/HomeLeftPanel") as RectTransform;
            Fit();
            Texture2D atlas = Resources.Load<Texture2D>("ObservatoryHud");
            if (!atlas) return;
            Sprite frame = Slice(atlas, 0, 0, 256, 256, 52);
            Sprite gold = Slice(atlas, 256, 0, 256, 128, 28);
            selected = Slice(atlas, 256, 128, 256, 128, 28);
            resting = Slice(atlas, 512, 0, 256, 128, 28);
            Sprite trim = Slice(atlas, 512, 128, 256, 128, 28);
            Sprite seal = Slice(atlas, 768, 0, 256, 256);
            Sprite line = Slice(atlas, 0, 384, 1024, 128);
            var left = new Vector2(0f, .5f);
            var top = new Vector2(.5f, 1f);
            foreach (Image img in GetComponentsInChildren<Image>(true))
            {
                string id = img.name;
                bool pack = id.StartsWith("PackCard_", System.StringComparison.Ordinal);
                bool guide = id.StartsWith("HowToCard_", System.StringComparison.Ordinal);
                if (!Frames.Contains(id) && !pack && !guide) continue;
                // One translucent base. Avoid compounding opacity under the three inset cards.
                bool inset = id == "OnlinePvpCard" || id == "VsAiCard" || id == "ActiveDeckBanner";
                bool glass = id == "HomeLeftPanel" || id == "LobbyTopHeader";
                img.sprite = inset ? trim : frame;
                img.type = Image.Type.Sliced;
                img.fillCenter = !glass && !inset;
                img.color = new Color(1f, 1f, 1f, glass || inset ? 1f : .97f);
                if (glass)
                {
                    // Keep the ornate outer rim, but narrow the solid navy band around the glass.
                    img.pixelsPerUnitMultiplier = 2f;
                    float border = frame.border.x / (img.pixelsPerUnit * img.pixelsPerUnitMultiplier);
                    var pane = Ornament(img.transform, null, Vector2.zero, 0, 0, 0, 0);
                    pane.name = id == "HomeLeftPanel" ? "LeftGlass" : "HeaderGlass";
                    pane.anchorMax = Vector2.one;
                    pane.offsetMin = Vector2.one * border;
                    pane.offsetMax = -pane.offsetMin;
                    pane.SetAsFirstSibling();
                    pane.GetComponent<Image>().color = new Color(.035f, .065f, .135f, .80f);
                    foreach (var label in img.GetComponentsInChildren<Text>(true))
                    {
                        var color = label.color;
                        color.a = 1f;
                        label.color = color;
                    }
                }
                if (img.TryGetComponent<Outline>(out var rim)) rim.enabled = false;
                if (id == "HomeLeftPanel")
                {
                    compass = Ornament(img.transform, seal, Vector2.one, -68, -57, 84, 84);
                    Ornament(img.transform, line, top, 0, -116, 416, 30);
                }
                if (guide || pack)
                {
                    var mark = Ornament(img.transform, seal, new Vector2(.5f,.5f), 0, 0,
                        pack ? 162 : 360, pack ? 162 : 360);
                    mark.GetComponent<Image>().color = new Color(1f,1f,1f,pack ? .16f : .065f);
                    mark.SetAsFirstSibling();
                    if (guide) Ornament(img.transform, line, top, 0, -62, 660, 26);
                }
            }

            foreach (Button b in GetComponentsInChildren<Button>(true))
            {
                Image img = b.targetGraphic as Image;
                if (!img || !b.transform.Find("Label")) continue; // Keep card art and list rows intact.
                var cb = b.colors;
                cb.normalColor = new Color(.93f, .91f, .88f);
                cb.highlightedColor = new Color(1f, 1f, 1f);
                cb.selectedColor = new Color(1f, .97f, .9f);
                cb.pressedColor = new Color(.72f, .78f, .85f);
                cb.fadeDuration = .12f;
                b.colors = cb;
                if (img.TryGetComponent<Outline>(out var outline)) outline.enabled = false;
                if (img.sprite == FantasyUiArt.GoldButtonSprite || b.name == "BrandCrestBtn")
                {
                    img.sprite = b.name == "BrandCrestBtn" ? resting : gold;
                    img.color = Color.white;
                }
                else if (!b.name.StartsWith("NavTab_", System.StringComparison.Ordinal))
                {
                    // Keep state colours from the lobby (difficulty, filters, connection, etc.).
                    var edge = Ornament(b.transform, trim, Vector2.zero, 0, 0, 0, 0);
                    edge.anchorMax = Vector2.one;
                    edge.offsetMin = edge.offsetMax = Vector2.zero;
                    edge.SetAsFirstSibling();
                    var image = edge.GetComponent<Image>();
                    image.type = Image.Type.Sliced;
                    image.color = new Color(1, 1, 1, .60f);
                }
            }
            foreach (var section in new[] { homePanel, root.Find("LobbyTopHeader") })
            {
                if (!section) continue;
                foreach (var b in section.GetComponentsInChildren<Button>(true))
                {
                    // Keep disabled controls visibly muted without exposing the scene behind them.
                    var colors = b.colors;
                    colors.disabledColor = new Color(.62f, .62f, .62f, 1f);
                    b.colors = colors;
                    foreach (var graphic in b.GetComponentsInChildren<Graphic>(true))
                    {
                        var tint = graphic.color;
                        if (tint.a <= 0f) continue;
                        tint.a = 1f;
                        graphic.color = tint;
                    }
                }
            }
            for (int i = 0; i < tabs.Length; i++)
            {
                var tab = tabs[i].transform;
                var rune = Ornament(tab, Slice(atlas, i * 128, 256, 128, 128), left, 28, 0, 34, 34);
                runes[tabs[i].image] = rune.GetComponent<Image>();
                var label = (RectTransform)tab.Find("Label");
                label.offsetMin = new Vector2(43, 2);
                label.offsetMax = new Vector2(-12, -2);
            }
            Transform brand = root.Find("LobbyTopHeader/BrandCrestBtn");
            Ornament(brand, seal, left, 34, 0, 42, 42);
            ((RectTransform)brand.Find("Label")).offsetMin = new Vector2(47, 2);
        }

        internal void Select(Image tab, bool active)
        {
            if (!resting)
            {
                tab.color = active ? new Color(.10f, .38f, .46f) : new Color(.08f, .12f, .20f);
                return;
            }
            tab.sprite = active ? selected : resting;
            tab.color = active ? Color.white : new Color(.83f, .88f, .96f);
            if (runes.TryGetValue(tab, out var rune))
                rune.color = active ? new Color(.55f, 1f, 1f) : Color.white;
        }

        internal void Reveal(GameObject page)
        {
            if (entering) entering.alpha = 1f;
            if (page.name == "LobbyPage_home") { entering = null; return; }
            if (!page.TryGetComponent<CanvasGroup>(out entering))
                entering = page.AddComponent<CanvasGroup>();
            elapsed = 0;
            entering.alpha = .6f;
        }

        private void Fit()
        {
            if (!canvasRect) return;
            Vector2 size = canvasRect.rect.size;
            if (size == lastSize || size.x <= 0 || size.y <= 0) return;
            lastSize = size;
            // Preserve the fixed 4-column shop and deck grids on 16:10 and ultrawide displays.
            float scale = Mathf.Min(size.x / 1920f, size.y / 1080f);
            root.localScale = new Vector3(scale, scale, 1);
            root.sizeDelta = size / scale - size;
            // The content grid stays centred. Only the home menu follows the left screen edge.
            if (homePanel)
                homePanel.anchoredPosition = new Vector2(54f - (size.x / scale - 1716f) * .5f, -18f);
        }

        private void Update()
        {
            Fit();
            if (compass && compass.gameObject.activeInHierarchy)
                compass.localRotation = Quaternion.Euler(0, 0, -Time.unscaledTime * 4f);
            if (!entering) return;
            elapsed += Time.unscaledDeltaTime;
            entering.alpha = Mathf.SmoothStep(.6f, 1f, elapsed / .18f);
            if (elapsed >= .18f) entering = null;
        }

        private void OnDestroy()
        {
            foreach (Sprite sprite in owned) if (sprite) Destroy(sprite);
        }
    }
}
