param(
    [string]$Version = "",
    [string]$ReleaseBaseUrl = "https://github.com/ManasakJS/Arcane-Tavern/releases/latest/download/",
    [string]$Win64Dir = "",
    [string]$OutputDir = "",
    [switch]$SkipSync,
    [switch]$PublishGitHub
)

$ErrorActionPreference = "Stop"

Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

$repoRoot = Split-Path -Parent $PSScriptRoot
$unityStreaming = Join-Path $repoRoot "unity-client\Assets\StreamingAssets"
$launcherCs = Join-Path $repoRoot "launcher\ArcaneTavernLauncher.cs"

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

Write-Host "=== Arcane Tavern 3D — Dual-Layer Patch Release Packager ($Version) ===" -ForegroundColor Cyan
New-Item -ItemType Directory -Path $OutputDir -Force | Out-Null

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

$patchLauncherZip = Join-Path $OutputDir "patch-launcher.zip"
$launcherStage = Join-Path $OutputDir ".tmp_launcher_stage"
if (Test-Path $launcherStage) { Remove-Item $launcherStage -Recurse -Force }
New-Item -ItemType Directory -Path $launcherStage -Force | Out-Null
Copy-Item $launcherOut (Join-Path $launcherStage "ArcaneTavernLauncher.exe") -Force
New-FilteredZip $launcherStage $patchLauncherZip { param($rel) $true } | Out-Null
Remove-Item $launcherStage -Recurse -Force -ErrorAction SilentlyContinue

# 3. Package Layer 2 (In-Game Hot-Patch: Data, CardArt, Audio)
Write-Host "[3/4] Packaging Layer 2 In-Game Hot-Patch bundles..." -ForegroundColor Yellow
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
    $zipPath = Join-Path $OutputDir $spec.asset
    if (New-FilteredZip $srcDir $zipPath { param($rel) $true }) {
        $item = Get-Item $zipPath
        $hotPatchBundles += [ordered]@{
            id = $spec.id
            assetName = $spec.asset
            sha256 = Get-FileSha256 $zipPath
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
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText($hotPatchManifestPath, ($hotPatchManifest | ConvertTo-Json -Depth 6), $utf8NoBom)

# 4. Package Layer 1 (Launcher Delta Bundles: core, server, node-runtime, launcher)
Write-Host "[4/4] Packaging Layer 1 Launcher Delta bundles..." -ForegroundColor Yellow
$launcherBundles = @()
$installedHashes = [ordered]@{}

$hasWin64Build = Test-Path (Join-Path $Win64Dir "ArcaneTavern3D.exe")
if ($hasWin64Build) {
    Copy-Item $launcherOut (Join-Path $Win64Dir "ArcaneTavernLauncher.exe") -Force

    $patchCoreZip = Join-Path $OutputDir "patch-core.zip"
    if (New-FilteredZip $Win64Dir $patchCoreZip {
        param($rel)
        if ($rel -match '^Server/') { return $false }
        if ($rel -in @('ArcaneTavernLauncher.exe', 'ArcaneTavernLauncher.exe.new', 'launcher-state.json', 'patch-config.json', 'Uninstall-ArcaneTavern3D.cmd')) { return $false }
        return $true
    }) {
        $h = Get-FileSha256 $patchCoreZip
        $launcherBundles += [ordered]@{
            id = "core"
            assetName = "patch-core.zip"
            sha256 = $h
            sizeBytes = [int64](Get-Item $patchCoreZip).Length
            extractSubdir = ""
            probeFile = "ArcaneTavern3D.exe"
        }
        $installedHashes["core"] = $h
    }

    $serverDir = Join-Path $Win64Dir "Server"
    $patchServerZip = Join-Path $OutputDir "patch-server.zip"
    if (New-FilteredZip $serverDir $patchServerZip { param($rel) $rel -ne 'node.exe' }) {
        $h = Get-FileSha256 $patchServerZip
        $launcherBundles += [ordered]@{
            id = "server"
            assetName = "patch-server.zip"
            sha256 = $h
            sizeBytes = [int64](Get-Item $patchServerZip).Length
            extractSubdir = "Server"
            probeFile = "Server/index.mjs"
        }
        $installedHashes["server"] = $h
    }

    $patchNodeZip = Join-Path $OutputDir "patch-node-runtime.zip"
    if (New-FilteredZip $serverDir $patchNodeZip { param($rel) $rel -eq 'node.exe' }) {
        $h = Get-FileSha256 $patchNodeZip
        $launcherBundles += [ordered]@{
            id = "node-runtime"
            assetName = "patch-node-runtime.zip"
            sha256 = $h
            sizeBytes = [int64](Get-Item $patchNodeZip).Length
            extractSubdir = "Server"
            probeFile = "Server/node.exe"
        }
        $installedHashes["node-runtime"] = $h
    }
} else {
    Write-Host "Note: $Win64Dir\ArcaneTavern3D.exe not found; packaging launcher + Layer 2 hotpatch manifests only." -ForegroundColor DarkYellow
}

if (Test-Path $patchLauncherZip) {
    $h = Get-FileSha256 $patchLauncherZip
    $launcherBundles += [ordered]@{
        id = "launcher"
        assetName = "patch-launcher.zip"
        sha256 = $h
        sizeBytes = [int64](Get-Item $patchLauncherZip).Length
        extractSubdir = ""
        probeFile = "ArcaneTavernLauncher.exe"
    }
    $installedHashes["launcher"] = $h
}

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
Write-Host "Output  : $OutputDir"
foreach ($a in $releaseAssets) {
    $mb = [math]::Round($a.Length / 1MB, 2)
    Write-Host ("  - {0,-28} ({1} MB)" -f $a.Name, $mb)
}

if ($PublishGitHub) {
    $ghCmd = Get-Command gh -ErrorAction SilentlyContinue
    if (-not $ghCmd) {
        throw "GitHub CLI ('gh') not found in PATH; install gh or upload files manually."
    }
    $tag = if ($Version.StartsWith("v")) { $Version } else { "v$Version" }
    $assetPaths = $releaseAssets | ForEach-Object { $_.FullName }
    Write-Host "Publishing GitHub Release $tag..." -ForegroundColor Cyan
    & gh release create $tag @assetPaths --title "Arcane Tavern $Version" --notes "Auto-patch release $Version" --latest
    if ($LASTEXITCODE -ne 0) { throw "gh release create failed" }
} else {
    $tag = if ($Version.StartsWith("v")) { $Version } else { "v$Version" }
    Write-Host ""
    Write-Host "To publish to GitHub Releases manually:" -ForegroundColor Cyan
    Write-Host "  gh release create $tag `"$OutputDir\*.json`" `"$OutputDir\*.zip`" --title `"Arcane Tavern $Version`" --notes `"Auto-patch release $Version`" --latest"
}
