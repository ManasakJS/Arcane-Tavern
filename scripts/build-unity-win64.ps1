param(
    [switch]$SkipSync,
    [switch]$SkipUnityBuild,
    [switch]$PackageOnly,
    [string]$UnityProjectPath,
    [string]$UnityEditorPath
)

$ErrorActionPreference = "Stop"

$env:Path = [System.Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [System.Environment]::GetEnvironmentVariable("Path", "User") + ";" + $env:Path

$repoRoot = Split-Path -Parent $PSScriptRoot
$unityDir = if ($UnityProjectPath) { (Resolve-Path -LiteralPath $UnityProjectPath).Path } else { Join-Path $repoRoot "unity-client" }
$buildsRoot = Join-Path $repoRoot "builds"
$win64Dir = Join-Path $buildsRoot "ArcaneTavern3D-Win64"
$exePath = Join-Path $win64Dir "ArcaneTavern3D.exe"
$serverDir = Join-Path $win64Dir "Server"
$setupExePath = Join-Path $buildsRoot "ArcaneTavern3D-Setup.exe"
$csc = "C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if (-not (Test-Path $csc)) { throw "csc.exe (.NET 4.x) not found at $csc" }

Write-Host "=== Arcane Tavern 3D — Windows x64 Build & Installer Packager ===" -ForegroundColor Cyan

if (-not $PackageOnly) {
# 1. Ensure StreamingAssets Data / CardArt / Audio are synced
$cardArtDir = Join-Path $unityDir "Assets\StreamingAssets\CardArt"
$dataBuildInfo = Join-Path $unityDir "Assets\StreamingAssets\Data\build-info.json"
if (-not $SkipSync -and ((-not (Test-Path $cardArtDir)) -or (-not (Test-Path $dataBuildInfo)))) {
    Write-Host "[1/5] Syncing Unity assets & data catalogs..." -ForegroundColor Yellow
    & powershell -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot "sync-unity-assets.ps1")
    if ($LASTEXITCODE -ne 0) { throw "sync-unity-assets.ps1 failed" }
} else {
    Write-Host "[1/5] Unity StreamingAssets present." -ForegroundColor Green
}

# 2. Build StandaloneWindows64 Player via Unity CLI
if (-not $SkipUnityBuild) {
    Write-Host "[2/5] Building Unity StandaloneWindows64 Player -> $exePath" -ForegroundColor Yellow
    New-Item -ItemType Directory -Path $win64Dir -Force | Out-Null

    $cli = Get-Command unity -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($UnityEditorPath -or !$cli -or $cli.Source -like '*\Editor\Unity.exe') {
        if (!$UnityEditorPath) {
            $versionLine = Get-Content (Join-Path $unityDir 'ProjectSettings\ProjectVersion.txt') -First 1
            if ($versionLine -notmatch '^m_EditorVersion:\s*(\S+)') { throw "Missing Unity project version" }
            $UnityEditorPath = Join-Path $env:ProgramFiles "Unity\Hub\Editor\$($Matches[1])\Editor\Unity.exe"
        }
        if (!(Test-Path -LiteralPath $UnityEditorPath -PathType Leaf)) { throw "Set -UnityEditorPath to Unity.exe for this project." }
        if (Test-Path (Join-Path $unityDir 'Temp\UnityLockfile')) { throw "Close the project in Unity before running a batch build." }
        $log = Join-Path $buildsRoot 'unity-win64.log'
        $argsList = @('-batchmode', '-quit', '-projectPath', ('"{0}"' -f $unityDir),
            '-buildTarget', 'Win64', '-executeMethod', 'ArcaneTavern.Editor.TempleArenaBuilder.BuildWindows64',
            '-arcaneOutput', ('"{0}"' -f $exePath), '-logFile', ('"{0}"' -f $log))
        $editor = Start-Process -FilePath $UnityEditorPath -ArgumentList $argsList -WindowStyle Hidden -Wait -PassThru
        if ($editor.ExitCode -ne 0 -or !(Select-String -LiteralPath $log -SimpleMatch 'Arcane Win64 build succeeded' -Quiet)) {
            throw "Unity batch build failed (exit $($editor.ExitCode)). See $log"
        }
    } else {
        Push-Location $unityDir
        try {
            $edStatus = & unity command editor status 2>&1 | Out-String
            if ($edStatus -match "playMode:\s*playing") {
                Write-Host "Stopping Play Mode before building..."
                & unity command editor.playmode stop | Out-Null
                Start-Sleep -Seconds 2
            }

            & unity command editor invoke_menu --path "Arcane Tavern/Build Temple Arena Scene" | Out-Null
            & unity command editor save_all | Out-Null

            $queueOut = & unity command build run --target StandaloneWindows64 --output-path $exePath --confirm 2>&1 | Out-String
            Write-Host $queueOut

            $done = $false
            for ($i = 0; $i -lt 180; $i++) {
                Start-Sleep -Seconds 3
                $bStatus = & unity command build status 2>&1 | Out-String
                if ($bStatus -match "status:\s*completed") {
                    Write-Host $bStatus
                    if ($bStatus -match "failed:\s*true") {
                        throw "Unity Player build failed! Inspect build status output above."
                    }
                    $done = $true
                    break
                }
                if ($bStatus -match "status:\s*refused") {
                    throw "Unity Player build was refused: $bStatus"
                }
            }
            if (-not $done) { throw "Timed out waiting for Unity build run to finish." }
        } finally {
            Pop-Location
        }
    }

    if (-not (Test-Path $exePath)) {
        throw "Expected player executable missing at $exePath"
    }
} else {
    Write-Host "[2/5] Skipping Unity player build (-SkipUnityBuild)." -ForegroundColor Gray
}

# 3. Bundle Self-Contained Node.js Authoritative Server inside builds/ArcaneTavern3D-Win64/Server/
Write-Host "[3/5] Packaging embedded Node.js Authoritative Server..." -ForegroundColor Yellow
if (Test-Path $serverDir) { Remove-Item $serverDir -Recurse -Force }
New-Item -ItemType Directory -Path (Join-Path $serverDir "node_modules") -Force | Out-Null

$nodeExe = (Get-Command node).Source
if (-not (Test-Path $nodeExe)) { throw "node.exe not found in PATH" }
Copy-Item $nodeExe (Join-Path $serverDir "node.exe") -Force

$wsSrc = Join-Path $repoRoot "node_modules\ws"
if (-not (Test-Path $wsSrc)) { throw "node_modules\ws not found; run npm.cmd ci first" }
Copy-Item $wsSrc (Join-Path $serverDir "node_modules\ws") -Recurse -Force

# Copy optional minimal firebase-admin no-op stub ONLY inside the standalone offline server bundle
$fbStubDir = Join-Path $buildsRoot ".tmp_fb_stub"
New-Item -ItemType Directory -Path $fbStubDir -Force | Out-Null
$fbStubFile = Join-Path $fbStubDir "noop.mjs"
Set-Content -Path $fbStubFile -Encoding UTF8 -Value @'
export function getApps() { return []; }
export function initializeApp() { return {}; }
export function cert(x) { return x; }
export function applicationDefault() { return {}; }
export function getAuth() { return { verifyIdToken: async () => null }; }
export function getFirestore() { return null; }
'@

Push-Location $repoRoot
try {
    $serverOut = Join-Path $serverDir "index.mjs"
    & npx.cmd esbuild server/index.ts `
        --bundle `
        --platform=node `
        --format=esm `
        --external:ws `
        --alias:@=./src `
        "--alias:firebase-admin/app=$fbStubFile" `
        "--alias:firebase-admin/auth=$fbStubFile" `
        "--alias:firebase-admin/firestore=$fbStubFile" `
        "--outfile=$serverOut"
    if ($LASTEXITCODE -ne 0) { throw "esbuild standalone server bundle failed" }
} finally {
    Pop-Location
    Remove-Item $fbStubDir -Recurse -Force -ErrorAction SilentlyContinue
}

# Smoke-test bundled standalone Server\node.exe Server\index.mjs
Write-Host "Smoke-testing bundled Server\node.exe on port 3099..."
$psi = New-Object System.Diagnostics.ProcessStartInfo
$psi.FileName = Join-Path $serverDir "node.exe"
$psi.Arguments = "`"$(Join-Path $serverDir 'index.mjs')`""
$psi.WorkingDirectory = $serverDir
$psi.UseShellExecute = $false
$psi.CreateNoWindow = $true
$psi.EnvironmentVariables["PORT"] = "3099"
$testProc = [System.Diagnostics.Process]::Start($psi)
try {
    $healthy = $false
    for ($t = 0; $t -lt 20; $t++) {
        Start-Sleep -Milliseconds 250
        try {
            $resp = Invoke-WebRequest -Uri "http://127.0.0.1:3099/api/health" -UseBasicParsing -TimeoutSec 2
            if ($resp.StatusCode -eq 200) {
                $healthy = $true
                break
            }
        } catch {
            # Retry until listening
        }
    }
    if (-not $healthy) { throw "Bundled Server failed /api/health smoke test on port 3099" }
    Write-Host "Bundled Server /api/health OK (200)." -ForegroundColor Green
} finally {
    if ($testProc -and -not $testProc.HasExited) { $testProc.Kill() }
    if ($testProc) { $testProc.Dispose() }
}

# 3b. Compile native Windows Launcher & Auto-Patcher + patch-config.json
$launcherCs = Join-Path $repoRoot "launcher\ArcaneTavernLauncher.cs"
$launcherExe = Join-Path $win64Dir "ArcaneTavernLauncher.exe"
if (Test-Path $launcherCs) {
    Write-Host "[3b/5] Compiling ArcaneTavernLauncher.exe -> $launcherExe" -ForegroundColor Yellow
    & $csc /nologo /target:winexe /optimize+ `
        /reference:System.Windows.Forms.dll `
        /reference:System.Drawing.dll `
        /reference:System.IO.Compression.dll `
        /reference:System.IO.Compression.FileSystem.dll `
        /reference:System.Web.Extensions.dll `
        /reference:System.Net.Http.dll `
        "/out:$launcherExe" `
        $launcherCs
    if ($LASTEXITCODE -ne 0) { throw "csc compilation of ArcaneTavernLauncher.cs failed" }

    $patchCfgPath = Join-Path $win64Dir "patch-config.json"
    $patchCfgJson = ([ordered]@{
        releaseBaseUrl = "https://github.com/ManasakJS/Arcane-Tavern/releases/latest/download/"
        gameExecutable = "ArcaneTavern3D.exe"
    } | ConvertTo-Json -Depth 4)
    [System.IO.File]::WriteAllText($patchCfgPath, $patchCfgJson, (New-Object System.Text.UTF8Encoding($false)))
}
} else {
    Write-Host "[1-3b] Packaging Win64 directory as-is (-PackageOnly)." -ForegroundColor Gray
}

# 4. Compress builds\ArcaneTavern3D-Win64 into temporary ZIP
Write-Host "[4/5] Compressing Win64 build archive..." -ForegroundColor Yellow
$tmpZip = Join-Path $buildsRoot "ArcaneTavern3D-Win64.tmp.zip"
if (Test-Path $tmpZip) { Remove-Item $tmpZip -Force }
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
[System.IO.Compression.ZipFile]::CreateFromDirectory($win64Dir, $tmpZip, [System.IO.Compression.CompressionLevel]::Optimal, $false)

# 5. Compile native .NET 4.x GUI Setup Installer Stub & append payload ZIP + 16-byte footer
Write-Host "[5/5] Building single-file Windows GUI Installer -> $setupExePath" -ForegroundColor Yellow

$stubCs = Join-Path $buildsRoot "ArcaneTavernInstallerStub.cs"
$stubExe = Join-Path $buildsRoot "ArcaneTavernInstallerStub.tmp.exe"

Set-Content -Path $stubCs -Encoding UTF8 -Value @'
using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.IO.Compression;
using System.Text;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace ArcaneTavernSetup
{
    internal static class Program
    {
        private static readonly byte[] FooterMagic = Encoding.ASCII.GetBytes("ATSFX_V1");

        [STAThread]
        private static int Main(string[] args)
        {
            bool silent = false;
            string silentDir = null;
            for (int i = 0; i < args.Length; i++)
            {
                if (string.Equals(args[i], "--silent", StringComparison.OrdinalIgnoreCase) ||
                    string.Equals(args[i], "/S", StringComparison.OrdinalIgnoreCase))
                {
                    silent = true;
                }
                else if (string.Equals(args[i], "--dir", StringComparison.OrdinalIgnoreCase) && i + 1 < args.Length)
                {
                    silentDir = args[++i];
                }
            }

            string defaultDir = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "Programs", "ArcaneTavern3D");

            if (silent)
            {
                string target = string.IsNullOrWhiteSpace(silentDir) ? defaultDir : silentDir;
                try
                {
                    ExtractPayload(target, false, false, null);
                    return 0;
                }
                catch (Exception ex)
                {
                    Console.Error.WriteLine("INSTALL FAILED: " + ex.Message);
                    return 1;
                }
            }

            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new SetupForm(defaultDir));
            return 0;
        }

        internal static void ExtractPayload(
            string targetDir,
            bool createDesktopShortcut,
            bool createStartMenuShortcut,
            Action<int, string> onProgress)
        {
            string selfPath = Application.ExecutablePath;
            long payloadOffset;
            long payloadLength;

            using (var fs = new FileStream(selfPath, FileMode.Open, FileAccess.Read, FileShare.Read))
            {
                if (fs.Length < 16) throw new InvalidDataException("Installer payload missing.");
                fs.Seek(-16, SeekOrigin.End);
                byte[] footer = new byte[16];
                if (fs.Read(footer, 0, 16) != 16) throw new InvalidDataException("Cannot read footer.");

                for (int i = 0; i < 8; i++)
                {
                    if (footer[8 + i] != FooterMagic[i])
                        throw new InvalidDataException("Invalid installer payload signature.");
                }
                payloadOffset = BitConverter.ToInt64(footer, 0);
                payloadLength = fs.Length - 16 - payloadOffset;
                if (payloadOffset <= 0 || payloadLength <= 0)
                    throw new InvalidDataException("Corrupt payload offset.");
            }

            string tempZip = Path.Combine(Path.GetTempPath(), "arcane_setup_" + Guid.NewGuid().ToString("N") + ".zip");
            try
            {
                if (onProgress != null) onProgress(5, "กำลังเตรียมไฟล์ติดตั้ง...");
                using (var src = new FileStream(selfPath, FileMode.Open, FileAccess.Read, FileShare.Read))
                using (var dst = new FileStream(tempZip, FileMode.Create, FileAccess.Write, FileShare.None))
                {
                    src.Seek(payloadOffset, SeekOrigin.Begin);
                    byte[] buf = new byte[1048576];
                    long remaining = payloadLength;
                    while (remaining > 0)
                    {
                        int read = src.Read(buf, 0, (int)Math.Min(buf.Length, remaining));
                        if (read <= 0) break;
                        dst.Write(buf, 0, read);
                        remaining -= read;
                    }
                }

                Directory.CreateDirectory(targetDir);
                string rootFull = Path.GetFullPath(targetDir).TrimEnd(Path.DirectorySeparatorChar) + Path.DirectorySeparatorChar;

                using (var archive = ZipFile.OpenRead(tempZip))
                {
                    int total = Math.Max(1, archive.Entries.Count);
                    int done = 0;
                    foreach (var entry in archive.Entries)
                    {
                        string destPath = Path.GetFullPath(Path.Combine(targetDir, entry.FullName));
                        if (!destPath.StartsWith(rootFull, StringComparison.OrdinalIgnoreCase))
                            throw new InvalidDataException("Unsafe archive entry.");

                        if (string.IsNullOrEmpty(entry.Name))
                        {
                            Directory.CreateDirectory(destPath);
                        }
                        else
                        {
                            Directory.CreateDirectory(Path.GetDirectoryName(destPath));
                            entry.ExtractToFile(destPath, true);
                        }

                        done++;
                        if (done == total || done % 25 == 0)
                        {
                            int pct = 10 + (int)(85.0 * done / total);
                            if (onProgress != null) onProgress(pct, string.Format("กำลังติดตั้ง ({0}/{1}): {2}", done, total, entry.Name));
                        }
                    }
                }

                if (onProgress != null) onProgress(97, "กำลังสร้างทางลัดและตัวถอนการติดตั้ง...");
                string gameExe = Path.Combine(targetDir, "ArcaneTavern3D.exe");
                string launcherExe = Path.Combine(targetDir, "ArcaneTavernLauncher.exe");
                string launchTarget = File.Exists(launcherExe) ? launcherExe : gameExe;
                string iconSource = File.Exists(gameExe) ? gameExe : launchTarget;

                if (createDesktopShortcut)
                {
                    string lnk = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), "Arcane Tavern 3D.lnk");
                    CreateShortcut(lnk, launchTarget, targetDir, "Arcane Tavern 3D", iconSource);
                }
                if (createStartMenuShortcut)
                {
                    string smDir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), "Arcane Tavern 3D");
                    Directory.CreateDirectory(smDir);
                    CreateShortcut(Path.Combine(smDir, "Arcane Tavern 3D.lnk"), launchTarget, targetDir, "Arcane Tavern 3D", iconSource);
                }

                string uninstPath = Path.Combine(targetDir, "Uninstall-ArcaneTavern3D.cmd");
                File.WriteAllText(uninstPath,
                    "@echo off\r\n" +
                    "echo Removing Arcane Tavern 3D shortcuts...\r\n" +
                    "del /q \"%USERPROFILE%\\Desktop\\Arcane Tavern 3D.lnk\" 2>nul\r\n" +
                    "rmdir /s /q \"%APPDATA%\\Microsoft\\Windows\\Start Menu\\Programs\\Arcane Tavern 3D\" 2>nul\r\n" +
                    "echo Removing program files...\r\n" +
                    "start \"\" cmd /c \"timeout /t 2 >nul & rmdir /s /q \\\"" + targetDir + "\\\"\"\r\n",
                    Encoding.UTF8);

                if (onProgress != null) onProgress(100, "ติดตั้งเสร็จสมบูรณ์!");
            }
            finally
            {
                try { if (File.Exists(tempZip)) File.Delete(tempZip); } catch { }
            }
        }

        private static void CreateShortcut(string shortcutPath, string targetExe, string workDir, string desc, string iconExe)
        {
            Type shellType = Type.GetTypeFromProgID("WScript.Shell");
            if (shellType == null) return;
            dynamic shell = Activator.CreateInstance(shellType);
            dynamic link = shell.CreateShortcut(shortcutPath);
            link.TargetPath = targetExe;
            link.WorkingDirectory = workDir;
            link.Description = desc;
            link.IconLocation = (string.IsNullOrEmpty(iconExe) ? targetExe : iconExe) + ",0";
            link.Save();
        }
    }

    internal sealed class SetupForm : Form
    {
        private readonly TextBox _dirBox;
        private readonly CheckBox _desktopChk;
        private readonly CheckBox _startMenuChk;
        private readonly CheckBox _launchChk;
        private readonly ProgressBar _progress;
        private readonly Label _statusLbl;
        private readonly Button _installBtn;
        private readonly Button _browseBtn;

        public SetupForm(string defaultDir)
        {
            Text = "Arcane Tavern 3D — Setup Installer";
            ClientSize = new Size(560, 320);
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            StartPosition = FormStartPosition.CenterScreen;
            BackColor = Color.FromArgb(14, 18, 28);
            ForeColor = Color.FromArgb(245, 232, 196);

            var title = new Label
            {
                Text = "✦ PROJECT ARCANE TCG 3D — INSTALLER",
                Font = new Font("Segoe UI", 14f, FontStyle.Bold),
                ForeColor = Color.FromArgb(246, 206, 108),
                Location = new Point(22, 18),
                Size = new Size(510, 28)
            };
            Controls.Add(title);

            var sub = new Label
            {
                Text = "ติดตั้งตัวเกม Arcane Tavern 3D พร้อม Authoritative Server ในตัวสำหรับเล่น Full System",
                Font = new Font("Segoe UI", 9.5f),
                ForeColor = Color.FromArgb(186, 204, 228),
                Location = new Point(22, 50),
                Size = new Size(516, 22)
            };
            Controls.Add(sub);

            var dirLbl = new Label
            {
                Text = "โฟลเดอร์ปลายทางสำหรับติดตั้ง (Install Directory):",
                Font = new Font("Segoe UI", 9.5f, FontStyle.Bold),
                Location = new Point(22, 86),
                Size = new Size(340, 20)
            };
            Controls.Add(dirLbl);

            _dirBox = new TextBox
            {
                Text = defaultDir,
                Location = new Point(22, 110),
                Size = new Size(424, 26),
                BackColor = Color.FromArgb(24, 30, 44),
                ForeColor = Color.White,
                BorderStyle = BorderStyle.FixedSingle
            };
            Controls.Add(_dirBox);

            _browseBtn = new Button
            {
                Text = "เลือก...",
                Location = new Point(454, 108),
                Size = new Size(84, 28),
                BackColor = Color.FromArgb(36, 48, 72),
                ForeColor = Color.White,
                FlatStyle = FlatStyle.Flat
            };
            _browseBtn.Click += (_, __) =>
            {
                using (var dlg = new FolderBrowserDialog { SelectedPath = _dirBox.Text })
                {
                    if (dlg.ShowDialog(this) == DialogResult.OK)
                        _dirBox.Text = Path.Combine(dlg.SelectedPath, "ArcaneTavern3D");
                }
            };
            Controls.Add(_browseBtn);

            _desktopChk = new CheckBox { Text = "สร้างไอคอนบน Desktop", Checked = true, Location = new Point(22, 150), Size = new Size(210, 22) };
            _startMenuChk = new CheckBox { Text = "เพิ่มลง Start Menu", Checked = true, Location = new Point(244, 150), Size = new Size(190, 22) };
            _launchChk = new CheckBox { Text = "เปิดเกมทันทีหลังติดตั้งเสร็จ", Checked = true, Location = new Point(22, 178), Size = new Size(260, 22) };
            Controls.Add(_desktopChk);
            Controls.Add(_startMenuChk);
            Controls.Add(_launchChk);

            _progress = new ProgressBar { Location = new Point(22, 214), Size = new Size(516, 20), Minimum = 0, Maximum = 100 };
            Controls.Add(_progress);

            _statusLbl = new Label
            {
                Text = "พร้อมติดตั้ง (กด 'ติดตั้งเลย' เพื่อเริ่ม)",
                Font = new Font("Segoe UI", 9f),
                ForeColor = Color.FromArgb(180, 212, 240),
                Location = new Point(22, 240),
                Size = new Size(516, 20)
            };
            Controls.Add(_statusLbl);

            _installBtn = new Button
            {
                Text = "ติดตั้งเลย (Install)",
                Font = new Font("Segoe UI", 10.5f, FontStyle.Bold),
                Location = new Point(372, 270),
                Size = new Size(166, 36),
                BackColor = Color.FromArgb(204, 142, 34),
                ForeColor = Color.Black,
                FlatStyle = FlatStyle.Flat
            };
            _installBtn.Click += async (_, __) => await RunInstallAsync();
            Controls.Add(_installBtn);
        }

        private async Task RunInstallAsync()
        {
            string targetDir = (_dirBox.Text ?? "").Trim();
            if (string.IsNullOrEmpty(targetDir)) return;

            _installBtn.Enabled = false;
            _browseBtn.Enabled = false;
            _dirBox.Enabled = false;

            bool desk = _desktopChk.Checked;
            bool sm = _startMenuChk.Checked;
            bool launch = _launchChk.Checked;

            try
            {
                await Task.Run(() => Program.ExtractPayload(targetDir, desk, sm, (pct, msg) =>
                {
                    if (!IsHandleCreated) return;
                    BeginInvoke((Action)(() =>
                    {
                        _progress.Value = Math.Max(0, Math.Min(100, pct));
                        _statusLbl.Text = msg;
                    }));
                }));

                if (launch)
                {
                    string launcher = Path.Combine(targetDir, "ArcaneTavernLauncher.exe");
                    string exe = File.Exists(launcher) ? launcher : Path.Combine(targetDir, "ArcaneTavern3D.exe");
                    if (File.Exists(exe))
                        Process.Start(new ProcessStartInfo(exe) { WorkingDirectory = targetDir });
                }
                Close();
            }
            catch (Exception ex)
            {
                MessageBox.Show(this, "เกิดข้อผิดพลาดระหว่างติดตั้ง:\n" + ex.Message, "Install Error", MessageBoxButtons.OK, MessageBoxIcon.Error);
                _installBtn.Enabled = true;
                _browseBtn.Enabled = true;
                _dirBox.Enabled = true;
            }
        }
    }
}
'@

