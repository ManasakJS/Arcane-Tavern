using System;
using System.Collections.Generic;
using System.IO;
using ArcaneTavern.Net;
using Newtonsoft.Json;
using Unity.Scripting.LifecycleManagement;
using UnityEngine;

namespace ArcaneTavern.Cards
{
    public class EngineManaCost
    {
        public Dictionary<string, int> colored = new Dictionary<string, int>();
        public int generic;
        public bool hasX;
        public string xColor;
        public int minX;
    }

    public class EngineCastMode
    {
        public string status;
        public object amount;
    }

    public class EngineActivatedAbility
    {
        public string id;
        public string name;
        public string description;
        public string targetRequirement;
        public EngineManaCost cost;
    }

    public class EngineFieldAura
    {
        public string kind;
        public string description;
    }

    public class EngineCardDefinition
    {
        public string id;
        public string artId;
        public string tribe; // Display taxonomy, independent of rarity and deck rules.
        public string name;
        public string nameEn;
        public int cost;
        public EngineManaCost manaCost;
        public string color;
        public List<string> colors = new List<string>();
        public string type;
        public string rarity;
        public int attack;
        public int health;
        public int baseArmor;
        public List<string> keywords = new List<string>();
        public string description;
        public string descriptionEn;
        public string targetRequirement;
        public List<EngineCastMode> castModes;
        public EngineActivatedAbility activatedAbility;
        public string fieldBiome;
        public EngineFieldAura fieldAura;
        public string accentColor;
        public bool collectible;
        public bool retired;

        public bool IsCreature => string.Equals(type, "CREATURE", StringComparison.OrdinalIgnoreCase);
        public bool IsSpell => !IsCreature;
        public bool IsField => string.Equals(type, "FIELD", StringComparison.OrdinalIgnoreCase);
        public bool IsLegendary => string.Equals(rarity, "LEGENDARY", StringComparison.OrdinalIgnoreCase);

        public Color GetAccentColor()
        {
            if (!string.IsNullOrEmpty(accentColor) && ColorUtility.TryParseHtmlString(accentColor, out Color col))
                return col;
            return StreamingCardCatalog.GetManaUnityColor(color);
        }

        public Color GetRarityColor()
        {
            return rarity switch
            {
                "LEGENDARY" => new Color(1.0f, 0.78f, 0.24f, 1f),
                "EPIC" => new Color(0.68f, 0.44f, 0.96f, 1f),
                "RARE" => new Color(0.28f, 0.64f, 0.98f, 1f),
                _ => new Color(0.70f, 0.56f, 0.36f, 1f)
            };
        }
    }

    public class EngineCardsWrapper
    {
        public List<EngineCardDefinition> cards = new List<EngineCardDefinition>();
    }

    public class EngineDeckPreset
    {
        public string id;
        public string name;
        public string nameEn;
        public string description;
        public string descriptionEn;
        public string color;
        public List<string> colors = new List<string>();
        public string accentColor;
        public bool isCustom;
        public List<string> cardIds = new List<string>();
    }

    public class EngineDecksWrapper
    {
        public List<EngineDeckPreset> decks = new List<EngineDeckPreset>();
    }

    public class EngineManaColorMeta
    {
        public string id;
        public string name;
        public string nameEn;
        public string themeColor;
        public string accentColor;
    }

    public class EngineResourceMeta
    {
        public string color;
        public string id;
        public string name;
        public string nameEn;
        public int cost;
        public int maxUsesPerTurn;
        public string targetRequirement;
        public string description;
        public string accentColor;
    }

    public class EngineColorsMeta
    {
        public List<string> order = new List<string>();
        public Dictionary<string, EngineManaColorMeta> manaColors = new Dictionary<string, EngineManaColorMeta>();
        public Dictionary<string, EngineResourceMeta> resources = new Dictionary<string, EngineResourceMeta>();
    }

