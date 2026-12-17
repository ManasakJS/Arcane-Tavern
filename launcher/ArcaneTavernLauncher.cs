using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.IO.Compression;
using System.Net;
using System.Net.Http;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;

namespace ArcaneTavernLauncher
{
    internal sealed class PatchConfig
    {
        public string releaseBaseUrl { get; set; }
        public string gameExecutable { get; set; }
    }

    internal sealed class LauncherBundleEntry
    {
        public string id { get; set; }
        public string assetName { get; set; }
        public string sha256 { get; set; }
        public string contentHash { get; set; }
        public long sizeBytes { get; set; }
        public string extractSubdir { get; set; }
        public string probeFile { get; set; }
        public string downloadUrl { get; set; }
    }

    internal sealed class LauncherManifest
    {
        public int schemaVersion { get; set; }
        public string version { get; set; }
        public string buildTimeUtc { get; set; }
        public List<LauncherBundleEntry> bundles { get; set; }
        public List<string> deletedPaths { get; set; }
    }

    internal sealed class LauncherState
    {
        public string version { get; set; }
        public Dictionary<string, string> installedBundles { get; set; }
    }

    internal static class Program
    {
        public const string DefaultReleaseBaseUrl = "https://github.com/ManasakJS/Arcane-Tavern/releases/latest/download/";
        public const string DefaultGameExe = "ArcaneTavern3D.exe";

        [STAThread]
        private static int Main(string[] args)
        {
            ServicePointManager.SecurityProtocol =
                SecurityProtocolType.Tls12 | SecurityProtocolType.Tls11 | SecurityProtocolType.Tls;

            bool devSkipUpdate = false;
            bool offline = false;
            for (int i = 0; i < args.Length; i++)
            {
                if (string.Equals(args[i], "--dev-skip-update", StringComparison.OrdinalIgnoreCase))
                    devSkipUpdate = true;
                if (string.Equals(args[i], "--offline", StringComparison.OrdinalIgnoreCase))
                    offline = true;
            }

            string appDir = Path.GetDirectoryName(Application.ExecutablePath) ?? Directory.GetCurrentDirectory();
            PatchConfig cfg = LoadConfig(appDir);
            string gameExeName = string.IsNullOrWhiteSpace(cfg.gameExecutable) ? DefaultGameExe : cfg.gameExecutable.Trim();

            if (devSkipUpdate || (offline && !File.Exists(Path.Combine(appDir, ".patch-in-progress"))))
            {
                string gameExePath = Path.Combine(appDir, gameExeName);
                if (File.Exists(gameExePath))
                {
                    Process.Start(new ProcessStartInfo(gameExePath, offline ? "--offline" : "") { WorkingDirectory = appDir });
                    return 0;
                }
            }

            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new LauncherForm(appDir, cfg));
            return 0;
        }

