using System;
using System.Collections.Generic;
using System.IO;
using System.Text.RegularExpressions;
using Newtonsoft.Json;
using Unity.Scripting.LifecycleManagement;
using UnityEngine;

namespace ArcaneTavern.Cards
{
    /// <summary>
    /// Local JSON persistence for player-created 40-card custom decks at Application.persistentDataPath/custom_decks_v3.json.
    /// Mirrors src/storage/customDecks.ts schema and server/deckValidator.ts ID constraints.
    /// </summary>
    [NoAutoStaticsCleanup]
    public static class CustomDeckStorage
    {
        private const string FileName = "custom_decks_v3.json";
        private static readonly Regex ValidDeckIdRegex = new Regex("^[a-zA-Z0-9_-]{1,64}$", RegexOptions.Compiled);
        private static readonly Regex UnsafeTextRegex = new Regex("[\\u0000-\\u001F\\u007F<>]", RegexOptions.Compiled);

        private sealed class StoredDecksEnvelope
        {
            public List<EngineDeckPreset> decks = new List<EngineDeckPreset>();
        }

        public static string StorageFilePath => Path.Combine(Application.persistentDataPath, FileName);

        public static List<EngineDeckPreset> LoadAll()
        {
            var results = new List<EngineDeckPreset>();
            try
            {
                string path = StorageFilePath;
                if (!File.Exists(path)) return results;

                string json = File.ReadAllText(path);
                if (string.IsNullOrWhiteSpace(json)) return results;

                StoredDecksEnvelope env = JsonConvert.DeserializeObject<StoredDecksEnvelope>(json);
                if (env?.decks == null) return results;

                for (int i = 0; i < env.decks.Count; i++)
                {
                    EngineDeckPreset d = NormalizeDeck(env.decks[i]);
                    if (d != null) results.Add(d);
                }
            }
            catch (Exception ex)
            {
                Debug.LogWarning($"[CustomDeckStorage] Failed to load custom decks: {ex.Message}");
            }
            return results;
        }

        public static EngineDeckPreset SaveDeck(EngineDeckPreset deck)
        {
            EngineDeckPreset normalized = NormalizeDeck(deck) ?? throw new ArgumentNullException(nameof(deck));
            List<EngineDeckPreset> list = LoadAll();

            int idx = list.FindIndex(x => string.Equals(x.id, normalized.id, StringComparison.OrdinalIgnoreCase));
            if (idx >= 0)
                list[idx] = normalized;
            else
                list.Insert(0, normalized);

            WriteAll(list);
            return normalized;
        }

        public static List<EngineDeckPreset> ReplaceAll(IEnumerable<EngineDeckPreset> decks)
        {
            var list = new List<EngineDeckPreset>();
            if (decks != null)
            {
                foreach (EngineDeckPreset d in decks)
                {
                    EngineDeckPreset norm = NormalizeDeck(d);
                    if (norm != null) list.Add(norm);
                }
            }
            WriteAll(list);
            return list;
        }

        public static bool DeleteDeck(string deckId)
        {
            if (string.IsNullOrEmpty(deckId)) return false;
            List<EngineDeckPreset> list = LoadAll();
            int removed = list.RemoveAll(x => string.Equals(x.id, deckId, StringComparison.OrdinalIgnoreCase));
            if (removed <= 0) return false;
            WriteAll(list);
            return true;
        }

        public static EngineDeckPreset CreateEmptyDraft(string customName = null)
        {
            string name = SanitizeName(customName, "เด็คของฉัน");
            return new EngineDeckPreset
            {
                id = GenerateCustomId(),
                name = name,
                nameEn = name,
                description = "เด็คจัดเอง 40 ใบ",
                descriptionEn = "Custom 40-card deck",
                color = "COLORLESS",
                colors = new List<string>(),
                accentColor = "#e2b857",
                isCustom = true,
                cardIds = new List<string>()
            };
        }

