import {afterEach,expect,it,vi} from 'vitest';
import {OnlineClient} from './onlineClient';
import type {ClientMessage} from '../../server/protocol';

class SocketMock {
  static OPEN=1;
  static newest:SocketMock;
  readyState=0;
  sent:ClientMessage[]=[];
  onopen: (()=>void) | null=null;
  constructor(){SocketMock.newest=this;}
  open(){this.readyState=1;this.onopen?.();}
  send(raw:string){this.sent.push(JSON.parse(raw));}
  close(){this.readyState=3;}
}
afterEach(()=>vi.unstubAllGlobals());

it('sends HELLO before early lobby actions while fetching a token, and supports cancellation',async()=>{
  vi.stubGlobal('WebSocket',SocketMock);
  let obtain:(token:string)=>void=()=>{};
  const client=new OnlineClient();
  client.setIdTokenProvider(()=>new Promise(resolve=>{obtain=resolve;}));
  client.connect('Tester');
  try {
    const s=SocketMock.newest;
    s.open();
    expect(client.send({type:'ROOM_CREATE',displayName:'Tester',deck:{deckId:'yellow_deck'}})).toBe(true);
    expect(s.sent.some(p=>p.type==='ROOM_CREATE')).toBe(false);
    client.send({type:'LEAVE_MATCH'});
    client.send({type:'QUEUE_JOIN',displayName:'Tester',deck:{deckId:'yellow_deck'}});
    obtain('verified-test-token');
    await vi.waitFor(()=>expect(s.sent.some(p=>p.type==='QUEUE_JOIN')).toBe(true));
    expect(s.sent.filter(p=>['HELLO','ROOM_CREATE','QUEUE_JOIN'].includes(p.type)).map(p=>p.type))
      .toEqual(['HELLO','QUEUE_JOIN']);
    expect(s.sent.find(p=>p.type==='HELLO')).toMatchObject({idToken:'verified-test-token'});
  } finally{
    client.disconnect();
  }
});
