using System;
using System.Collections.Generic;
using System.Text;
using System.Text.RegularExpressions;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;
using Unity.Scripting.LifecycleManagement;

namespace ArcaneTavern.Cards
{
    public class CustomDeckValidationResult
    {
        public bool Valid { get; set; }
        public List<string> Errors { get; } = new List<string>();
        public List<string> Colors { get; } = new List<string>();
    }

    public class DeckCodeDecodeResult
    {
        public bool Ok { get; set; }
        public string Reason { get; set; } // "format" | "rules" | null
        public string Name { get; set; }
        public List<string> CardIds { get; } = new List<string>();
        public List<string> Colors { get; } = new List<string>();
        public List<string> Errors { get; } = new List<string>();
    }

    /// <summary>
    /// 100% cross-platform compatible ARCANE1: deck code encoder/decoder and 40-card rule validator,
    /// matching src/storage/deckCode.ts and src/storage/customDecks.ts byte-for-byte.
    /// </summary>
    [NoAutoStaticsCleanup]
    public static class DeckCodeCodec
    {
        public const string Prefix = "ARCANE1:";
        public const int MaxDeckCodeLength = 4096;
        public const int RequiredDeckSize = 40;

        public static readonly string[] CanonicalColorOrder =
        {
            "YELLOW", "WHITE", "BLUE", "BLACK", "RED", "GREEN", "GRAY"
        };

        private static readonly HashSet<string> CanonicalColorSet =
            new HashSet<string>(CanonicalColorOrder, StringComparer.Ordinal);

        private static readonly Regex Base64UrlRegex = new Regex("^[A-Za-z0-9_-]+$", RegexOptions.Compiled);
        private static readonly UTF8Encoding StrictUtf8 = new UTF8Encoding(false, true);

        public static int MaxCopiesForRarity(string rarity)
        {
            return rarity switch
            {
                "LEGENDARY" => 1,
                "EPIC" => 2,
                "RARE" => 3,
                _ => 4
            };
        }

        public static bool IsCanonicalColor(string color)
        {
            return !string.IsNullOrEmpty(color) && CanonicalColorSet.Contains(color);
        }

        public static List<string> DeriveDeckColors(IReadOnlyList<string> cardIds)
        {
            var found = new HashSet<string>(StringComparer.Ordinal);
            if (cardIds != null)
            {
                for (int i = 0; i < cardIds.Count; i++)
                {
                    EngineCardDefinition def = StreamingCardCatalog.GetCard(cardIds[i]);
                    if (def == null) continue;

                    if (def.colors != null && def.colors.Count > 0)
                    {
                        for (int c = 0; c < def.colors.Count; c++)
                        {
                            if (IsCanonicalColor(def.colors[c]))
                                found.Add(def.colors[c]);
                        }
                    }
                    else if (def.color != "COLORLESS" && def.color != "MULTI" && IsCanonicalColor(def.color))
                    {
                        found.Add(def.color);
                    }
                }
            }

            var result = new List<string>();
            for (int i = 0; i < CanonicalColorOrder.Length; i++)
            {
                if (found.Contains(CanonicalColorOrder[i]))
                    result.Add(CanonicalColorOrder[i]);
            }
            return result;
        }

        public static CustomDeckValidationResult ValidateCustomDeck(IReadOnlyList<string> cardIds)
        {
            var result = new CustomDeckValidationResult();
            int count = cardIds != null ? cardIds.Count : 0;

            if (count != RequiredDeckSize)
            {
                result.Errors.Add($"เด็คต้องมีการ์ดครบ {RequiredDeckSize} ใบ (ปัจจุบันมี {count} ใบ)");
            }

            if (cardIds != null)
            {
                var counts = new Dictionary<string, int>(StringComparer.Ordinal);
                var reportedOverLimit = new HashSet<string>(StringComparer.Ordinal);
                var colorSet = new HashSet<string>(StringComparer.Ordinal);

                for (int i = 0; i < cardIds.Count; i++)
                {
                    string cid = cardIds[i];
                    EngineCardDefinition def = StreamingCardCatalog.GetCard(cid);
                    if (def == null)
                    {
                        result.Errors.Add($"ไม่พบข้อมูลการ์ดรหัส \"{cid}\"");
                        continue;
                    }

                    string displayName = !string.IsNullOrEmpty(def.name) ? def.name : def.nameEn;
                    if (def.retired)
                    {
                        result.Errors.Add($"การ์ด \"{displayName}\" ถูกถอดออกแล้ว กรุณาเปลี่ยนเป็นใบอื่นก่อนเล่น");
                        continue;
                    }
                    if (!def.collectible)
                    {
                        result.Errors.Add($"การ์ด \"{displayName}\" ({cid}) เป็นการ์ดพิเศษที่ไม่สามารถใส่ในเด็คได้");
                    }

                    counts.TryGetValue(cid, out int prev);
                    int nextCount = prev + 1;
                    counts[cid] = nextCount;

                    int maxCopies = MaxCopiesForRarity(def.rarity);
                    if (nextCount > maxCopies && reportedOverLimit.Add(cid))
                    {
                        result.Errors.Add($"การ์ด \"{displayName}\" ใส่ได้สูงสุด {maxCopies} ใบ");
                    }

                    if (def.colors != null && def.colors.Count > 0)
                    {
                        for (int c = 0; c < def.colors.Count; c++)
                        {
                            if (IsCanonicalColor(def.colors[c]))
                                colorSet.Add(def.colors[c]);
                        }
                    }
                    else if (def.color != "COLORLESS" && def.color != "MULTI" && IsCanonicalColor(def.color))
                    {
                        colorSet.Add(def.color);
                    }
                }

                for (int i = 0; i < CanonicalColorOrder.Length; i++)
                {
                    if (colorSet.Contains(CanonicalColorOrder[i]))
                        result.Colors.Add(CanonicalColorOrder[i]);
                }
            }

            result.Valid = result.Errors.Count == 0;
            return result;
        }

