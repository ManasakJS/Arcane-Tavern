import { describe, expect, it, vi } from 'vitest';
import type { ServerMessage } from '../../server/protocol';
import { attachPeer } from './sparkPeer';

const fixture = vi.hoisted(() => ({
  uid: 'host',
  records: new Map<string, any>(),
  watchers: new Map<string, (s: { val(): any }) => void>(),
}));
vi.mock('../auth/firebaseClient', () => ({ getFirebaseAuth: () => ({ currentUser: { uid: fixture.uid }, app: {} }) }));
vi.mock('firebase/database', () => ({
  getDatabase: () => ({}),
  ref: (_: unknown, key: string) => key,
  get: async (key: string) => ({ val: () => fixture.records.get(key) ?? null }),
  set: async (key: string, value: unknown) => fixture.records.set(key, value),
  remove: async (key: string) => fixture.records.delete(key),
  onDisconnect: () => ({ remove: async () => {} }),
  onValue: (key: string, cb: (s: { val(): unknown }) => void) => {
    fixture.watchers.set(key, cb);
    return () => fixture.watchers.delete(key);
  },
  runTransaction: async (key: string, update: (previous: unknown) => unknown) => {
    const value = update(fixture.records.get(key) ?? null);
    if (value === undefined) return { committed: false };
    fixture.records.set(key, value);
    fixture.watchers.get(key)?.({ val: () => value });
    return { committed: true };
  },
}));

class Channel {
  readyState = 'connecting';
  other?: Channel;
  onmessage?: (e: { data: string }) => void;
  onopen?: () => void;
  onclose?: () => void;
  send(data: string) { this.other?.onmessage?.({ data }); }
  close() { this.readyState = 'closed'; this.onclose?.(); }
}
class Peer {
  static peers: Peer[] = [];
  id = Peer.peers.push(this) - 1;
  channel = new Channel();
  iceGatheringState = 'complete';
  localDescription?: RTCSessionDescriptionInit;
  createDataChannel() { return this.channel; }
  async createOffer() { return { type: 'offer', sdp: this.id + ':a=candidate:' } as const; }
  async createAnswer() { return { type: 'answer', sdp: this.id + ':a=candidate:' } as const; }
  async setLocalDescription(desc: RTCSessionDescriptionInit) { this.localDescription = desc; }
  async setRemoteDescription(desc: RTCSessionDescriptionInit) {
    if (desc.type !== 'answer') return;
    const other = Peer.peers[Number(desc.sdp?.split(':')[0])].channel;
    this.channel.other = other;
    other.other = this.channel;
    this.channel.readyState = other.readyState = 'open';
    this.channel.onopen?.();
    other.onopen?.();
  }
  close() {}
}
function tab() {
  const messages: ServerMessage[] = [];
  const socket = { readyState: 0, onmessage: (e: MessageEvent) => messages.push(JSON.parse(e.data)) } as unknown as WebSocket;
  attachPeer(socket);
  return { messages, send: (message: object) => socket.send(JSON.stringify(message)), close: () => socket.close() };
}

describe('Spark transport + real card engine', () => {
  it('hosts and joins by invite, starts projected game for both players and accepts a turn action', async () => {
    vi.stubEnv('VITE_FIREBASE_DATABASE_URL', 'https://localhost.invalid');
    vi.stubGlobal('RTCPeerConnection', Peer);
    fixture.uid = 'host';
    const host = tab();
    const guest = tab();
    try {
      const deck = { deckId: 'white_deck' };
      host.send({ type: 'HELLO', displayName: 'Host' });
      host.send({ type: 'ROOM_CREATE', displayName: 'Host', deck });
      await vi.waitFor(() => expect(host.messages.some(m => m.type === 'ROOM_CREATED')).toBe(true));
      const code = host.messages.find(m => m.type === 'ROOM_CREATED')!.roomCode;
      expect(code).toHaveLength(12);
      fixture.uid = 'guest';
      guest.send({ type: 'HELLO', displayName: 'Guest' });
      guest.send({ type: 'ROOM_JOIN', displayName: 'Guest', roomCode: code, deck });
      await vi.waitFor(() => expect(guest.messages.some(m => m.type === 'MATCH_START')).toBe(true));
      const a = host.messages.find(m => m.type === 'MATCH_START')!;
      const b = guest.messages.find(m => m.type === 'MATCH_START')!;
      expect(a.matchId).toBe(b.matchId);
      expect(a.roomCode).toBe(code);
      expect(b.roomCode).toBe(code);
      expect(a.state.players.ai.hand.every(card => card.cardId === 'hidden_card')).toBe(true);
      expect(b.state.players.ai.hand.every(card => card.cardId === 'hidden_card')).toBe(true);
      guest.send({ type: 'ACTION', action: { type: 'CONCEDE' } });
      await vi.waitFor(() => expect(host.messages.some(m => m.type === 'STATE_UPDATE' && m.state.phase === 'GAME_OVER')).toBe(true));
      expect([...host.messages, ...guest.messages].some(m => m.type === 'PVP_REWARD' || m.type === 'MIDAS_PVP_GOLD')).toBe(false);
    } finally {
      guest.close(); host.close(); vi.unstubAllGlobals(); vi.unstubAllEnvs();
    }
  });
});
