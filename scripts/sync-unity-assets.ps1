$ErrorActionPreference = "Stop"

$repoRoot = Split-Path -Parent $PSScriptRoot
$framesOut = Join-Path $repoRoot "unity-client\Assets\Resources\Frames"
$dataOut = Join-Path $repoRoot "unity-client\Assets\StreamingAssets\Data"
$artOut = Join-Path $repoRoot "unity-client\Assets\StreamingAssets\CardArt"

New-Item -ItemType Directory -Path $framesOut, $dataOut, $artOut -Force | Out-Null

# 1. Export real engine cards-all.json, decks-presets.json, and colors-meta.json via tsx
$tsExport = @'
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { getAllCards, getAllDecks } from './src/engine/cardRegistry';
import { MANA_COLORS, RESOURCE_META } from './src/data/colors';
import { MANA_COLOR_ORDER } from './src/engine/mana';
import pveStory from './src/data/pve-campaign-story.json';
import { PVE_NPC_MATCHES } from './src/engine/pveNpcMatches';
import { getPveObjectiveSpec } from './src/engine/pveObjectiveCatalog';
import { PVE_CHAPTER_GOLD, PVE_STAGES_PER_CHAPTER } from './src/engine/pveProgress';

const artDir = path.resolve('src/components/card-art');
const artFiles = new Set(fs.readdirSync(artDir));

const GRAY_CARRYOVER = new Map([
  ['dec12-gray-001', 'mana_acceleration_ritual'],
  ['dec12-gray-002', 'chrono_apprentice'],
  ['dec12-gray-003', 'ex-gray-012'],
  ['dec12-gray-004', 'ex-gray-008'],
  ['dec12-gray-005', 'glo-ctl-gry-04'],
  ['dec12-gray-006', 'glo-ctl-gry-09'],
  ['dec12-gray-007', 'ex-gray-021'],
  ['dec12-gray-008', 'temporal_rift_mage'],
  ['dec12-gray-009', 'ex-gray-015'],
  ['dec12-gray-013', 'ex-gray-005'],
  ['dec12-gray-016', 'glo-ctl-gry-12'],
  ['dec12-gray-017', 'chrono_warden_golem'],
  ['dec12-gray-018', 'glo-ctl-gry-11'],
  ['dec12-gray-020', 'ex-gray-030'],
  ['dec12-gray-021', 'ex-gray-018'],
  ['dec12-gray-022', 'paradox_drake'],
  ['dec12-gray-025', 'ex-gray-029'],
  ['dec12-gray-027', 'ex-gray-028'],
  ['dec12-gray-035', 'ex-gray-006'],
  ['dec12-gray-045', 'ex-gray-022'],
]);

function resolveArtId(cardId: string): string {
  if (!cardId) return '';
  if (cardId === 'dec11-blue-069') return resolveArtId('dec11-blue-056');
  if (cardId.startsWith('glo-echo-')) return resolveArtId(cardId.slice('glo-echo-'.length));
  if (artFiles.has(`${cardId}.webp`) || artFiles.has(`${cardId}.png`)) return cardId;
  const carry = GRAY_CARRYOVER.get(cardId);
  if (carry) return resolveArtId(carry);
  return cardId;
}

const cards = getAllCards().map((c) => ({
  id: c.id,
  artId: resolveArtId(c.id),
  name: c.name,
  nameEn: c.nameEn,
  cost: c.cost,
  manaCost: c.manaCost,
  color: c.color,
  colors: c.colors,
  type: c.type,
  rarity: c.rarity ?? 'COMMON',
  attack: c.attack ?? 0,
  health: c.health ?? 0,
  baseArmor: c.baseArmor ?? 0,
  keywords: c.keywords ?? [],
  description: c.description ?? '',
  descriptionEn: c.descriptionEn ?? '',
  targetRequirement: c.targetRequirement ?? 'NONE',
  castModes: c.cleanseModes ?? null,
  activatedAbility: c.activatedAbility ? {
    id: c.activatedAbility.id,
    name: c.activatedAbility.name,
    description: c.activatedAbility.description,
    targetRequirement: c.activatedAbility.targetRequirement,
    cost: c.activatedAbility.cost,
  } : null,
  fieldBiome: c.fieldBiome ?? null,
  fieldAura: c.fieldAura ? { kind: c.fieldAura.kind, description: c.fieldAura.description } : null,
  accentColor: c.art?.accentColor ?? '#e2b857',
  collectible: c.collectible,
  retired: Boolean(c.retired),
}));