        public static string Encode(string name, IReadOnlyList<string> cardIds)
        {
            string cleanName = (name ?? string.Empty).Trim();
            if (cleanName.Length > 120) cleanName = cleanName.Substring(0, 120);

            var idsList = new List<string>();
            if (cardIds != null)
            {
                for (int i = 0; i < cardIds.Count; i++)
                    idsList.Add(cardIds[i] ?? string.Empty);
            }

            string json = JsonConvert.SerializeObject(new object[] { cleanName, idsList }, Formatting.None);
            byte[] bytes = Encoding.UTF8.GetBytes(json);
            string base64Url = Convert.ToBase64String(bytes)
                .Replace('+', '-')
                .Replace('/', '_')
                .TrimEnd('=');

            return Prefix + base64Url;
        }

        public static DeckCodeDecodeResult Decode(string raw)
        {
            string code = (raw ?? string.Empty).Trim();
            if (!code.StartsWith(Prefix, StringComparison.Ordinal) || code.Length > MaxDeckCodeLength)
                return new DeckCodeDecodeResult { Ok = false, Reason = "format" };

            string encoded = code.Substring(Prefix.Length);
            if (!Base64UrlRegex.IsMatch(encoded))
                return new DeckCodeDecodeResult { Ok = false, Reason = "format" };

            try
            {
                string b64 = encoded.Replace('-', '+').Replace('_', '/');
                int mod = b64.Length % 4;
                if (mod == 2) b64 += "==";
                else if (mod == 3) b64 += "=";
                else if (mod == 1) return new DeckCodeDecodeResult { Ok = false, Reason = "format" };

                byte[] bytes = Convert.FromBase64String(b64);
                string json = StrictUtf8.GetString(bytes);

                JToken token = JToken.Parse(json);
                if (token is not JArray root || root.Count != 2)
                    return new DeckCodeDecodeResult { Ok = false, Reason = "format" };

                if (root[0].Type != JTokenType.String || root[1] is not JArray idArray)
                    return new DeckCodeDecodeResult { Ok = false, Reason = "format" };

                string decodedName = root[0].Value<string>() ?? string.Empty;
                if (decodedName.Length > 120 || idArray.Count > 100)
                    return new DeckCodeDecodeResult { Ok = false, Reason = "format" };

                var ids = new List<string>(idArray.Count);
                for (int i = 0; i < idArray.Count; i++)
                {
                    if (idArray[i].Type != JTokenType.String)
                        return new DeckCodeDecodeResult { Ok = false, Reason = "format" };
                    string idVal = idArray[i].Value<string>() ?? string.Empty;
                    if (idVal.Length > 120)
                        return new DeckCodeDecodeResult { Ok = false, Reason = "format" };
                    ids.Add(idVal);
                }

                CustomDeckValidationResult val = ValidateCustomDeck(ids);
                if (!val.Valid)
                {
                    var rulesRes = new DeckCodeDecodeResult { Ok = false, Reason = "rules", Name = decodedName.Trim() };
                    rulesRes.Errors.AddRange(val.Errors);
                    return rulesRes;
                }

                var okRes = new DeckCodeDecodeResult
                {
                    Ok = true,
                    Name = decodedName.Trim()
                };
                okRes.CardIds.AddRange(ids);
                okRes.Colors.AddRange(val.Colors);
                return okRes;
            }
            catch
            {
                return new DeckCodeDecodeResult { Ok = false, Reason = "format" };
            }
        }
    }
}
