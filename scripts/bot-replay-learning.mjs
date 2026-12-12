import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { learnReplayProfile } from '../src/engine/replayPreferenceLearner.mjs';
export { learnReplayProfile };

const MAX_BYTES = 10 * 1024 * 1024;

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  try {
    const [, , input, output, ...extra] = process.argv;
    if (!input || extra.length) throw new Error('Usage: node scripts/bot-replay-learning.mjs dataset.json [new-profile.json]');
    if (statSync(input).size > MAX_BYTES) throw new Error('Replay dataset exceeds the 10 MiB limit');
    let dataset;
    try {
      dataset = JSON.parse(readFileSync(input, 'utf8'));
    } catch {
      throw new Error('Could not read a valid JSON dataset');
    }
    const result = learnReplayProfile(dataset);
    if (output) writeFileSync(output, JSON.stringify(result.profile, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
    process.stdout.write(JSON.stringify(result, null, 2) + '\n');
  } catch (error) {
    // System errors may include private paths. Never print them or parser input.
    process.stderr.write((error.code ? 'Could not access the input or create a new profile file' : error.message) + '\n');
    process.exitCode = 1;
  }
}
