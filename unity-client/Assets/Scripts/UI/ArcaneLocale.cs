using System;
using System.Collections.Generic;
using System.IO;
using Newtonsoft.Json;
using Unity.Scripting.LifecycleManagement;
using UnityEngine;
using ArcaneTavern.Cards;
using ArcaneTavern.Net;

namespace ArcaneTavern.UI
{
    [Serializable]
    internal class BuildInfoData
    {
        public string version = "0.1.0";
        public string commit = "local";
        public string builtAt = "";
    }

    [Serializable]
    internal class I18nPayloadData
    {
        public Dictionary<string, string> labels = new Dictionary<string, string>();
        public Dictionary<string, string> descriptions = new Dictionary<string, string>();
    }

    /// <summary>
    /// Handles TH/EN UI & card localization from StreamingAssets/Data/i18n-en.json
    /// plus authoritative build version metadata from build-info.json.
    /// </summary>
    [AutoStaticsCleanup]
    public static partial class ArcaneLocale
    {
        private const string PrefKey = "arcane_ui_locale";

        private static bool _loaded;
        private static string _locale = "th";
        private static string _buildLabel = "v0.1.0";
        private static string _builtAt = "";
        private static readonly Dictionary<string, string> _labels = new Dictionary<string, string>(StringComparer.Ordinal);
        private static readonly Dictionary<string, string> _descriptions = new Dictionary<string, string>(StringComparer.Ordinal);

        public static event Action OnLocaleChanged;

        public static string CurrentLocale
        {
            get
            {
                EnsureLoaded();
                return _locale;
            }
        }

        public static bool IsEnglish => CurrentLocale == "en";

        public static string BuildVersionLabel
        {
            get
            {
                EnsureLoaded();
                return _buildLabel;
            }
        }

        public static string BuildBuiltAt
        {
            get
            {
                EnsureLoaded();
                return _builtAt;
            }
        }

        public static void Reload()
        {
            _loaded = false;
            EnsureLoaded();
            OnLocaleChanged?.Invoke();
        }

        public static void EnsureLoaded()
        {
            if (_loaded) return;
            _loaded = true;

            string saved = PlayerPrefs.GetString(PrefKey, "th");
            _locale = string.Equals(saved, "en", StringComparison.OrdinalIgnoreCase) ? "en" : "th";

            string buildPath = PatchableAssetPaths.ResolveDataFile("build-info.json");
            if (File.Exists(buildPath))
            {
                try
                {
                    var info = JsonConvert.DeserializeObject<BuildInfoData>(File.ReadAllText(buildPath));
                    if (info != null)
                    {
                        string v = string.IsNullOrEmpty(info.version) ? "0.1.0" : info.version;
                        string c = string.IsNullOrEmpty(info.commit) ? "local" : info.commit;
                        _buildLabel = $"v{v} · {c}";
                        _builtAt = info.builtAt ?? "";
                    }
                }
                catch (Exception ex)
                {
                    Debug.LogWarning($"[ArcaneLocale] Failed parsing build-info.json: {ex.Message}");
                }
            }

            string i18nPath = PatchableAssetPaths.ResolveDataFile("i18n-en.json");
            _labels.Clear();
            _descriptions.Clear();
            if (File.Exists(i18nPath))
            {
                try
                {
                    var data = JsonConvert.DeserializeObject<I18nPayloadData>(File.ReadAllText(i18nPath));
                    if (data?.labels != null)
                    {
                        foreach (var kv in data.labels)
                        {
                            if (!string.IsNullOrEmpty(kv.Key) && kv.Value != null)
                                _labels[kv.Key] = kv.Value;
                        }
                    }
                    if (data?.descriptions != null)
                    {
                        foreach (var kv in data.descriptions)
                        {
                            if (!string.IsNullOrEmpty(kv.Key) && kv.Value != null)
                                _descriptions[kv.Key] = kv.Value;
                        }
                    }
                }
                catch (Exception ex)
                {
                    Debug.LogWarning($"[ArcaneLocale] Failed parsing i18n-en.json: {ex.Message}");
                }
            }
        }

        public static void SetLocale(string locale)
        {
            EnsureLoaded();
            string next = string.Equals(locale, "en", StringComparison.OrdinalIgnoreCase) ? "en" : "th";
            if (_locale == next) return;
            _locale = next;
            PlayerPrefs.SetString(PrefKey, _locale);
            PlayerPrefs.Save();
            OnLocaleChanged?.Invoke();
        }

        public static void ToggleLocale()
        {
            SetLocale(IsEnglish ? "th" : "en");
        }

        public static string T(string th, string en = null)
        {
            EnsureLoaded();
            if (_locale != "en") return th;
            if (!string.IsNullOrEmpty(en)) return en;
            if (!string.IsNullOrEmpty(th) && _labels.TryGetValue(th, out string mapped) && !string.IsNullOrEmpty(mapped))
                return mapped;
            return th;
        }

        public static string GetCardName(EngineCardDefinition card)
        {
            if (card == null) return "";
            if (!IsEnglish) return !string.IsNullOrEmpty(card.name) ? card.name : (card.nameEn ?? card.id);
            return !string.IsNullOrEmpty(card.nameEn) ? card.nameEn : (card.name ?? card.id);
        }

        public static string GetCardDescription(EngineCardDefinition card)
        {
            if (card == null) return "";
            EnsureLoaded();
            if (!IsEnglish) return card.description ?? "";
            if (!string.IsNullOrEmpty(card.descriptionEn)) return card.descriptionEn;
            if (!string.IsNullOrEmpty(card.id) && _descriptions.TryGetValue(card.id, out string desc) && !string.IsNullOrEmpty(desc))
                return desc;
            return card.description ?? "";
        }
    }
}
