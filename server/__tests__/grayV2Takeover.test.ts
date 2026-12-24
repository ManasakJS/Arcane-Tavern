// @vitest-environment node
import {afterEach,describe,expect,it,vi} from 'vitest';
import {RoomManager,type ClientConnection} from '../roomManager';
import {GRAY_V2_REST_PLATFORM} from '../../src/engine/grayV2Timeline';
import type {ServerMessage} from '../protocol';

class Socket implements ClientConnection {
 readyState=1;
 sent:ServerMessage[]=[];
 send(data:string){this.sent.push(JSON.parse(data));}
 last<T extends ServerMessage['type']>(type:T){return this.sent.filter(x=>x.type===type).at(-1) as Extract<ServerMessage,{type:T}>|undefined;}
}

describe('authoritative online Gray takeover',()=>{
 let manager:RoomManager|undefined;
 afterEach(()=>{manager?.dispose();vi.useRealTimers();});
 it.each(['player','ai'] as const)('blocks human commands and runs AI from actual seat %s during same turn',owner=>{
  vi.useFakeTimers();
  manager=new RoomManager({turnSeconds:60,clockTickMs:1_000,seedFn:()=>42});
  const sockets=[new Socket(),new Socket()],clients=sockets.map(s=>manager!.registerConnection(s));
  for(const [i,id] of clients.entries())manager.handleMessage(id,{type:'QUEUE_JOIN',displayName:'Gray '+i,deck:{deckId:'white_deck'}});
  for(const id of clients)manager.handleMessage(id,{type:'ACTION',action:{type:'CONFIRM_MULLIGAN',playerId:'player',replaceInstanceIds:[]}});
  const match=manager['matches'].get(sockets[0].last('MATCH_START')!.matchId)!;
  expect(match.isBotMatch).toBeFalsy();
  const index=owner==='player'?0:1;
  const s=match.state;s.activePlayer=owner;s.turnStep='MAIN_1';s.clock.activeClockPlayer=owner;s.combat=null;
  const turn=s.turnNumber,p=s.players[owner];p.deckColors=['GRAY'];p.hero.color='GRAY';p.hero.colors=['GRAY'];
  p.board.fill(null);p.field={cardId:GRAY_V2_REST_PLATFORM,instanceId:'platform',ownerId:owner,biome:'CHRONOS',tapped:false,activatedUsedThisTurn:false,grayV2RestAfks:1};
  p.hand=[{cardId:'gray-v2-012',instanceId:'ai-play'}];p.maxManaPool.GRAY=p.manaPool.GRAY=5;
  manager.handleMessage(clients[index],{type:'ACTION',action:{type:'ACTIVATE_ABILITY',playerId:'player',sourceKind:'FIELD',instanceId:'platform',abilityId:'gray-v2-090-rest'}});
  expect(match.state.players[owner].grayV2AutoTurn).toBe(turn);
  // The user cannot force a premature end or choose a play during delegation.
  manager.handleMessage(clients[index],{type:'ACTION',action:{type:'PLAY_CARD',playerId:'player',instanceId:'ai-play'}});
  expect(sockets[index].last('ERROR')?.code).toBe('NOT_YOUR_TURN');
  expect(match.state.players[owner].hand.some(c=>c.instanceId==='ai-play')).toBe(true);
  vi.advanceTimersByTime(380);
  expect(match.state.players[owner].board.some(m=>m?.instanceId==='ai-play')).toBe(true);
  expect(match.state.players[owner].hand.some(c=>c.instanceId==='ai-play')).toBe(false);
  // Let the AI finish; the opponent (human) should be given over control, not be automated.
  vi.advanceTimersByTime(6_000);
  expect(match.state.turnNumber).toBe(turn+1);
  expect(match.state.activePlayer).not.toBe(owner);
  expect(match.state.players[owner].grayV2AutoTurn).toBeUndefined();
  expect(match.state.players[owner].grayV2LastOwnTurnWasAfk).toBe(true);
  expect(match.state.players[owner].field?.grayV2RestAfks).toBe(0);
  expect(match.botTimer).toBeNull();
 });
});
