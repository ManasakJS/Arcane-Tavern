// @vitest-environment node
import {expect,it} from 'vitest';
import {pvpAward,type PvpMatch} from '../pvpGold';
import {InMemoryPlayerRepository} from '../repositories/inMemoryRepository';
import {FirestorePlayerRepository} from '../repositories/firestoreRepository';
import type {Firestore} from 'firebase-admin/firestore';

const match:PvpMatch={players:['a','b'],winner:0,durationMs:0,earlyExit:false,matchId:'match',settlementId:'1'};
it.each([[0,5,2,8],[179999,5,2,8],[180000,6,2,9],[360000,7,3,11],[540000,8,3,12],[720000,9,4,14],[900000,10,4,15],[3600000,10,4,15]])('scales at %i ms',(durationMs,win,loss,boost)=>{
  const game={...match,durationMs};
  expect(pvpAward(game,0,3).amount).toBe(win);
  expect(pvpAward(game,1,9)).toMatchObject({amount:loss,streak:0});
  expect(pvpAward(game,0,4).amount).toBe(boost);
  expect(pvpAward(game,0,5).amount).toBe(boost);
});
it('handles forfeits and draws',()=>{
  expect(pvpAward({...match,earlyExit:true},0,4)).toMatchObject({streak:4,amount:0});
  expect(pvpAward({...match,earlyExit:true},1,4)).toMatchObject({streak:0,amount:0});
  expect(pvpAward({...match,winner:null},0,4)).toMatchObject({streak:0,amount:0});
});
it('pays the fifth win once and breaks the streak on loss',async()=>{
  const repo=new InMemoryPlayerRepository();
  for (const id of match.players) await repo.upsertGuest(id,id);
  for(let i=1;i<=5;i++)await repo.settlePvp({...match,settlementId:String(i)});
  expect(await repo.settlePvp(match)).toBeNull();
  expect(await repo.getProfile('a')).toMatchObject({pveProgress:{gold:78},pvpWinStreak:5});
  await repo.settlePvp({...match,settlementId:'6',winner:1});
  expect(await repo.getProfile('a')).toMatchObject({pveProgress:{gold:80},pvpWinStreak:0});
  expect(await repo.getProfile('b')).toMatchObject({pveProgress:{gold:65},pvpWinStreak:1});
});
it('stores a single Firestore receipt for both players and preserves PvE',async()=>{
  const docs=new Map<string,object>(match.players.map(uid=>['users/'+uid,{starterGoldGranted:true,pveProgress:{gold:70,clearedStages:12},pvpWinStreak:4}]));
  const tx={get:async (ref:string)=>({exists:docs.has(ref),data:()=>docs.get(ref)}),set:(ref:string,v:object)=>docs.set(ref,{...docs.get(ref),...v})};
  const db={collection:(c:string)=>({doc:(id:string)=>c+'/'+id}),runTransaction:(fn:(t:typeof tx)=>unknown)=>fn(tx)};
  const repo=new FirestorePlayerRepository(db as unknown as Firestore);
  await repo.settlePvp(match);
  expect(await repo.settlePvp(match)).toBeNull();
  expect(docs.get('users/a')).toMatchObject({pveProgress:{gold:78,clearedStages:12},pvpWinStreak:5});
  expect(docs.get('users/b')).toMatchObject({pveProgress:{gold:72,clearedStages:12},pvpWinStreak:0});
});
