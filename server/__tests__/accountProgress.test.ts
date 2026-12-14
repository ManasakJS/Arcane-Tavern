// @vitest-environment node
import { describe, it, expect } from 'vitest';
import type { Firestore } from 'firebase-admin/firestore';
import type { PveMove } from '../../src/engine/pveActions';
import { FirestorePlayerRepository } from '../repositories/firestoreRepository';
import { InMemoryPlayerRepository } from '../repositories/inMemoryRepository';
import { PveSessions } from '../pveSessions';
import second from './white02-replay.json';
import replay from './white01-replay.json';

const victory = (stage: number) => ({
  runId:'stage-'+stage,npcId:'episode-'+stage,stage,won:true,outcome:'WIN',endReason:'HP_ZERO',
  turnsPlayed:10,startedAt:100,endedAt:200,
} as const);

function mockRepo(docs: Map<string, Record<string, unknown>>) {
    type TestRef = {get:()=>Promise<unknown>;set:(data:Record<string,unknown>)=>Promise<void>;path:string; collection:(name:string)=>{doc:(id:string)=>TestRef}};
    const ref = (path: string): TestRef => ({
      get: async () => ({exists:docs.has(path),data:()=>docs.get(path)}),
      set: async data => { docs.set(path,JSON.parse(JSON.stringify(data))); },
      path, collection: name => ({doc: id => ref(path + '/' + name + '/' + id)}),
    });
    const runTransaction = async (fn: (tx: {
      get: (doc: {path: string}) => Promise<{exists: boolean; data: () => unknown}>;
      set: (doc: {path: string}, data: Record<string, unknown>) => void;
    }) => Promise<unknown>) => {
      const writes = new Map<string, Record<string, unknown>>();
      const result = await fn({
        get: async ({path}) => ({exists: docs.has(path), data: () => docs.get(path)}),
        set: ({path}, data) => {writes.set(path, {...docs.get(path),...data});},
      });
      for (const [path,data] of writes) docs.set(path,data);
      return result;
    };
    const db = { collection: (name:string) => ({doc: (id:string) => ref(name+'/'+id)}), runTransaction };
    return new FirestorePlayerRepository(db as unknown as Firestore);
}

