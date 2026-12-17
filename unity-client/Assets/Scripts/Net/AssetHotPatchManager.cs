using System;
using System.Collections;
using System.Collections.Generic;
using System.IO;
using System.IO.Compression;
using System.Security.Cryptography;
using System.Text;
using System.Threading.Tasks;
using ArcaneTavern.Audio;
using ArcaneTavern.Cards;
using ArcaneTavern.UI;
using Newtonsoft.Json;
using UnityEngine;
using UnityEngine.Networking;
using UnityEngine.UI;

namespace ArcaneTavern.Net
{
    internal class HotPatchConfigData
    {
        public string releaseBaseUrl;
    }

    internal class HotPatchBundleEntry
    {
        public string id;
        public string assetName;
        public string sha256;
        public string contentHash;
        public long sizeBytes;
        public string targetSubdir;
        public string downloadUrl;
    }

    internal class HotPatchManifestData
    {
        public int schemaVersion;
        public string version;
        public string buildTimeUtc;
        public List<HotPatchBundleEntry> bundles;
        public List<string> deletedPaths;
    }

    internal class HotPatchStateData
    {
        public string version = "0.0.0";
        public Dictionary<string, string> installedBundles = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
    }

    /// <summary>
    /// Layer 2 In-Game Hot-Patcher: checks hotpatch-manifest.json on GitHub Releases,
    /// delta-downloads Data / CardArt / Audio zip bundles with SHA-256 verification into
    /// persistentDataPath/HotPatch, reloads runtime catalogs, and blocks play until synced.
    /// </summary>
    public class AssetHotPatchManager : MonoBehaviour
    {
        private const string DefaultReleaseBaseUrl = "https://github.com/ManasakJS/Arcane-Tavern/releases/latest/download/";
        private const string StateFileName = "hotpatch-state.json";

        [SerializeField] private bool enforceInEditor = false;

        public bool IsReady { get; private set; }
        public event Action OnHotPatchCompleted;

        private GameObject _overlayCanvasGo;
        private Text _statusText;
        private Text _detailText;
        private RectTransform _progressFillRect;
        private GameObject _errorActionsRow;
        private Button _retryButton;
        private Button _exitButton;
        private Coroutine _activeRoutine;

        private void Start()
        {
            // The launcher requests a data refresh only after a successful update check.
            if (LocalServerBootstrap.OfflineLaunch ||
                (!Application.isEditor && !Array.Exists(Environment.GetCommandLineArgs(), a => a == "--check-updates")))
            {
                IsReady = true;
                OnHotPatchCompleted?.Invoke();
                return;
            }
#if UNITY_EDITOR
            if (!enforceInEditor)
            {
                IsReady = true;
                OnHotPatchCompleted?.Invoke();
                return;
            }
#endif
            EnsureOverlayBuilt();
            StartHotPatchCheck();
        }

        public void StartHotPatchCheck()
        {
            if (_activeRoutine != null)
                StopCoroutine(_activeRoutine);
            _activeRoutine = StartCoroutine(CoRunHotPatch());
        }

