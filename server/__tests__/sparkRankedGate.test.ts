// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { RoomManager } from '../roomManager';
import { createAppServer } from '../index';
import { getDeckPreset } from '../../src/engine/cardRegistry';
import { validateDeckSubmission } from '../deckValidator';
import type { ServerMessage } from '../protocol';

const deck = { deckId: 'yellow_deck' };

describe('dedicated ranked PvP', () => {
  it('fails closed on health and account data without Firebase', async () => {
    const app = createAppServer({ rankedOnly: true, rankedOrigin: 'https://game.example' });
    try {
      await new Promise<void>(resolve => app.server.listen(0, '127.0.0.1', resolve));
      const addr = app.server.address();
      if (!addr || typeof addr === 'string') throw new Error('No port');
      const origin = 'http://127.0.0.1:' + addr.port;
      const health = await fetch(origin + '/api/health', { headers: { Origin: 'https://game.example' } });
      expect(health.headers.get('Access-Control-Allow-Origin')).toBe('https://game.example');
      expect(await health.json()).toMatchObject({authEnabled: false, rankedReady: false});
      expect((await fetch(origin + '/api/me')).status).toBe(503);
    } finally { await app.close(); }
  });

  it('permits a Campaign card in a normal valid custom deck but rejects it in Ranked', async () => {
    const campaignDeck = { deckId: 'campaign-playtest', cardIds: [
      ...getDeckPreset('yellow_deck').cardIds.slice(1), 'manor-v2-013',
    ] };
    expect(validateDeckSubmission(campaignDeck).cardIds).toContain('manor-v2-013');
    const manager = new RoomManager({
      rankedOnly: true,
      authVerifier: { verifyIdToken: async id => ({uid:id}) },
    });
    const messages: ServerMessage[] = [];
    const id=manager.registerConnection({send: raw=>messages.push(JSON.parse(raw))});
    try {
      manager.handleMessage(id,{type:'HELLO',displayName:'Tester',idToken:'campaign-account'});
      await vi.waitFor(()=>expect(messages.some(m=>m.type==='WELCOME')).toBe(true));
      manager.handleMessage(id,{type:'QUEUE_JOIN',displayName:'Tester',deck:campaignDeck});
      await vi.waitFor(()=>expect(messages).toContainEqual(expect.objectContaining({code:'INVALID_DECK',message:expect.stringMatching(/Campaign/)})));
      expect(messages.some(m=>m.type==='QUEUE_STATUS'&&m.inQueue)).toBe(false);
    } finally { manager.dispose(); }
  });

  it('waits for account verification, keeps paired users distinct and binds reconnect to the same account', async () => {
    const manager = new RoomManager({
      rankedOnly: true,
      seedFn: () => 1,
      authVerifier: { verifyIdToken: async id => id === 'invalid' ? null : { uid: id } },
    });
    const mk = () => {
      const messages: ServerMessage[] = [];
      const id = manager.registerConnection({send: raw => messages.push(JSON.parse(raw))});
      return {
        messages,
        hello: (idToken: string) => manager.handleMessage(id, {type:'HELLO', displayName:'Tester', idToken}),
        join: () => manager.handleMessage(id, {type:'QUEUE_JOIN', displayName:'Tester', deck}),
        reconnect: (sessionToken: string) => manager.handleMessage(id, {type:'RECONNECT',sessionToken}),
      };
    };
    try {
      const guest = mk(), invalid = mk(), a = mk(), duplicate = mk(), b = mk();
      guest.join();
      expect(guest.messages).toContainEqual(expect.objectContaining({code:'AUTH_REQUIRED'}));
      invalid.hello('invalid'); invalid.join();
      a.hello('account-a'); a.join();
      await vi.waitFor(()=>expect(a.messages).toContainEqual(expect.objectContaining({type:'QUEUE_STATUS',inQueue:true})));
      expect(invalid.messages).toContainEqual(expect.objectContaining({code:'AUTH_REQUIRED'}));
      duplicate.hello('account-a'); duplicate.join();
      await vi.waitFor(()=>expect(duplicate.messages).toContainEqual(expect.objectContaining({code:'ALREADY_IN_MATCH'})));
      b.hello('account-b'); b.join();
      await vi.waitFor(()=>expect(a.messages.some(x=>x.type==='MATCH_START')).toBe(true));
      const start = a.messages.find(x=>x.type==='MATCH_START')!;
      const wrong=mk(), right=mk();
      wrong.hello('other'); wrong.reconnect(start.sessionToken);
      right.hello('account-a'); right.reconnect(start.sessionToken);
      await vi.waitFor(()=>expect(right.messages).toContainEqual(expect.objectContaining({type:'MATCH_START',matchId:start.matchId})));
      expect(wrong.messages).toContainEqual(expect.objectContaining({code:'INVALID_SESSION'}));
    } finally { manager.dispose(); }
  });
});
