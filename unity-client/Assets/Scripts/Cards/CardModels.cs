using System;
using System.Collections.Generic;
using UnityEngine;

namespace ArcaneTavern.Cards
{
    [Serializable]
    public class CardDefinition
    {
        public string id;
        public string name;
        public string nameEn;
        public int cost;
        public string color;
        public string type;
        public string rarity;
        public int attack;
        public int health;
        public string description;
        public string accentHex;

        public bool IsSpell => !string.Equals(type, "CREATURE", StringComparison.OrdinalIgnoreCase);
        public bool IsLegendary => string.Equals(rarity, "LEGENDARY", StringComparison.OrdinalIgnoreCase);

        public Color GetAccentColor()
        {
            if (!string.IsNullOrEmpty(accentHex) && ColorUtility.TryParseHtmlString(accentHex, out Color parsed))
                return parsed;

            return color switch
            {
                "WHITE" => new Color(1.0f, 0.90f, 0.56f, 1f),
                "YELLOW" => new Color(0.98f, 0.80f, 0.24f, 1f),
                "BLUE" => new Color(0.32f, 0.72f, 1.0f, 1f),
                "RED" => new Color(1.0f, 0.40f, 0.24f, 1f),
                "BLACK" => new Color(0.72f, 0.44f, 0.98f, 1f),
                "GREEN" => new Color(0.28f, 0.86f, 0.46f, 1f),
                _ => new Color(0.89f, 0.72f, 0.34f, 1f)
            };
        }

        public Color GetRarityColor()
        {
            return rarity switch
            {
                "LEGENDARY" => new Color(1.0f, 0.78f, 0.24f, 1f),
                "EPIC" => new Color(0.66f, 0.42f, 0.95f, 1f),
                "RARE" => new Color(0.28f, 0.64f, 0.98f, 1f),
                _ => new Color(0.68f, 0.54f, 0.34f, 1f)
            };
        }
    }

    [Serializable]
    public class CardCatalogData
    {
        public CardDefinition[] cards;
    }

    [Unity.Scripting.LifecycleManagement.AutoStaticsCleanup]
    public partial class CardInstance
    {
        private static int _nextInstanceId = 1;

        public int instanceId;
        public CardDefinition def;
        public bool isPlayerOwner;
        public int slotIndex = -1;
        public int currentAttack;
        public int currentHealth;
        public int maxHealth;
        public bool canAttack;
        public bool hasAttackedThisTurn;

        public CardInstance(CardDefinition definition, bool playerOwner)
        {
            instanceId = _nextInstanceId++;
            def = definition;
            isPlayerOwner = playerOwner;
            currentAttack = definition != null ? definition.attack : 0;
            currentHealth = definition != null ? definition.health : 0;
            maxHealth = currentHealth;
            canAttack = false;
            hasAttackedThisTurn = false;
        }
    }

    [Unity.Scripting.LifecycleManagement.AutoStaticsCleanup]
    public static partial class CardCatalogLoader
    {
        private static List<CardDefinition> _orderedCards;
        private static Dictionary<string, CardDefinition> _byId;
        private static readonly Dictionary<string, Texture2D> _artTextures = new Dictionary<string, Texture2D>();
        private static readonly Dictionary<string, Sprite> _artSprites = new Dictionary<string, Sprite>();

        public static IReadOnlyList<CardDefinition> GetAll()
        {
            EnsureLoaded();
            return _orderedCards;
        }

        public static CardDefinition GetById(string id)
        {
            EnsureLoaded();
            if (string.IsNullOrEmpty(id)) return null;
            return _byId.TryGetValue(id, out CardDefinition def) ? def : null;
        }

        public static Texture2D GetArtwork(string id)
        {
            if (string.IsNullOrEmpty(id)) return null;
            if (_artTextures.TryGetValue(id, out Texture2D cached) && cached != null)
                return cached;

            Texture2D tex = Resources.Load<Texture2D>($"Cards/Art/{id}");
            if (tex != null)
                _artTextures[id] = tex;
            return tex;
        }

        public static Sprite GetSprite(string id)
        {
            if (string.IsNullOrEmpty(id)) return null;
            if (_artSprites.TryGetValue(id, out Sprite cached) && cached != null)
                return cached;

            Texture2D tex = GetArtwork(id);
            if (tex == null) return null;

            Sprite sprite = Sprite.Create(
                tex,
                new Rect(0f, 0f, tex.width, tex.height),
                new Vector2(0.5f, 0.5f),
                100f);
            _artSprites[id] = sprite;
            return sprite;
        }

        private static void EnsureLoaded()
        {
            if (_orderedCards != null && _byId != null) return;

            _orderedCards = new List<CardDefinition>();
            _byId = new Dictionary<string, CardDefinition>(StringComparer.OrdinalIgnoreCase);

            TextAsset jsonAsset = Resources.Load<TextAsset>("Cards/CardCatalog");
            if (jsonAsset == null || string.IsNullOrEmpty(jsonAsset.text))
            {
                Debug.LogWarning("[CardCatalogLoader] Missing Resources/Cards/CardCatalog.json");
                return;
            }

            CardCatalogData data = JsonUtility.FromJson<CardCatalogData>(jsonAsset.text);
            if (data == null || data.cards == null) return;

            for (int i = 0; i < data.cards.Length; i++)
            {
                CardDefinition c = data.cards[i];
                if (c == null || string.IsNullOrEmpty(c.id)) continue;
                _orderedCards.Add(c);
                _byId[c.id] = c;
            }
        }
    }

    [Unity.Scripting.LifecycleManagement.AutoStaticsCleanup]
    public static partial class ArenaFontProvider
    {
        private static Font _cachedFont;
        private static Font _cachedTitleFont;

        public static Font GetFont()
        {
            if (_cachedFont != null) return _cachedFont;

            Font bundled = Resources.Load<Font>("Fonts/IBMPlexSansThai-Medium");
            if (bundled == null)
                bundled = Resources.Load<Font>("Fonts/Kanit-SemiBold");
            if (bundled != null)
            {
                _cachedFont = bundled;
                return _cachedFont;
            }

            try
            {
                Font osFont = Font.CreateDynamicFontFromOSFont(
                    new[] { "IBM Plex Sans Thai", "Noto Sans Thai", "Kanit", "Leelawadee UI", "Tahoma", "Segoe UI", "Arial" },
                    24);
                if (osFont != null)
                {
                    _cachedFont = osFont;
                    return _cachedFont;
                }
            }
            catch (Exception)
            {
                // Fall back to LegacyRuntime below when dynamic OS font is unavailable.
            }

            _cachedFont = Resources.GetBuiltinResource<Font>("LegacyRuntime.ttf");
            return _cachedFont;
        }

        public static Font GetTitleFont()
        {
            if (_cachedTitleFont != null) return _cachedTitleFont;

            Font bundled = Resources.Load<Font>("Fonts/Kanit-SemiBold");
            if (bundled != null)
            {
                _cachedTitleFont = bundled;
                return _cachedTitleFont;
            }

            _cachedTitleFont = GetFont();
            return _cachedTitleFont;
        }
    }
}