        private IEnumerator CoRunHotPatch()
        {
            SetOverlayState(0.05f, "กำลังตรวจสอบอัปเดตข้อมูลเกม...", "กำลังเชื่อมต่อ GitHub Releases", false, false);

            string baseUrl = ResolveReleaseBaseUrl();
            string manifestUrl = $"{baseUrl}hotpatch-manifest.json?ts={DateTimeOffset.UtcNow.ToUnixTimeSeconds()}";

            HotPatchManifestData manifest = null;
            using (UnityWebRequest req = UnityWebRequest.Get(manifestUrl))
            {
                req.timeout = 20;
                req.SetRequestHeader("Cache-Control", "no-cache");
                yield return req.SendWebRequest();

                if (req.result != UnityWebRequest.Result.Success)
                {
                    FailAndBlock($"ไม่สามารถดึง hotpatch-manifest.json ได้ ({req.error} / HTTP {req.responseCode})");
                    yield break;
                }

                try
                {
                    string raw = (req.downloadHandler.text ?? string.Empty).TrimStart('\uFEFF').Trim();
                    manifest = JsonConvert.DeserializeObject<HotPatchManifestData>(raw);
                }
                catch (Exception ex)
                {
                    FailAndBlock($"รูปแบบไฟล์ hotpatch-manifest.json ไม่ถูกต้อง: {ex.Message}");
                    yield break;
                }
            }

            if (manifest == null || manifest.bundles == null)
            {
                FailAndBlock("ไม่พบรายการแพตช์ข้อมูลใน hotpatch-manifest.json");
                yield break;
            }

            HotPatchStateData localState = LoadLocalState();
            string remoteVer = string.IsNullOrWhiteSpace(manifest.version) ? "latest" : manifest.version.Trim();

            var toUpdate = new List<HotPatchBundleEntry>();
            for (int i = 0; i < manifest.bundles.Count; i++)
            {
                HotPatchBundleEntry b = manifest.bundles[i];
                if (b == null || string.IsNullOrWhiteSpace(b.id) || string.IsNullOrWhiteSpace(b.assetName) || string.IsNullOrWhiteSpace(b.sha256))
                    continue;

                localState.installedBundles.TryGetValue(b.id, out string installedHash);
                if (!string.Equals(installedHash, b.sha256.Trim(), StringComparison.OrdinalIgnoreCase))
                    toUpdate.Add(b);
            }

            bool updatedAny = false;
            if (toUpdate.Count > 0)
            {
                Directory.CreateDirectory(PatchableAssetPaths.HotPatchRoot);

                for (int i = 0; i < toUpdate.Count; i++)
                {
                    HotPatchBundleEntry b = toUpdate[i];
                    string zipUrl = !string.IsNullOrWhiteSpace(b.downloadUrl)
                        ? b.downloadUrl.Trim()
                        : $"{baseUrl}{Uri.EscapeDataString(b.assetName)}";
                    string tempZip = Path.Combine(Application.temporaryCachePath, $"hotpatch_{b.id}_{Guid.NewGuid():N}.zip");

                    SetOverlayState(
                        0.10f + 0.65f * ((float)i / toUpdate.Count),
                        $"กำลังดาวน์โหลดข้อมูลเสริม ({i + 1}/{toUpdate.Count}): {b.id}",
                        $"{b.assetName} ({b.sizeBytes / (1024f * 1024f):0.0} MB)",
                        false,
                        false);

                    using (UnityWebRequest dl = new UnityWebRequest(zipUrl, UnityWebRequest.kHttpVerbGET))
                    {
                        dl.downloadHandler = new DownloadHandlerFile(tempZip) { removeFileOnAbort = true };
                        dl.timeout = 180;
                        UnityWebRequestAsyncOperation op = dl.SendWebRequest();
                        while (!op.isDone)
                        {
                            float sub = (i + dl.downloadProgress) / toUpdate.Count;
                            SetOverlayState(
                                0.10f + 0.65f * sub,
                                $"กำลังดาวน์โหลดข้อมูลเสริม ({i + 1}/{toUpdate.Count}): {b.id}",
                                $"{b.assetName} ({Mathf.RoundToInt(dl.downloadProgress * 100f)}%)",
                                false,
                                false);
                            yield return null;
                        }

                        if (dl.result != UnityWebRequest.Result.Success)
                        {
                            SafeDeleteFile(tempZip);
                            FailAndBlock($"ดาวน์โหลด {b.assetName} ไม่สำเร็จ ({dl.error} / HTTP {dl.responseCode})");
                            yield break;
                        }
                    }

                    SetOverlayState(0.78f, "กำลังตรวจสอบ SHA-256 และแตกไฟล์ข้อมูล...", b.assetName, false, false);
                    yield return null;

                    string targetDir = string.IsNullOrWhiteSpace(b.targetSubdir)
                        ? PatchableAssetPaths.HotPatchRoot
                        : Path.Combine(PatchableAssetPaths.HotPatchRoot, b.targetSubdir.Replace('/', Path.DirectorySeparatorChar));

                    string actualHash = null;
                    string workerError = null;
                    Task worker = Task.Run(() =>
                    {
                        try
                        {
                            actualHash = ComputeSha256(tempZip);
                            if (!string.Equals(actualHash, b.sha256.Trim(), StringComparison.OrdinalIgnoreCase))
                            {
                                workerError = $"ไฟล์ {b.assetName} เสียหายหรือ SHA-256 ไม่ตรงกัน";
                                return;
                            }
                            SafeExtractZip(tempZip, targetDir);
                        }
                        catch (Exception ex)
                        {
                            workerError = $"แตกไฟล์ {b.assetName} ไม่สำเร็จ: {ex.Message}";
                        }
                        finally
                        {
                            SafeDeleteFile(tempZip);
                        }
                    });

                    while (!worker.IsCompleted)
                        yield return null;

                    if (!string.IsNullOrEmpty(workerError))
                    {
                        FailAndBlock(workerError);
                        yield break;
                    }

                    localState.installedBundles[b.id] = actualHash;
                    updatedAny = true;
                }

                if (manifest.deletedPaths != null && manifest.deletedPaths.Count > 0)
                    ApplyDeletedPaths(PatchableAssetPaths.HotPatchRoot, manifest.deletedPaths);

                localState.version = remoteVer;
                SaveLocalState(localState);

                if (updatedAny)
                {
                    SetOverlayState(0.96f, "กำลังโหลดข้อมูลการ์ด ภาพ และเสียงชุดใหม่...", $"เวอร์ชัน {remoteVer}", false, false);
                    yield return null;
                    StreamingCardCatalog.Reload();
                    PveCampaignCatalog.Reload();
                    ArcaneLocale.Reload();
                    ArenaAudioManager audioMgr = FindAnyObjectByType<ArenaAudioManager>(FindObjectsInactive.Include);
                    if (audioMgr != null)
                        audioMgr.ClearClipCache();
                }
            }
            else if (!string.Equals(localState.version, remoteVer, StringComparison.Ordinal))
            {
                localState.version = remoteVer;
                SaveLocalState(localState);
            }

            SetOverlayState(1f, $"ข้อมูลเกมพร้อมใช้งานแล้ว ({remoteVer})", "กำลังเข้าสู่ Arcane Tavern 3D...", false, false);
            yield return null;

            _activeRoutine = null;
            if (_overlayCanvasGo != null)
            {
                Destroy(_overlayCanvasGo);
                _overlayCanvasGo = null;
            }

            IsReady = true;
            OnHotPatchCompleted?.Invoke();
        }

