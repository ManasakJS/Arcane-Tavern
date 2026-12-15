using System;
using System.Collections;
using System.Collections.Generic;
using System.IO;
using System.Text;
using Newtonsoft.Json;
using Unity.Scripting.LifecycleManagement;
using UnityEngine;
using UnityEngine.Networking;
using ArcaneTavern.Net;

namespace ArcaneTavern.Cards
{
    public class PackCatalogItem
    {
        public string Kind;
        public string NameTh;
        public string NameEn;
        public int Price1;
        public int Price10;
        public Color AccentColor;
    }

    public class PackDropDto
    {
        public string card;
        public int gold;
        public bool isNew;
    }

    public class PackInventoryDto
    {
        public int version;
        public int pity;
        public Dictionary<string, int> packs = new Dictionary<string, int>();
        public Dictionary<string, int> cards = new Dictionary<string, int>();
        public List<PackDropDto> reveals = new List<PackDropDto>();
    }

    public class PackViewDto
    {
        public bool ok = true;
        public PackInventoryDto inventory = new PackInventoryDto();
        public int gold = 200;
        public string issue;
    }

    /// <summary>
    /// Implements the 8-Pack Shop (Standard + 7 Mana Colors) matching src/engine/packs.ts and server/packs.ts:
    /// 5 cards per pack, guaranteed Rare+ in slot 5, pity at 29 -> guaranteed Legendary at pack 30,
    /// duplicate protection within tier, and gold refunds (2/4/6/10).
    /// Calls /api/packs when signed in to Firebase; settles locally atomically for Guest sessions.
    /// </summary>
    [AutoStaticsCleanup]
    public static partial class PackShopService
    {
        private const string InventoryFileName = "pack_inventory_v1.json";
        private const int StarterGold = 200;

        private static PackViewDto _cachedView;
        private static System.Random _rng;

        private static readonly PackCatalogItem[] Catalog =
        {
            new PackCatalogItem { Kind = "STANDARD", NameTh = "แพ็กมาตรฐาน (Standard)", NameEn = "Standard Pack", Price1 = 20, Price10 = 190, AccentColor = new Color(0.92f, 0.78f, 0.36f, 1f) },
            new PackCatalogItem { Kind = "RED", NameTh = "แพ็กสีแดง (Ember)", NameEn = "Red Pack", Price1 = 30, Price10 = 290, AccentColor = new Color(0.94f, 0.36f, 0.28f, 1f) },
            new PackCatalogItem { Kind = "BLUE", NameTh = "แพ็กสีฟ้า (Ocean)", NameEn = "Blue Pack", Price1 = 30, Price10 = 290, AccentColor = new Color(0.32f, 0.70f, 0.98f, 1f) },
            new PackCatalogItem { Kind = "GREEN", NameTh = "แพ็กสีเขียว (Verdant)", NameEn = "Green Pack", Price1 = 30, Price10 = 290, AccentColor = new Color(0.34f, 0.84f, 0.44f, 1f) },
            new PackCatalogItem { Kind = "WHITE", NameTh = "แพ็กสีขาว (Light)", NameEn = "White Pack", Price1 = 30, Price10 = 290, AccentColor = new Color(0.95f, 0.92f, 0.78f, 1f) },
            new PackCatalogItem { Kind = "BLACK", NameTh = "แพ็กสีดำ (Shadow)", NameEn = "Black Pack", Price1 = 30, Price10 = 290, AccentColor = new Color(0.70f, 0.46f, 0.94f, 1f) },
            new PackCatalogItem { Kind = "YELLOW", NameTh = "แพ็กสีเหลือง (Citadel)", NameEn = "Yellow Pack", Price1 = 30, Price10 = 290, AccentColor = new Color(0.98f, 0.82f, 0.24f, 1f) },
            new PackCatalogItem { Kind = "GRAY", NameTh = "แพ็กสีเทา (Chronos)", NameEn = "Gray Pack", Price1 = 30, Price10 = 290, AccentColor = new Color(0.72f, 0.78f, 0.86f, 1f) },
        };

        public static IReadOnlyList<PackCatalogItem> GetCatalog() => Catalog;

        public static string LocalFilePath => Path.Combine(Application.persistentDataPath, InventoryFileName);

        public static PackViewDto GetView()
        {
            if (_cachedView == null)
                _cachedView = LoadLocal();
            return _cachedView;
        }

