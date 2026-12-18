using UnityEngine;
using UnityEngine.UI;

namespace ArcaneTavern.UI
{
    internal static class UiFactory
    {
        public static RectTransform CreatePanel(
            Transform parent,
            string name,
            Vector2 anchorMin,
            Vector2 anchorMax,
            Vector2 pivot,
            Vector2 anchoredPos,
            Vector2 sizeDelta,
            Color bgColor,
            Color? outlineColor = null,
            bool raycastTarget = true)
        {
            GameObject go = new GameObject(name);
            go.transform.SetParent(parent, false);
            RectTransform rect = go.AddComponent<RectTransform>();
            rect.anchorMin = anchorMin;
            rect.anchorMax = anchorMax;
            rect.pivot = pivot;
            rect.anchoredPosition = anchoredPos;
            rect.sizeDelta = sizeDelta;

            Image img = go.AddComponent<Image>();
            img.sprite = FantasyUiArt.PanelSprite;
            img.type = Image.Type.Sliced;
            img.color = bgColor;
            img.raycastTarget = raycastTarget;

            if (outlineColor.HasValue)
            {
                Outline rim = go.AddComponent<Outline>();
                rim.effectColor = new Color(outlineColor.Value.r, outlineColor.Value.g, outlineColor.Value.b, outlineColor.Value.a * 0.65f);
                rim.effectDistance = new Vector2(1.1f, -1.1f);
            }

            return rect;
        }

        public static RectTransform CreatePill(
            Transform parent,
            string name,
            Vector2 anchor,
            Vector2 pivot,
            Vector2 anchoredPos,
            Vector2 sizeDelta,
            Color bgColor,
            Color? outlineColor = null,
            bool raycastTarget = false)
        {
            GameObject go = new GameObject(name);
            go.transform.SetParent(parent, false);
            RectTransform rect = go.AddComponent<RectTransform>();
            rect.anchorMin = anchor;
            rect.anchorMax = anchor;
            rect.pivot = pivot;
            rect.anchoredPosition = anchoredPos;
            rect.sizeDelta = sizeDelta;

            Image img = go.AddComponent<Image>();
            img.sprite = FantasyUiArt.PillSprite;
            img.type = Image.Type.Sliced;
            img.color = bgColor;
            img.raycastTarget = raycastTarget;

            if (outlineColor.HasValue)
            {
                Outline rim = go.AddComponent<Outline>();
                rim.effectColor = new Color(outlineColor.Value.r, outlineColor.Value.g, outlineColor.Value.b, outlineColor.Value.a * 0.55f);
                rim.effectDistance = new Vector2(1.0f, -1.0f);
            }

            return rect;
        }

        public static Button CreateHexButton(
            Transform parent,
            string name,
            Font font,
            string label,
            int fontSize,
            Vector2 anchor,
            Vector2 anchoredPos,
            Vector2 size,
            Color bgColor,
            Color textColor,
            Color rimColor,
            out Image bgImg,
            out Text labelTxt)
        {
            GameObject go = new GameObject(name);
            go.transform.SetParent(parent, false);
            RectTransform rect = go.AddComponent<RectTransform>();
            rect.anchorMin = anchor;
            rect.anchorMax = anchor;
            rect.pivot = anchor;
            rect.anchoredPosition = anchoredPos;
            rect.sizeDelta = size;

            bgImg = go.AddComponent<Image>();
            bgImg.sprite = FantasyUiArt.HexSprite;
            bgImg.color = bgColor;

            Outline rim = go.AddComponent<Outline>();
            rim.effectColor = rimColor;
            rim.effectDistance = new Vector2(1.4f, -1.4f);

            Button btn = go.AddComponent<Button>();
            btn.targetGraphic = bgImg;
            ApplyButtonTransition(btn);

            labelTxt = CreateText(rect, "Label", font, fontSize, FontStyle.Bold, TextAnchor.MiddleCenter,
                textColor, label, Vector2.zero, Vector2.one, new Vector2(2f, 2f), new Vector2(-2f, -2f));
            return btn;
        }