describe('account campaign', () => {
  it('verifies an actual complete white-01 match, retries safely and rejects a truncated replay', async () => {
    const repo = new InMemoryPlayerRepository();
    const data = await repo.upsertGuest('account','Player');
    const sessions = new PveSessions(repo, () => replay.seed);
    const start = async () => (await sessions.start('account',data.pveProgress!,replay.npcId,{deckId:replay.deckId}))!;
    const moves = replay.moves as PveMove[];
    const first = await start();
    expect(await sessions.finish('account',first.runId,moves.slice(0,-1))).toBeNull();
    const {runId} = await start();
    expect(await sessions.finish('other',runId,moves)).toBeNull();
    const result = await sessions.finish('account',runId,moves);
    expect(result).toEqual({progress:{gold:50,clearedStages:1},advanced:true,goldAwarded:0,won:true});
    expect(await sessions.finish('account',runId,moves)).toEqual(result);
    expect((await repo.getProfile('account'))?.pveProgress).toEqual({gold:50,clearedStages:1});
  },15000);

  it('saves white-02 after a restart and returns the same receipt on retry', async () => {
    const progress = {gold:50, clearedStages:1};
    const docs = new Map<string, Record<string, unknown>>([
      ['users/a', {pveProgress:progress, starterGoldGranted:true}],
    ]);
    const start = new PveSessions(mockRepo(docs), () => second.seed);
    const ticket = (await start.start('a',progress,second.npcId,{deckId:second.deckId}))!;
    const moves = second.moves as PveMove[];
    const finish = () => new PveSessions(mockRepo(docs)).finish('a',ticket.runId,moves);
    const result = await finish();
    expect(result).toEqual({progress:{gold:50,clearedStages:2},advanced:true,goldAwarded:0,won:true});
    expect(docs.get('users/a/pveMatchLogs/'+ticket.runId)).toMatchObject({stage:2,won:true});
    expect(await finish()).toEqual(result);
  },15000);

  it('records a completed account match once in the same transaction as the reward', async () => {
    const profilePath = 'users/a';
    const logPath = profilePath + '/pveMatchLogs/run-a';
    const docs = new Map<string, Record<string, unknown>>([
      [profilePath, {pveProgress:{gold:50,clearedStages:9},starterGoldGranted:true}],
    ]);
    const repo = mockRepo(docs);
    const run = {runId:'run-a',npcId:'white-10',stage:10,won:true,outcome:'WIN',endReason:'HP_ZERO',turnsPlayed:12,startedAt:100,endedAt:200} as const;
    const first = await repo.recordVerifiedPveMatch('a', run);
    expect(first).toMatchObject({progress:{gold:150,clearedStages:10},won:true,goldAwarded:100});
    expect(docs.get(logPath)).toMatchObject({npcId:'white-10',stage:10,outcome:'WIN',won:true,goldAwarded:100,turnsPlayed:12});
    expect(await repo.getVerifiedPveMatch('a','run-a')).toEqual(first);
    expect(await repo.getVerifiedPveMatch('b','run-a')).toBeNull();
    const loss = await repo.recordVerifiedPveMatch('a',{...run,runId:'run-loss',stage:11,npcId:'yellow-01',won:false,outcome:'LOSS'});
    expect(loss).toMatchObject({progress:{gold:150,clearedStages:10},won:false,goldAwarded:0});
    expect(docs.get(profilePath + '/pveMatchLogs/run-loss')).toMatchObject({outcome:'LOSS',goldAwarded:0});
    const replay = await repo.recordVerifiedPveMatch('a',{...run, runId:'another-win'});
    expect(replay).toMatchObject({won:true,advanced:false,goldAwarded:0});
    expect(await repo.recordVerifiedPveMatch('a',run)).toEqual(first);
    expect(docs.size).toBe(4);
  });

  it('applies the one-time 50 grant on the first transaction and preserves existing progress and spending', async () => {
    let doc:Record<string,unknown> = {pveProgress:{gold:100,clearedStages:10},mmr:1300};
    const tx = {
      get:async () => ({exists:true,data:()=>doc}),
      set:(_:unknown, data:object) => { doc={...doc,...data}; },
    };
    const db = { collection:()=>({doc:()=>({})}),runTransaction:(fn:(t:typeof tx)=>unknown)=>fn(tx) };
    const repo = new FirestorePlayerRepository(db as unknown as Firestore);
    await repo.getProfile('a');
    await repo.upsertGuest('a','A');
    expect(doc).toMatchObject({mmr:1300,starterGoldGranted:true,pveProgress:{gold:150,clearedStages:10}});
    doc.pveProgress = {gold:0, clearedStages:10};
    expect((await repo.getProfile('a'))?.pveProgress?.gold).toBe(0);
    doc = {mmr:1100};
    expect((await repo.getProfile('a'))?.pveProgress).toEqual({gold:50,clearedStages:0});
    expect(doc.pveProgress).toEqual({gold:50,clearedStages:0});
  });

  it('credits 1800 total, locks the first ending and keeps the other account independent', async () => {
    const repo = new InMemoryPlayerRepository();
    await repo.upsertGuest('a','A');
    await repo.upsertGuest('b','B');
    for (let i=1;i<=70;i++) await repo.recordVerifiedPveMatch('a',victory(i));
    await repo.choosePveEnding('a','dawn');
    await repo.choosePveEnding('a','one-more-night');
    expect((await repo.upsertGuest('a','Alice')).pveProgress).toEqual({gold:1800,clearedStages:70,ending:'dawn'});
    expect((await repo.getProfile('b'))?.pveProgress).toEqual({gold:50,clearedStages:0});
  });
});