const decks = getAllDecks().map((d) => ({
  id: d.id,
  name: d.name,
  nameEn: d.nameEn,
  description: d.description,
  descriptionEn: d.descriptionEn ?? '',
  color: d.color,
  colors: d.colors,
  accentColor: d.accentColor,
  cardIds: d.cardIds,
}));

const colorsMeta = {
  order: MANA_COLOR_ORDER,
  manaColors: MANA_COLORS,
  resources: RESOURCE_META,
};

const outDir = path.resolve('unity-client/Assets/StreamingAssets/Data');
fs.writeFileSync(path.join(outDir, 'cards-all.json'), JSON.stringify({ cards }), 'utf8');
fs.writeFileSync(path.join(outDir, 'decks-presets.json'), JSON.stringify({ decks }), 'utf8');
fs.writeFileSync(path.join(outDir, 'colors-meta.json'), JSON.stringify(colorsMeta, null, 2), 'utf8');

const npcById = new Map(PVE_NPC_MATCHES.map((m) => [m.id, m]));
const pveChapters = (pveStory as any[]).map((ch) => ({
  number: ch.number,
  id: ch.id,
  theme: ch.theme,
  color: ch.color,
  leader: ch.leader,
  story: ch.story,
  goldReward: PVE_CHAPTER_GOLD[ch.number - 1] ?? 0,
  stages: (ch.stages as any[]).map((st) => {
    const npc = npcById.get(st.id);
    const obj = getPveObjectiveSpec(st.id);
    return {
      id: st.id,
      number: st.number,
      globalStage: (ch.number - 1) * PVE_STAGES_PER_CHAPTER + st.number,
      npc: st.npc,
      title: st.title,
      dialogue: st.dialogue,
      objective: st.objective,
      portraitBrief: st.portraitBrief ?? '',
      role: st.role ?? 'npc',
      hp: npc?.hp ?? 40,
      difficulty: npc?.difficulty ?? 'normal',
      colors: npc?.colors ?? [],
      objectiveKind: obj?.kind ?? 'duel',
      objectiveLabel: obj?.label ?? st.objective,
      objectiveDescription: obj?.description ?? st.objective,
      objectiveGoal: obj?.goal ?? 1,
      objectiveDeadline: obj?.deadline ?? 0,
      beats: st.beats ?? [],
    };
  }),
}));
fs.writeFileSync(
  path.join(outDir, 'pve-campaign.json'),
  JSON.stringify({ chapterGold: [...PVE_CHAPTER_GOLD], chapters: pveChapters }),
  'utf8',
);

// Export build-info.json & i18n-en.json (Wave D)
const pkg = JSON.parse(fs.readFileSync(path.resolve('package.json'), 'utf8'));
let gitCommit = 'local';
try {
  gitCommit = execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim() || 'local';
} catch {
  // Ignore when git metadata is unavailable
}
fs.writeFileSync(
  path.join(outDir, 'build-info.json'),
  JSON.stringify({
    version: pkg.version ?? '0.1.0',
    commit: gitCommit,
    builtAt: new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 19).replace('T', ' ') + ' TH',
  }, null, 2),
  'utf8',
);

const menuEn = JSON.parse(fs.readFileSync(path.resolve('src/i18n/menu.en.json'), 'utf8'));
const cardDetailsEn = JSON.parse(fs.readFileSync(path.resolve('src/i18n/card-details.en.json'), 'utf8'));
const cardDescsEn = JSON.parse(fs.readFileSync(path.resolve('src/i18n/card-descriptions.en.json'), 'utf8'));
fs.writeFileSync(
  path.join(outDir, 'i18n-en.json'),
  JSON.stringify({ labels: { ...menuEn, ...cardDetailsEn }, descriptions: cardDescsEn }),
  'utf8',
);

console.log(`Exported ${cards.length} cards, ${decks.length} preset decks, ${pveChapters.length} PvE chapters, i18n-en, and build-info (${pkg.version} / ${gitCommit})`);
'@