        public static Button CreateGoldActionButton(
            Transform parent,
            string name,
            Font font,
            string label,
            int fontSize,
            Vector2 anchor,
            Vector2 anchoredPos,
            Vector2 size,
            out Image bgImg,
            out Text labelTxt)
        {
            GameObject go = new GameObject(name);
            go.transform.SetParent(parent, false);
            RectTransform rect = go.AddComponent<RectTransform>();
            rect.anchorMin = anchor;
            rect.anchorMax = anchor;
            rect.pivot = anchor;
            rect.anchoredPosition = anchoredPos;
            rect.sizeDelta = size;

            bgImg = go.AddComponent<Image>();
            bgImg.sprite = FantasyUiArt.GoldButtonSprite;
            bgImg.type = Image.Type.Sliced;
            bgImg.color = new Color(0.92f, 0.62f, 0.14f, 0.98f);

            Outline rim = go.AddComponent<Outline>();
            rim.effectColor = new Color(1f, 0.88f, 0.45f, 0.95f);
            rim.effectDistance = new Vector2(1.4f, -1.4f);

            AddDepthShadow(go);

            Button btn = go.AddComponent<Button>();
            btn.targetGraphic = bgImg;
            ApplyButtonTransition(btn);

            labelTxt = CreateText(rect, "Label", font, fontSize, FontStyle.Bold, TextAnchor.MiddleCenter,
                new Color(0.08f, 0.05f, 0.02f, 1f), label, Vector2.zero, Vector2.one, new Vector2(8f, 3f), new Vector2(-8f, -3f));
            return btn;
        }

        public static void ApplyButtonTransition(Button btn)
        {
            if (btn == null) return;
            ColorBlock cb = btn.colors;
            cb.normalColor = Color.white;
            cb.highlightedColor = new Color(1.12f, 1.09f, 1.04f, 1f);
            cb.pressedColor = new Color(0.80f, 0.78f, 0.76f, 1f);
            cb.selectedColor = new Color(1.08f, 1.05f, 1.0f, 1f);
            cb.disabledColor = new Color(0.55f, 0.55f, 0.58f, 0.72f);
            cb.colorMultiplier = 1f;
            cb.fadeDuration = 0.09f;
            btn.colors = cb;
        }

        public static void AddDepthShadow(GameObject target, float offset = 2.5f)
        {
            if (target == null) return;
            Shadow sh = target.AddComponent<Shadow>();
            sh.effectColor = new Color(0f, 0f, 0f, 0.55f);
            sh.effectDistance = new Vector2(0f, -offset);
        }

        public static Text CreateText(
            Transform parent,
            string name,
            Font font,
            int fontSize,
            FontStyle style,
            TextAnchor align,
            Color color,
            string initialText,
            Vector2 anchorMin,
            Vector2 anchorMax,
            Vector2 offsetMin,
            Vector2 offsetMax)
        {
            GameObject go = new GameObject(name);
            go.transform.SetParent(parent, false);
            RectTransform rect = go.AddComponent<RectTransform>();
            rect.anchorMin = anchorMin;
            rect.anchorMax = anchorMax;
            rect.offsetMin = offsetMin;
            rect.offsetMax = offsetMax;

            Text txt = go.AddComponent<ReadableText>();
            txt.font = font;
            txt.fontSize = fontSize;
            txt.fontStyle = style;
            txt.alignment = align;
            txt.color = color;
            txt.text = initialText;
            txt.verticalOverflow = VerticalWrapMode.Overflow;
            txt.lineSpacing = 0.92f;
            txt.raycastTarget = false;
            return txt;
        }

        public static Text CreateFixedText(
            Transform parent,
            string name,
            Font font,
            int fontSize,
            FontStyle style,
            TextAnchor align,
            Color color,
            string initialText,
            Vector2 anchor,
            Vector2 anchoredPos,
            Vector2 size)
        {
            GameObject go = new GameObject(name);
            go.transform.SetParent(parent, false);
            RectTransform rect = go.AddComponent<RectTransform>();
            rect.anchorMin = anchor;
            rect.anchorMax = anchor;
            rect.pivot = anchor;
            rect.anchoredPosition = anchoredPos;
            rect.sizeDelta = size;

            Text txt = go.AddComponent<ReadableText>();
            txt.font = font;
            txt.fontSize = fontSize;
            txt.fontStyle = style;
            txt.alignment = align;
            txt.color = color;
            txt.text = initialText;
            txt.verticalOverflow = VerticalWrapMode.Overflow;
            txt.lineSpacing = 0.92f;
            txt.raycastTarget = false;
            return txt;
        }