    /// <summary>
    /// On-demand catalog loader for all exported cards, 62+ preset decks, 7 mana colors/resources,
    /// painted rarity frames (Resources/Frames), and LRU-cached card illustrations (StreamingAssets/CardArt).
    /// </summary>
    [AutoStaticsCleanup]
    public static partial class StreamingCardCatalog
    {
        private const int MaxArtCacheCount = 120;

        private static bool _loaded;
        private static readonly Dictionary<string, EngineCardDefinition> _cardsById = new Dictionary<string, EngineCardDefinition>(StringComparer.OrdinalIgnoreCase);
        private static readonly List<EngineCardDefinition> _allCards = new List<EngineCardDefinition>();
        private static readonly List<EngineDeckPreset> _decks = new List<EngineDeckPreset>();
        private static EngineColorsMeta _colorsMeta;

        private static readonly Dictionary<string, Texture2D> _artCache = new Dictionary<string, Texture2D>(StringComparer.OrdinalIgnoreCase);
        private static readonly Dictionary<string, Sprite> _spriteCache = new Dictionary<string, Sprite>(StringComparer.OrdinalIgnoreCase);
        private static readonly LinkedList<string> _artLru = new LinkedList<string>();

        private static readonly Dictionary<string, Sprite> _frameSpriteCache = new Dictionary<string, Sprite>(StringComparer.OrdinalIgnoreCase);
        private static readonly Dictionary<string, Texture2D> _frameTexCache = new Dictionary<string, Texture2D>(StringComparer.OrdinalIgnoreCase);

        public static void Reload()
        {
            _loaded = false;
            _cardsById.Clear();
            _allCards.Clear();
            _decks.Clear();
            _colorsMeta = null;

            foreach (var kv in _spriteCache)
            {
                if (kv.Value != null)
                    UnityEngine.Object.Destroy(kv.Value);
            }
            _spriteCache.Clear();

            foreach (var kv in _artCache)
            {
                if (kv.Value != null)
                    UnityEngine.Object.Destroy(kv.Value);
            }
            _artCache.Clear();
            _artLru.Clear();
        }

        /// <summary>
        /// Returns all exported cards cached and sorted by color -> cost -> name for instant Collection filtering/pagination.
        /// </summary>
        public static IReadOnlyList<EngineCardDefinition> GetAllCards()
        {
            EnsureLoaded();
            return _allCards;
        }

        public static IReadOnlyList<EngineDeckPreset> GetDecks()
        {
            EnsureLoaded();
            return _decks;
        }

        public static EngineCardDefinition GetCard(string cardId)
        {
            EnsureLoaded();
            if (string.IsNullOrEmpty(cardId)) return null;
            if (_cardsById.TryGetValue(cardId, out EngineCardDefinition def))
                return def;
            if (cardId.StartsWith("glo-echo-", StringComparison.OrdinalIgnoreCase))
            {
                string baseId = cardId.Substring("glo-echo-".Length);
                if (_cardsById.TryGetValue(baseId, out EngineCardDefinition baseDef))
                    return baseDef;
            }
            return null;
        }

        public static EngineColorsMeta GetColorsMeta()
        {
            EnsureLoaded();
            return _colorsMeta;
        }

        public static EngineResourceMeta GetResourceMeta(string color)
        {
            EnsureLoaded();
            if (_colorsMeta?.resources != null && !string.IsNullOrEmpty(color) &&
                _colorsMeta.resources.TryGetValue(color, out EngineResourceMeta meta))
                return meta;
            return null;
        }

        public static Color GetManaUnityColor(string color)
        {
            return color switch
            {
                "YELLOW" => new Color(0.92f, 0.70f, 0.08f, 1f),
                "WHITE" => new Color(0.92f, 0.94f, 0.98f, 1f),
                "BLUE" => new Color(0.14f, 0.56f, 0.96f, 1f),
                "BLACK" => new Color(0.58f, 0.24f, 0.88f, 1f),
                "RED" => new Color(0.92f, 0.24f, 0.22f, 1f),
                "GREEN" => new Color(0.16f, 0.72f, 0.34f, 1f),
                "GRAY" => new Color(0.58f, 0.65f, 0.75f, 1f),
                "MULTI" => new Color(0.88f, 0.72f, 0.30f, 1f),
                _ => new Color(0.76f, 0.70f, 0.56f, 1f)
            };
        }

