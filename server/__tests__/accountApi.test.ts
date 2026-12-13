// @vitest-environment node
import { mkdtempSync, rmSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { getDeckPreset } from '../../src/engine/cardRegistry';
import { createAppServer, type AppServerHandle } from '../index';
import type { AuthVerifier } from '../firebaseAdmin';
import type { ServerMessage } from '../protocol';
import { InMemoryDeckRepository, InMemoryPlayerRepository } from '../repositories/inMemoryRepository';
import { MAX_CUSTOM_DECKS_PER_USER } from '../repositories/types';
import { RoomManager, type ClientConnection } from '../roomManager';

class MockSocket implements ClientConnection {
  readonly sent: ServerMessage[] = [];
  readyState = 1;

  send(data: string): void {
    this.sent.push(JSON.parse(data) as ServerMessage);
  }

  lastOfType<T extends ServerMessage['type']>(
    type: T,
  ): Extract<ServerMessage, { type: T }> | undefined {
    const matches = this.sent.filter((m): m is Extract<ServerMessage, { type: T }> => m.type === type);
    return matches[matches.length - 1];
  }
}

const mockAuthVerifier: AuthVerifier = {
  async verifyIdToken(idToken: string) {
    if (idToken === 'token-alice') return { uid: 'uid_alice', name: 'Alice' };
    if (idToken === 'token-bob') return { uid: 'uid_bob', name: 'Bob' };
    return null;
  },
};

function makeValidDeckPayload(id: string, name = 'Test Deck') {
  const preset = getDeckPreset('white_deck');
  return {
    id,
    name,
    nameEn: name,
    description: 'Valid custom test deck',
    descriptionEn: 'Valid custom test deck',
    color: 'WHITE' as const,
    colors: ['WHITE'] as const,
    cardIds: [...preset.cardIds],
    isCustom: true as const,
  };
}

describe('server HTTP Account & Deck API + Quick-Match-Only MMR', () => {
  const handles: AppServerHandle[] = [];
  const tempDirs: string[] = [];
  const managers: RoomManager[] = [];

  async function startTestServer(withAuth = true): Promise<{
    baseUrl: string;
    playerRepo: InMemoryPlayerRepository;
    deckRepo: InMemoryDeckRepository;
  }> {
    const distDir = mkdtempSync(path.join(tmpdir(), 'arcane-tavern-api-'));
    tempDirs.push(distDir);
    const playerRepo = new InMemoryPlayerRepository();
    const deckRepo = new InMemoryDeckRepository();

    const handle = createAppServer({
      distDir,
      deckRepo,
      ...(withAuth ? { authVerifier: mockAuthVerifier } : {}),
      roomManagerConfig: {
        playerRepo,
        ...(withAuth ? { authVerifier: mockAuthVerifier } : {}),
      },
    });
    handles.push(handle);

    await new Promise<void>((resolve) => {
      handle.server.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = handle.server.address() as AddressInfo;
    return {
      baseUrl: `http://127.0.0.1:${addr.port}`,
      playerRepo,
      deckRepo,
    };
  }

  afterEach(async () => {
    for (const manager of managers.splice(0)) {
      manager.dispose();
    }
    for (const handle of handles.splice(0)) {
      await handle.close();
    }
    for (const dir of tempDirs.splice(0)) {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('requires a token, rejects fabricated wins, stage skips and cross-account submissions', async () => {
    const { baseUrl, playerRepo } = await startTestServer();
    const post = (action:string, body:object, token='token-alice') => fetch(baseUrl+'/api/pve/'+action, {
      method:'POST', headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'}, body: JSON.stringify(body),
    });
    await playerRepo.upsertGuest('uid_alice','Alice');
    const start = {npcId:'white-01', deck:{deckId:'red_deck'}};
    expect((await post('start',start,'invalid')).status).toBe(401);
    expect((await post('start',{...start,npcId:'white-02'})).status).toBe(409);
    expect((await post('start',{...start,deck:{deckId:'x',cardIds:[]}})).status).toBe(409);
    expect((await post('ending',{ending:'dawn'})).status).toBe(409);
    const {runId} = await (await post('start',start)).json() as {runId:string};
    expect(runId).toBeTruthy();
    const bad = {runId, gold:100000, won:true, moves:[{type:'CONCEDE',playerId:'ai'}]};
    expect((await post('finish',bad,'token-bob')).status).toBe(409);
    expect((await post('finish',bad)).status).toBe(409);
    expect((await playerRepo.getProfile('uid_alice'))?.pveProgress).toEqual({clearedStages:0,gold:50});
  });

  it('logs an account concession without granting progress and can retry its saved receipt', async () => {
    const {baseUrl,playerRepo} = await startTestServer();
    await playerRepo.upsertGuest('uid_alice','Alice');
    const post = (path:string, body:object) => fetch(baseUrl+'/api/pve/'+path,{
      method:'POST',headers:{Authorization:'Bearer token-alice','Content-Type':'application/json'},
      body:JSON.stringify(body),
    });
    const start = await post('start',{npcId:'white-01',deck:{deckId:'red_deck'}});
    expect(start.status).toBe(200);
    const {runId} = await start.json() as {runId:string};
    const body = {runId,moves:[{type:'CONCEDE',playerId:'player'}]};
    const result = await post('finish',body);
    expect(result.status).toBe(200);
    const saved = await result.json();
    expect(saved).toMatchObject({won:false,advanced:false,goldAwarded:0,progress:{clearedStages:0,gold:50}});
    expect(await (await post('finish',body)).json()).toEqual(saved);
  });

  it('rejects unauthenticated requests (401) and reports 503 when auth is not configured', async () => {
    const { baseUrl: unconfiguredUrl } = await startTestServer(false);
    const healthRes = await fetch(`${unconfiguredUrl}/api/health`);
    expect(healthRes.status).toBe(200);
    expect(await healthRes.json()).toMatchObject({ ok: true, authEnabled: false });

    const unconfiguredMe = await fetch(`${unconfiguredUrl}/api/me`, {
      headers: { Authorization: 'Bearer token-alice' },
    });
    expect(unconfiguredMe.status).toBe(503);

    const { baseUrl } = await startTestServer(true);
    const noHeaderRes = await fetch(`${baseUrl}/api/me`);
    expect(noHeaderRes.status).toBe(401);

    const badTokenRes = await fetch(`${baseUrl}/api/decks`, {
      headers: { Authorization: 'Bearer invalid-token' },
    });
    expect(badTokenRes.status).toBe(401);
  });

  it('provisions and updates user profile via GET/PATCH /api/me', async () => {
    const { baseUrl } = await startTestServer(true);

    const meRes = await fetch(`${baseUrl}/api/me`, {
      headers: { Authorization: 'Bearer token-alice' },
    });
    expect(meRes.status).toBe(200);
    const meJson = (await meRes.json()) as {
      ok: boolean;
      profile: { id: string; displayName: string; mmr: number; wins: number };
    };
    expect(meJson.profile).toMatchObject({
      id: 'uid_alice',
      displayName: 'Alice',
      mmr: 1000,
      wins: 0,
      pveProgress: { clearedStages: 0, gold: 50 },
    });

    const badPatch = await fetch(`${baseUrl}/api/me`, {
      method: 'PATCH',
      headers: {
        Authorization: 'Bearer token-alice',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ displayName: '<>' }),
    });
    expect(badPatch.status).toBe(400);

    const patchRes = await fetch(`${baseUrl}/api/me`, {
      method: 'PATCH',
      headers: {
        Authorization: 'Bearer token-alice',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ displayName: 'Alice <Mage>', pveProgress: { clearedStages: 70, gold: 99999 } }),
    });
    expect(patchRes.status).toBe(200);
    const patched = (await patchRes.json()) as { profile: { displayName: string } };
    expect(patched.profile).toMatchObject({ displayName: 'Alice Mage', pveProgress: { clearedStages: 0, gold: 50 } });
  });

  it('validates custom decks, enforces 20-deck cap, isolates users (IDOR), and merges sync non-destructively', async () => {
    const { baseUrl } = await startTestServer(true);

    // Reject illegal deck (< 30 cards)
    const badDeckRes = await fetch(`${baseUrl}/api/decks/bad_deck`, {
      method: 'PUT',
      headers: {
        Authorization: 'Bearer token-alice',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        ...makeValidDeckPayload('bad_deck'),
        cardIds: getDeckPreset('white_deck').cardIds.slice(0, 10),
      }),
    });
    expect(badDeckRes.status).toBe(400);

    // Save Alice's deck
    const saveRes = await fetch(`${baseUrl}/api/decks/alice_d1`, {
      method: 'PUT',
      headers: {
        Authorization: 'Bearer token-alice',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(makeValidDeckPayload('alice_d1', 'Alice Cloud Original')),
    });
    expect(saveRes.status).toBe(200);

    // IDOR isolation: Bob cannot see or delete Alice's deck
    const bobListRes = await fetch(`${baseUrl}/api/decks`, {
      headers: { Authorization: 'Bearer token-bob' },
    });
    expect(bobListRes.status).toBe(200);
    const bobList = (await bobListRes.json()) as { decks: unknown[] };
    expect(bobList.decks).toEqual([]);

    const bobDeleteAlice = await fetch(`${baseUrl}/api/decks/alice_d1`, {
      method: 'DELETE',
      headers: { Authorization: 'Bearer token-bob' },
    });
    expect(bobDeleteAlice.status).toBe(200);

    const aliceCheckRes = await fetch(`${baseUrl}/api/decks`, {
      headers: { Authorization: 'Bearer token-alice' },
    });
    const aliceCheck = (await aliceCheckRes.json()) as { decks: Array<{ id: string; name: string }> };
    expect(aliceCheck.decks).toHaveLength(1);
    expect(aliceCheck.decks[0]?.name).toBe('Alice Cloud Original');

    // Sync local decks: must NOT overwrite alice_d1, must import alice_d2
    const syncRes = await fetch(`${baseUrl}/api/decks/sync`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer token-alice',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        decks: [
          makeValidDeckPayload('alice_d1', 'Local Overwrite Attempt'),
          makeValidDeckPayload('alice_d2', 'Imported From Local'),
        ],
      }),
    });
    expect(syncRes.status).toBe(200);
    const syncJson = (await syncRes.json()) as {
      decks: Array<{ id: string; name: string }>;
      importedCount: number;
      skippedLimitCount: number;
    };
    expect(syncJson.importedCount).toBe(1);
    expect(syncJson.skippedLimitCount).toBe(0);
    expect(syncJson.decks.find((d) => d.id === 'alice_d1')?.name).toBe('Alice Cloud Original');
    expect(syncJson.decks.find((d) => d.id === 'alice_d2')?.name).toBe('Imported From Local');

    // Fill remaining slots up to MAX_CUSTOM_DECKS_PER_USER (20) and verify 21st returns 409
    for (let i = 3; i <= MAX_CUSTOM_DECKS_PER_USER; i += 1) {
      const res = await fetch(`${baseUrl}/api/decks/alice_d${i}`, {
        method: 'PUT',
        headers: {
          Authorization: 'Bearer token-alice',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(makeValidDeckPayload(`alice_d${i}`, `Deck ${i}`)),
      });
      expect(res.status).toBe(200);
    }

    const overflowRes = await fetch(`${baseUrl}/api/decks/alice_d21`, {
      method: 'PUT',
      headers: {
        Authorization: 'Bearer token-alice',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(makeValidDeckPayload('alice_d21', 'Overflow')),
    });
    expect(overflowRes.status).toBe(409);

    // Delete one deck works cleanly
    const delRes = await fetch(`${baseUrl}/api/decks/alice_d2`, {
      method: 'DELETE',
      headers: { Authorization: 'Bearer token-alice' },
    });
    expect(delRes.status).toBe(200);
    const delJson = (await delRes.json()) as { decks: Array<{ id: string }> };
    expect(delJson.decks).toHaveLength(MAX_CUSTOM_DECKS_PER_USER - 1);
  });

  it('updates MMR/Win/Loss only on authenticated Quick Matches, skipping Private Rooms and Guests', async () => {
    const playerRepo = new InMemoryPlayerRepository();
    const manager = new RoomManager({
      turnSeconds: 60,
      shortTurnSeconds: 30,
      authVerifier: mockAuthVerifier,
      playerRepo,
      seedFn: () => 42,
    });
    managers.push(manager);

    const sAlice = new MockSocket();
    const sBob = new MockSocket();
    const cAlice = manager.registerConnection(sAlice);
    const cBob = manager.registerConnection(sBob);

    manager.handleMessage(cAlice, {
      type: 'HELLO',
      displayName: 'Alice',
      idToken: 'token-alice',
    });
    manager.handleMessage(cBob, {
      type: 'HELLO',
      displayName: 'Bob',
      idToken: 'token-bob',
    });

    // Wait for async token verification microtasks
    await Promise.resolve();
    await Promise.resolve();

    // 1. Private Room match -> must NOT change wins/losses/mmr
    manager.handleMessage(cAlice, {
      type: 'ROOM_CREATE',
      displayName: 'Alice',
      deck: { deckId: 'white_deck' },
    });
    const roomCode = sAlice.lastOfType('ROOM_CREATED')!.roomCode;
    manager.handleMessage(cBob, {
      type: 'ROOM_JOIN',
      roomCode,
      displayName: 'Bob',
      deck: { deckId: 'red_deck' },
    });
    manager.handleMessage(cBob, {
      type: 'ACTION',
      action: { type: 'CONCEDE', playerId: 'player' },
    });

    await Promise.resolve();
    expect((await playerRepo.getProfile('uid_alice'))?.wins).toBe(0);
    expect((await playerRepo.getProfile('uid_alice'))?.mmr).toBe(1000);
    expect((await playerRepo.getProfile('uid_bob'))?.losses).toBe(0);

    manager.handleMessage(cAlice, { type: 'LEAVE_MATCH' });
    manager.handleMessage(cBob, { type: 'LEAVE_MATCH' });

    // 2. Quick Match -> MUST update wins/losses/mmr for authenticated seats
    manager.handleMessage(cAlice, {
      type: 'QUEUE_JOIN',
      displayName: 'Alice',
      deck: { deckId: 'white_deck' },
    });
    manager.handleMessage(cBob, {
      type: 'QUEUE_JOIN',
      displayName: 'Bob',
      deck: { deckId: 'red_deck' },
    });
    manager.handleMessage(cBob, {
      type: 'ACTION',
      action: { type: 'CONCEDE', playerId: 'player' },
    });

    await Promise.resolve();
    expect((await playerRepo.getProfile('uid_alice'))?.wins).toBe(1);
    expect((await playerRepo.getProfile('uid_alice'))?.mmr).toBe(1025);
    expect((await playerRepo.getProfile('uid_bob'))?.losses).toBe(1);
    expect((await playerRepo.getProfile('uid_bob'))?.mmr).toBe(975);

    // 3. Guest Quick Match when authVerifier is enabled -> must NOT create guest profile
    const sG1 = new MockSocket();
    const sG2 = new MockSocket();
    const cG1 = manager.registerConnection(sG1);
    const cG2 = manager.registerConnection(sG2);
    manager.handleMessage(cG1, { type: 'HELLO', displayName: 'GuestOne' });
    manager.handleMessage(cG2, { type: 'HELLO', displayName: 'GuestTwo' });
    manager.handleMessage(cG1, {
      type: 'QUEUE_JOIN',
      displayName: 'GuestOne',
      deck: { deckId: 'blue_deck' },
    });
    manager.handleMessage(cG2, {
      type: 'QUEUE_JOIN',
      displayName: 'GuestTwo',
      deck: { deckId: 'green_deck' },
    });
    manager.handleMessage(cG2, {
      type: 'ACTION',
      action: { type: 'CONCEDE', playerId: 'player' },
    });

    await Promise.resolve();
    expect(await playerRepo.getProfile(cG1)).toBeNull();
    expect(await playerRepo.getProfile(cG2)).toBeNull();
  });
});