        public static Button CreateButton(
            Transform parent,
            string name,
            Font font,
            string label,
            int fontSize,
            Vector2 anchor,
            Vector2 anchoredPos,
            Vector2 size,
            Color bgColor,
            Color textColor,
            Color? outlineColor,
            out Image bgImage,
            out Text labelText)
        {
            RectTransform rect = CreatePanel(
                parent, name, anchor, anchor, anchor, anchoredPos, size, bgColor, outlineColor, true);
            bgImage = rect.GetComponent<Image>();
            Button btn = rect.gameObject.AddComponent<Button>();
            btn.targetGraphic = bgImage;
            ApplyButtonTransition(btn);

            labelText = CreateText(
                rect, "Label", font, fontSize, FontStyle.Bold, TextAnchor.MiddleCenter,
                textColor, label, Vector2.zero, Vector2.one, new Vector2(4f, 2f), new Vector2(-4f, -2f));
            labelText.resizeTextForBestFit = true;
            labelText.resizeTextMinSize = 9;
            labelText.resizeTextMaxSize = fontSize;
            return btn;
        }

        public static Slider CreateSlider(
            Transform parent,
            string name,
            Vector2 anchor,
            Vector2 pivot,
            Vector2 anchoredPos,
            Vector2 size,
            Color trackColor,
            Color fillColor,
            Color handleColor)
        {
            GameObject go = new GameObject(name);
            go.transform.SetParent(parent, false);
            RectTransform root = go.AddComponent<RectTransform>();
            root.anchorMin = anchor;
            root.anchorMax = anchor;
            root.pivot = pivot;
            root.anchoredPosition = anchoredPos;
            root.sizeDelta = size;

            Image bg = go.AddComponent<Image>();
            bg.sprite = FantasyUiArt.PillSprite;
            bg.type = Image.Type.Sliced;
            bg.color = trackColor;

            GameObject fillAreaGo = new GameObject("FillArea");
            fillAreaGo.transform.SetParent(root, false);
            RectTransform fillArea = fillAreaGo.AddComponent<RectTransform>();
            fillArea.anchorMin = Vector2.zero;
            fillArea.anchorMax = Vector2.one;
            fillArea.offsetMin = new Vector2(4f, 4f);
            fillArea.offsetMax = new Vector2(-4f, -4f);

            GameObject fillGo = new GameObject("Fill");
            fillGo.transform.SetParent(fillArea, false);
            RectTransform fillRect = fillGo.AddComponent<RectTransform>();
            fillRect.anchorMin = Vector2.zero;
            fillRect.anchorMax = Vector2.one;
            fillRect.offsetMin = Vector2.zero;
            fillRect.offsetMax = Vector2.zero;
            Image fillImg = fillGo.AddComponent<Image>();
            fillImg.sprite = FantasyUiArt.PillSprite;
            fillImg.type = Image.Type.Sliced;
            fillImg.color = fillColor;

            GameObject handleAreaGo = new GameObject("HandleArea");
            handleAreaGo.transform.SetParent(root, false);
            RectTransform handleArea = handleAreaGo.AddComponent<RectTransform>();
            handleArea.anchorMin = Vector2.zero;
            handleArea.anchorMax = Vector2.one;
            handleArea.offsetMin = new Vector2(8f, 0f);
            handleArea.offsetMax = new Vector2(-8f, 0f);

            GameObject handleGo = new GameObject("Handle");
            handleGo.transform.SetParent(handleArea, false);
            RectTransform handleRect = handleGo.AddComponent<RectTransform>();
            handleRect.sizeDelta = new Vector2(18f, 18f);
            Image handleImg = handleGo.AddComponent<Image>();
            handleImg.sprite = FantasyUiArt.CircleSprite;
            handleImg.type = Image.Type.Simple;
            handleImg.color = handleColor;

            Slider slider = go.AddComponent<Slider>();
            slider.targetGraphic = handleImg;
            slider.fillRect = fillRect;
            slider.handleRect = handleRect;
            slider.minValue = 0f;
            slider.maxValue = 1f;
            slider.direction = Slider.Direction.LeftToRight;
            return slider;
        }
    }
}
