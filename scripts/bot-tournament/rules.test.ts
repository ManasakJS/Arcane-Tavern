import {expect,it} from 'vitest';
import {getAllDecks} from '../../src/engine';
import {deckPartition,makeScenarios,recommendHoldout,summarizePairs,type CandidateGame,type MatchPair} from './rules';
const game=(result:CandidateGame['result'],ms=10):CandidateGame=>({result,actions:50,candidateMs:[ms],referenceMs:[10]});
const pair=(a:CandidateGame['result'],b:CandidateGame['result'],ms=10):MatchPair=>[game(a,ms),game(b,ms)];
it('locks separate train/test deck pools and seeded matchups across requests',()=>{
 const d=getAllDecks(),s=deckPartition(d,20261212);
 const holdoutCount=Math.ceil(d.length/3);
 expect(s.train).toHaveLength(d.length-holdoutCount); expect(s.holdout).toHaveLength(holdoutCount);
 expect(new Set([...s.train,...s.holdout].map(x=>x.id)).size).toBe(d.length);
 expect(deckPartition([...d].reverse(),20261212)).toEqual(s);
 const tr=makeScenarios(s.train,'train',20261212),hold=makeScenarios(s.holdout,'holdout',20261212);
 expect(new Set([...tr,...hold].map(x=>x.seed)).size).toBe(d.length);
 expect(hold.every(x=>x.playerDeckId!==x.aiDeckId)).toBe(true);
 expect(hold.every(h=>tr.every(t=>![t.playerDeckId,t.aiDeckId].includes(h.playerDeckId)&&
 ![t.playerDeckId,t.aiDeckId].includes(h.aiDeckId)))).toBe(true);
});
it('rejects a profitable-looking result that is slow, stalled, or not robust across swaps',()=>{
 const strong=Array.from({length:20},(_,i)=>i<5?pair('WIN','WIN'):pair('WIN','LOSS'));
 expect(recommendHoldout(summarizePairs(strong))).toBe(true);
 expect(recommendHoldout(summarizePairs(strong.map(()=>pair('WIN','WIN',40))))).toBe(false);
 expect(recommendHoldout(summarizePairs([...strong.slice(0,19),pair('WIN','BLOCKED')]))).toBe(false);
 expect(recommendHoldout(summarizePairs([...strong.slice(0,3),...strong.slice(5)]))).toBe(false);
 expect(recommendHoldout(summarizePairs(strong.slice(0,10)))).toBe(false);
});

it('plays the same seeded deal from opposite seats with an unbiased mirror',async()=>{
 const {playPaired,incumbent}=await import('./match');
 const results=playPaired({purpose:'train',index:0,seed:12345,aiDeckId:'red_deck',playerDeckId:'green_deck'},incumbent,incumbent);
 expect(results.every(r=>r.result!=='BLOCKED')).toBe(true);
 expect(results[0].actions).toBe(results[1].actions);
 const pair=results.map(r=>r.result).sort();
 expect(['DRAW,DRAW','LOSS,WIN']).toContain(pair.join(','));
},15000);
