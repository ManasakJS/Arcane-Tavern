// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { RoomManager } from '../roomManager';
import { createAppServer } from '../index';
import { getDeckPreset, getRandomCollectibleCards } from '../../src/engine/cardRegistry';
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

  it.each(['manor-v2-013','million-year-022'])('admits active collectible Campaign %s to a real Ranked match without changing the random pool', async (campaignId) => {
    const campaignDeck = { deckId: 'campaign-ranked', cardIds: [
      ...getDeckPreset('yellow_deck').cardIds.slice(1), campaignId,
    ] };
    expect(validateDeckSubmission(campaignDeck).cardIds).toContain(campaignId);
    const manager = new RoomManager({
      rankedOnly: true,
      seedFn: () => 1,
      authVerifier: { verifyIdToken: async id => ({uid:id}) },
    });
    const connect = (account: string) => {
      const messages: ServerMessage[] = [];
      const id=manager.registerConnection({send: raw=>messages.push(JSON.parse(raw))});
      manager.handleMessage(id,{type:'HELLO',displayName:account,idToken:account});
      return {id,messages};
    };
    try {
      const a = connect('campaign-account'), b = connect('opposing-account');
      await vi.waitFor(()=>expect([a,b].every(p=>p.messages.some(m=>m.type==='WELCOME'))).toBe(true));
      manager.handleMessage(a.id,{type:'QUEUE_JOIN',displayName:'Tester',deck:campaignDeck});
      await vi.waitFor(()=>expect(a.messages.some(m=>m.type==='QUEUE_STATUS'&&m.inQueue)).toBe(true));
      manager.handleMessage(b.id,{type:'QUEUE_JOIN',displayName:'Opponent',deck});
      await vi.waitFor(()=>expect([a,b].every(p=>p.messages.some(m=>m.type==='MATCH_START'))).toBe(true));
      const started = a.messages.find(m=>m.type==='MATCH_START')!;
      const player = started.state.players.player;
      expect([...player.deck,...player.hand].some(c=>c.cardId===campaignId)).toBe(true);
      expect(a.messages.some(m=>m.type==='ERROR'&&m.code==='INVALID_DECK')).toBe(false);
      expect(getRandomCollectibleCards().some(c=>c.id===campaignId)).toBe(false);
    } finally { manager.dispose(); }
  });

  it.each((['bot','pve','private'] as const).flatMap(mode=>['manor-v2-013','million-year-022'].map(card=>[mode,card] as const)))('keeps active collectible Campaign cards legal in %s matches for %s', (mode,campaignId) => {
    const campaignDeck = { deckId:'campaign-other-modes', cardIds:[...getDeckPreset('yellow_deck').cardIds.slice(1),campaignId] };
    const manager = new RoomManager({seedFn:()=>1});
    const connect = () => {
      const messages: ServerMessage[] = [];
      const id=manager.registerConnection({send: raw=>messages.push(JSON.parse(raw))});
      manager.handleMessage(id,{type:'HELLO',displayName:'Tester'});
      return {id,messages};
    };
    try {
      const player = connect();
      if(mode==='bot') manager.handleMessage(player.id,{type:'BOT_MATCH_START',displayName:'Tester',deck:campaignDeck,aiDeckId:'red_deck',aiDifficulty:'normal'});
      else if(mode==='pve') manager.handleMessage(player.id,{type:'PVE_MATCH_START',displayName:'Tester',deck:campaignDeck,npcId:'white-01'});
      else {
        manager.handleMessage(player.id,{type:'ROOM_CREATE',displayName:'Tester',deck:campaignDeck});
        const created=player.messages.find(m=>m.type==='ROOM_CREATED')!;
        expect(created).toBeDefined();
        const opponent=connect();
        manager.handleMessage(opponent.id,{type:'ROOM_JOIN',displayName:'Opponent',roomCode:created.roomCode,deck});
      }
      const started=player.messages.find(m=>m.type==='MATCH_START');
      expect(started).toBeDefined();
      const own=started!.state.players.player;
      expect([...own.deck,...own.hand].some(c=>c.cardId===campaignId)).toBe(true);
    } finally { manager.dispose(); }
  });

  it('still rejects retired and generated-only Campaign cards in Ranked', async () => {
    const manager = new RoomManager({
      rankedOnly: true,
      authVerifier: { verifyIdToken: async id => ({uid:id}) },
    });
    const messages: ServerMessage[] = [];
    const id=manager.registerConnection({send: raw=>messages.push(JSON.parse(raw))});
    try {
      manager.handleMessage(id,{type:'HELLO',displayName:'Tester',idToken:'campaign-invalid-account'});
      await vi.waitFor(()=>expect(messages.some(m=>m.type==='WELCOME')).toBe(true));
      for (const [cardId,reason] of [
        ['w7-white-001', /retired/i],
        ['manor-v2-058', /not collectible/i],
        ['million-year-token-dino-egg', /not collectible/i],
        ['million-year-token-amargasaurus', /not collectible/i],
      ] as const) {
        const invalidDeck = {deckId:'invalid-campaign',cardIds:[...getDeckPreset('yellow_deck').cardIds.slice(1),cardId]};
        expect(()=>validateDeckSubmission(invalidDeck)).toThrow(reason);
        const before = messages.length;
        manager.handleMessage(id,{type:'QUEUE_JOIN',displayName:'Tester',deck:invalidDeck});
        await vi.waitFor(()=>expect(messages.slice(before)).toContainEqual(expect.objectContaining({code:'INVALID_DECK',message:expect.stringMatching(reason)})));
      }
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