        public static IEnumerator CoFetchServerPacks(FirebaseAuthService auth, Action<bool, PackViewDto, string> onDone)
        {
            if (auth == null || !auth.IsSignedIn)
            {
                onDone?.Invoke(true, GetView(), null);
                yield break;
            }

            using UnityWebRequest req = UnityWebRequest.Get($"{auth.HttpBaseUrl}/api/packs");
            req.SetRequestHeader("Authorization", $"Bearer {auth.IdToken}");
            yield return req.SendWebRequest();

            if (req.result != UnityWebRequest.Result.Success)
            {
                onDone?.Invoke(false, GetView(), $"ใช้คลังในเครื่อง ({req.responseCode})");
                yield break;
            }

            try
            {
                var remote = JsonConvert.DeserializeObject<PackViewDto>(req.downloadHandler.text);
                if (remote != null && remote.ok && remote.inventory != null)
                {
                    _cachedView = NormalizeView(remote);
                    onDone?.Invoke(true, _cachedView, null);
                    yield break;
                }
            }
            catch (Exception ex)
            {
                onDone?.Invoke(false, GetView(), ex.Message);
                yield break;
            }
            onDone?.Invoke(false, GetView(), "Invalid server pack response");
        }

        public static IEnumerator CoExecuteOrder(
            FirebaseAuthService auth,
            string action,
            string kind,
            int count,
            Action<bool, PackViewDto, string> onDone)
        {
            if (auth != null && auth.IsSignedIn)
            {
                PackViewDto cur = GetView();
                string payload = JsonConvert.SerializeObject(new
                {
                    action,
                    kind,
                    count,
                    version = cur.inventory.version,
                    id = Guid.NewGuid().ToString()
                });

                using UnityWebRequest req = new UnityWebRequest($"{auth.HttpBaseUrl}/api/packs", UnityWebRequest.kHttpVerbPOST);
                req.uploadHandler = new UploadHandlerRaw(Encoding.UTF8.GetBytes(payload));
                req.downloadHandler = new DownloadHandlerBuffer();
                req.SetRequestHeader("Content-Type", "application/json");
                req.SetRequestHeader("Authorization", $"Bearer {auth.IdToken}");
                yield return req.SendWebRequest();

                if (req.result == UnityWebRequest.Result.Success)
                {
                    try
                    {
                        var remote = JsonConvert.DeserializeObject<PackViewDto>(req.downloadHandler.text);
                        if (remote != null && remote.ok && remote.inventory != null)
                        {
                            _cachedView = NormalizeView(remote);
                            onDone?.Invoke(string.IsNullOrEmpty(remote.issue), _cachedView, FormatIssue(remote.issue));
                            yield break;
                        }
                    }
                    catch (Exception ex)
                    {
                        onDone?.Invoke(false, GetView(), ex.Message);
                        yield break;
                    }
                }
            }

            // Local authoritative-exact fallback for Guest / non-Firebase dev servers
            PackViewDto res = ExecuteLocalOrder(action, kind, count);
            onDone?.Invoke(string.IsNullOrEmpty(res.issue), res, FormatIssue(res.issue));
        }

        public static PackViewDto ExecuteLocalOrder(string action, string kind, int count)
        {
            PackViewDto view = GetView();
            view.issue = null;

            if ((action != "buy" && action != "open") || (count != 1 && count != 10))
            {
                view.issue = "invalid";
                return view;
            }

            PackCatalogItem item = FindCatalogItem(kind);
            if (item == null)
            {
                view.issue = "invalid";
                return view;
            }

            view.inventory.packs.TryGetValue(kind, out int stock);
            int price = count == 10 ? item.Price10 : item.Price1;

            if (action == "buy")
            {
                if (view.gold < price)
                {
                    view.issue = "funds";
                    return view;
                }
                view.gold -= price;
                view.inventory.packs[kind] = stock + count;
                view.inventory.version++;
                view.inventory.reveals = new List<PackDropDto>();
                SaveLocal(view);
                return view;
            }

            if (stock < count)
            {
                view.issue = "stock";
                return view;
            }

            List<EngineCardDefinition> pool = BuildEligiblePool(kind);
            if (pool.Count == 0)
            {
                view.issue = "invalid";
                return view;
            }

            _rng ??= new System.Random();
            view.inventory.packs[kind] = stock - count;
            view.inventory.version++;
            view.inventory.reveals = new List<PackDropDto>(count * 5);

            for (int p = 0; p < count; p++)
            {
                bool hadRare = false;
                bool hadLegendary = false;
                for (int slot = 0; slot < 5; slot++)
                {
                    int roll = _rng.Next(100);
                    string tier;
                    if (roll < 2 || (slot == 4 && !hadLegendary && view.inventory.pity >= 29))
                        tier = "LEGENDARY";
                    else if (roll < 10)
                        tier = "EPIC";
                    else if (roll < 35 || (slot == 4 && !hadRare))
                        tier = "RARE";
                    else
                        tier = "COMMON";

                    if (tier != "COMMON") hadRare = true;
                    if (tier == "LEGENDARY") hadLegendary = true;

                    EngineCardDefinition picked = PickCardForTier(pool, tier);
                    if (picked == null) picked = pool[_rng.Next(pool.Count)];

                    view.inventory.cards.TryGetValue(picked.id, out int owned);
                    bool isNew = owned == 0;
                    int credit = isNew ? 0 : GetRefundAmount(picked.rarity);
                    if (isNew)
                        view.inventory.cards[picked.id] = 1;
                    view.gold += credit;

                    view.inventory.reveals.Add(new PackDropDto
                    {
                        card = picked.id,
                        gold = credit,
                        isNew = isNew
                    });
                }
                view.inventory.pity = hadLegendary ? 0 : view.inventory.pity + 1;
            }

            SaveLocal(view);
            return view;
        }

