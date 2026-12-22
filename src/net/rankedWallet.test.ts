import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.resetModules(); });

it('reads the authoritative ranked profile and continues refusing Spark write APIs', async () => {
  vi.stubEnv('VITE_SPARK','1');
  vi.stubEnv('VITE_RANKED_PVP','1');
  vi.resetModules();
  const { fetchMyProfile, updateMyDisplayName } = await import('./accountApi');
  const fetchMock = vi.fn(async () => new Response(JSON.stringify({ok:true, profile:{id:'wallet-a',pveProgress:{gold:55}}}),{status:200}));
  vi.stubGlobal('fetch',fetchMock);
  expect(await fetchMyProfile('test-token')).toMatchObject({id:'wallet-a',pveProgress:{gold:55}});
  expect(fetchMock).toHaveBeenCalledTimes(1);
  const [url, init] = fetchMock.mock.calls[0] as unknown as [string,RequestInit];
  expect(url).toBe('https://arcane-tavern-pvp-production.up.railway.app/api/me');
  expect(new Headers(init.headers).get('Authorization')).toBe('Bearer test-token');
  await expect(updateMyDisplayName('test-token','new')).rejects.toMatchObject({code:'SPARK_LOCAL'});
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

it('does not call a cloud profile endpoint when ranked is disabled on Spark', async () => {
  vi.stubEnv('VITE_SPARK','1');
  vi.stubEnv('VITE_RANKED_PVP','0');
  vi.resetModules();
  const { fetchMyProfile } = await import('./accountApi');
  const fetchMock = vi.fn();
  vi.stubGlobal('fetch',fetchMock);
  await expect(fetchMyProfile('test-token')).rejects.toMatchObject({code:'SPARK_LOCAL'});
  expect(fetchMock).not.toHaveBeenCalled();
});