        public static Texture2D GetPaintedFrameTexture(string rarity, bool isCreature)
        {
            string rKey = (rarity ?? "COMMON").ToLowerInvariant();
            if (rKey != "rare" && rKey != "epic" && rKey != "legendary") rKey = "common";
            string prefix = isCreature ? "painted-frame-" : "painted-noncreature-";
            string name = prefix + rKey;

            if (_frameTexCache.TryGetValue(name, out Texture2D cached) && cached != null)
                return cached;

            Texture2D tex = Resources.Load<Texture2D>($"Frames/{name}");
            if (tex != null)
                _frameTexCache[name] = tex;
            return tex;
        }

        public static Sprite GetPaintedFrameSprite(string rarity, bool isCreature)
        {
            string rKey = (rarity ?? "COMMON").ToLowerInvariant();
            if (rKey != "rare" && rKey != "epic" && rKey != "legendary") rKey = "common";
            string prefix = isCreature ? "painted-frame-" : "painted-noncreature-";
            string name = prefix + rKey;

            if (_frameSpriteCache.TryGetValue(name, out Sprite cached) && cached != null)
                return cached;

            Texture2D tex = GetPaintedFrameTexture(rarity, isCreature);
            if (tex == null) return null;

            Sprite sp = Sprite.Create(tex, new Rect(0f, 0f, tex.width, tex.height), new Vector2(0.5f, 0.5f), 100f);
            _frameSpriteCache[name] = sp;
            return sp;
        }

        public static Texture2D GetCardArtTexture(string cardId)
        {
            if (string.IsNullOrEmpty(cardId) || cardId == "hidden_card") return null;

            EngineCardDefinition def = GetCard(cardId);
            string artKey = def != null && !string.IsNullOrEmpty(def.artId) ? def.artId : cardId;
            if (artKey.StartsWith("glo-echo-", StringComparison.OrdinalIgnoreCase))
                artKey = artKey.Substring("glo-echo-".Length);

            if (_artCache.TryGetValue(artKey, out Texture2D existing) && existing != null)
            {
                TouchLru(artKey);
                return existing;
            }

            string path = PatchableAssetPaths.ResolveCardArtFile(artKey);
            if (!File.Exists(path))
            {
                // Fallback to legacy Phase 2 Resources folder if any
                Texture2D resTex = Resources.Load<Texture2D>($"Cards/Art/{artKey}");
                if (resTex != null)
                    _artCache[artKey] = resTex;
                return resTex;
            }

            try
            {
                byte[] bytes = File.ReadAllBytes(path);
                Texture2D tex = new Texture2D(2, 2, TextureFormat.RGBA32, false);
                if (!tex.LoadImage(bytes, false))
                {
                    UnityEngine.Object.Destroy(tex);
                    return null;
                }
                tex.wrapMode = TextureWrapMode.Clamp;
                tex.filterMode = FilterMode.Bilinear;
                tex.name = $"CardArt_{artKey}";

                _artCache[artKey] = tex;
                TouchLru(artKey);
                EvictIfNeeded();
                return tex;
            }
            catch (Exception)
            {
                return null;
            }
        }

        public static Sprite GetCardArtSprite(string cardId)
        {
            if (string.IsNullOrEmpty(cardId) || cardId == "hidden_card") return null;
            EngineCardDefinition def = GetCard(cardId);
            string artKey = def != null && !string.IsNullOrEmpty(def.artId) ? def.artId : cardId;

            if (_spriteCache.TryGetValue(artKey, out Sprite cached) && cached != null)
                return cached;

            Texture2D tex = GetCardArtTexture(cardId);
            if (tex == null) return null;

            Sprite sprite = Sprite.Create(tex, new Rect(0f, 0f, tex.width, tex.height), new Vector2(0.5f, 0.5f), 100f);
            _spriteCache[artKey] = sprite;
            return sprite;
        }

