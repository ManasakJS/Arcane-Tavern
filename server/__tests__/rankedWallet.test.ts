// @vitest-environment node
import { expect, it } from 'vitest';
import { createAppServer } from '../index';
import { InMemoryPlayerRepository } from '../repositories/inMemoryRepository';

it('reads settled Gold for the authenticated account only, without enabling other ranked HTTP operations', async () => {
  const repo = new InMemoryPlayerRepository();
  await repo.upsertGuest('wallet-a', 'A');
  await repo.upsertGuest('wallet-b', 'B');
  const app = createAppServer({
    rankedOnly: true,
    authVerifier: { verifyIdToken: async token => ['wallet-a','wallet-b'].includes(token) ? { uid: token } : null },
    roomManagerConfig: { playerRepo: repo },
  });
  try {
    await new Promise<void>(resolve => app.server.listen(0, '127.0.0.1', resolve));
    const address = app.server.address();
    if (!address || typeof address === 'string') throw new Error('No test server port');
    const base = 'http://127.0.0.1:' + address.port;
    const url = base + '/api/me';
    const origin = 'https://manasakjs.github.io';
    const headers = (id: string) => ({ Origin: origin, Authorization: 'Bearer ' + id });
    for (const allowed of [origin, 'https://surasitpinyo.github.io']) {
      const preflight = await fetch(url, { method: 'OPTIONS', headers: { Origin: allowed, 'Access-Control-Request-Method': 'GET', 'Access-Control-Request-Headers': 'authorization' } });
      expect(preflight.status).toBe(204);
      expect(preflight.headers.get('Access-Control-Allow-Origin')).toBe(allowed);
      expect(preflight.headers.get('Access-Control-Allow-Headers')).toBe('Authorization');
    }
    expect((await fetch(url, { headers: { Origin: origin } })).status).toBe(401);
    expect((await fetch(url, { headers: headers('invalid') })).status).toBe(401);
    const denied = await fetch(url, { headers: { ...headers('wallet-a'), Origin: 'https://unrelated.example' } });
    expect(denied.status).toBe(403);
    expect(denied.headers.get('Access-Control-Allow-Origin')).toBeNull();
    const read = async (uid: string) => {
      const response = await fetch(url + '?uid=wallet-b', { headers: headers(uid) });
      expect(response.status).toBe(200);
      expect(response.headers.get('Cache-Control')).toBe('no-store');
      expect(response.headers.get('Access-Control-Allow-Origin')).toBe(origin);
      return ((await response.json()) as {profile:unknown}).profile;
    };
    expect(await read('wallet-a')).toMatchObject({id:'wallet-a',pveProgress:{gold:50}});
    const match = {players:['wallet-a','wallet-b'] as [string,string],winner:0 as const,durationMs:129000,earlyExit:false,matchId:'wallet-match',settlementId:'wallet-receipt'};
    await repo.settlePvp(match);
    expect(await repo.settlePvp(match)).toBeNull();
    expect(await read('wallet-a')).toMatchObject({id:'wallet-a',pveProgress:{gold:55}});
    expect(await read('wallet-b')).toMatchObject({id:'wallet-b',pveProgress:{gold:52}});
    expect(await read('wallet-a')).toMatchObject({pveProgress:{gold:55}});
    expect((await fetch(url,{method:'PATCH',headers:headers('wallet-a')})).status).toBe(404);
    expect((await fetch(base+'/api/packs',{headers:headers('wallet-a')})).status).toBe(404);
  } finally {
    await app.close();
  }
});
