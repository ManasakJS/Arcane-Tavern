#!/usr/bin/env node
/**
 * Generates minified `public/data/card-catalog.json` and `src/engine/cardCatalogVersion.ts`
 * directly from `src/engine/cardCatalogSource.ts` so the browser & AI worker never bundle
 * 2.7 MB of card JSONs as JS object literals or duplicate them inside `aiWorker.js`.
 *
 * Uses the exact JSON import order and merge rules defined in `src/engine/cardCatalogSource.ts`.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT, 'src', 'data');
const OUT_DIR = path.join(ROOT, 'public', 'data');
const OUT_JSON = path.join(OUT_DIR, 'card-catalog.json');
const OUT_VERSION_TS = path.join(ROOT, 'src', 'engine', 'cardCatalogVersion.ts');

const readJson = (filename) =>
  JSON.parse(fs.readFileSync(path.join(DATA_DIR, filename), 'utf8'));

const retiredFiles = [
  'blue-rework-retired.json',
  'white-rework-retired.json',
  'dec12-glojo-black-retired.json',
  'dec12-gray-retired.json',
  'dec13-green-retired.json',
  'dec20-sheet-retired.json',
  'black-manor-v2-retired.json',
  'gbr-v2-retired.json',
  'w7-campaign-retired.json',
  'white-core-v2-retired.json',
  'gray-v2-retired.json',
  'patch010003-retired.json',
];

const retiredIds = new Set();
for (const file of retiredFiles) {
  for (const id of readJson(file)) retiredIds.add(id);
}
for (const id of [
  'ex-blue-006',
  'aqua_shifter',
  'dec13-time-016',
  'dec12-gray-032',
  'dec12-gray-012',
  'dec12-gray-031',
  'dec12-gray-036',
]) {
  retiredIds.delete(id);
}

const baseCardFiles = [
  'cards.json',
  'million-year-campaign-cards.json',
  'white-core-v2-cards.json',
  'w7-campaign-cards.json',
  'black-manor-v2-cards.json',
  'glojo-cards.json',
  'expansion-cards.json',
  'red-rework-cards.json',
  'blue-rework-cards.json',
  'dec11-ice-giant-cards.json',
  'white-rework-cards.json',
  'dec12-glojo-staging-cards.json',
  'dec12-glojo-black-wave-cards.json',
  'dec13-purple-manor-cards.json',
  'dec13-purple-pain-cards.json',
  'dec12-gray-core-cards.json',
  'dec12-gray-advanced-cards.json',
  'dec12-gray-train-cards.json',
  'dec12-gray-tempo-cards.json',
  'dec12-gray-chaos-cards.json',
  'dec12-gray-clock-control-cards.json',
  'dec12-gray-dragon-cards.json',
  'dec12-gray-timeline-cards.json',
  'dec12-gray-dragon-eyes-cards.json',
  'dec12-gray-bride-cards.json',
  'dec13-midas-cards.json',
  'dec13-midas-queen-cards.json',
  'dec13-midas-support-cards.json',
  'dec13-green-cards.json',
  'dec13-frost-cards.json',
  'dec13-eden-cards.json',
  'dec13-ember-cards.json',
  'dec13-time-cards.json',
  'core-color-soul-harvest-cards.json',
  'core-color-creature-wave-cards.json',
  'core-color-spell-wave-cards.json',
  'core-color-followup-cards.json',
  'core-color-ten-cards.json',
  'core-color-batch-two-cards.json',
  'core-color-batch-three-cards.json',
  'core-color-batch-four-cards.json',
  'core-color-batch-five-cards.json',
  'core-color-batch-six-cards.json',
  'core-color-batch-seven-cards.json',
  'core-color-batch-eight-cards.json',
  'core-color-batch-nine-cards.json',
  'core-color-batch-ten-cards.json',
  'core-color-batch-eleven-cards.json',
  'core-color-batch-twelve-cards.json',
  'core-color-batch-thirteen-cards.json',
  'core-color-batch-fourteen-cards.json',
  'core-color-batch-fifteen-cards.json',
  'core-color-batch-sixteen-cards.json',
  'core-color-batch-seventeen-cards.json',
  'core-color-batch-eighteen-cards.json',
  'core-color-batch-nineteen-cards.json',
  'core-color-batch-twenty-cards.json',
  'core-color-batch-twenty-one-cards.json',
  'core-color-batch-twenty-two-cards.json',
];

const overrideCardFiles = [
  'gbr-v2-green-cards.json',
  'gbr-v2-blue-cards.json',
  'gbr-v2-red-cards.json',
  'gray-v2-cards.json',
  'midas-campaign-cards.json',
  'tofu-campaign-cards.json',
];

const rawCardsList = baseCardFiles.flatMap((file) => readJson(file));
const gbrOverrides = overrideCardFiles.flatMap((file) => readJson(file));
const gbrOverlayIds = new Set(gbrOverrides.map((card) => card.id));

const cards = [
  ...rawCardsList.filter((card) => !gbrOverlayIds.has(card.id)),
  ...gbrOverrides,
].map((card) => ({
  ...card,
  ...(retiredIds.has(card.id) && { retired: true }),
}));

const decks = readJson('decks.json');
const jsonText = JSON.stringify({ cards, decks });
const version = crypto.createHash('sha256').update(jsonText).digest('hex').slice(0, 8);

fs.mkdirSync(OUT_DIR, { recursive: true });
const prevJson = fs.existsSync(OUT_JSON) ? fs.readFileSync(OUT_JSON, 'utf8') : '';
if (prevJson !== jsonText) {
  fs.writeFileSync(OUT_JSON, jsonText, 'utf8');
  console.log(
    `Updated public/data/card-catalog.json (${cards.length} cards, ${decks.length} decks, ${(jsonText.length / 1024).toFixed(1)} KB, v=${version}).`,
  );
} else {
  console.log(
    `Card catalog up to date (${cards.length} cards, ${decks.length} decks, ${(jsonText.length / 1024).toFixed(1)} KB, v=${version}).`,
  );
}

const versionTs = `// AUTO-GENERATED by scripts/gen-card-catalog.mjs — do not edit manually.
export const CARD_CATALOG_VERSION = '${version}';
`;
const prevVer = fs.existsSync(OUT_VERSION_TS) ? fs.readFileSync(OUT_VERSION_TS, 'utf8') : '';
if (prevVer !== versionTs) {
  fs.writeFileSync(OUT_VERSION_TS, versionTs, 'utf8');
}
