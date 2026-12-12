export type DeckKey={id:string;color:string;colors?:readonly string[]};
export type Seat='player'|'ai';
export type MatchScenario={purpose:'train'|'holdout';index:number;seed:number;playerDeckId:string;aiDeckId:string};
export type CandidateGame={result:'WIN'|'LOSS'|'DRAW'|'BLOCKED';actions:number;candidateMs:number[];referenceMs:number[]};
export type MatchPair=readonly [CandidateGame,CandidateGame];
const hash=(s:string)=>{
  let h=2166136261;
  for(let i=0;i<s.length;i++) h=Math.imul(h^s.charCodeAt(i),16777619);
  return h>>>0;
};

export function deckPartition<T extends DeckKey>(decks:readonly T[], seed:number):{train:T[];holdout:T[]} {
  const groups=new Map<string,T[]>();
  for(const d of decks){
    const key=(d.colors?.length??1)>1?'mixed:'+d.color:'mono:'+d.color;
    groups.set(key,[...(groups.get(key)??[]),d]);
  }
  const interleaved:T[]=[];
  const buckets=[...groups].sort(([a],[b])=>a.localeCompare(b)).map(([_,g])=>g.sort((a,b)=>hash(seed+':'+a.id)-hash(seed+':'+b.id)||a.id.localeCompare(b.id)));
  const max=Math.max(0,...buckets.map(g=>g.length));
  for(let i=0;i<max;i++)for(const g of buckets)if(g[i])interleaved.push(g[i]);
  return {
    train:interleaved.filter((_,i)=>i%3!==0),
    holdout:interleaved.filter((_,i)=>i%3===0),
  };
}

export function makeScenarios(decks:readonly DeckKey[], purpose:MatchScenario['purpose'], seed:number):MatchScenario[]{
  if(decks.length<2)throw new Error('A tournament bracket needs at least two decks.');
  const shift=Math.max(1,Math.ceil(decks.length/3));
  return decks.map((d,i)=>({
    purpose,index:i,seed:hash(purpose+':'+seed+':'+i)||1,
    playerDeckId:d.id,aiDeckId:decks[(i+shift)%decks.length].id,
  }));
}
function p95(x:number[]):number {
 if(!x.length)return 0;
 const sorted=[...x].sort((a,b)=>a-b);
 return sorted[Math.ceil(sorted.length*0.95)-1];
}
function tail(n:number,k:number):number {
  if(!n)return 1;
  let choose=1, total=0;
  for(let i=0;i<=n;i++){
    if(i>=k)total+=choose;
    choose*=i===n?0:(n-i)/(i+1);
  }
  return Math.min(1,total/2**n);
}
const points=(r:CandidateGame['result'])=>r==='WIN'?1:r==='LOSS'?-1:0;
export function summarizePairs(pairs:readonly MatchPair[]){
  const games=pairs.flatMap(pair=>[...pair]);
  const wins=games.filter(g=>g.result==='WIN').length,losses=games.filter(g=>g.result==='LOSS').length;
  const blocked=games.filter(g=>g.result==='BLOCKED').length,draws=games.length-wins-losses-blocked;
  const positive=pairs.filter(p=>p.every(g=>g.result!=='BLOCKED')&&p.reduce((n,g)=>n+points(g.result),0)>0).length;
  const negative=pairs.filter(p=>p.every(g=>g.result!=='BLOCKED')&&p.reduce((n,g)=>n+points(g.result),0)<0).length;
  const candidateP95Ms=p95(games.flatMap(g=>g.candidateMs)), referenceP95Ms=p95(games.flatMap(g=>g.referenceMs));
  return {pairs:pairs.length,games:games.length,wins,losses,draws,blocked,positive,negative,
    pOneSided:tail(positive+negative,positive),score:games.length?(wins+0.5*draws)/games.length:0,
    candidateP95Ms,referenceP95Ms,withinBudget:referenceP95Ms>0&&candidateP95Ms>0&&candidateP95Ms<=Math.max(referenceP95Ms*1.20,referenceP95Ms+5)};
}

export type BracketScore=ReturnType<typeof summarizePairs>;
export function recommendHoldout(summary:BracketScore):boolean {
  return summary.pairs>=16&&summary.blocked===0&&summary.score>=0.55&&summary.positive>=4
    &&summary.pOneSided<=0.1&&summary.withinBudget;
}

