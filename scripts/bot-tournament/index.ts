import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {writeFileSync} from 'node:fs';
import {getAllDecks} from '../../src/engine';
import type {BotReplayProfile} from '../../src/engine/botReplayProfile';
import {fromProfile,playPaired} from './match';
import {deckPartition,makeScenarios,recommendHoldout,summarizePairs,type MatchPair} from './rules';

const preset={
 pressure:{damage:1,board:0.25,manaReserve:-0.5,safety:0},
 control:{damage:-0.25,board:0.75,manaReserve:1,safety:0.5},
 boardCombo:{damage:0.25,board:1,manaReserve:-0.25,safety:0.25},
 survivor:{damage:-0.25,board:0.25,manaReserve:0.5,safety:1},
} satisfies Record<string,BotReplayProfile['weights']>;
type Style=keyof typeof preset;
const defaultSeed=20261212;


function bracket(style:Style,split:'train'|'holdout',seed:number,quick:boolean,lanes=1,lane=0) {
  const full=makeScenarios(deckPartition(getAllDecks(),seed)[split],split,seed);
  const part=(quick?full.slice(0,split==='train'?8:6):full).filter((_,i)=>i%lanes===lane);
  const candidate=fromProfile({version:1,weights:preset[style]});
  return part.map(sc=>playPaired(sc,candidate));
}

function parallel(style:Style,split:'train'|'holdout',seed:number,quick:boolean,lanes=1,lane=0):Promise<MatchPair[]>{
  return new Promise((resolve,reject)=>{
    const child=new Worker(new URL(import.meta.url),{workerData:{style,split,seed,quick,lanes,lane}});
    let result:MatchPair[]|undefined;
    child.once('message',m=>{ result=m as MatchPair[]; });
    child.once('error',reject);
    child.once('exit',code=>code===0&&result?resolve(result):reject(Error('Incomplete tournament worker')));
  });
}

const args=process.argv.slice(2);
if(!isMainThread){
  const {style,split,seed,quick,lanes,lane}=workerData;
  parentPort?.postMessage(bracket(style,split,seed,quick,lanes,lane));
}else{
  let seed=defaultSeed,quick=false,output:string|undefined;
  for(let i=0;i<args.length;i++){
    if(args[i]==='--help'){console.log('Usage: npm run bot:tournament -- [--quick] [--seed integer] [--report new-file.json]');process.exit(0);}
    else if(args[i]==='--quick')quick=true;
    else if(args[i]==='--seed'&&Number.isSafeInteger(+args[i+1])&&+args[i+1]>=0)seed=+args[++i];
    else if(args[i]==='--report'&&args[i+1]&&!args[i+1].startsWith('--'))output=args[++i];
    else throw new Error('Unrecognized tournament argument; run with --help.');
  }
  const rosters=deckPartition(getAllDecks(),seed);
  const train=await Promise.all((Object.keys(preset) as Style[]).map(async style=>{
    const summary=summarizePairs(await parallel(style,'train',seed,quick));
    process.stderr.write(`${style}: ${summary.wins}–${summary.losses}, ${summary.blocked} blocked\n`);
    return {style,summary};
  }));
  const best=[...train].sort((a,b)=>a.summary.blocked-b.summary.blocked||
    Number(b.summary.withinBudget)-Number(a.summary.withinBudget)||
    b.summary.score-a.summary.score || a.summary.candidateP95Ms-b.summary.candidateP95Ms)[0];
  const holdout=summarizePairs((await Promise.all([0,1].map(lane=>parallel(best.style,'holdout',seed,quick,2,lane)))).flat());
  const qualified=!quick&&best.summary.blocked===0&&best.summary.wins>best.summary.losses&&best.summary.withinBudget&&recommendHoldout(holdout);
  const summary={
    seed,quick,baseline:'current Hard, no replay profile',build:'offline; no deployment',
    partition:{train:rosters.train.map(d=>d.id),holdout:rosters.holdout.map(d=>d.id)},
    train,holdout:{style:best.style,summary:holdout},
    recommendation:qualified?{style:best.style,profile:{version:1,weights:preset[best.style]}}:null,
  };
  const json=JSON.stringify(summary,null,2)+'\n';
  if(output)writeFileSync(output,json,{flag:'wx'});
  process.stdout.write(json);
}