        private void FailAndBlock(string errorMessage)
        {
            _activeRoutine = null;
            IsReady = false;
            SetOverlayState(0f, "อัปเดตข้อมูลเกมไม่สำเร็จ — ไม่สามารถเข้าเล่นได้", errorMessage, true, true);
        }

        private static string ResolveReleaseBaseUrl()
        {
            string url = DefaultReleaseBaseUrl;
            try
            {
                string cfgPath = Path.GetFullPath(Path.Combine(Application.dataPath, "..", "patch-config.json"));
                if (File.Exists(cfgPath))
                {
                    string raw = (File.ReadAllText(cfgPath, Encoding.UTF8) ?? string.Empty).TrimStart('\uFEFF').Trim();
                    var cfg = JsonConvert.DeserializeObject<HotPatchConfigData>(raw);
                    if (cfg != null && !string.IsNullOrWhiteSpace(cfg.releaseBaseUrl))
                        url = cfg.releaseBaseUrl.Trim();
                }
            }
            catch
            {
                // Fall back to default GitHub Releases endpoint
            }

            if (!url.EndsWith("/", StringComparison.Ordinal))
                url += "/";
            return url;
        }

        private static HotPatchStateData LoadLocalState()
        {
            string statePath = Path.Combine(PatchableAssetPaths.HotPatchRoot, StateFileName);
            if (!File.Exists(statePath))
                return new HotPatchStateData();

            try
            {
                string raw = (File.ReadAllText(statePath, Encoding.UTF8) ?? string.Empty).TrimStart('\uFEFF').Trim();
                var parsed = JsonConvert.DeserializeObject<HotPatchStateData>(raw);
                if (parsed != null)
                {
                    if (parsed.installedBundles == null)
                        parsed.installedBundles = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
                    return parsed;
                }
            }
            catch
            {
                // Corrupt state file -> re-download cleanly
            }
            return new HotPatchStateData();
        }

