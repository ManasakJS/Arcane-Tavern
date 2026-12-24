import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const mode = process.argv[2];
if (mode !== 'train' && mode !== 'bench') {
  console.error('Usage: node scripts/master-selfplay-run.mjs <train|bench> [args...]');
  process.exit(1);
}

const entry = mode === 'train' ? './master-selfplay-train.ts' : './master-benchmark.ts';
const temp = mkdtempSync(join(tmpdir(), `arcane-master-${mode}-`));
try {
  const output = join(temp, `${mode}.mjs`);
  await build({
    entryPoints: [fileURLToPath(new URL(entry, import.meta.url))],
    outfile: output,
    bundle: true,
    platform: 'node',
    format: 'esm',
  });
  const result = spawnSync(process.execPath, [output, ...process.argv.slice(3)], { stdio: 'inherit' });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
} finally {
  rmSync(temp, { force: true, recursive: true });
}
