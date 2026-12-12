import {readFileSync} from 'node:fs';

const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const decks = read('../src/data/decks.json');
const plans = read('../src/data/bot-preset-plans.json');
const supported = new Set(['wide','armor','heal','wet','grave','sacrifice','tempo','burn','ramp','guard','bleed','poison','manor']);

function rosterStamp(ids) {
  let hash = 2166136261;
  for (const ch of [...ids].sort().join('|')) hash = Math.imul(hash ^ ch.charCodeAt(0), 16777619);
  return (hash >>> 0).toString(16).padStart(8, '0');
}

const bad = [];
for (const deck of decks) {
  const plan = plans[deck.id];
  if (!plan || plan.roster !== rosterStamp(deck.cardIds) ||
      !Array.isArray(plan.styles) || !plan.styles.length || plan.styles.some(style => !supported.has(style)) ||
      !Array.isArray(plan.keyCards) || new Set(plan.keyCards).size < 2 ||
      plan.keyCards.some(id => !deck.cardIds.includes(id))) {
    bad.push(`${deck.id} (expected roster: ${rosterStamp(deck.cardIds)})`);
  }
}
for (const id of Object.keys(plans)) if (!decks.some(d => d.id === id)) bad.push(`${id} (no preset)`);
if (bad.length) {
  console.error('Update the bot combo plan and its tests alongside each changed preset: ' + bad.join(', '));
  process.exitCode = 1;
} else console.log(`Bot combo plans checked for ${decks.length} preset decks.`);