        private static void SaveLocalState(HotPatchStateData state)
        {
            Directory.CreateDirectory(PatchableAssetPaths.HotPatchRoot);
            string statePath = Path.Combine(PatchableAssetPaths.HotPatchRoot, StateFileName);
            string tmpPath = statePath + ".tmp";
            File.WriteAllText(tmpPath, JsonConvert.SerializeObject(state, Formatting.Indented), Encoding.UTF8);
            if (File.Exists(statePath))
                File.Replace(tmpPath, statePath, null);
            else
                File.Move(tmpPath, statePath);
        }

        private static string ComputeSha256(string filePath)
        {
            using SHA256 sha = SHA256.Create();
            using FileStream fs = new FileStream(filePath, FileMode.Open, FileAccess.Read, FileShare.Read);
            byte[] hash = sha.ComputeHash(fs);
            var sb = new StringBuilder(hash.Length * 2);
            for (int i = 0; i < hash.Length; i++)
                sb.Append(hash[i].ToString("x2"));
            return sb.ToString();
        }

        private static void SafeExtractZip(string zipPath, string targetDir)
        {
            Directory.CreateDirectory(targetDir);
            string rootFull = Path.GetFullPath(targetDir).TrimEnd(Path.DirectorySeparatorChar) + Path.DirectorySeparatorChar;

            using ZipArchive archive = ZipFile.OpenRead(zipPath);
            foreach (ZipArchiveEntry entry in archive.Entries)
            {
                string destPath = Path.GetFullPath(Path.Combine(targetDir, entry.FullName));
                if (!destPath.StartsWith(rootFull, StringComparison.OrdinalIgnoreCase))
                    throw new InvalidDataException($"Unsafe archive path: {entry.FullName}");

                if (string.IsNullOrEmpty(entry.Name))
                {
                    Directory.CreateDirectory(destPath);
                    continue;
                }

                Directory.CreateDirectory(Path.GetDirectoryName(destPath));
                entry.ExtractToFile(destPath, true);
            }
        }

        private static void ApplyDeletedPaths(string hotPatchRoot, List<string> deletedPaths)
        {
            string rootFull = Path.GetFullPath(hotPatchRoot).TrimEnd(Path.DirectorySeparatorChar) + Path.DirectorySeparatorChar;
            for (int i = 0; i < deletedPaths.Count; i++)
            {
                string rel = deletedPaths[i];
                if (string.IsNullOrWhiteSpace(rel) || Path.IsPathRooted(rel) || rel.Contains(".."))
                    continue;

                string full = Path.GetFullPath(Path.Combine(hotPatchRoot, rel.Replace('/', Path.DirectorySeparatorChar)));
                if (!full.StartsWith(rootFull, StringComparison.OrdinalIgnoreCase))
                    continue;

                try
                {
                    if (File.Exists(full)) File.Delete(full);
                    else if (Directory.Exists(full)) Directory.Delete(full, true);
                }
                catch
                {
                    // Non-fatal cleanup skip
                }
            }
        }

        private static void SafeDeleteFile(string path)
        {
            try
            {
                if (!string.IsNullOrEmpty(path) && File.Exists(path))
                    File.Delete(path);
            }
            catch
            {
                // Ignore temp cleanup failure
            }
        }