Push-Location $repoRoot
try {
    $tempTs = Join-Path $repoRoot ".tmp_export_unity_data.ts"
    Set-Content -Path $tempTs -Value $tsExport -Encoding UTF8
    & npx.cmd tsx $tempTs
    if ($LASTEXITCODE -ne 0) { throw "tsx export failed with code $LASTEXITCODE" }
    Remove-Item $tempTs -Force -ErrorAction SilentlyContinue
} finally {
    Pop-Location
}

# 2. Convert 8 painted rarity frames & card artworks via Windows WIC
Add-Type -AssemblyName PresentationCore

function Convert-ToPngIfNeeded([string]$srcPath, [string]$dstPath) {
    if ((Test-Path $dstPath) -and ((Get-Item $dstPath).LastWriteTimeUtc -ge (Get-Item $srcPath).LastWriteTimeUtc)) {
        return $false
    }
    $fs = [System.IO.File]::OpenRead($srcPath)
    try {
        $dec = [System.Windows.Media.Imaging.BitmapDecoder]::Create(
            $fs,
            [System.Windows.Media.Imaging.BitmapCreateOptions]::PreservePixelFormat,
            [System.Windows.Media.Imaging.BitmapCacheOption]::OnLoad)
        $enc = New-Object System.Windows.Media.Imaging.PngBitmapEncoder
        $enc.Frames.Add($dec.Frames[0])
        $out = [System.IO.File]::Create($dstPath)
        try { $enc.Save($out) } finally { $out.Close() }
    } finally {
        $fs.Close()
    }
    return $true
}

$frameFiles = Get-ChildItem -Path (Join-Path $repoRoot "src\components") -Filter "painted-*.webp" -File
$frameCount = 0
foreach ($f in $frameFiles) {
    $dst = Join-Path $framesOut ($f.BaseName + ".png")
    if (Convert-ToPngIfNeeded $f.FullName $dst) { $frameCount++ }
}

$artFiles = Get-ChildItem -Path (Join-Path $repoRoot "src\components\card-art") -File | Where-Object {
    ($_.Extension -eq ".webp" -or $_.Extension -eq ".png") -and ($_.Name -notlike "*.fitted.*")
}

$artConverted = 0
$artSkipped = 0
foreach ($a in $artFiles) {
    $dst = Join-Path $artOut ($a.BaseName + ".png")
    if ($a.Extension -eq ".png") {
        if (-not (Test-Path $dst) -or ((Get-Item $dst).LastWriteTimeUtc -lt $a.LastWriteTimeUtc)) {
            Copy-Item -Path $a.FullName -Destination $dst -Force
            $artConverted++
        } else {
            $artSkipped++
        }
    } else {
        if (Convert-ToPngIfNeeded $a.FullName $dst) { $artConverted++ } else { $artSkipped++ }
    }
}

# 3. Sync MP3/OGG audio clips from public\audio into StreamingAssets\Audio
$audioSrc = Join-Path $repoRoot "public\audio"
$audioOut = Join-Path $repoRoot "unity-client\Assets\StreamingAssets\Audio"
$audioCopied = 0
$audioSkipped = 0
if (Test-Path $audioSrc) {
    $audioFiles = Get-ChildItem -Path $audioSrc -Recurse -File -Include *.mp3,*.ogg
    foreach ($af in $audioFiles) {
        $rel = $af.FullName.Substring($audioSrc.Length).TrimStart('\', '/')
        $dst = Join-Path $audioOut $rel
        $dstDir = Split-Path -Parent $dst
        if (-not (Test-Path $dstDir)) {
            New-Item -ItemType Directory -Path $dstDir -Force | Out-Null
        }
        if (-not (Test-Path $dst) -or ((Get-Item $dst).LastWriteTimeUtc -lt $af.LastWriteTimeUtc)) {
            Copy-Item -Path $af.FullName -Destination $dst -Force
            $audioCopied++
        } else {
            $audioSkipped++
        }
    }
}

Write-Output "Frames converted: $frameCount (total frames: $($frameFiles.Count))"
Write-Output "CardArt converted: $artConverted, skipped(up-to-date): $artSkipped, total: $($artFiles.Count)"
Write-Output "Audio copied: $audioCopied, skipped(up-to-date): $audioSkipped"
