param(
    [string]$Version = "",
    [string]$ReleaseBaseUrl = "https://github.com/ManasakJS/Arcane-Tavern/releases/latest/download/",
    [string]$Win64Dir = "",
    [string]$OutputDir = "",
    [switch]$SkipSync,
    [switch]$PublishGitHub,
    [switch]$FileLevel,
    [bool]$ReusePreviousRelease = $true
)

$ErrorActionPreference = "Stop"

Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
[System.Net.ServicePointManager]::SecurityProtocol = [System.Net.SecurityProtocolType]::Tls12

$repoRoot = Split-Path -Parent $PSScriptRoot
$unityStreaming = Join-Path $repoRoot "unity-client\Assets\StreamingAssets"
$launcherCs = Join-Path $repoRoot "launcher\ArcaneTavernLauncher.cs"
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)

if ([string]::IsNullOrWhiteSpace($Win64Dir)) {
    $Win64Dir = Join-Path $repoRoot "builds\ArcaneTavern3D-Win64"
}
if ([string]::IsNullOrWhiteSpace($OutputDir)) {
    $OutputDir = Join-Path $repoRoot "builds\patch-release"
}
if (-not $ReleaseBaseUrl.EndsWith("/")) {
    $ReleaseBaseUrl = $ReleaseBaseUrl + "/"
}

if ([string]::IsNullOrWhiteSpace($Version)) {
    $pkgVer = "0.1.0"
    $pkgPath = Join-Path $repoRoot "package.json"
    if (Test-Path $pkgPath) {
        try {
            $pkg = Get-Content $pkgPath -Raw -Encoding UTF8 | ConvertFrom-Json
            if ($pkg.version) { $pkgVer = [string]$pkg.version }
        } catch {}
    }
    $gitShort = ""
    try {
        $gitShort = (& git -C $repoRoot rev-parse --short HEAD 2>$null | Out-String).Trim()
    } catch {}
    $Version = if ($gitShort) { "$pkgVer-$gitShort" } else { $pkgVer }
}

function Get-FileSha256([string]$filePath) {
    $sha = [System.Security.Cryptography.SHA256]::Create()
    try {
        $fs = [System.IO.File]::OpenRead($filePath)
        try {
            $hash = $sha.ComputeHash($fs)
            return ([System.BitConverter]::ToString($hash)).Replace("-", "").ToLowerInvariant()
        } finally {
            $fs.Close()
        }
    } finally {
        $sha.Dispose()
    }
}