        private static void TouchLru(string key)
        {
            _artLru.Remove(key);
            _artLru.AddLast(key);
        }

        private static void EvictIfNeeded()
        {
            while (_artLru.Count > MaxArtCacheCount)
            {
                string oldest = _artLru.First.Value;
                _artLru.RemoveFirst();

                if (_spriteCache.TryGetValue(oldest, out Sprite sp))
                {
                    if (sp != null) UnityEngine.Object.Destroy(sp);
                    _spriteCache.Remove(oldest);
                }
                if (_artCache.TryGetValue(oldest, out Texture2D tex))
                {
                    if (tex != null) UnityEngine.Object.Destroy(tex);
                    _artCache.Remove(oldest);
                }
            }
        }

        private static void EnsureLoaded()
        {
            if (_loaded) return;
            _loaded = true;

            string cardsPath = PatchableAssetPaths.ResolveDataFile("cards-all.json");
            if (File.Exists(cardsPath))
            {
                // The web export replaces cards-all.json. Keep Unity's taxonomy independent.
                string tribePath = PatchableAssetPaths.ResolveDataFile("creature-tribes.json");
                var tribes = File.Exists(tribePath)
                    ? JsonConvert.DeserializeObject<Dictionary<string, string>>(File.ReadAllText(tribePath))
                    : null;
                var wrapper = JsonConvert.DeserializeObject<EngineCardsWrapper>(File.ReadAllText(cardsPath));
                if (wrapper?.cards != null)
                {
                    _allCards.Clear();
                    foreach (var c in wrapper.cards)
                    {
                        if (c != null && !string.IsNullOrEmpty(c.id))
                        {
                            if (c.IsCreature && tribes != null && tribes.TryGetValue(c.id, out string tribe))
                                c.tribe = tribe;
                            _cardsById[c.id] = c;
                            _allCards.Add(c);
                        }
                    }
                    _allCards.Sort(CompareCardsForCollection);
                }
            }

            string decksPath = PatchableAssetPaths.ResolveDataFile("decks-presets.json");
            if (File.Exists(decksPath))
            {
                var wrapper = JsonConvert.DeserializeObject<EngineDecksWrapper>(File.ReadAllText(decksPath));
                if (wrapper?.decks != null)
                    _decks.AddRange(wrapper.decks);
            }

            string colorsPath = PatchableAssetPaths.ResolveDataFile("colors-meta.json");
            if (File.Exists(colorsPath))
                _colorsMeta = JsonConvert.DeserializeObject<EngineColorsMeta>(File.ReadAllText(colorsPath));
        }

        private static int CompareCardsForCollection(EngineCardDefinition a, EngineCardDefinition b)
        {
            if (ReferenceEquals(a, b)) return 0;
            if (a == null) return -1;
            if (b == null) return 1;

            int colorCmp = GetColorSortRank(a.color).CompareTo(GetColorSortRank(b.color));
            if (colorCmp != 0) return colorCmp;

            int costCmp = a.cost.CompareTo(b.cost);
            if (costCmp != 0) return costCmp;

            string aName = !string.IsNullOrEmpty(a.name) ? a.name : (a.nameEn ?? a.id ?? string.Empty);
            string bName = !string.IsNullOrEmpty(b.name) ? b.name : (b.nameEn ?? b.id ?? string.Empty);
            int nameCmp = string.Compare(aName, bName, StringComparison.OrdinalIgnoreCase);
            if (nameCmp != 0) return nameCmp;

            return string.Compare(a.id, b.id, StringComparison.OrdinalIgnoreCase);
        }

        private static int GetColorSortRank(string color)
        {
            return color switch
            {
                "YELLOW" => 0,
                "WHITE" => 1,
                "BLUE" => 2,
                "BLACK" => 3,
                "RED" => 4,
                "GREEN" => 5,
                "GRAY" => 6,
                "MULTI" => 7,
                "COLORLESS" => 8,
                _ => 9
            };
        }
    }
}