        private void EnsureOverlayBuilt()
        {
            if (_overlayCanvasGo != null) return;

            Font font = ArenaFontProvider.GetFont();

            _overlayCanvasGo = new GameObject("HotPatchOverlayCanvas");
            Canvas canvas = _overlayCanvasGo.AddComponent<Canvas>();
            canvas.renderMode = RenderMode.ScreenSpaceOverlay;
            canvas.sortingOrder = 500;
            CanvasScaler scaler = _overlayCanvasGo.AddComponent<CanvasScaler>();
            scaler.uiScaleMode = CanvasScaler.ScaleMode.ScaleWithScreenSize;
            scaler.referenceResolution = new Vector2(1920f, 1080f);
            scaler.matchWidthOrHeight = 0.5f;
            _overlayCanvasGo.AddComponent<GraphicRaycaster>();

            // Full-screen blocker backdrop
            GameObject bgGo = new GameObject("Backdrop");
            bgGo.transform.SetParent(_overlayCanvasGo.transform, false);
            RectTransform bgRect = bgGo.AddComponent<RectTransform>();
            bgRect.anchorMin = Vector2.zero;
            bgRect.anchorMax = Vector2.one;
            bgRect.offsetMin = Vector2.zero;
            bgRect.offsetMax = Vector2.zero;
            Image bgImg = bgGo.AddComponent<Image>();
            bgImg.color = new Color(0.04f, 0.05f, 0.09f, 0.96f);
            bgImg.raycastTarget = true;

            // Center card panel
            GameObject cardGo = new GameObject("Panel");
            cardGo.transform.SetParent(bgGo.transform, false);
            RectTransform cardRect = cardGo.AddComponent<RectTransform>();
            cardRect.anchorMin = new Vector2(0.5f, 0.5f);
            cardRect.anchorMax = new Vector2(0.5f, 0.5f);
            cardRect.sizeDelta = new Vector2(680f, 290f);
            Image cardImg = cardGo.AddComponent<Image>();
            cardImg.color = new Color(0.08f, 0.11f, 0.17f, 0.98f);
            cardImg.raycastTarget = false;
            Outline rim = cardGo.AddComponent<Outline>();
            rim.effectColor = new Color(0.84f, 0.65f, 0.24f, 0.85f);
            rim.effectDistance = new Vector2(2f, -2f);

            Text title = CreateLabel(cardGo.transform, "Title", font, 24, FontStyle.Bold,
                new Color(0.96f, 0.81f, 0.42f, 1f), "✦ กำลังตรวจสอบอัปเดตข้อมูลเกม",
                new Vector2(0f, 95f), new Vector2(620f, 36f));

            _statusText = CreateLabel(cardGo.transform, "Status", font, 18, FontStyle.Bold,
                Color.white, "กำลังเชื่อมต่อ...",
                new Vector2(0f, 45f), new Vector2(620f, 30f));

            // Progress track
            GameObject trackGo = new GameObject("ProgressTrack");
            trackGo.transform.SetParent(cardGo.transform, false);
            RectTransform trackRect = trackGo.AddComponent<RectTransform>();
            trackRect.anchorMin = new Vector2(0.5f, 0.5f);
            trackRect.anchorMax = new Vector2(0.5f, 0.5f);
            trackRect.anchoredPosition = new Vector2(0f, 4f);
            trackRect.sizeDelta = new Vector2(580f, 20f);
            Image trackImg = trackGo.AddComponent<Image>();
            trackImg.color = new Color(0.14f, 0.18f, 0.26f, 1f);
            trackImg.raycastTarget = false;

            GameObject fillGo = new GameObject("Fill");
            fillGo.transform.SetParent(trackGo.transform, false);
            _progressFillRect = fillGo.AddComponent<RectTransform>();
            _progressFillRect.anchorMin = new Vector2(0f, 0f);
            _progressFillRect.anchorMax = new Vector2(0f, 1f);
            _progressFillRect.pivot = new Vector2(0f, 0.5f);
            _progressFillRect.offsetMin = Vector2.zero;
            _progressFillRect.offsetMax = Vector2.zero;
            Image fillImg = fillGo.AddComponent<Image>();
            fillImg.color = new Color(0.88f, 0.66f, 0.20f, 1f);
            fillImg.raycastTarget = false;

            _detailText = CreateLabel(cardGo.transform, "Detail", font, 15, FontStyle.Normal,
                new Color(0.76f, 0.84f, 0.94f, 1f), "",
                new Vector2(0f, -40f), new Vector2(620f, 48f));

            _errorActionsRow = new GameObject("ErrorActions");
            _errorActionsRow.transform.SetParent(cardGo.transform, false);
            RectTransform rowRect = _errorActionsRow.AddComponent<RectTransform>();
            rowRect.anchorMin = new Vector2(0.5f, 0.5f);
            rowRect.anchorMax = new Vector2(0.5f, 0.5f);
            rowRect.anchoredPosition = new Vector2(0f, -102f);
            rowRect.sizeDelta = new Vector2(380f, 44f);

            _retryButton = CreateActionButton(_errorActionsRow.transform, "RetryBtn", font, "ลองใหม่ (Retry)",
                new Vector2(-95f, 0f), new Vector2(170f, 42f),
                new Color(0.84f, 0.62f, 0.16f, 1f), Color.black, () => StartHotPatchCheck());

            _exitButton = CreateActionButton(_errorActionsRow.transform, "ExitBtn", font, "ออกจากเกม (Exit)",
                new Vector2(95f, 0f), new Vector2(170f, 42f),
                new Color(0.24f, 0.28f, 0.38f, 1f), Color.white, () => Application.Quit());

            _errorActionsRow.SetActive(false);
            _ = title;
        }