        private static PatchConfig LoadConfig(string appDir)
        {
            var cfg = new PatchConfig
            {
                releaseBaseUrl = DefaultReleaseBaseUrl,
                gameExecutable = DefaultGameExe
            };

            string cfgPath = Path.Combine(appDir, "patch-config.json");
            if (!File.Exists(cfgPath)) return cfg;

            try
            {
                string json = (File.ReadAllText(cfgPath, Encoding.UTF8) ?? string.Empty).TrimStart('\uFEFF').Trim();
                var ser = new JavaScriptSerializer { MaxJsonLength = 4 * 1024 * 1024 };
                var parsed = ser.Deserialize<PatchConfig>(json);
                if (parsed != null)
                {
                    if (!string.IsNullOrWhiteSpace(parsed.releaseBaseUrl))
                        cfg.releaseBaseUrl = parsed.releaseBaseUrl.Trim();
                    if (!string.IsNullOrWhiteSpace(parsed.gameExecutable))
                        cfg.gameExecutable = parsed.gameExecutable.Trim();
                }
            }
            catch
            {
                // Fall back to default GitHub Releases endpoint if config is unreadable
            }

            if (!cfg.releaseBaseUrl.EndsWith("/", StringComparison.Ordinal))
                cfg.releaseBaseUrl += "/";

            return cfg;
        }
    }

    internal sealed class LauncherForm : Form
    {
        private readonly string _appDir;
        private readonly PatchConfig _config;
        private readonly JavaScriptSerializer _json = new JavaScriptSerializer { MaxJsonLength = 16 * 1024 * 1024 };

        private readonly Label _titleLabel;
        private readonly Label _versionLabel;
        private readonly Label _statusLabel;
        private readonly Label _detailLabel;
        private readonly ProgressBar _progressBar;
        private readonly Button _retryButton;
        private readonly Button _offlineButton;
        private readonly Button _exitButton;

        private CancellationTokenSource _cts;
        private bool _running;

        public LauncherForm(string appDir, PatchConfig config)
        {
            _appDir = appDir;
            _config = config;

            Text = "Arcane Tavern 3D — Launcher & Auto-Patcher";
            ClientSize = new Size(580, 270);
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            StartPosition = FormStartPosition.CenterScreen;
            BackColor = Color.FromArgb(14, 18, 28);
            ForeColor = Color.FromArgb(245, 232, 196);

            _titleLabel = new Label
            {
                Text = "✦ ARCANE TAVERN 3D — AUTO-PATCHER",
                Font = new Font("Segoe UI", 14.5f, FontStyle.Bold),
                ForeColor = Color.FromArgb(246, 206, 108),
                Location = new Point(24, 20),
                Size = new Size(532, 30)
            };
            Controls.Add(_titleLabel);

            _versionLabel = new Label
            {
                Text = "เวอร์ชันเครื่องปัจจุบัน: กำลังตรวจสอบ...",
                Font = new Font("Segoe UI", 9.5f),
                ForeColor = Color.FromArgb(168, 192, 224),
                Location = new Point(24, 54),
                Size = new Size(532, 20)
            };
            Controls.Add(_versionLabel);

            _statusLabel = new Label
            {
                Text = "กำลังเชื่อมต่อเซิร์ฟเวอร์อัปเดต...",
                Font = new Font("Segoe UI", 10.5f, FontStyle.Bold),
                ForeColor = Color.White,
                Location = new Point(24, 92),
                Size = new Size(532, 24)
            };
            Controls.Add(_statusLabel);

            _progressBar = new ProgressBar
            {
                Location = new Point(24, 124),
                Size = new Size(532, 22),
                Minimum = 0,
                Maximum = 100,
                Value = 0,
                Style = ProgressBarStyle.Continuous
            };
            Controls.Add(_progressBar);

            _detailLabel = new Label
            {
                Text = "กรุณารอสักครู่ ระบบต้องอัปเดตแพตช์ล่าสุดให้สมบูรณ์ก่อนเข้าเล่นเกม",
                Font = new Font("Segoe UI", 9f),
                ForeColor = Color.FromArgb(196, 212, 232),
                Location = new Point(24, 154),
                Size = new Size(532, 46)
            };
            Controls.Add(_detailLabel);

            _offlineButton = new Button
            {
                Text = "เล่นออฟไลน์",
                Font = new Font("Segoe UI", 10f, FontStyle.Bold),
                Location = new Point(24, 214),
                Size = new Size(164, 36),
                BackColor = Color.FromArgb(32, 98, 125),
                ForeColor = Color.White,
                FlatStyle = FlatStyle.Flat,
                Enabled = File.Exists(Path.Combine(_appDir, _config.gameExecutable)) &&
                          !File.Exists(Path.Combine(_appDir, ".patch-in-progress"))
            };
            _offlineButton.Click += (_, __) =>
            {
                if (_cts != null) _cts.Cancel();
                Process.Start(new ProcessStartInfo(Path.Combine(_appDir, _config.gameExecutable), "--offline")
                    { WorkingDirectory = _appDir });
                Close();
            };
            Controls.Add(_offlineButton);

            _retryButton = new Button
            {
                Text = "ลองใหม่ (Retry)",
                Font = new Font("Segoe UI", 10f, FontStyle.Bold),
                Location = new Point(312, 214),
                Size = new Size(132, 36),
                BackColor = Color.FromArgb(204, 142, 34),
                ForeColor = Color.Black,
                FlatStyle = FlatStyle.Flat,
                Visible = false,
                Enabled = false
            };
            _retryButton.Click += async (_, __) => await StartPatchFlowAsync();
            Controls.Add(_retryButton);

            _exitButton = new Button
            {
                Text = "ออก (Exit)",
                Font = new Font("Segoe UI", 10f),
                Location = new Point(454, 214),
                Size = new Size(102, 36),
                BackColor = Color.FromArgb(52, 62, 84),
                ForeColor = Color.White,
                FlatStyle = FlatStyle.Flat,
                Visible = false,
                Enabled = false
            };
            _exitButton.Click += (_, __) => Close();
            Controls.Add(_exitButton);

            Shown += async (_, __) => await StartPatchFlowAsync();
            FormClosing += (_, __) =>
            {
                if (_cts != null) _cts.Cancel();
            };
        }

        private void SetUiState(int percent, string status, string detail, bool showErrorActions, bool isError)
        {
            if (IsDisposed) return;
            if (InvokeRequired)
            {
                BeginInvoke((Action)(() => SetUiState(percent, status, detail, showErrorActions, isError)));
                return;
            }

            _progressBar.Value = Math.Max(0, Math.Min(100, percent));
            _statusLabel.Text = status ?? "";
            _statusLabel.ForeColor = isError ? Color.FromArgb(255, 132, 124) : Color.White;
            _detailLabel.Text = detail ?? "";
            _detailLabel.ForeColor = isError ? Color.FromArgb(255, 198, 190) : Color.FromArgb(196, 212, 232);
            _retryButton.Visible = showErrorActions;
            _retryButton.Enabled = showErrorActions;
            _exitButton.Visible = showErrorActions;
            _exitButton.Enabled = showErrorActions;
        }

        private LauncherState LoadLocalState()
        {
            string statePath = Path.Combine(_appDir, "launcher-state.json");
            var state = new LauncherState
            {
                version = "0.0.0",
                installedBundles = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
            };

            if (!File.Exists(statePath)) return state;
            try
            {
                string raw = (File.ReadAllText(statePath, Encoding.UTF8) ?? string.Empty).TrimStart('\uFEFF').Trim();
                var parsed = _json.Deserialize<LauncherState>(raw);
                if (parsed != null)
                {
                    if (!string.IsNullOrWhiteSpace(parsed.version))
                        state.version = parsed.version.Trim();
                    if (parsed.installedBundles != null)
                    {
                        foreach (var kv in parsed.installedBundles)
                        {
                            if (!string.IsNullOrEmpty(kv.Key) && !string.IsNullOrEmpty(kv.Value))
                                state.installedBundles[kv.Key] = kv.Value;
                        }
                    }
                }
            }
            catch
            {
                // Corrupt local state -> treat bundles as needing clean verification/update
            }
            return state;
        }

        private void SaveLocalState(LauncherState state)
        {
            string statePath = Path.Combine(_appDir, "launcher-state.json");
            string tmpPath = statePath + ".tmp";
            string json = _json.Serialize(state);
            File.WriteAllText(tmpPath, json, Encoding.UTF8);
            if (File.Exists(statePath))
                File.Replace(tmpPath, statePath, null);
            else
                File.Move(tmpPath, statePath);
        }

        private async Task StartPatchFlowAsync()
        {
            if (_running) return;
            _running = true;

            if (_cts != null) _cts.Dispose();
            _cts = new CancellationTokenSource();
            CancellationToken ct = _cts.Token;

            LauncherState localState = LoadLocalState();
            _versionLabel.Text = "เวอร์ชันเครื่องปัจจุบัน: " + (string.IsNullOrEmpty(localState.version) ? "0.0.0" : localState.version);
            SetUiState(5, "กำลังตรวจสอบข้อมูลแพตช์ล่าสุด...", "ติดต่อ GitHub Releases (" + _config.releaseBaseUrl + ")", false, false);

            string tempPatchDir = Path.Combine(Path.GetTempPath(), "ArcaneTavernPatch_" + Guid.NewGuid().ToString("N"));
            try
            {
                using (var handler = new HttpClientHandler { AllowAutoRedirect = true })
                using (var http = new HttpClient(handler) { Timeout = TimeSpan.FromMinutes(15) })
                {
                    http.DefaultRequestHeaders.UserAgent.ParseAdd("ArcaneTavernLauncher/1.0");
                    http.DefaultRequestHeaders.CacheControl = new System.Net.Http.Headers.CacheControlHeaderValue { NoCache = true };

                    string manifestUrl = _config.releaseBaseUrl + "launcher-manifest.json?ts=" + DateTimeOffset.UtcNow.ToUnixTimeSeconds();
                    string manifestRaw;
                    using (HttpResponseMessage resp = await http.GetAsync(manifestUrl, ct))
                    {
                        if (!resp.IsSuccessStatusCode)
                            throw new Exception("ไม่สามารถดึง launcher-manifest.json ได้ (HTTP " + (int)resp.StatusCode + " " + resp.ReasonPhrase + ")");
                        manifestRaw = await resp.Content.ReadAsStringAsync();
                    }

                    ct.ThrowIfCancellationRequested();
                    LauncherManifest manifest = _json.Deserialize<LauncherManifest>((manifestRaw ?? string.Empty).TrimStart('\uFEFF').Trim());
                    if (manifest == null || manifest.bundles == null)
                        throw new Exception("รูปแบบไฟล์ launcher-manifest.json ไม่ถูกต้อง");

                    string remoteVer = string.IsNullOrWhiteSpace(manifest.version) ? "latest" : manifest.version.Trim();
                    _versionLabel.Text = string.Format("เวอร์ชันเครื่อง: {0}   →   เวอร์ชันล่าสุด: {1}", localState.version, remoteVer);

                    var toUpdate = new List<LauncherBundleEntry>();
                    for (int i = 0; i < manifest.bundles.Count; i++)
                    {
                        LauncherBundleEntry b = manifest.bundles[i];
                        if (b == null || string.IsNullOrWhiteSpace(b.id) || string.IsNullOrWhiteSpace(b.assetName) || string.IsNullOrWhiteSpace(b.sha256))
                            continue;

                        string installedHash;
                        localState.installedBundles.TryGetValue(b.id, out installedHash);
                        bool hashMismatch = !string.Equals(installedHash, b.sha256.Trim(), StringComparison.OrdinalIgnoreCase);
                        bool missingProbe = !string.IsNullOrWhiteSpace(b.probeFile) &&
                                            !File.Exists(Path.Combine(_appDir, b.probeFile.Replace('/', Path.DirectorySeparatorChar)));

                        if (hashMismatch || missingProbe)
                            toUpdate.Add(b);
                    }

                    if (toUpdate.Count > 0)
                    {
                        Directory.CreateDirectory(tempPatchDir);
                        bool selfUpdatePending = false;
                        string pendingLauncherNewPath = null;

                        long totalBytesAll = 0;
                        for (int i = 0; i < toUpdate.Count; i++)
                            totalBytesAll += Math.Max(1, toUpdate[i].sizeBytes);

                        long completedBytesAll = 0;
                        for (int i = 0; i < toUpdate.Count; i++)
                        {
                            LauncherBundleEntry b = toUpdate[i];
                            string zipDest = Path.Combine(tempPatchDir, b.assetName);
                            string assetUrl = !string.IsNullOrWhiteSpace(b.downloadUrl)
                                ? b.downloadUrl.Trim()
                                : (_config.releaseBaseUrl + Uri.EscapeDataString(b.assetName));

                            SetUiState(
                                10 + (int)(65.0 * completedBytesAll / Math.Max(1, totalBytesAll)),
                                string.Format("กำลังดาวน์โหลดแพตช์ ({0}/{1}): {2}", i + 1, toUpdate.Count, b.id),
                                "กำลังเชื่อมต่อไฟล์แพตช์จาก GitHub Releases...",
                                false,
                                false);

                            await DownloadFileWithProgressAsync(http, assetUrl, zipDest, b.sizeBytes, (readBytes, expectedTotal) =>
                            {
                                long overallNow = completedBytesAll + readBytes;
                                int pct = 10 + (int)(65.0 * Math.Min(overallNow, totalBytesAll) / Math.Max(1, totalBytesAll));
                                double dlMb = readBytes / (1024.0 * 1024.0);
                                double totMb = Math.Max(expectedTotal, b.sizeBytes) / (1024.0 * 1024.0);
                                string info = totMb > 0.01
                                    ? string.Format("{0}: {1:0.0} / {2:0.0} MB", b.assetName, dlMb, totMb)
                                    : string.Format("{0}: {1:0.0} MB", b.assetName, dlMb);
                                SetUiState(pct, string.Format("กำลังดาวน์โหลด ({0}/{1}): {2}", i + 1, toUpdate.Count, b.id), info, false, false);
                            }, ct);

                            SetUiState(78, "กำลังตรวจสอบความถูกต้อง SHA-256...", b.assetName, false, false);
                            string actualHash = ComputeSha256(zipDest);
                            if (!string.Equals(actualHash, b.sha256.Trim(), StringComparison.OrdinalIgnoreCase))
                                throw new Exception("ไฟล์แพตช์ " + b.assetName + " เสียหายหรือ SHA-256 ไม่ตรงกัน");

                            ct.ThrowIfCancellationRequested();
                            if (i == 0)
                            {
                                _offlineButton.Enabled = false;
                                File.WriteAllText(Path.Combine(_appDir, ".patch-in-progress"), remoteVer);
                            }
                            if (string.Equals(b.id, "launcher", StringComparison.OrdinalIgnoreCase))
                            {
                                SetUiState(84, "กำลังอัปเดตตัวเปิดเกม (Launcher)...", "เตรียมไฟล์ ArcaneTavernLauncher.exe.new", false, false);
                                string stageDir = Path.Combine(tempPatchDir, "launcher_stage");
                                SafeExtractZip(zipDest, stageDir);
                                string newExe = Path.Combine(stageDir, "ArcaneTavernLauncher.exe");
                                if (!File.Exists(newExe))
                                    throw new Exception("ไม่พบ ArcaneTavernLauncher.exe ในแพตช์ launcher");

                                pendingLauncherNewPath = Path.Combine(_appDir, "ArcaneTavernLauncher.exe.new");
                                File.Copy(newExe, pendingLauncherNewPath, true);
                                selfUpdatePending = true;
                            }
                            else
                            {
                                SetUiState(
                                    82 + (int)(12.0 * (i + 1) / toUpdate.Count),
                                    string.Format("กำลังติดตั้งไฟล์แพตช์ ({0}/{1}): {2}", i + 1, toUpdate.Count, b.id),
                                    "กำลังแตกไฟล์ลงโฟลเดอร์เกม (ห้ามเปิดเกมค้างไว้ระหว่างอัปเดต)...",
                                    false,
                                    false);

                                string targetRoot = string.IsNullOrWhiteSpace(b.extractSubdir)
                                    ? _appDir
                                    : Path.Combine(_appDir, b.extractSubdir.Replace('/', Path.DirectorySeparatorChar));
                                SafeExtractZip(zipDest, targetRoot);
                            }

                            localState.installedBundles[b.id] = actualHash;
                            completedBytesAll += Math.Max(1, b.sizeBytes);
                        }

                        if (manifest.deletedPaths != null && manifest.deletedPaths.Count > 0)
                        {
                            SetUiState(95, "กำลังทำความสะอาดไฟล์เวอร์ชันเก่า...", "", false, false);
                            ApplyDeletedPaths(_appDir, manifest.deletedPaths);
                        }

                        localState.version = remoteVer;
                        SaveLocalState(localState);
                        File.Delete(Path.Combine(_appDir, ".patch-in-progress"));

                        if (selfUpdatePending && !string.IsNullOrEmpty(pendingLauncherNewPath))
                        {
                            SetUiState(100, "อัปเดต Launcher สำเร็จ! กำลังรีสตาร์ต...", "ระบบจะเปิด Launcher ใหม่ให้อัตโนมัติ", false, false);
                            await Task.Delay(500, ct);
                            LaunchSelfSwapAndRelaunch(_appDir, pendingLauncherNewPath);
                            Close();
                            return;
                        }
                    }
                    else
                    {
                        if (!string.Equals(localState.version, remoteVer, StringComparison.Ordinal))
                        {
                            localState.version = remoteVer;
                            SaveLocalState(localState);
                        }
                        SetUiState(100, "ตัวเกมเป็นเวอร์ชันล่าสุดแล้ว (" + remoteVer + ")", "กำลังเปิดเกม Arcane Tavern 3D...", false, false);
                        await Task.Delay(350, ct);
                    }
                }

                string gameExeName = string.IsNullOrWhiteSpace(_config.gameExecutable) ? Program.DefaultGameExe : _config.gameExecutable;
                string gameExePath = Path.Combine(_appDir, gameExeName);
                if (!File.Exists(gameExePath))
                    throw new Exception("ไม่พบไฟล์ตัวเกมหลักที่ " + gameExePath);

                SetUiState(100, "พร้อมเข้าสู่เกม (" + localState.version + ")", "กำลังเปิด " + gameExeName + "...", false, false);
                ct.ThrowIfCancellationRequested();
                Process.Start(new ProcessStartInfo(gameExePath, "--check-updates") { WorkingDirectory = _appDir });
                Close();
            }
            catch (OperationCanceledException)
            {
                // Window closing
            }
            catch (Exception ex)
            {
                string msg = ex.Message;
                if (ex.InnerException != null && !string.IsNullOrWhiteSpace(ex.InnerException.Message))
                    msg += "\n(" + ex.InnerException.Message + ")";
                SetUiState(0, _offlineButton.Enabled ? "ตรวจสอบแพตช์ไม่ได้ เลือกเล่นออฟไลน์ได้" : "ติดตั้งแพตช์ไม่ครบ กรุณาลองใหม่", msg, true, true);
            }
            finally
            {
                _running = false;
                try { if (Directory.Exists(tempPatchDir)) Directory.Delete(tempPatchDir, true); } catch { }
            }
        }

        private static async Task DownloadFileWithProgressAsync(
            HttpClient http,
            string url,
            string destPath,
            long manifestSizeBytes,
            Action<long, long> onProgress,
            CancellationToken ct)
        {
            using (HttpResponseMessage resp = await http.GetAsync(url, HttpCompletionOption.ResponseHeadersRead, ct))
            {
                if (!resp.IsSuccessStatusCode)
                    throw new Exception("ดาวน์โหลดไม่สำเร็จ (HTTP " + (int)resp.StatusCode + "): " + url);

                long total = resp.Content.Headers.ContentLength ?? manifestSizeBytes;
                using (Stream src = await resp.Content.ReadAsStreamAsync())
                using (var dst = new FileStream(destPath, FileMode.Create, FileAccess.Write, FileShare.None, 81920, true))
                {
                    byte[] buffer = new byte[81920];
                    long readTotal = 0;
                    long lastUiBytes = 0;
                    int n;
                    while ((n = await src.ReadAsync(buffer, 0, buffer.Length, ct)) > 0)
                    {
                        await dst.WriteAsync(buffer, 0, n, ct);
                        readTotal += n;
                        if (readTotal - lastUiBytes >= 131072 || (total > 0 && readTotal >= total))
                        {
                            lastUiBytes = readTotal;
                            if (onProgress != null) onProgress(readTotal, total);
                        }
                    }
                    if (onProgress != null) onProgress(readTotal, total);
                }
            }
        }

        private static string ComputeSha256(string filePath)
        {
            using (var sha = SHA256.Create())
            using (var fs = new FileStream(filePath, FileMode.Open, FileAccess.Read, FileShare.Read))
            {
                byte[] hash = sha.ComputeHash(fs);
                var sb = new StringBuilder(hash.Length * 2);
                for (int i = 0; i < hash.Length; i++)
                    sb.Append(hash[i].ToString("x2"));
                return sb.ToString();
            }
        }

        private static void SafeExtractZip(string zipPath, string targetDir)
        {
            Directory.CreateDirectory(targetDir);
            string rootFull = Path.GetFullPath(targetDir).TrimEnd(Path.DirectorySeparatorChar) + Path.DirectorySeparatorChar;
            string currentExe = Path.GetFullPath(Application.ExecutablePath);

            using (ZipArchive archive = ZipFile.OpenRead(zipPath))
            {
                foreach (ZipArchiveEntry entry in archive.Entries)
                {
                    string destPath = Path.GetFullPath(Path.Combine(targetDir, entry.FullName));
                    if (!destPath.StartsWith(rootFull, StringComparison.OrdinalIgnoreCase))
                        throw new InvalidDataException("พบ path ที่ไม่ปลอดภัยในไฟล์แพตช์: " + entry.FullName);

                    if (string.IsNullOrEmpty(entry.Name))
                    {
                        Directory.CreateDirectory(destPath);
                        continue;
                    }

                    if (string.Equals(destPath, currentExe, StringComparison.OrdinalIgnoreCase))
                        continue;

                    Directory.CreateDirectory(Path.GetDirectoryName(destPath));
                    try
                    {
                        entry.ExtractToFile(destPath, true);
                    }
                    catch (IOException ioEx)
                    {
                        throw new IOException("ไม่สามารถเขียนทับไฟล์ " + entry.Name + " ได้ (กรุณาปิดตัวเกมที่เปิดค้างอยู่แล้วลองใหม่)", ioEx);
                    }
                }
            }
        }

        private static void ApplyDeletedPaths(string appDir, List<string> deletedPaths)
        {
            string rootFull = Path.GetFullPath(appDir).TrimEnd(Path.DirectorySeparatorChar) + Path.DirectorySeparatorChar;
            for (int i = 0; i < deletedPaths.Count; i++)
            {
                string rel = deletedPaths[i];
                if (string.IsNullOrWhiteSpace(rel) || Path.IsPathRooted(rel) || rel.Contains(".."))
                    continue;

                string full = Path.GetFullPath(Path.Combine(appDir, rel.Replace('/', Path.DirectorySeparatorChar)));
                if (!full.StartsWith(rootFull, StringComparison.OrdinalIgnoreCase))
                    continue;

                try
                {
                    if (File.Exists(full)) File.Delete(full);
                    else if (Directory.Exists(full)) Directory.Delete(full, true);
                }
                catch
                {
                    // Non-fatal cleanup skip if locked
                }
            }
        }

        private static void LaunchSelfSwapAndRelaunch(string appDir, string pendingNewExe)
        {
            string currentExe = Path.GetFullPath(Application.ExecutablePath);
            string scriptPath = Path.Combine(Path.GetTempPath(), "arcane_launcher_swap_" + Guid.NewGuid().ToString("N") + ".cmd");
            string script =
                "@echo off\r\n" +
                "timeout /t 1 /nobreak >nul\r\n" +
                ":retry\r\n" +
                "move /Y \"" + pendingNewExe + "\" \"" + currentExe + "\" >nul 2>&1\r\n" +
                "if errorlevel 1 (\r\n" +
                "  timeout /t 1 /nobreak >nul\r\n" +
                "  goto retry\r\n" +
                ")\r\n" +
                "start \"\" /D \"" + appDir + "\" \"" + currentExe + "\"\r\n" +
                "del /q \"%~f0\" >nul 2>&1\r\n";
            File.WriteAllText(scriptPath, script, Encoding.ASCII);

            Process.Start(new ProcessStartInfo
            {
                FileName = "cmd.exe",
                Arguments = "/c \"" + scriptPath + "\"",
                UseShellExecute = false,
                CreateNoWindow = true
            });
        }
    }
}
