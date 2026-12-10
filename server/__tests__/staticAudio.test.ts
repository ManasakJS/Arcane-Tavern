// @vitest-environment node
import { promises as fs } from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppServer, type AppServerHandle } from '../index';

interface HttpResult {
  statusCode: number;
  headers: http.IncomingHttpHeaders;
  body: Buffer;
}

function sendRequest(
  baseUrl: string,
  pathname: string,
  method: 'GET' | 'HEAD' = 'GET',
  headers: Record<string, string> = {},
): Promise<HttpResult> {
  return new Promise((resolve, reject) => {
    const url = new URL(pathname, baseUrl);
    const req = http.request(
      url,
      { method, headers },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer | string) => {
          chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
        });
        res.on('end', () => {
          resolve({
            statusCode: res.statusCode ?? 0,
            headers: res.headers,
            body: Buffer.concat(chunks),
          });
        });
      },
    );
    req.on('error', reject);
    req.end();
  });
}

describe('server static audio & range support', () => {
  const mp3Payload = Buffer.from('ID3-0123456789ABCDEF');
  const oggPayload = Buffer.from('OggS-test-payload');
  const wavPayload = Buffer.from('RIFF-wave-payload');
  const jsPayload = Buffer.from('console.log("arcane");');
  const glbPayload = Buffer.from('glTF\x02\x00\x00\x00test-glb');
  const gltfPayload = Buffer.from('{"asset":{"version":"2.0"}}');
  const htmlPayload = Buffer.from('<!doctype html><html><body>Arcane</body></html>');
  const manifestPayload = Buffer.from('{"name":"Arcane Tavern"}');

  let tempDir = '';
  let handle: AppServerHandle;
  let baseUrl = '';

  beforeAll(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'arcane-static-audio-'));
    await fs.mkdir(path.join(tempDir, 'audio'), { recursive: true });
    await fs.mkdir(path.join(tempDir, 'assets'), { recursive: true });
    await fs.mkdir(path.join(tempDir, 'models', 'arena'), { recursive: true });

    await fs.writeFile(path.join(tempDir, 'audio', 'theme.mp3'), mp3Payload);
    await fs.writeFile(path.join(tempDir, 'audio', 'hit.ogg'), oggPayload);
    await fs.writeFile(path.join(tempDir, 'audio', 'click.wav'), wavPayload);
    await fs.writeFile(path.join(tempDir, 'assets', 'app-abc123.js'), jsPayload);
    await fs.writeFile(path.join(tempDir, 'models', 'arena', 'temple_column_tall.glb'), glbPayload);
    await fs.writeFile(path.join(tempDir, 'models', 'arena', 'temple_column_tall.gltf'), gltfPayload);
    await fs.writeFile(path.join(tempDir, 'index.html'), htmlPayload);
    await fs.writeFile(path.join(tempDir, 'manifest.json'), manifestPayload);

    handle = createAppServer({ distDir: tempDir });
    await new Promise<void>((resolve) => {
      handle.server.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = handle.server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterAll(async () => {
    await handle.close();
    if (tempDir) {
      await fs.rm(tempDir, { recursive: true, force: true });
    }
  });

  it('serves .mp3, .ogg, and .wav with 200, matching Content-Type, and Accept-Ranges: bytes', async () => {
    const cases: Array<{ path: string; mime: string; payload: Buffer }> = [
      { path: '/audio/theme.mp3', mime: 'audio/mpeg', payload: mp3Payload },
      { path: '/audio/hit.ogg', mime: 'audio/ogg', payload: oggPayload },
      { path: '/audio/click.wav', mime: 'audio/wav', payload: wavPayload },
    ];

    for (const item of cases) {
      const res = await sendRequest(baseUrl, item.path);
      expect(res.statusCode).toBe(200);
      expect(res.headers['content-type']).toBe(item.mime);
      expect(res.headers['accept-ranges']).toBe('bytes');
      expect(res.headers['content-length']).toBe(String(item.payload.byteLength));
      expect(res.body.equals(item.payload)).toBe(true);
    }
  });

  it('supports closed byte range bytes=0-3 with 206 Partial Content', async () => {
    const res = await sendRequest(baseUrl, '/audio/theme.mp3', 'GET', {
      Range: 'bytes=0-3',
    });

    expect(res.statusCode).toBe(206);
    expect(res.headers['content-type']).toBe('audio/mpeg');
    expect(res.headers['accept-ranges']).toBe('bytes');
    expect(res.headers['content-range']).toBe(`bytes 0-3/${mp3Payload.byteLength}`);
    expect(res.headers['content-length']).toBe('4');
    expect(res.body.equals(mp3Payload.subarray(0, 4))).toBe(true);
  });

  it('supports open-ended byte range bytes=4-', async () => {
    const res = await sendRequest(baseUrl, '/audio/theme.mp3', 'GET', {
      Range: 'bytes=4-',
    });

    const expected = mp3Payload.subarray(4);
    expect(res.statusCode).toBe(206);
    expect(res.headers['accept-ranges']).toBe('bytes');
    expect(res.headers['content-range']).toBe(
      `bytes 4-${mp3Payload.byteLength - 1}/${mp3Payload.byteLength}`,
    );
    expect(res.headers['content-length']).toBe(String(expected.byteLength));
    expect(res.body.equals(expected)).toBe(true);
  });

  it('supports suffix byte range bytes=-4', async () => {
    const res = await sendRequest(baseUrl, '/audio/theme.mp3', 'GET', {
      Range: 'bytes=-4',
    });

    const start = mp3Payload.byteLength - 4;
    const expected = mp3Payload.subarray(start);
    expect(res.statusCode).toBe(206);
    expect(res.headers['accept-ranges']).toBe('bytes');
    expect(res.headers['content-range']).toBe(
      `bytes ${start}-${mp3Payload.byteLength - 1}/${mp3Payload.byteLength}`,
    );
    expect(res.headers['content-length']).toBe('4');
    expect(res.body.equals(expected)).toBe(true);
  });

  it('returns 416 Range Not Satisfiable for out-of-bounds and malformed ranges', async () => {
    const outOfBounds = await sendRequest(baseUrl, '/audio/theme.mp3', 'GET', {
      Range: 'bytes=999-1000',
    });
    expect(outOfBounds.statusCode).toBe(416);
    expect(outOfBounds.headers['content-range']).toBe(`bytes */${mp3Payload.byteLength}`);
    expect(outOfBounds.headers['accept-ranges']).toBe('bytes');

    const malformed = await sendRequest(baseUrl, '/audio/theme.mp3', 'GET', {
      Range: 'bytes=abc-def',
    });
    expect(malformed.statusCode).toBe(416);
    expect(malformed.headers['content-range']).toBe(`bytes */${mp3Payload.byteLength}`);
    expect(malformed.headers['accept-ranges']).toBe('bytes');
  });

  it('falls back to 200 full body for multi-range requests', async () => {
    const res = await sendRequest(baseUrl, '/audio/theme.mp3', 'GET', {
      Range: 'bytes=0-3, 5-7',
    });

    expect(res.statusCode).toBe(200);
    expect(res.headers['accept-ranges']).toBe('bytes');
    expect(res.headers['content-length']).toBe(String(mp3Payload.byteLength));
    expect(res.body.equals(mp3Payload)).toBe(true);
  });

  it('handles HEAD requests with headers and empty body for plain and Range requests', async () => {
    const plainHead = await sendRequest(baseUrl, '/audio/theme.mp3', 'HEAD');
    expect(plainHead.statusCode).toBe(200);
    expect(plainHead.headers['content-type']).toBe('audio/mpeg');
    expect(plainHead.headers['accept-ranges']).toBe('bytes');
    expect(plainHead.headers['content-length']).toBe(String(mp3Payload.byteLength));
    expect(plainHead.body.byteLength).toBe(0);

    const rangeHead = await sendRequest(baseUrl, '/audio/theme.mp3', 'HEAD', {
      Range: 'bytes=0-3',
    });
    expect(rangeHead.statusCode).toBe(206);
    expect(rangeHead.headers['content-range']).toBe(`bytes 0-3/${mp3Payload.byteLength}`);
    expect(rangeHead.headers['accept-ranges']).toBe('bytes');
    expect(rangeHead.headers['content-length']).toBe('4');
    expect(rangeHead.body.byteLength).toBe(0);
  });

  it('sets expected Cache-Control headers for assets, audio, html, and other static files', async () => {
    const assetRes = await sendRequest(baseUrl, '/assets/app-abc123.js');
    expect(assetRes.statusCode).toBe(200);
    expect(assetRes.headers['cache-control']).toBe('public, max-age=31536000, immutable');

    const audioRes = await sendRequest(baseUrl, '/audio/theme.mp3');
    expect(audioRes.statusCode).toBe(200);
    expect(audioRes.headers['cache-control']).toBe('no-cache');

    const htmlRes = await sendRequest(baseUrl, '/index.html');
    expect(htmlRes.statusCode).toBe(200);
    expect(htmlRes.headers['cache-control']).toBe('no-cache');

    const manifestRes = await sendRequest(baseUrl, '/manifest.json');
    expect(manifestRes.statusCode).toBe(200);
    expect(manifestRes.headers['cache-control']).toBe('public, max-age=3600');
  });

  it('serves .glb and .gltf under /models/ with glTF MIME types and 1-day Cache-Control', async () => {
    const glbRes = await sendRequest(baseUrl, '/models/arena/temple_column_tall.glb');
    expect(glbRes.statusCode).toBe(200);
    expect(glbRes.headers['content-type']).toBe('model/gltf-binary');
    expect(glbRes.headers['cache-control']).toBe('public, max-age=86400');
    expect(glbRes.headers['accept-ranges']).toBe('bytes');
    expect(glbRes.body.equals(glbPayload)).toBe(true);

    const gltfRes = await sendRequest(baseUrl, '/models/arena/temple_column_tall.gltf');
    expect(gltfRes.statusCode).toBe(200);
    expect(gltfRes.headers['content-type']).toBe('model/gltf+json');
    expect(gltfRes.headers['cache-control']).toBe('public, max-age=86400');
    expect(gltfRes.body.equals(gltfPayload)).toBe(true);
  });
});