        private void SetOverlayState(float progress01, string status, string detail, bool showErrorActions, bool isError)
        {
            if (_overlayCanvasGo == null) return;
            if (_progressFillRect != null)
            {
                float p = Mathf.Clamp01(progress01);
                _progressFillRect.anchorMax = new Vector2(p, 1f);
            }
            if (_statusText != null)
            {
                _statusText.text = status ?? string.Empty;
                _statusText.color = isError ? new Color(1f, 0.52f, 0.48f, 1f) : Color.white;
            }
            if (_detailText != null)
            {
                _detailText.text = detail ?? string.Empty;
                _detailText.color = isError ? new Color(1f, 0.78f, 0.74f, 1f) : new Color(0.76f, 0.84f, 0.94f, 1f);
            }
            if (_errorActionsRow != null)
                _errorActionsRow.SetActive(showErrorActions);
        }

        private static Text CreateLabel(Transform parent, string name, Font font, int size, FontStyle style, Color col, string text, Vector2 pos, Vector2 sizeDelta)
        {
            GameObject go = new GameObject(name);
            go.transform.SetParent(parent, false);
            RectTransform rt = go.AddComponent<RectTransform>();
            rt.anchorMin = new Vector2(0.5f, 0.5f);
            rt.anchorMax = new Vector2(0.5f, 0.5f);
            rt.anchoredPosition = pos;
            rt.sizeDelta = sizeDelta;
            Text t = go.AddComponent<Text>();
            t.font = font;
            t.fontSize = size;
            t.fontStyle = style;
            t.color = col;
            t.alignment = TextAnchor.MiddleCenter;
            t.horizontalOverflow = HorizontalWrapMode.Wrap;
            t.verticalOverflow = VerticalWrapMode.Overflow;
            t.raycastTarget = false;
            t.text = text;
            return t;
        }

        private static Button CreateActionButton(Transform parent, string name, Font font, string label, Vector2 pos, Vector2 sizeDelta, Color bgCol, Color txtCol, Action onClick)
        {
            GameObject go = new GameObject(name);
            go.transform.SetParent(parent, false);
            RectTransform rt = go.AddComponent<RectTransform>();
            rt.anchorMin = new Vector2(0.5f, 0.5f);
            rt.anchorMax = new Vector2(0.5f, 0.5f);
            rt.anchoredPosition = pos;
            rt.sizeDelta = sizeDelta;
            Image img = go.AddComponent<Image>();
            img.color = bgCol;
            img.raycastTarget = true;
            Button btn = go.AddComponent<Button>();
            btn.targetGraphic = img;
            btn.onClick.AddListener(() => onClick?.Invoke());

            GameObject lblGo = new GameObject("Label");
            lblGo.transform.SetParent(go.transform, false);
            RectTransform lrt = lblGo.AddComponent<RectTransform>();
            lrt.anchorMin = Vector2.zero;
            lrt.anchorMax = Vector2.one;
            lrt.offsetMin = Vector2.zero;
            lrt.offsetMax = Vector2.zero;
            Text txt = lblGo.AddComponent<Text>();
            txt.font = font;
            txt.fontSize = 16;
            txt.fontStyle = FontStyle.Bold;
            txt.color = txtCol;
            txt.alignment = TextAnchor.MiddleCenter;
            txt.raycastTarget = false;
            txt.text = label;
            return btn;
        }
    }
}