& $csc /nologo /target:winexe /optimize+ `
    /reference:System.Windows.Forms.dll `
    /reference:System.Drawing.dll `
    /reference:System.IO.Compression.dll `
    /reference:System.IO.Compression.FileSystem.dll `
    /reference:Microsoft.CSharp.dll `
    "/out:$stubExe" `
    $stubCs
if ($LASTEXITCODE -ne 0) { throw "csc compilation of installer stub failed" }

# Concatenate stub + zip + 16-byte footer (8B zipOffset + "ATSFX_V1")
if (Test-Path $setupExePath) { Remove-Item $setupExePath -Force }
$outStream = [System.IO.File]::Create($setupExePath)
try {
    $stubStream = [System.IO.File]::OpenRead($stubExe)
    try { $stubStream.CopyTo($outStream) } finally { $stubStream.Close() }

    [long]$zipOffset = $outStream.Position
    $zipStream = [System.IO.File]::OpenRead($tmpZip)
    try { $zipStream.CopyTo($outStream) } finally { $zipStream.Close() }

    $offsetBytes = [System.BitConverter]::GetBytes($zipOffset)
    $magicBytes = [System.Text.Encoding]::ASCII.GetBytes("ATSFX_V1")
    $outStream.Write($offsetBytes, 0, 8)
    $outStream.Write($magicBytes, 0, 8)
} finally {
    $outStream.Close()
}

Remove-Item $stubCs, $stubExe, $tmpZip -Force -ErrorAction SilentlyContinue

$setupMb = [math]::Round(((Get-Item $setupExePath).Length / 1MB), 2)
$portableMb = [math]::Round(((Get-ChildItem $win64Dir -Recurse -File | Measure-Object -Property Length -Sum).Sum / 1MB), 2)
Write-Host ""
Write-Host "=== BUILD COMPLETE ===" -ForegroundColor Green
Write-Host "1) Single-file Windows Setup Installer : $setupExePath ($setupMb MB)"
Write-Host "2) Portable Windows Game Folder        : $exePath (Total folder: $portableMb MB)"