        private static EngineCardDefinition PickCardForTier(List<EngineCardDefinition> pool, string tier)
        {
            var tierChoices = new List<EngineCardDefinition>();
            var unownedChoices = new List<EngineCardDefinition>();
            for (int i = 0; i < pool.Count; i++)
            {
                EngineCardDefinition c = pool[i];
                string r = string.IsNullOrEmpty(c.rarity) ? "COMMON" : c.rarity.ToUpperInvariant();
                if (r != tier) continue;
                tierChoices.Add(c);
                if (!_cachedView.inventory.cards.TryGetValue(c.id, out int cnt) || cnt == 0)
                    unownedChoices.Add(c);
            }

            if (unownedChoices.Count > 0) return unownedChoices[_rng.Next(unownedChoices.Count)];
            if (tierChoices.Count > 0) return tierChoices[_rng.Next(tierChoices.Count)];
            return null;
        }

        private static List<EngineCardDefinition> BuildEligiblePool(string kind)
        {
            var all = StreamingCardCatalog.GetAllCards();
            var pool = new List<EngineCardDefinition>();
            for (int i = 0; i < all.Count; i++)
            {
                EngineCardDefinition c = all[i];
                if (c == null || !c.collectible || c.retired) continue;
                if (kind == "STANDARD" || string.Equals(c.color, kind, StringComparison.OrdinalIgnoreCase))
                    pool.Add(c);
            }
            return pool;
        }

        private static int GetRefundAmount(string rarity)
        {
            return (rarity ?? "COMMON").ToUpperInvariant() switch
            {
                "LEGENDARY" => 10,
                "EPIC" => 6,
                "RARE" => 4,
                _ => 2
            };
        }

        private static PackCatalogItem FindCatalogItem(string kind)
        {
            for (int i = 0; i < Catalog.Length; i++)
            {
                if (string.Equals(Catalog[i].Kind, kind, StringComparison.OrdinalIgnoreCase))
                    return Catalog[i];
            }
            return null;
        }

        private static string FormatIssue(string issue)
        {
            return issue switch
            {
                "funds" => "ทองไม่เพียงพอสำหรับซื้อซองนี้",
                "stock" => "ไม่มีซองประเภทนี้ในคลัง กรุณาซื้อซองก่อน",
                "changed" => "ข้อมูลคลังถูกอัปเดตจากอุปกรณ์อื่น กรุณาลองใหม่",
                _ => issue
            };
        }

        private static PackViewDto LoadLocal()
        {
            try
            {
                string path = LocalFilePath;
                if (!File.Exists(path))
                    return NormalizeView(new PackViewDto { gold = StarterGold });
                var parsed = JsonConvert.DeserializeObject<PackViewDto>(File.ReadAllText(path));
                return NormalizeView(parsed ?? new PackViewDto { gold = StarterGold });
            }
            catch
            {
                return NormalizeView(new PackViewDto { gold = StarterGold });
            }
        }

        private static PackViewDto NormalizeView(PackViewDto v)
        {
            v.inventory ??= new PackInventoryDto();
            v.inventory.packs ??= new Dictionary<string, int>();
            v.inventory.cards ??= new Dictionary<string, int>();
            v.inventory.reveals ??= new List<PackDropDto>();
            v.gold = Math.Max(0, v.gold);
            return v;
        }

        private static void SaveLocal(PackViewDto view)
        {
            string path = LocalFilePath;
            string dir = Path.GetDirectoryName(path);
            if (!string.IsNullOrEmpty(dir) && !Directory.Exists(dir))
                Directory.CreateDirectory(dir);

            string json = JsonConvert.SerializeObject(view, Formatting.Indented);
            string tmp = path + ".tmp";
            File.WriteAllText(tmp, json);
            if (File.Exists(path))
                File.Replace(tmp, path, null);
            else
                File.Move(tmp, path);
        }
    }
}
