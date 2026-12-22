// @vitest-environment node
import { expect, it, vi } from 'vitest';
import { WebSocket } from 'ws';
import { createAppServer } from '../index';
import type { ClientMessage, ServerMessage } from '../protocol';
import { InMemoryPlayerRepository } from '../repositories/inMemoryRepository';
import decks from '@/data/decks.json';

it('cancels and re-enters the live WebSocket queue, then pairs two legal current decks without a room code', async () => {
  const origin = 'https://surasitpinyo.github.io';
  const app = createAppServer({
    rankedOnly: true,
    authVerifier: { verifyIdToken: async token => ['test-a', 'test-b'].includes(token) ? { uid: token } : null },
    roomManagerConfig: { playerRepo: new InMemoryPlayerRepository(), seedFn: () => 7 },
  });
  const sockets: WebSocket[] = [];
  try {
    await new Promise<void>(resolve => app.server.listen(0, '127.0.0.1', resolve));
    const address = app.server.address();
    if (!address || typeof address === 'string') throw new Error('No test server port');
    const connect = async (id: string, clientOrigin: string) => {
      const socket = new WebSocket('ws://127.0.0.1:' + address.port + '/ws', { origin: clientOrigin });
      sockets.push(socket);
      const messages: ServerMessage[] = [];
      socket.on('message', raw => { messages.push(JSON.parse(raw.toString()) as ServerMessage); });
      await new Promise<void>((resolve, reject) => {
        socket.once('open', resolve);
        socket.once('error', reject);
      });
      const send = (message: ClientMessage) => socket.send(JSON.stringify(message));
      send({ type: 'HELLO', displayName: id, idToken: id });
      return { send, messages };
    };
    const newOrigin = 'https://manasakjs.github.io';
    const health = 'http://127.0.0.1:' + address.port + '/api/health';
    for (const allowed of [origin, newOrigin]) {
      expect((await fetch(health, { headers: { Origin: allowed } })).headers.get('Access-Control-Allow-Origin')).toBe(allowed);
    }
    expect((await fetch(health, { headers: { Origin: 'https://unrelated.example' } })).headers.get('Access-Control-Allow-Origin')).toBeNull();
    const denied = new WebSocket('ws://127.0.0.1:' + address.port + '/ws', { origin: 'https://unrelated.example' });
    await new Promise<void>((resolve, reject) => {
      denied.once('error', () => resolve());
      denied.once('open', () => { denied.terminate(); reject(new Error('Unapproved origin admitted')); });
    });
    const a = await connect('test-a', origin), b = await connect('test-b', newOrigin);
    const currentCards = decks.find(deck => deck.id === 'black_deck')!.cardIds;
    expect(currentCards).toContain('ccr-black-042');
    const enter = (player: typeof a) => player.send({ type: 'QUEUE_JOIN', displayName: 'Tester', deck: { deckId: "custom-ranked-current", cardIds: currentCards } });
    enter(a);
    await vi.waitFor(() => expect(app.roomManager.getLobbyStats().queueCount).toBe(1));
    a.send({ type: 'QUEUE_LEAVE' });
    await vi.waitFor(() => expect(app.roomManager.getLobbyStats().queueCount).toBe(0));
    enter(b);
    await vi.waitFor(() => expect(app.roomManager.getLobbyStats().queueCount).toBe(1));
    expect(b.messages.some(m => m.type === 'MATCH_START')).toBe(false);
    enter(a);
    await vi.waitFor(() => expect(a.messages.some(m => m.type === 'MATCH_START')).toBe(true));
    await vi.waitFor(() => expect(b.messages.some(m => m.type === 'MATCH_START')).toBe(true));
    const matchA = a.messages.find(m => m.type === 'MATCH_START')!;
    const matchB = b.messages.find(m => m.type === 'MATCH_START')!;
    expect(matchA.matchId).toBe(matchB.matchId);
    expect(matchA.sessionToken).not.toBe(matchB.sessionToken);
    expect(app.roomManager.getLobbyStats()).toMatchObject({ queueCount: 0, activeMatches: 1 });
  } finally {
    for (const socket of sockets) socket.terminate();
    await app.close();
  }
});
