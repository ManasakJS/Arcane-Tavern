import {spawnSync} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';

// A bundled entry works in both the terminal and bounded offline workers.
const temp=mkdtempSync(join(tmpdir(),'arcane-bot-bracket-'));
try {
  const output=join(temp,'bracket.mjs');
  await build({entryPoints:[fileURLToPath(new URL('./index.ts',import.meta.url))],outfile:output,bundle:true,platform:'node',format:'esm'});
  const result=spawnSync(process.execPath,[output,...process.argv.slice(2)],{stdio:'inherit'});
  if(result.error)throw result.error;
  process.exitCode=result.status??1;
} finally {rmSync(temp,{force:true,recursive:true});}