        public static EngineDeckPreset CreateCloneFromPreset(EngineDeckPreset source, string customName = null)
        {
            string baseName = !string.IsNullOrEmpty(source?.name) ? source.name : (source?.nameEn ?? "เด็ค");
            string name = SanitizeName(string.IsNullOrWhiteSpace(customName) ? $"{baseName} (คัดลอก)" : customName, "เด็คของฉัน");
            var clone = new EngineDeckPreset
            {
                id = GenerateCustomId(),
                name = name,
                nameEn = name,
                description = source?.description ?? "เด็คจัดเอง 40 ใบ",
                descriptionEn = source?.descriptionEn ?? "Custom 40-card deck",
                color = source?.color ?? "COLORLESS",
                colors = source?.colors != null ? new List<string>(source.colors) : new List<string>(),
                accentColor = source?.accentColor ?? "#e2b857",
                isCustom = true,
                cardIds = source?.cardIds != null ? new List<string>(source.cardIds) : new List<string>()
            };
            return NormalizeDeck(clone);
        }

        private static EngineDeckPreset NormalizeDeck(EngineDeckPreset raw)
        {
            if (raw == null) return null;
            string id = (raw.id ?? string.Empty).Trim();
            if (!ValidDeckIdRegex.IsMatch(id))
                id = GenerateCustomId();

            string name = SanitizeName(raw.name, "เด็คของฉัน");
            string nameEn = SanitizeName(string.IsNullOrWhiteSpace(raw.nameEn) ? name : raw.nameEn, name);
            string desc = SanitizeText(raw.description, 160, "เด็คจัดเอง 40 ใบ");
            string descEn = SanitizeText(string.IsNullOrWhiteSpace(raw.descriptionEn) ? desc : raw.descriptionEn, 160, desc);

            var cleanIds = new List<string>();
            if (raw.cardIds != null)
            {
                for (int i = 0; i < raw.cardIds.Count; i++)
                {
                    string cid = raw.cardIds[i];
                    if (string.IsNullOrWhiteSpace(cid)) continue;
                    EngineCardDefinition def = StreamingCardCatalog.GetCard(cid);
                    if (def != null && def.collectible && !def.retired)
                        cleanIds.Add(cid);
                }
            }

            List<string> derivedColors = DeckCodeCodec.DeriveDeckColors(cleanIds);
            string primaryColor = derivedColors.Count > 1
                ? "MULTI"
                : (derivedColors.Count == 1 ? derivedColors[0] : "COLORLESS");

            string accent = derivedColors.Count > 0
                ? $"#{ColorUtility.ToHtmlStringRGB(StreamingCardCatalog.GetManaUnityColor(derivedColors[0]))}"
                : "#e2b857";

            return new EngineDeckPreset
            {
                id = id,
                name = name,
                nameEn = nameEn,
                description = desc,
                descriptionEn = descEn,
                color = primaryColor,
                colors = derivedColors,
                accentColor = accent,
                isCustom = true,
                cardIds = cleanIds
            };
        }

        private static void WriteAll(List<EngineDeckPreset> decks)
        {
            string path = StorageFilePath;
            string dir = Path.GetDirectoryName(path);
            if (!string.IsNullOrEmpty(dir) && !Directory.Exists(dir))
                Directory.CreateDirectory(dir);

            string json = JsonConvert.SerializeObject(new StoredDecksEnvelope { decks = decks ?? new List<EngineDeckPreset>() }, Formatting.Indented);
            string tmpPath = path + ".tmp";
            File.WriteAllText(tmpPath, json);
            if (File.Exists(path))
                File.Replace(tmpPath, path, null);
            else
                File.Move(tmpPath, path);
        }

        private static string GenerateCustomId()
        {
            long ms = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();
            string rand = Guid.NewGuid().ToString("N").Substring(0, 4);
            return $"custom_{ms}_{rand}";
        }

        private static string SanitizeName(string raw, string fallback) => SanitizeText(raw, 40, fallback);

        private static string SanitizeText(string raw, int maxLen, string fallback)
        {
            if (string.IsNullOrEmpty(raw)) return fallback;
            string cleaned = UnsafeTextRegex.Replace(raw, string.Empty).Trim();
            if (cleaned.Length > maxLen) cleaned = cleaned.Substring(0, maxLen);
            return string.IsNullOrEmpty(cleaned) ? fallback : cleaned;
        }
    }
}
