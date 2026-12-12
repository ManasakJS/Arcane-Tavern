/** Local consented snapshots only. There is no production recorder. */
import { readFileSync,writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { inspectReplayTurnOptions } from '../src/engine/ai';
import type { AiDifficulty, GameAction, GameState } from '../src/engine/types';

export type LocalCuratedReplay = {
  version:1;
  consented:true;
  matches:{decisions:{ state:GameState; observed:GameAction; difficulty:AiDifficulty }[]}[];
};

function stableAction(action:GameAction):string {
  return JSON.stringify(action,(_key,value:unknown)=>{
    if(!value||typeof value!=='object'||Array.isArray(value))return value;
    return Object.fromEntries(Object.entries(value).sort(([a],[b])=>a.localeCompare(b)));
  });
}

export function curateBotReplay(input:LocalCuratedReplay) {
  if(input.version!==1||input.consented!==true||!Array.isArray(input.matches)) {
    throw new Error('Supply only locally selected matches with consented:true.');
  }
  const matches=input.matches.map(match=>{
    if(!Array.isArray(match.decisions))throw new Error('Missing decision snapshots.');
    const decisions=match.decisions.flatMap(({state,observed,difficulty})=>{
      if(!state||!observed||observed.type==='TICK_CLOCK'||observed.playerId!=='ai'||
        (difficulty!=='hard'&&difficulty!=='normal'))return [];
      const choices=inspectReplayTurnOptions(state,difficulty);
      const target=stableAction(observed);
      const preferredIndex=choices.findIndex(({action})=>stableAction(action)===target);
      return choices.length>=2&&preferredIndex>=0
        ? [{candidates:choices.map(({features})=>features),preferredIndex}] : [];
    });
    return {decisions};
  }).filter(m=>m.decisions.length>0);
  return {version:1 as const,matches};
}

if(process.argv[1]===fileURLToPath(import.meta.url)) {
  const [, , inputPath, outputPath]=process.argv;
  if(!inputPath||!outputPath||inputPath===outputPath)throw new Error('Usage: tsx scripts/bot-replay-curate.ts <local-selected-replays.json> <features.json>');
  const selected=JSON.parse(readFileSync(inputPath,'utf8')) as LocalCuratedReplay;
  const reduced=curateBotReplay(selected);
  if(reduced.matches.length===0)throw new Error('No selected moves overlapped the planner shortlist. Choose different practice positions.');
  writeFileSync(outputPath,JSON.stringify(reduced,null,2)+'\n',{flag:'wx'});
  console.log(`Curated ${reduced.matches.length} matches; wrote only numeric features and preferred indexes.`);
}
