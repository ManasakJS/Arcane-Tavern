// @vitest-environment node
import {describe,expect,it,vi} from 'vitest';
import type {Firestore} from 'firebase-admin/firestore';
import {createMatch} from '../../src/engine/reducer';
import {RoomManager} from '../roomManager';
import type {ServerMessage} from '../protocol';
import {midasPvpRewards} from '../midasPvpGold';
import {FirestorePlayerRepository} from '../repositories/firestoreRepository';
import {InMemoryPlayerRepository} from '../repositories/inMemoryRepository';

const reward = { settlementId:'9b4f3cde-9bc8-4ff5-bfca-10764950e3b7', matchId:'match_seed', amount:25 };
const a={playerId:'a',authenticated:true};
const b={playerId:'b',authenticated:true};

function finished() {
  const {state}=createMatch({playerDeckId:'yellow_deck',aiDeckId:'yellow_deck',seed:42,aiDifficulty:'normal'});
  Object.assign(state,{phase:'GAME_OVER',winner:'PLAYER_WIN',endReason:'HP_ZERO'});
  state.stats.turnsPlayed=4;
  state.stats.cardsPlayed={player:1,ai:1};
  return state;
}

describe('Midas PvP reward',()=>{
  it('counts each held treasure and crate, never graveyard or opponent cards',()=>{
    const s=finished();
    s.players.player.hand=['032','032','033','034','035','031'].map((step,i)=>({cardId:'dec13-midas-'+step,instanceId:'i'+i}));
    s.players.player.hand.push({cardId:'midas-campaign-aux-72',instanceId:'crate'});
    s.players.ai.hand=[{cardId:'dec13-midas-032',instanceId:'loser'}];
    s.players.player.graveyard=[{cardId:'dec13-midas-035',instanceId:'spent'}];
    expect(midasPvpRewards(s,{player:a,ai:b})).toEqual([{treasures:5,crates:1,castleDestroyed:false},{treasures:0,crates:0,castleDestroyed:false}]);
  });
  it('awards successful large gold only to winner, crate 2 on win and 1 on loss without duplicates',()=>{
    const s=finished();s.players.player.midasCastLargeGoldIds=['l1','l1','l2'];s.players.player.midasCastCrateIds=['c1','c1'];s.players.ai.midasCastLargeGoldIds=['l3'];s.players.ai.midasCastCrateIds=['c2'];s.players.player.hand=[{cardId:'midas-campaign-aux-72',instanceId:'c1'}];
    expect(midasPvpRewards(s,{player:a,ai:b})).toEqual([{treasures:0,crates:0,castCrates:4,castleDestroyed:false},{treasures:0,crates:0,castCrates:1,castleDestroyed:false}]);
  });
  it('excludes unauthenticated, same-account, unfinished, unqualified and non-HP-zero bonus matches',()=>{
    const s=finished();s.players.player.hand=[{cardId:'dec13-midas-032',instanceId:'treasure'}];
    const none=(state:typeof s,seats={player:a,ai:b})=>expect(midasPvpRewards(state,seats).every(r=>r.treasures===0&&r.crates===0)).toBe(true);
    none(s,{player:a,ai:a});none(s,{player:a,ai:{...b,authenticated:false}});
    none({...s,phase:'PLAYING'});none({...s,winner:'DRAW'});none({...s,endReason:'CONCEDE'});
    none({...s,endReason:'CLOCK_EXPIRED'});none({...s,stats:{...s.stats,turnsPlayed:3}});
    none({...s,stats:{...s.stats,cardsPlayed:{player:2,ai:0}}});
  });
  it('preserves progress and rejects duplicate settlement across player IDs in memory',async()=>{
    const repo=new InMemoryPlayerRepository();
    await repo.upsertGuest('a','A');
    await repo.upsertGuest('b','B');
    await repo.recordVerifiedPveMatch('a',{runId:'pve1',npcId:'npc',stage:1,won:true,outcome:'WIN',
      endReason:'HP_ZERO',turnsPlayed:8,startedAt:1,endedAt:2});
    expect(await repo.creditMidasPvpGold('a',reward)).toBe(true);
    expect(await repo.creditMidasPvpGold('a',reward)).toBe(false);
    expect(await repo.creditMidasPvpGold('b',reward)).toBe(false);
    expect((await repo.getProfile('a'))?.pveProgress).toEqual({clearedStages:1,gold:75});
    expect((await repo.getProfile('b'))?.pveProgress).toEqual({clearedStages:0,gold:50});
  });
  it('writes a global Firestore receipt and balance together, and keeps previous data untouched on retry',async()=>{
    type Data=Record<string, unknown>;
    type Ref={path:string};
    const existing={id:'a',pveProgress:{clearedStages:70,gold:10,ending:'dawn'},starterGoldGranted:true,mmr:1420};
    const docs=new Map<string,Data>([
      ['users/a',existing],
      ['users/b',{id:'b',pveProgress:{clearedStages:0,gold:50},starterGoldGranted:true}],
    ]);
    const committed: Map<string,Data>[]=[];
    const db={
      collection:(c:string)=>({doc:(id:string)=>({path:c+'/'+id})}),
      runTransaction:async(fn:(tx:unknown)=>Promise<unknown>)=>{
        const pending = new Map<string,Data>();
        const result=await fn({
          get:async(ref:Ref)=>({exists:docs.has(ref.path),data:()=>docs.get(ref.path)}),
          set:(ref:Ref,data:Data,opts?:{merge:boolean})=>pending.set(ref.path,opts?.merge?{...docs.get(ref.path),...data}:data),
        });
        for(const [p,d] of pending)docs.set(p,d);
        committed.push(pending);
        return result;
      },
    };
    const repo=new FirestorePlayerRepository(db as unknown as Firestore);
    expect(await repo.creditMidasPvpGold('a',reward)).toBe(true);
    expect(await repo.creditMidasPvpGold('a',reward)).toBe(false);
    expect(await repo.creditMidasPvpGold('b',reward)).toBe(false);
    expect(await repo.creditMidasPvpGold('a',{...reward,amount:41})).toBe(false);
    expect(docs.get('users/a')).toMatchObject({mmr:1420,starterGoldGranted:true,pveProgress:{clearedStages:70,gold:35,ending:'dawn'}});
    expect(docs.get('pvpMidasRewards/'+reward.settlementId)).toMatchObject({winnerUid:'a',matchId:'match_seed',amount:25});
    expect(committed.map(w=>w.size)).toEqual([2,0,0,0]);
    const uncapped={settlementId:'7b4f3cde-9bc8-4ff5-bfca-10764950e3b7',matchId:'match_uncapped',amount:41};
    expect(await repo.creditMidasPvpGold('a',uncapped)).toBe(true);
    expect(await repo.creditMidasPvpGold('a',uncapped)).toBe(false);
    expect(docs.get('users/a')).toMatchObject({pveProgress:{gold:76}});
  });
  it.each([[false,false],[true,false],[true,true]] as const)(
    'settles once after online game-over (private=%s, destroyed=%s)',
    async (privateRoom,destroyed)=>{
      const playerRepo=new InMemoryPlayerRepository();
      const manager=new RoomManager({playerRepo,seedFn:()=>1,
        authVerifier:{verifyIdToken:async uid=>({uid})}});
      try {
        const winnerLog:ServerMessage[]=[], loserLog:ServerMessage[]=[];
        const one=manager.registerConnection({send:raw=>winnerLog.push(JSON.parse(raw))});
        const two=manager.registerConnection({send:raw=>loserLog.push(JSON.parse(raw))});
        manager.handleMessage(one,{type:'HELLO',displayName:'Alice',idToken:'a'});
        manager.handleMessage(two,{type:'HELLO',displayName:'Bob',idToken:'b'});
        await Promise.resolve();
        const deck={deckId:'yellow_deck'};
        if (privateRoom) {
          manager.handleMessage(one,{type:'ROOM_CREATE',displayName:'Alice',deck});
          await vi.waitFor(()=>expect(winnerLog.some(message=>message.type==='ROOM_CREATED')).toBe(true));
          const created=winnerLog.find(message=>message.type==='ROOM_CREATED')!;
          manager.handleMessage(two,{type:'ROOM_JOIN',displayName:'Bob',roomCode:created.roomCode,deck});
        } else {
          manager.handleMessage(one,{type:'QUEUE_JOIN',displayName:'Alice',deck});
          manager.handleMessage(two,{type:'QUEUE_JOIN',displayName:'Bob',deck});
        }
        await vi.waitFor(()=>expect(winnerLog.some(message=>message.type==='MATCH_START')).toBe(true));
        const started=winnerLog.find(message=>message.type==='MATCH_START')!;
        const session=manager['matches'].get(started.matchId)!;
        const end=finished();
        end.players.player.hand=[{cardId:'dec13-midas-032',instanceId:'gold'}];
        if(destroyed){end.players.player.midasCastleDestroyed=true;end.players.ai.midasCastleDestroyed=true;}
        manager['applyMatchTransition'](session,end,[]);
        expect(winnerLog.at(-1)?.type).not.toBe('MIDAS_PVP_GOLD');
        expect(winnerLog.some(message=>message.type==='STATE_UPDATE'&&message.state.phase==='GAME_OVER')).toBe(true);
        const winGold=destroyed?15:20,loseGold=destroyed?1:2;
        await vi.waitFor(()=>expect(winnerLog).toContainEqual(expect.objectContaining({type:'PVP_REWARD',amount:winGold,streak:1})));
        expect(loserLog).toContainEqual(expect.objectContaining({type:'PVP_REWARD',amount:loseGold,streak:0}));
        expect((await playerRepo.getProfile('a'))?.pveProgress?.gold).toBe(50+winGold);
        expect((await playerRepo.getProfile('b'))?.pveProgress?.gold).toBe(50+loseGold);
        manager['recordMatchCompletion'](session);
        await Promise.resolve();
        expect((await playerRepo.getProfile('a'))?.pveProgress?.gold).toBe(50+winGold);
        expect(winnerLog.filter(message=>message.type==='PVP_REWARD')).toHaveLength(1);
      } finally {
        manager.dispose();
      }
    },
  );

  it.each([false,true])('waits for a pending verified HELLO before freezing human seats (private=%s)',async(privateRoom)=>{
    const verify=new Map<string,(x:{uid:string})=>void>();
    const manager=new RoomManager({authVerifier:{verifyIdToken:uid=>new Promise(resolve=>verify.set(uid,resolve))}});
    try {
      const a:ServerMessage[]=[],b:ServerMessage[]=[];
      const first=manager.registerConnection({send:x=>a.push(JSON.parse(x))});
      const second=manager.registerConnection({send:x=>b.push(JSON.parse(x))});
      const deck={deckId:'yellow_deck'};
      manager.handleMessage(first,{type:'HELLO',displayName:'A',idToken:'a'});
      manager.handleMessage(second,{type:'HELLO',displayName:'B',idToken:'b'});
      if (privateRoom) {
        manager.handleMessage(first,{type:'ROOM_CREATE',displayName:'A',deck});
        expect(a.some(msg=>msg.type==='ROOM_CREATED')).toBe(false);
        verify.get('a')!({uid:'a'});
        await vi.waitFor(()=>expect(a.some(msg=>msg.type==='ROOM_CREATED')).toBe(true));
        const room=a.find(msg=>msg.type==='ROOM_CREATED')!;
        manager.handleMessage(second,{type:'ROOM_JOIN',displayName:'B',deck,roomCode:room.roomCode});
        expect(b.some(msg=>msg.type==='MATCH_START')).toBe(false);
        verify.get('b')!({uid:'b'});
      } else {
        manager.handleMessage(first,{type:'QUEUE_JOIN',displayName:'A',deck});
        manager.handleMessage(second,{type:'QUEUE_JOIN',displayName:'B',deck});
        expect(manager.getLobbyStats().queueCount).toBe(0);
        verify.get('a')!({uid:'a'});
        verify.get('b')!({uid:'b'});
      }
      await vi.waitFor(()=>expect(a.some(msg=>msg.type==='MATCH_START')).toBe(true));
      const match=a.find(msg=>msg.type==='MATCH_START')!;
      expect(manager['matches'].get(match.matchId)?.seats).toMatchObject({
        player:{playerId:'a',authenticated:true},ai:{playerId:'b',authenticated:true},
      });
    } finally {
      manager.dispose();
    }
  });

  it('can cancel a lobby action while waiting for authentication',async()=>{
    let verify: ((x:{uid:string})=>void) | undefined;
    const manager = new RoomManager({authVerifier:{verifyIdToken:()=>new Promise(resolve=>{verify=resolve;})}});
    try {
      const a:ServerMessage[]=[];
      const first=manager.registerConnection({send:x=>a.push(JSON.parse(x))});
      manager.handleMessage(first,{type:'HELLO',displayName:'A',idToken:'a'});
      manager.handleMessage(first,{type:'ROOM_CREATE',displayName:'A',deck:{deckId:'yellow_deck'}});
      manager.handleMessage(first,{type:'LEAVE_MATCH'});
      verify!({uid:'a'});
      await vi.waitFor(()=>expect(manager['clients'].get(first)?.authenticated).toBe(true));
      expect(a.some(msg=>msg.type==='ROOM_CREATED')).toBe(false);
    } finally {
      manager.dispose();
    }
  });

});