function Get-ContentHash(
    [string]$sourceDir,
    [scriptblock]$includeFilter
) {
    if (-not (Test-Path $sourceDir)) { return $null }
    $rootFull = [System.IO.Path]::GetFullPath($sourceDir).TrimEnd('\', '/') + [System.IO.Path]::DirectorySeparatorChar
    $entries = New-Object System.Collections.Generic.List[string]
    $files = Get-ChildItem -Path $sourceDir -Recurse -File
    foreach ($f in $files) {
        $rel = $f.FullName.Substring($rootFull.Length).Replace('\', '/')
        if ($includeFilter -and (-not (& $includeFilter $rel))) { continue }
        $fHash = Get-FileSha256 $f.FullName
        $entries.Add("$rel|$($f.Length)|$fHash")
    }
    if ($entries.Count -eq 0) { return $null }
    $entries.Sort([System.StringComparer]::Ordinal)
    $joined = [string]::Join("`n", $entries.ToArray())
    $bytes = $utf8NoBom.GetBytes($joined)
    $sha = [System.Security.Cryptography.SHA256]::Create()
    try {
        $hash = $sha.ComputeHash($bytes)
        return ([System.BitConverter]::ToString($hash)).Replace("-", "").ToLowerInvariant()
    } finally {
        $sha.Dispose()
    }
}

function New-FilteredZip(
    [string]$sourceDir,
    [string]$zipPath,
    [scriptblock]$includeFilter
) {
    if (Test-Path $zipPath) { Remove-Item $zipPath -Force }
    if (-not (Test-Path $sourceDir)) { return $false }

    $rootFull = [System.IO.Path]::GetFullPath($sourceDir).TrimEnd('\', '/') + [System.IO.Path]::DirectorySeparatorChar
    $files = Get-ChildItem -Path $sourceDir -Recurse -File
    $count = 0

    $fs = [System.IO.File]::Create($zipPath)
    try {
        $archive = New-Object System.IO.Compression.ZipArchive($fs, [System.IO.Compression.ZipArchiveMode]::Create, $false)
        try {
            foreach ($f in $files) {
                $rel = $f.FullName.Substring($rootFull.Length).Replace('\', '/')
                if ($includeFilter -and (-not (& $includeFilter $rel))) { continue }
                [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile(
                    $archive,
                    $f.FullName,
                    $rel,
                    [System.IO.Compression.CompressionLevel]::Optimal
                ) | Out-Null
                $count++
            }
        } finally {
            $archive.Dispose()
        }
    } finally {
        $fs.Close()
    }

    if ($count -eq 0) {
        if (Test-Path $zipPath) { Remove-Item $zipPath -Force }
        return $false
    }
    return $true
}

function Try-FetchRemoteManifest([string]$manifestName) {
    if (-not $ReusePreviousRelease) { return $null }
    try {
        $url = "$ReleaseBaseUrl$manifestName"
        $resp = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 12
        if ($resp.StatusCode -ne 200) { return $null }
        $raw = if ($resp.Content -is [byte[]]) { $utf8NoBom.GetString($resp.Content) } else { [string]$resp.Content }
        $raw = $raw.TrimStart([char]0xFEFF).Trim()
        return ($raw | ConvertFrom-Json)
    } catch {
        return $null
    }
}

function Resolve-ReusableBundle(
    $prevManifest,
    [string]$bundleId,
    [string]$contentHash
) {
    if (-not $ReusePreviousRelease -or -not $prevManifest -or -not $prevManifest.bundles -or [string]::IsNullOrWhiteSpace($contentHash)) {
        return $null
    }
    $match = $null
    foreach ($pb in $prevManifest.bundles) {
        if ($pb.id -eq $bundleId) { $match = $pb; break }
    }
    if (-not $match -or [string]::IsNullOrWhiteSpace($match.contentHash)) { return $null }
    if ($match.contentHash.Trim().ToLowerInvariant() -ne $contentHash.ToLowerInvariant()) { return $null }

    $dlUrl = if ($match.downloadUrl) { [string]$match.downloadUrl } else { $null }
    if ([string]::IsNullOrWhiteSpace($dlUrl) -and $prevManifest.version) {
        $prevVer = [string]$prevManifest.version
        $prevTag = if ($prevVer.StartsWith("v")) { $prevVer } else { "v$prevVer" }
        if ($ReleaseBaseUrl -match "^(https://github\.com/[^/]+/[^/]+/)releases/latest/download/$") {
            $dlUrl = "$($Matches[1])releases/download/$prevTag/$($match.assetName)"
        }
    }
    if ([string]::IsNullOrWhiteSpace($dlUrl)) { return $null }

    return [ordered]@{
        id = $bundleId
        assetName = [string]$match.assetName
        sha256 = [string]$match.sha256
        contentHash = $contentHash
        sizeBytes = [int64]$match.sizeBytes
        downloadUrl = $dlUrl
    }
}

if ($FileLevel) {
    # Use the completed player's StreamingAssets, never re-sync or recompile the launcher.
    if (!$ReusePreviousRelease -or $ReleaseBaseUrl -ne 'https://github.com/ManasakJS/Arcane-Tavern/releases/latest/download/') {
        throw 'File-level patches require the previous Arcane Tavern GitHub release.'
    }
    $packArgs = @((Join-Path $PSScriptRoot 'file_release.py'), $Version, '--build', $Win64Dir, '--output', $OutputDir)
    if ($PublishGitHub) { $packArgs += '--publish' }
    & python.exe @packArgs
    if ($LASTEXITCODE -ne 0) { throw 'File-level packaging failed' }
    return
}

Write-Host "=== Arcane Tavern 3D — Granular Changed-Only Patch Packager ($Version) ===" -ForegroundColor Cyan
New-Item -ItemType Directory -Path $OutputDir -Force | Out-Null

# Clean previous release output files so only changed assets + manifests remain in OutputDir
Get-ChildItem -Path $OutputDir -File | Where-Object { $_.Extension -in @('.zip', '.json', '.exe') } | Remove-Item -Force -ErrorAction SilentlyContinue

# 1. Sync StreamingAssets if needed
if (-not $SkipSync) {
    $syncScript = Join-Path $PSScriptRoot "sync-unity-assets.ps1"
    if (Test-Path $syncScript) {
        Write-Host "[1/4] Syncing Unity StreamingAssets..." -ForegroundColor Yellow
        & powershell -ExecutionPolicy Bypass -File $syncScript
        if ($LASTEXITCODE -ne 0) { throw "sync-unity-assets.ps1 failed" }
    }
}

# 2. Compile Launcher EXE
Write-Host "[2/4] Compiling ArcaneTavernLauncher.exe..." -ForegroundColor Yellow
$csc = "C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if (-not (Test-Path $csc)) { throw "csc.exe (.NET 4.x) not found at $csc" }
if (-not (Test-Path $launcherCs)) { throw "Launcher source missing at $launcherCs" }

$launcherOut = Join-Path $OutputDir "ArcaneTavernLauncher.exe"
& $csc /nologo /target:winexe /optimize+ `
    /reference:System.Windows.Forms.dll `
    /reference:System.Drawing.dll `
    /reference:System.IO.Compression.dll `
    /reference:System.IO.Compression.FileSystem.dll `
    /reference:System.Web.Extensions.dll `
    /reference:System.Net.Http.dll `
    "/out:$launcherOut" `
    $launcherCs
if ($LASTEXITCODE -ne 0) { throw "csc compilation of ArcaneTavernLauncher.cs failed" }

$prevHotPatchManifest = Try-FetchRemoteManifest "hotpatch-manifest.json"
$prevLauncherManifest = Try-FetchRemoteManifest "launcher-manifest.json"

# 3. Package Layer 2 (In-Game Hot-Patch: Data, CardArt, Audio)
Write-Host "[3/4] Checking & Packaging Layer 2 In-Game Hot-Patch bundles..." -ForegroundColor Yellow
$winStreaming = Join-Path $Win64Dir "ArcaneTavern3D_Data\StreamingAssets"
$streamingSource = if (Test-Path $winStreaming) { $winStreaming } else { $unityStreaming }
$nowUtc = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ssZ")

$hotPatchBundles = @()
$layer2Specs = @(
    @{ id = "data";  dir = "Data";    asset = "hotpatch-data.zip";  subdir = "Data" },
    @{ id = "art";   dir = "CardArt"; asset = "hotpatch-art.zip";   subdir = "CardArt" },
    @{ id = "audio"; dir = "Audio";   asset = "hotpatch-audio.zip"; subdir = "Audio" }
)
foreach ($spec in $layer2Specs) {
    $srcDir = Join-Path $streamingSource $spec.dir
    $cHash = Get-ContentHash $srcDir { param($rel) $true }
    if (-not $cHash) { continue }

    $reused = Resolve-ReusableBundle $prevHotPatchManifest $spec.id $cHash
    if ($reused) {
        Write-Host ("  [REUSE] {0,-14} unchanged (contentHash={1})" -f $spec.asset, $cHash.Substring(0, 12)) -ForegroundColor DarkGreen
        $hotPatchBundles += [ordered]@{
            id = $spec.id
            assetName = $reused.assetName
            sha256 = $reused.sha256
            contentHash = $cHash
            sizeBytes = $reused.sizeBytes
            targetSubdir = $spec.subdir
            downloadUrl = $reused.downloadUrl
        }
        continue
    }

    $zipPath = Join-Path $OutputDir $spec.asset
    if (New-FilteredZip $srcDir $zipPath { param($rel) $true }) {
        $item = Get-Item $zipPath
        $mb = [math]::Round($item.Length / 1MB, 2)
        Write-Host ("  [PACK ] {0,-14} {1} MB (changed)" -f $spec.asset, $mb) -ForegroundColor Cyan
        $hotPatchBundles += [ordered]@{
            id = $spec.id
            assetName = $spec.asset
            sha256 = Get-FileSha256 $zipPath
            contentHash = $cHash
            sizeBytes = [int64]$item.Length
            targetSubdir = $spec.subdir
        }
    }
}

$hotPatchManifest = [ordered]@{
    schemaVersion = 1
    version = $Version
    buildTimeUtc = $nowUtc
    bundles = $hotPatchBundles
    deletedPaths = @()
}
$hotPatchManifestPath = Join-Path $OutputDir "hotpatch-manifest.json"
[System.IO.File]::WriteAllText($hotPatchManifestPath, ($hotPatchManifest | ConvertTo-Json -Depth 6), $utf8NoBom)

# 4. Package Layer 1 (Granular Launcher Delta Bundles without StreamingAssets duplication)
Write-Host "[4/4] Checking & Packaging Layer 1 Granular Launcher bundles..." -ForegroundColor Yellow
$launcherBundles = @()
$installedHashes = [ordered]@{}

$hasWin64Build = Test-Path (Join-Path $Win64Dir "ArcaneTavern3D.exe")
if ($hasWin64Build) {
    Copy-Item $launcherOut (Join-Path $Win64Dir "ArcaneTavernLauncher.exe") -Force

    $layer1Specs = @(
        @{
            id = "managed"
            srcDir = $Win64Dir
            asset = "patch-managed.zip"
            extractSubdir = ""
            probeFile = "ArcaneTavern3D_Data/Managed/Assembly-CSharp.dll"
            filter = { param($rel) $rel -match '^ArcaneTavern3D_Data/Managed/' }
        },
        @{
            id = "data-assets"
            srcDir = $Win64Dir
            asset = "patch-data-assets.zip"
            extractSubdir = ""
            probeFile = "ArcaneTavern3D_Data/globalgamemanagers"
            filter = {
                param($rel)
                ($rel -match '^ArcaneTavern3D_Data/') -and
                ($rel -notmatch '^ArcaneTavern3D_Data/Managed/') -and
                ($rel -notmatch '^ArcaneTavern3D_Data/StreamingAssets/')
            }
        },
        @{
            id = "engine"
            srcDir = $Win64Dir
            asset = "patch-engine.zip"
            extractSubdir = ""
            probeFile = "ArcaneTavern3D.exe"
            filter = {
                param($rel)
                if ($rel -match '^Server/') { return $false }
                if ($rel -match '^ArcaneTavern3D_Data/') { return $false }
                if ($rel -in @('ArcaneTavernLauncher.exe', 'ArcaneTavernLauncher.exe.new', 'launcher-state.json', 'patch-config.json', 'Uninstall-ArcaneTavern3D.cmd')) { return $false }
                return $true
            }
        },
        @{
            id = "server"
            srcDir = (Join-Path $Win64Dir "Server")
            asset = "patch-server.zip"
            extractSubdir = "Server"
            probeFile = "Server/index.mjs"
            filter = { param($rel) $rel -ne 'node.exe' }
        },
        @{
            id = "node-runtime"
            srcDir = (Join-Path $Win64Dir "Server")
            asset = "patch-node-runtime.zip"
            extractSubdir = "Server"
            probeFile = "Server/node.exe"
            filter = { param($rel) $rel -eq 'node.exe' }
        }
    )

    foreach ($spec in $layer1Specs) {
        $cHash = Get-ContentHash $spec.srcDir $spec.filter
        if (-not $cHash) { continue }

        $reused = Resolve-ReusableBundle $prevLauncherManifest $spec.id $cHash
        if ($reused) {
            Write-Host ("  [REUSE] {0,-24} unchanged (contentHash={1})" -f $spec.asset, $cHash.Substring(0, 12)) -ForegroundColor DarkGreen
            $launcherBundles += [ordered]@{
                id = $spec.id
                assetName = $reused.assetName
                sha256 = $reused.sha256
                contentHash = $cHash
                sizeBytes = $reused.sizeBytes
                extractSubdir = $spec.extractSubdir
                probeFile = $spec.probeFile
                downloadUrl = $reused.downloadUrl
            }
            $installedHashes[$spec.id] = $reused.sha256
            continue
        }

        $zipPath = Join-Path $OutputDir $spec.asset
        if (New-FilteredZip $spec.srcDir $zipPath $spec.filter) {
            $h = Get-FileSha256 $zipPath
            $sz = [int64](Get-Item $zipPath).Length
            $mb = [math]::Round($sz / 1MB, 2)
            Write-Host ("  [PACK ] {0,-24} {1} MB (changed)" -f $spec.asset, $mb) -ForegroundColor Cyan
            $launcherBundles += [ordered]@{
                id = $spec.id
                assetName = $spec.asset
                sha256 = $h
                contentHash = $cHash
                sizeBytes = $sz
                extractSubdir = $spec.extractSubdir
                probeFile = $spec.probeFile
            }
            $installedHashes[$spec.id] = $h
        }
    }
} else {
    Write-Host "Note: $Win64Dir\ArcaneTavern3D.exe not found; packaging launcher + Layer 2 hotpatch manifests only." -ForegroundColor DarkYellow
}

# Launcher bundle (always compute contentHash from ArcaneTavernLauncher.exe)
$launcherStage = Join-Path $OutputDir ".tmp_launcher_stage"
if (Test-Path $launcherStage) { Remove-Item $launcherStage -Recurse -Force }
New-Item -ItemType Directory -Path $launcherStage -Force | Out-Null
Copy-Item $launcherOut (Join-Path $launcherStage "ArcaneTavernLauncher.exe") -Force
$launcherContentHash = Get-ContentHash $launcherStage { param($rel) $true }
$reusedLauncher = Resolve-ReusableBundle $prevLauncherManifest "launcher" $launcherContentHash
if ($reusedLauncher) {
    Write-Host ("  [REUSE] {0,-24} unchanged (contentHash={1})" -f "patch-launcher.zip", $launcherContentHash.Substring(0, 12)) -ForegroundColor DarkGreen
    $launcherBundles += [ordered]@{
        id = "launcher"
        assetName = $reusedLauncher.assetName
        sha256 = $reusedLauncher.sha256
        contentHash = $launcherContentHash
        sizeBytes = $reusedLauncher.sizeBytes
        extractSubdir = ""
        probeFile = "ArcaneTavernLauncher.exe"
        downloadUrl = $reusedLauncher.downloadUrl
    }
    $installedHashes["launcher"] = $reusedLauncher.sha256
} else {
    $patchLauncherZip = Join-Path $OutputDir "patch-launcher.zip"
    if (New-FilteredZip $launcherStage $patchLauncherZip { param($rel) $true }) {
        $h = Get-FileSha256 $patchLauncherZip
        $sz = [int64](Get-Item $patchLauncherZip).Length
        $launcherBundles += [ordered]@{
            id = "launcher"
            assetName = "patch-launcher.zip"
            sha256 = $h
            contentHash = $launcherContentHash
            sizeBytes = $sz
            extractSubdir = ""
            probeFile = "ArcaneTavernLauncher.exe"
        }
        $installedHashes["launcher"] = $h
    }
}
Remove-Item $launcherStage -Recurse -Force -ErrorAction SilentlyContinue

$launcherManifest = [ordered]@{
    schemaVersion = 1
    version = $Version
    buildTimeUtc = $nowUtc
    bundles = $launcherBundles
    deletedPaths = @()
}
$launcherManifestPath = Join-Path $OutputDir "launcher-manifest.json"
[System.IO.File]::WriteAllText($launcherManifestPath, ($launcherManifest | ConvertTo-Json -Depth 6), $utf8NoBom)

# Write patch-config.json & pre-seeded launcher-state.json into Win64 build dir if present
if ($hasWin64Build) {
    $patchCfgPath = Join-Path $Win64Dir "patch-config.json"
    $patchCfgJson = ([ordered]@{
        releaseBaseUrl = $ReleaseBaseUrl
        gameExecutable = "ArcaneTavern3D.exe"
    } | ConvertTo-Json -Depth 4)
    [System.IO.File]::WriteAllText($patchCfgPath, $patchCfgJson, $utf8NoBom)

    $launcherStatePath = Join-Path $Win64Dir "launcher-state.json"
    $launcherStateJson = ([ordered]@{
        version = $Version
        installedBundles = $installedHashes
    } | ConvertTo-Json -Depth 4)
    [System.IO.File]::WriteAllText($launcherStatePath, $launcherStateJson, $utf8NoBom)
}

$releaseAssets = Get-ChildItem -Path $OutputDir -File | Where-Object { $_.Extension -in @('.json', '.zip') } | Sort-Object Name

Write-Host ""
Write-Host "=== PATCH RELEASE READY ===" -ForegroundColor Green
Write-Host "Version : $Version"
Write-Host "Output  : $OutputDir (Only manifests + changed bundles)"
foreach ($a in $releaseAssets) {
    $mb = [math]::Round($a.Length / 1MB, 2)
    Write-Host ("  - {0,-28} ({1} MB)" -f $a.Name, $mb)
}

if ($PublishGitHub) {
    $ghCmd = Get-Command gh -ErrorAction SilentlyContinue
    $ghExe = if ($ghCmd) { $ghCmd.Source } elseif (Test-Path "C:\Program Files\GitHub CLI\gh.exe") { "C:\Program Files\GitHub CLI\gh.exe" } else { $null }
    if (-not $ghExe) {
        throw "GitHub CLI ('gh') not found; install gh or upload files manually."
    }
    $tag = if ($Version.StartsWith("v")) { $Version } else { "v$Version" }
    $assetPaths = $releaseAssets | ForEach-Object { $_.FullName }
    Write-Host "Publishing GitHub Release $tag ($($assetPaths.Count) files)..." -ForegroundColor Cyan
    & $ghExe release create $tag @assetPaths --title "Arcane Tavern $Version" --notes "Auto-patch release $Version" --latest
    if ($LASTEXITCODE -ne 0) { throw "gh release create failed" }
} else {
    $tag = if ($Version.StartsWith("v")) { $Version } else { "v$Version" }
    Write-Host ""
    Write-Host "To publish changed assets to GitHub Releases:" -ForegroundColor Cyan
    Write-Host "  gh release create $tag `"$OutputDir\*.json`" `"$OutputDir\*.zip`" --title `"Arcane Tavern $Version`" --notes `"Auto-patch release $Version`" --latest"
}
