import { afterEach, expect, it, vi } from 'vitest';
import type { ClientMessage } from '../../server/protocol';

vi.mock('./rankedConfig', () => ({ spark: true, rankedPvpEnabled: true }));

const peerLog: ClientMessage[] = [];
vi.mock('./sparkPeer', () => ({
  attachPeer(socket: WebSocket) {
    Object.assign(socket, {
      readyState: 1,
      send: (raw: string) => peerLog.push(JSON.parse(raw)),
    });
    socket.onopen?.(new Event('open'));
  },
}));

class MockSocket {
  static OPEN = 1;
  static instances: MockSocket[] = [];
  readyState = 0;
  sent: ClientMessage[] = [];
  onopen?: () => void;
  constructor(readonly url: string) { MockSocket.instances.push(this); }
  open() { this.readyState=1; this.onopen?.(); }
  send(raw: string) { this.sent.push(JSON.parse(raw)); }
  close() { this.readyState=3; }
}

afterEach(() => {vi.unstubAllGlobals();vi.resetModules();peerLog.length=0;MockSocket.instances.length=0;});

it('keeps ID tokens off friend-room transport even when a ranked account is signed in', async () => {
  vi.stubGlobal('WebSocket',MockSocket);
  const { OnlineClient }=await import('./onlineClient');
  const provider=vi.fn().mockResolvedValue('isolated-test-token');
  const client=new OnlineClient();
  client.setIdTokenProvider(provider);
  try{
    client.connect('Tester','peer');
    await vi.waitFor(()=>expect(peerLog).toContainEqual({type:'HELLO',displayName:'Tester'}));
    expect(provider).not.toHaveBeenCalled();
    client.send({type:'HELLO',displayName:'Tester',idToken:'do-not-send'});
    expect(peerLog.every(m=>m.type!=='HELLO'||!m.idToken)).toBe(true);
    client.connect('Tester','ranked');
    const ws=MockSocket.instances[0];
    expect(ws.url).toBe('wss://arcane-tavern-pvp-production.up.railway.app/ws');
    client.send({type:'QUEUE_JOIN',displayName:'Tester',deck:{deckId:'yellow_deck'}});
    ws.open();
    await vi.waitFor(()=>expect(ws.sent.map(m=>m.type)).toEqual(['HELLO','QUEUE_JOIN']));
    expect(ws.sent[0]).toMatchObject({idToken:'isolated-test-token'});
  }finally{client.disconnect();}
});

it('does not report ranked ready if only Firebase Auth is configured',async()=>{
  vi.stubGlobal('fetch',vi.fn().mockResolvedValue({ok:true,json:async()=>({authEnabled:true})}));
  const {isRankedServerReady}=await import('./onlineClient');
  expect(await isRankedServerReady()).toBe(false);
});
